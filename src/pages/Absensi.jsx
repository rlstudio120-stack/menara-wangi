import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy, doc, deleteDoc, updateDoc, getDoc, addDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Absensi() {
  const navigate = useNavigate()
  const userRole = localStorage.getItem('userRole') || 'Sales'
  const userNama = localStorage.getItem('userNama') || 'Owner'
  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'

  const [absensiList, setAbsensiList] = useState([])
  const [usersList, setUsersList] = useState([])
  const [transaksiList, setTransaksiList] = useState([])
  const [pengaturanKasir, setPengaturanKasir] = useState({
    gaji_pokok_kasir: 500000,
    uang_makan_harian: 15000,
    bonus_omset_bulanan: 100000,
    target_omset_bulanan: 15000000,
    min_jam_kerja_kasir: 8
  })

  const [tabAktif, setTabAktif] = useState('Kasir')
  const [filterWaktu, setFilterWaktu] = useState('Hari Ini')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchPengaturanKasir = async () => {
      const docKasir = await getDoc(doc(db, 'pengaturan', 'kasir'))
      if (docKasir.exists()) {
        const kd = docKasir.data()
        setPengaturanKasir({
          gaji_pokok_kasir: kd.gaji_pokok_kasir || 500000,
          uang_makan_harian: kd.uang_makan_harian || 15000,
          bonus_omset_bulanan: kd.bonus_omset_bulanan || 100000,
          target_omset_bulanan: kd.target_omset_bulanan || 15000000,
          min_jam_kerja_kasir: kd.min_jam_kerja_kasir || 8
        })
      }
    }
    fetchPengaturanKasir()

    const qAbsen = query(collection(db, 'absensi'), orderBy('tanggal', 'desc'))
    const unsubAbsen = onSnapshot(qAbsen, (snapshot) => {
      setAbsensiList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
      setLoading(false)
    })

    const unsubUsers = onSnapshot(collection(db, 'users'), (snapshot) => {
      setUsersList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    const unsubTrx = onSnapshot(collection(db, 'transaksi'), (snapshot) => {
      setTransaksiList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    return () => { unsubAbsen(); unsubUsers(); unsubTrx() }
  }, [])

  if (!isOwner) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-slate-100 p-4">
        <div className="bg-white p-8 rounded-3xl shadow-xl text-center max-w-sm w-full border border-red-100">
          <div className="text-5xl mb-4">⛔</div>
          <h1 className="text-xl font-bold mb-2">Akses Terlarang</h1>
          <p className="text-sm text-slate-500 mb-6">Halaman ini adalah pusat rekap absensi yang hanya boleh diakses oleh Owner.</p>
          <button onClick={() => navigate('/dashboard')} className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold">Kembali</button>
        </div>
      </div>
    )
  }

  const formatRupiah = (angka) => Math.round(angka || 0).toLocaleString('id-ID')

  const rekamAktivitas = async (aksi, detail) => {
    try {
      await addDoc(collection(db, 'log_aktivitas'), {
        waktu: new Date().toISOString(),
        user: userNama,
        aksi,
        detail
      })
    } catch (error) { console.error('Gagal merekam CCTV:', error) }
  }

  const parseTanggalLokal = (tglStr) => {
    if (!tglStr) return null
    if (/^\d{4}-\d{2}-\d{2}$/.test(tglStr)) {
      const [y, m, d] = tglStr.split('-').map(Number)
      return new Date(y, m - 1, d, 12, 0, 0)
    }
    return new Date(tglStr)
  }

  const getFilterSiklusSekarang = () => {
    const today = new Date()
    let currentMonth = today.getMonth()
    let currentYear = today.getFullYear()
    if (today.getDate() < 15) currentMonth -= 1
    const start = new Date(currentYear, currentMonth, 15, 0, 0, 0)
    const end = new Date(currentYear, currentMonth + 1, 14, 23, 59, 59, 999)
    return { startDate: start, endDate: end }
  }

  const hitungHariKerja = (start, end) => {
    let workingDays = 0
    const currentDate = new Date(start.getFullYear(), start.getMonth(), start.getDate())
    const lastDate = new Date(end.getFullYear(), end.getMonth(), end.getDate())
    while (currentDate <= lastDate) {
      if (currentDate.getDay() !== 0) workingDays++ // Kecuali hari Minggu
      currentDate.setDate(currentDate.getDate() + 1)
    }
    return Math.max(workingDays, 1)
  }

  const parseWaktuKeMenit = (waktuStr) => {
    if (!waktuStr) return null
    const clean = waktuStr.toString().trim().replace(/\./g, ':')
    const parts = clean.split(':').map(p => parseInt(p, 10))
    if (parts.length < 2 || isNaN(parts[0]) || isNaN(parts[1])) return null
    return (parts[0] * 60) + parts[1]
  }

  const hitungDurasiKerja = (waktuMasuk, waktuPulang) => {
    if (!waktuMasuk || !waktuPulang) return null
    const menitMasuk = parseWaktuKeMenit(waktuMasuk)
    const menitPulang = parseWaktuKeMenit(waktuPulang)
    if (menitMasuk === null || menitPulang === null) return null

    let selisihMenit = menitPulang - menitMasuk
    if (selisihMenit < 0) selisihMenit += 24 * 60

    const jam = Math.floor(selisihMenit / 60)
    const menit = selisihMenit % 60
    return {
      totalMenit: selisihMenit,
      jam,
      menit,
      label: `${jam} jam ${menit} menit`
    }
  }

  // Tentukan periode perhitungan gaji kasir:
  // Jika Owner pakai "Pilih Tanggal" (awal & akhir diisi), hitung sesuai rentang tsb.
  // Selain itu, selalu gunakan Siklus Aktif (15-14) agar 100% sinkron dengan Dashboard Kasir.
  const siklusAktif = getFilterSiklusSekarang()
  const pakaiRentangCustomGaji = filterWaktu === 'Pilih Tanggal' && startDate && endDate
  const periodeGaji = pakaiRentangCustomGaji
    ? {
        startDate: new Date(parseTanggalLokal(startDate).setHours(0, 0, 0, 0)),
        endDate: new Date(parseTanggalLokal(endDate).setHours(23, 59, 59, 999))
      }
    : siklusAktif

  const labelPeriodeGaji = `${periodeGaji.startDate.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })} – ${periodeGaji.endDate.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}`
  const totalHariKerjaPeriode = hitungHariKerja(periodeGaji.startDate, periodeGaji.endDate)

  // Omzet gabungan seluruh kasir toko pada periode gaji aktif
  const omsetTokoPeriodeGaji = transaksiList
    .filter(t => {
      if (!t.sumber || !t.sumber.includes('Toko') || !t.tanggal) return false
      const tglTrx = new Date(t.tanggal)
      return tglTrx >= periodeGaji.startDate && tglTrx <= periodeGaji.endDate
    })
    .reduce((sum, t) => sum + (Number(t.omset) || 0), 0)

  const targetOmsetTercapai = omsetTokoPeriodeGaji >= pengaturanKasir.target_omset_bulanan

  const absensiPegawai = absensiList.map(a => {
    const namaAbsen = (a.user || '').toLowerCase().trim()
    const userData = usersList.find(u =>
      (u.nama_lengkap || '').toLowerCase().trim() === namaAbsen ||
      (u.username || '').toLowerCase().trim() === namaAbsen
    )

    return {
      ...a,
      rolePegawai: userData ? userData.role : 'Kasir',
      durasi: hitungDurasiKerja(a.waktu_masuk, a.waktu_pulang)
    }
  })

  const getFilteredData = () => {
    const hariIni = new Date()
    return absensiPegawai.filter(item => {
      const tglItem = parseTanggalLokal(item.tanggal)
      if (!tglItem) return true

      let passDate = true
      if (filterWaktu === 'Hari Ini') {
        passDate = tglItem.toDateString() === hariIni.toDateString()
      } else if (filterWaktu === 'Siklus (15-14)') {
        passDate = tglItem >= siklusAktif.startDate && tglItem <= siklusAktif.endDate
      } else if (filterWaktu === 'Bulan Ini') {
        passDate = tglItem.getMonth() === hariIni.getMonth() && tglItem.getFullYear() === hariIni.getFullYear()
      } else if (filterWaktu === 'Pilih Tanggal') {
        if (!startDate && !endDate) passDate = true
        else {
          const tTime = tglItem.getTime()
          const sTime = startDate ? parseTanggalLokal(startDate).setHours(0, 0, 0, 0) : 0
          const eTime = endDate ? parseTanggalLokal(endDate).setHours(23, 59, 59, 999) : Infinity
          passDate = tTime >= sTime && tTime <= eTime
        }
      }

      let passRole = true
      if (tabAktif === 'Kasir') {
        passRole = item.rolePegawai === 'Kasir' || item.rolePegawai === 'Investor'
      } else if (tabAktif === 'Lapangan') {
        passRole = item.rolePegawai === 'Sales' || item.rolePegawai === 'Owner' || item.rolePegawai === 'Super Admin'
      }

      return passDate && passRole
    })
  }

  const dataTampil = getFilteredData()

  // Rekap Gaji & Total Kehadiran per Kasir pada periodeGaji (Siklus 15-14 / Rentang Custom)
  const rekapGajiKasir = (() => {
    if (tabAktif !== 'Kasir') return []
    const mapKasir = {}

    // Daftarkan semua akun ber-role Kasir agar tetap muncul meski sedang libur hari ini
    usersList
      .filter(u => u.role === 'Kasir')
      .forEach(u => {
        const nama = (u.nama_lengkap || u.username || 'Kasir').trim()
        const key = nama.toLowerCase()
        if (!mapKasir[key]) {
          mapKasir[key] = {
            nama,
            jumlahHadir: 0,
            jumlahUmCair: 0,
            totalMenit: 0
          }
        }
      })

    // Akumulasi absensi kasir dalam periode gaji
    absensiPegawai
      .filter(item => {
        if (item.rolePegawai !== 'Kasir') return false
        const tglItem = parseTanggalLokal(item.tanggal)
        if (!tglItem) return false
        return tglItem >= periodeGaji.startDate && tglItem <= periodeGaji.endDate
      })
      .forEach(item => {
        const nama = (item.user || 'Kasir').trim()
        const key = nama.toLowerCase()
        if (!mapKasir[key]) {
          mapKasir[key] = {
            nama,
            jumlahHadir: 0,
            jumlahUmCair: 0,
            totalMenit: 0
          }
        }
        mapKasir[key].jumlahHadir += 1
        if (item.uang_makan_cair === true) mapKasir[key].jumlahUmCair += 1
        if (item.durasi) mapKasir[key].totalMenit += item.durasi.totalMenit
      })

    return Object.values(mapKasir).map(k => {
      const porsiGajiPokok = (k.jumlahHadir / totalHariKerjaPeriode) * pengaturanKasir.gaji_pokok_kasir
      const totalUangMakan = k.jumlahUmCair * pengaturanKasir.uang_makan_harian
      const bonusOmset = (targetOmsetTercapai && k.jumlahHadir > 0) ? pengaturanKasir.bonus_omset_bulanan : 0
      const totalGaji = porsiGajiPokok + totalUangMakan + bonusOmset

      return {
        ...k,
        jam: Math.floor(k.totalMenit / 60),
        menit: k.totalMenit % 60,
        porsiGajiPokok,
        totalUangMakan,
        bonusOmset,
        totalGaji
      }
    })
  })()

  const totalGajiSemuaKasir = rekapGajiKasir.reduce((sum, k) => sum + k.totalGaji, 0)

  const getMapLink = (lokasi) => {
    if (!lokasi) return null
    return `https://www.google.com/maps?q=${lokasi.replace(/\s+/g, '')}`
  }

  const handleToggleUangMakan = (absen) => {
    const statusBaru = !absen.uang_makan_cair
    const infoDurasi = absen.durasi ? absen.durasi.label : 'Belum absen pulang'
    const tglLabel = parseTanggalLokal(absen.tanggal)?.toLocaleDateString('id-ID', {
      day: '2-digit', month: 'short', year: 'numeric'
    }) || absen.tanggal

    Swal.fire({
      title: statusBaru ? 'Berikan Uang Makan (Manual)?' : 'Batalkan Uang Makan?',
      html: `
        <div style="text-align:left; font-size:13px; line-height:1.6;">
          <b>Pegawai:</b> ${absen.user}<br/>
          <b>Tanggal:</b> ${tglLabel}<br/>
          <b>Durasi Kerja:</b> ${infoDurasi}<br/><br/>
          Status uang makan akan diubah menjadi <b>${statusBaru ? '✅ CAIR' : '❌ TIDAK CAIR'}</b> dan nominal gaji kasir otomatis diperbarui.
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: statusBaru ? '#10b981' : '#ef4444',
      cancelButtonColor: '#94a3b8',
      confirmButtonText: statusBaru ? 'Ya, Berikan Uang Makan' : 'Ya, Batalkan',
      cancelButtonText: 'Batal'
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          await updateDoc(doc(db, 'absensi', absen.id), {
            uang_makan_cair: statusBaru,
            uang_makan_manual: true
          })
          rekamAktivitas(
            'Ubah Uang Makan Manual',
            `Owner mengubah status uang makan ${absen.user} (${tglLabel}, durasi ${infoDurasi}) menjadi ${statusBaru ? 'CAIR' : 'TIDAK CAIR'}`
          )
          Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: statusBaru ? 'Uang makan disetujui (CAIR).' : 'Uang makan dibatalkan.',
            showConfirmButton: false,
            timer: 2000
          })
        } catch (error) {
          Swal.fire('Gagal', error.message, 'error')
        }
      }
    })
  }

  const handleHapusAbsen = (id, nama) => {
    Swal.fire({
      title: 'Hapus Data Absen?',
      html: `Yakin ingin menghapus kehadiran <b>${nama}</b> secara permanen?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#94a3b8',
      confirmButtonText: 'Ya, Hapus!'
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          await deleteDoc(doc(db, 'absensi', id))
          Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Data kehadiran dihapus.', showConfirmButton: false, timer: 2000 })
        } catch (error) {
          Swal.fire('Gagal', error.message, 'error')
        }
      }
    })
  }

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans overflow-hidden">

      <div className="bg-slate-900 text-white shadow-lg p-4 flex flex-col sm:flex-row justify-between items-center gap-3 z-10 shrink-0">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 p-2 rounded-full transition-colors shrink-0 border border-slate-700 shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold tracking-wide">Pantau Kehadiran & Gaji</h1>
        </div>
        <div className="flex bg-white/10 rounded-xl p-1 shadow-inner overflow-x-auto w-full sm:w-auto border border-slate-700 gap-1">
          {['Hari Ini', 'Siklus (15-14)', 'Bulan Ini', 'Semua Waktu', 'Pilih Tanggal'].map(w => (
            <button
              key={w} onClick={() => setFilterWaktu(w)}
              className={`flex-1 sm:flex-none px-3 md:px-4 py-1.5 rounded-lg text-xs md:text-sm font-bold transition-all whitespace-nowrap ${filterWaktu === w ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-300 hover:bg-white/20'}`}
            >
              {w}
            </button>
          ))}
        </div>
      </div>

      {filterWaktu === 'Pilih Tanggal' && (
        <div className="bg-white border-b border-slate-200 px-4 py-2 flex flex-wrap justify-center items-center gap-2 md:gap-4 shrink-0 z-10 animate-in slide-in-from-top-2">
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
            <span className="text-xs font-bold text-slate-500">Dari:</span>
            <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="text-xs font-bold bg-white border border-slate-200 rounded px-2 py-1 outline-none focus:border-indigo-500 text-slate-700 cursor-pointer" />
          </div>
          <span className="text-slate-400 font-bold hidden md:block">Sampai</span>
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
            <span className="text-xs font-bold text-slate-500 md:hidden">Sampai:</span>
            <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="text-xs font-bold bg-white border border-slate-200 rounded px-2 py-1 outline-none focus:border-indigo-500 text-slate-700 cursor-pointer" />
          </div>
        </div>
      )}

      {/* TAB PEMISAH ABSENSI */}
      <div className="bg-white border-b border-slate-200 px-4 py-2 shrink-0 z-10 flex justify-center gap-2">
        {['Kasir', 'Lapangan'].map(tab => (
          <button
            key={tab} onClick={() => setTabAktif(tab)}
            className={`px-6 py-2 rounded-full text-sm font-black transition-all shadow-sm ${tabAktif === tab ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200 border border-slate-200'}`}
          >
            {tab === 'Kasir' ? '🏪 ' : '🛵 '}
            Bagian {tab}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50/50">
        <div className="max-w-6xl mx-auto space-y-4">

          {/* RINGKASAN OMZET GABUNGAN & REKAP GAJI PER KASIR */}
          {tabAktif === 'Kasir' && (
            <>
              <div className={`p-4 rounded-2xl border-2 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3 ${targetOmsetTercapai ? 'bg-emerald-50 border-emerald-300' : 'bg-white border-indigo-100'}`}>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Periode Gaji Kasir: <span className="text-indigo-700">{labelPeriodeGaji}</span> ({totalHariKerjaPeriode} Hari Kerja)
                  </p>
                  <p className={`text-sm font-black mt-0.5 ${targetOmsetTercapai ? 'text-emerald-700' : 'text-indigo-800'}`}>
                    {targetOmsetTercapai
                      ? `🎉 Target Omzet Toko Tercapai! Bonus Rp ${formatRupiah(pengaturanKasir.bonus_omset_bulanan)}/kasir cair.`
                      : `Omzet Toko kurang Rp ${formatRupiah(pengaturanKasir.target_omset_bulanan - omsetTokoPeriodeGaji)} lagi dari target Rp ${formatRupiah(pengaturanKasir.target_omset_bulanan)}.`}
                  </p>
                </div>
                <div className="flex gap-4 sm:gap-6 border-t md:border-0 border-slate-200 pt-2 md:pt-0">
                  <div>
                    <p className="text-[9px] font-bold text-slate-400 uppercase">Omzet Gabungan Toko</p>
                    <p className={`text-lg font-black ${targetOmsetTercapai ? 'text-emerald-600' : 'text-indigo-600'}`}>
                      Rp {formatRupiah(omsetTokoPeriodeGaji)}
                    </p>
                  </div>
                  <div className="border-l border-slate-200 pl-4 sm:pl-6">
                    <p className="text-[9px] font-bold text-slate-400 uppercase">Total Gaji Semua Kasir</p>
                    <p className="text-lg font-black text-slate-800">
                      Rp {formatRupiah(totalGajiSemuaKasir)}
                    </p>
                  </div>
                </div>
              </div>

              {rekapGajiKasir.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {rekapGajiKasir.map(k => (
                    <div key={k.nama} className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between gap-3">
                      <div className="flex justify-between items-start border-b border-slate-100 pb-3">
                        <div>
                          <h4 className="font-black text-slate-800 text-base">👤 {k.nama}</h4>
                          <p className="text-[10px] font-bold text-slate-400 mt-0.5">
                            ⏱️ Total Durasi: <span className="text-slate-600">{k.totalMenit > 0 ? `${k.jam} jam ${k.menit} menit` : '0 jam 0 menit'}</span>
                          </p>
                        </div>
                        <span className="text-[10px] font-black bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-full border border-indigo-100">
                          Hadir {k.jumlahHadir}/{totalHariKerjaPeriode} hr
                        </span>
                      </div>

                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-slate-500">Gaji Pokok ({k.jumlahHadir}/{totalHariKerjaPeriode} hr)</span>
                          <span className="font-black text-slate-800">Rp {formatRupiah(k.porsiGajiPokok)}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-slate-500">Uang Makan ({k.jumlahUmCair}/{k.jumlahHadir} hr cair)</span>
                          <span className="font-black text-emerald-700">Rp {formatRupiah(k.totalUangMakan)}</span>
                        </div>
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-slate-500">Bonus Omzet Toko</span>
                          <span className={`font-black ${k.bonusOmset > 0 ? 'text-emerald-600' : 'text-slate-400'}`}>
                            {k.bonusOmset > 0 ? `+Rp ${formatRupiah(k.bonusOmset)}` : 'Rp 0'}
                          </span>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-dashed border-slate-200 flex justify-between items-center bg-indigo-50/60 -mx-4 -mb-4 sm:-mx-5 sm:-mb-5 px-4 sm:px-5 py-3 rounded-b-2xl">
                        <span className="text-[11px] font-black uppercase tracking-wider text-indigo-900">Gaji Dibayarkan</span>
                        <span className="text-xl font-black text-indigo-700">Rp {formatRupiah(k.totalGaji)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-[65vh] animate-in fade-in slide-in-from-bottom-4">

            <div className="p-4 border-b border-slate-100 bg-slate-50 flex flex-col sm:flex-row justify-between sm:items-center gap-1 shrink-0">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <span>{tabAktif === 'Kasir' ? '🏪' : '🛵'}</span>
                Tabel Absensi & GPS ({dataTampil.length} Rekord)
              </h3>
              <p className="text-[10px] font-bold text-slate-400">
                💡 Klik status Uang Makan untuk ubah manual (Minimal {pengaturanKasir.min_jam_kerja_kasir} jam/hari)
              </p>
            </div>

            <div className="overflow-x-auto overflow-y-auto flex-1">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-white border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold tracking-wider sticky top-0 z-10">
                  <tr>
                    <th className="p-4 bg-white">Tanggal</th>
                    <th className="p-4 bg-white">Nama Pegawai</th>
                    <th className="p-4 bg-white text-center text-blue-600">Jam Masuk</th>
                    <th className="p-4 bg-white text-center">Lokasi GPS Masuk</th>
                    <th className="p-4 bg-white text-center text-orange-600">Jam Pulang</th>
                    {tabAktif === 'Kasir' && (
                      <th className="p-4 bg-white text-center text-indigo-600">Total Kehadiran</th>
                    )}
                    <th className="p-4 bg-white text-center text-emerald-600">Status Uang Makan</th>
                    <th className="p-4 bg-white text-center text-red-500">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr><td colSpan={tabAktif === 'Kasir' ? 8 : 7} className="p-10 text-center text-slate-400 font-bold">Memuat koordinat GPS...</td></tr>
                  ) : dataTampil.length === 0 ? (
                    <tr><td colSpan={tabAktif === 'Kasir' ? 8 : 7} className="p-10 text-center text-slate-400 font-bold border-2 border-dashed border-slate-200 rounded-xl m-4">Tidak ada data absensi untuk periode ini.</td></tr>
                  ) : (
                    dataTampil.map((absen, idx) => {
                      const minMenit = (Number(pengaturanKasir.min_jam_kerja_kasir) || 8) * 60
                      const memenuhiJam = absen.durasi && absen.durasi.totalMenit >= minMenit

                      return (
                        <tr key={absen.id || idx} className="hover:bg-slate-50 transition-colors">
                          <td className="p-4 font-bold text-slate-700">
                            {parseTanggalLokal(absen.tanggal)?.toLocaleDateString('id-ID', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                          </td>
                          <td className="p-4">
                            <p className="font-black text-slate-800">{absen.user}</p>
                            <p className="text-[9px] font-bold text-slate-400 uppercase">{absen.rolePegawai}</p>
                          </td>
                          <td className="p-4 text-center font-black text-blue-600 text-lg bg-blue-50/30">
                            {absen.waktu_masuk || '--:--'}
                          </td>
                          <td className="p-4 text-center">
                            {absen.lokasi_masuk ? (
                              <a
                                href={getMapLink(absen.lokasi_masuk)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-blue-100 text-blue-700 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border border-slate-200 hover:border-blue-300 shadow-sm"
                              >
                                <span>📍</span> Buka Peta
                              </a>
                            ) : (
                              <span className="text-xs text-slate-400 font-bold">Tidak Terdeteksi</span>
                            )}
                          </td>
                          <td className="p-4 text-center font-black text-orange-600 text-lg bg-orange-50/30">
                            {absen.waktu_pulang || '--:--'}
                          </td>

                          {tabAktif === 'Kasir' && (
                            <td className="p-4 text-center">
                              {absen.durasi ? (
                                <span className={`px-3 py-1 rounded-lg text-xs font-black border inline-block ${memenuhiJam ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
                                  ⏱️ {absen.durasi.label}
                                </span>
                              ) : (
                                <span className="bg-slate-100 text-slate-500 px-3 py-1 rounded-lg text-[10px] font-bold border border-slate-200">
                                  Belum Pulang
                                </span>
                              )}
                            </td>
                          )}

                          <td className="p-4 text-center">
                            <button
                              onClick={() => handleToggleUangMakan(absen)}
                              title="Klik untuk ubah status uang makan secara manual"
                              className={`px-3 py-1.5 rounded-full text-[10px] font-black border inline-flex items-center gap-1 shadow-sm transition-all cursor-pointer active:scale-95 ${
                                absen.uang_makan_cair
                                  ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-700 border-emerald-300'
                                  : 'bg-red-50 hover:bg-red-100 text-red-600 border-red-200'
                              }`}
                            >
                              <span>{absen.uang_makan_cair ? '✅' : '❌'}</span>
                              <span>{absen.uang_makan_cair ? 'CAIR' : 'TIDAK'}</span>
                              {absen.uang_makan_manual && (
                                <span className="ml-0.5 text-[8px] px-1 rounded bg-white/70 text-slate-600">MANUAL</span>
                              )}
                            </button>
                          </td>

                          <td className="p-4 text-center">
                            <button
                              onClick={() => handleHapusAbsen(absen.id, absen.user)}
                              className="bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700 p-2 rounded-lg text-xs font-bold transition-colors border border-red-100 shadow-sm active:scale-95"
                            >
                              🗑️ Hapus
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

    </div>
  )
}

export default Absensi
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy, doc, deleteDoc, updateDoc, getDoc, addDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Absensi() {
  const navigate = useNavigate()
  const userRole = localStorage.getItem('userRole') || 'Kasir'
  const userNama = localStorage.getItem('userNama') || 'Owner'
  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'

  const [absensiList, setAbsensiList] = useState([])
  const [usersList, setUsersList] = useState([])
  const [pengeluaranList, setPengeluaranList] = useState([])
  const [fotoRusak, setFotoRusak] = useState({})

  const [pengaturanGlobal, setPengaturanGlobal] = useState({
    uang_makan_harian: 15000,
    bonus_full_bulanan: 50000,
    min_jam_kerja_kasir: 6
  })

  const [shiftConfig, setShiftConfig] = useState({
    shift1_mulai: '08:00',
    shift1_selesai: '14:30',
    shift2_mulai: '14:30',
    shift2_selesai: '21:00',
    anggota_shift1: [],
    anggota_shift2: []
  })

  const [filterWaktu, setFilterWaktu] = useState('Hari Ini')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchPengaturan = async () => {
      const docKasir = await getDoc(doc(db, 'pengaturan', 'kasir'))
      if (docKasir.exists()) {
        const kd = docKasir.data()
        setPengaturanGlobal({
          uang_makan_harian: kd.uang_makan_harian !== undefined ? Number(kd.uang_makan_harian) : 15000,
          bonus_full_bulanan: kd.bonus_full_bulanan !== undefined ? Number(kd.bonus_full_bulanan) : 50000,
          min_jam_kerja_kasir: kd.min_jam_kerja_kasir || 6
        })
      }
    }
    fetchPengaturan()

    const unsubShift = onSnapshot(doc(db, 'pengaturan', 'shift'), (docSnap) => {
      if (docSnap.exists()) {
        const sd = docSnap.data()
        setShiftConfig({
          shift1_mulai: sd.shift1_mulai || '08:00',
          shift1_selesai: sd.shift1_selesai || '14:30',
          shift2_mulai: sd.shift2_mulai || '14:30',
          shift2_selesai: sd.shift2_selesai || '21:00',
          anggota_shift1: sd.anggota_shift1 || [],
          anggota_shift2: sd.anggota_shift2 || []
        })
      }
    })

    const qAbsen = query(collection(db, 'absensi'), orderBy('tanggal', 'desc'))
    const unsubAbsen = onSnapshot(qAbsen, (snapshot) => {
      setAbsensiList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
      setLoading(false)
    })

    const unsubUsers = onSnapshot(collection(db, 'users'), (snapshot) => {
      setUsersList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
    })

    const unsubPeng = onSnapshot(collection(db, 'pengeluaran'), (snapshot) => {
      setPengeluaranList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
    })

    return () => {
      unsubShift()
      unsubAbsen()
      unsubUsers()
      unsubPeng()
    }
  }, [])

  if (!isOwner) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-slate-100 p-4">
        <div className="bg-white p-8 rounded-3xl shadow-xl text-center max-w-sm w-full border border-red-100">
          <div className="text-5xl mb-4">⛔</div>
          <h1 className="text-xl font-bold mb-2">Akses Terlarang</h1>
          <p className="text-sm text-slate-500 mb-6">Halaman ini adalah pusat rekap absensi & penggajian khusus Owner.</p>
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
    } catch (error) {
      console.error('Gagal merekam CCTV:', error)
    }
  }

  const parseTanggalLokal = (tglStr) => {
    if (!tglStr) return null
    if (/^\d{4}-\d{2}-\d{2}$/.test(tglStr)) {
      const [y, m, d] = tglStr.split('-').map(Number)
      return new Date(y, m - 1, d, 12, 0, 0)
    }
    return new Date(tglStr)
  }

  const hitungUmurHari = (tglStr) => {
    const tgl = parseTanggalLokal(tglStr)
    if (!tgl) return 999
    const now = new Date()
    const hariIni = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0)
    return Math.floor((hariIni - tgl) / (1000 * 60 * 60 * 24))
  }

  const getSiklusByTanggal = (tglGajianRaw) => {
    const tglGajian = Math.min(28, Math.max(1, Number(tglGajianRaw) || 1))
    const today = new Date()
    let startYear = today.getFullYear()
    let startMonth = today.getMonth()
    if (today.getDate() < tglGajian) startMonth -= 1

    const start = new Date(startYear, startMonth, tglGajian, 0, 0, 0)
    const end = new Date(startYear, startMonth + 1, tglGajian - 1, 23, 59, 59, 999)
    const nextPayday = new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1)
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    const sisaHariGajian = Math.max(0, Math.round((nextPayday - todayStart) / (1000 * 60 * 60 * 24)))

    return { startDate: start, endDate: end, sisaHariGajian, tglGajian }
  }

  const hitungHariKalender = (start, end) => {
    const s = new Date(start.getFullYear(), start.getMonth(), start.getDate())
    const e = new Date(end.getFullYear(), end.getMonth(), end.getDate())
    if (e < s) return 0
    return Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1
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
    return { totalMenit: selisihMenit, jam, menit, label: `${jam} jam ${menit} menit` }
  }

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

      if (filterWaktu === 'Hari Ini') return tglItem.toDateString() === hariIni.toDateString()
      if (filterWaktu === 'Bulan Ini') return tglItem.getMonth() === hariIni.getMonth() && tglItem.getFullYear() === hariIni.getFullYear()
      if (filterWaktu === 'Pilih Tanggal') {
        if (!startDate && !endDate) return true
        const tTime = tglItem.getTime()
        const sTime = startDate ? parseTanggalLokal(startDate).setHours(0, 0, 0, 0) : 0
        const eTime = endDate ? parseTanggalLokal(endDate).setHours(23, 59, 59, 999) : Infinity
        return tTime >= sTime && tTime <= eTime
      }
      return true
    })
  }

  const dataTampil = getFilteredData()

  const dLocal = new Date()
  const kemarin = new Date(dLocal.getFullYear(), dLocal.getMonth(), dLocal.getDate() - 1, 23, 59, 59, 999)

  // Rekap Gaji per Karyawan (Admin & Kasir)
  const rekapGajiKaryawan = usersList
    .filter(u => u.role === 'Admin' || u.role === 'Kasir')
    .map(u => {
      const nama = (u.nama_lengkap || u.username || 'Karyawan').trim()
      const siklus = getSiklusByTanggal(u.tanggal_gajian)
      const totalHariSiklus = hitungHariKalender(siklus.startDate, siklus.endDate)
      const labelPeriode = `${siklus.startDate.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })} – ${siklus.endDate.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}`

      const absenKaryawan = absensiPegawai.filter(item => {
        if ((item.user || '').trim().toLowerCase() !== nama.toLowerCase()) return false
        const tglItem = parseTanggalLokal(item.tanggal)
        if (!tglItem) return false
        return tglItem >= siklus.startDate && tglItem <= siklus.endDate
      })

      const batasCekAbsen = kemarin < siklus.endDate ? kemarin : siklus.endDate
      const hariWajibLewat = hitungHariKalender(siklus.startDate, batasCekAbsen)

      const tanggalHadirLewat = new Set(
        absenKaryawan
          .filter(a => {
            const tgl = parseTanggalLokal(a.tanggal)
            return tgl && tgl <= batasCekAbsen
          })
          .map(a => a.tanggal)
      )
      const hariTidakMasuk = Math.max(0, hariWajibLewat - tanggalHadirLewat.size)

      const jumlahHadir = new Set(absenKaryawan.map(a => a.tanggal)).size
      const jumlahUmCair = absenKaryawan.filter(a => a.uang_makan_cair === true).length
      const totalMenit = absenKaryawan.reduce((sum, a) => sum + (a.durasi ? a.durasi.totalMenit : 0), 0)

      const gajiPokokSetting = Number(u.gaji_pokok) || 1000000
      const potonganPerHari = u.potongan_per_hari !== undefined ? Number(u.potongan_per_hari) : 35000

      const totalPotongan = hariTidakMasuk * potonganPerHari
      const totalUangMakan = jumlahUmCair * pengaturanGlobal.uang_makan_harian
      const dapatBonusFull = hariTidakMasuk === 0 && jumlahHadir > 0
      const bonusFull = dapatBonusFull ? pengaturanGlobal.bonus_full_bulanan : 0
      const totalGaji = Math.max(0, Math.round(gajiPokokSetting - totalPotongan + totalUangMakan + bonusFull))

      const shiftLabel = shiftConfig.anggota_shift1.includes(u.id)
        ? `Shift 1 (${shiftConfig.shift1_mulai}-${shiftConfig.shift1_selesai})`
        : shiftConfig.anggota_shift2.includes(u.id)
          ? `Shift 2 (${shiftConfig.shift2_mulai}-${shiftConfig.shift2_selesai})`
          : 'Belum di-set'

      const sudahDibayar = pengeluaranList.some(
        p => p.kategori_pengeluaran === 'Gaji Karyawan' &&
          (p.karyawan || '').toLowerCase() === nama.toLowerCase() &&
          p.periode_gaji === labelPeriode
      )

      return {
        id: u.id,
        nama,
        role: u.role,
        shiftLabel,
        tglGajian: siklus.tglGajian,
        sisaHariGajian: siklus.sisaHariGajian,
        labelPeriode,
        totalHariSiklus,
        jumlahHadir,
        hariTidakMasuk,
        jumlahUmCair,
        totalMenit,
        jam: Math.floor(totalMenit / 60),
        menit: totalMenit % 60,
        gajiPokokSetting,
        potonganPerHari,
        totalPotongan,
        totalUangMakan,
        bonusFull,
        dapatBonusFull,
        totalGaji,
        sudahDibayar
      }
    })
    .sort((a, b) => a.sisaHariGajian - b.sisaHariGajian)

  const handleBayarGaji = (k) => {
    Swal.fire({
      title: `Bayar Gaji ${k.nama}?`,
      html: `
        <div style="text-align:left; font-size:13px; line-height:1.6;">
          <b>Jabatan:</b> ${k.role}<br/>
          <b>Periode:</b> ${k.labelPeriode}<br/>
          <b>Nominal Gaji:</b> <b style="color:#4f46e5; font-size:16px;">Rp ${formatRupiah(k.totalGaji)}</b><br/><br/>
          Nominal ini akan otomatis dicatat ke <b>Pengeluaran Operasional Toko</b> di halaman Laporan.
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#10b981',
      cancelButtonColor: '#94a3b8',
      confirmButtonText: 'Ya, Bayar & Catat ke Kas Opr!',
      cancelButtonText: 'Batal'
    }).then(async (res) => {
      if (res.isConfirmed) {
        try {
          await addDoc(collection(db, 'pengeluaran'), {
            tanggal: new Date().toISOString(),
            petugas: userNama,
            nominal: k.totalGaji,
            keterangan: `Gaji ${k.role} - ${k.nama} (${k.labelPeriode})`,
            sumber: 'Operasional Toko',
            kategori_pengeluaran: 'Gaji Karyawan',
            karyawan: k.nama,
            periode_gaji: k.labelPeriode,
            is_rekapan_shift: true
          })
          rekamAktivitas('Bayar Gaji Karyawan', `Membayar gaji ${k.nama} (${k.role}) sebesar Rp ${formatRupiah(k.totalGaji)} dari Kas Operasional`)
          Swal.fire('Berhasil!', `Gaji ${k.nama} telah dicatat ke Pengeluaran Operasional.`, 'success')
        } catch (err) {
          Swal.fire('Gagal', err.message, 'error')
        }
      }
    })
  }

  const getMapLink = (lokasi) => {
    if (!lokasi) return null
    return `https://www.google.com/maps?q=${lokasi.replace(/\s+/g, '')}`
  }

  const escapeHtml = (str) => String(str || '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]))

  const tampilkanPreviewFoto = (absen, tipe) => {
    const isMasuk = tipe === 'masuk'
    const url = isMasuk ? absen.foto_masuk_url : absen.foto_pulang_url
    const jam = isMasuk ? absen.waktu_masuk : absen.waktu_pulang
    const lokasi = isMasuk ? absen.lokasi_masuk : (absen.lokasi_pulang || absen.lokasi_masuk)
    const jarak = isMasuk ? absen.jarak_masuk_meter : absen.jarak_pulang_meter
    const mapLink = getMapLink(lokasi)
    const tglLabel = parseTanggalLokal(absen.tanggal)?.toLocaleDateString('id-ID', {
      weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'
    }) || absen.tanggal
    const umur = hitungUmurHari(absen.tanggal)
    const sisaHari = Math.max(0, 30 - umur)

    Swal.fire({
      title: `Selfie Absen ${isMasuk ? 'Masuk' : 'Pulang'}`,
      html: `
        <div style="text-align:center;">
          <img src="${url}" alt="Foto Selfie" style="width:100%; max-height:360px; object-fit:contain; border-radius:12px; background:#0f172a; margin-bottom:12px;" />
          <div style="text-align:left; font-size:13px; color:#334155; line-height:1.6; background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:10px 12px;">
            <b>Nama:</b> ${escapeHtml(absen.user)} (${escapeHtml(absen.rolePegawai)})<br/>
            <b>Tanggal:</b> ${escapeHtml(tglLabel)}<br/>
            <b>Jam ${isMasuk ? 'Masuk' : 'Pulang'}:</b> <b style="color:${isMasuk ? '#2563eb' : '#ea580c'};">${escapeHtml(jam || '--:--')} WIB</b><br/>
            ${jarak !== undefined && jarak !== null ? `<b>Jarak dari toko:</b> ${Math.round(jarak)} meter<br/>` : ''}
            <b>Retensi foto:</b> Terhapus otomatis dalam ±${sisaHari} hari
          </div>
          ${mapLink ? `<a href="${mapLink}" target="_blank" rel="noopener noreferrer" style="display:inline-block; margin-top:12px; background:#2563eb; color:#fff; padding:8px 16px; border-radius:10px; font-weight:700; font-size:13px; text-decoration:none;">📍 Buka Titik di Google Maps</a>` : ''}
        </div>
      `,
      confirmButtonColor: '#0f172a',
      confirmButtonText: 'Tutup'
    })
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
          Status uang makan akan diubah menjadi <b>${statusBaru ? '✅ CAIR' : '❌ TIDAK CAIR'}</b>.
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
          rekamAktivitas('Ubah Uang Makan Manual', `Owner mengubah status uang makan ${absen.user} (${tglLabel}) menjadi ${statusBaru ? 'CAIR' : 'TIDAK CAIR'}`)
          Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: statusBaru ? 'Uang makan disetujui.' : 'Uang makan dibatalkan.', showConfirmButton: false, timer: 2000 })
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
          <h1 className="text-xl font-bold tracking-wide">Absensi & Penggajian</h1>
        </div>
        <div className="flex bg-white/10 rounded-xl p-1 shadow-inner overflow-x-auto w-full sm:w-auto border border-slate-700 gap-1">
          {['Hari Ini', 'Bulan Ini', 'Semua Waktu', 'Pilih Tanggal'].map(w => (
            <button
              key={w}
              onClick={() => setFilterWaktu(w)}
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

      <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50/50">
        <div className="max-w-6xl mx-auto space-y-5">
          {rekapGajiKaryawan.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rekapGajiKaryawan.map(k => (
                <div key={k.id} className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col justify-between gap-3">
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start border-b border-slate-100 pb-3 gap-2.5">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-black text-slate-800 text-base">👤 {k.nama}</h4>
                        <span className={`text-[9px] font-black px-2 py-0.5 rounded uppercase ${k.role === 'Admin' ? 'bg-indigo-100 text-indigo-700' : 'bg-emerald-100 text-emerald-700'}`}>
                          {k.role}
                        </span>
                      </div>
                      <p className="text-[10px] font-bold text-indigo-600 mt-1">⏰ {k.shiftLabel}</p>
                      <p className="text-xs sm:text-[13px] font-bold text-slate-500 mt-0.5">
                        📅 Siklus: <span className="text-slate-700">{k.labelPeriode}</span>
                      </p>
                      <p className="text-[10px] font-bold text-slate-400 mt-0.5">
                        ⏱️ Durasi: <span className="text-slate-600">{k.totalMenit > 0 ? `${k.jam} jam ${k.menit} menit` : '0 jam 0 menit'}</span>
                      </p>
                    </div>
                    <div className="sm:text-right shrink-0">
                      <span className={`text-sm sm:text-base font-black px-3.5 py-2 rounded-xl border-2 inline-block leading-tight shadow-sm ${k.sisaHariGajian <= 3 ? 'bg-red-50 text-red-600 border-red-300 animate-pulse' : 'bg-indigo-50 text-indigo-700 border-indigo-200'}`}>
                        {k.sisaHariGajian === 0 ? '🎉 Gajian Hari Ini' : `Gajian Tgl ${k.tglGajian}`}
                        {k.sisaHariGajian > 0 && (
                          <span className="block text-xs font-extrabold opacity-85 mt-0.5">
                            ({k.sisaHariGajian} hari lagi)
                          </span>
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-slate-500">Gaji Pokok ({k.jumlahHadir}/{k.totalHariSiklus} hr hadir)</span>
                      <span className="font-black text-slate-800">Rp {formatRupiah(k.gajiPokokSetting)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-rose-600">Potongan Tidak Masuk ({k.hariTidakMasuk} hr × Rp {formatRupiah(k.potonganPerHari)})</span>
                      <span className="font-black text-rose-600">-Rp {formatRupiah(k.totalPotongan)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-slate-500">Uang Makan ({k.jumlahUmCair} hr cair)</span>
                      <span className="font-black text-emerald-700">+Rp {formatRupiah(k.totalUangMakan)}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="font-bold text-slate-500">Bonus Masuk Full 1 Bulan</span>
                      <span className={`font-black ${k.dapatBonusFull ? 'text-emerald-600' : 'text-slate-400'}`}>
                        {k.dapatBonusFull ? `+Rp ${formatRupiah(k.bonusFull)}` : 'Rp 0'}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-dashed border-slate-200 flex justify-between items-center gap-3 bg-indigo-50/60 -mx-4 -mb-4 sm:-mx-5 sm:-mb-5 px-4 sm:px-5 py-3 rounded-b-2xl">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-indigo-900 block">Gaji Dibayarkan</span>
                      <span className="text-xl font-black text-indigo-700">Rp {formatRupiah(k.totalGaji)}</span>
                    </div>
                    {k.sudahDibayar ? (
                      <span className="bg-emerald-100 text-emerald-700 border border-emerald-300 px-3 py-2 rounded-xl text-xs font-black">
                        ✅ Sudah Dibayar
                      </span>
                    ) : (
                      <button
                        onClick={() => handleBayarGaji(k)}
                        disabled={k.totalGaji <= 0}
                        className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white px-4 py-2 rounded-xl text-xs font-bold shadow-md transition-colors"
                      >
                        💸 Bayar Gaji
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TABEL ABSENSI, FOTO SELFIE & GPS */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-[60vh]">
            <div className="p-4 border-b border-slate-100 bg-slate-50 flex flex-col sm:flex-row justify-between sm:items-center gap-1 shrink-0">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <span>🏪</span> Tabel Absensi, Foto & GPS ({dataTampil.length} Rekord)
              </h3>
              <div className="text-[10px] font-bold text-slate-400 sm:text-right">
                <p>📸 Foto selfie otomatis dihapus setelah 30 hari (data teks & GPS permanen)</p>
                <p>💡 Klik status Uang Makan untuk ubah manual (Minimal {pengaturanGlobal.min_jam_kerja_kasir} jam/shift)</p>
              </div>
            </div>

            <div className="overflow-x-auto overflow-y-auto flex-1">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-white border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold tracking-wider sticky top-0 z-10">
                  <tr>
                    <th className="p-4 bg-white">Tanggal</th>
                    <th className="p-4 bg-white">Nama Pegawai</th>
                    <th className="p-4 bg-white text-center text-blue-600">Jam Masuk</th>
                    <th className="p-4 bg-white text-center">Lokasi GPS Masuk</th>
                    <th className="p-4 bg-white text-center text-indigo-600">Foto Selfie (30 Hr)</th>
                    <th className="p-4 bg-white text-center text-orange-600">Jam Pulang</th>
                    <th className="p-4 bg-white text-center text-indigo-600">Total Kehadiran</th>
                    <th className="p-4 bg-white text-center text-emerald-600">Status Uang Makan</th>
                    <th className="p-4 bg-white text-center text-red-500">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr><td colSpan={9} className="p-10 text-center text-slate-400 font-bold">Memuat koordinat GPS...</td></tr>
                  ) : dataTampil.length === 0 ? (
                    <tr><td colSpan={9} className="p-10 text-center text-slate-400 font-bold">Tidak ada data absensi untuk periode ini.</td></tr>
                  ) : (
                    dataTampil.map((absen, idx) => {
                      const minMenit = (Number(pengaturanGlobal.min_jam_kerja_kasir) || 6) * 60
                      const memenuhiJam = absen.durasi && absen.durasi.totalMenit >= minMenit
                      const umurHari = hitungUmurHari(absen.tanggal)
                      const keyMasuk = `${absen.id}_masuk`
                      const keyPulang = `${absen.id}_pulang`
                      const adaMasuk = Boolean(absen.foto_masuk_url) && umurHari <= 30 && !fotoRusak[keyMasuk]
                      const adaPulang = Boolean(absen.foto_pulang_url) && umurHari <= 30 && !fotoRusak[keyPulang]
                      const pernahAdaFoto = Boolean(absen.foto_masuk_url || absen.foto_pulang_url)

                      return (
                        <tr key={absen.id || idx} className="hover:bg-slate-50 transition-colors">
                          <td className="p-4 font-bold text-slate-700">
                            {parseTanggalLokal(absen.tanggal)?.toLocaleDateString('id-ID', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                          </td>
                          <td className="p-4">
                            <p className="font-black text-slate-800">{absen.user}</p>
                            <p className="text-[9px] font-bold text-slate-400 uppercase">{absen.rolePegawai} {absen.shift ? `• ${absen.shift}` : ''}</p>
                          </td>
                          <td className="p-4 text-center font-black text-blue-600 text-lg bg-blue-50/30">
                            {absen.waktu_masuk || '--:--'}
                          </td>
                          <td className="p-4 text-center">
                            {absen.lokasi_masuk ? (
                              <div className="flex flex-col items-center gap-1">
                                <a
                                  href={getMapLink(absen.lokasi_masuk)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-blue-100 text-blue-700 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border border-slate-200 hover:border-blue-300 shadow-sm"
                                >
                                  <span>📍</span> Buka Peta
                                </a>
                                {absen.jarak_masuk_meter !== undefined && absen.jarak_masuk_meter !== null && (
                                  <span className="text-[10px] font-bold text-slate-500">
                                    ±{Math.round(absen.jarak_masuk_meter)} m dari toko
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400 font-bold">Tidak Terdeteksi</span>
                            )}
                          </td>
                          <td className="p-4 text-center">
                            {!pernahAdaFoto ? (
                              <span className="text-xs text-slate-400 font-bold">Tanpa Foto</span>
                            ) : !adaMasuk && !adaPulang ? (
                              <span className="bg-slate-100 text-slate-500 px-2.5 py-1 rounded-lg text-[10px] font-bold border border-slate-200 inline-block">
                                🗑️ &gt; 30 Hr (Terhapus)
                              </span>
                            ) : (
                              <div className="flex items-center justify-center gap-2">
                                {adaMasuk && (
                                  <button
                                    onClick={() => tampilkanPreviewFoto(absen, 'masuk')}
                                    title="Lihat selfie masuk"
                                    className="group relative rounded-lg overflow-hidden border-2 border-blue-200 hover:border-blue-500 shadow-sm transition-all active:scale-95"
                                  >
                                    <img
                                      src={absen.foto_masuk_url}
                                      alt="Masuk"
                                      onError={() => setFotoRusak(prev => ({ ...prev, [keyMasuk]: true }))}
                                      className="w-11 h-11 object-cover"
                                    />
                                    <span className="block bg-blue-600 text-white text-[8px] font-black leading-tight py-0.5">MASUK</span>
                                  </button>
                                )}
                                {adaPulang && (
                                  <button
                                    onClick={() => tampilkanPreviewFoto(absen, 'pulang')}
                                    title="Lihat selfie pulang"
                                    className="group relative rounded-lg overflow-hidden border-2 border-orange-200 hover:border-orange-500 shadow-sm transition-all active:scale-95"
                                  >
                                    <img
                                      src={absen.foto_pulang_url}
                                      alt="Pulang"
                                      onError={() => setFotoRusak(prev => ({ ...prev, [keyPulang]: true }))}
                                      className="w-11 h-11 object-cover"
                                    />
                                    <span className="block bg-orange-500 text-white text-[8px] font-black leading-tight py-0.5">PULANG</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="p-4 text-center font-black text-orange-600 text-lg bg-orange-50/30">
                            <div>{absen.waktu_pulang || '--:--'}</div>
                            {absen.lokasi_pulang && (
                              <a
                                href={getMapLink(absen.lokasi_pulang)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[10px] font-bold text-orange-700 hover:underline block mt-0.5"
                              >
                                📍 Peta Pulang
                              </a>
                            )}
                          </td>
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
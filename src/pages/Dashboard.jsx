import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy, doc, getDoc, addDoc, updateDoc } from 'firebase/firestore'
import { auth, db } from '../firebase'
import { signOut, updatePassword } from 'firebase/auth'
import Swal from 'sweetalert2'

function Dashboard() {
  const navigate = useNavigate()

  const userRole = localStorage.getItem('userRole') || 'Kasir'
  const userNama = localStorage.getItem('userNama') || 'Pegawai'

  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'
  const isAdmin = userRole === 'Admin'
  const isKaryawan = isAdmin || userRole === 'Kasir'

  const [transaksiSemua, setTransaksiSemua] = useState([])
  const [logoToko, setLogoToko] = useState('')
  const [viewLaba, setViewLaba] = useState(false)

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

  const [profilSaya, setProfilSaya] = useState({
    id: '',
    tanggal_gajian: 1,
    gaji_pokok: 1000000,
    potongan_per_hari: 35000
  })

  const [absensiSemua, setAbsensiSemua] = useState([])

  const hour = new Date().getHours()
  const sapaan = hour < 11 ? 'Selamat Pagi' : hour < 15 ? 'Selamat Siang' : hour < 18 ? 'Selamat Sore' : 'Selamat Malam'

  const tanggalHariIni = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const tanggalTampil = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })

  const dLocal = new Date()
  const todayStr = `${dLocal.getFullYear()}-${String(dLocal.getMonth() + 1).padStart(2, '0')}-${String(dLocal.getDate()).padStart(2, '0')}`

  const parseTanggalLokal = (tglStr) => {
    if (!tglStr) return null
    if (/^\d{4}-\d{2}-\d{2}$/.test(tglStr)) {
      const [y, m, d] = tglStr.split('-').map(Number)
      return new Date(y, m - 1, d, 12, 0, 0)
    }
    return new Date(tglStr)
  }

  const getSiklusByTanggal = (tglGajianRaw) => {
    const tglGajian = Math.min(28, Math.max(1, Number(tglGajianRaw) || 1))
    const today = new Date()
    let startYear = today.getFullYear()
    let startMonth = today.getMonth()
    if (today.getDate() < tglGajian) startMonth -= 1

    const startDate = new Date(startYear, startMonth, tglGajian, 0, 0, 0)
    const endDate = new Date(startYear, startMonth + 1, tglGajian - 1, 23, 59, 59, 999)
    return { startDate, endDate }
  }

  const hitungHariKalender = (start, end) => {
    const s = new Date(start.getFullYear(), start.getMonth(), start.getDate())
    const e = new Date(end.getFullYear(), end.getMonth(), end.getDate())
    if (e < s) return 0
    return Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1
  }

  useEffect(() => {
    const fetchPengaturan = async () => {
      const docToko = await getDoc(doc(db, 'pengaturan', 'toko'))
      if (docToko.exists()) setLogoToko(docToko.data().logo_url || '')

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

    const unsubTrx = onSnapshot(query(collection(db, 'transaksi'), orderBy('tanggal', 'desc')), (snapshot) => {
      const semua = snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
      setTransaksiSemua(semua.filter(t => !t.sumber || t.sumber.includes('Toko')))
    })

    let unsubUsers = () => {}
    let unsubAbsen = () => {}

    if (isKaryawan) {
      unsubUsers = onSnapshot(collection(db, 'users'), (snapshot) => {
        const users = snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
        const uidAktif = auth.currentUser?.uid
        const userSaya = users.find(u =>
          (uidAktif && u.uid === uidAktif) ||
          (u.nama_lengkap || '').trim().toLowerCase() === userNama.trim().toLowerCase()
        )
        if (userSaya) {
          setProfilSaya({
            id: userSaya.id,
            tanggal_gajian: Number(userSaya.tanggal_gajian) || 1,
            gaji_pokok: Number(userSaya.gaji_pokok) || 1000000,
            potongan_per_hari: userSaya.potongan_per_hari !== undefined ? Number(userSaya.potongan_per_hari) : 35000
          })
        }
      })

      unsubAbsen = onSnapshot(collection(db, 'absensi'), (snapshot) => {
        setAbsensiSemua(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
      })
    }

    return () => {
      unsubShift()
      unsubTrx()
      unsubUsers()
      unsubAbsen()
    }
  }, [userNama, isKaryawan])

  const formatRupiah = (angka) => Math.round(angka || 0).toLocaleString('id-ID')

  // Data Hari Ini
  const transaksiHariIni = transaksiSemua.filter(t => t.tanggal && t.tanggal.startsWith(todayStr))
  const omsetTokoHariIni = transaksiHariIni.reduce((sum, t) => sum + (Number(t.omset) || 0), 0)
  const labaTokoHariIni = transaksiHariIni.reduce((sum, t) => sum + (Number(t.laba_bersih) || 0), 0)
  const danaOperasionalHariIni = transaksiHariIni.reduce((sum, t) => sum + (Number(t.dana_operasional) || 0), 0)
  const totalItemTerjualHariIni = transaksiHariIni.reduce((sum, trx) => {
    return sum + (trx.items ? trx.items.reduce((s, i) => s + (Number(i.qty) || 0), 0) : 0)
  }, 0)

  // Info Shift Karyawan Pekan Ini
  const infoShiftSaya = (() => {
    if (shiftConfig.anggota_shift1.includes(profilSaya.id)) {
      return { nama: 'Shift 1 (Pagi)', jam: `${shiftConfig.shift1_mulai} – ${shiftConfig.shift1_selesai}`, warna: 'bg-sky-100 text-sky-800 border-sky-200' }
    }
    if (shiftConfig.anggota_shift2.includes(profilSaya.id)) {
      return { nama: 'Shift 2 (Siang/Malam)', jam: `${shiftConfig.shift2_mulai} – ${shiftConfig.shift2_selesai}`, warna: 'bg-purple-100 text-purple-800 border-purple-200' }
    }
    return { nama: 'Belum Diatur Shift', jam: '-', warna: 'bg-slate-100 text-slate-500 border-slate-200' }
  })()

  // Kalkulasi Gaji Pribadi (Non-stop 30 hari, Potongan Tidak Masuk, Uang Makan, Bonus Full)
  const siklusSaya = getSiklusByTanggal(profilSaya.tanggal_gajian)
  const totalHariSiklus = hitungHariKalender(siklusSaya.startDate, siklusSaya.endDate)
  const labelSiklusSaya = `${siklusSaya.startDate.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })} – ${siklusSaya.endDate.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })}`

  const absensiSayaSiklusIni = absensiSemua.filter(a => {
    if (a.user !== userNama || !a.tanggal) return false
    const tgl = parseTanggalLokal(a.tanggal)
    return tgl && tgl >= siklusSaya.startDate && tgl <= siklusSaya.endDate
  })
  const statusAbsenHariIni = absensiSemua.find(a => a.user === userNama && a.tanggal === todayStr) || null

  const kemarin = new Date(dLocal.getFullYear(), dLocal.getMonth(), dLocal.getDate() - 1, 23, 59, 59, 999)
  const batasCekAbsen = kemarin < siklusSaya.endDate ? kemarin : siklusSaya.endDate
  const hariWajibLewat = hitungHariKalender(siklusSaya.startDate, batasCekAbsen)

  const tanggalHadirLewat = new Set(
    absensiSayaSiklusIni
      .filter(a => {
        const tgl = parseTanggalLokal(a.tanggal)
        return tgl && tgl <= batasCekAbsen
      })
      .map(a => a.tanggal)
  )
  const hariTidakMasuk = Math.max(0, hariWajibLewat - tanggalHadirLewat.size)

  const hariMasuk = new Set(absensiSayaSiklusIni.map(a => a.tanggal)).size
  const hariUangMakanCair = absensiSayaSiklusIni.filter(a => a.uang_makan_cair === true).length

  const totalPotongan = hariTidakMasuk * profilSaya.potongan_per_hari
  const uangMakanTerkumpul = hariUangMakanCair * pengaturanGlobal.uang_makan_harian
  const dapatBonusFull = hariTidakMasuk === 0 && hariMasuk > 0
  const bonusFullNominal = dapatBonusFull ? pengaturanGlobal.bonus_full_bulanan : 0
  const estimasiTotalGaji = Math.max(0, profilSaya.gaji_pokok - totalPotongan + uangMakanTerkumpul + bonusFullNominal)

  const trxPribadiHariIni = transaksiHariIni.filter(t => (t.petugas || '').trim().toLowerCase() === userNama.trim().toLowerCase())
  const omsetPribadiHariIni = trxPribadiHariIni.reduce((sum, t) => sum + (Number(t.omset) || 0), 0)

  const handleAbsen = () => {
    if (!statusAbsenHariIni) {
      Swal.fire({
        title: 'Konfirmasi Absen Masuk',
        html: `Jadwal Anda pekan ini: <b>${infoShiftSaya.nama} (${infoShiftSaya.jam})</b>.<br/>Lakukan Absen Masuk sekarang?`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#10b981',
        cancelButtonColor: '#94a3b8',
        confirmButtonText: 'Ya, Absen Sekarang',
        cancelButtonText: 'Batal'
      }).then((res) => {
        if (res.isConfirmed) {
          Swal.fire({ title: 'Mencari Sinyal GPS...', text: 'Mohon izinkan akses lokasi.', allowOutsideClick: false, didOpen: () => Swal.showLoading() })
          if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(async (position) => {
              try {
                await addDoc(collection(db, 'absensi'), {
                  user: userNama,
                  tanggal: todayStr,
                  shift: infoShiftSaya.nama,
                  waktu_masuk: new Date().toLocaleTimeString('id-ID'),
                  lokasi_masuk: `${position.coords.latitude}, ${position.coords.longitude}`,
                  waktu_pulang: null,
                  uang_makan_cair: false
                })
                Swal.fire('Hadir!', 'Absen masuk berhasil dikunci dengan koordinat GPS Anda.', 'success')
              } catch (error) { Swal.fire('Error', error.message, 'error') }
            }, () => Swal.fire('GPS Ditolak!', 'Izinkan akses lokasi (Location/GPS) di perangkat untuk Absen Masuk!', 'error'))
          } else {
            Swal.fire('Tidak Mendukung', 'Browser Anda tidak memiliki fitur GPS.', 'error')
          }
        }
      })
    } else if (!statusAbsenHariIni.waktu_pulang) {
      const rawMasuk = (statusAbsenHariIni.waktu_masuk || '00:00').replace(/\./g, ':').split(':')
      const jamMasuk = parseInt(rawMasuk[0], 10) || 0
      const menitMasuk = parseInt(rawMasuk[1], 10) || 0

      const timeSekarang = new Date()
      const jamPulangPreview = timeSekarang.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })

      let totalMenitKerja = ((timeSekarang.getHours() * 60) + timeSekarang.getMinutes()) - ((jamMasuk * 60) + menitMasuk)
      if (totalMenitKerja < 0) totalMenitKerja += 24 * 60

      const jamKerja = Math.floor(totalMenitKerja / 60)
      const menitKerja = totalMenitKerja % 60
      const labelDurasi = `${jamKerja} jam ${menitKerja} menit`

      const batasMinimalJam = Number(pengaturanGlobal.min_jam_kerja_kasir) || 6
      const batasMinimalMenit = batasMinimalJam * 60
      const dapatUangMakan = totalMenitKerja >= batasMinimalMenit

      let judulPopup = 'Konfirmasi Absen Pulang'
      let ikonPopup = 'question'
      let warnaTombol = '#10b981'
      let teksTombolYa = 'Ya, Absen Pulang'
      let teksTombolBatal = 'Batal'
      let isiHtml = ''

      if (dapatUangMakan) {
        isiHtml = `
          <div style="text-align:left; font-size:13px; line-height:1.6;">
            <div style="background:#f8fafc; border:1px solid #e2e8f0; padding:12px; border-radius:12px; margin-bottom:12px;">
              <div style="display:flex; justify-content:space-between;"><span>Jam Masuk:</span><b>${statusAbsenHariIni.waktu_masuk}</b></div>
              <div style="display:flex; justify-content:space-between;"><span>Jam Pulang:</span><b>${jamPulangPreview}</b></div>
              <div style="display:flex; justify-content:space-between; border-top:1px dashed #cbd5e1; margin-top:6px; padding-top:6px;">
                <span>Durasi Kerja:</span><b style="color:#4f46e5;">⏱️ ${labelDurasi}</b>
              </div>
            </div>
            <div style="background:#ecfdf5; border:1px solid #a7f3d0; color:#065f46; padding:12px; border-radius:12px; font-weight:bold;">
              ✅ Target minimal (${batasMinimalJam} jam) terpenuhi!<br/>
              Uang Makan Rp ${formatRupiah(pengaturanGlobal.uang_makan_harian)} CAIR.
            </div>
          </div>
        `
      } else {
        const kurangMenit = Math.max(0, batasMinimalMenit - totalMenitKerja)
        const kurangJam = Math.floor(kurangMenit / 60)
        const sisaKurangMenit = kurangMenit % 60
        const labelKurang = `${kurangJam > 0 ? `${kurangJam} jam ` : ''}${sisaKurangMenit} menit`

        judulPopup = 'Perhatian! Jam Kerja Kurang'
        ikonPopup = 'warning'
        warnaTombol = '#ef4444'
        teksTombolYa = 'Ya, Tetap Pulang'
        teksTombolBatal = 'Batal, Lanjut Kerja'
        isiHtml = `
          <div style="text-align:left; font-size:13px; line-height:1.6;">
            <div style="background:#f8fafc; border:1px solid #e2e8f0; padding:12px; border-radius:12px; margin-bottom:12px;">
              <div style="display:flex; justify-content:space-between;"><span>Jam Masuk:</span><b>${statusAbsenHariIni.waktu_masuk}</b></div>
              <div style="display:flex; justify-content:space-between;"><span>Jam Pulang:</span><b>${jamPulangPreview}</b></div>
              <div style="display:flex; justify-content:space-between; border-top:1px dashed #cbd5e1; margin-top:6px; padding-top:6px;">
                <span>Durasi Kerja:</span><b style="color:#d97706;">⏱️ ${labelDurasi}</b>
              </div>
              <div style="display:flex; justify-content:space-between; font-size:11px; color:#64748b; margin-top:2px;">
                <span>Syarat Minimal:</span><b>${batasMinimalJam} jam (kurang ${labelKurang})</b>
              </div>
            </div>
            <div style="background:#fef2f2; border:1px solid #fecaca; color:#991b1b; padding:12px; border-radius:12px; font-weight:bold;">
              ❌ Jika Anda pulang sekarang, Uang Makan TIDAK cair. Apakah Anda yakin?
            </div>
          </div>
        `
      }

      Swal.fire({
        title: judulPopup,
        html: isiHtml,
        icon: ikonPopup,
        showCancelButton: true,
        confirmButtonColor: warnaTombol,
        cancelButtonColor: '#94a3b8',
        confirmButtonText: teksTombolYa,
        cancelButtonText: teksTombolBatal
      }).then(async (result) => {
        if (result.isConfirmed) {
          await updateDoc(doc(db, 'absensi', statusAbsenHariIni.id), {
            waktu_pulang: new Date().toLocaleTimeString('id-ID'),
            uang_makan_cair: dapatUangMakan
          })
          Swal.fire('Selamat Istirahat!', 'Absen pulang berhasil direkam.', 'success')
        }
      })
    }
  }

  const handleLogout = () => {
    Swal.fire({ title: 'Keluar Aplikasi?', icon: 'warning', showCancelButton: true, confirmButtonColor: '#ef4444', confirmButtonText: 'Ya' })
      .then(async (res) => { if (res.isConfirmed) { await signOut(auth); localStorage.clear(); navigate('/') } })
  }

  const handleGantiPassword = async () => {
    const { value: newPassword } = await Swal.fire({
      title: 'Ganti Password',
      input: 'password',
      inputLabel: 'Masukkan password baru Anda',
      inputPlaceholder: 'Minimal 6 karakter',
      showCancelButton: true,
      confirmButtonText: 'Simpan Password',
      inputValidator: (value) => { if (!value || value.length < 6) return 'Password minimal 6 karakter!' }
    })
    if (newPassword) {
      try {
        const user = auth.currentUser
        if (user) {
          await updatePassword(user, newPassword)
          Swal.fire('Berhasil!', 'Password telah diperbarui.', 'success')
        }
      } catch (error) {
        Swal.fire('Gagal', 'Pastikan Anda baru saja login sebelum mengganti password.', 'error')
      }
    }
  }

  const kategoriMenuOwner = [
    {
      judul: 'Manajemen Stok & Gudang',
      icon: '📦',
      menu: [
        { title: 'Stok Gudang', desc: 'Bibit & Botol', icon: '📦', path: '/gudang', color: 'from-blue-400 to-indigo-500' }
      ]
    },
    {
      judul: 'Bagian Kasir & Karyawan',
      icon: '🛒',
      menu: [
        { title: 'Mesin Kasir', desc: 'Transaksi Toko', icon: '💻', path: '/pos', color: 'from-sky-400 to-blue-500' },
        { title: 'Pelanggan', desc: 'Data Member', icon: '👥', path: '/pelanggan', color: 'from-teal-400 to-emerald-500' },
        { title: 'Absensi & Gaji', desc: 'Pantau & Bayar Gaji', icon: '⏰', path: '/absensi', color: 'from-amber-400 to-orange-500' }
      ]
    },
    {
      judul: 'Laporan & Keuangan',
      icon: '📈',
      menu: [
        { title: 'Laporan & Kas Opr', desc: 'Omset, Laba & Kas', icon: '📊', path: '/laporan', color: 'from-rose-400 to-red-500' }
      ]
    },
    {
      judul: 'Akun Owner',
      icon: '👑',
      menu: [
        { title: 'Akun & Gaji Tim', desc: 'Admin & Kasir', icon: '👨‍💼', path: '/akun', color: 'from-slate-500 to-slate-700' },
        { title: 'Pengaturan & Shift', desc: 'Sistem, Shift & Toko', icon: '⚙️', path: '/pengaturan', color: 'from-slate-600 to-slate-800' },
        { title: 'Log CCTV', desc: 'Riwayat Aktivitas', icon: '📹', path: '/log', color: 'from-gray-500 to-gray-800' }
      ]
    }
  ]

  const menuAdmin = [
    { title: 'Transfer Gudang', desc: 'Kirim Stok ke Toko', icon: '📦', path: '/gudang', color: 'from-blue-400 to-indigo-500' },
    { title: 'Mesin Kasir', desc: 'Transaksi Toko', icon: '💻', path: '/pos', color: 'from-sky-400 to-blue-500' },
    { title: 'Pelanggan', desc: 'Kelola Member', icon: '👥', path: '/pelanggan', color: 'from-teal-400 to-emerald-500' },
    { title: 'Laporan Transaksi', desc: 'Omset & Shift', icon: '📊', path: '/laporan', color: 'from-amber-400 to-orange-500' }
  ]

  const menuKasir = [
    { title: 'Mesin Kasir', desc: 'Transaksi Toko', icon: '💻', path: '/pos', color: 'from-sky-400 to-blue-500' },
    { title: 'Pelanggan', desc: 'Daftar Member', icon: '👥', path: '/pelanggan', color: 'from-teal-400 to-emerald-500' }
  ]

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-12">
      <div className="bg-slate-900 text-white pt-12 pb-24 px-6 rounded-b-[40px] relative overflow-hidden shadow-2xl">
        <div className="absolute top-0 right-0 w-72 h-72 bg-indigo-500 opacity-20 rounded-full blur-3xl transform translate-x-1/2 -translate-y-1/2"></div>
        <div className="absolute bottom-0 left-0 w-48 h-48 bg-blue-500 opacity-20 rounded-full blur-3xl transform -translate-x-1/2 translate-y-1/2"></div>
        {logoToko ? (
          <img src={logoToko} alt="Logo" className="absolute -right-4 top-4 w-48 h-48 opacity-10 object-contain grayscale mix-blend-overlay pointer-events-none" />
        ) : (
          <div className="absolute -right-4 -top-4 text-9xl font-black opacity-5 pointer-events-none tracking-tighter">MW</div>
        )}

        <div className="max-w-5xl mx-auto relative z-10 flex justify-between items-start">
          <div>
            <p className="text-indigo-200 font-bold text-sm tracking-widest uppercase mb-1">{sapaan},</p>
            <h1 className="text-3xl md:text-4xl font-black tracking-tight">{userNama}</h1>
            <p className="text-xs text-slate-300 mt-2 font-bold bg-white/10 inline-block px-3 py-1 rounded-full border border-white/10 backdrop-blur-sm shadow-sm">{tanggalHariIni} | Mode: {userRole}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={handleGantiPassword} title="Ganti Password" className="bg-white/10 hover:bg-white/20 text-white p-3 rounded-2xl transition-all border border-white/10 backdrop-blur-sm shadow-lg group"><span className="text-xl inline-block group-hover:scale-110 transition-transform">🔑</span></button>
            <button onClick={handleLogout} title="Keluar Aplikasi" className="bg-red-500/20 text-red-300 hover:bg-red-500/40 p-3 rounded-2xl transition-all border border-red-500/30 backdrop-blur-sm shadow-lg group"><svg className="w-6 h-6 group-hover:scale-110 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path></svg></button>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 -mt-14 relative z-20 space-y-8">
        {isOwner ? (
          <>
            <div
              onClick={() => setViewLaba(!viewLaba)}
              className="bg-white rounded-[32px] p-6 md:p-8 shadow-xl shadow-indigo-100/50 border border-slate-100 relative overflow-hidden flex flex-col items-center text-center cursor-pointer hover:scale-[1.01] transition-transform select-none group"
            >
              <div className="absolute -right-10 -bottom-10 text-9xl opacity-5 transition-transform group-hover:scale-110 duration-500">💰</div>

              <div className={`text-[10px] font-black uppercase tracking-widest px-4 py-1.5 rounded-full mb-4 flex items-center gap-1.5 transition-colors ${viewLaba ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                <span className={viewLaba ? 'text-emerald-500' : 'text-indigo-500'}>🔄</span> Klik untuk ubah mode
              </div>

              <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">
                {viewLaba ? 'Laba Bersih Toko Hari Ini' : 'Total Omset Toko Hari Ini'}
              </p>

              <h2 className={`text-5xl md:text-6xl font-black text-transparent bg-clip-text tracking-tighter drop-shadow-sm mb-5 ${viewLaba ? 'bg-gradient-to-br from-emerald-500 to-teal-600' : 'bg-gradient-to-br from-indigo-700 to-blue-500'}`}>
                Rp {viewLaba ? formatRupiah(labaTokoHariIni) : formatRupiah(omsetTokoHariIni)}
              </h2>

              <div className="w-full h-px bg-gradient-to-r from-transparent via-slate-200 to-transparent my-3"></div>

              <div className="grid grid-cols-2 w-full gap-3 mt-1 relative z-10">
                <div className={`p-4 rounded-2xl border transition-colors ${viewLaba ? 'bg-amber-50/70 border-amber-200' : 'bg-blue-50/50 border-blue-200'}`}>
                  <p className={`text-[10px] font-bold uppercase mb-1 tracking-wider ${viewLaba ? 'text-amber-600' : 'text-blue-600'}`}>
                    {viewLaba ? 'Dana Operasional Masuk' : 'Jumlah Transaksi'}
                  </p>
                  <p className={`text-xl font-black ${viewLaba ? 'text-amber-700' : 'text-blue-800'}`}>
                    {viewLaba ? `Rp ${formatRupiah(danaOperasionalHariIni)}` : `${transaksiHariIni.length} Struk`}
                  </p>
                </div>
                <div className={`p-4 rounded-2xl border transition-colors ${viewLaba ? 'bg-emerald-50/50 border-emerald-200' : 'bg-indigo-50/50 border-indigo-200'}`}>
                  <p className={`text-[10px] font-bold uppercase mb-1 tracking-wider ${viewLaba ? 'text-emerald-600' : 'text-indigo-600'}`}>
                    {viewLaba ? 'Total Omset Hari Ini' : 'Item Terjual'}
                  </p>
                  <p className={`text-xl font-black ${viewLaba ? 'text-emerald-800' : 'text-indigo-800'}`}>
                    {viewLaba ? `Rp ${formatRupiah(omsetTokoHariIni)}` : `${Number(totalItemTerjualHariIni.toFixed(2)).toLocaleString('id-ID')} Unit`}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-6 pt-2">
              {kategoriMenuOwner.map((kategori, kIdx) => (
                <div key={kIdx} className="bg-white p-6 rounded-[32px] shadow-sm border border-slate-100">
                  <h3 className="font-black text-slate-800 text-lg mb-4 flex items-center gap-2"><span className="text-2xl">{kategori.icon}</span> {kategori.judul}</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    {kategori.menu.map((menu, mIdx) => (
                      <button key={mIdx} onClick={() => navigate(menu.path)} className="bg-slate-50 hover:bg-white rounded-[24px] p-4 shadow-sm border border-slate-100 hover:shadow-lg hover:border-indigo-100 transition-all hover:-translate-y-1 flex flex-col items-start group relative overflow-hidden text-left">
                        <div className="absolute top-0 right-0 w-12 h-12 bg-white rounded-bl-full -z-10 group-hover:scale-150 transition-transform duration-500"></div>
                        <div className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${menu.color} shadow-md flex items-center justify-center text-lg mb-3 text-white transform group-hover:rotate-6 transition-transform`}>{menu.icon}</div>
                        <h4 className="font-extrabold text-slate-800 text-xs md:text-sm leading-tight mb-1">{menu.title}</h4>
                        <p className="text-[9px] md:text-[10px] font-bold text-slate-400 line-clamp-1">{menu.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        ) : (
          <>
            {/* PANEL ABSENSI, SHIFT & GAJI PRIBADI (ADMIN & KASIR) */}
            <div className="bg-white rounded-[32px] shadow-xl shadow-teal-100/50 border border-slate-100 relative overflow-hidden flex flex-col md:flex-row mb-6">
              <div className="p-6 md:p-8 flex-1 border-b md:border-b-0 md:border-r border-slate-100 relative text-center flex flex-col justify-center items-center">
                <div className="absolute top-0 right-0 w-32 h-32 bg-teal-400 opacity-10 rounded-full blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
                <h2 className="text-sm font-black text-slate-500 uppercase tracking-widest mb-2">Absensi Kehadiran GPS</h2>

                {/* BADGE SHIFT PEKAN INI */}
                <div className={`text-[11px] font-black px-3 py-1 rounded-full border mb-3 ${infoShiftSaya.warna}`}>
                  ⏰ {infoShiftSaya.nama}: {infoShiftSaya.jam}
                </div>
                <p className="text-[10px] font-bold text-slate-400 mb-4">Hari ini: {tanggalTampil}</p>

                <div className="flex gap-4 items-center justify-center mb-6 w-full">
                  <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 flex-1">
                    <p className="text-[10px] font-bold text-slate-400">Jam Masuk</p>
                    <p className="text-xl font-black text-slate-800">{statusAbsenHariIni?.waktu_masuk || '--:--'}</p>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 flex-1">
                    <p className="text-[10px] font-bold text-slate-400">Jam Pulang</p>
                    <p className="text-xl font-black text-slate-800">{statusAbsenHariIni?.waktu_pulang || '--:--'}</p>
                  </div>
                </div>
                <button
                  onClick={handleAbsen}
                  disabled={statusAbsenHariIni?.waktu_pulang}
                  className={`w-full py-4 rounded-2xl font-black shadow-lg transition-transform hover:scale-105 active:scale-95 disabled:scale-100 disabled:opacity-50 disabled:cursor-not-allowed ${!statusAbsenHariIni ? 'bg-emerald-500 text-white' : statusAbsenHariIni && !statusAbsenHariIni.waktu_pulang ? 'bg-amber-500 text-white' : 'bg-slate-300 text-slate-500'}`}
                >
                  {!statusAbsenHariIni ? '📸 ABSEN MASUK SEKARANG' : statusAbsenHariIni && !statusAbsenHariIni.waktu_pulang ? '👋 ABSEN PULANG' : 'SELESAI BEKERJA HARI INI'}
                </button>
              </div>

              <div className="p-6 md:p-8 flex-1 bg-slate-50 relative overflow-hidden flex flex-col justify-center">
                <div className="flex justify-between items-center mb-4 gap-2">
                  <h2 className="text-sm font-black text-slate-500 uppercase tracking-widest">Estimasi Gaji Anda</h2>
                  <span className="text-[10px] font-black bg-indigo-100 text-indigo-700 px-2.5 py-1 rounded-full">
                    Gajian Tgl {profilSaya.tanggal_gajian} ({labelSiklusSaya})
                  </span>
                </div>
                <div className="space-y-2.5 mb-4 relative z-10 text-xs">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-slate-600">Gaji Pokok ({hariMasuk}/{totalHariSiklus} hr hadir)</span>
                    <span className="font-black text-slate-800">Rp {formatRupiah(profilSaya.gaji_pokok)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-rose-600">Potongan Tidak Masuk ({hariTidakMasuk} hr)</span>
                    <span className="font-black text-rose-600">-Rp {formatRupiah(totalPotongan)}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-slate-600">Uang Makan ({hariUangMakanCair} hr cair)</span>
                    <span className="font-black text-emerald-700">+Rp {formatRupiah(uangMakanTerkumpul)}</span>
                  </div>
                  <div className="flex justify-between items-center border-b border-slate-200 pb-3">
                    <span className="font-bold text-slate-600 flex flex-col">
                      Bonus Masuk Full 1 Bulan
                      <span className="text-[9px] text-slate-400 font-medium">
                        {hariTidakMasuk === 0 ? 'Aktif jika tidak pernah absen' : 'Gugur karena ada hari tidak masuk'}
                      </span>
                    </span>
                    <span className={`font-black ${dapatBonusFull ? 'text-emerald-600' : 'text-slate-400'}`}>
                      {dapatBonusFull ? `+Rp ${formatRupiah(bonusFullNominal)}` : 'Rp 0'}
                    </span>
                  </div>
                </div>
                <div className="flex justify-between items-end relative z-10">
                  <span className="font-black text-slate-800">TOTAL ESTIMASI</span>
                  <span className="font-black text-3xl text-indigo-700">Rp {formatRupiah(estimasiTotalGaji)}</span>
                </div>
              </div>
            </div>

            {isAdmin ? (
              <div className="bg-white rounded-[32px] p-6 shadow-sm border border-slate-100 grid grid-cols-3 gap-3 text-center">
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Omset Toko Hari Ini</p>
                  <p className="text-lg md:text-2xl font-black text-indigo-700">Rp {formatRupiah(omsetTokoHariIni)}</p>
                </div>
                <div className="border-x border-slate-100">
                  <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Transaksi</p>
                  <p className="text-lg md:text-2xl font-black text-slate-800">{transaksiHariIni.length} Struk</p>
                </div>
                <div>
                  <p className="text-[10px] font-black text-slate-400 uppercase mb-1">Item Terjual</p>
                  <p className="text-lg md:text-2xl font-black text-emerald-600">{Number(totalItemTerjualHariIni.toFixed(2)).toLocaleString('id-ID')} Unit</p>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-[32px] p-6 shadow-sm border border-slate-100 text-center flex justify-between items-center px-8">
                <div className="text-left">
                  <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Pemasukan Anda Hari Ini</p>
                  <h2 className="text-3xl font-black text-teal-600">Rp {formatRupiah(omsetPribadiHariIni)}</h2>
                </div>
                <div className="w-16 h-16 bg-teal-50 rounded-full flex items-center justify-center text-3xl">💻</div>
              </div>
            )}

            <div className="bg-white p-6 rounded-[32px] shadow-sm border border-slate-100 mt-6">
              <h3 className="font-black text-slate-800 text-lg mb-4 flex items-center gap-2">
                <span>{isAdmin ? '📋' : '🛒'}</span> {isAdmin ? 'Menu Admin Toko' : 'Jalan Pintas Kasir'}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {(isAdmin ? menuAdmin : menuKasir).map((menu, mIdx) => (
                  <button key={mIdx} onClick={() => navigate(menu.path)} className="bg-slate-50 hover:bg-white rounded-[24px] p-4 shadow-sm border border-slate-100 hover:shadow-lg transition-all hover:-translate-y-1 flex flex-col items-start group relative overflow-hidden text-left">
                    <div className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${menu.color} shadow-md flex items-center justify-center text-lg mb-3 text-white transform group-hover:rotate-6 transition-transform`}>{menu.icon}</div>
                    <h4 className="font-extrabold text-slate-800 text-xs md:text-sm leading-tight mb-1">{menu.title}</h4>
                    <p className="text-[9px] md:text-[10px] font-bold text-slate-400">{menu.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default Dashboard
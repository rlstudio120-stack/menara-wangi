import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy, doc, getDoc, addDoc, updateDoc } from 'firebase/firestore'
import { auth, db } from '../firebase'
import { signOut, updatePassword } from 'firebase/auth'
import Swal from 'sweetalert2'

function Dashboard() {
  const navigate = useNavigate()
  
  const userRole = localStorage.getItem('userRole') || 'Sales'
  const userNama = localStorage.getItem('userNama') || 'Pegawai'

  const [transaksiHariIni, setTransaksiHariIni] = useState([])
  const [pengeluaranHariIni, setPengeluaranHariIni] = useState([])
  const [logoToko, setLogoToko] = useState('')

  const [transaksiSalesAllTime, setTransaksiSalesAllTime] = useState([])
  const [targetBonus, setTargetBonus] = useState({ mode: 'Pcs', target: 50, hadiahPcs: 1 })
  
  // STATE HRD & GAJI
  const [pengaturanKasir, setPengaturanKasir] = useState({
    gaji_pokok_kasir: 500000,
    uang_makan_harian: 15000,
    bonus_omset_bulanan: 100000,
    target_omset_bulanan: 15000000
  })
  const [absensiBulanIni, setAbsensiBulanIni] = useState([])
  const [statusAbsenHariIni, setStatusAbsenHariIni] = useState(null)
  const [omsetKasirBulanIni, setOmsetKasirBulanIni] = useState(0)

  const hour = new Date().getHours()
  const sapaan = hour < 11 ? 'Selamat Pagi' : hour < 15 ? 'Selamat Siang' : hour < 18 ? 'Selamat Sore' : 'Selamat Malam'
  const tanggalHariIni = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const todayStr = new Date().toISOString().split('T')[0]
  const currentMonthStr = todayStr.substring(0, 7) // YYYY-MM

  // FUNGSI MENGHITUNG HARI KERJA (Tanpa Hari Minggu)
  const hitungHariKerjaBulanIni = () => {
    const now = new Date()
    const year = now.getFullYear()
    const month = now.getMonth()
    const daysInMonth = new Date(year, month + 1, 0).getDate() // Otomatis mendeteksi 28/29/30/31
    let workingDays = 0
    for (let i = 1; i <= daysInMonth; i++) {
      const d = new Date(year, month, i)
      if (d.getDay() !== 0) workingDays++ // 0 adalah hari Minggu
    }
    return workingDays
  }
  const totalHariKerja = hitungHariKerjaBulanIni()

  useEffect(() => {
    const fetchPengaturan = async () => {
      const docToko = await getDoc(doc(db, 'pengaturan', 'toko'))
      if (docToko.exists()) setLogoToko(docToko.data().logo_url || '')

      const docBonus = await getDoc(doc(db, 'pengaturan', 'bonus'))
      if (docBonus.exists()) {
        setTargetBonus({
          mode: docBonus.data().mode_target_sales || 'Pcs',
          target: docBonus.data().target_sales || 50,
          hadiahPcs: docBonus.data().bonus_sales_pcs || 1
        })
      }

      const docKasir = await getDoc(doc(db, 'pengaturan', 'kasir'))
      if (docKasir.exists()) {
        setPengaturanKasir({
          gaji_pokok_kasir: docKasir.data().gaji_pokok_kasir || 500000,
          uang_makan_harian: docKasir.data().uang_makan_harian || 15000,
          bonus_omset_bulanan: docKasir.data().bonus_omset_bulanan || 100000,
          target_omset_bulanan: docKasir.data().target_omset_bulanan || 15000000
        })
      }
    }
    fetchPengaturan()

    const unsubTrx = onSnapshot(query(collection(db, 'transaksi'), orderBy('tanggal', 'desc')), (snapshot) => {
      const semua = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      
      setTransaksiHariIni(semua.filter(t => t.tanggal.startsWith(todayStr)))
      
      const trxSalesSaya = semua.filter(t => t.sumber === 'Kanvas (Lapangan)' && (t.petugas || '').trim().toLowerCase() === userNama.trim().toLowerCase())
      setTransaksiSalesAllTime(trxSalesSaya)

      // Menghitung Omset Kasir Bulan Ini
      const trxKasirBulanIni = semua.filter(t => t.sumber.includes('Toko') && (t.petugas || '').trim().toLowerCase() === userNama.trim().toLowerCase() && t.tanggal.startsWith(currentMonthStr))
      setOmsetKasirBulanIni(trxKasirBulanIni.reduce((sum, t) => sum + (t.omset || 0), 0))
    })

    const unsubPeng = onSnapshot(collection(db, 'pengeluaran_sales'), (snapshot) => {
      const semua = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setPengeluaranHariIni(semua.filter(p => p.tanggal.startsWith(todayStr)))
    })

    // Memantau Absensi Bulan Ini
    const unsubAbsen = onSnapshot(collection(db, 'absensi'), (snapshot) => {
      const semua = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      const absenSayaBulanIni = semua.filter(a => a.user === userNama && a.tanggal.startsWith(currentMonthStr))
      setAbsensiBulanIni(absenSayaBulanIni)

      const absenHariIni = absenSayaBulanIni.find(a => a.tanggal === todayStr)
      setStatusAbsenHariIni(absenHariIni || null)
    })

    return () => { unsubTrx(); unsubPeng(); unsubAbsen() }
  }, [userNama, todayStr, currentMonthStr])

  // FUNGSI ABSENSI GEOFENCING (GPS)
  const handleAbsen = () => {
    if (!statusAbsenHariIni) {
      // Absen Masuk
      Swal.fire({
        title: 'Mencari Sinyal GPS...',
        text: 'Mohon izinkan akses lokasi agar sistem mendeteksi Anda berada di toko.',
        allowOutsideClick: false,
        didOpen: () => Swal.showLoading()
      })

      if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(async (position) => {
          try {
            await addDoc(collection(db, 'absensi'), {
              user: userNama,
              tanggal: todayStr,
              waktu_masuk: new Date().toLocaleTimeString('id-ID'),
              lokasi_masuk: `${position.coords.latitude}, ${position.coords.longitude}`,
              waktu_pulang: null
            })
            Swal.fire('Hadir!', 'Absen masuk berhasil dikunci dengan koordinat GPS Anda.', 'success')
          } catch (error) { Swal.fire('Error', error.message, 'error') }
        }, (error) => {
          Swal.fire('GPS Ditolak!', 'Anda harus mengizinkan akses lokasi (Location/GPS) di HP atau Browser untuk bisa Absen Masuk!', 'error')
        })
      } else {
        Swal.fire('Tidak Mendukung', 'Browser Anda tidak memiliki fitur GPS.', 'error')
      }
    } else if (!statusAbsenHariIni.waktu_pulang) {
      // Absen Pulang
      Swal.fire({
        title: 'Akhiri Jam Kerja?',
        icon: 'question',
        showCancelButton: true,
        confirmButtonText: 'Ya, Absen Pulang'
      }).then(async (result) => {
        if (result.isConfirmed) {
          await updateDoc(doc(db, 'absensi', statusAbsenHariIni.id), {
            waktu_pulang: new Date().toLocaleTimeString('id-ID')
          })
          Swal.fire('Selamat Istirahat!', 'Jam kerja hari ini telah selesai.', 'success')
        }
      })
    }
  }

  // LOGIKA PENGHITUNGAN GAJI REAL-TIME
  const hariMasuk = absensiBulanIni.length
  // Rumus Gaji Pokok Proposional (Jika tidak masuk, dipotong sesuai hari kerja sebulan)
  const porsiGajiPokok = (hariMasuk / totalHariKerja) * pengaturanKasir.gaji_pokok_kasir
  const uangMakanTerkumpul = hariMasuk * pengaturanKasir.uang_makan_harian
  
  const dptBonusOmset = omsetKasirBulanIni >= pengaturanKasir.target_omset_bulanan
  const bonusOmsetNominal = dptBonusOmset ? pengaturanKasir.bonus_omset_bulanan : 0
  
  const estimasiTotalGaji = porsiGajiPokok + uangMakanTerkumpul + bonusOmsetNominal

  // Logika Dashboard Lainnya...
  const handleLogout = () => {
    Swal.fire({
      title: 'Keluar Aplikasi?', text: "Anda harus login kembali untuk masuk.", icon: 'warning',
      showCancelButton: true, confirmButtonColor: '#ef4444', confirmButtonText: 'Ya, Keluar'
    }).then(async (result) => {
      if (result.isConfirmed) {
        await signOut(auth)
        localStorage.clear()
        navigate('/')
      }
    })
  }

  const handleGantiPassword = async () => {
    const { value: newPassword } = await Swal.fire({
      title: 'Ganti Password', input: 'password', inputLabel: 'Masukkan password baru Anda',
      inputPlaceholder: 'Minimal 6 karakter', showCancelButton: true, confirmButtonText: 'Simpan Password',
      inputValidator: (value) => { if (!value || value.length < 6) return 'Password minimal 6 karakter!' }
    })
    if (newPassword) {
      try {
        const user = auth.currentUser;
        if (user) {
          await updatePassword(user, newPassword)
          Swal.fire('Berhasil!', 'Password telah diperbarui.', 'success')
        }
      } catch (error) { Swal.fire('Gagal', 'Pastikan Anda baru saja login sebelum mengganti password.', 'error') }
    }
  }

  const omsetKotor = transaksiHariIni.reduce((sum, t) => sum + (t.omset || 0), 0)
  const totalLabaKotor = transaksiHariIni.reduce((sum, t) => sum + (t.laba || 0), 0)
  const totalPengeluaran = pengeluaranHariIni.reduce((sum, p) => sum + (p.nominal || 0), 0)
  const labaBersih = totalLabaKotor - totalPengeluaran
  const tokoDikunjungi = [...new Set(transaksiHariIni.map(t => t.pelanggan))].length

  const omsetPerSales = {}
  transaksiHariIni.forEach(t => {
    const nama = (t.petugas || 'Tanpa Nama').trim()
    if (!omsetPerSales[nama]) omsetPerSales[nama] = 0
    omsetPerSales[nama] += (t.omset || 0)
  })
  let topSalesName = '-'
  let topSalesOmset = 0
  Object.entries(omsetPerSales).forEach(([nama, omset]) => {
    if (omset > topSalesOmset) {
      topSalesOmset = omset; topSalesName = nama
    }
  })

  const trxSalesku = transaksiHariIni.filter(t => (t.petugas || '').trim().toLowerCase() === userNama.trim().toLowerCase())
  const omsetSalesku = trxSalesku.reduce((sum, t) => sum + (t.omset || 0), 0)

  let pencapaianTotal = 0
  transaksiSalesAllTime.forEach(t => {
    if (targetBonus.mode === 'Omset') {
      pencapaianTotal += (t.omset || 0)
    } else {
      t.items?.forEach(i => { pencapaianTotal += (Number(i.qty) || 0) })
    }
  })

  let bonusDidapat = 0, sisaProgress = 0, progressPersen = 0
  if (targetBonus.target > 0) {
    bonusDidapat = Math.floor(pencapaianTotal / targetBonus.target) * targetBonus.hadiahPcs
    sisaProgress = pencapaianTotal % targetBonus.target
    progressPersen = (sisaProgress / targetBonus.target) * 100
  }

  const formatRupiah = (angka) => Math.round(angka).toLocaleString('id-ID')

  const kategoriMenuOwner = [
    {
      judul: 'Bagian Kasir', icon: '🛒',
      menu: [
        { title: 'Stok Gudang', desc: 'Produk & Bahan', icon: '📦', path: '/gudang', color: 'from-blue-400 to-indigo-500' },
        { title: 'Mesin Kasir', desc: 'Transaksi Toko', icon: '💻', path: '/pos', color: 'from-sky-400 to-blue-500' },
        { title: 'Pelanggan', desc: 'Data Member', icon: '👥', path: '/pelanggan', color: 'from-teal-400 to-emerald-500' },
        { title: 'Setoran Kasir', desc: 'Audit Shift', icon: '💵', path: '/setoran', color: 'from-emerald-400 to-green-500' },
      ]
    },
    {
      judul: 'Bagian Lapangan', icon: '🛵',
      menu: [
        { title: 'Kanvas Lapangan', desc: 'Tagih & Titip', icon: '🚗', path: '/kanvas', color: 'from-indigo-400 to-purple-500' },
        { title: 'Data Outlet', desc: 'Radar Outlet', icon: '🏪', path: '/outlet', color: 'from-blue-400 to-blue-600' },
        { title: 'Rekap Setoran', desc: 'Cek Tagihan', icon: '📝', path: '/rekap-sales', color: 'from-emerald-400 to-teal-500' },
      ]
    },
    {
      judul: 'Bagian Sales', icon: '👔',
      menu: [
        { title: 'Kinerja Sales', desc: 'Leaderboard', icon: '🏆', path: '/sales', color: 'from-yellow-400 to-orange-500' },
        { title: 'Pantau Tas Sales', desc: 'Tarik Sisa & Uang', icon: '🎒', path: '/setoran-sales', color: 'from-orange-400 to-red-500' },
      ]
    },
    {
      judul: 'Bagian Laporan', icon: '📈',
      menu: [
        { title: 'Laporan Umum', desc: 'Omset & Laba', icon: '📊', path: '/laporan', color: 'from-rose-400 to-red-500' },
      ]
    },
    {
      judul: 'Akun Owner', icon: '👑',
      menu: [
        { title: 'Bagi Hasil', desc: 'Sistem Investor', icon: '💸', path: '/bagihasil', color: 'from-amber-400 to-amber-600' },
        { title: 'Akun Pegawai', desc: 'Manajemen Tim', icon: '👨‍💼', path: '/akun', color: 'from-slate-500 to-slate-700' },
        { title: 'Pengaturan', desc: 'Sistem & Toko', icon: '⚙️', path: '/pengaturan', color: 'from-slate-600 to-slate-800' },
        { title: 'Log CCTV', desc: 'Riwayat Aktivitas', icon: '📹', path: '/log', color: 'from-gray-500 to-gray-800' },
      ]
    }
  ]

  const menuKasir = [
    { title: 'Mesin Kasir', desc: 'Transaksi Toko', icon: '💻', path: '/pos', color: 'from-sky-400 to-blue-500' },
    { title: 'Pelanggan', desc: 'Daftar Member', icon: '👥', path: '/pelanggan', color: 'from-teal-400 to-emerald-500' },
    { title: 'Setoran Kasir', desc: 'Audit Shift', icon: '💵', path: '/setoran', color: 'from-emerald-400 to-green-500' },
  ]

  const menuSalesBiasa = [
    { title: 'Kanvas Lapangan', desc: 'Tagih & Titip', icon: '🚗', path: '/kanvas', color: 'from-indigo-500 to-purple-600' },
    { title: 'Database Outlet', desc: 'Cari Alamat Toko', icon: '🏪', path: '/outlet', color: 'from-blue-400 to-sky-500' },
    { title: 'Rekap Setoran', desc: 'Cek Uang & Sisa Tas', icon: '📝', path: '/rekap-sales', color: 'from-emerald-400 to-emerald-600' },
    { title: 'Kinerja & Bonus', desc: 'Pantau Target', icon: '🎯', path: '/sales', color: 'from-yellow-400 to-orange-500' },
  ]

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-12">
      <div className="bg-slate-900 text-white pt-12 pb-24 px-6 rounded-b-[40px] relative overflow-hidden shadow-2xl">
        <div className="absolute top-0 right-0 w-72 h-72 bg-indigo-500 opacity-20 rounded-full blur-3xl transform translate-x-1/2 -translate-y-1/2"></div>
        <div className="absolute bottom-0 left-0 w-48 h-48 bg-blue-500 opacity-20 rounded-full blur-3xl transform -translate-x-1/2 translate-y-1/2"></div>
        
        {logoToko ? (
          <img src={logoToko} alt="Logo" className="absolute -right-4 top-4 w-48 h-48 opacity-10 object-contain grayscale mix-blend-overlay pointer-events-none" />
        ) : (
          <div className="absolute -right-4 -top-4 text-9xl font-black opacity-5 pointer-events-none tracking-tighter">ERP</div>
        )}
        
        <div className="max-w-5xl mx-auto relative z-10 flex justify-between items-start">
          <div>
            <p className="text-indigo-200 font-bold text-sm tracking-widest uppercase mb-1">{sapaan},</p>
            <h1 className="text-3xl md:text-4xl font-black tracking-tight">{userNama}</h1>
            <p className="text-xs text-slate-300 mt-2 font-bold bg-white/10 inline-block px-3 py-1 rounded-full border border-white/10 backdrop-blur-sm shadow-sm">
              {tanggalHariIni} | Mode: {userRole}
            </p>
          </div>
          
          <div className="flex gap-2">
            <button onClick={handleGantiPassword} title="Ganti Password" className="bg-white/10 hover:bg-white/20 text-white p-3 rounded-2xl transition-all border border-white/10 backdrop-blur-sm shadow-lg group">
              <span className="text-xl inline-block group-hover:scale-110 transition-transform">🔑</span>
            </button>
            <button onClick={handleLogout} title="Keluar Aplikasi" className="bg-red-500/20 text-red-300 hover:bg-red-500/40 p-3 rounded-2xl transition-all border border-red-500/30 backdrop-blur-sm shadow-lg group">
              <svg className="w-6 h-6 group-hover:scale-110 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path></svg>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 -mt-14 relative z-20 space-y-8">
        {(userRole === 'Owner' || userRole === 'Super Admin') ? (
          <>
            <div className="bg-white rounded-[32px] p-6 md:p-8 shadow-xl shadow-indigo-100/50 border border-slate-100 relative overflow-hidden flex flex-col items-center text-center">
              <div className="absolute -right-10 -bottom-10 text-9xl opacity-5">💰</div>
              <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Laba Bersih Hari Ini</p>
              <h2 className="text-5xl md:text-6xl font-black text-transparent bg-clip-text bg-gradient-to-br from-indigo-700 to-blue-500 tracking-tighter drop-shadow-sm mb-4">
                Rp {labaBersih.toLocaleString('id-ID')}
              </h2>
              <div className="w-full h-px bg-gradient-to-r from-transparent via-slate-200 to-transparent my-2"></div>
              <div className="grid grid-cols-2 w-full gap-4 mt-2">
                <div className="bg-emerald-50 rounded-2xl p-3 border border-emerald-100">
                  <p className="text-[10px] font-bold text-emerald-600 uppercase mb-0.5">Omset Kotor</p>
                  <p className="text-lg font-black text-emerald-800">Rp {omsetKotor.toLocaleString('id-ID')}</p>
                </div>
                <div className="bg-red-50 rounded-2xl p-3 border border-red-100">
                  <p className="text-[10px] font-bold text-red-600 uppercase mb-0.5">Pengeluaran (Bensin)</p>
                  <p className="text-lg font-black text-red-800">-Rp {totalPengeluaran.toLocaleString('id-ID')}</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-white rounded-[24px] p-5 shadow-sm border border-slate-100 flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center text-xl shrink-0">🏪</div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Toko Dikunjungi</p>
                  <p className="text-2xl font-black text-slate-800 leading-none mt-1">{tokoDikunjungi}</p>
                </div>
              </div>
              <div className="bg-white rounded-[24px] p-5 shadow-sm border border-slate-100 flex items-center gap-4 overflow-hidden">
                <div className="w-12 h-12 rounded-full bg-yellow-100 text-yellow-600 flex items-center justify-center text-xl shrink-0">🏆</div>
                <div className="overflow-hidden">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Top Sales Hari Ini</p>
                  <p className="text-base font-black text-slate-800 leading-none mt-1 truncate">{topSalesName}</p>
                </div>
              </div>
            </div>

            <div className="space-y-6 pt-2">
              {kategoriMenuOwner.map((kategori, kIdx) => (
                <div key={kIdx} className="bg-white p-6 rounded-[32px] shadow-sm border border-slate-100">
                  <h3 className="font-black text-slate-800 text-lg mb-4 flex items-center gap-2">
                    <span className="text-2xl">{kategori.icon}</span> {kategori.judul}
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    {kategori.menu.map((menu, mIdx) => (
                      <button 
                        key={mIdx}
                        onClick={() => navigate(menu.path)}
                        className="bg-slate-50 hover:bg-white rounded-[24px] p-4 shadow-sm border border-slate-100 hover:shadow-lg hover:border-indigo-100 transition-all hover:-translate-y-1 flex flex-col items-start group relative overflow-hidden text-left"
                      >
                        <div className="absolute top-0 right-0 w-12 h-12 bg-white rounded-bl-full -z-10 group-hover:scale-150 transition-transform duration-500"></div>
                        <div className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${menu.color} shadow-md flex items-center justify-center text-lg mb-3 text-white transform group-hover:rotate-6 transition-transform`}>
                          {menu.icon}
                        </div>
                        <h4 className="font-extrabold text-slate-800 text-xs md:text-sm leading-tight mb-1">{menu.title}</h4>
                        <p className="text-[9px] md:text-[10px] font-bold text-slate-400 line-clamp-1">{menu.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>

        ) : userRole === 'Kasir' ? (
          <>
            {/* FITUR ABSENSI DAN SLIP GAJI KASIR */}
            <div className="bg-white rounded-[32px] shadow-xl shadow-teal-100/50 border border-slate-100 relative overflow-hidden flex flex-col md:flex-row mb-6">
              
              <div className="p-6 md:p-8 flex-1 border-b md:border-b-0 md:border-r border-slate-100 relative text-center flex flex-col justify-center items-center">
                <div className="absolute top-0 right-0 w-32 h-32 bg-teal-400 opacity-10 rounded-full blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
                <h2 className="text-sm font-black text-slate-500 uppercase tracking-widest mb-4">Absensi Kehadiran GPS</h2>
                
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
                  className={`w-full py-4 rounded-2xl font-black shadow-lg transition-transform hover:scale-105 active:scale-95 disabled:scale-100 disabled:opacity-50 disabled:cursor-not-allowed
                    ${!statusAbsenHariIni ? 'bg-emerald-500 text-white' : statusAbsenHariIni && !statusAbsenHariIni.waktu_pulang ? 'bg-amber-500 text-white' : 'bg-slate-300 text-slate-500'}`}
                >
                  {!statusAbsenHariIni ? '📸 ABSEN MASUK SEKARANG' : statusAbsenHariIni && !statusAbsenHariIni.waktu_pulang ? '👋 ABSEN PULANG' : 'SELESAI BEKERJA HARI INI'}
                </button>
              </div>

              <div className="p-6 md:p-8 flex-1 bg-slate-50 relative overflow-hidden flex flex-col justify-center">
                <h2 className="text-sm font-black text-slate-500 uppercase tracking-widest mb-4">Estimasi Gaji Bulan Ini</h2>
                
                <div className="space-y-3 mb-4 relative z-10">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-600">Gaji Pokok ({hariMasuk}/{totalHariKerja} hr)</span>
                    <span className="font-black text-slate-800">Rp {formatRupiah(porsiGajiPokok)}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-bold text-slate-600">Uang Makan ({hariMasuk} hr)</span>
                    <span className="font-black text-slate-800">Rp {formatRupiah(uangMakanTerkumpul)}</span>
                  </div>
                  <div className="flex justify-between items-center text-xs border-b border-slate-200 pb-3">
                    <span className="font-bold text-slate-600 flex flex-col">
                      Bonus Omzet 
                      <span className="text-[9px] text-slate-400 font-medium">Target: Rp {formatRupiah(pengaturanKasir.target_omset_bulanan)}</span>
                    </span>
                    <span className={`font-black ${dptBonusOmset ? 'text-emerald-600' : 'text-slate-400'}`}>
                      {dptBonusOmset ? `+Rp ${formatRupiah(bonusOmsetNominal)}` : 'Rp 0'}
                    </span>
                  </div>
                </div>

                <div className="flex justify-between items-end relative z-10">
                  <span className="font-black text-slate-800">TOTAL DITERIMA</span>
                  <span className="font-black text-3xl text-indigo-700">Rp {formatRupiah(estimasiTotalGaji)}</span>
                </div>
                
                {!dptBonusOmset && (
                  <div className="mt-3 bg-blue-100 text-blue-700 text-[10px] p-2 rounded-lg font-bold border border-blue-200">
                    Omzet Terkumpul: Rp {formatRupiah(omsetKasirBulanIni)}. Kurang Rp {formatRupiah(pengaturanKasir.target_omset_bulanan - omsetKasirBulanIni)} lagi untuk cairkan Bonus!
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-[32px] p-6 shadow-sm border border-slate-100 text-center flex justify-between items-center px-8">
              <div className="text-left">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Pemasukan Hari Ini</p>
                <h2 className="text-3xl font-black text-teal-600">Rp {omsetSalesku.toLocaleString('id-ID')}</h2>
              </div>
              <div className="w-16 h-16 bg-teal-50 rounded-full flex items-center justify-center text-3xl">💻</div>
            </div>

            <div className="bg-white p-6 rounded-[32px] shadow-sm border border-slate-100 mt-6">
              <h3 className="font-black text-slate-800 text-lg mb-4 flex items-center gap-2"><span>🛒</span> Jalan Pintas Kasir</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {menuKasir.map((menu, mIdx) => (
                  <button 
                    key={mIdx}
                    onClick={() => navigate(menu.path)}
                    className="bg-slate-50 hover:bg-white rounded-[24px] p-4 shadow-sm border border-slate-100 hover:shadow-lg transition-all hover:-translate-y-1 flex flex-col items-start group relative overflow-hidden text-left"
                  >
                    <div className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${menu.color} shadow-md flex items-center justify-center text-lg mb-3 text-white transform group-hover:rotate-6 transition-transform`}>
                      {menu.icon}
                    </div>
                    <h4 className="font-extrabold text-slate-800 text-xs md:text-sm leading-tight mb-1">{menu.title}</h4>
                    <p className="text-[9px] md:text-[10px] font-bold text-slate-400">{menu.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </>

        ) : (
          <>
            <div className="bg-white rounded-[32px] p-6 md:p-8 shadow-xl shadow-blue-100/50 border border-slate-100 relative overflow-hidden text-center">
              <div className="absolute top-0 right-0 w-32 h-32 bg-blue-400 opacity-10 rounded-full blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
              
              <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Omset Saya Hari Ini</p>
              <h2 className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-br from-blue-600 to-indigo-500 tracking-tighter drop-shadow-sm mb-6">
                Rp {omsetSalesku.toLocaleString('id-ID')}
              </h2>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-left">
                <div className="flex justify-between items-end mb-2">
                  <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">
                    PROGRES BONUS SALES: {sisaProgress.toLocaleString('id-ID')} / {targetBonus.target.toLocaleString('id-ID')} {targetBonus.mode}
                  </span>
                  {bonusDidapat > 0 && (
                    <span className="bg-emerald-100 text-emerald-700 border border-emerald-300 px-2 py-0.5 rounded text-[10px] font-black animate-pulse">
                      🎁 TERKUMPUL: {bonusDidapat} PCS
                    </span>
                  )}
                </div>
                
                <div className="w-full bg-slate-200 rounded-full h-3 overflow-hidden border border-slate-300 shadow-inner">
                  <div 
                    className="bg-gradient-to-r from-indigo-500 to-purple-500 h-3 rounded-full transition-all duration-1000 ease-out"
                    style={{ width: `${progressPersen}%` }}
                  ></div>
                </div>
                <p className="text-[10px] font-bold text-indigo-500 mt-2 text-center italic">
                  Ayo semangat! Kurang {targetBonus.mode === 'Omset' ? `Rp ${(targetBonus.target - sisaProgress).toLocaleString('id-ID')}` : `${targetBonus.target - sisaProgress} Pcs`} lagi untuk bonus tambahan.
                </p>
              </div>

            </div>

            <div className="bg-white p-6 rounded-[32px] shadow-sm border border-slate-100 mt-6">
              <h3 className="font-black text-slate-800 text-lg mb-4 flex items-center gap-2"><span>🛵</span> Jalan Pintas Lapangan</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {menuSalesBiasa.map((menu, mIdx) => (
                  <button 
                    key={mIdx}
                    onClick={() => navigate(menu.path)}
                    className="bg-slate-50 hover:bg-white rounded-[24px] p-4 shadow-sm border border-slate-100 hover:shadow-lg transition-all hover:-translate-y-1 flex flex-col items-start group relative overflow-hidden text-left"
                  >
                    <div className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${menu.color} shadow-md flex items-center justify-center text-lg mb-3 text-white transform group-hover:rotate-6 transition-transform`}>
                      {menu.icon}
                    </div>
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
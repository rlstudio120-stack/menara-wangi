import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy, doc, getDoc } from 'firebase/firestore'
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

  // PERBAIKAN: State Akumulasi Semua Waktu (Bukan Bulanan Lagi)
  const [transaksiSalesAllTime, setTransaksiSalesAllTime] = useState([])
  const [targetBonus, setTargetBonus] = useState({ mode: 'Pcs', target: 50, hadiahPcs: 1 })
  
  const hour = new Date().getHours()
  const sapaan = hour < 11 ? 'Selamat Pagi' : hour < 15 ? 'Selamat Siang' : hour < 18 ? 'Selamat Sore' : 'Selamat Malam'
  const tanggalHariIni = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  useEffect(() => {
    const today = new Date().toISOString().split('T')[0]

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
    }
    fetchPengaturan()

    const unsubTrx = onSnapshot(query(collection(db, 'transaksi'), orderBy('tanggal', 'desc')), (snapshot) => {
      const semua = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      
      // Ambil transaksi hari ini (Untuk Kartu Omset di atas)
      setTransaksiHariIni(semua.filter(t => t.tanggal.startsWith(today)))
      
      // PERBAIKAN: Ambil SEMUA riwayat transaksi milik Sales tersebut tanpa batas waktu
      const trxSalesSaya = semua.filter(t => 
        t.sumber === 'Kanvas (Lapangan)' && 
        (t.petugas || '').trim().toLowerCase() === userNama.trim().toLowerCase()
      )
      setTransaksiSalesAllTime(trxSalesSaya)
    })

    const unsubPeng = onSnapshot(collection(db, 'pengeluaran_sales'), (snapshot) => {
      const semua = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setPengeluaranHariIni(semua.filter(p => p.tanggal.startsWith(today)))
    })

    return () => { unsubTrx(); unsubPeng() }
  }, [userNama])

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
      title: 'Ganti Password',
      input: 'password',
      inputLabel: 'Masukkan password baru Anda',
      inputPlaceholder: 'Minimal 6 karakter',
      showCancelButton: true,
      confirmButtonText: 'Simpan Password',
      inputValidator: (value) => {
        if (!value || value.length < 6) return 'Password minimal 6 karakter!'
      }
    })

    if (newPassword) {
      try {
        const user = auth.currentUser;
        if (user) {
          await updatePassword(user, newPassword)
          Swal.fire('Berhasil!', 'Password telah diperbarui.', 'success')
        } else {
          Swal.fire('Sesi Berakhir', 'Silakan logout dan login ulang untuk mengganti password.', 'error')
        }
      } catch (error) {
        Swal.fire('Gagal', 'Terjadi kesalahan. Pastikan Anda baru saja login sebelum mengganti password.', 'error')
      }
    }
  }

  // ================= KALKULASI DATA =================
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
      topSalesOmset = omset
      topSalesName = nama
    }
  })

  // Omset Hari Ini untuk Sales/Kasir
  const trxSalesku = transaksiHariIni.filter(t => (t.petugas || '').trim().toLowerCase() === userNama.trim().toLowerCase())
  const omsetSalesku = trxSalesku.reduce((sum, t) => sum + (t.omset || 0), 0)

  // ================= RUMUS TARGET BONUS SALES (ALL-TIME) =================
  let pencapaianTotal = 0
  transaksiSalesAllTime.forEach(t => {
    if (targetBonus.mode === 'Omset') {
      pencapaianTotal += (t.omset || 0)
    } else {
      t.items?.forEach(i => { pencapaianTotal += (Number(i.qty) || 0) })
    }
  })

  let bonusDidapat = 0
  let sisaProgress = 0
  let progressPersen = 0

  if (targetBonus.target > 0) {
    bonusDidapat = Math.floor(pencapaianTotal / targetBonus.target) * targetBonus.hadiahPcs
    sisaProgress = pencapaianTotal % targetBonus.target
    progressPersen = (sisaProgress / targetBonus.target) * 100
  }

  // ================= DAFTAR MENU TERKATEGORI =================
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
        { title: 'Akun Pegawai', desc: 'Manajemen Tim', icon: '👨‍💼', path: '/akun', color: 'from-slate-500 to-slate-700' },
        { title: 'Pengaturan', desc: 'Sistem & Toko', icon: '⚙️', path: '/pengaturan', color: 'from-slate-600 to-slate-800' },
        { title: 'Log CCTV', desc: 'Riwayat Aktivitas', icon: '📹', path: '/log', color: 'from-gray-500 to-gray-800' },
      ]
    }
  ]

  const menuKasir = [
    { title: 'Mesin Kasir', desc: 'Transaksi Toko', icon: '💻', path: '/pos', color: 'from-sky-400 to-blue-500' },
    { title: 'Stok Gudang', desc: 'Cek & Atur Stok', icon: '📦', path: '/gudang', color: 'from-blue-400 to-indigo-500' },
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
      
      {/* HEADER MELENGKUNG SUPER MEWAH */}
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
          /* ================= 1. TAMPILAN DASHBOARD OWNER ================= */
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
          /* ================= 2. TAMPILAN DASHBOARD KASIR ================= */
          <>
            <div className="bg-white rounded-[32px] p-6 md:p-8 shadow-xl shadow-teal-100/50 border border-slate-100 text-center relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-teal-400 opacity-10 rounded-full blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
              <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Pemasukan Kasir Hari Ini</p>
              <h2 className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-br from-teal-500 to-emerald-500 tracking-tighter drop-shadow-sm mb-2">
                Rp {omsetSalesku.toLocaleString('id-ID')}
              </h2>
              {omsetSalesku > 0 ? (
                <p className="text-xs font-bold text-emerald-500 bg-emerald-50 inline-block px-3 py-1 rounded-full border border-emerald-100">💻 Mantap! Laris Manis Hari Ini!</p>
              ) : (
                <p className="text-xs font-bold text-slate-400">Belum ada transaksi di kasir.</p>
              )}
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
          /* ================= 3. TAMPILAN DASHBOARD SALES (DENGAN PROGRESS BAR) ================= */
          <>
            <div className="bg-white rounded-[32px] p-6 md:p-8 shadow-xl shadow-blue-100/50 border border-slate-100 relative overflow-hidden text-center">
              <div className="absolute top-0 right-0 w-32 h-32 bg-blue-400 opacity-10 rounded-full blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
              
              <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Omset Saya Hari Ini</p>
              <h2 className="text-5xl font-black text-transparent bg-clip-text bg-gradient-to-br from-blue-600 to-indigo-500 tracking-tighter drop-shadow-sm mb-6">
                Rp {omsetSalesku.toLocaleString('id-ID')}
              </h2>

              {/* PERBAIKAN: PROGRESS BAR BONUS SALES (AKUMULASI TERUS MENERUS) */}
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
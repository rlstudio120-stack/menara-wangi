import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot } from 'firebase/firestore'
import { auth, db } from '../firebase'
import { signOut, updatePassword } from 'firebase/auth'
import Swal from 'sweetalert2'

function Dashboard() {
  const navigate = useNavigate()
  
  const [userRole, setUserRole] = useState(localStorage.getItem('userRole') || '')
  const [userNama, setUserNama] = useState(localStorage.getItem('userNama') || '')
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

  const [stats, setStats] = useState({ produk: 0, pelanggan: 0, outlet: 0, omset: 0 })

  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged((user) => {
      if (!user) {
        navigate('/')
      } else {
        setUserRole(localStorage.getItem('userRole') || 'Owner')
        setUserNama(localStorage.getItem('userNama') || 'Pegawai')
      }
    })
    return () => unsubscribe()
  }, [navigate])

  useEffect(() => {
    if (userRole === 'Owner') {
      const unsubProduk = onSnapshot(collection(db, 'produk'), snap => setStats(prev => ({ ...prev, produk: snap.size })))
      const unsubPelanggan = onSnapshot(collection(db, 'pelanggan'), snap => setStats(prev => ({ ...prev, pelanggan: snap.size })))
      const unsubOutlet = onSnapshot(collection(db, 'outlets'), snap => setStats(prev => ({ ...prev, outlet: snap.size })))
      const unsubTrx = onSnapshot(collection(db, 'transaksi'), snap => {
        let totalOmset = 0
        snap.forEach(doc => { totalOmset += (doc.data().omset || 0) })
        setStats(prev => ({ ...prev, omset: totalOmset }))
      })
      
      return () => { unsubProduk(); unsubPelanggan(); unsubOutlet(); unsubTrx(); }
    }
  }, [userRole])

  const handleLogout = () => {
    Swal.fire({
      title: 'Keluar Sistem?',
      text: 'Anda harus login kembali untuk mengakses data.',
      icon: 'warning', showCancelButton: true, confirmButtonColor: '#d33', confirmButtonText: 'Ya, Logout'
    }).then((result) => {
      if (result.isConfirmed) {
        localStorage.clear()
        signOut(auth)
        navigate('/')
      }
    })
  }

  // ================= FUNGSI GANTI PASSWORD (AMAN) =================
  const handleGantiPassword = async () => {
    const { value: formValues } = await Swal.fire({
      title: 'Ganti Password',
      html:
        '<p style="font-size:12px; margin-bottom:15px; color:#64748b;">Masukkan password baru Anda. Minimal 6 karakter.</p>' +
        '<input id="swal-pw1" type="password" placeholder="Password Baru" class="swal2-input" style="width: 80%; margin-bottom: 10px;">' +
        '<input id="swal-pw2" type="password" placeholder="Ulangi Password Baru" class="swal2-input" style="width: 80%;">',
      focusConfirm: false,
      showCancelButton: true,
      confirmButtonText: 'Simpan Password',
      preConfirm: () => {
        const pw1 = document.getElementById('swal-pw1').value
        const pw2 = document.getElementById('swal-pw2').value
        if (!pw1 || !pw2) { Swal.showValidationMessage('Semua kolom wajib diisi!'); return false; }
        if (pw1.length < 6) { Swal.showValidationMessage('Password minimal 6 karakter!'); return false; }
        if (pw1 !== pw2) { Swal.showValidationMessage('Password tidak cocok!'); return false; }
        return pw1
      }
    })

    if (formValues) {
      const user = auth.currentUser
      if (user) {
        try {
          await updatePassword(user, formValues)
          Swal.fire('Berhasil!', 'Password Anda telah diperbarui. Harap ingat password baru ini.', 'success')
        } catch (error) {
          // Firebase mengharuskan user login baru-baru ini untuk ganti password (alasan keamanan)
          if (error.code === 'auth/requires-recent-login') {
            Swal.fire('Sesi Berakhir', 'Demi keamanan, silakan LOGOUT dan LOGIN kembali, lalu coba ganti password lagi.', 'error')
          } else {
            Swal.fire('Gagal', error.message, 'error')
          }
        }
      }
    }
  }

  const pindahHalaman = (path) => { 
    setIsMobileMenuOpen(false) 
    navigate(path) 
  }

  const menuClass = "hover:bg-slate-800 py-2.5 px-4 rounded-xl font-bold cursor-pointer transition-colors flex items-center gap-3 text-sm"
  const dividerClass = "mt-2 mb-1 border-t border-slate-700/50 pt-2"

  return (
    <div className="h-screen bg-slate-50 flex flex-col md:flex-row font-sans overflow-hidden">
      
      {/* HEADER KHUSUS MOBILE */}
      <div className="md:hidden bg-slate-900 text-white p-4 flex justify-between items-center z-50 shadow-md flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-tr from-indigo-500 to-blue-400 rounded-full flex items-center justify-center font-black text-lg shadow-lg border border-slate-600">
            {userNama ? userNama.charAt(0).toUpperCase() : '?'}
          </div>
          <div>
            <h2 className="text-sm font-black leading-tight">{userNama}</h2>
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-700 uppercase tracking-widest text-slate-300">
              {userRole}
            </span>
          </div>
        </div>
        
        <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className="p-2 focus:outline-none bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors border border-slate-700">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d={isMobileMenuOpen ? "M6 18L18 6M6 6l12 12" : "M4 6h16M4 12h16M4 18h16"}></path>
          </svg>
        </button>
      </div>

      {isMobileMenuOpen && (
        <div className="fixed inset-0 bg-black/60 z-30 md:hidden backdrop-blur-sm transition-opacity" onClick={() => setIsMobileMenuOpen(false)}></div>
      )}

      {/* SIDEBAR MENU */}
      <div className={`fixed md:relative inset-y-0 left-0 transform ${isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"} md:translate-x-0 transition-transform duration-300 ease-in-out z-40 w-64 bg-slate-900 text-white p-5 shadow-2xl flex flex-col justify-between overflow-y-auto h-full`}>
        <div>
          
          <div className="hidden md:block text-center mb-6 pb-6 border-b border-slate-700 relative">
            <div className="w-16 h-16 mx-auto bg-gradient-to-tr from-indigo-500 to-blue-400 rounded-full flex items-center justify-center font-black text-2xl shadow-lg mb-3 border-2 border-slate-700">
              {userNama ? userNama.charAt(0).toUpperCase() : '?'}
            </div>
            <h2 className="text-lg font-black leading-snug">{userNama}</h2>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase tracking-widest mt-1 inline-block ${userRole === 'Owner' ? 'bg-amber-500 text-amber-900' : userRole === 'Kasir' ? 'bg-emerald-500 text-emerald-900' : 'bg-purple-500 text-purple-900'}`}>
              {userRole === 'Owner' && localStorage.getItem('userNama') === 'Owner / Super Admin' ? 'Super Admin' : userRole}
            </span>
          </div>

          <ul className="space-y-1">
            <li onClick={() => pindahHalaman('/dashboard')} className={menuClass}>
              <span className="text-lg w-6 text-center">🏠</span> Beranda
            </li>

            {userRole === 'Owner' && (
              <li onClick={() => pindahHalaman('/gudang')} className={menuClass}>
                <span className="text-lg w-6 text-center">📦</span> Stok Gudang
              </li>
            )}

            {(userRole === 'Owner' || userRole === 'Kasir') && (
              <>
                <li onClick={() => pindahHalaman('/pos')} className={menuClass}>
                  <span className="text-lg w-6 text-center">🛒</span> Mesin Kasir
                </li>
                <li onClick={() => pindahHalaman('/pelanggan')} className={menuClass}>
                  <span className="text-lg w-6 text-center">👥</span> Pelanggan
                </li>
                <li onClick={() => pindahHalaman('/setoran')} className={`${menuClass} text-emerald-400`}>
                  <span className="text-lg w-6 text-center">💰</span> Setoran Kasir
                </li>
              </>
            )}

            {(userRole === 'Owner' || userRole === 'Sales') && (
              <>
                <li onClick={() => pindahHalaman('/kanvas')} className={`${menuClass} ${dividerClass}`}>
                  <span className="text-lg w-6 text-center">🚗</span> Kanvas Lapangan
                </li>
                <li onClick={() => pindahHalaman('/outlet')} className={menuClass}>
                  <span className="text-lg w-6 text-center">🏪</span> Data Outlet
                </li>
                <li onClick={() => pindahHalaman('/rekap-sales')} className={`${menuClass} text-emerald-500`}>
                  <span className="text-lg w-6 text-center">📝</span> Rekap Setoran Hari Ini
                </li>
              </>
            )}

            {userRole === 'Owner' && (
              <>
                <li onClick={() => pindahHalaman('/sales')} className={`${menuClass} text-purple-400 ${dividerClass}`}>
                  <span className="text-lg w-6 text-center">👔</span> Kinerja Sales
                </li>
                <li onClick={() => pindahHalaman('/setoran-sales')} className={`${menuClass} text-purple-400`}>
                  <span className="text-lg w-6 text-center">🎒</span> Pantau Tas Sales
                </li>
                
                <li onClick={() => pindahHalaman('/laporan')} className={`${menuClass} text-blue-400 ${dividerClass}`}>
                  <span className="text-lg w-6 text-center">📊</span> Laporan Keseluruhan
                </li>
                
                <li onClick={() => pindahHalaman('/akun')} className={`${menuClass} text-amber-400 ${dividerClass}`}>
                  <span className="text-lg w-6 text-center">🔐</span> Akun Pegawai
                </li>
                <li onClick={() => pindahHalaman('/pengaturan')} className={`${menuClass} text-amber-400`}>
                  <span className="text-lg w-6 text-center">⚙️</span> Pengaturan Bisnis
                </li>
                <li onClick={() => pindahHalaman('/log')} className={`${menuClass} text-red-400 ${dividerClass}`}>
                  <span className="text-lg w-6 text-center">🛡️</span> Log CCTV
                </li>
              </>
            )}
          </ul>
        </div>
        
        <div className="mt-6 flex flex-col gap-2">
          {/* TOMBOL GANTI PASSWORD */}
          <button onClick={handleGantiPassword} className="bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-bold py-2.5 rounded-xl transition-colors text-sm shadow-md flex items-center justify-center gap-2">
            <span>🔑</span> Ganti Password
          </button>
          
          <button onClick={handleLogout} className="bg-red-500/10 hover:bg-red-500 text-red-400 hover:text-white font-bold py-2.5 rounded-xl transition-colors border border-red-500/30 text-sm shadow-md">
            LOGOUT SYSTEM
          </button>
        </div>
      </div>

      {/* KONTEN UTAMA DASHBOARD */}
      <div className="flex-1 p-5 md:p-10 overflow-y-auto relative bg-slate-50 z-0">
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-indigo-100 rounded-full mix-blend-multiply filter blur-3xl opacity-50 hidden lg:block -translate-y-1/2 translate-x-1/3"></div>

        <div className="relative z-10 max-w-6xl mx-auto">
          
          <div className="relative bg-gradient-to-r from-blue-700 via-indigo-700 to-indigo-900 rounded-[2rem] p-6 md:p-10 shadow-2xl mb-8 overflow-hidden flex items-center justify-between border border-indigo-400/30">
            <div className="absolute top-0 right-0 w-64 h-64 bg-white opacity-10 rounded-full blur-3xl transform translate-x-1/3 -translate-y-1/3"></div>
            <div className="absolute bottom-0 left-0 w-40 h-40 bg-cyan-400 opacity-20 rounded-full blur-2xl transform -translate-x-1/3 translate-y-1/3"></div>
            
            <div className="relative z-20">
              <span className="bg-white/20 text-white text-[10px] md:text-xs font-bold px-3 py-1 rounded-full uppercase tracking-widest mb-4 inline-block backdrop-blur-sm border border-white/20">
                ⭐ Akses {userRole === 'Owner' && localStorage.getItem('userNama') === 'Owner / Super Admin' ? 'Super Admin' : userRole}
              </span>
              <h1 className="text-2xl md:text-4xl lg:text-5xl font-black text-white mb-2 md:mb-4 leading-tight tracking-tight">
                Selamat datang kembali,<br/> 
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 to-emerald-300 drop-shadow-sm">{userNama}!</span>
              </h1>
              <p className="text-indigo-100 font-medium text-xs md:text-sm lg:text-base max-w-xl leading-relaxed">
                {userRole === 'Owner' 
                  ? 'Sistem ERP Hisyam Parfum V2 beroperasi dengan baik. Pantau pergerakan stok, kinerja tim sales, dan grafik penjualan langsung dari dasbor pusat Anda.' 
                  : `Anda berhasil masuk ke lingkungan aman Hisyam Parfum V2. Pilih menu di samping untuk memulai rutinitas kerja Anda hari ini.`}
              </p>
            </div>
            
            <div className="hidden md:block relative z-20 text-7xl lg:text-8xl drop-shadow-2xl opacity-90 transform -rotate-12 hover:rotate-0 transition-transform duration-500 cursor-default">
              🚀
            </div>
          </div>

          {userRole === 'Owner' && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5 mb-8">
              <div className="bg-white p-4 md:p-6 rounded-2xl shadow-sm border border-slate-200 hover:shadow-md transition-shadow">
                <div className="w-10 h-10 md:w-12 md:h-12 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center text-xl md:text-2xl mb-3 md:mb-4">📦</div>
                <p className="text-[10px] md:text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Total Produk</p>
                <h3 className="text-2xl md:text-3xl font-black text-slate-800">{stats.produk} <span className="text-xs font-bold text-slate-400">Item</span></h3>
              </div>
              <div className="bg-white p-4 md:p-6 rounded-2xl shadow-sm border border-slate-200 hover:shadow-md transition-shadow">
                <div className="w-10 h-10 md:w-12 md:h-12 bg-emerald-50 text-emerald-600 rounded-xl flex items-center justify-center text-xl md:text-2xl mb-3 md:mb-4">👥</div>
                <p className="text-[10px] md:text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Pelanggan Aktif</p>
                <h3 className="text-2xl md:text-3xl font-black text-slate-800">{stats.pelanggan} <span className="text-xs font-bold text-slate-400">Orang</span></h3>
              </div>
              <div className="bg-white p-4 md:p-6 rounded-2xl shadow-sm border border-slate-200 hover:shadow-md transition-shadow">
                <div className="w-10 h-10 md:w-12 md:h-12 bg-amber-50 text-amber-600 rounded-xl flex items-center justify-center text-xl md:text-2xl mb-3 md:mb-4">🏪</div>
                <p className="text-[10px] md:text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Mitra Outlet</p>
                <h3 className="text-2xl md:text-3xl font-black text-slate-800">{stats.outlet} <span className="text-xs font-bold text-slate-400">Toko</span></h3>
              </div>
              <div className="bg-white p-4 md:p-6 rounded-2xl shadow-sm border border-slate-200 hover:shadow-md transition-shadow relative overflow-hidden">
                <div className="absolute -right-4 -bottom-4 text-7xl opacity-5">💰</div>
                <div className="w-10 h-10 md:w-12 md:h-12 bg-purple-50 text-purple-600 rounded-xl flex items-center justify-center text-xl md:text-2xl mb-3 md:mb-4">💰</div>
                <p className="text-[10px] md:text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Omset Berjalan</p>
                <h3 className="text-lg md:text-xl lg:text-2xl font-black text-purple-700 tracking-tighter truncate">
                  Rp {stats.omset > 1000000 ? `${(stats.omset/1000000).toFixed(1)} Jt` : stats.omset.toLocaleString('id-ID')}
                </h3>
              </div>
            </div>
          )}

          {userRole !== 'Owner' && (
            <div className="bg-white p-6 md:p-10 rounded-3xl shadow-sm border border-slate-200 flex items-center gap-6">
               <div className="hidden md:flex w-24 h-24 bg-indigo-50 rounded-2xl items-center justify-center text-5xl shrink-0 border border-indigo-100">
                  💼
               </div>
               <div>
                 <h2 className="text-xl font-black text-slate-800 mb-2">Area Kerja {userRole} Aktif</h2>
                 <p className="text-sm md:text-base text-slate-500 font-medium">Buka menu di samping layar Anda (atau klik tombol garis tiga di sudut atas) untuk mulai melakukan pencatatan transaksi hari ini.</p>
               </div>
            </div>
          )}

        </div>
      </div>

    </div>
  )
}

export default Dashboard
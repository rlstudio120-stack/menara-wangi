import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore'
import { auth, db } from '../firebase'
import Swal from 'sweetalert2'

function Login() {
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [logoToko, setLogoToko] = useState('')

  useEffect(() => {
    const fetchLogo = async () => {
      const docToko = await getDoc(doc(db, 'pengaturan', 'toko'))
      if (docToko.exists()) setLogoToko(docToko.data().logo_url || '')
    }
    fetchLogo()
  }, [])

  const handleLogin = async (e) => {
    e.preventDefault()
    setLoading(true)

    try {
      // 1. LOGIK LAMA YANG AMPUH: Ubah username biasa menjadi email (@hisyam.app)
      const formatEmail = username.includes('@') ? username : `${username.replace(/\s+/g, '').toLowerCase()}@hisyam.app`

      const userCredential = await signInWithEmailAndPassword(auth, formatEmail, password)
      const uid = userCredential.user.uid

      // 2. Cek Identitas dan Status di Tabel "users"
      const q = query(collection(db, 'users'), where('uid', '==', uid))
      const querySnapshot = await getDocs(q)

      let roleUser = 'Owner'
      let namaUser = 'Owner / Super Admin'

      if (!querySnapshot.empty) {
        const userData = querySnapshot.docs[0].data()
        
        // 3. Blokir jika Nonaktif!
        if (userData.status === 'Nonaktif') {
          await signOut(auth)
          setLoading(false)
          return Swal.fire('Akses Ditolak!', 'Akun Anda dinonaktifkan oleh Owner.', 'error')
        }

        roleUser = userData.role
        namaUser = userData.nama_lengkap
      }

      // 4. Simpan Role & Nama di memori lokal agar Dashboard tahu siapa yang login
      localStorage.setItem('userRole', roleUser)
      localStorage.setItem('userNama', namaUser)

      Swal.fire({
        toast: true, position: 'top-end', showConfirmButton: false, timer: 1500,
        icon: 'success', title: `Selamat datang, ${namaUser}!`
      })
      navigate('/dashboard')

    } catch (error) {
      Swal.fire({
        icon: 'error', title: 'Akses Ditolak!', 
        text: 'Username atau Password salah. Silakan coba lagi.'
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-100 font-sans p-4 relative overflow-hidden">
      
      {/* ORNAMEN BACKGROUND MEWAH */}
      <div className="absolute top-0 left-0 w-full h-96 bg-slate-900 rounded-b-[60px] shadow-2xl">
        <div className="absolute top-10 right-10 w-64 h-64 bg-indigo-500 opacity-20 rounded-full blur-3xl"></div>
        <div className="absolute bottom-10 left-10 w-48 h-48 bg-blue-500 opacity-20 rounded-full blur-3xl"></div>
      </div>

      {/* KARTU LOGIN */}
      <div className="bg-white w-full max-w-md rounded-[32px] shadow-2xl p-8 relative z-10 border border-slate-100">
        
        <div className="text-center mb-8">
          {/* PEMBARUAN LOGO AGAR TERLIHAT JELAS WALAUPUN WARNA PUTIH */}
          {logoToko ? (
            <div className="w-24 h-24 bg-gradient-to-br from-slate-800 to-slate-900 rounded-[20px] mx-auto flex items-center justify-center shadow-lg mb-5 p-3 border border-slate-700 relative overflow-hidden group hover:scale-105 transition-transform duration-300">
               <div className="absolute top-0 right-0 w-12 h-12 bg-indigo-500 opacity-20 rounded-full blur-xl transform translate-x-1/2 -translate-y-1/2"></div>
               <img src={logoToko} alt="Logo" className="w-full h-full object-contain drop-shadow-md relative z-10" />
            </div>
          ) : (
            <div className="w-24 h-24 bg-gradient-to-br from-indigo-500 to-blue-600 rounded-[20px] mx-auto flex items-center justify-center shadow-lg mb-5 transform rotate-3">
              <span className="text-3xl font-black text-white -rotate-3">ERP</span>
            </div>
          )}
          <h1 className="text-2xl font-black text-slate-800 tracking-tight">Selamat Datang</h1>
          <p className="text-xs font-bold text-slate-400 mt-1">Sistem Manajemen & Distribusi</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5">
          
          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Username / Email</label>
            <input 
              type="text" 
              required 
              value={username} 
              onChange={(e) => setUsername(e.target.value)} 
              placeholder="Masukkan Username Anda"
              className="w-full bg-slate-50 border border-slate-200 px-4 py-3.5 rounded-2xl font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all shadow-inner"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-widest mb-1.5 ml-1">Password</label>
            <div className="relative">
              <input 
                type={showPassword ? "text" : "password"} 
                required 
                value={password} 
                onChange={(e) => setPassword(e.target.value)} 
                placeholder="••••••••"
                className="w-full bg-slate-50 border border-slate-200 px-4 py-3.5 rounded-2xl font-black text-slate-800 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all shadow-inner tracking-wider"
              />
              
              <button 
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-1/2 transform -translate-y-1/2 text-slate-400 hover:text-indigo-600 focus:outline-none transition-colors"
              >
                {showPassword ? (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" /></svg>
                )}
              </button>
            </div>
          </div>

          <button 
            type="submit" 
            disabled={loading}
            className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-4 rounded-2xl shadow-lg hover:shadow-xl transition-all transform hover:-translate-y-0.5 mt-2 flex items-center justify-center gap-2"
          >
            {loading ? 'Memeriksa Data...' : 'Masuk ke Sistem'} 
            {!loading && <span className="text-xl">➔</span>}
          </button>
          
        </form>

        <p className="text-center text-[10px] font-bold text-slate-400 mt-8">
          Aplikasi Internal Perusahaan &copy; {new Date().getFullYear()}
        </p>
      </div>

    </div>
  )
}

export default Login
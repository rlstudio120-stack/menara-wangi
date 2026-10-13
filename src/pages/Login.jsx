import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { collection, query, where, getDocs } from 'firebase/firestore'
import { auth, db } from '../firebase'
import Swal from 'sweetalert2'

function Login() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const navigate = useNavigate()

  const handleLogin = async (e) => {
    e.preventDefault()
    Swal.showLoading()

    try {
      // 1. Trik mengubah username biasa menjadi email (untuk lolos Firebase)
      // Jika pengguna adalah Owner lama yang memakai email asli (@), biarkan saja.
      const formatEmail = username.includes('@') ? username : `${username.replace(/\s+/g, '').toLowerCase()}@hisyam.app`

      const userCredential = await signInWithEmailAndPassword(auth, formatEmail, password)
      const uid = userCredential.user.uid

      // 2. Cek Identitas dan Status di Tabel "users"
      const q = query(collection(db, 'users'), where('uid', '==', uid))
      const querySnapshot = await getDocs(q)

      if (!querySnapshot.empty) {
        const userData = querySnapshot.docs[0].data()
        
        // 3. Blokir jika Nonaktif!
        if (userData.status === 'Nonaktif') {
          await signOut(auth)
          return Swal.fire('Akses Ditolak!', 'Akun Anda dinonaktifkan oleh Owner.', 'error')
        }

        // 4. Simpan Role & Nama di memori lokal agar Dashboard tahu siapa yang login
        localStorage.setItem('userRole', userData.role)
        localStorage.setItem('userNama', userData.nama_lengkap)
      } else {
        // Jika yang login adalah Owner (karena akun lama tidak ada di tabel users)
        localStorage.setItem('userRole', 'Owner')
        localStorage.setItem('userNama', 'Owner / Super Admin')
      }

      Swal.close()
      navigate('/dashboard')
    } catch (error) {
      Swal.fire('Gagal Login', 'Username atau Password salah!', 'error')
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4 font-sans relative overflow-hidden">
      {/* Ornamen Latar */}
      <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-indigo-500/20 rounded-full blur-3xl"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-emerald-500/20 rounded-full blur-3xl"></div>

      <div className="bg-white/80 backdrop-blur-xl p-8 md:p-10 rounded-[32px] shadow-2xl w-full max-w-md relative z-10 border border-white">
        <div className="text-center mb-8">
          <div className="w-20 h-20 bg-gradient-to-tr from-indigo-600 to-blue-500 rounded-2xl mx-auto mb-4 flex items-center justify-center shadow-lg transform rotate-3">
            <span className="text-4xl text-white font-black">H</span>
          </div>
          <h1 className="text-2xl font-black text-slate-800">Hisyam Parfum V2</h1>
          <p className="text-slate-500 text-sm font-medium mt-1">Sistem ERP & Manajemen Kasir</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-2 uppercase tracking-wider">Username</label>
            <input 
              type="text" 
              value={username} 
              onChange={(e) => setUsername(e.target.value)} 
              className="w-full border-2 border-slate-200 bg-slate-50 p-3.5 rounded-xl focus:outline-none focus:border-indigo-500 focus:bg-white transition-all font-bold text-slate-800" 
              placeholder="Ketik username Anda..." 
              required 
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-2 uppercase tracking-wider">Password</label>
            <input 
              type="password" 
              value={password} 
              onChange={(e) => setPassword(e.target.value)} 
              className="w-full border-2 border-slate-200 bg-slate-50 p-3.5 rounded-xl focus:outline-none focus:border-indigo-500 focus:bg-white transition-all font-bold text-slate-800" 
              placeholder="••••••••" 
              required 
            />
          </div>
          <button 
            type="submit" 
            className="w-full bg-slate-800 hover:bg-slate-900 text-white font-bold py-4 rounded-xl shadow-lg transition-transform hover:-translate-y-1 mt-2"
          >
            Masuk ke Sistem
          </button>
        </form>
      </div>
    </div>
  )
}

export default Login
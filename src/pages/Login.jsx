import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { auth } from '../firebase'

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const handleLogin = async (e) => {
    e.preventDefault()
    setLoading(true)

    try {
      await signInWithEmailAndPassword(auth, email, password)
      navigate('/dashboard')
    } catch (error) {
      alert('Akses Ditolak! Email atau Password salah.')
      console.error(error.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    /* BACKGROUND GRADASI WARNA YANG HIDUP & ELEGAN */
    <div className="min-h-screen flex justify-center items-center p-4 bg-gradient-to-br from-indigo-900 via-blue-800 to-cyan-700 relative overflow-hidden">
      
      {/* Ornamen Latar Belakang (Efek Cahaya Halus) */}
      <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-blue-500 rounded-full mix-blend-overlay filter blur-[100px] opacity-50 animate-pulse"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-cyan-400 rounded-full mix-blend-overlay filter blur-[100px] opacity-40"></div>

      {/* KOTAK LOGIN DENGAN EFEK KACA (GLASSMORPHISM) */}
      <div className="w-full max-w-sm bg-white/95 backdrop-blur-md rounded-[24px] shadow-2xl overflow-hidden z-10 border border-white/20">
        
        {/* HEADER / LOGO BRAND */}
        <div className="pt-8 pb-5 text-center px-6">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-600 to-cyan-500 shadow-lg text-white mb-4 rotate-3 hover:rotate-0 transition-transform">
            <span className="text-2xl font-black tracking-tighter">HP</span>
          </div>
          {/* Ukuran font disesuaikan agar proporsional dan tidak terlalu besar */}
          <h1 className="text-xl font-extrabold text-slate-800 tracking-tight">Hisyam Parfum</h1>
          <p className="text-xs font-semibold text-slate-500 mt-1 bg-slate-100 inline-block px-3 py-1 rounded-full border border-slate-200">
            Sistem Manajemen V2
          </p>
        </div>

        {/* FORMULIR LOGIN */}
        <div className="px-8 pb-8 pt-2">
          <form onSubmit={handleLogin} className="space-y-4">
            
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5 ml-1 uppercase tracking-wider">
                Email Pengguna
              </label>
              <input 
                type="email" 
                className="w-full px-4 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-slate-50 text-slate-800 font-medium transition-all" 
                placeholder="nama@email.com" 
                value={email} 
                onChange={(e) => setEmail(e.target.value)} 
                required 
              />
            </div>
            
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1.5 ml-1 uppercase tracking-wider">
                Password
              </label>
              <input 
                type="password" 
                className="w-full px-4 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent bg-slate-50 text-slate-800 font-medium transition-all" 
                placeholder="••••••••" 
                value={password} 
                onChange={(e) => setPassword(e.target.value)} 
                required 
              />
            </div>
            
            <button 
              type="submit" 
              disabled={loading}
              className={`w-full font-bold py-3 px-4 text-sm rounded-xl shadow-lg transform transition-all duration-200 mt-4 flex justify-center items-center
                ${loading ? 'bg-slate-400 text-white cursor-wait' : 'bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white hover:-translate-y-0.5'}`}
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Memverifikasi...
                </span>
              ) : (
                'Masuk ke Sistem'
              )}
            </button>
          </form>
          
          <div className="mt-8 text-center border-t border-slate-100 pt-4">
            <p className="text-[10px] text-slate-400 font-bold tracking-wider">
              © 2026 HISYAM PARFUM V2
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Login
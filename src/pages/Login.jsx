import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

function Login() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const navigate = useNavigate() // Mesin pindah halaman

  const handleLogin = (e) => {
    e.preventDefault()
    // Nanti kita hubungkan ke database sungguhan, sekarang kita buat langsung sukses:
    navigate('/dashboard') 
  }

  return (
    <div className="min-h-screen bg-slate-100 flex justify-center items-center p-4">
      <div className="w-full max-w-md bg-white rounded-[30px] shadow-2xl overflow-hidden">
        
        <div className="bg-gradient-to-br from-indigo-600 to-blue-800 p-8 text-center text-white">
          <h1 className="text-3xl font-extrabold tracking-widest mb-1 drop-shadow-md">HISYAM</h1>
          <h1 className="text-xl font-bold tracking-widest text-blue-200 mb-2">PARFUM</h1>
          <p className="text-indigo-100 text-xs font-medium bg-white/20 inline-block px-3 py-1 rounded-full">Kasir & Manajemen V2</p>
        </div>

        <div className="p-8">
          <h2 className="text-xl font-bold text-gray-800 mb-6 text-center">Silakan Login</h2>
          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-sm font-semibold text-gray-600 mb-1 ml-1">Username</label>
              <input type="text" className="w-full px-5 py-3 rounded-2xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50 text-gray-800 font-bold" placeholder="Masukkan username..." value={username} onChange={(e) => setUsername(e.target.value)} required />
            </div>
            <div>
              <label className="block text-sm font-semibold text-gray-600 mb-1 ml-1">Password</label>
              <input type="password" className="w-full px-5 py-3 rounded-2xl border border-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-slate-50 text-gray-800" placeholder="Masukkan password..." value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            <button type="submit" className="w-full bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white font-bold py-3.5 px-4 rounded-2xl shadow-lg transform hover:scale-[1.02] transition-all duration-200 mt-2">Masuk Sekarang</button>
          </form>
          <div className="mt-8 text-center"><p className="text-xs text-gray-400 font-medium">© 2026 Hisyam Parfum. All rights reserved.</p></div>
        </div>
      </div>
    </div>
  )
}

export default Login
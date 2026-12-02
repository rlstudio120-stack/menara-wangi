import { useState, useEffect } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from './firebase'

import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import POS from './pages/POS'
import Gudang from './pages/Gudang'
import Laporan from './pages/Laporan'
import Pelanggan from './pages/Pelanggan'
import LogAktivitas from './pages/LogAktivitas'
import Pengaturan from './pages/Pengaturan'
import ManajemenAkun from './pages/ManajemenAkun'
import BagiHasil from './pages/BagiHasil'
import Absensi from './pages/Absensi'

function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser)
      setLoading(false)
    })
    return () => unsubscribe()
  }, [])

  if (loading) {
    return (
      <div className="h-screen flex justify-center items-center bg-slate-100 font-sans">
        <h1 className="text-xl font-bold text-indigo-900 animate-pulse">Memverifikasi Keamanan...</h1>
      </div>
    )
  }

  const ProtectedRoute = ({ children }) => {
    if (!user) {
      return <Navigate to="/" replace />
    }
    return children
  }

  return (
    <Router>
      <Routes>
        <Route path="/" element={user ? <Navigate to="/dashboard" replace /> : <Login />} />

        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/pos" element={<ProtectedRoute><POS /></ProtectedRoute>} />
        <Route path="/gudang" element={<ProtectedRoute><Gudang /></ProtectedRoute>} />
        <Route path="/laporan" element={<ProtectedRoute><Laporan /></ProtectedRoute>} />
        <Route path="/pelanggan" element={<ProtectedRoute><Pelanggan /></ProtectedRoute>} />
        <Route path="/log" element={<ProtectedRoute><LogAktivitas /></ProtectedRoute>} />
        <Route path="/pengaturan" element={<ProtectedRoute><Pengaturan /></ProtectedRoute>} />
        <Route path="/akun" element={<ProtectedRoute><ManajemenAkun /></ProtectedRoute>} />
        <Route path="/bagihasil" element={<ProtectedRoute><BagiHasil /></ProtectedRoute>} />
        <Route path="/absensi" element={<ProtectedRoute><Absensi /></ProtectedRoute>} />

        {/* Fallback jika rute tidak ditemukan */}
        <Route path="*" element={<Navigate to={user ? '/dashboard' : '/'} replace />} />
      </Routes>
    </Router>
  )
}

export default App
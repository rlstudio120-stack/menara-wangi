import { useState, useEffect } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
// Import mesin pengecek status login dari Firebase
import { onAuthStateChanged } from 'firebase/auth'
import { auth } from './firebase'

import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import POS from './pages/POS'
import Gudang from './pages/Gudang'
import Laporan from './pages/Laporan'
import Pelanggan from './pages/Pelanggan'
import Setoran from './pages/Setoran'
import Outlet from './pages/Outlet'
import Kanvas from './pages/Kanvas'
import Sales from './pages/Sales'
import LogAktivitas from './pages/LogAktivitas'
import SetoranSales from './pages/SetoranSales'
import Pengaturan from './pages/Pengaturan'
import ManajemenAkun from './pages/ManajemenAkun'
import RekapSales from './pages/RekapSales'
import BagiHasil from './pages/BagiHasil'
import ImportData from './pages/ImportData'
import Absensi from './pages/Absensi'

function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  // Memantau terus-menerus apakah ada akun yang sedang aktif di Firebase
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser)
      setLoading(false)
    })
    return () => unsubscribe()
  }, [])

  // Tampilan layar jeda saat sistem sedang mengecek KTP (loading)
  if (loading) {
    return (
      <div className="h-screen flex justify-center items-center bg-slate-100 font-sans">
        <h1 className="text-xl font-bold text-indigo-900 animate-pulse">Memverifikasi Keamanan...</h1>
      </div>
    )
  }

  // ================= KOMPONEN SATPAM =================
  // Jika tidak punya akses (user kosong), tendang paksa ke halaman Login ("/")
  const ProtectedRoute = ({ children }) => {
    if (!user) {
      return <Navigate to="/" replace />
    }
    return children
  }

  return (
    <Router>
      <Routes>
        {/* Jika sudah login, halangi akses ke halaman Login dan lempar ke Dashboard */}
        <Route path="/" element={user ? <Navigate to="/dashboard" replace /> : <Login />} />
        
        {/* Halaman-halaman di bawah ini dijaga ketat oleh Satpam (ProtectedRoute) */}
        <Route path="/dashboard" element={
          <ProtectedRoute>
            <Dashboard />
          </ProtectedRoute>
        } />
        
        <Route path="/pos" element={
          <ProtectedRoute>
            <POS />
          </ProtectedRoute>
        } />
        
        <Route path="/gudang" element={
          <ProtectedRoute>
            <Gudang />
          </ProtectedRoute>
        } />
        
        <Route path="/laporan" element={
          <ProtectedRoute>
            <Laporan />
          </ProtectedRoute>
        } />

        <Route path="/pelanggan" element={<ProtectedRoute><Pelanggan /></ProtectedRoute>} />
        <Route path="/setoran" element={<ProtectedRoute><Setoran /></ProtectedRoute>} />
        <Route path="/outlet" element={<ProtectedRoute><Outlet /></ProtectedRoute>} />
        <Route path="/kanvas" element={<ProtectedRoute><Kanvas /></ProtectedRoute>} />
        <Route path="/sales" element={<ProtectedRoute><Sales /></ProtectedRoute>} />
        <Route path="/log" element={<ProtectedRoute><LogAktivitas /></ProtectedRoute>} />
        <Route path="/setoran" element={<ProtectedRoute><SetoranSales /></ProtectedRoute>} />
        <Route path="/setoran-sales" element={<ProtectedRoute><SetoranSales /></ProtectedRoute>} />
        <Route path="/pengaturan" element={<ProtectedRoute><Pengaturan /></ProtectedRoute>} />
        <Route path="/akun" element={<ProtectedRoute><ManajemenAkun /></ProtectedRoute>} />
        <Route path="/rekap-sales" element={<ProtectedRoute><RekapSales /></ProtectedRoute>} />
        <Route path="/bagihasil" element={<ProtectedRoute><BagiHasil /></ProtectedRoute>} />
        <Route path="/import" element={<ImportData />} />
        <Route path="/absensi" element={<Absensi />} />
      </Routes>
    </Router>
  )
}

export default App
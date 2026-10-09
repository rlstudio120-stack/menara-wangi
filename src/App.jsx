import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import POS from './pages/POS'
import Gudang from './pages/Gudang' // 1. Import file Gudang

function App() {
  return (
    <Router>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/pos" element={<POS />} />
        <Route path="/gudang" element={<Gudang />} /> {/* 2. Tambahkan rute ini */}
      </Routes>
    </Router>
  )
}

export default App
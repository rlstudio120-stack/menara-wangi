import { useNavigate } from 'react-router-dom'

function Dashboard() {
  const navigate = useNavigate()

  const handleLogout = () => {
    navigate('/') // Kembali ke halaman login
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row font-sans">
      
      {/* SIDEBAR (Hanya Tampil di Layar Lebar/PC) */}
      <div className="hidden md:flex w-64 bg-indigo-900 text-white flex-col shadow-2xl z-10">
        <div className="p-6 text-center border-b border-indigo-800">
          <h2 className="text-2xl font-extrabold tracking-wider drop-shadow-md">HISYAM</h2>
          <p className="text-sm text-indigo-300">Workspace V2</p>
        </div>
        <div className="flex-1 p-4">
          <ul className="space-y-2">
            <li className="bg-indigo-800/80 p-3 rounded-xl font-bold cursor-pointer transition-colors shadow-sm text-sm">🏠 Dashboard Utama</li>
            <li onClick={() => navigate('/pos')} className="hover:bg-indigo-800/50 p-3 rounded-xl font-bold cursor-pointer transition-colors text-indigo-200 text-sm">🛒 Mesin Kasir (POS)</li>
            <li onClick={() => navigate('/gudang')} className="hover:bg-indigo-800/50 p-3 rounded-xl font-bold cursor-pointer transition-colors text-indigo-200 text-sm">📦 Stok Gudang</li>
            <li onClick={() => navigate('/laporan')} className="hover:bg-indigo-800/50 p-3 rounded-xl font-bold cursor-pointer transition-colors text-indigo-200 text-sm">📊 Laporan Rinci</li>
          </ul>
        </div>
        <div className="p-4">
          <button onClick={handleLogout} className="w-full bg-red-500/90 hover:bg-red-600 text-white p-3 rounded-xl font-bold transition-colors text-sm shadow-md">Keluar (Logout)</button>
        </div>
      </div>

      {/* AREA KONTEN UTAMA */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        {/* Header Atas (Mobile & PC) */}
        <div className="bg-white p-4 shadow-sm flex justify-between items-center z-10">
          <h1 className="text-xl font-bold text-slate-800">Dashboard Owner</h1>
          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-bold text-slate-800">Raden Lukman H.</p>
              <p className="text-xs text-slate-500">Owner</p>
            </div>
            <div className="h-10 w-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold border-2 border-indigo-200">
              RL
            </div>
          </div>
        </div>

        {/* Isi Konten (Bisa di-scroll) */}
        <div className="flex-1 p-6 overflow-y-auto bg-slate-100">
          <div className="bg-gradient-to-r from-blue-500 to-indigo-600 rounded-2xl p-6 text-white shadow-lg mb-6">
             <h2 className="text-2xl font-bold mb-2">Selamat Datang di Sistem V2! 🚀</h2>
             <p className="text-blue-100">Ini adalah pusat kendali baru bisnis Anda. Lebih cepat, lebih ringan, dan siap dijadikan aplikasi Android/iOS.</p>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
              <p className="text-sm text-slate-500 font-bold">Omset Hari Ini</p>
              <h3 className="text-2xl font-extrabold text-slate-800 mt-1">Rp 0</h3>
            </div>
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
              <p className="text-sm text-slate-500 font-bold">Total Transaksi</p>
              <h3 className="text-2xl font-extrabold text-slate-800 mt-1">0 Struk</h3>
            </div>
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
              <p className="text-sm text-slate-500 font-bold">Pengeluaran</p>
              <h3 className="text-2xl font-extrabold text-red-500 mt-1">- Rp 0</h3>
            </div>
          </div>
        </div>
      </div>

    </div>
  )
}

export default Dashboard
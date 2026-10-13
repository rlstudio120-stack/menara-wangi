import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc } from 'firebase/firestore'
import { signOut } from 'firebase/auth'
import { db, auth } from '../firebase'

function Dashboard() {
  const navigate = useNavigate()
  
  // State Kalkulasi
  const [omsetHariIni, setOmsetHariIni] = useState(0)
  const [totalTrxHariIni, setTotalTrxHariIni] = useState(0)
  const [pengeluaranHariIni, setPengeluaranHariIni] = useState(0)
  const [labaKotorHariIni, setLabaKotorHariIni] = useState(0) 

  // State Modal Pengeluaran
  const [showModalKeluar, setShowModalKeluar] = useState(false)
  const [formKeluar, setFormKeluar] = useState({ sumber: 'Toko Fisik', ket: '', nominal: '' })

  // ================= STATE MENU MOBILE (BARU) =================
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)

  // ================= RUMUS FORMAT TITIK RIBUAN =================
  const formatRibuan = (angka) => {
    if (!angka) return ''
    const raw = angka.toString().replace(/\D/g, '')
    return raw ? parseInt(raw, 10).toLocaleString('id-ID') : ''
  }

  const parseRibuan = (angkaString) => {
    if (!angkaString) return 0
    return parseInt(angkaString.toString().replace(/\./g, ''), 10) || 0
  }

  // ================= BACA & HITUNG DATA FIREBASE =================
  useEffect(() => {
    const hariIni = new Date().toISOString().split('T')[0]

    const unsubTrx = onSnapshot(collection(db, 'transaksi'), (snapshot) => {
      let hitungOmset = 0
      let hitungTrx = 0
      let hitungLabaKotor = 0

      snapshot.docs.forEach(doc => {
        const data = doc.data()
        if (data.tanggal && data.tanggal.startsWith(hariIni)) {
          hitungOmset += (data.omset || 0)
          hitungLabaKotor += (data.laba || 0) 
          hitungTrx += 1
        }
      })
      setOmsetHariIni(hitungOmset)
      setLabaKotorHariIni(hitungLabaKotor)
      setTotalTrxHariIni(hitungTrx)
    })

    const unsubKeluar = onSnapshot(collection(db, 'pengeluaran'), (snapshot) => {
      let hitungKeluar = 0
      snapshot.docs.forEach(doc => {
        const data = doc.data()
        if (data.tanggal && data.tanggal.startsWith(hariIni)) {
          hitungKeluar += (data.nominal || 0)
        }
      })
      setPengeluaranHariIni(hitungKeluar)
    })

    return () => {
      unsubTrx()
      unsubKeluar()
    }
  }, [])

  const labaBersih = labaKotorHariIni - pengeluaranHariIni

  // ================= SIMPAN PENGELUARAN =================
  const handleSimpanPengeluaran = async () => {
    const nominalAngka = parseRibuan(formKeluar.nominal)
    
    if (!formKeluar.ket || nominalAngka <= 0) {
      return alert('Keterangan dan Nominal wajib diisi dengan benar!')
    }

    try {
      await addDoc(collection(db, 'pengeluaran'), {
        tanggal: new Date().toISOString(),
        sumber: formKeluar.sumber,
        ket: formKeluar.ket,
        nominal: nominalAngka
      })
      alert('Pengeluaran berhasil dicatat!')
      setShowModalKeluar(false)
      setFormKeluar({ sumber: 'Toko Fisik', ket: '', nominal: '' })
    } catch (error) {
      alert('Gagal mencatat pengeluaran: ' + error.message)
    }
  }

  // ================= LOGOUT =================
  const handleLogout = async () => {
    try {
      await signOut(auth)
      navigate('/')
    } catch (error) {
      alert('Gagal logout: ' + error.message)
    }
  }

  // Fungsi navigasi sambil menutup menu di HP
  const pindahHalaman = (path) => {
    setIsSidebarOpen(false)
    navigate(path)
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row font-sans relative overflow-hidden">
      
      {/* ================= BACKGROUND GELAP (OVERLAY) SAAT MENU BUKA DI HP ================= */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-40 md:hidden transition-opacity"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* ================= SIDEBAR (MENU KIRI) ================= */}
      <div className={`fixed inset-y-0 left-0 transform ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'} md:relative md:translate-x-0 transition-transform duration-300 ease-in-out w-72 md:w-64 bg-indigo-900 text-white flex flex-col shadow-2xl z-50`}>
        <div className="p-6 border-b border-indigo-800 flex justify-between items-center md:block text-center md:text-center">
          <div className="w-full text-left md:text-center">
            <h2 className="text-2xl font-extrabold tracking-wider drop-shadow-md">HISYAM</h2>
            <p className="text-sm text-indigo-300">Workspace V2</p>
          </div>
          {/* Tombol Tutup Khusus HP */}
          <button onClick={() => setIsSidebarOpen(false)} className="md:hidden bg-indigo-800/50 p-2 rounded-lg text-indigo-200 hover:text-white">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
          </button>
        </div>
        <div className="flex-1 p-4 overflow-y-auto">
          <ul className="space-y-2">
            <li onClick={() => pindahHalaman('/dashboard')} className="bg-indigo-800/80 p-3 rounded-xl font-bold cursor-pointer transition-colors shadow-sm text-sm">🏠 Dashboard Utama</li>
            <li onClick={() => pindahHalaman('/pos')} className="hover:bg-indigo-800/50 p-3 rounded-xl font-bold cursor-pointer transition-colors text-indigo-200 text-sm">🛒 Mesin Kasir (POS)</li>
            <li onClick={() => pindahHalaman('/gudang')} className="hover:bg-indigo-800/50 p-3 rounded-xl font-bold cursor-pointer transition-colors text-indigo-200 text-sm">📦 Stok Gudang</li>
            <li onClick={() => pindahHalaman('/pelanggan')} className="hover:bg-indigo-800/50 p-3 rounded-xl font-bold cursor-pointer transition-colors text-indigo-200 text-sm">👥 Data Pelanggan</li>
            <li onClick={() => pindahHalaman('/sales')} className="hover:bg-indigo-800/50 p-3 rounded-xl font-bold cursor-pointer transition-colors text-indigo-200 text-sm">👔 Tim Sales & Kinerja</li>
            <li onClick={() => pindahHalaman('/outlet')} className="hover:bg-indigo-800/50 p-3 rounded-xl font-bold cursor-pointer transition-colors text-indigo-200 text-sm">🏪 Data Outlet (Lapangan)</li>
            <li onClick={() => pindahHalaman('/kanvas')} className="hover:bg-indigo-800/50 p-3 rounded-xl font-bold cursor-pointer transition-colors text-indigo-200 text-sm">🛵 Kanvas & Penagihan</li>
            <li onClick={() => pindahHalaman('/laporan')} className="hover:bg-indigo-800/50 p-3 rounded-xl font-bold cursor-pointer transition-colors text-indigo-200 text-sm">📊 Laporan Rinci</li>
            <li onClick={() => pindahHalaman('/setoran')} className="hover:bg-indigo-800/50 p-3 rounded-xl font-bold cursor-pointer transition-colors text-indigo-200 text-sm">🔐 Setoran & Shift</li>
            <li onClick={() => pindahHalaman('/setoran-sales')} className="hover:bg-indigo-800/50 p-3 rounded-xl font-bold cursor-pointer transition-colors text-indigo-200 text-sm">💰 Setoran & Pantau Tas Sales</li>
            <li onClick={() => pindahHalaman('/pengaturan')} className="hover:bg-indigo-800/50 p-3 rounded-xl font-bold cursor-pointer transition-colors text-indigo-200 text-sm">⚙️ Pengaturan Bisnis</li>
            <li onClick={() => pindahHalaman('/log')} className="hover:bg-indigo-800/50 p-3 rounded-xl font-bold cursor-pointer transition-colors text-indigo-200 text-sm flex justify-between items-center mt-4 border-t border-indigo-800 pt-4">
            <span>🛡️ Log Aktivitas</span>
            </li>
          </ul>
          
        </div>
        <div className="p-4 border-t border-indigo-800">
          <button onClick={handleLogout} className="w-full bg-red-500/90 hover:bg-red-600 text-white p-3 rounded-xl font-bold transition-colors text-sm shadow-md">Keluar (Logout)</button>
        </div>
      </div>

      {/* ================= AREA KONTEN UTAMA ================= */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        
        {/* HEADER */}
        <div className="bg-white p-4 shadow-sm flex justify-between items-center z-10">
          <div className="flex items-center gap-3">
            {/* TOMBOL HAMBURGER MENU (HANYA MUNCUL DI HP) */}
            <button 
              onClick={() => setIsSidebarOpen(true)} 
              className="md:hidden p-2.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-xl transition-colors"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16"></path></svg>
            </button>
            <h1 className="text-xl font-bold text-slate-800 hidden sm:block">Dashboard Owner</h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button onClick={() => setShowModalKeluar(true)} className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 px-3 py-2 sm:px-4 sm:py-2 rounded-xl font-bold text-xs sm:text-sm transition-colors">
              - Pengeluaran
            </button>
            <div className="text-right hidden sm:block">
              <p className="text-sm font-bold text-slate-800">Raden Lukman H.</p>
              <p className="text-xs text-slate-500">Owner</p>
            </div>
            <div className="h-10 w-10 rounded-full bg-indigo-100 flex items-center justify-center text-indigo-700 font-bold border-2 border-indigo-200 flex-shrink-0">RL</div>
          </div>
        </div>

        {/* ISI DASHBOARD */}
        <div className="flex-1 p-4 md:p-6 overflow-y-auto bg-slate-100">
          <div className="bg-gradient-to-r from-blue-500 to-indigo-600 rounded-2xl p-6 text-white shadow-lg mb-6">
             <h2 className="text-2xl font-bold mb-2">Selamat Datang, Bos! 🚀</h2>
             <p className="text-blue-100 text-sm md:text-base">Pantau pergerakan dan kesehatan bisnis Hisyam Parfum secara *Real-Time*.</p>
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 relative overflow-hidden group">
              <p className="text-sm text-slate-500 font-bold">Omset Hari Ini</p>
              <h3 className="text-2xl font-black text-slate-800 mt-1">Rp {omsetHariIni.toLocaleString('id-ID')}</h3>
            </div>
            
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 relative overflow-hidden group">
              <p className="text-sm text-slate-500 font-bold">Total Transaksi</p>
              <h3 className="text-2xl font-black text-slate-800 mt-1">{totalTrxHariIni} <span className="text-sm font-bold text-slate-400">Struk</span></h3>
            </div>
            
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 relative overflow-hidden group">
              <p className="text-sm text-slate-500 font-bold">Pengeluaran Hari Ini</p>
              <h3 className="text-2xl font-black text-red-500 mt-1">- Rp {pengeluaranHariIni.toLocaleString('id-ID')}</h3>
            </div>

            <div className={`p-5 rounded-2xl shadow-lg border relative overflow-hidden group text-white ${labaBersih >= 0 ? 'bg-gradient-to-br from-emerald-500 to-teal-600 border-emerald-400' : 'bg-gradient-to-br from-red-500 to-rose-600 border-red-400'}`}>
              <div className="absolute top-0 right-0 p-4 opacity-20">
                <svg className="w-12 h-12" fill="currentColor" viewBox="0 0 20 20"><path d="M2 10a8 8 0 018-8v8h8a8 8 0 11-16 0z"></path><path d="M12 2.252A8.014 8.014 0 0117.748 8H12V2.252z"></path></svg>
              </div>
              <p className="text-sm font-bold opacity-90">Laba Bersih Hari Ini</p>
              <h3 className="text-3xl font-black mt-1">
                {labaBersih < 0 ? '-' : ''}Rp {Math.abs(labaBersih).toLocaleString('id-ID')}
              </h3>
            </div>
          </div>
        </div>
      </div>

      {/* ================= MODAL PENGELUARAN ================= */}
      {showModalKeluar && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="bg-red-600 p-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-lg">Catat Pengeluaran</h3>
              <button onClick={() => setShowModalKeluar(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 flex items-center justify-center font-bold">X</button>
            </div>
            
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-600 mb-1">Sumber Pengeluaran</label>
                <select value={formKeluar.sumber} onChange={e => setFormKeluar({...formKeluar, sumber: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-bold">
                  <option value="Toko Fisik">Toko Fisik (Kasir)</option>
                  <option value="Operasional Gudang">Operasional Gudang</option>
                  <option value="Lain-lain">Lain-lain</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-600 mb-1">Keterangan / Keperluan</label>
                <input type="text" value={formKeluar.ket} onChange={e => setFormKeluar({...formKeluar, ket: e.target.value})} placeholder="Contoh: Beli bensin, Aqua galon..." className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-medium" />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-600 mb-1">Nominal (Rp)</label>
                <input type="text" inputMode="numeric" value={formKeluar.nominal} onChange={e => setFormKeluar({...formKeluar, nominal: formatRibuan(e.target.value)})} placeholder="Masukkan angka..." className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-red-500 font-bold text-xl text-red-600" />
              </div>
              <button onClick={handleSimpanPengeluaran} className="w-full bg-red-600 hover:bg-red-700 text-white py-4 rounded-xl font-bold text-lg shadow-md transition-all mt-4">
                Simpan Pengeluaran
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

export default Dashboard
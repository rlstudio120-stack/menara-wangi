import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore'
import { db } from '../firebase'

function LogAktivitas() {
  const navigate = useNavigate()
  const [logs, setLogs] = useState([])
  const [pencarian, setPencarian] = useState('')
  const [filterAksi, setFilterAksi] = useState('Semua')

  // ================= BACA DATA FIREBASE =================
  useEffect(() => {
    // Mengambil data log dan mengurutkannya dari yang paling baru (descending)
    const q = query(collection(db, 'log_aktivitas'), orderBy('waktu', 'desc'))
    const unsub = onSnapshot(q, (snapshot) => {
      setLogs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })
    return () => unsub()
  }, [])

  // ================= FORMAT TANGGAL & WAKTU =================
  const formatWaktu = (isoString) => {
    if (!isoString) return '-'
    const date = new Date(isoString)
    return date.toLocaleDateString('id-ID', { 
      weekday: 'long', day: '2-digit', month: 'short', year: 'numeric', 
      hour: '2-digit', minute: '2-digit', second: '2-digit' 
    })
  }

  // ================= PEWARNAAN OTOMATIS BERDASARKAN AKSI =================
  const getWarnaAksi = (aksi) => {
    const teks = aksi?.toLowerCase() || ''
    if (teks.includes('hapus') || teks.includes('retur')) return 'bg-red-100 text-red-700 border-red-200'
    if (teks.includes('toko') || teks.includes('kasir')) return 'bg-indigo-100 text-indigo-700 border-indigo-200'
    if (teks.includes('sales') || teks.includes('lapangan')) return 'bg-purple-100 text-purple-700 border-purple-200'
    if (teks.includes('baru') || teks.includes('tambah')) return 'bg-emerald-100 text-emerald-700 border-emerald-200'
    if (teks.includes('edit') || teks.includes('update')) return 'bg-amber-100 text-amber-700 border-amber-200'
    return 'bg-slate-100 text-slate-700 border-slate-200'
  }

  // ================= FILTER DATA =================
  const listAksiUnik = ['Semua', ...new Set(logs.map(log => log.aksi).filter(Boolean))]
  
  const logTampil = logs.filter(log => {
    const cocokAksi = filterAksi === 'Semua' ? true : log.aksi === filterAksi
    const cocokCari = (log.detail?.toLowerCase().includes(pencarian.toLowerCase())) || 
                      (log.user?.toLowerCase().includes(pencarian.toLowerCase())) ||
                      (log.aksi?.toLowerCase().includes(pencarian.toLowerCase()))
    return cocokAksi && cocokCari
  })

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative overflow-hidden">
      
      {/* HEADER */}
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm transition-colors">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold text-slate-800 tracking-wide hidden sm:block">Log Aktivitas (CCTV Sistem)</h1>
        </div>
        <div className="bg-red-50 text-red-600 px-4 py-1.5 rounded-full font-bold text-xs border border-red-200 shadow-sm flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse"></span>
          Pemantauan Aktif
        </div>
      </div>

      {/* FILTER & PENCARIAN */}
      <div className="bg-white border-b border-slate-200 p-3 lg:px-6 z-10 flex flex-col sm:flex-row gap-3 shadow-sm flex-shrink-0">
        <div className="w-full sm:w-1/3">
          <select 
            value={filterAksi} 
            onChange={(e) => setFilterAksi(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl focus:ring-2 focus:ring-indigo-500 font-bold text-sm text-slate-700"
          >
            {listAksiUnik.map(aksi => (
              <option key={aksi} value={aksi}>{aksi === 'Semua' ? '-- Semua Jenis Aktivitas --' : aksi}</option>
            ))}
          </select>
        </div>
        <div className="flex-1">
          <input 
            type="text" 
            placeholder="🔍 Cari nama user, jenis aksi, atau detail..." 
            value={pencarian} 
            onChange={(e) => setPencarian(e.target.value)}
            className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium text-sm" 
          />
        </div>
      </div>

      {/* KONTEN (TIMELINE) */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50">
        <div className="max-w-4xl mx-auto">
          {logTampil.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-2xl border border-slate-200 border-dashed shadow-sm">
              <svg className="w-12 h-12 text-slate-300 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
              <p className="text-slate-500 font-bold">Belum ada rekam aktivitas yang cocok.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {logTampil.map((log) => (
                <div key={log.id} className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 flex gap-4 hover:shadow-md transition-shadow relative overflow-hidden group">
                  
                  {/* Garis Dekorasi Kiri */}
                  <div className="absolute left-0 top-0 bottom-0 w-1 bg-slate-200 group-hover:bg-indigo-400 transition-colors"></div>

                  {/* Avatar User */}
                  <div className="hidden sm:flex flex-col items-center justify-center shrink-0">
                    <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 font-black border-2 border-white shadow-sm text-lg">
                      {log.user ? log.user.substring(0, 1).toUpperCase() : '?'}
                    </div>
                  </div>

                  {/* Detail Aktivitas */}
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 mb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-slate-800 text-sm">{log.user || 'Anonim'}</span>
                        <span className="text-slate-400 text-xs hidden sm:inline">•</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase tracking-wider ${getWarnaAksi(log.aksi)}`}>
                          {log.aksi}
                        </span>
                      </div>
                      <span className="text-[10px] sm:text-xs font-bold text-slate-400 whitespace-nowrap">
                        🕒 {formatWaktu(log.waktu)}
                      </span>
                    </div>
                    
                    <p className="text-sm font-medium text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                      {log.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default LogAktivitas
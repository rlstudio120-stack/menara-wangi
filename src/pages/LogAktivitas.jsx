import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore'
import { db } from '../firebase'

function LogAktivitas() {
  const navigate = useNavigate()
  const [logs, setLogs] = useState([])
  const [pencarian, setPencarian] = useState('')
  const [filterAksi, setFilterAksi] = useState('Semua')

  const userRole = localStorage.getItem('userRole') || 'Sales'
  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'

  useEffect(() => {
    const q = query(collection(db, 'log_aktivitas'), orderBy('waktu', 'desc'))
    const unsub = onSnapshot(q, (snapshot) => {
      setLogs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })
    return () => unsub()
  }, [])

  if (!isOwner) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-slate-100 p-4">
        <div className="bg-white p-8 rounded-3xl shadow-xl text-center max-w-sm w-full border border-red-100">
          <div className="text-5xl mb-4">⛔</div>
          <h1 className="text-xl font-bold mb-2">Akses Terlarang</h1>
          <p className="text-sm text-slate-500 mb-6">Hanya Owner yang memiliki wewenang untuk membuka rekaman CCTV (Log Aktivitas).</p>
          <button onClick={() => navigate('/dashboard')} className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold">Kembali</button>
        </div>
      </div>
    )
  }

  const formatWaktu = (isoString) => {
    if (!isoString) return '-'
    const date = new Date(isoString)
    return date.toLocaleDateString('id-ID', { 
      weekday: 'long', day: '2-digit', month: 'short', year: 'numeric', 
      hour: '2-digit', minute: '2-digit', second: '2-digit' 
    })
  }

  // ================= PEWARNAAN OTOMATIS BERDASARKAN KEPENTINGAN AUDIT =================
  const getWarnaAksi = (aksi, detail) => {
    const teks = `${aksi} ${detail}`.toLowerCase()
    
    // MERAH (Bahaya / Transaksi Keluar Kas / Hapus / Tutup Shift / Edit Gudang)
    if (teks.includes('hapus') || teks.includes('batal') || teks.includes('tutup shift') || teks.includes('tarik dana') || teks.includes('tarik laba') || (teks.includes('edit') && teks.includes('gudang'))) return 'bg-red-100 text-red-700 border-red-200'
    
    // KUNING (Peringatan / Uang Keluar Opr / Laci / Pengaturan Harga)
    if (teks.includes('pengeluaran') || teks.includes('buka laci') || teks.includes('harga') || teks.includes('pengaturan')) return 'bg-amber-100 text-amber-700 border-amber-200'
    
    // HIJAU (Normal Operasional / Login / Tambah Baru)
    if (teks.includes('login') || teks.includes('baru') || teks.includes('tambah') || teks.includes('transaksi') || teks.includes('tagihan')) return 'bg-emerald-100 text-emerald-700 border-emerald-200'
    
    // DEFAULT BIRU (Kasir, Kanvas, Akses Biasa)
    return 'bg-blue-100 text-blue-700 border-blue-200'
  }

  const getIkonAksi = (aksi, detail) => {
    const teks = `${aksi} ${detail}`.toLowerCase()
    if (teks.includes('hapus') || teks.includes('batal')) return '🗑️'
    if (teks.includes('tutup shift')) return '🔒'
    if (teks.includes('buka laci')) return '🔓'
    if (teks.includes('tarik laba')) return '💰'
    if (teks.includes('tarik dana') || teks.includes('setor')) return '🏧'
    if (teks.includes('pengeluaran')) return '💸'
    if (teks.includes('edit') && teks.includes('gudang')) return '⚠️'
    if (teks.includes('login')) return '🔑'
    if (teks.includes('tagihan') || teks.includes('transaksi')) return '🧾'
    return '📝'
  }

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

      {/* KONTEN (TIMELINE CCTV) */}
      <div className="flex-1 overflow-y-auto p-3 md:p-6 bg-slate-50">
        <div className="max-w-4xl mx-auto">
          {logTampil.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-2xl border border-slate-200 border-dashed shadow-sm">
              <svg className="w-12 h-12 text-slate-300 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg>
              <p className="text-slate-500 font-bold">Belum ada rekam aktivitas yang cocok.</p>
            </div>
          ) : (
            <div className="space-y-4 relative before:absolute before:inset-0 before:ml-5 sm:before:ml-[3.25rem] before:-translate-x-px md:before:mx-auto md:before:translate-x-0 before:h-full before:w-0.5 before:bg-gradient-to-b before:from-transparent before:via-slate-300 before:to-transparent">
              {logTampil.map((log) => {
                const tema = getWarnaAksi(log.aksi, log.detail)
                const isMerah = tema.includes('bg-red')
                
                return (
                  <div key={log.id} className="relative flex items-center justify-between md:justify-normal md:odd:flex-row-reverse group is-active">
                    {/* Ikon Tengah (Timeline Dot) */}
                    <div className={`flex items-center justify-center w-10 h-10 rounded-full border-4 border-slate-50 shadow shrink-0 md:order-1 md:group-odd:-translate-x-1/2 md:group-even:translate-x-1/2 text-sm z-10 
                      ${isMerah ? 'bg-red-500 text-white' : 'bg-white text-slate-500'}`}>
                      {getIkonAksi(log.aksi, log.detail)}
                    </div>
                    
                    {/* Kartu Konten */}
                    <div className={`w-[calc(100%-3rem)] md:w-[calc(50%-2.5rem)] p-4 rounded-2xl shadow-sm border transition-all hover:shadow-md 
                      ${isMerah ? 'bg-red-50/30 border-red-200' : 'bg-white border-slate-200 hover:border-indigo-300'}`}>
                      
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 mb-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`font-black text-sm ${isMerah ? 'text-red-700' : 'text-slate-800'}`}>{log.user || 'Sistem'}</span>
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border uppercase tracking-wider ${tema}`}>
                            {log.aksi}
                          </span>
                        </div>
                        <span className="text-[9px] font-bold text-slate-400 whitespace-nowrap">
                          {formatWaktu(log.waktu)}
                        </span>
                      </div>
                      
                      <p className={`text-xs font-medium leading-relaxed p-2.5 rounded-lg border ${isMerah ? 'bg-red-100 border-red-200 text-red-900 font-bold' : 'bg-slate-50 border-slate-100 text-slate-600'}`}>
                        {log.detail}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default LogAktivitas
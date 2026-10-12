import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore'
import { db } from '../firebase'

function Laporan() {
  const navigate = useNavigate()
  
  const [tabAktif, setTabAktif] = useState('pemasukan')
  
  // State Data Firebase
  const [pemasukanList, setPemasukanList] = useState([])
  const [pengeluaranList, setPengeluaranList] = useState([])

  // ================= BACA DATA REAL-TIME FIREBASE =================
  useEffect(() => {
    // 1. Ambil data Transaksi (Pemasukan)
    const qMasuk = query(collection(db, 'transaksi'), orderBy('tanggal', 'desc'))
    const unsubMasuk = onSnapshot(qMasuk, (snapshot) => {
      setPemasukanList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    // 2. Ambil data Pengeluaran
    const qKeluar = query(collection(db, 'pengeluaran'), orderBy('tanggal', 'desc'))
    const unsubKeluar = onSnapshot(qKeluar, (snapshot) => {
      setPengeluaranList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })
    
    return () => {
      unsubMasuk()
      unsubKeluar()
    }
  }, [])

  const formatTanggal = (isoString) => {
    if(!isoString) return 'Tanggal tidak diketahui'
    const date = new Date(isoString)
    return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  }

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans">
      
      {/* HEADER LAPORAN */}
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full transition-colors shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide">Audit & Laporan</h1>
        </div>
      </div>

      {/* AREA KONTEN UTAMA */}
      <div className="flex-1 flex flex-col overflow-hidden max-w-4xl mx-auto w-full">
        
        {/* NAVIGASI TAB */}
        <div className="p-4 bg-white/50 backdrop-blur border-b border-slate-200">
          <div className="flex bg-slate-200 p-1 rounded-2xl">
            <button 
              onClick={() => setTabAktif('pemasukan')}
              className={`flex-1 py-3 text-sm font-bold rounded-xl transition-all ${tabAktif === 'pemasukan' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              📈 Pemasukan ({pemasukanList.length})
            </button>
            <button 
              onClick={() => setTabAktif('pengeluaran')}
              className={`flex-1 py-3 text-sm font-bold rounded-xl transition-all ${tabAktif === 'pengeluaran' ? 'bg-white text-red-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              📉 Pengeluaran ({pengeluaranList.length})
            </button>
          </div>
        </div>

        {/* LIST TRANSAKSI */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          
          {tabAktif === 'pemasukan' ? (
            /* RENDER TAB PEMASUKAN */
            pemasukanList.length === 0 ? (
              <div className="text-center py-10 bg-white rounded-2xl border border-slate-200 border-dashed">
                <p className="text-slate-400 font-bold">Belum ada transaksi pemasukan</p>
              </div>
            ) : (
              pemasukanList.map((trx) => (
                <div key={trx.id} className="bg-white rounded-2xl p-4 shadow-sm border-l-4 border-l-indigo-500 border-y border-r border-slate-200 hover:shadow-md transition-shadow">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <span className="text-[10px] px-2 py-1 rounded-md font-bold bg-emerald-100 text-emerald-700">
                        {trx.sumber || 'Toko (Kasir)'}
                      </span>
                      <span className="ml-2 text-xs text-slate-400 font-medium">{formatTanggal(trx.tanggal)}</span>
                    </div>
                    <span className="text-xs font-bold text-slate-300">#{trx.id.substring(0,6).toUpperCase()}</span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-800 mt-2">Kasir: {trx.petugas || 'Raden Lukman'}</h4>
                  <div className="mt-2 bg-slate-50 p-2 rounded-lg border border-slate-100">
                    <p className="text-xs font-bold text-slate-500 mb-1">Item terjual:</p>
                    <ul className="text-xs text-slate-700">
                      {trx.items && trx.items.map((item, index) => (
                        <li key={index}>- {item.nama} ({item.qty} {item.kategori === 'Botol' ? 'pcs' : 'ml'})</li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex justify-between items-end mt-3 pt-3 border-t border-slate-100">
                    <div>
                      <p className="text-xs text-slate-500 font-semibold mb-1">Metode: {trx.metode || 'Tunai'}</p>
                      <p className="text-xs text-emerald-600 font-extrabold">Laba Bersih: Rp {trx.laba?.toLocaleString('id-ID')}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-slate-500 font-bold mb-1">Total Omset</p>
                      <p className="text-lg font-black text-indigo-700">Rp {trx.omset?.toLocaleString('id-ID')}</p>
                    </div>
                  </div>
                </div>
              ))
            )
          ) : (
            /* RENDER TAB PENGELUARAN DARI FIREBASE */
            pengeluaranList.length === 0 ? (
              <div className="text-center py-10 bg-white rounded-2xl border border-slate-200 border-dashed">
                <p className="text-slate-400 font-bold">Belum ada catatan pengeluaran</p>
              </div>
            ) : (
              pengeluaranList.map((out) => (
                <div key={out.id} className="bg-white rounded-2xl p-4 shadow-sm border-l-4 border-l-red-500 border-y border-r border-slate-200 hover:shadow-md transition-shadow">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <span className="text-[10px] px-2 py-1 rounded-md font-bold bg-slate-100 text-slate-600">
                        {out.sumber}
                      </span>
                      <span className="ml-2 text-xs text-slate-400 font-medium">{formatTanggal(out.tanggal)}</span>
                    </div>
                    <span className="text-xs font-bold text-slate-300">#{out.id.substring(0,6).toUpperCase()}</span>
                  </div>
                  
                  <div className="flex justify-between items-center mt-3 pt-3 border-t border-slate-100">
                    <h4 className="text-sm font-bold text-slate-800">{out.ket}</h4>
                    <p className="text-lg font-black text-red-600">- Rp {out.nominal?.toLocaleString('id-ID')}</p>
                  </div>
                </div>
              ))
            )
          )}

        </div>
      </div>
    </div>
  )
}

export default Laporan
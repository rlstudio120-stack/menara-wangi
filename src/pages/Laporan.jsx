import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Laporan() {
  const navigate = useNavigate()
  const userRole = localStorage.getItem('userRole') || 'Sales'
  
  const [transaksiList, setTransaksiList] = useState([])
  const [filterWaktu, setFilterWaktu] = useState('Bulan Ini')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const q = query(collection(db, 'transaksi'), orderBy('tanggal', 'desc'))
    const unsub = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setTransaksiList(data)
      setLoading(false)
    })
    return () => unsub()
  }, [])

  if (userRole !== 'Owner' && userRole !== 'Super Admin') {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-slate-100 p-4">
        <div className="bg-white p-8 rounded-3xl shadow-xl text-center max-w-sm w-full border border-red-100">
          <div className="text-5xl mb-4">⛔</div>
          <h1 className="text-xl font-bold mb-2">Akses Terlarang</h1>
          <p className="text-sm text-slate-500 mb-6">Hanya Owner yang dapat melihat rincian Laba dan Operasional.</p>
          <button onClick={() => navigate('/dashboard')} className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold">Kembali</button>
        </div>
      </div>
    )
  }

  // LOGIKA FILTER WAKTU
  const getFilteredData = () => {
    const hariIni = new Date()
    return transaksiList.filter(trx => {
      const tglTrx = new Date(trx.tanggal)
      if (filterWaktu === 'Hari Ini') {
        return tglTrx.toDateString() === hariIni.toDateString()
      } else if (filterWaktu === 'Bulan Ini') {
        return tglTrx.getMonth() === hariIni.getMonth() && tglTrx.getFullYear() === hariIni.getFullYear()
      }
      return true // 'Semua Waktu'
    })
  }

  const dataTampil = getFilteredData()

  // KALKULASI REKAPAN (Sesuai Rumus Akuntansi Owner)
  const totalOmset = dataTampil.reduce((sum, item) => sum + (Number(item.omset) || 0), 0)
  const totalModal = dataTampil.reduce((sum, item) => sum + (Number(item.modal) || 0), 0)
  const totalLabaUp = dataTampil.reduce((sum, item) => sum + (Number(item.dana_operasional) || 0), 0)
  const totalLabaBersih = dataTampil.reduce((sum, item) => sum + (Number(item.laba_bersih) || 0), 0)

  const formatRibuan = (angka) => Math.round(angka || 0).toLocaleString('id-ID')

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans overflow-hidden">
      
      {/* HEADER */}
      <div className="bg-slate-900 text-white shadow-lg p-4 flex justify-between items-center z-10 shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 p-2 rounded-full transition-colors">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold">Laporan Keuangan</h1>
        </div>
        <div className="bg-white rounded-xl p-1 shadow-sm overflow-hidden flex text-sm font-bold">
          {['Hari Ini', 'Bulan Ini', 'Semua Waktu'].map(w => (
            <button 
              key={w} 
              onClick={() => setFilterWaktu(w)}
              className={`px-4 py-1.5 rounded-lg transition-colors ${filterWaktu === w ? 'bg-indigo-600 text-white' : 'text-slate-500 hover:bg-slate-100'}`}
            >
              {w}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="max-w-6xl mx-auto space-y-6">
          
          {/* KARTU REKAPAN METRIK */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Total Omset</p>
              <h2 className="text-2xl font-black text-slate-800">Rp {formatRibuan(totalOmset)}</h2>
              <p className="text-[10px] font-bold text-slate-400 mt-2 bg-slate-50 inline-block px-2 py-1 rounded">Penjualan Kotor</p>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Total Modal Pokok</p>
              <h2 className="text-2xl font-black text-red-500">Rp {formatRibuan(totalModal)}</h2>
              <p className="text-[10px] font-bold text-red-400 mt-2 bg-red-50 inline-block px-2 py-1 rounded">Uang Kulakan</p>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-sm border-2 border-amber-200 bg-amber-50/30">
              <p className="text-[10px] font-bold text-amber-600 uppercase tracking-widest mb-1">Laba Up / Operasional</p>
              <h2 className="text-2xl font-black text-amber-600">Rp {formatRibuan(totalLabaUp)}</h2>
              <p className="text-[10px] font-bold text-amber-700 mt-2 bg-amber-100 inline-block px-2 py-1 rounded">Khusus Kas Owner</p>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-sm border-2 border-emerald-200 bg-emerald-50/30">
              <p className="text-[10px] font-bold text-emerald-600 uppercase tracking-widest mb-1">Laba Bersih Bagi Hasil</p>
              <h2 className="text-2xl font-black text-emerald-600">Rp {formatRibuan(totalLabaBersih)}</h2>
              <p className="text-[10px] font-bold text-emerald-700 mt-2 bg-emerald-100 inline-block px-2 py-1 rounded">Porsi Investor (60:40)</p>
            </div>

          </div>

          {/* TABEL RINCIAN TRANSAKSI */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
              <h3 className="font-bold text-slate-800">Rincian Transaksi ({dataTampil.length})</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold tracking-wider">
                  <tr>
                    <th className="p-4">Tanggal & Waktu</th>
                    <th className="p-4">Pelanggan</th>
                    <th className="p-4 text-right">Omset</th>
                    <th className="p-4 text-right text-red-500">Modal</th>
                    <th className="p-4 text-right text-amber-600">Laba Up</th>
                    <th className="p-4 text-right text-emerald-600">Laba Bersih</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr><td colSpan="6" className="p-8 text-center text-slate-400 font-bold">Memuat data...</td></tr>
                  ) : dataTampil.length === 0 ? (
                    <tr><td colSpan="6" className="p-8 text-center text-slate-400 font-bold">Tidak ada transaksi pada periode ini.</td></tr>
                  ) : (
                    dataTampil.map(trx => (
                      <tr key={trx.id} className="hover:bg-slate-50 transition-colors">
                        <td className="p-4">
                          <p className="font-bold text-slate-700">{new Date(trx.tanggal).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                          <p className="text-[10px] text-slate-400">{new Date(trx.tanggal).toLocaleTimeString('id-ID')}</p>
                        </td>
                        <td className="p-4 font-medium text-slate-600">{trx.pelanggan || 'Umum'}</td>
                        <td className="p-4 text-right font-bold text-slate-800">Rp {formatRibuan(trx.omset)}</td>
                        <td className="p-4 text-right font-medium text-red-500">Rp {formatRibuan(trx.modal)}</td>
                        <td className="p-4 text-right font-bold text-amber-600">Rp {formatRibuan(trx.dana_operasional)}</td>
                        <td className="p-4 text-right font-bold text-emerald-600">Rp {formatRibuan(trx.laba_bersih)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      </div>
    </div>
  )
}

export default Laporan
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

function Laporan() {
  const navigate = useNavigate()
  
  // State untuk Tab (Masuk / Keluar)
  const [tabAktif, setTabAktif] = useState('pemasukan')

  // Data Dummy Pemasukan
  const dummyMasuk = [
    { id: 'TRX-001', tanggal: '09 Okt 2026, 08:15', sumber: 'Toko (Kasir)', petugas: 'Raden Lukman', metode: 'Tunai', omset: 150000, laba: 75000 },
    { id: 'TRX-002', tanggal: '08 Okt 2026, 19:30', sumber: 'Toko (Kasir)', petugas: 'Kasir 1', metode: 'QRIS', omset: 350000, laba: 180000 },
    { id: 'TRX-003', tanggal: '08 Okt 2026, 16:00', sumber: 'Lapangan (Sales)', petugas: 'Sales Andi', metode: 'Tunai', omset: 1200000, laba: 450000 },
  ]

  // Data Dummy Pengeluaran
  const dummyKeluar = [
    { id: 'OUT-001', tanggal: '09 Okt 2026, 07:30', sumber: 'Toko Fisik', ket: 'Beli Galon & Kopi', nominal: 35000 },
    { id: 'OUT-002', tanggal: '08 Okt 2026, 15:00', sumber: 'Sales Lapangan', ket: 'Bensin & Parkir Andi', nominal: 50000 },
  ]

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
        
        {/* NAVIGASI TAB (PEMASUKAN vs PENGELUARAN) */}
        <div className="p-4 bg-white/50 backdrop-blur border-b border-slate-200">
          <div className="flex bg-slate-200 p-1 rounded-2xl">
            <button 
              onClick={() => setTabAktif('pemasukan')}
              className={`flex-1 py-3 text-sm font-bold rounded-xl transition-all ${tabAktif === 'pemasukan' ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              📈 Pemasukan
            </button>
            <button 
              onClick={() => setTabAktif('pengeluaran')}
              className={`flex-1 py-3 text-sm font-bold rounded-xl transition-all ${tabAktif === 'pengeluaran' ? 'bg-white text-red-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              📉 Pengeluaran
            </button>
          </div>
        </div>

        {/* LIST TRANSAKSI (Bisa di-scroll) */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          
          {tabAktif === 'pemasukan' ? (
            /* RENDER TAB PEMASUKAN */
            dummyMasuk.map((trx) => (
              <div key={trx.id} className="bg-white rounded-2xl p-4 shadow-sm border-l-4 border-l-indigo-500 border-y border-r border-slate-200 hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <span className={`text-[10px] px-2 py-1 rounded-md font-bold ${trx.sumber.includes('Toko') ? 'bg-emerald-100 text-emerald-700' : 'bg-blue-100 text-blue-700'}`}>
                      {trx.sumber}
                    </span>
                    <span className="ml-2 text-xs text-slate-400 font-medium">{trx.tanggal}</span>
                  </div>
                  <span className="text-xs font-bold text-slate-300">#{trx.id}</span>
                </div>
                
                <h4 className="text-sm font-bold text-slate-800 mt-2">Kasir/Petugas: {trx.petugas}</h4>
                
                <div className="flex justify-between items-end mt-3 pt-3 border-t border-slate-100">
                  <div>
                    <p className="text-xs text-slate-500 font-semibold mb-1">Metode: {trx.metode}</p>
                    <p className="text-xs text-emerald-600 font-extrabold">Laba: Rp {trx.laba.toLocaleString('id-ID')}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500 font-bold mb-1">Total Omset</p>
                    <p className="text-lg font-black text-indigo-700">Rp {trx.omset.toLocaleString('id-ID')}</p>
                  </div>
                </div>
              </div>
            ))
          ) : (
            /* RENDER TAB PENGELUARAN */
            dummyKeluar.map((out) => (
              <div key={out.id} className="bg-white rounded-2xl p-4 shadow-sm border-l-4 border-l-red-500 border-y border-r border-slate-200 hover:shadow-md transition-shadow">
                <div className="flex justify-between items-start mb-2">
                  <div>
                    <span className="text-[10px] px-2 py-1 rounded-md font-bold bg-slate-100 text-slate-600">
                      {out.sumber}
                    </span>
                    <span className="ml-2 text-xs text-slate-400 font-medium">{out.tanggal}</span>
                  </div>
                  <span className="text-xs font-bold text-slate-300">#{out.id}</span>
                </div>
                
                <div className="flex justify-between items-center mt-3 pt-3 border-t border-slate-100">
                  <h4 className="text-sm font-bold text-slate-800">{out.ket}</h4>
                  <p className="text-lg font-black text-red-600">- Rp {out.nominal.toLocaleString('id-ID')}</p>
                </div>
              </div>
            ))
          )}

        </div>
      </div>
    </div>
  )
}

export default Laporan
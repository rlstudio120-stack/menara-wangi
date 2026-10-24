import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore'
import { db } from '../firebase'

function Laporan() {
  const navigate = useNavigate()
  const userRole = localStorage.getItem('userRole') || 'Sales'
  
  const [transaksiList, setTransaksiList] = useState([])
  const [logShift, setLogShift] = useState([])
  const [filterWaktu, setFilterWaktu] = useState('Bulan Ini')
  const [tabAktif, setTabAktif] = useState('Toko') 
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const qTrx = query(collection(db, 'transaksi'), orderBy('tanggal', 'desc'))
    const unsubTrx = onSnapshot(qTrx, (snapshot) => {
      setTransaksiList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
      setLoading(false)
    })

    const qShift = query(collection(db, 'setoran'), orderBy('waktu', 'desc'))
    const unsubShift = onSnapshot(qShift, (snapshot) => {
      setLogShift(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    return () => { unsubTrx(); unsubShift() }
  }, [])

  if (userRole !== 'Owner' && userRole !== 'Super Admin') {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-slate-100 p-4">
        <div className="bg-white p-8 rounded-3xl shadow-xl text-center max-w-sm w-full border border-red-100">
          <div className="text-5xl mb-4">⛔</div>
          <h1 className="text-xl font-bold mb-2">Akses Terlarang</h1>
          <p className="text-sm text-slate-500 mb-6">Hanya Owner yang dapat melihat rincian Laba dan Laporan Keuangan.</p>
          <button onClick={() => navigate('/dashboard')} className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold">Kembali</button>
        </div>
      </div>
    )
  }

  // ================= LOGIKA FILTER WAKTU =================
  const getFilteredData = (dataArray, dateKey = 'tanggal') => {
    const hariIni = new Date()
    return dataArray.filter(item => {
      const tglItem = new Date(item[dateKey])
      if (filterWaktu === 'Hari Ini') return tglItem.toDateString() === hariIni.toDateString()
      if (filterWaktu === 'Bulan Ini') return tglItem.getMonth() === hariIni.getMonth() && tglItem.getFullYear() === hariIni.getFullYear()
      return true
    })
  }

  const semuaDataTampil = getFilteredData(transaksiList, 'tanggal')
  const shiftTampil = getFilteredData(logShift, 'waktu')
  
  const dataToko = semuaDataTampil.filter(t => t.sumber && t.sumber.includes('Toko'))
  const dataLapangan = semuaDataTampil.filter(t => t.sumber === 'Kanvas (Lapangan)')

  const dataMetrik = tabAktif === 'Toko' ? dataToko : tabAktif === 'Lapangan' ? dataLapangan : semuaDataTampil

  // ================= KALKULASI METRIK GLOBAL =================
  const totalOmset = dataMetrik.reduce((sum, item) => sum + (Number(item.omset) || 0), 0)
  const totalModal = dataMetrik.reduce((sum, item) => sum + (Number(item.modal) || 0), 0)
  const totalLabaKotor = totalOmset - totalModal 
  
  const totalLabaUp = dataMetrik.reduce((sum, item) => sum + (Number(item.dana_operasional) || 0), 0)
  const totalLabaBersih = dataMetrik.reduce((sum, item) => sum + (Number(item.laba_bersih) || 0), 0)
  
  const hakOwner60Toko = totalLabaBersih * 0.6
  const hakInvestor40Toko = totalLabaBersih * 0.4

  const labaBersihTokoGlobal = dataToko.reduce((sum, t) => sum + (Number(t.laba_bersih) || 0), 0)
  const labaBersihLapanganGlobal = dataLapangan.reduce((sum, t) => sum + (Number(t.laba_bersih) || 0), 0)
  const hakOwnerGlobal = (labaBersihTokoGlobal * 0.6) + labaBersihLapanganGlobal

  // ================= KALKULASI KHUSUS LAPANGAN (SPRAY vs ROLL ON) =================
  let omsetSpray = 0; let labaSpray = 0; let pcsSpray = 0;
  let omsetRollOn = 0; let labaRollOn = 0; let pcsRollOn = 0;

  if (tabAktif === 'Lapangan') {
    dataLapangan.forEach(trx => {
      if (trx.items && Array.isArray(trx.items)) {
        trx.items.forEach(item => {
          const qty = Number(item.qty) || 0
          const hargaJual = Number(item.jual) || 0
          const hargaModal = Number(item.modal) || 0
          
          const itemOmset = hargaJual * qty
          const itemLaba = (hargaJual - hargaModal) * qty 

          const namaItem = (item.nama || '').toLowerCase()
          if (namaItem.includes('spray')) {
            omsetSpray += itemOmset; labaSpray += itemLaba; pcsSpray += qty;
          } else if (namaItem.includes('roll')) {
            omsetRollOn += itemOmset; labaRollOn += itemLaba; pcsRollOn += qty;
          }
        })
      }
    })
  }

  const formatRibuan = (angka) => Math.round(angka || 0).toLocaleString('id-ID')

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans overflow-hidden">
      
      {/* HEADER UTAMA */}
      <div className="bg-slate-900 text-white shadow-lg p-4 flex flex-col sm:flex-row justify-between items-center gap-3 z-10 shrink-0">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 p-2 rounded-full transition-colors shrink-0">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold">Laporan Keuangan</h1>
        </div>
        <div className="flex bg-white/10 rounded-xl p-1 shadow-inner overflow-x-auto w-full sm:w-auto">
          {['Hari Ini', 'Bulan Ini', 'Semua Waktu'].map(w => (
            <button 
              key={w} onClick={() => setFilterWaktu(w)}
              className={`flex-1 sm:flex-none px-4 py-1.5 rounded-lg text-xs md:text-sm font-bold transition-all whitespace-nowrap ${filterWaktu === w ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-300 hover:bg-white/20'}`}
            >
              {w}
            </button>
          ))}
        </div>
      </div>

      {/* SUB-HEADER (TABS) */}
      <div className="bg-white border-b border-slate-200 px-4 py-2 shrink-0 z-10 flex justify-center gap-2">
        {['Toko', 'Lapangan', 'Keduanya'].map(tab => (
          <button 
            key={tab} onClick={() => setTabAktif(tab)}
            className={`px-6 py-2 rounded-full text-sm font-black transition-all ${tabAktif === tab ? 'bg-slate-800 text-white shadow-md' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
          >
            {tab === 'Keduanya' ? '🌍 ' : tab === 'Toko' ? '🏪 ' : '🛵 '}
            {tab}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50/50">
        <div className="max-w-7xl mx-auto space-y-6">
          
          {/* KARTU REKAPAN METRIK DINAMIS BERDASARKAN TAB */}
          {tabAktif === 'Toko' && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 md:gap-4 animate-in fade-in slide-in-from-bottom-2">
              <div className="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Total Omset</p>
                <h2 className="text-xl md:text-2xl font-black text-slate-800 break-words">Rp {formatRibuan(totalOmset)}</h2>
                <p className="text-[9px] font-bold text-slate-400 mt-2 bg-slate-50 inline-block px-2 py-1 rounded">Penjualan Kotor</p>
              </div>
              <div className="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Modal Pokok</p>
                <h2 className="text-xl md:text-2xl font-black text-red-500 break-words">Rp {formatRibuan(totalModal)}</h2>
                <p className="text-[9px] font-bold text-red-400 mt-2 bg-red-50 inline-block px-2 py-1 rounded">Uang Kulakan</p>
              </div>
              <div className="bg-blue-50/50 p-4 md:p-5 rounded-2xl shadow-sm border border-blue-200">
                <p className="text-[9px] md:text-[10px] font-bold text-blue-600 uppercase tracking-widest mb-1">Laba Kotor</p>
                <h2 className="text-xl md:text-2xl font-black text-blue-600 break-words">Rp {formatRibuan(totalLabaKotor)}</h2>
                <p className="text-[9px] font-bold text-blue-700 mt-2 bg-blue-100 inline-block px-2 py-1 rounded">Omset - Modal</p>
              </div>
              <div className="bg-amber-50/50 p-4 md:p-5 rounded-2xl shadow-sm border border-amber-200">
                <p className="text-[9px] md:text-[10px] font-bold text-amber-600 uppercase tracking-widest mb-1">Laba Up (Kas)</p>
                <h2 className="text-xl md:text-2xl font-black text-amber-600 break-words">Rp {formatRibuan(totalLabaUp)}</h2>
                <p className="text-[9px] font-bold text-amber-700 mt-2 bg-amber-100 inline-block px-2 py-1 rounded">Dana Operasional</p>
              </div>
              <div className="bg-indigo-50/80 p-4 md:p-5 rounded-2xl shadow-sm border-2 border-indigo-300 transform scale-105 transition-transform relative">
                <div className="absolute top-0 right-0 w-12 h-12 bg-indigo-200 opacity-20 rounded-bl-full"></div>
                <p className="text-[9px] md:text-[10px] font-bold text-indigo-700 uppercase tracking-widest mb-1">Hak Owner (60%)</p>
                <h2 className="text-xl md:text-2xl font-black text-indigo-700 break-words">Rp {formatRibuan(hakOwner60Toko)}</h2>
                <p className="text-[9px] font-bold text-indigo-800 mt-2 bg-indigo-200/50 inline-block px-2 py-1 rounded">Laba Bersih Pribadi</p>
              </div>
              <div className="bg-emerald-50/50 p-4 md:p-5 rounded-2xl shadow-sm border border-emerald-200">
                <p className="text-[9px] md:text-[10px] font-bold text-emerald-600 uppercase tracking-widest mb-1">Porsi Inv. (40%)</p>
                <h2 className="text-xl md:text-2xl font-black text-emerald-600 break-words">Rp {formatRibuan(hakInvestor40Toko)}</h2>
                <p className="text-[9px] font-bold text-emerald-700 mt-2 bg-emerald-100 inline-block px-2 py-1 rounded">Hak Investor</p>
              </div>
            </div>
          )}

          {tabAktif === 'Lapangan' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 md:gap-4 animate-in fade-in slide-in-from-bottom-2">
              <div className="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Total Omset Lapangan</p>
                <h2 className="text-xl md:text-3xl font-black text-slate-800 break-words">Rp {formatRibuan(totalOmset)}</h2>
              </div>
              <div className="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Modal Lapangan</p>
                <h2 className="text-xl md:text-3xl font-black text-red-500 break-words">Rp {formatRibuan(totalModal)}</h2>
              </div>
              <div className="bg-emerald-50/50 p-4 md:p-5 rounded-2xl shadow-sm border border-emerald-200">
                <p className="text-[9px] md:text-[10px] font-bold text-emerald-600 uppercase tracking-widest mb-1">Hak Owner (100%)</p>
                <h2 className="text-xl md:text-3xl font-black text-emerald-600 break-words">Rp {formatRibuan(totalLabaKotor)}</h2>
                <p className="text-[9px] font-bold text-emerald-700 mt-2 bg-emerald-100 inline-block px-2 py-1 rounded">Murni Omset - Modal</p>
              </div>
            </div>
          )}

          {tabAktif === 'Keduanya' && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 md:gap-4 animate-in fade-in slide-in-from-bottom-2">
              <div className="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Omset Gabungan</p>
                <h2 className="text-xl md:text-2xl font-black text-slate-800 break-words">Rp {formatRibuan(totalOmset)}</h2>
              </div>
              <div className="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Modal Global</p>
                <h2 className="text-xl md:text-2xl font-black text-red-500 break-words">Rp {formatRibuan(totalModal)}</h2>
              </div>
              <div className="bg-blue-50/50 p-4 md:p-5 rounded-2xl shadow-sm border border-blue-200">
                <p className="text-[9px] md:text-[10px] font-bold text-blue-600 uppercase tracking-widest mb-1">Laba Kotor Global</p>
                <h2 className="text-xl md:text-2xl font-black text-blue-600 break-words">Rp {formatRibuan(totalLabaKotor)}</h2>
              </div>
              <div className="bg-amber-50/50 p-4 md:p-5 rounded-2xl shadow-sm border border-amber-200">
                <p className="text-[9px] md:text-[10px] font-bold text-amber-600 uppercase tracking-widest mb-1">Laba UP (Kas)</p>
                <h2 className="text-xl md:text-2xl font-black text-amber-600 break-words">Rp {formatRibuan(totalLabaUp)}</h2>
                <p className="text-[9px] font-bold text-amber-700 mt-2 bg-amber-100 inline-block px-2 py-1 rounded">Dari Toko Saja</p>
              </div>
              <div className="bg-emerald-50/50 p-4 md:p-5 rounded-2xl shadow-sm border border-emerald-200">
                <p className="text-[9px] md:text-[10px] font-bold text-emerald-600 uppercase tracking-widest mb-1">Porsi Inv. (40%)</p>
                <h2 className="text-xl md:text-2xl font-black text-emerald-600 break-words">Rp {formatRibuan(labaBersihTokoGlobal * 0.4)}</h2>
                <p className="text-[9px] font-bold text-emerald-700 mt-2 bg-emerald-100 inline-block px-2 py-1 rounded">40% Toko Saja</p>
              </div>
              <div className="bg-indigo-50/80 p-4 md:p-5 rounded-2xl shadow-sm border-2 border-indigo-300">
                <p className="text-[9px] md:text-[10px] font-bold text-indigo-700 uppercase tracking-widest mb-1">Total Hak Owner</p>
                <h2 className="text-xl md:text-2xl font-black text-indigo-700 break-words">Rp {formatRibuan(hakOwnerGlobal)}</h2>
                <p className="text-[9px] font-bold text-indigo-800 mt-2 bg-indigo-200/50 inline-block px-2 py-1 rounded">60% Toko + 100% Lap.</p>
              </div>
            </div>
          )}

          {/* ================= AREA KHUSUS LAPANGAN (Pemisahan Kategori) ================= */}
          {tabAktif === 'Lapangan' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in zoom-in duration-300">
              {/* Box SPRAY */}
              <div className="bg-white rounded-2xl shadow-sm border border-blue-200 p-5 relative overflow-hidden">
                <div className="absolute -right-4 -bottom-4 text-7xl opacity-5">💦</div>
                <h3 className="font-black text-blue-800 text-sm uppercase tracking-widest mb-4 flex items-center gap-2"><span>💦</span> Kategori SPRAY</h3>
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-blue-50 p-3 rounded-xl border border-blue-100">
                    <p className="text-[10px] font-bold text-blue-500 uppercase mb-1">Laku</p>
                    <p className="font-black text-blue-900 text-lg">{pcsSpray} <span className="text-[9px]">Pcs</span></p>
                  </div>
                  <div className="bg-blue-50 p-3 rounded-xl border border-blue-100">
                    <p className="text-[10px] font-bold text-blue-500 uppercase mb-1">Omset</p>
                    <p className="font-black text-blue-900 text-lg">Rp {formatRibuan(omsetSpray)}</p>
                  </div>
                  <div className="bg-indigo-50 p-3 rounded-xl border border-indigo-200">
                    <p className="text-[10px] font-bold text-indigo-500 uppercase mb-1">Hak Owner</p>
                    <p className="font-black text-indigo-700 text-lg">Rp {formatRibuan(labaSpray)}</p>
                  </div>
                </div>
              </div>
              
              {/* Box ROLL ON */}
              <div className="bg-white rounded-2xl shadow-sm border border-purple-200 p-5 relative overflow-hidden">
                <div className="absolute -right-4 -bottom-4 text-7xl opacity-5">🧪</div>
                <h3 className="font-black text-purple-800 text-sm uppercase tracking-widest mb-4 flex items-center gap-2"><span>🧪</span> Kategori ROLL ON</h3>
                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-purple-50 p-3 rounded-xl border border-purple-100">
                    <p className="text-[10px] font-bold text-purple-500 uppercase mb-1">Laku</p>
                    <p className="font-black text-purple-900 text-lg">{pcsRollOn} <span className="text-[9px]">Pcs</span></p>
                  </div>
                  <div className="bg-purple-50 p-3 rounded-xl border border-purple-100">
                    <p className="text-[10px] font-bold text-purple-500 uppercase mb-1">Omset</p>
                    <p className="font-black text-purple-900 text-lg">Rp {formatRibuan(omsetRollOn)}</p>
                  </div>
                  <div className="bg-fuchsia-50 p-3 rounded-xl border border-fuchsia-200">
                    <p className="text-[10px] font-bold text-fuchsia-500 uppercase mb-1">Hak Owner</p>
                    <p className="font-black text-fuchsia-700 text-lg">Rp {formatRibuan(labaRollOn)}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= AREA KHUSUS TOKO (Tabel Transaksi + Arsip Shift Sampingan) ================= */}
          {tabAktif === 'Toko' ? (
            <div className="flex flex-col xl:flex-row gap-6 animate-in slide-in-from-bottom-4">
              
              {/* KIRI: Tabel Transaksi */}
              <div className="flex-[2] bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-[500px]">
                <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center shrink-0">
                  <h3 className="font-bold text-slate-800 flex items-center gap-2"><span>🧾</span> Rincian Transaksi Toko ({dataMetrik.length})</h3>
                </div>
                <div className="overflow-x-auto overflow-y-auto flex-1">
                  <table className="w-full text-left text-sm whitespace-nowrap">
                    <thead className="bg-white border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold tracking-wider sticky top-0 z-10">
                      <tr>
                        <th className="p-3 bg-white">Waktu</th>
                        <th className="p-3 bg-white">Kasir</th>
                        <th className="p-3 bg-white text-right">Omset</th>
                        <th className="p-3 bg-white text-right text-red-500">Modal</th>
                        <th className="p-3 bg-white text-right text-blue-600">L. Kotor</th>
                        <th className="p-3 bg-white text-right text-amber-600">L. Up</th>
                        <th className="p-3 bg-white text-right text-emerald-600">Dasar Bagi Hasil</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loading ? (
                        <tr><td colSpan="7" className="p-8 text-center text-slate-400 font-bold">Memuat...</td></tr>
                      ) : dataMetrik.length === 0 ? (
                        <tr><td colSpan="7" className="p-8 text-center text-slate-400 font-bold">Tidak ada transaksi.</td></tr>
                      ) : (
                        dataMetrik.map(trx => (
                          <tr key={trx.id} className="hover:bg-slate-50 transition-colors text-xs">
                            <td className="p-3">
                              <p className="font-bold text-slate-700">{new Date(trx.tanggal).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })}</p>
                              <p className="text-[9px] text-slate-400">{new Date(trx.tanggal).toLocaleTimeString('id-ID', {hour: '2-digit', minute:'2-digit'})}</p>
                            </td>
                            <td className="p-3 font-medium text-slate-600">{trx.petugas || 'Kasir'}</td>
                            <td className="p-3 text-right font-black text-slate-800">Rp {formatRibuan(trx.omset)}</td>
                            <td className="p-3 text-right font-medium text-red-500">Rp {formatRibuan(trx.modal)}</td>
                            <td className="p-3 text-right font-bold text-blue-600">Rp {formatRibuan(trx.omset - trx.modal)}</td>
                            <td className="p-3 text-right font-bold text-amber-600">Rp {formatRibuan(trx.dana_operasional)}</td>
                            <td className="p-3 text-right font-black text-emerald-600">Rp {formatRibuan(trx.laba_bersih)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* KANAN: Arsip Tutup Shift */}
              <div className="flex-1 bg-white rounded-2xl shadow-sm border border-slate-200 flex flex-col h-[500px]">
                <div className="p-4 border-b border-slate-100 bg-emerald-50 shrink-0">
                  <h3 className="font-black text-emerald-800 flex items-center gap-2"><span>💵</span> Arsip Tutup Shift Kasir</h3>
                  <p className="text-[10px] text-emerald-600 mt-1 font-medium">Rekaman Setoran Fisik / QRIS Kasir saat menutup toko.</p>
                </div>
                <div className="p-3 overflow-y-auto flex-1 space-y-3 bg-slate-50/50">
                  {shiftTampil.length === 0 ? (
                    <div className="text-center p-6 text-slate-400 font-bold border-2 border-dashed rounded-xl">Belum ada arsip shift.</div>
                  ) : (
                    shiftTampil.map(shift => (
                      <div key={shift.id} className="bg-white p-3 rounded-xl border border-slate-200 shadow-[0_2px_8px_-4px_rgba(0,0,0,0.1)]">
                        <div className="flex justify-between items-start mb-2 border-b border-slate-100 pb-2">
                          <div>
                            <p className="font-bold text-slate-800 text-sm">{shift.kasir}</p>
                            <p className="text-[10px] font-bold text-slate-400">{new Date(shift.waktu).toLocaleString('id-ID')}</p>
                          </div>
                          <span className={`text-[9px] font-black px-2 py-1 rounded ${shift.selisih < 0 ? 'bg-red-100 text-red-700' : shift.selisih > 0 ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'}`}>
                            {shift.selisih < 0 ? 'MINUS' : shift.selisih > 0 ? 'LEBIH' : 'BALANCE'}
                          </span>
                        </div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-slate-500">Setoran Tunai:</span>
                          <span className="font-black text-slate-700">Rp {formatRibuan(shift.setoran_tunai)}</span>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-500">Saldo QRIS/TF:</span>
                          <span className="font-black text-indigo-600">Rp {formatRibuan(shift.setoran_non_tunai)}</span>
                        </div>
                        {shift.selisih !== 0 && (
                          <div className="mt-2 bg-slate-50 p-2 rounded border border-slate-100 text-[10px]">
                            <span className="font-bold text-slate-500 block mb-0.5">Catatan Kasir:</span>
                            <span className="text-slate-700 italic">"{shift.keterangan || 'Tidak ada keterangan'}"</span>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

            </div>
          ) : (
            /* ================= AREA KHUSUS TAB LAPANGAN & GLOBAL (Tabel Full Width) ================= */
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden animate-in slide-in-from-bottom-4">
              <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
                <h3 className="font-bold text-slate-800 flex items-center gap-2"><span>🧾</span> Rincian Transaksi ({dataMetrik.length})</h3>
              </div>
              <div className="overflow-x-auto max-h-[500px] overflow-y-auto">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-white border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold tracking-wider sticky top-0 z-10">
                    <tr>
                      <th className="p-4 bg-white">Waktu & Petugas</th>
                      <th className="p-4 bg-white">Pelanggan / Toko</th>
                      <th className="p-4 bg-white text-right">Omset</th>
                      <th className="p-4 bg-white text-right text-red-500">Modal</th>
                      <th className="p-4 bg-white text-right text-blue-600">L. Kotor</th>
                      {tabAktif === 'Keduanya' && <th className="p-4 bg-white text-right text-amber-600">L. Up (Toko)</th>}
                      <th className="p-4 bg-white text-right text-emerald-600">L. Bersih / Hak Owner</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading ? (
                      <tr><td colSpan={tabAktif === 'Keduanya' ? "7" : "6"} className="p-8 text-center text-slate-400 font-bold">Memuat...</td></tr>
                    ) : dataMetrik.length === 0 ? (
                      <tr><td colSpan={tabAktif === 'Keduanya' ? "7" : "6"} className="p-8 text-center text-slate-400 font-bold">Tidak ada transaksi.</td></tr>
                    ) : (
                      dataMetrik.map(trx => (
                        <tr key={trx.id} className="hover:bg-slate-50 transition-colors">
                          <td className="p-4">
                            <p className="font-bold text-slate-700">{new Date(trx.tanggal).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })} <span className="text-slate-400 font-normal">| {new Date(trx.tanggal).toLocaleTimeString('id-ID', {hour: '2-digit', minute:'2-digit'})}</span></p>
                            <p className="text-[10px] text-slate-500 mt-0.5"><span className="font-bold text-indigo-500">{trx.petugas || 'Umum'}</span> • {trx.sumber}</p>
                          </td>
                          <td className="p-4 font-medium text-slate-600">{trx.pelanggan || 'Umum'}</td>
                          <td className="p-4 text-right font-black text-slate-800">Rp {formatRibuan(trx.omset)}</td>
                          <td className="p-4 text-right font-medium text-red-500">Rp {formatRibuan(trx.modal)}</td>
                          <td className="p-4 text-right font-bold text-blue-600">Rp {formatRibuan(trx.omset - trx.modal)}</td>
                          {tabAktif === 'Keduanya' && <td className="p-4 text-right font-bold text-amber-600">Rp {formatRibuan(trx.dana_operasional)}</td>}
                          <td className="p-4 text-right font-black text-emerald-600">Rp {formatRibuan(trx.laba_bersih)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  )
}

export default Laporan
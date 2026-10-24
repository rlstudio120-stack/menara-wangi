import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore'
import { db } from '../firebase'

function Laporan() {
  const navigate = useNavigate()
  const userRole = localStorage.getItem('userRole') || 'Sales'
  
  const [transaksiList, setTransaksiList] = useState([])
  const [logShift, setLogShift] = useState([])
  const [pengeluaranTokoList, setPengeluaranTokoList] = useState([])
  const [pengeluaranSalesList, setPengeluaranSalesList] = useState([])
  const [produkList, setProdukList] = useState([]) 
  
  const [filterWaktu, setFilterWaktu] = useState('Bulan Ini')
  const [tabAktif, setTabAktif] = useState('Toko') 
  const [filterPromo, setFilterPromo] = useState('Semua') 
  const [loading, setLoading] = useState(true)

  // ================= STATE MODAL TRANSAKSI =================
  const [showModalTrx, setShowModalTrx] = useState(false)
  const [selectedTrx, setSelectedTrx] = useState(null)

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

    const unsubPengToko = onSnapshot(collection(db, 'pengeluaran'), (snapshot) => {
      setPengeluaranTokoList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    const unsubPengSales = onSnapshot(collection(db, 'pengeluaran_sales'), (snapshot) => {
      setPengeluaranSalesList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      setProdukList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    return () => { unsubTrx(); unsubShift(); unsubPengToko(); unsubPengSales(); unsubProduk() }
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
  const pengeluaranTokoTampil = getFilteredData(pengeluaranTokoList, 'tanggal')
  const pengeluaranSalesTampil = getFilteredData(pengeluaranSalesList, 'tanggal')
  
  const dataToko = semuaDataTampil.filter(t => t.sumber && t.sumber.includes('Toko'))
  const dataLapangan = semuaDataTampil.filter(t => t.sumber === 'Kanvas (Lapangan)')

  const dataMetrik = tabAktif === 'Toko' ? dataToko : tabAktif === 'Lapangan' ? dataLapangan : semuaDataTampil

  const getModalAkurat = (trx) => {
    let mod = Number(trx.modal) || 0
    if (mod === 0 && trx.items && Array.isArray(trx.items)) {
      mod = trx.items.reduce((sum, i) => {
        let itemModal = Number(i.modal) || 0
        if (itemModal === 0) {
          const prodMatched = produkList.find(p => p.nama === i.nama)
          if (prodMatched) itemModal = Number(prodMatched.modal) || 0
        }
        return sum + (itemModal * (Number(i.qty) || 0))
      }, 0)
    }
    return mod
  }

  const totalOmset = dataMetrik.reduce((sum, item) => sum + (Number(item.omset) || 0), 0)
  const totalModal = dataMetrik.reduce((sum, item) => sum + getModalAkurat(item), 0)
  const totalLabaKotor = totalOmset - totalModal 
  
  const totalLabaUp = dataMetrik.reduce((sum, item) => sum + (Number(item.dana_operasional) || 0), 0)
  const totalLabaBersih = dataMetrik.reduce((sum, item) => {
    if (item.sumber === 'Kanvas (Lapangan)') {
      return sum + ((Number(item.omset) || 0) - getModalAkurat(item))
    }
    return sum + (Number(item.laba_bersih) || 0)
  }, 0)
  
  const hakOwner60Toko = dataToko.reduce((sum, t) => sum + (Number(t.laba_bersih) || 0), 0) * 0.6
  const hakInvestor40Toko = dataToko.reduce((sum, t) => sum + (Number(t.laba_bersih) || 0), 0) * 0.4

  const labaBersihTokoGlobal = dataToko.reduce((sum, t) => sum + (Number(t.laba_bersih) || 0), 0)
  const labaBersihLapanganGlobal = dataLapangan.reduce((sum, t) => sum + ((Number(t.omset) || 0) - getModalAkurat(t)), 0)
  const hakOwnerGlobalBruto = (labaBersihTokoGlobal * 0.6) + labaBersihLapanganGlobal

  const totalPengeluaranToko = pengeluaranTokoTampil.reduce((sum, item) => sum + (Number(item.nominal) || 0), 0)
  const totalPengeluaranLapangan = pengeluaranSalesTampil.reduce((sum, item) => sum + (Number(item.nominal) || 0), 0)
  const totalPengeluaranGlobal = totalPengeluaranToko + totalPengeluaranLapangan

  let omsetSpray = 0; let labaSpray = 0; let pcsSpray = 0; let bonusSpray = 0;
  let omsetRollOn = 0; let labaRollOn = 0; let pcsRollOn = 0; let bonusRollOn = 0;

  if (tabAktif === 'Lapangan') {
    dataLapangan.forEach(trx => {
      if (trx.items && Array.isArray(trx.items)) {
        trx.items.forEach(item => {
          const qty = Number(item.qty) || 0
          
          if (qty > 0) {
            const hargaJual = Number(item.jual) || 0
            let hargaModal = Number(item.modal) || 0
            
            if (hargaModal === 0) {
              const prodMatched = produkList.find(p => p.nama === item.nama)
              if (prodMatched) hargaModal = Number(prodMatched.modal) || 0
            }

            const itemOmset = hargaJual * qty
            const itemLaba = (hargaJual - hargaModal) * qty 
            
            const isPromoBonus = hargaJual < hargaModal

            const namaItem = (item.nama || '').toLowerCase()
            if (namaItem.includes('spray')) {
              omsetSpray += itemOmset; labaSpray += itemLaba; pcsSpray += qty;
              if (isPromoBonus) bonusSpray += qty;
            } else if (namaItem.includes('roll')) {
              omsetRollOn += itemOmset; labaRollOn += itemLaba; pcsRollOn += qty;
              if (isPromoBonus) bonusRollOn += qty;
            }
          }
        })
      }
    })
  }

  const dataTabelTampil = dataMetrik.filter(trx => {
    if (filterPromo === 'Semua') return true;
    if (filterPromo === 'Promo') {
      const adaTeksBonus = trx.bonus_diberikan && trx.bonus_diberikan !== '-';
      let adaBarangDiskon = false;
      if (trx.items && Array.isArray(trx.items)) {
        adaBarangDiskon = trx.items.some(item => {
          const hJual = Number(item.jual) || 0;
          let hModal = Number(item.modal) || 0;
          if (hModal === 0) {
            const prodMatched = produkList.find(p => p.nama === item.nama);
            if (prodMatched) hModal = Number(prodMatched.modal) || 0;
          }
          return hJual < hModal; 
        });
      }
      return adaTeksBonus || adaBarangDiskon;
    }
    return true;
  })

  const formatRibuan = (angka) => Math.round(angka || 0).toLocaleString('id-ID')

  const handleRowClick = (trx) => {
    setSelectedTrx(trx)
    setShowModalTrx(true)
  }

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans overflow-hidden">
      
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
          
          {tabAktif === 'Toko' && (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 md:gap-4 animate-in fade-in slide-in-from-bottom-2">
              <div className="bg-white p-3 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Omset</p>
                <h2 className="text-lg font-black text-slate-800">Rp {formatRibuan(totalOmset)}</h2>
              </div>
              <div className="bg-white p-3 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Modal</p>
                <h2 className="text-lg font-black text-red-500">Rp {formatRibuan(totalModal)}</h2>
              </div>
              <div className="bg-amber-50/50 p-3 rounded-2xl shadow-sm border border-amber-200">
                <p className="text-[9px] font-bold text-amber-600 uppercase tracking-widest mb-1">Laba Up</p>
                <h2 className="text-lg font-black text-amber-600">Rp {formatRibuan(totalLabaUp)}</h2>
              </div>
              <div className="bg-red-50/50 p-3 rounded-2xl shadow-sm border border-red-200">
                <p className="text-[9px] font-bold text-red-600 uppercase tracking-widest mb-1">Pengeluaran Toko</p>
                <h2 className="text-lg font-black text-red-600">-Rp {formatRibuan(totalPengeluaranToko)}</h2>
              </div>
              <div className="bg-blue-50/50 p-3 rounded-2xl shadow-sm border border-blue-200">
                <p className="text-[9px] font-bold text-blue-600 uppercase tracking-widest mb-1">Sisa Kas Toko</p>
                <h2 className="text-lg font-black text-blue-700">Rp {formatRibuan(totalLabaUp - totalPengeluaranToko)}</h2>
                <p className="text-[8px] text-blue-500 mt-1">Laba UP - Pengeluaran</p>
              </div>
              <div className="bg-emerald-50/50 p-3 rounded-2xl shadow-sm border border-emerald-200">
                <p className="text-[9px] font-bold text-emerald-600 uppercase tracking-widest mb-1">Hak Inv. (40%)</p>
                <h2 className="text-lg font-black text-emerald-600">Rp {formatRibuan(hakInvestor40Toko)}</h2>
              </div>
              <div className="bg-indigo-50/80 p-3 rounded-2xl shadow-sm border-2 border-indigo-300 transform scale-105">
                <p className="text-[9px] font-bold text-indigo-700 uppercase tracking-widest mb-1">Hak Owner (60%)</p>
                <h2 className="text-lg font-black text-indigo-700">Rp {formatRibuan(hakOwner60Toko)}</h2>
              </div>
            </div>
          )}

          {tabAktif === 'Lapangan' && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4 animate-in fade-in slide-in-from-bottom-2">
              <div className="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Omset Lapangan</p>
                <h2 className="text-xl font-black text-slate-800">Rp {formatRibuan(totalOmset)}</h2>
              </div>
              <div className="bg-white p-4 md:p-5 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Modal Lapangan</p>
                <h2 className="text-xl font-black text-red-500">Rp {formatRibuan(totalModal)}</h2>
              </div>
              <div className="bg-red-50 p-4 md:p-5 rounded-2xl shadow-sm border border-red-200">
                <p className="text-[9px] font-bold text-red-600 uppercase tracking-widest mb-1">Pengeluaran Lapangan</p>
                <h2 className="text-xl font-black text-red-600">-Rp {formatRibuan(totalPengeluaranLapangan)}</h2>
              </div>
              <div className="bg-emerald-50/50 p-4 md:p-5 rounded-2xl shadow-sm border border-emerald-200 transform scale-105">
                <p className="text-[9px] font-bold text-emerald-600 uppercase tracking-widest mb-1">Hak Lapangan Bersih</p>
                <h2 className="text-xl font-black text-emerald-600">Rp {formatRibuan(totalLabaKotor - totalPengeluaranLapangan)}</h2>
                <p className="text-[9px] text-emerald-700 mt-1">Laba Lapangan - Pengeluaran</p>
              </div>
            </div>
          )}

          {tabAktif === 'Keduanya' && (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-4 gap-4 animate-in fade-in slide-in-from-bottom-2">
              <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Omset Gabungan</p>
                <h2 className="text-2xl font-black text-slate-800">Rp {formatRibuan(totalOmset)}</h2>
              </div>
              <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Hak Owner Bruto</p>
                <h2 className="text-2xl font-black text-blue-600">Rp {formatRibuan(hakOwnerGlobalBruto)}</h2>
                <p className="text-[10px] text-blue-500 mt-1">Belum dipotong pengeluaran</p>
              </div>
              <div className="bg-red-50 p-5 rounded-2xl shadow-sm border border-red-200">
                <p className="text-[10px] font-bold text-red-600 uppercase tracking-widest mb-1">Total Pengeluaran</p>
                <h2 className="text-2xl font-black text-red-600">-Rp {formatRibuan(totalPengeluaranGlobal)}</h2>
                <p className="text-[10px] text-red-500 mt-1">Toko + Lapangan</p>
              </div>
              <div className="bg-indigo-600 p-5 rounded-2xl shadow-xl border border-indigo-700 text-white transform scale-105">
                <p className="text-[10px] font-bold text-indigo-200 uppercase tracking-widest mb-1">Laba Super Bersih</p>
                <h2 className="text-2xl font-black text-white">Rp {formatRibuan(hakOwnerGlobalBruto - totalPengeluaranGlobal)}</h2>
                <p className="text-[10px] text-indigo-300 mt-1">Hak Bruto - Pengeluaran Global</p>
              </div>
            </div>
          )}

          {tabAktif === 'Lapangan' && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 animate-in zoom-in duration-300">
              <div className="bg-white rounded-2xl shadow-sm border border-blue-200 p-4 relative overflow-hidden">
                <div className="absolute -right-4 -bottom-4 text-7xl opacity-5">💦</div>
                <h3 className="font-black text-blue-800 text-sm uppercase tracking-widest mb-4 flex items-center gap-2 relative z-10"><span>💦</span> Kategori SPRAY</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 relative z-10">
                  <div className="bg-blue-50 p-3 rounded-xl border border-blue-100 flex flex-col justify-center">
                    <p className="text-[9px] font-bold text-blue-500 uppercase mb-0.5">Total Keluar</p>
                    <p className="font-black text-blue-900 text-lg">{pcsSpray} <span className="text-[9px]">Pcs</span></p>
                  </div>
                  <div className="bg-rose-50 p-3 rounded-xl border border-rose-100 flex flex-col justify-center">
                    <p className="text-[9px] font-bold text-rose-500 uppercase mb-0.5" title="Terjual di bawah modal (Gratis/Diskon)">Bonus/Diskon</p>
                    <p className="font-black text-rose-700 text-lg">{bonusSpray} <span className="text-[9px]">Pcs</span></p>
                  </div>
                  <div className="bg-blue-50 p-3 rounded-xl border border-blue-100 flex flex-col justify-center">
                    <p className="text-[9px] font-bold text-blue-500 uppercase mb-0.5">Omset</p>
                    <p className="font-black text-blue-900 text-sm md:text-lg truncate">Rp {formatRibuan(omsetSpray)}</p>
                  </div>
                  <div className={`p-3 rounded-xl border flex flex-col justify-center ${labaSpray < 0 ? 'bg-red-50 border-red-200' : 'bg-indigo-50 border-indigo-200'}`}>
                    <p className={`text-[9px] font-bold uppercase mb-0.5 ${labaSpray < 0 ? 'text-red-500' : 'text-indigo-500'}`}>Hak Laba</p>
                    <p className={`font-black text-sm md:text-lg truncate ${labaSpray < 0 ? 'text-red-700' : 'text-indigo-700'}`}>Rp {formatRibuan(labaSpray)}</p>
                  </div>
                </div>
              </div>
              
              <div className="bg-white rounded-2xl shadow-sm border border-purple-200 p-4 relative overflow-hidden">
                <div className="absolute -right-4 -bottom-4 text-7xl opacity-5">🧪</div>
                <h3 className="font-black text-purple-800 text-sm uppercase tracking-widest mb-4 flex items-center gap-2 relative z-10"><span>🧪</span> Kategori ROLL ON</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 relative z-10">
                  <div className="bg-purple-50 p-3 rounded-xl border border-purple-100 flex flex-col justify-center">
                    <p className="text-[9px] font-bold text-purple-500 uppercase mb-0.5">Total Keluar</p>
                    <p className="font-black text-purple-900 text-lg">{pcsRollOn} <span className="text-[9px]">Pcs</span></p>
                  </div>
                  <div className="bg-rose-50 p-3 rounded-xl border border-rose-100 flex flex-col justify-center">
                    <p className="text-[9px] font-bold text-rose-500 uppercase mb-0.5" title="Terjual di bawah modal (Gratis/Diskon)">Bonus/Diskon</p>
                    <p className="font-black text-rose-700 text-lg">{bonusRollOn} <span className="text-[9px]">Pcs</span></p>
                  </div>
                  <div className="bg-purple-50 p-3 rounded-xl border border-purple-100 flex flex-col justify-center">
                    <p className="text-[9px] font-bold text-purple-500 uppercase mb-0.5">Omset</p>
                    <p className="font-black text-purple-900 text-sm md:text-lg truncate">Rp {formatRibuan(omsetRollOn)}</p>
                  </div>
                  <div className={`p-3 rounded-xl border flex flex-col justify-center ${labaRollOn < 0 ? 'bg-red-50 border-red-200' : 'bg-fuchsia-50 border-fuchsia-200'}`}>
                    <p className={`text-[9px] font-bold uppercase mb-0.5 ${labaRollOn < 0 ? 'text-red-500' : 'text-fuchsia-500'}`}>Hak Laba</p>
                    <p className={`font-black text-sm md:text-lg truncate ${labaRollOn < 0 ? 'text-red-700' : 'text-fuchsia-700'}`}>Rp {formatRibuan(labaRollOn)}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tabAktif === 'Toko' ? (
            <div className="flex flex-col xl:flex-row gap-6 animate-in slide-in-from-bottom-4">
              <div className="flex-[2] bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-[500px]">
                <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center shrink-0">
                  <h3 className="font-bold text-slate-800 flex items-center gap-2"><span>🧾</span> Rincian Transaksi Toko ({dataTabelTampil.length})</h3>
                  <select 
                    value={filterPromo}
                    onChange={(e) => setFilterPromo(e.target.value)}
                    className="text-xs font-bold bg-white border border-slate-200 text-slate-600 rounded-lg px-3 py-1.5 outline-none focus:border-indigo-500 shadow-sm cursor-pointer"
                  >
                    <option value="Semua">Semua Transaksi</option>
                    <option value="Promo">🎁 Hanya Bonus/Diskon</option>
                  </select>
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
                        <th className="p-3 bg-white text-right text-emerald-600">Dsr Bagi Hasil</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loading ? (
                        <tr><td colSpan="7" className="p-8 text-center text-slate-400 font-bold">Memuat...</td></tr>
                      ) : dataTabelTampil.length === 0 ? (
                        <tr><td colSpan="7" className="p-8 text-center text-slate-400 font-bold">Tidak ada transaksi.</td></tr>
                      ) : (
                        dataTabelTampil.map(trx => {
                          const trxModal = getModalAkurat(trx)
                          const trxLabaKotor = (Number(trx.omset) || 0) - trxModal
                          return (
                            <tr key={trx.id} onClick={() => handleRowClick(trx)} className="hover:bg-indigo-50 transition-colors text-xs cursor-pointer group">
                              <td className="p-3">
                                <p className="font-bold text-slate-700 group-hover:text-indigo-700">{new Date(trx.tanggal).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })}</p>
                                <p className="text-[9px] text-slate-400">{new Date(trx.tanggal).toLocaleTimeString('id-ID', {hour: '2-digit', minute:'2-digit'})}</p>
                              </td>
                              <td className="p-3 font-medium text-slate-600">{trx.petugas || 'Kasir'}</td>
                              <td className="p-3 text-right font-black text-slate-800">Rp {formatRibuan(trx.omset)}</td>
                              <td className="p-3 text-right font-medium text-red-500">Rp {formatRibuan(trxModal)}</td>
                              <td className="p-3 text-right font-bold text-blue-600">Rp {formatRibuan(trxLabaKotor)}</td>
                              <td className="p-3 text-right font-bold text-amber-600">Rp {formatRibuan(trx.dana_operasional)}</td>
                              <td className="p-3 text-right font-black text-emerald-600">Rp {formatRibuan(trx.laba_bersih)}</td>
                            </tr>
                          )
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex-1 bg-white rounded-2xl shadow-sm border border-slate-200 flex flex-col h-[500px]">
                <div className="p-4 border-b border-slate-100 bg-emerald-50 shrink-0">
                  <h3 className="font-black text-emerald-800 flex items-center gap-2"><span>💵</span> Arsip Tutup Shift Kasir</h3>
                </div>
                <div className="p-3 overflow-y-auto flex-1 space-y-3 bg-slate-50/50">
                  {shiftTampil.length === 0 ? (
                    <div className="text-center p-6 text-slate-400 font-bold border-2 border-dashed rounded-xl">Belum ada arsip shift.</div>
                  ) : (
                    shiftTampil.map(shift => (
                      <div key={shift.id} className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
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
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden animate-in slide-in-from-bottom-4">
              <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center">
                <h3 className="font-bold text-slate-800 flex items-center gap-2"><span>🧾</span> Rincian Transaksi ({dataTabelTampil.length})</h3>
                <select 
                  value={filterPromo}
                  onChange={(e) => setFilterPromo(e.target.value)}
                  className="text-xs font-bold bg-white border border-slate-200 text-slate-600 rounded-lg px-3 py-1.5 outline-none focus:border-indigo-500 shadow-sm cursor-pointer"
                >
                  <option value="Semua">Semua Transaksi</option>
                  <option value="Promo">🎁 Hanya Bonus/Diskon</option>
                </select>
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
                      <th className="p-4 bg-white text-right text-emerald-600">Dsr Bagi Hasil / Hak Lapangan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading ? (
                      <tr><td colSpan={tabAktif === 'Keduanya' ? "7" : "6"} className="p-8 text-center text-slate-400 font-bold">Memuat...</td></tr>
                    ) : dataTabelTampil.length === 0 ? (
                      <tr><td colSpan={tabAktif === 'Keduanya' ? "7" : "6"} className="p-8 text-center text-slate-400 font-bold">Tidak ada transaksi terkait.</td></tr>
                    ) : (
                      dataTabelTampil.map(trx => {
                        const trxModal = getModalAkurat(trx)
                        const trxLabaKotor = (Number(trx.omset) || 0) - trxModal
                        const trxBersih = trx.sumber === 'Kanvas (Lapangan)' ? trxLabaKotor : (Number(trx.laba_bersih) || 0)
                        
                        return (
                          <tr key={trx.id} onClick={() => handleRowClick(trx)} className="hover:bg-indigo-50 transition-colors cursor-pointer group">
                            <td className="p-4">
                              <p className="font-bold text-slate-700 group-hover:text-indigo-700">{new Date(trx.tanggal).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })} <span className="text-slate-400 font-normal">| {new Date(trx.tanggal).toLocaleTimeString('id-ID', {hour: '2-digit', minute:'2-digit'})}</span></p>
                              <p className="text-[10px] text-slate-500 mt-0.5"><span className="font-bold text-indigo-500">{trx.petugas || 'Umum'}</span> • {trx.sumber}</p>
                            </td>
                            <td className="p-4 font-medium text-slate-600">{trx.pelanggan || 'Umum'}</td>
                            <td className="p-4 text-right font-black text-slate-800">Rp {formatRibuan(trx.omset)}</td>
                            <td className="p-4 text-right font-medium text-red-500">Rp {formatRibuan(trxModal)}</td>
                            <td className="p-4 text-right font-bold text-blue-600">Rp {formatRibuan(trxLabaKotor)}</td>
                            {tabAktif === 'Keduanya' && <td className="p-4 text-right font-bold text-amber-600">Rp {formatRibuan(trx.dana_operasional)}</td>}
                            <td className="p-4 text-right font-black text-emerald-600">Rp {formatRibuan(trxBersih)}</td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* ================= MODAL RINCIAN TRANSAKSI ================= */}
      {showModalTrx && selectedTrx && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in duration-200 flex flex-col max-h-[90vh]">
            <div className="bg-slate-800 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg leading-none">Rincian Transaksi</h3>
              <button onClick={() => setShowModalTrx(false)} className="bg-white/10 hover:bg-white/20 rounded-full w-8 h-8 font-bold text-sm flex items-center justify-center">X</button>
            </div>
            
            <div className="p-5 overflow-y-auto bg-slate-50 space-y-4">
              <div className="text-center border-b border-slate-200 pb-4">
                <h2 className="text-xl font-black text-slate-800 mb-1">{selectedTrx.pelanggan || 'Pelanggan Umum'}</h2>
                <p className="text-[10px] font-bold text-slate-500">{new Date(selectedTrx.tanggal).toLocaleString('id-ID')}</p>
                <div className="mt-2 flex justify-center gap-2">
                   <span className="bg-indigo-100 text-indigo-700 text-[10px] font-bold px-2 py-1 rounded border border-indigo-200">{selectedTrx.sumber}</span>
                   <span className="bg-slate-200 text-slate-700 text-[10px] font-bold px-2 py-1 rounded border border-slate-300">Petugas: {selectedTrx.petugas}</span>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">📦 Rincian Produk:</p>
                {selectedTrx.items?.map((item, idx) => {
                   const hJual = Number(item.jual) || 0;
                   let hModal = Number(item.modal) || 0;
                   if (hModal === 0) {
                     const prodMatched = produkList.find(p => p.nama === item.nama);
                     if (prodMatched) hModal = Number(prodMatched.modal) || 0;
                   }
                   const isPromoBonus = hJual < hModal;

                   return (
                     <div key={idx} className={`p-3 rounded-xl border ${isPromoBonus ? 'bg-rose-50 border-rose-200' : 'bg-white border-slate-200'} shadow-sm`}>
                       <div className="flex justify-between items-start mb-2 border-b border-slate-100 pb-2">
                         <h4 className="font-bold text-slate-800 text-xs">{item.nama}</h4>
                         {isPromoBonus && <span className="bg-rose-500 text-white text-[9px] font-black px-1.5 py-0.5 rounded shadow-sm">🎁 BONUS/DISKON</span>}
                       </div>
                       <div className="grid grid-cols-3 gap-2 text-[10px] font-bold">
                         <div className="text-slate-600 bg-slate-100 px-2 py-1.5 rounded text-center">Qty: {item.qty}</div>
                         <div className="text-red-600 bg-red-50 px-2 py-1.5 rounded text-center truncate">Modal: Rp {formatRibuan(hModal)}</div>
                         <div className="text-emerald-600 bg-emerald-50 px-2 py-1.5 rounded text-center truncate">Jual: Rp {formatRibuan(hJual)}</div>
                       </div>
                     </div>
                   )
                })}
                {(!selectedTrx.items || selectedTrx.items.length === 0) && (
                   <p className="text-xs font-bold text-slate-400 text-center py-4">Rincian item tidak tersedia.</p>
                )}
              </div>
              
              <div className="border-t border-slate-200 pt-3 space-y-2">
                 <div className="flex justify-between text-xs font-bold mb-1">
                   <span className="text-slate-500">Total Omset</span>
                   <span className="text-slate-800 text-sm">Rp {formatRibuan(selectedTrx.omset)}</span>
                 </div>
                 {selectedTrx.bonus_diberikan && selectedTrx.bonus_diberikan !== '-' && (
                   <div className="flex justify-between text-xs font-bold bg-purple-100 p-2 rounded-lg text-purple-800 border border-purple-200">
                     <span>Bonus Tercatat</span>
                     <span>{selectedTrx.bonus_diberikan}</span>
                   </div>
                 )}
              </div>
            </div>
            <div className="p-4 bg-white border-t border-slate-200 shrink-0">
              <button onClick={() => setShowModalTrx(false)} className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3 rounded-xl transition-colors text-sm">Tutup Rincian</button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

export default Laporan
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy, doc, getDoc } from 'firebase/firestore'
import { db } from '../firebase'

function Sales() {
  const navigate = useNavigate()
  const [transaksiList, setTransaksiList] = useState([])
  const [salesList, setSalesList] = useState([])
  
  // DEFAULT: Kita set ke "Bulan Ini" agar akumulasi bonus lebih relevan
  const [waktuFilter, setWaktuFilter] = useState('bulan_ini')

  // DATA TARGET DARI PENGATURAN
  const [targetBonus, setTargetBonus] = useState({
    mode: 'Pcs', 
    target: 50,
    hadiahPcs: 1
  })

  useEffect(() => {
    const fetchTarget = async () => {
      const docBonus = await getDoc(doc(db, 'pengaturan', 'bonus'))
      if (docBonus.exists()) {
        setTargetBonus({
          mode: docBonus.data().mode_target_sales || 'Pcs',
          target: docBonus.data().target_sales || 50,
          hadiahPcs: docBonus.data().bonus_sales_pcs || 1
        })
      }
    }
    fetchTarget()

    const unsubSales = onSnapshot(collection(db, 'sales'), (snapshot) => {
      setSalesList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    const unsubTrx = onSnapshot(query(collection(db, 'transaksi'), orderBy('tanggal', 'desc')), (snapshot) => {
      const semuaTrx = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setTransaksiList(semuaTrx.filter(t => t.sumber === 'Kanvas (Lapangan)'))
    })

    return () => { unsubSales(); unsubTrx() }
  }, [])

  const filterWaktu = (trxDateStr) => {
    const today = new Date()
    const trxDate = new Date(trxDateStr)
    if (waktuFilter === 'hari_ini') {
      return trxDate.toDateString() === today.toDateString()
    } else if (waktuFilter === 'minggu_ini') {
      const startOfWeek = new Date(today.setDate(today.getDate() - today.getDay()))
      return trxDate >= startOfWeek
    } else if (waktuFilter === 'bulan_ini') {
      return trxDate.getMonth() === today.getMonth() && trxDate.getFullYear() === today.getFullYear()
    }
    return true
  }

  const trxTampil = transaksiList.filter(t => filterWaktu(t.tanggal))

  // Menghitung Data Kinerja Masing-masing Sales
  const leaderboard = salesList.map(sales => {
    const trxSales = trxTampil.filter(t => (t.petugas || '').toLowerCase() === sales.nama.toLowerCase())
    const omset = trxSales.reduce((sum, t) => sum + (t.omset || 0), 0)
    const kunjungan = trxSales.length
    
    let laku = 0
    let retur = 0
    trxSales.forEach(t => {
      if (t.items) {
        t.items.forEach(i => {
          laku += (Number(i.qty) || 0)
          retur += (Number(i.retur) || 0)
        })
      }
    })

    // RUMUS BONUS BERULANG (LOOPING PROGRESS BAR)
    let pencapaianSaatIni = targetBonus.mode === 'Omset' ? omset : laku
    let bonusDidapat = 0
    let sisaProgress = 0
    let progressPersen = 0

    if (targetBonus.target > 0) {
      // Hitung kelipatan bonus (Berapa kali dia nembus target)
      bonusDidapat = Math.floor(pencapaianSaatIni / targetBonus.target) * targetBonus.hadiahPcs
      
      // Sisa (Modulo) untuk baris kemajuan menuju bonus berikutnya
      sisaProgress = pencapaianSaatIni % targetBonus.target
      progressPersen = (sisaProgress / targetBonus.target) * 100
    }

    return { ...sales, omset, kunjungan, laku, retur, pencapaianSaatIni, bonusDidapat, sisaProgress, progressPersen }
  }).sort((a, b) => b.omset - a.omset) 

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative overflow-hidden">
      
      <div className="bg-slate-900 text-white shadow-lg p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 p-2 rounded-full transition-colors border border-slate-700">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold tracking-wide">Kinerja Tim Sales</h1>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50">
        <div className="max-w-4xl mx-auto space-y-6">

          {/* FILTER WAKTU & INFO TARGET */}
          <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-200 flex flex-col sm:flex-row justify-between items-center gap-4">
            <div className="flex bg-slate-100 p-1 rounded-xl w-full sm:w-auto">
              {[
                { id: 'hari_ini', label: 'Hari Ini' },
                { id: 'minggu_ini', label: 'Minggu Ini' },
                { id: 'bulan_ini', label: 'Bulan Ini' }
              ].map(tab => (
                <button 
                  key={tab.id} 
                  onClick={() => setWaktuFilter(tab.id)} 
                  className={`flex-1 px-4 py-2 text-xs font-bold rounded-lg transition-colors ${waktuFilter === tab.id ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-200'}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="bg-indigo-50 border border-indigo-100 px-4 py-2 rounded-xl text-center sm:text-right w-full sm:w-auto">
              <p className="text-[10px] font-bold text-indigo-500 uppercase tracking-widest mb-0.5">Syarat Bonus Berkelipatan</p>
              <p className="text-sm font-black text-indigo-800">
                {targetBonus.mode === 'Omset' 
                  ? `Tiap Kelipatan Rp ${targetBonus.target.toLocaleString('id-ID')} = Dapat ${targetBonus.hadiahPcs} Pcs`
                  : `Tiap Kelipatan ${targetBonus.target} Pcs = Dapat ${targetBonus.hadiahPcs} Pcs`}
              </p>
            </div>
          </div>

          {/* DAFTAR LEADERBOARD RANKING */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {leaderboard.length === 0 ? (
              <div className="col-span-full text-center py-10 text-slate-400 font-bold bg-white rounded-2xl border border-dashed">Belum ada data sales.</div>
            ) : (
              leaderboard.map((sales, index) => (
                <div key={sales.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 relative overflow-hidden flex flex-col justify-between hover:shadow-md transition-shadow">
                  
                  {/* Ornamen Juara 1 */}
                  {index === 0 && <div className="absolute top-0 right-0 w-24 h-24 bg-yellow-400 opacity-10 rounded-full blur-xl"></div>}

                  <div className="flex justify-between items-start mb-4 relative z-10">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 rounded-full flex justify-center items-center font-black text-lg shadow-sm border ${index === 0 ? 'bg-gradient-to-br from-yellow-300 to-yellow-500 text-yellow-900 border-yellow-200' : index === 1 ? 'bg-gradient-to-br from-slate-200 to-slate-400 text-slate-800 border-slate-300' : index === 2 ? 'bg-gradient-to-br from-orange-300 to-orange-500 text-orange-900 border-orange-200' : 'bg-slate-100 text-slate-400 border-slate-200'}`}>
                        {index + 1}
                      </div>
                      <div>
                        <h3 className="font-black text-slate-800 text-base uppercase tracking-tight">{sales.nama}</h3>
                        <p className="text-[10px] font-bold text-slate-500 flex items-center gap-1"><span>🏪</span> {sales.kunjungan} Toko Dikunjungi</p>
                      </div>
                    </div>
                    
                    <div className="text-right">
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-0.5">Total Setoran</p>
                      <p className={`font-black text-xl leading-none ${index === 0 ? 'text-indigo-700' : 'text-slate-700'}`}>
                        Rp {sales.omset.toLocaleString('id-ID')}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 mb-4 relative z-10 border-t border-slate-100 pt-4">
                    <div className="bg-blue-50 p-2.5 rounded-xl border border-blue-100 flex justify-between items-center">
                      <span className="text-[10px] font-bold text-blue-700 uppercase">🛍️ Barang Laku</span>
                      <span className="font-black text-sm text-blue-900">{sales.laku} <span className="text-[9px]">Pcs</span></span>
                    </div>
                    <div className="bg-amber-50 p-2.5 rounded-xl border border-amber-100 flex justify-between items-center">
                      <span className="text-[10px] font-bold text-amber-700 uppercase">🔄 Barang Retur</span>
                      <span className="font-black text-sm text-amber-900">{sales.retur} <span className="text-[9px]">Pcs</span></span>
                    </div>
                  </div>

                  {/* PROGRESS BAR INSENTIF LOOPING (Berulang ke 0) */}
                  <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 relative z-10 mt-auto">
                    <div className="flex justify-between items-end mb-2">
                      <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">
                        Target: {sales.sisaProgress.toLocaleString('id-ID')} / {targetBonus.target.toLocaleString('id-ID')} {targetBonus.mode}
                      </span>
                      {sales.bonusDidapat > 0 && (
                        <span className="bg-emerald-100 text-emerald-700 border border-emerald-300 px-2 py-0.5 rounded text-[10px] font-black animate-pulse">
                          🎁 TERKUMPUL: {sales.bonusDidapat} PCS
                        </span>
                      )}
                    </div>
                    
                    {/* Bar Grafik dengan efek kilap */}
                    <div className="w-full bg-slate-200 rounded-full h-2.5 overflow-hidden border border-slate-300 shadow-inner">
                      <div 
                        className="bg-gradient-to-r from-indigo-500 to-purple-500 h-2.5 rounded-full transition-all duration-1000 ease-out relative"
                        style={{ width: `${sales.progressPersen}%` }}
                      ></div>
                    </div>
                    <p className="text-[9px] font-bold text-slate-400 mt-1.5 text-right">
                      Sisa {targetBonus.mode === 'Omset' ? `Rp ${(targetBonus.target - sales.sisaProgress).toLocaleString('id-ID')}` : `${targetBonus.target - sales.sisaProgress} Pcs`} lagi menuju bonus berikutnya.
                    </p>
                  </div>

                </div>
              ))
            )}
          </div>

        </div>
      </div>
    </div>
  )
}

export default Sales
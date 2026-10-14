import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, doc, updateDoc, query, orderBy, setDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Sales() {
  const navigate = useNavigate()
  const [salesList, setSalesList] = useState([])
  const [transaksiList, setTransaksiList] = useState([])
  const [pencarian, setPencarian] = useState('')
  
  // STATE TARGET SALES
  const [targetGlobal, setTargetGlobal] = useState(10000000) // Default 10 Juta
  
  const [showModal, setShowModal] = useState(false)
  const [activeId, setActiveId] = useState(null)
  const [form, setForm] = useState({ nama: '', no_hp: '' })

  // STATE ANALITIK INDIVIDU
  const [showAnalitik, setShowAnalitik] = useState(false)
  const [salesTerpilih, setSalesTerpilih] = useState(null)

  const isSuperAdmin = localStorage.getItem('userNama') === 'Owner / Super Admin'
  const userRole = localStorage.getItem('userRole') || 'Sales'

  useEffect(() => {
    // 1. Ambil Data Master Sales
    const unsubSales = onSnapshot(collection(db, 'sales'), (snapshot) => {
      setSalesList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    // 2. Ambil Semua Transaksi untuk Kinerja
    const unsubTrx = onSnapshot(query(collection(db, 'transaksi'), orderBy('tanggal', 'desc')), (snapshot) => {
      setTransaksiList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    // 3. Ambil Target Sales Global
    const unsubTarget = onSnapshot(doc(db, 'pengaturan', 'target_sales'), (docSnap) => {
      if (docSnap.exists()) setTargetGlobal(docSnap.data().target_omset || 10000000)
    })

    return () => { unsubSales(); unsubTrx(); unsubTarget() }
  }, [])

  // ================= FUNGSI EDIT KONTAK =================
  const bukaModalEdit = (sales) => {
    setActiveId(sales.id)
    setForm({ nama: sales.nama, no_hp: sales.no_hp })
    setShowModal(true)
  }

  const handleSimpan = async () => {
    try {
      await updateDoc(doc(db, 'sales', activeId), { no_hp: form.no_hp })
      await updateDoc(doc(db, 'users', activeId), { no_hp: form.no_hp }).catch(() => {})
      Swal.fire('Diperbarui!', 'Nomor kontak sales berhasil diubah.', 'success')
      setShowModal(false)
    } catch (error) { Swal.fire('Gagal', error.message, 'error') }
  }

  // ================= FUNGSI EDIT TARGET (HANYA OWNER) =================
  const handleEditTarget = async () => {
    const { value: targetBaru } = await Swal.fire({
      title: 'Atur Target Omset',
      html: 'Berapa Rupiah target omset <b>bulanan</b> yang harus dicapai setiap Sales?',
      input: 'number',
      inputValue: targetGlobal,
      showCancelButton: true,
      confirmButtonText: 'Simpan Target',
      inputValidator: (val) => (!val || val <= 0) ? 'Harus lebih dari Rp 0!' : null
    })
    
    if (targetBaru) {
      await setDoc(doc(db, 'pengaturan', 'target_sales'), { target_omset: Number(targetBaru) })
      Swal.fire('Tersimpan!', `Target diubah menjadi Rp ${Number(targetBaru).toLocaleString('id-ID')}`, 'success')
    }
  }

  // ================= MESIN ANALITIK (BULAN INI) =================
  const bulanIni = new Date().toISOString().slice(0, 7)

  const salesDenganKinerja = salesList.map(sales => {
    const trxSalesBulanIni = transaksiList.filter(t => 
      t.sumber === 'Kanvas (Lapangan)' && 
      (t.petugas || '').trim().toLowerCase() === (sales.nama || '').trim().toLowerCase() &&
      t.tanggal.startsWith(bulanIni)
    )

    const totalOmset = trxSalesBulanIni.reduce((sum, t) => sum + (t.omset || 0), 0)
    let totalLaku = 0
    trxSalesBulanIni.forEach(t => {
      if (t.items) { t.items.forEach(i => totalLaku += (Number(i.qty) || 0)) }
    })

    const tokoUnik = [...new Set(trxSalesBulanIni.map(t => t.pelanggan))]
    const totalKunjungan = tokoUnik.length

    return { 
      ...sales, 
      kinerja: { omset: totalOmset, laku: totalLaku, kunjungan: totalKunjungan },
      trxBulanIni: trxSalesBulanIni // Disimpan untuk Analitik Detail
    }
  })

  // URUTKAN BERDASARKAN OMSET TERBESAR
  const salesTerurut = [...salesDenganKinerja].sort((a, b) => b.kinerja.omset - a.kinerja.omset)

  const dataTampil = salesTerurut.filter(s => 
    s.nama.toLowerCase().includes(pencarian.toLowerCase()) || 
    (s.no_hp || '').includes(pencarian)
  )

  const getJuaraIcon = (index) => {
    if (index === 0) return { icon: '👑', color: 'bg-yellow-100 text-yellow-600 border-yellow-200' }
    if (index === 1) return { icon: '🥈', color: 'bg-slate-200 text-slate-600 border-slate-300' }
    if (index === 2) return { icon: '🥉', color: 'bg-orange-100 text-orange-700 border-orange-200' }
    return { icon: `#${index + 1}`, color: 'bg-slate-100 text-slate-500 border-slate-200' }
  }

  // ================= BUKA MODAL ANALITIK DETAIL =================
  const bukaAnalitik = (sales) => {
    const produkMap = {}
    const outletMap = {}

    // Hitung Produk Terlaris & Outlet Terbesar
    sales.trxBulanIni.forEach(t => {
      const namaToko = t.pelanggan || 'Umum'
      if (!outletMap[namaToko]) outletMap[namaToko] = 0
      outletMap[namaToko] += (t.omset || 0)

      if (t.items) {
        t.items.forEach(i => {
          if (!produkMap[i.nama]) produkMap[i.nama] = 0
          produkMap[i.nama] += (Number(i.qty) || 0)
        })
      }
    })

    // Ubah ke Array dan Sorting Descending, Ambil Top 3
    const topProduk = Object.entries(produkMap).sort((a, b) => b[1] - a[1]).slice(0, 3)
    const topOutlet = Object.entries(outletMap).sort((a, b) => b[1] - a[1]).slice(0, 3)

    setSalesTerpilih({ ...sales, topProduk, topOutlet })
    setShowAnalitik(true)
  }

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans">
      
      {/* HEADER */}
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10 flex-shrink-0 flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide hidden sm:block">Leaderboard Sales</h1>
        </div>
        
        <div className="flex gap-2">
          <div className="bg-blue-100 text-blue-800 px-4 py-2 rounded-xl font-bold text-xs border border-blue-200 shadow-sm flex items-center gap-2">
            <span>📊</span> {new Date().toLocaleString('id-ID', { month: 'long', year: 'numeric' })}
          </div>
          {(userRole === 'Owner' || userRole === 'Super Admin') && (
            <button onClick={handleEditTarget} className="bg-amber-50 text-amber-600 hover:bg-amber-100 border border-amber-200 px-4 py-2 rounded-xl font-bold text-xs shadow-sm transition-colors">
              🎯 Atur Target Omset
            </button>
          )}
        </div>
      </div>

      <div className="p-4 pb-0 z-10 flex-shrink-0">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row gap-3">
          <input type="text" value={pencarian} onChange={(e) => setPencarian(e.target.value)} placeholder="🔍 Cari nama atau nomor HP..." className="flex-1 bg-white border border-slate-200 p-3 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium shadow-sm" />
          <div className="bg-indigo-50 text-indigo-800 px-4 py-3 rounded-xl font-bold text-sm border border-indigo-200 flex items-center justify-center whitespace-nowrap shadow-sm">
            Total: {salesList.length} Tim
          </div>
        </div>
      </div>

      {/* KARTU SALES LEADERBOARD */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {dataTampil.length === 0 ? (
              <div className="col-span-full text-center py-10 text-slate-400 font-bold bg-white rounded-2xl border border-dashed">Belum ada data tim sales.</div>
            ) : (
              dataTampil.map((s, index) => {
                const juara = getJuaraIcon(index)
                const isNol = s.kinerja.omset === 0
                
                // KALKULASI PROGRESS BAR
                const persentaseRaw = (s.kinerja.omset / targetGlobal) * 100
                const persenProgress = Math.min(100, Math.max(0, persentaseRaw))
                
                // Warna Progress Bar
                let warnaBar = 'bg-red-500'
                if (persentaseRaw >= 100) warnaBar = 'bg-emerald-500'
                else if (persentaseRaw >= 50) warnaBar = 'bg-amber-400'

                return (
                  <div key={s.id} className="bg-white rounded-[24px] shadow-sm border border-slate-200 hover:shadow-md transition-all flex flex-col relative overflow-hidden group">
                    
                    {index === 0 && !isNol && <div className="absolute top-0 right-0 w-32 h-32 bg-yellow-400 opacity-10 rounded-full blur-2xl transform translate-x-1/2 -translate-y-1/2"></div>}
                    
                    <div className="p-5 border-b border-slate-100 flex justify-between items-start relative z-10">
                      <div className="flex gap-3 items-center">
                        <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-black text-xl shadow-inner border ${index === 0 && !isNol ? 'bg-gradient-to-br from-yellow-300 to-yellow-500 text-white border-yellow-400' : 'bg-indigo-50 text-indigo-600 border-indigo-100'}`}>
                          {s.nama.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <h3 className="font-extrabold text-slate-800 text-lg uppercase tracking-tight line-clamp-1">{s.nama}</h3>
                          <p className="text-[10px] font-bold text-slate-400 mt-0.5 flex items-center gap-1">
                            <span>📱</span> {s.no_hp || 'Belum ada nomor'}
                          </p>
                        </div>
                      </div>
                      <div className={`px-2.5 py-1 rounded-lg border font-black text-sm flex items-center justify-center ${isNol ? 'bg-slate-100 text-slate-400 border-slate-200' : juara.color}`}>
                        {isNol ? '-' : juara.icon}
                      </div>
                    </div>
                    
                    <div className="p-5 flex-1 relative z-10 bg-slate-50/50">
                      <div className="flex justify-between items-end mb-1">
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Omset Bulan Ini</p>
                        <p className={`text-xl font-black ${index === 0 && !isNol ? 'text-yellow-600' : isNol ? 'text-slate-400' : 'text-indigo-700'}`}>
                          Rp {s.kinerja.omset.toLocaleString('id-ID')}
                        </p>
                      </div>

                      {/* PROGRESS BAR TARGET */}
                      <div className="mt-2 mb-4">
                        <div className="flex justify-between text-[9px] font-bold text-slate-400 mb-1">
                          <span>Target: Rp {(targetGlobal / 1000000).toLocaleString('id-ID')} Juta</span>
                          <span className={persentaseRaw >= 100 ? 'text-emerald-600' : ''}>{persentaseRaw.toFixed(1)}%</span>
                        </div>
                        <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                          <div className={`h-full ${warnaBar} transition-all duration-1000`} style={{ width: `${persenProgress}%` }}></div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 text-center divide-x divide-slate-200 border-t border-slate-200 pt-3">
                        <div>
                          <p className="text-[9px] font-bold text-slate-400 uppercase mb-0.5">Barang Laku</p>
                          <p className="text-sm font-black text-slate-800">{s.kinerja.laku} <span className="text-[9px] font-bold text-slate-500">pcs</span></p>
                        </div>
                        <div>
                          <p className="text-[9px] font-bold text-slate-400 uppercase mb-0.5">Toko Diurus</p>
                          <p className="text-sm font-black text-slate-800">{s.kinerja.kunjungan} <span className="text-[9px] font-bold text-slate-500">toko</span></p>
                        </div>
                      </div>
                    </div>
                    
                    {/* TOMBOL AKSI (ANALITIK & EDIT) */}
                    <div className="p-3 border-t border-slate-100 bg-white relative z-10 flex gap-2">
                      <button onClick={() => bukaAnalitik(s)} className="flex-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold py-2.5 rounded-xl text-xs transition-colors flex items-center justify-center gap-1 border border-indigo-100">
                        <span>📈</span> Analitik
                      </button>
                      {(userRole === 'Owner' || userRole === 'Super Admin') && (
                        <button onClick={() => bukaModalEdit(s)} className="w-10 bg-slate-50 hover:bg-slate-100 text-slate-500 font-bold rounded-xl text-xs transition-colors flex items-center justify-center border border-slate-200" title="Edit Kontak">
                          ✏️
                        </button>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* ================= MODAL ANALITIK INDIVIDU ================= */}
      {showAnalitik && salesTerpilih && (
        <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md animate-in fade-in zoom-in duration-200 overflow-hidden flex flex-col max-h-[90vh]">
            
            <div className="bg-slate-800 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg">Raport Kinerja</h3>
              <button onClick={() => setShowAnalitik(false)} className="bg-white/10 hover:bg-white/20 rounded-full w-8 h-8 font-bold text-sm transition-colors">X</button>
            </div>
            
            <div className="p-5 overflow-y-auto bg-slate-50 space-y-5">
              
              {/* HEADER PROFIL DI POPUP */}
              <div className="text-center pb-4 border-b border-slate-200">
                <div className="w-16 h-16 bg-indigo-100 text-indigo-600 rounded-2xl mx-auto flex items-center justify-center font-black text-3xl mb-3 shadow-sm border border-indigo-200">
                  {salesTerpilih.nama.charAt(0).toUpperCase()}
                </div>
                <h2 className="text-2xl font-black text-slate-800 uppercase tracking-tight">{salesTerpilih.nama}</h2>
                <div className="mt-2 text-3xl font-black text-indigo-700">Rp {salesTerpilih.kinerja.omset.toLocaleString('id-ID')}</div>
                <p className="text-[10px] font-bold text-slate-400 mt-1 uppercase tracking-widest">Total Omset Bulan Ini</p>
              </div>

              {/* DAFTAR TOP 3 PRODUK */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <h3 className="text-xs font-bold text-slate-800 mb-3 uppercase tracking-wider flex items-center gap-2">🏆 3 Produk Andalan</h3>
                {salesTerpilih.topProduk.length === 0 ? (
                  <p className="text-[10px] text-slate-400 font-bold text-center py-2">Belum ada penjualan bulan ini.</p>
                ) : (
                  <ul className="space-y-2">
                    {salesTerpilih.topProduk.map(([namaProduk, jumlahLaku], index) => (
                      <li key={index} className="flex justify-between items-center bg-blue-50/50 p-2 rounded-lg border border-blue-100">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-black text-blue-400 bg-white px-1.5 rounded shadow-sm border border-blue-100">{index + 1}</span>
                          <span className="font-bold text-slate-700 text-[11px] truncate w-40">{namaProduk}</span>
                        </div>
                        <span className="bg-blue-600 text-white font-black px-2 py-0.5 rounded text-[10px]">{jumlahLaku} pcs</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* DAFTAR TOP 3 OUTLET */}
              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <h3 className="text-xs font-bold text-slate-800 mb-3 uppercase tracking-wider flex items-center gap-2">🏪 3 Toko Teratas</h3>
                {salesTerpilih.topOutlet.length === 0 ? (
                  <p className="text-[10px] text-slate-400 font-bold text-center py-2">Belum mengunjungi outlet bulan ini.</p>
                ) : (
                  <ul className="space-y-2">
                    {salesTerpilih.topOutlet.map(([namaOutlet, omsetOutlet], index) => (
                      <li key={index} className="flex justify-between items-center bg-emerald-50/50 p-2 rounded-lg border border-emerald-100">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-black text-emerald-400 bg-white px-1.5 rounded shadow-sm border border-emerald-100">{index + 1}</span>
                          <span className="font-bold text-slate-700 text-[11px] truncate w-32">{namaOutlet}</span>
                        </div>
                        <span className="font-black text-emerald-700 text-[10px]">Rp {omsetOutlet.toLocaleString('id-ID')}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL EDIT KONTAK (HANYA OWNER) ================= */}
      {showModal && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md animate-in fade-in zoom-in duration-200 overflow-hidden">
            <div className="bg-indigo-600 p-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-lg">Edit Kontak Sales</h3>
              <button onClick={() => setShowModal(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nama Sales</label>
                <input type="text" disabled={true} value={form.nama} className="w-full bg-slate-100 border border-slate-200 p-3 rounded-xl font-bold text-slate-500 cursor-not-allowed" />
                <p className="text-[10px] font-bold text-slate-400 mt-1">*Nama hanya bisa diubah melalui Manajemen Akun Pegawai.</p>
              </div>
              
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nomor HP / WhatsApp</label>
                <input type="tel" value={form.no_hp} onChange={e => setForm({...form, no_hp: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm" />
              </div>
              
              <button onClick={handleSimpan} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3.5 rounded-xl font-bold shadow-md mt-2">Simpan Perubahan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Sales
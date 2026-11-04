import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy, addDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function RekapSales() {
  const navigate = useNavigate()
  const salesName = localStorage.getItem('userNama') || 'Tamu'
  
  const [transaksiHariIni, setTransaksiHariIni] = useState([])
  const [produkJadiList, setProdukJadiList] = useState([])
  const [outletList, setOutletList] = useState([])
  
  // STATE PENGELUARAN
  const [pengeluaranHariIni, setPengeluaranHariIni] = useState([])

  const [filterBonus, setFilterBonus] = useState('Semua') 
  const [trxDetail, setTrxDetail] = useState(null)
  
  // STATE MODAL
  const [showModal, setShowModal] = useState(false) 
  const [showModalPengeluaran, setShowModalPengeluaran] = useState(false) 
  const [formPengeluaran, setFormPengeluaran] = useState({ keterangan: '', nominal: '' })

  // STANDARISASI TANGGAL SERVER
  const todayStr = new Date().toISOString().split('T')[0]

  useEffect(() => {
    const unsubTrx = onSnapshot(query(collection(db, 'transaksi'), orderBy('tanggal', 'desc')), (snapshot) => {
      const semuaTrx = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      const trxMilikku = semuaTrx.filter(t => {
        const tglTrx = t.tanggal.split('T')[0]
        return tglTrx === todayStr && 
               t.sumber === 'Kanvas (Lapangan)' && 
               (t.petugas || '').trim().toLowerCase() === salesName.trim().toLowerCase()
      })
      setTransaksiHariIni(trxMilikku)
    })

    const unsubPengeluaran = onSnapshot(collection(db, 'pengeluaran_sales'), (snapshot) => {
      const semuaPengeluaran = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      const pengeluaranMilikku = semuaPengeluaran.filter(p => {
        const tglP = p.tanggal.split('T')[0]
        return tglP === todayStr && (p.petugas || '').trim().toLowerCase() === salesName.trim().toLowerCase()
      })
      setPengeluaranHariIni(pengeluaranMilikku)
    })

    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      const semua = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setProdukJadiList(semua.filter(p => p.kategori === 'Produk Jadi'))
    })

    const unsubOutlet = onSnapshot(collection(db, 'outlets'), (snapshot) => {
      setOutletList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    return () => { unsubTrx(); unsubPengeluaran(); unsubProduk(); unsubOutlet() }
  }, [salesName, todayStr])

  const getStokPribadi = (produk) => {
    if (!produk || !produk.stok_sales_detail) return 0
    const keyYangCocok = Object.keys(produk.stok_sales_detail).find(k => k.trim().toLowerCase() === salesName.trim().toLowerCase())
    return keyYangCocok ? produk.stok_sales_detail[keyYangCocok] : 0
  }

  // ================= KALKULASI REKAP =================
  const totalUangTagihan = transaksiHariIni.reduce((sum, t) => sum + (t.omset || 0), 0)
  const totalPengeluaran = pengeluaranHariIni.reduce((sum, p) => sum + (p.nominal || 0), 0)
  const setorBersih = totalUangTagihan - totalPengeluaran 
  
  let lakuRoll = 0, lakuSpray = 0, lakuLain = 0
  let returRoll = 0, returSpray = 0, returLain = 0
  let sisaRoll = 0, sisaSpray = 0, sisaLain = 0

  transaksiHariIni.forEach(t => {
    if (t.items) {
      t.items.forEach(i => {
        const nama = (i.nama || '').toLowerCase()
        const qtyLaku = Number(i.qty) || 0
        const qtyRetur = Number(i.retur) || 0
        
        if (nama.includes('roll')) { lakuRoll += qtyLaku; returRoll += qtyRetur }
        else if (nama.includes('spray')) { lakuSpray += qtyLaku; returSpray += qtyRetur }
        else { lakuLain += qtyLaku; returLain += qtyRetur }
      })
    }
  })

  produkJadiList.forEach(p => {
    const sisa = getStokPribadi(p)
    if (sisa > 0) {
      const nama = (p.nama || '').toLowerCase()
      if (nama.includes('roll')) sisaRoll += sisa
      else if (nama.includes('spray')) sisaSpray += sisa
      else sisaLain += sisa
    }
  })

  const bukaDetail = (trx) => {
    setTrxDetail(trx)
    setShowModal(true)
  }

  const transaksiTampil = transaksiHariIni.filter(trx => {
    if (filterBonus === 'Semua') return true
    if (filterBonus === 'Diberikan') return trx.bonus_diberikan && trx.bonus_diberikan !== '-'
    if (filterBonus === 'Terhutang') {
      const outletTerkait = outletList.find(o => o.nama_toko === trx.pelanggan || o.nama === trx.pelanggan)
      return outletTerkait && outletTerkait.bonus_terhutang > 0
    }
    return true
  })

  const countDiberikan = transaksiHariIni.filter(trx => trx.bonus_diberikan && trx.bonus_diberikan !== '-').length
  const countTerhutang = transaksiHariIni.filter(trx => {
    const o = outletList.find(o => o.nama_toko === trx.pelanggan || o.nama === trx.pelanggan)
    return o && o.bonus_terhutang > 0
  }).length

  // ================= FUNGSI CATAT PENGELUARAN LAPANGAN =================
  const bukaModalPengeluaran = () => {
    setFormPengeluaran({ keterangan: '', nominal: '' })
    setShowModalPengeluaran(true)
  }

  const prosesSimpanPengeluaran = async () => {
    const nominal = parseInt(formPengeluaran.nominal.replace(/\./g, ''), 10)
    const keterangan = formPengeluaran.keterangan

    if (!keterangan || isNaN(nominal) || nominal <= 0) {
      return Swal.fire('Gagal', 'Keterangan dan Nominal wajib diisi dengan benar.', 'error')
    }

    try {
      await addDoc(collection(db, 'pengeluaran_sales'), {
        keterangan: keterangan,
        nominal: nominal,
        petugas: salesName,
        tanggal: new Date().toISOString() 
      })
      Swal.fire('Berhasil!', 'Pengeluaran Lapangan telah dicatat.', 'success')
      setShowModalPengeluaran(false)
    } catch (error) {
      Swal.fire('Gagal Menyimpan', error.message, 'error')
    }
  }


  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative overflow-hidden">
      
      <div className="bg-slate-900 text-white shadow-lg p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 p-2 rounded-full transition-colors border border-slate-700">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <div>
            <h1 className="text-xl font-bold tracking-wide leading-none">Rekap Hari Ini</h1>
            <p className="text-[10px] text-slate-400 font-medium mt-1">{new Date().toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50">
        <div className="max-w-3xl mx-auto space-y-4">

          {/* KARTU 1 - UANG SETORAN BERSIH (HIJAU TUA) */}
          <div className="bg-emerald-600 rounded-2xl shadow-sm border border-emerald-700 overflow-hidden relative text-white">
            <div className="absolute top-0 right-0 w-32 h-32 bg-emerald-400 opacity-20 rounded-full blur-2xl"></div>
            
            {/* TOMBOL PENGELUARAN MENCOLOK DI POJOK KARTU UTAMA */}
            <button 
                onClick={bukaModalPengeluaran}
                className="absolute top-4 right-4 bg-red-600 hover:bg-red-700 text-white font-black text-[10px] md:text-xs px-3.5 py-2 rounded-xl border-2 border-red-700 shadow-xl transition-transform hover:scale-105 active:scale-95 flex items-center gap-1 z-20"
                title="Catat pengeluaran bensin, parkir, dll dari uang penjualan"
            >
                <span>➕</span> Catat Keluar
            </button>

            <div className="p-5 text-center relative z-10 mt-4 md:mt-0">
              <p className="text-xs font-bold text-emerald-100 uppercase tracking-wider mb-1">Setoran Uang Fisik</p>
              <h2 className="text-4xl md:text-5xl font-black tracking-tighter drop-shadow-md">
                {setorBersih < 0 ? `-Rp ${Math.abs(setorBersih).toLocaleString('id-ID')}` : `Rp ${setorBersih.toLocaleString('id-ID')}`}
              </h2>
              
              <div className="flex justify-center items-center gap-2 mt-4 text-[10px] font-bold">
                <span className="bg-emerald-700 text-white px-2.5 py-1 rounded-lg border border-emerald-500 shadow-sm backdrop-blur-sm">
                  Omset Kotor: Rp {totalUangTagihan.toLocaleString('id-ID')}
                </span>
                {totalPengeluaran > 0 && (
                  <span className="bg-red-700 text-white px-2.5 py-1 rounded-lg border border-red-400 shadow-sm backdrop-blur-sm">
                    Pengeluaran: -Rp {totalPengeluaran.toLocaleString('id-ID')}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* KARTU RINCIAN PENGELUARAN */}
          {pengeluaranHariIni.length > 0 && (
            <div className="bg-red-600 p-4 rounded-2xl shadow-sm border border-red-700 relative overflow-hidden">
              <div className="absolute -right-4 -bottom-4 text-6xl opacity-10">⛽</div>
              <h3 className="font-bold text-white text-sm mb-3 flex items-center gap-2 relative z-10"><span>⛽</span> Rincian Pengeluaran</h3>
              <ul className="space-y-2 relative z-10">
                {pengeluaranHariIni.map((p, idx) => (
                  <li key={idx} className="flex justify-between items-center bg-white px-3 py-2.5 rounded-xl border border-red-200 text-xs font-bold shadow-sm">
                    <span className="text-slate-800">{p.keterangan}</span>
                    <span className="text-red-600 bg-red-100 px-2.5 py-1 rounded-lg border border-red-300">-Rp {p.nominal.toLocaleString('id-ID')}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* KARTU 2 & 3: LAKU & RETUR */}
          <div className="grid grid-cols-2 gap-3 md:gap-4">
            <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
              <h3 className="font-bold text-blue-800 text-sm mb-3 flex items-center gap-2"><span>🛍️</span> Total Terjual</h3>
              <div className="space-y-2">
                <div className="flex justify-between items-center bg-blue-50 px-3 py-2 rounded-lg border border-blue-100">
                  <span className="text-xs font-bold text-blue-700">Roll</span>
                  <span className="text-sm font-black text-blue-900">{lakuRoll}</span>
                </div>
                <div className="flex justify-between items-center bg-blue-50 px-3 py-2 rounded-lg border border-blue-100">
                  <span className="text-xs font-bold text-blue-700">Spray</span>
                  <span className="text-sm font-black text-blue-900">{lakuSpray}</span>
                </div>
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
              <h3 className="font-bold text-amber-800 text-sm mb-3 flex items-center gap-2"><span>🔄</span> Produk Retur</h3>
              <div className="space-y-2">
                <div className="flex justify-between items-center bg-amber-50 px-3 py-2 rounded-lg border border-amber-100">
                  <span className="text-xs font-bold text-amber-700">Roll</span>
                  <span className="text-sm font-black text-amber-900">{returRoll}</span>
                </div>
                <div className="flex justify-between items-center bg-amber-50 px-3 py-2 rounded-lg border border-amber-100">
                  <span className="text-xs font-bold text-amber-700">Spray</span>
                  <span className="text-sm font-black text-amber-900">{returSpray}</span>
                </div>
              </div>
            </div>
          </div>

          {/* KARTU 4: SISA TAS */}
          <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
            <h3 className="font-bold text-slate-800 mb-3 flex items-center gap-2"><span>🎒</span> Sisa Tas (Kembali ke Gudang)</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-100 px-3 py-2 rounded-lg border border-slate-200 text-center">
                <p className="text-[10px] font-bold text-slate-500 uppercase mb-0.5">Sisa Roll</p>
                <p className="text-lg font-black text-slate-800">{sisaRoll}</p>
              </div>
              <div className="bg-slate-100 px-3 py-2 rounded-lg border border-slate-200 text-center">
                <p className="text-[10px] font-bold text-slate-500 uppercase mb-0.5">Sisa Spray</p>
                <p className="text-lg font-black text-slate-800">{sisaSpray}</p>
              </div>
            </div>
          </div>

          {/* DAFTAR KUNJUNGAN OUTLET */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden mt-6">
            <div className="bg-slate-800 p-3 text-white flex justify-between items-center">
              <h3 className="font-bold text-sm">Riwayat Kunjungan</h3>
              <span className="bg-slate-700 px-2 py-0.5 rounded text-[10px]">{transaksiHariIni.length} Nota</span>
            </div>
            
            <div className="bg-slate-50 border-b border-slate-200 p-2.5 flex gap-2 overflow-x-auto no-scrollbar">
              <button onClick={() => setFilterBonus('Semua')} className={`px-4 py-1.5 rounded-xl font-bold text-xs whitespace-nowrap transition-colors border ${filterBonus === 'Semua' ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-500 border-slate-300 hover:bg-slate-100'}`}>Semua Kunjungan</button>
              <button onClick={() => setFilterBonus('Diberikan')} className={`px-4 py-1.5 rounded-xl font-bold text-xs whitespace-nowrap transition-colors border flex items-center gap-1 ${filterBonus === 'Diberikan' ? 'bg-purple-600 text-white border-purple-600' : 'bg-purple-50 text-purple-600 border-purple-200 hover:bg-purple-100'}`}>Menerima Bonus <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${filterBonus === 'Diberikan' ? 'bg-purple-800 text-white' : 'bg-purple-200 text-purple-800'}`}>{countDiberikan}</span></button>
              <button onClick={() => setFilterBonus('Terhutang')} className={`px-4 py-1.5 rounded-xl font-bold text-xs whitespace-nowrap transition-colors border flex items-center gap-1 ${filterBonus === 'Terhutang' ? 'bg-red-600 text-white border-red-600' : 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100'}`}>Hutang Bonus <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${filterBonus === 'Terhutang' ? 'bg-red-800 text-white' : 'bg-red-200 text-red-800'}`}>{countTerhutang}</span></button>
            </div>
            
            {transaksiTampil.length === 0 ? (
              <div className="text-center py-8 text-slate-400 font-bold bg-white">
                <span className="text-3xl block mb-2">🕵️</span>
                <p className="text-xs">Tidak ada data untuk filter "{filterBonus}"</p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {transaksiTampil.map((trx) => {
                  const outletTerkait = outletList.find(o => o.nama_toko === trx.pelanggan || o.nama === trx.pelanggan)
                  const hasHutang = outletTerkait && outletTerkait.bonus_terhutang > 0

                  return (
                    <div key={trx.id} className="p-4 flex flex-col md:flex-row justify-between md:items-center gap-3 hover:bg-slate-50 transition-colors">
                      <div>
                        <div className="flex items-center gap-2 mb-1.5">
                          <h4 className="font-extrabold text-slate-800 text-sm">{trx.pelanggan || 'Outlet Umum'}</h4>
                          {trx.bonus_diberikan !== '-' && <span className="bg-purple-100 text-purple-700 text-[9px] font-black px-1.5 py-0.5 rounded border border-purple-200">🎁 CAIR</span>}
                          {hasHutang && <span className="bg-red-100 text-red-700 text-[9px] font-black px-1.5 py-0.5 rounded border border-red-200">🚨 HUTANG</span>}
                        </div>
                        <p className="text-[10px] text-slate-500 font-bold">Waktu: {new Date(trx.tanggal).toLocaleTimeString('id-ID', {hour: '2-digit', minute:'2-digit'})}</p>
                      </div>
                      
                      <div className="flex items-center justify-between md:justify-end gap-4">
                        <div className="text-left md:text-right">
                          <p className="text-[10px] text-slate-400 font-bold uppercase mb-0.5">Tagihan</p>
                          <p className="font-black text-indigo-700">Rp {trx.omset.toLocaleString('id-ID')}</p>
                        </div>
                        <button onClick={() => bukaDetail(trx)} className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-4 py-2 rounded-xl text-xs transition-colors shadow-sm">Rincian</button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="text-center text-[10px] font-bold text-slate-400 mt-6 mb-8 uppercase tracking-widest animate-pulse">
            Tunjukkan layar ini kepada Owner
          </div>

        </div>
      </div>

      {/* MODAL CUSTOM PENGELUARAN (MENIRU DESAIN KASIR) */}
      {showModalPengeluaran && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in duration-200">
            <div className="bg-[#f97316] p-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-lg flex items-center gap-2"><span>💸</span> Ambil Uang Tas</h3>
              <button onClick={() => setShowModalPengeluaran(false)} className="bg-black/20 hover:bg-black/30 rounded-full w-8 h-8 font-bold text-sm flex items-center justify-center transition-colors">X</button>
            </div>
            
            <div className="p-5 bg-white space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">Keterangan / Keperluan</label>
                <input 
                  type="text" 
                  value={formPengeluaran.keterangan}
                  onChange={e => setFormPengeluaran({...formPengeluaran, keterangan: e.target.value})}
                  placeholder="Ketik keperluan (misal: Isi Bensin, Parkir...)" 
                  className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500" 
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1.5">Nominal Terpakai (Rp)</label>
                <input 
                  type="text" 
                  inputMode="numeric"
                  value={formPengeluaran.nominal}
                  onChange={e => {
                    const val = e.target.value.replace(/\D/g, '')
                    setFormPengeluaran({...formPengeluaran, nominal: val ? Number(val).toLocaleString('id-ID') : ''})
                  }}
                  placeholder="Contoh: 20.000" 
                  className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-slate-800 text-lg focus:outline-none focus:ring-2 focus:ring-orange-500" 
                />
              </div>

              <button 
                onClick={prosesSimpanPengeluaran} 
                className="w-full bg-[#f97316] hover:bg-[#ea580c] text-white font-bold py-3.5 rounded-xl shadow-md transition-colors mt-2 text-sm"
              >
                Catat Pengeluaran
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL RINCIAN KUNJUNGAN */}
      {showModal && trxDetail && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in duration-200 flex flex-col max-h-[90vh]">
            <div className="bg-slate-800 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg leading-none">Rincian Kunjungan</h3>
              <button onClick={() => setShowModal(false)} className="bg-white/10 hover:bg-white/20 rounded-full w-8 h-8 font-bold text-sm flex items-center justify-center">X</button>
            </div>
            
            <div className="p-5 overflow-y-auto bg-slate-50 space-y-4">
              <div className="text-center border-b border-slate-200 pb-4">
                <h2 className="text-2xl font-black text-slate-800 mb-1">{trxDetail.pelanggan || 'Outlet'}</h2>
                <p className="text-xs font-bold text-indigo-600 bg-indigo-50 inline-block px-3 py-1 rounded-full">Tagihan: Rp {trxDetail.omset.toLocaleString('id-ID')}</p>
              </div>

              <div className="space-y-2">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">📦 Rincian Barang:</p>
                {trxDetail.items?.map((item, idx) => (
                  <div key={idx} className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                    <h4 className="font-bold text-slate-800 text-xs mb-2 border-b border-slate-100 pb-1">{item.nama}</h4>
                    <div className="grid grid-cols-3 gap-2 text-[10px] font-bold">
                      <div className="text-blue-700 bg-blue-50 px-2 py-1 rounded">Laku: {item.qty}</div>
                      <div className="text-emerald-700 bg-emerald-50 px-2 py-1 rounded">Titip: {item.titip_baru || 0}</div>
                      <div className="text-red-700 bg-red-50 px-2 py-1 rounded">Retur: {item.retur || 0}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="border-t border-slate-200 pt-4 space-y-3">
                {trxDetail.bonus_diberikan !== '-' && (
                  <div className="bg-purple-100 border border-purple-200 p-3 rounded-xl flex justify-between items-center">
                    <span className="text-xs font-bold text-purple-800">🎁 Bonus Turun</span>
                    <span className="font-black text-purple-900 text-sm">{trxDetail.bonus_diberikan}</span>
                  </div>
                )}
              </div>
            </div>
            <div className="p-4 bg-white border-t border-slate-200 shrink-0">
              <button onClick={() => setShowModal(false)} className="w-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3 rounded-xl transition-colors text-sm">Tutup Rincian</button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

export default RekapSales
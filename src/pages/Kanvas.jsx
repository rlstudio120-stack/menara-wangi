import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, updateDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Kanvas() {
  const navigate = useNavigate()
  
  const [outletList, setOutletList] = useState([])
  const [produkJadiList, setProdukJadiList] = useState([])
  
  // STATE FILTER WILAYAH
  const [filterKabupaten, setFilterKabupaten] = useState('')
  const [filterKecamatan, setFilterKecamatan] = useState('')
  const [outletTerpilih, setOutletTerpilih] = useState('')
  
  const [keranjangLaku, setKeranjangLaku] = useState([])
  const [produkPilih, setProdukPilih] = useState('')
  const [qtyLaku, setQtyLaku] = useState('')
  const [qtyTitipBaru, setQtyTitipBaru] = useState('')

  useEffect(() => {
    const unsubOutlet = onSnapshot(collection(db, 'outlets'), (snapshot) => {
      setOutletList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })
    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      const semuaProduk = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      // Ambil yang Produk Jadi dan stok_sales nya sudah dibuat
      setProdukJadiList(semuaProduk.filter(p => p.kategori === 'Produk Jadi'))
    })
    return () => { unsubOutlet(); unsubProduk() }
  }, [])

  // LOGIKA CASCADING DROPDOWN
  const listKabupatenUnik = [...new Set(outletList.map(o => o.kabupaten).filter(Boolean))]
  const listKecamatanSesuaiKab = [...new Set(outletList.filter(o => o.kabupaten === filterKabupaten).map(o => o.kecamatan).filter(Boolean))]
  const listOutletSesuaiKec = outletList.filter(o => o.kabupaten === filterKabupaten && o.kecamatan === filterKecamatan)

  const outletData = outletList.find(o => o.id === outletTerpilih)

  const tambahCatatan = () => {
    if (!produkPilih || (!qtyLaku && !qtyTitipBaru)) {
      return Swal.fire({ icon: 'warning', title: 'Data Kosong', text: 'Pilih produk dan isi jumlah laku / titip baru.' })
    }
    
    const produk = produkJadiList.find(p => p.id === produkPilih)
    const lakuInt = parseInt(qtyLaku) || 0
    const titipInt = parseInt(qtyTitipBaru) || 0

    // PERUBAHAN: CEK STOK SALES (MOBIL), BUKAN GUDANG
    const sisaStokSales = produk.stok_sales || 0
    if (titipInt > sisaStokSales) {
      return Swal.fire({ icon: 'error', title: 'Stok Sales Kurang!', text: `Stok bawaan Sales hanya tersisa ${sisaStokSales} pcs.` })
    }

    setKeranjangLaku([...keranjangLaku, {
      ...produk,
      laku: lakuInt,
      titip_baru: titipInt,
      subtotal: lakuInt * produk.jual
    }])

    setProdukPilih('')
    setQtyLaku('')
    setQtyTitipBaru('')
  }

  const hapusCatatan = (index) => {
    const baru = [...keranjangLaku]
    baru.splice(index, 1)
    setKeranjangLaku(baru)
  }

  const totalTagihan = keranjangLaku.reduce((sum, item) => sum + item.subtotal, 0)
  const totalLakuPcs = keranjangLaku.reduce((sum, item) => sum + item.laku, 0)
  const totalLaba = keranjangLaku.reduce((sum, item) => sum + (item.laku * (item.jual - item.modal)), 0)

  const prosesPenagihan = async () => {
    if (!outletData || keranjangLaku.length === 0) return

    const totalLama = outletData.total_terjual || 0
    const totalBaru = totalLama + totalLakuPcs
    const perluBonus = Math.floor(totalBaru / 100) > Math.floor(totalLama / 100)

    if (perluBonus) {
      const konfirmasi = await Swal.fire({
        title: '🎉 TARGET BONUS!',
        html: `Akumulasi <b>${totalBaru} pcs</b>.<br/>Sistem menyarankan <b>BONUS BARANG</b> untuk ${outletData.nama_toko}.`,
        icon: 'success', showCancelButton: true, confirmButtonText: 'Lanjutkan Penagihan', cancelButtonText: 'Tunda'
      })
      if (!konfirmasi.isConfirmed) return
    }

    try {
      await addDoc(collection(db, 'transaksi'), {
        tanggal: new Date().toISOString(), sumber: 'Kanvas (Lapangan)', petugas: 'Sales Lapangan', metode: 'Tunai',
        omset: totalTagihan, laba: totalLaba, pelanggan: outletData.nama_toko,
        items: keranjangLaku.map(i => ({ nama: i.nama, qty: i.laku, kategori: 'Produk Jadi' }))
      })

      for (const item of keranjangLaku) {
        if (item.titip_baru > 0) {
          const produkRef = doc(db, 'produk', item.id)
          // POTONG STOK SALES
          await updateDoc(produkRef, { stok_sales: item.stok_sales - item.titip_baru })
        }
      }

      await updateDoc(doc(db, 'outlets', outletData.id), { total_terjual: totalBaru })

      Swal.fire({ icon: 'success', title: 'Berhasil!', text: 'Tagihan lapangan selesai diproses.' })
      setOutletTerpilih('')
      setKeranjangLaku([])
    } catch (error) { Swal.fire({ icon: 'error', title: 'Gagal', text: error.message }) }
  }

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative overflow-hidden">
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg></button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide">Kunjungan Kanvas</h1>
        </div>
        <div className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full font-bold text-xs border border-blue-200">Mode Lapangan</div>
      </div>

      <div className="flex-1 overflow-y-auto flex flex-col lg:flex-row p-3 gap-4">
        
        {/* KOLOM KIRI */}
        <div className="w-full lg:w-7/12 flex flex-col gap-4">
          
          {/* CASCADING DROPDOWN FILTER WILAYAH */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
            <label className="block text-sm font-bold text-slate-600 mb-3">1. Cari & Pilih Outlet</label>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
              <select value={filterKabupaten} onChange={e => {setFilterKabupaten(e.target.value); setFilterKecamatan(''); setOutletTerpilih('')}} className="w-full bg-slate-50 border p-2.5 rounded-xl focus:ring-2 focus:ring-blue-500 font-bold text-sm">
                <option value="">-- 1. Kabupaten --</option>
                {listKabupatenUnik.map(kab => <option key={kab} value={kab}>{kab}</option>)}
              </select>
              
              <select value={filterKecamatan} onChange={e => {setFilterKecamatan(e.target.value); setOutletTerpilih('')}} disabled={!filterKabupaten} className="w-full bg-slate-50 border p-2.5 rounded-xl focus:ring-2 focus:ring-blue-500 font-bold text-sm disabled:opacity-50">
                <option value="">-- 2. Kecamatan --</option>
                {listKecamatanSesuaiKab.map(kec => <option key={kec} value={kec}>{kec}</option>)}
              </select>

              <select value={outletTerpilih} onChange={e => setOutletTerpilih(e.target.value)} disabled={!filterKecamatan} className="w-full bg-blue-50 border border-blue-200 p-2.5 rounded-xl focus:ring-2 focus:ring-blue-500 font-bold text-sm text-blue-800 disabled:opacity-50">
                <option value="">-- 3. Outlet --</option>
                {listOutletSesuaiKec.map(o => <option key={o.id} value={o.id}>{o.nama_toko}</option>)}
              </select>
            </div>
            
            {outletData && (
              <div className="mt-2 bg-emerald-50 border border-emerald-200 p-3 rounded-xl flex justify-between items-center animate-in fade-in">
                <div>
                  <p className="text-xs font-bold text-emerald-800">Akumulasi Laku: {outletData.nama_toko}</p>
                  <p className="text-xl font-black text-emerald-600">{outletData.total_terjual} <span className="text-xs">pcs</span></p>
                </div>
              </div>
            )}
          </div>

          {/* INPUT BARANG */}
          <div className={`bg-white rounded-2xl shadow-sm border border-slate-200 p-5 transition-opacity ${outletTerpilih ? 'opacity-100' : 'opacity-50 pointer-events-none'}`}>
            <label className="block text-sm font-bold text-slate-600 mb-3">2. Catat Laku & Titipan Baru</label>
            <div className="space-y-3">
              <select value={produkPilih} onChange={e => setProdukPilih(e.target.value)} className="w-full bg-slate-50 border border-slate-300 p-3 rounded-xl font-bold text-sm">
                <option value="" disabled>-- Pilih Produk (Bawaan Sales) --</option>
                {produkJadiList.map(p => (
                  <option key={p.id} value={p.id}>{p.nama} (Stok Sales: {p.stok_sales || 0})</option>
                ))}
              </select>
              
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-blue-50 p-3 rounded-xl border border-blue-200">
                  <label className="block text-xs font-bold text-blue-800 mb-1">Laku (Pcs)</label>
                  <input type="number" value={qtyLaku} onChange={e => setQtyLaku(e.target.value)} placeholder="0" className="w-full bg-white border border-blue-300 p-2 rounded-lg font-black text-blue-700 outline-none" />
                </div>
                <div className="bg-amber-50 p-3 rounded-xl border border-amber-200">
                  <label className="block text-xs font-bold text-amber-800 mb-1">Titip Baru (Pcs)</label>
                  <input type="number" value={qtyTitipBaru} onChange={e => setQtyTitipBaru(e.target.value)} placeholder="0" className="w-full bg-white border border-amber-300 p-2 rounded-lg font-black text-amber-700 outline-none" />
                </div>
              </div>
              <button onClick={tambahCatatan} className="w-full bg-slate-800 hover:bg-slate-900 text-white py-3 rounded-xl font-bold shadow-md">+ Tambah ke Tagihan</button>
            </div>
          </div>
        </div>

        {/* KOLOM KANAN: NOTA */}
        <div className="w-full lg:w-5/12 bg-white rounded-2xl shadow-sm border border-slate-200 flex flex-col h-full overflow-hidden">
          <div className="bg-blue-600 p-4 text-white flex justify-between items-center flex-shrink-0">
            <h2 className="font-bold text-sm">Nota Tagihan Outlet</h2>
            <span className="bg-blue-800 px-2 py-0.5 rounded text-[10px] font-bold">{keranjangLaku.length} Item</span>
          </div>

          <div className="flex-1 overflow-y-auto p-3 bg-slate-50 space-y-2">
            {keranjangLaku.length === 0 ? (
              <p className="text-center text-slate-400 font-bold py-10 text-sm">Belum ada rincian tagihan.</p>
            ) : (
              keranjangLaku.map((item, index) => (
                <div key={index} className="bg-white border border-slate-200 p-3 rounded-xl shadow-sm relative">
                  <button onClick={() => hapusCatatan(index)} className="absolute top-2 right-2 text-red-400 hover:text-red-600 font-black text-xs">X</button>
                  <h4 className="font-bold text-slate-800 text-xs w-[90%]">{item.nama}</h4>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-[10px]">
                    <div className="bg-blue-50 p-1.5 rounded text-blue-800 font-bold border border-blue-100">Laku: {item.laku} pcs</div>
                    <div className="bg-amber-50 p-1.5 rounded text-amber-800 font-bold border border-amber-100">Titip Baru: {item.titip_baru} pcs</div>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="bg-white p-4 border-t border-slate-200 shadow-inner flex-shrink-0">
            <div className="flex justify-between items-center mb-1 text-xs font-bold text-slate-500">
              <span>Total Terjual</span><span>{totalLakuPcs} pcs</span>
            </div>
            <div className="flex justify-between items-end mb-4 pt-2 border-t border-slate-100">
              <span className="font-extrabold text-slate-800 text-sm">TAGIHAN</span>
              <span className="font-black text-xl text-indigo-700">Rp {totalTagihan.toLocaleString('id-ID')}</span>
            </div>
            <button onClick={prosesPenagihan} disabled={keranjangLaku.length === 0} className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white py-3.5 rounded-xl font-bold text-sm shadow-md transition-transform hover:-translate-y-0.5">
              SIMPAN & REKAP KANVAS
            </button>
          </div>
        </div>

      </div>
    </div>
  )
}

export default Kanvas
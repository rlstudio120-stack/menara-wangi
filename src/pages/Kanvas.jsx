import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, updateDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Kanvas() {
  const navigate = useNavigate()
  
  const [outletList, setOutletList] = useState([])
  const [produkJadiList, setProdukJadiList] = useState([])
  const [salesList, setSalesList] = useState([])
  
  const [salesTerpilih, setSalesTerpilih] = useState('')
  const [filterKabupaten, setFilterKabupaten] = useState('')
  const [filterKecamatan, setFilterKecamatan] = useState('')
  const [outletTerpilih, setOutletTerpilih] = useState('')
  
  const [keranjangLaku, setKeranjangLaku] = useState([])
  const [produkPilih, setProdukPilih] = useState('')
  const [qtyLaku, setQtyLaku] = useState('')
  const [qtyTitipBaru, setQtyTitipBaru] = useState('')
  const [qtyRetur, setQtyRetur] = useState('') // BARU: State untuk Retur

  const [mobileView, setMobileView] = useState('input') 

  useEffect(() => {
    const unsubOutlet = onSnapshot(collection(db, 'outlets'), (snapshot) => {
      setOutletList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })
    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      const semua = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setProdukJadiList(semua.filter(p => p.kategori === 'Produk Jadi'))
    })
    const unsubSales = onSnapshot(collection(db, 'sales'), (snapshot) => {
      setSalesList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })
    return () => { unsubOutlet(); unsubProduk(); unsubSales() }
  }, [])

  const listKabupatenUnik = [...new Set(outletList.map(o => o.kabupaten).filter(Boolean))]
  const listKecamatanSesuaiKab = [...new Set(outletList.filter(o => o.kabupaten === filterKabupaten).map(o => o.kecamatan).filter(Boolean))]
  const listOutletSesuaiKec = outletList.filter(o => o.kabupaten === filterKabupaten && o.kecamatan === filterKecamatan)

  const outletData = outletList.find(o => o.id === outletTerpilih)

  const TARGET_BONUS = 100
  const totalTerjualLama = outletData?.total_terjual || 0
  const sisaMenujuBonus = TARGET_BONUS - (totalTerjualLama % TARGET_BONUS)

  // ================= LOGIKA INPUT (DENGAN RETUR) =================
  const tambahCatatan = () => {
    if (!salesTerpilih) return Swal.fire({ icon: 'warning', text: 'Pilih nama Sales yang bertugas terlebih dahulu!' })
    if (!produkPilih || (!qtyLaku && !qtyTitipBaru && !qtyRetur)) {
      return Swal.fire({ icon: 'warning', text: 'Pilih produk dan isi minimal salah satu (laku / titip / retur).' })
    }
    
    const produk = produkJadiList.find(p => p.id === produkPilih)
    const lakuInt = parseInt(qtyLaku) || 0
    const titipInt = parseInt(qtyTitipBaru) || 0
    const returInt = parseInt(qtyRetur) || 0 // Angka Retur

    const sisaStokSales = produk.stok_sales || 0
    if (titipInt > sisaStokSales) {
      return Swal.fire({ icon: 'error', title: 'Stok Sales Kurang!', text: `Stok di tas/mobil Sales hanya tersisa ${sisaStokSales} pcs.` })
    }

    const dataTitipanOutlet = outletData.titipan_aktif?.find(t => t.id === produk.id)
    const maksimalSisaTitipan = dataTitipanOutlet ? dataTitipanOutlet.qty : 0

    // Validasi: Barang Laku + Retur TIDAK BOLEH melebihi total barang yang ada di outlet
    if ((lakuInt + returInt) > maksimalSisaTitipan) {
      return Swal.fire({ 
        icon: 'error', 
        title: 'Input Tidak Masuk Akal!', 
        html: `Laku (${lakuInt}) + Retur (${returInt}) = <b>${lakuInt + returInt} pcs</b>.<br/>Sisa titipan di outlet ini hanya <b>${maksimalSisaTitipan} pcs</b>.` 
      })
    }

    setKeranjangLaku([...keranjangLaku, {
      ...produk, laku: lakuInt, titip_baru: titipInt, retur: returInt, subtotal: lakuInt * produk.jual
    }])

    setProdukPilih(''); setQtyLaku(''); setQtyTitipBaru(''); setQtyRetur('')
    const Toast = Swal.mixin({ toast: true, position: 'top-end', showConfirmButton: false, timer: 1000 })
    Toast.fire({ icon: 'success', title: 'Ditambahkan ke nota' })
  }

  const hapusCatatan = (index) => {
    const baru = [...keranjangLaku]
    baru.splice(index, 1)
    setKeranjangLaku(baru)
  }

  const totalTagihan = keranjangLaku.reduce((sum, item) => sum + item.subtotal, 0)
  const totalLakuPcs = keranjangLaku.reduce((sum, item) => sum + item.laku, 0)
  const totalReturPcs = keranjangLaku.reduce((sum, item) => sum + item.retur, 0)
  const totalLaba = keranjangLaku.reduce((sum, item) => sum + (item.laku * (item.jual - item.modal)), 0)

  // ================= PROSES PENAGIHAN =================
  const prosesPenagihan = async () => {
    if (!outletData || keranjangLaku.length === 0) return

    const totalBaru = totalTerjualLama + totalLakuPcs
    const perluBonus = Math.floor(totalBaru / TARGET_BONUS) > Math.floor(totalTerjualLama / TARGET_BONUS)
    let bonusTerpilihId = null

    if (perluBonus) {
      const opsiBonus = {}
      produkJadiList.forEach(p => {
        if (p.stok_sales > 0) opsiBonus[p.id] = `${p.nama} (Sisa Sales: ${p.stok_sales})`
      })

      if (Object.keys(opsiBonus).length === 0) {
        return Swal.fire('Gagal!', 'Target bonus tercapai, tapi stok sales KOSONG untuk diberikan sebagai bonus.', 'error')
      }

      const konfirmasi = await Swal.fire({
        title: '🎉 TARGET BONUS TERCAPAI!',
        html: `Akumulasi outlet ini mencapai <b>${totalBaru} pcs</b>.<br/>Sesuai aturan, Anda <b>WAJIB</b> memberikan bonus!`,
        icon: 'warning', input: 'select', inputOptions: opsiBonus, inputPlaceholder: '-- Pilih Produk Bonus --',
        showCancelButton: true, confirmButtonText: 'Berikan Bonus & Simpan', cancelButtonText: 'Batal Transaksi',
        inputValidator: (value) => { if (!value) return 'Anda wajib memilih produk bonus!' }
      })
      if (!konfirmasi.isConfirmed) return 
      bonusTerpilihId = konfirmasi.value
    }

    try {
      // 1. Simpan Transaksi (Pakai nama sales asli & catat retur jika ada)
      await addDoc(collection(db, 'transaksi'), {
        tanggal: new Date().toISOString(), sumber: 'Kanvas (Lapangan)', petugas: salesTerpilih, metode: 'Tunai',
        omset: totalTagihan, laba: totalLaba, pelanggan: outletData.nama_toko, total_retur: totalReturPcs,
        items: keranjangLaku.map(i => ({ nama: i.nama, qty: i.laku, retur: i.retur, kategori: 'Produk Jadi' })),
        bonus_diberikan: bonusTerpilihId ? produkJadiList.find(p => p.id === bonusTerpilihId).nama : '-'
      })

      // 2. Update Titipan & Retur
      let titipanBaru = [...(outletData.titipan_aktif || [])]
      
      keranjangLaku.forEach(item => {
        let idx = titipanBaru.findIndex(t => t.id === item.id)
        if (idx >= 0) {
          // Kurangi barang laku DAN barang retur, lalu tambah titipan baru
          titipanBaru[idx].qty = titipanBaru[idx].qty - item.laku - item.retur + item.titip_baru
        } else {
          if (item.titip_baru > 0) {
            titipanBaru.push({ id: item.id, nama: item.nama, qty: item.titip_baru })
          }
        }
      })
      titipanBaru = titipanBaru.filter(t => t.qty > 0) // Bersihkan data kosong

      // 3. Potong Stok Sales (Titipan) & Tambah Stok Gudang (Jika ada Retur)
      for (const item of keranjangLaku) {
        const produkRef = doc(db, 'produk', item.id)
        let sisaMobil = item.stok_sales - item.titip_baru
        
        // Barang retur (tidak layak jual) masuk lagi ke gudang utama (sebagai stok rusak / dikembalikan)
        // Jika ingin meretur ke sales, ubah stok_gudang menjadi stok_sales
        let dataUpdate = { stok_sales: sisaMobil }
        if (item.retur > 0) {
          dataUpdate.stok_gudang = item.stok_gudang + item.retur
        }
        await updateDoc(produkRef, dataUpdate)
      }
      
      if (bonusTerpilihId) {
        const bonusRef = doc(db, 'produk', bonusTerpilihId)
        const dataBonus = produkJadiList.find(p => p.id === bonusTerpilihId)
        await updateDoc(bonusRef, { stok_sales: dataBonus.stok_sales - 1 })
      }

      // 4. Simpan ke Outlet
      await updateDoc(doc(db, 'outlets', outletData.id), { 
        total_terjual: totalBaru,
        titipan_aktif: titipanBaru
      })

      Swal.fire({ icon: 'success', title: 'Berhasil!', text: 'Penagihan dan pendataan titipan (termasuk retur) selesai diproses.' })
      
      setOutletTerpilih('')
      setKeranjangLaku([])
      setMobileView('input')
    } catch (error) { Swal.fire({ icon: 'error', title: 'Gagal', text: error.message }) }
  }

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative overflow-hidden">
      
      {/* HEADER */}
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg></button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide hidden sm:block">Kunjungan Kanvas</h1>
        </div>
        <div className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full font-bold text-xs border border-blue-200 shadow-sm">
          Mode Lapangan
        </div>
      </div>

      <div className="md:hidden flex bg-white p-2 border-b border-slate-200 gap-2 flex-shrink-0 z-10 shadow-sm">
        <button onClick={() => setMobileView('input')} className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm ${mobileView === 'input' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
          🏪 Info & Kunjungan
        </button>
        <button onClick={() => setMobileView('nota')} className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition-all relative shadow-sm ${mobileView === 'nota' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
          🧾 Nota Tagihan
          {keranjangLaku.length > 0 && <span className="absolute -top-2 -right-2 bg-red-500 text-white text-[10px] px-2 py-1 rounded-full shadow-md animate-bounce">{keranjangLaku.length}</span>}
        </button>
      </div>

      <div className="flex-1 overflow-hidden flex flex-col md:flex-row p-2 md:p-3 gap-2 md:gap-4">
        
        {/* KOLOM KIRI */}
        <div className={`w-full md:w-7/12 h-full flex-col gap-3 overflow-y-auto ${mobileView === 'input' ? 'flex' : 'hidden md:flex'}`}>
          
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 shrink-0">
            <label className="block text-sm font-bold text-slate-800 mb-2">1. Identitas Sales (Petugas)</label>
            <select value={salesTerpilih} onChange={e => setSalesTerpilih(e.target.value)} className="w-full bg-blue-50 border border-blue-200 p-3 rounded-lg focus:ring-2 focus:ring-blue-500 font-bold text-blue-800">
              <option value="" disabled>-- Pilih Nama Anda --</option>
              {salesList.map(s => <option key={s.id} value={s.nama}>{s.nama} ({s.area_tugas})</option>)}
            </select>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col gap-3 shrink-0">
            <label className="block text-sm font-bold text-slate-800">2. Cari Outlet Tujuan</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select value={filterKabupaten} onChange={e => {setFilterKabupaten(e.target.value); setFilterKecamatan(''); setOutletTerpilih('')}} className="w-full bg-slate-50 border p-2.5 rounded-lg text-sm font-bold">
                <option value="">-- Kabupaten --</option>
                {listKabupatenUnik.map(kab => <option key={kab} value={kab}>{kab}</option>)}
              </select>
              <select value={filterKecamatan} onChange={e => {setFilterKecamatan(e.target.value); setOutletTerpilih('')}} disabled={!filterKabupaten} className="w-full bg-slate-50 border p-2.5 rounded-lg text-sm font-bold disabled:opacity-50">
                <option value="">-- Kecamatan --</option>
                {listKecamatanSesuaiKab.map(kec => <option key={kec} value={kec}>{kec}</option>)}
              </select>
              <select value={outletTerpilih} onChange={e => setOutletTerpilih(e.target.value)} disabled={!filterKecamatan} className="w-full bg-indigo-50 border border-indigo-200 p-2.5 rounded-lg text-sm font-bold text-indigo-800 disabled:opacity-50">
                <option value="">-- Outlet --</option>
                {listOutletSesuaiKec.map(o => <option key={o.id} value={o.id}>{o.nama_toko}</option>)}
              </select>
            </div>
            
            {outletData && (
              <div className="mt-2 bg-slate-50 border border-slate-200 rounded-xl p-3 animate-in fade-in">
                <div className="flex justify-between items-center border-b border-slate-200 pb-2 mb-2">
                  <span className="font-bold text-slate-600 text-xs uppercase tracking-wider">Laporan Outlet</span>
                  <span className="bg-amber-100 text-amber-700 px-2 py-0.5 rounded text-[10px] font-bold">Target Bonus: Setiap {TARGET_BONUS} pcs</span>
                </div>
                
                <div className="grid grid-cols-2 gap-3 mb-3">
                  <div>
                    <p className="text-[10px] text-slate-500 font-bold">Total Laku (Akumulasi)</p>
                    <p className="text-xl font-black text-indigo-600">{outletData.total_terjual || 0} <span className="text-xs">pcs</span></p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-slate-500 font-bold">Sisa Menuju Bonus</p>
                    <p className="text-xl font-black text-emerald-500">{sisaMenujuBonus} <span className="text-xs">pcs lagi</span></p>
                  </div>
                </div>

                <div className="bg-white p-2 rounded border border-slate-200">
                  <p className="text-[10px] font-bold text-slate-400 mb-1.5 uppercase">📦 Barang Tersisa di Outlet Ini (Minggu Lalu):</p>
                  {(!outletData.titipan_aktif || outletData.titipan_aktif.length === 0) ? (
                    <p className="text-xs font-bold text-slate-400">Tidak ada stok titipan.</p>
                  ) : (
                    <ul className="space-y-1 max-h-24 overflow-y-auto">
                      {outletData.titipan_aktif.map((t, idx) => (
                        <li key={idx} className="flex justify-between text-xs font-bold text-slate-700 bg-slate-50 p-1.5 rounded">
                          <span>{t.nama}</span>
                          <span className="text-indigo-600">{t.qty} pcs</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Box 3: Input Laku, Titip, dan RETUR */}
          <div className={`bg-white rounded-xl shadow-sm border border-slate-200 p-4 transition-opacity mb-4 shrink-0 ${outletTerpilih ? 'opacity-100' : 'opacity-50 pointer-events-none'}`}>
            <label className="block text-sm font-bold text-slate-800 mb-3">3. Tagih & Titip Barang Baru</label>
            <div className="space-y-3">
              <select value={produkPilih} onChange={e => setProdukPilih(e.target.value)} className="w-full bg-slate-50 border border-slate-300 p-3 rounded-xl font-bold text-sm">
                <option value="" disabled>-- Pilih Produk (Dari Mobil Sales) --</option>
                {produkJadiList.map(p => (
                  <option key={p.id} value={p.id}>{p.nama} (Stok di Mobil: {p.stok_sales || 0})</option>
                ))}
              </select>
              
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-blue-50 p-2 rounded-xl border border-blue-200">
                  <label className="block text-[9px] font-bold text-blue-800 mb-1 uppercase text-center">Terjual</label>
                  <input type="text" inputMode="numeric" value={qtyLaku} onChange={e => setQtyLaku(e.target.value)} placeholder="0" className="w-full bg-white border border-blue-300 p-2 rounded-lg font-black text-blue-700 outline-none text-center" />
                </div>
                <div className="bg-amber-50 p-2 rounded-xl border border-amber-200">
                  <label className="block text-[9px] font-bold text-amber-800 mb-1 uppercase text-center">Titip Baru</label>
                  <input type="text" inputMode="numeric" value={qtyTitipBaru} onChange={e => setQtyTitipBaru(e.target.value)} placeholder="0" className="w-full bg-white border border-amber-300 p-2 rounded-lg font-black text-amber-700 outline-none text-center" />
                </div>
                <div className="bg-red-50 p-2 rounded-xl border border-red-200">
                  <label className="block text-[9px] font-bold text-red-800 mb-1 uppercase text-center">Retur/Tarik</label>
                  <input type="text" inputMode="numeric" value={qtyRetur} onChange={e => setQtyRetur(e.target.value)} placeholder="0" className="w-full bg-white border border-red-300 p-2 rounded-lg font-black text-red-700 outline-none text-center" />
                </div>
              </div>
              <button onClick={tambahCatatan} className="w-full bg-slate-800 hover:bg-slate-900 text-white py-3 rounded-xl font-bold text-sm shadow-md transition-all">
                + Tambah ke Tagihan
              </button>
            </div>
          </div>
        </div>

        {/* KOLOM KANAN */}
        <div className={`w-full md:w-5/12 bg-white rounded-2xl shadow-sm border border-slate-200 flex-col h-full overflow-hidden ${mobileView === 'nota' ? 'flex' : 'hidden md:flex'}`}>
          <div className="bg-blue-600 p-3 text-white flex justify-between items-center flex-shrink-0">
            <h2 className="font-bold text-sm">Nota Tagihan Lapangan</h2>
            <span className="bg-blue-800 px-2 py-0.5 rounded text-[10px] font-bold">{keranjangLaku.length} Item</span>
          </div>

          <div className="flex-1 overflow-y-auto p-2 bg-slate-50 space-y-2">
            {keranjangLaku.length === 0 ? (
              <p className="text-center text-slate-400 font-bold py-10 text-xs">Belum ada rincian tagihan.</p>
            ) : (
              keranjangLaku.map((item, index) => (
                <div key={index} className="bg-white border border-slate-200 p-2.5 rounded-xl shadow-sm relative animate-in slide-in-from-right-2">
                  <button onClick={() => hapusCatatan(index)} className="absolute top-2 right-2 text-red-400 hover:text-red-600 font-black text-[10px] bg-red-50 px-1.5 py-0.5 rounded">X</button>
                  <h4 className="font-bold text-slate-800 text-xs w-[85%] truncate mb-1.5">{item.nama}</h4>
                  
                  <div className="grid grid-cols-3 gap-1.5 text-[9px]">
                    <div className="bg-blue-50 p-1 rounded text-blue-800 font-bold border border-blue-100 flex justify-between">
                      <span>Laku:</span> <span>{item.laku}</span>
                    </div>
                    <div className="bg-amber-50 p-1 rounded text-amber-800 font-bold border border-amber-100 flex justify-between">
                      <span>Titip:</span> <span>{item.titip_baru}</span>
                    </div>
                    <div className="bg-red-50 p-1 rounded text-red-800 font-bold border border-red-100 flex justify-between">
                      <span>Retur:</span> <span>{item.retur}</span>
                    </div>
                  </div>
                  <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex justify-between items-center">
                    <span className="text-[10px] text-slate-500 font-bold">Subtotal</span>
                    <span className="font-black text-indigo-700 text-xs">Rp {item.subtotal.toLocaleString('id-ID')}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="bg-white p-3 border-t border-slate-200 shadow-[0_-10px_15px_-3px_rgba(0,0,0,0.05)] flex-shrink-0">
            <div className="flex justify-between items-center mb-1 text-[11px] font-bold text-slate-500">
              <span>Total Laku Hari Ini</span>
              <span className="bg-slate-100 px-2 py-0.5 rounded">{totalLakuPcs} pcs</span>
            </div>
            <div className="flex justify-between items-end mb-3 pt-1 border-t border-slate-100">
              <span className="font-extrabold text-slate-800 text-sm">TOTAL TAGIHAN</span>
              <span className="font-black text-xl text-indigo-700 tracking-tight">Rp {totalTagihan.toLocaleString('id-ID')}</span>
            </div>
            <button 
              onClick={prosesPenagihan} 
              disabled={keranjangLaku.length === 0}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white py-3 rounded-xl font-bold text-sm shadow-md transition-transform hover:-translate-y-0.5"
            >
              SIMPAN TAGIHAN & REKAP
            </button>
          </div>
        </div>

      </div>
    </div>
  )
}

export default Kanvas
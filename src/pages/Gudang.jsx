import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Gudang() {
  const navigate = useNavigate()
  const [produkGudang, setProdukGudang] = useState([])
  const [salesList, setSalesList] = useState([]) 
  
  // STATE FILTER & TAMPILAN
  const [kategoriAktif, setKategoriAktif] = useState('Semua')
  const [pencarian, setPencarian] = useState('')
  const [viewMode, setViewMode] = useState('list') 

  useEffect(() => {
    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      const dataDariAwan = snapshot.docs.map(doc => {
        const data = doc.data()
        return {
          id: doc.id,
          ...data,
          stok_gudang: data.stok_gudang ?? data.stok ?? 0,
          stok_toko: data.stok_toko ?? 0,
          stok_sales: data.stok_sales ?? 0 
        }
      })
      setProdukGudang(dataDariAwan)
    })

    const unsubSales = onSnapshot(collection(db, 'sales'), (snapshot) => {
      setSalesList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    return () => { unsubProduk(); unsubSales() }
  }, [])

  const formatRibuan = (angka) => {
    if (!angka) return ''
    const raw = angka.toString().replace(/\D/g, '')
    return raw ? parseInt(raw, 10).toLocaleString('id-ID') : ''
  }

  const parseRibuan = (angkaString) => {
    if (!angkaString) return 0
    return parseInt(angkaString.toString().replace(/\./g, ''), 10) || 0
  }

  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState('') 
  const [activeItem, setActiveItem] = useState(null)
  
  const [inputAngka, setInputAngka] = useState('')
  const [formBaru, setFormBaru] = useState({ nama: '', kategori: 'Bibit', modal: '', jual: '', stok_gudang: '' })
  const [selectedProductId, setSelectedProductId] = useState('')
  const [namaSalesTerpilih, setNamaSalesTerpilih] = useState('')

  const bukaModalTransfer = (item, tipe) => {
    setActiveItem(item)
    setModalType(tipe)
    setInputAngka('')
    setNamaSalesTerpilih('')
    setShowModal(true)
  }

  const bukaModalRestock = (jenis) => {
    setActiveItem(null)
    setModalType(jenis)
    setFormBaru({ nama: '', kategori: 'Bibit', modal: '', jual: '', stok_gudang: '' })
    setSelectedProductId('')
    setInputAngka('')
    setShowModal(true)
  }

  const bukaModalEdit = (item) => {
    setActiveItem(item)
    setModalType('edit')
    setFormBaru({ 
      nama: item.nama, kategori: item.kategori, modal: formatRibuan(item.modal), 
      jual: formatRibuan(item.jual), stok_gudang: formatRibuan(item.stok_gudang) 
    })
    setShowModal(true)
  }

  const handleSelectBarangLama = (id) => {
    setSelectedProductId(id)
    const barang = produkGudang.find(p => p.id === id)
    if (barang) {
      setFormBaru({
        nama: barang.nama, kategori: barang.kategori, modal: formatRibuan(barang.modal),
        jual: formatRibuan(barang.jual), stok_gudang: formatRibuan(barang.stok_gudang)
      })
    }
  }

  // ================= PROSES DATABASE =================
  const handleProsesRestockBaru = async () => {
    if(!formBaru.nama || !formBaru.modal || !formBaru.jual || !formBaru.stok_gudang) return Swal.fire('Error', 'Lengkapi semua data!', 'error')
    try {
      await addDoc(collection(db, 'produk'), {
        nama: formBaru.nama, kategori: formBaru.kategori, modal: parseRibuan(formBaru.modal),
        jual: parseRibuan(formBaru.jual), stok_gudang: parseRibuan(formBaru.stok_gudang),
        stok_toko: 0, stok_sales: 0
      })
      Swal.fire('Berhasil!', 'Barang BARU ditambahkan.', 'success')
      setShowModal(false)
    } catch (error) { Swal.fire('Gagal', error.message, 'error') }
  }

  const handleProsesRestockLama = async () => {
    const qtyTambah = parseRibuan(inputAngka)
    if (!selectedProductId || qtyTambah <= 0) return Swal.fire('Error', 'Masukkan jumlah yang benar!', 'error')
    try {
      const barangLama = produkGudang.find(p => p.id === selectedProductId)
      await updateDoc(doc(db, 'produk', selectedProductId), { 
        stok_gudang: barangLama.stok_gudang + qtyTambah,
        modal: parseRibuan(formBaru.modal), jual: parseRibuan(formBaru.jual)
      })
      Swal.fire('Berhasil', `Menambah ${qtyTambah} stok!`, 'success')
      setShowModal(false)
    } catch (error) { Swal.fire('Gagal', error.message, 'error') }
  }

  const handleProsesTransfer = async () => {
    const qty = parseRibuan(inputAngka)
    if (!qty || qty <= 0) return Swal.fire('Error', 'Masukkan jumlah yang benar!', 'error')
    if (qty > activeItem.stok_gudang) return Swal.fire('Error', 'Stok Gudang tidak mencukupi!', 'error')

    try {
      const produkRef = doc(db, 'produk', activeItem.id)
      
      if (modalType === 'transfer') {
        await updateDoc(produkRef, { stok_gudang: activeItem.stok_gudang - qty, stok_toko: activeItem.stok_toko + qty })
        await addDoc(collection(db, 'log_aktivitas'), {
          waktu: new Date().toISOString(), user: 'Owner', aksi: 'Kirim Etalase Toko',
          detail: `Mengirim ${qty} pcs ${activeItem.nama} ke Etalase Toko.`
        })
        Swal.fire('Berhasil', `Terkirim ${qty} item ke Toko.`, 'success')
      } else {
        if (!namaSalesTerpilih) return Swal.fire('Error', 'Pilih nama Sales penerima stok!', 'error')
        await updateDoc(produkRef, { stok_gudang: activeItem.stok_gudang - qty, stok_sales: activeItem.stok_sales + qty })
        await addDoc(collection(db, 'log_aktivitas'), {
          waktu: new Date().toISOString(), user: 'Owner', aksi: 'Kirim Stok Sales',
          detail: `Mengirim ${qty} pcs ${activeItem.nama} kepada Sales: ${namaSalesTerpilih}`
        })
        Swal.fire('Berhasil', `Terkirim ${qty} item ke tas/mobil ${namaSalesTerpilih}.`, 'success')
      }
      setShowModal(false)
    } catch (error) { Swal.fire('Gagal', error.message, 'error') }
  }

  const handleProsesEdit = async () => {
    if(!formBaru.nama || !formBaru.modal || !formBaru.stok_gudang) return Swal.fire('Error', 'Data tidak boleh kosong!', 'error')
    try {
      await updateDoc(doc(db, 'produk', activeItem.id), {
        nama: formBaru.nama, kategori: formBaru.kategori, modal: parseRibuan(formBaru.modal),
        jual: parseRibuan(formBaru.jual), stok_gudang: parseRibuan(formBaru.stok_gudang)
      })
      Swal.fire('Berhasil', 'Data diperbarui!', 'success')
      setShowModal(false)
    } catch (error) { Swal.fire('Gagal', error.message, 'error') }
  }

  const handleHapusBarang = () => {
    Swal.fire({
      title: 'Hapus Permanen?', text: `Yakin menghapus ${activeItem.nama}?`, icon: 'warning',
      showCancelButton: true, confirmButtonColor: '#d33', confirmButtonText: 'Ya, Hapus!'
    }).then(async (result) => {
      if (result.isConfirmed) {
        await deleteDoc(doc(db, 'produk', activeItem.id))
        setShowModal(false)
        Swal.fire('Terhapus', '', 'success')
      }
    })
  }

  // ================= FILTER TAMPILAN =================
  const produkTampil = produkGudang.filter(p => {
    const cocokKategori = kategoriAktif === 'Semua' ? true : p.kategori === kategoriAktif
    const cocokPencarian = p.nama.toLowerCase().includes(pencarian.toLowerCase())
    return cocokKategori && cocokPencarian
  })

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative">
      
      {/* HEADER UTAMA */}
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide hidden sm:block">Stok Gudang Master</h1>
        </div>
        <div className="flex gap-2">
          <button onClick={() => bukaModalRestock('restock_lama')} className="bg-white text-indigo-600 border border-indigo-200 px-3 py-1.5 md:px-4 md:py-2 rounded-xl font-bold text-xs md:text-sm shadow-sm transition-all hover:bg-indigo-50">+ Stok Lama</button>
          <button onClick={() => bukaModalRestock('restock_baru')} className="bg-gradient-to-r from-emerald-500 to-teal-600 text-white px-3 py-1.5 md:px-4 md:py-2 rounded-xl font-bold text-xs md:text-sm shadow-md transition-all hover:scale-105">+ Barang Baru</button>
        </div>
      </div>

      {/* FILTER, PENCARIAN, & TOMBOL TOGGLE VIEW */}
      <div className="bg-white border-b border-slate-200 p-3 z-10 flex flex-col lg:flex-row gap-3 shadow-sm flex-shrink-0">
        <div className="flex bg-slate-100 rounded-xl p-1 overflow-x-auto gap-1">
          {['Semua', 'Bibit', 'Botol', 'Campuran', 'Produk Jadi'].map(kat => (
            <button 
              key={kat} 
              onClick={() => setKategoriAktif(kat)} 
              className={`px-4 py-2 text-xs font-bold rounded-lg whitespace-nowrap transition-all 
                ${kategoriAktif === kat ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-200'}`}
            >
              {kat}
            </button>
          ))}
        </div>
        
        <div className="flex flex-1 gap-2">
          <input 
            type="text" 
            placeholder="🔍 Cari barang..." 
            value={pencarian} 
            onChange={e => setPencarian(e.target.value)} 
            className="flex-1 bg-slate-50 border border-slate-200 px-4 py-2 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium text-sm w-full min-w-0" 
          />
          
          {/* TOMBOL TOGGLE VIEW */}
          <div className="flex bg-slate-100 p-1 rounded-xl shrink-0">
            <button 
              onClick={() => setViewMode('card')} 
              className={`p-2 rounded-lg text-sm transition-all ${viewMode === 'card' ? 'bg-white shadow text-indigo-600' : 'text-slate-500 hover:bg-slate-200'}`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"></path></svg>
            </button>
            <button 
              onClick={() => setViewMode('list')} 
              className={`p-2 rounded-lg text-sm transition-all ${viewMode === 'list' ? 'bg-white shadow text-indigo-600' : 'text-slate-500 hover:bg-slate-200'}`}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16"></path></svg>
            </button>
          </div>
        </div>
      </div>

      {/* AREA KONTEN */}
      <div className="flex-1 overflow-y-auto p-2 md:p-6 bg-slate-50/50">
        <div className="max-w-6xl mx-auto">
          {produkTampil.length === 0 ? (
            <div className="text-center py-10 bg-white rounded-2xl border-dashed">Barang tidak ditemukan.</div>
          ) : (
            <>
              {/* ================= TAMPILAN KARTU (GRID) ================= */}
              {viewMode === 'card' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-in fade-in">
                  {produkTampil.map(item => (
                    <div key={item.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 flex flex-col justify-between hover:shadow-lg transition-all">
                      <div>
                        <div className="flex justify-between items-start mb-2">
                          <h3 className="font-bold text-slate-800 text-lg leading-tight line-clamp-2">{item.nama}</h3>
                          <span className={`text-[9px] px-2 py-1 rounded-md font-bold uppercase shrink-0 ${item.kategori === 'Produk Jadi' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>{item.kategori}</span>
                        </div>
                        <div className="flex gap-4 mb-4 mt-3 border-b border-slate-100 pb-3">
                          <div><p className="text-[10px] font-bold text-slate-400 mb-0.5 uppercase">Modal</p><p className="text-xs font-extrabold text-red-500">Rp {item.modal?.toLocaleString('id-ID')}</p></div>
                          <div><p className="text-[10px] font-bold text-slate-400 mb-0.5 uppercase">Jual</p><p className="text-sm font-extrabold text-emerald-600">Rp {item.jual?.toLocaleString('id-ID')}</p></div>
                        </div>
                      </div>
                      
                      <div className="mt-auto">
                        <div className="grid grid-cols-3 gap-2 mb-4 bg-slate-50 p-2 rounded-xl border border-slate-100">
                          <div className="text-center border-r border-slate-200"><p className="text-[9px] font-bold text-slate-500 mb-0.5">GUDANG</p><p className="font-black text-sm text-slate-800">{item.stok_gudang?.toLocaleString('id-ID')}</p></div>
                          <div className="text-center border-r border-slate-200"><p className="text-[9px] font-bold text-slate-500 mb-0.5">TOKO</p><p className="font-black text-sm text-indigo-700">{item.stok_toko?.toLocaleString('id-ID')}</p></div>
                          <div className="text-center"><p className="text-[9px] font-bold text-slate-500 mb-0.5">SALES</p><p className="font-black text-sm text-purple-700">{item.stok_sales?.toLocaleString('id-ID')}</p></div>
                        </div>

                        <div className="flex gap-1.5 flex-wrap">
                          <button onClick={() => bukaModalEdit(item)} className="flex-1 bg-slate-100 font-bold py-2 rounded-lg text-xs hover:bg-slate-200 transition-colors">Edit</button>
                          {item.kategori !== 'Produk Jadi' && (
                            <button onClick={() => bukaModalTransfer(item, 'transfer')} className="flex-[1.5] bg-indigo-50 text-indigo-700 font-bold py-2 rounded-lg text-xs border border-indigo-200 hover:bg-indigo-100 transition-colors">Kirim Toko</button>
                          )}
                          {item.kategori === 'Produk Jadi' && (
                            <button onClick={() => bukaModalTransfer(item, 'transfer_sales')} className="flex-[2] bg-purple-50 text-purple-700 font-bold py-2 rounded-lg text-xs border border-purple-200 hover:bg-purple-100 transition-colors">Kirim Sales</button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* ================= TAMPILAN LIST (SMART MOBILE ROW) ================= */}
              {viewMode === 'list' && (
                <div className="flex flex-col gap-2 animate-in fade-in">
                  {produkTampil.map(item => (
                    // KUNCI: Flex Row pada semua ukuran layar, items-center
                    <div key={item.id} className="bg-white rounded-xl shadow-sm border border-slate-200 p-2 md:p-3 flex items-center justify-between gap-1.5 md:gap-4 hover:shadow-md transition-all">
                      
                      {/* 1. Info Nama & Harga (Compact Text) */}
                      <div className="flex-1 min-w-0 pr-1"> {/* min-w-0 penting agar teks bisa dipotong otomatis */}
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className={`text-[8px] md:text-[9px] px-1.5 py-0.5 rounded font-bold uppercase shrink-0 ${item.kategori === 'Produk Jadi' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
                            <span className="sm:hidden">{item.kategori === 'Produk Jadi' ? 'PJ' : item.kategori.substring(0,3)}</span>
                            <span className="hidden sm:inline">{item.kategori}</span>
                          </span>
                          <h3 className="font-bold text-slate-800 text-xs md:text-sm truncate">{item.nama}</h3>
                        </div>
                        <div className="flex gap-2 text-[9px] md:text-xs text-slate-500 truncate">
                          <span>M: <b className="text-red-500">{item.modal?.toLocaleString('id-ID')}</b></span>
                          <span>J: <b className="text-emerald-600">{item.jual?.toLocaleString('id-ID')}</b></span>
                        </div>
                      </div>
                      
                      {/* 2. Indikator Stok Mikro (G/T/S) */}
                      <div className="flex gap-1 md:gap-3 bg-slate-50 p-1 md:px-3 md:py-1.5 rounded-lg border border-slate-100 shrink-0">
                        <div className="text-center w-5 md:w-auto" title="Stok Gudang"><p className="text-[7px] md:text-[8px] font-bold text-slate-400">G</p><p className="font-black text-[10px] md:text-sm text-slate-700">{item.stok_gudang}</p></div>
                        <div className="w-px bg-slate-200"></div>
                        <div className="text-center w-5 md:w-auto" title="Stok Toko"><p className="text-[7px] md:text-[8px] font-bold text-slate-400">T</p><p className="font-black text-[10px] md:text-sm text-indigo-600">{item.stok_toko}</p></div>
                        <div className="w-px bg-slate-200"></div>
                        <div className="text-center w-5 md:w-auto" title="Stok Sales"><p className="text-[7px] md:text-[8px] font-bold text-slate-400">S</p><p className="font-black text-[10px] md:text-sm text-purple-600">{item.stok_sales}</p></div>
                      </div>

                      {/* 3. Tombol Aksi (Pakai Icon di HP) */}
                      <div className="flex gap-1 shrink-0">
                        <button onClick={() => bukaModalEdit(item)} className="p-1.5 md:px-3 md:py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg transition-colors flex items-center justify-center" title="Edit Data">
                          <svg className="w-3.5 h-3.5 md:w-4 md:h-4 sm:mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path></svg>
                          <span className="hidden sm:inline text-xs">Edit</span>
                        </button>
                        
                        {item.kategori !== 'Produk Jadi' && (
                          <button onClick={() => bukaModalTransfer(item, 'transfer')} className="p-1.5 md:px-3 md:py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold rounded-lg transition-colors flex items-center justify-center" title="Kirim ke Toko">
                            <svg className="w-3.5 h-3.5 md:w-4 md:h-4 sm:mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"></path></svg>
                            <span className="hidden sm:inline text-xs">Toko</span>
                          </button>
                        )}
                        
                        {item.kategori === 'Produk Jadi' && (
                          <button onClick={() => bukaModalTransfer(item, 'transfer_sales')} className="p-1.5 md:px-3 md:py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 font-bold rounded-lg transition-colors flex items-center justify-center" title="Kirim ke Sales">
                            <svg className="w-3.5 h-3.5 md:w-4 md:h-4 sm:mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"></path></svg>
                            <span className="hidden sm:inline text-xs">Sales</span>
                          </button>
                        )}
                      </div>

                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ================= MODAL MULTIFUNGSI ================= */}
      {showModal && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md my-auto overflow-hidden animate-in zoom-in duration-200">
            <div className={`p-4 flex justify-between items-center text-white ${modalType === 'transfer' ? 'bg-indigo-600' : modalType === 'transfer_sales' ? 'bg-purple-600' : 'bg-emerald-600'}`}>
              <h3 className="font-bold text-lg">{modalType === 'transfer' ? 'Kirim ke Toko' : modalType === 'transfer_sales' ? 'Siapkan Stok Sales' : 'Data Barang'}</h3>
              <button onClick={() => setShowModal(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            
            <div className="p-6">
              {(modalType === 'transfer' || modalType === 'transfer_sales') && (
                <>
                  <div className="text-center mb-6">
                    <h4 className="font-bold text-xl text-slate-800">{activeItem?.nama}</h4>
                    <p className="text-sm text-slate-500 mt-1">Sisa Gudang: <span className="font-bold text-indigo-600">{activeItem?.stok_gudang?.toLocaleString('id-ID')}</span></p>
                  </div>

                  {modalType === 'transfer_sales' && (
                    <div className="mb-4">
                      <label className="block text-sm font-bold text-slate-600 mb-2">Pilih Nama Sales</label>
                      <select 
                        value={namaSalesTerpilih} 
                        onChange={e => setNamaSalesTerpilih(e.target.value)}
                        className="w-full bg-purple-50 border border-purple-200 p-3 rounded-xl font-bold text-purple-800 focus:outline-none focus:ring-2 focus:ring-purple-500"
                      >
                        <option value="" disabled>-- Klik Untuk Memilih Sales --</option>
                        {salesList.length === 0 && <option value="Sales Umum (Default)">Sales Umum (Belum Ada Data Sales)</option>}
                        {salesList.map(s => <option key={s.id} value={s.nama}>{s.nama}</option>)}
                      </select>
                    </div>
                  )}

                  <label className="block text-sm font-bold text-slate-600 mb-2">
                    {modalType === 'transfer' ? 'Jumlah Dikirim ke Etalase Toko' : 'Jumlah Barang Bawaan Sales'}
                  </label>
                  <input type="text" inputMode="numeric" value={inputAngka} onChange={(e) => setInputAngka(formatRibuan(e.target.value))} className="w-full bg-slate-50 border p-4 rounded-xl font-bold text-xl text-center mb-6" />
                  <button onClick={handleProsesTransfer} className={`w-full text-white py-4 rounded-xl font-bold text-lg shadow-md ${modalType === 'transfer' ? 'bg-indigo-600' : 'bg-purple-600'}`}>Proses Pengiriman</button>
                </>
              )}

              {(modalType === 'restock_baru' || modalType === 'edit' || modalType === 'restock_lama') && (
                <div className="space-y-4 max-h-[60vh] overflow-y-auto p-1">
                  {modalType === 'restock_lama' && (
                    <select value={selectedProductId} onChange={(e) => handleSelectBarangLama(e.target.value)} className="w-full border p-3 rounded-xl mb-4 font-bold text-emerald-700">
                      <option value="">-- Pilih Barang --</option>
                      {produkGudang.map(p => <option key={p.id} value={p.id}>{p.nama} (Sisa: {p.stok_gudang})</option>)}
                    </select>
                  )}
                  
                  {((modalType === 'restock_lama' && selectedProductId) || modalType !== 'restock_lama') && (
                    <>
                      {modalType !== 'restock_lama' && (
                        <>
                          <input type="text" value={formBaru.nama} onChange={e => setFormBaru({...formBaru, nama: e.target.value})} placeholder="Nama Barang..." className="w-full border p-3 rounded-xl font-medium" />
                          <select value={formBaru.kategori} onChange={e => setFormBaru({...formBaru, kategori: e.target.value})} className="w-full border p-3 rounded-xl font-bold text-sm">
                            <option value="Bibit">Bibit Parfum</option><option value="Campuran">Campuran</option><option value="Botol">Botol</option><option value="Produk Jadi">Produk Jadi</option>
                          </select>
                        </>
                      )}
                      <div className="grid grid-cols-2 gap-3">
                        <input type="text" inputMode="numeric" value={formBaru.modal} onChange={e => setFormBaru({...formBaru, modal: formatRibuan(e.target.value)})} placeholder="Hrg Modal" className="w-full border p-3 rounded-xl font-bold text-red-500" />
                        <input type="text" inputMode="numeric" value={formBaru.jual} onChange={e => setFormBaru({...formBaru, jual: formatRibuan(e.target.value)})} placeholder="Hrg Jual" className="w-full border p-3 rounded-xl font-bold text-emerald-600" />
                      </div>
                      <input type="text" inputMode="numeric" value={modalType === 'restock_lama' ? inputAngka : formBaru.stok_gudang} onChange={e => modalType === 'restock_lama' ? setInputAngka(formatRibuan(e.target.value)) : setFormBaru({...formBaru, stok_gudang: formatRibuan(e.target.value)})} placeholder={modalType === 'restock_lama' ? "Jumlah Masuk..." : "Stok Awal..."} className="w-full border p-3 rounded-xl font-bold" />
                      
                      {modalType === 'edit' ? (
                        <div className="flex gap-2 mt-4"><button onClick={handleHapusBarang} className="w-1/3 text-red-500 border border-red-200 rounded-xl font-bold">Hapus</button><button onClick={handleProsesEdit} className="w-2/3 bg-slate-800 text-white py-3 rounded-xl font-bold">Update</button></div>
                      ) : (
                        <button onClick={modalType === 'restock_lama' ? handleProsesRestockLama : handleProsesRestockBaru} className="w-full bg-emerald-600 text-white py-3 rounded-xl font-bold mt-4">Simpan Stok</button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Gudang
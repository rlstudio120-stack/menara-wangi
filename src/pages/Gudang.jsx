import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc } from 'firebase/firestore'
import { onAuthStateChanged } from 'firebase/auth'
import { db, auth } from '../firebase'
import Swal from 'sweetalert2'

function Gudang() {
  const navigate = useNavigate()
  const [produkGudang, setProdukGudang] = useState([])
  const [salesList, setSalesList] = useState([]) 
  
  const userRole = localStorage.getItem('userRole') || 'Sales'
  
  // PERBAIKAN: Ambil nama dari sumber yang sama persis dengan Kanvas
  const [userAktif, setUserAktif] = useState(localStorage.getItem('userNama') || 'Owner')
  const [kategoriAktif, setKategoriAktif] = useState('Semua')

  // PASTE FUNGSI REKAM AKTIVITAS DI SINI:
  const rekamAktivitas = async (aksi, detail) => {
    try {
      await addDoc(collection(db, 'log_aktivitas'), {
        waktu: new Date().toISOString(),
        user: localStorage.getItem('userNama') || 'Admin', // Sesuaikan pemanggil nama user di Gudang
        aksi: aksi,
        detail: detail
      })
    } catch (error) { console.error("Gagal merekam CCTV:", error) }
  }

  const [pencarian, setPencarian] = useState('')
  const [viewMode, setViewMode] = useState('list') 

  const isInvestor = userRole === 'Investor'
  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      // PERBAIKAN: Utamakan nama dari Memory Browser
      const namaDariMemory = localStorage.getItem('userNama')
      if (namaDariMemory) {
        setUserAktif(namaDariMemory)
      } else if (user) {
        setUserAktif(user.displayName || user.email.split('@')[0])
      }
    })

    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      const dataDariAwan = snapshot.docs.map(doc => {
        const data = doc.data()
        return {
          id: doc.id,
          ...data,
          stok_gudang: data.stok_gudang ?? data.stok ?? 0,
          stok_toko: data.stok_toko ?? 0,
          stok_sales: data.stok_sales ?? 0,
          stok_sales_detail: data.stok_sales_detail || {} 
        }
      })
      setProdukGudang(dataDariAwan)
    })

    const unsubSales = onSnapshot(collection(db, 'sales'), (snapshot) => {
      setSalesList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    return () => { unsubAuth(); unsubProduk(); unsubSales() }
  }, [])

  if (!isOwner && !isInvestor) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-slate-100 font-sans p-4">
        <div className="bg-white p-8 rounded-[32px] shadow-2xl text-center max-w-sm w-full border border-red-100">
          <div className="text-5xl mb-5 mx-auto">⛔</div>
          <h1 className="text-xl font-black text-slate-800 mb-2">Akses Terlarang!</h1>
          <p className="text-xs font-bold text-slate-500 mb-8">Maaf, halaman ini khusus Owner & Investor.</p>
          <button onClick={() => navigate('/dashboard')} className="bg-slate-900 text-white font-bold py-3.5 px-6 rounded-xl w-full">Kembali</button>
        </div>
      </div>
    )
  }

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
  
  const [formBaru, setFormBaru] = useState({ nama: '', kategori: 'Bibit', modal: '', up: '', jual: '', stok_gudang: '', stok_toko: '', gambar: '' })
  
  const [selectedProductId, setSelectedProductId] = useState('')
  const [pencarianRestock, setPencarianRestock] = useState('')
  const [showDropdownRestock, setShowDropdownRestock] = useState(false)
  const [namaSalesTerpilih, setNamaSalesTerpilih] = useState('')

  const handleImageUpload = (e) => {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.readAsDataURL(file)
    reader.onload = (event) => {
      const img = new Image()
      img.src = event.target.result
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const MAX_WIDTH = 600
        const MAX_HEIGHT = 600
        let width = img.width
        let height = img.height

        if (width > height) {
          if (width > MAX_WIDTH) { height *= MAX_WIDTH / width; width = MAX_WIDTH }
        } else {
          if (height > MAX_HEIGHT) { width *= MAX_HEIGHT / height; height = MAX_HEIGHT }
        }
        
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, width, height)
        
        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.6) 
        setFormBaru(prev => ({ ...prev, gambar: compressedBase64 }))
      }
    }
  }

  const bukaModalTransfer = (item, tipe) => {
    setActiveItem(item)
    setModalType(tipe)
    setInputAngka('')
    setNamaSalesTerpilih('')
    setShowModal(true)
  }

  const bukaModalEditTas = (item) => {
    setActiveItem(item)
    setModalType('edit_tas_sales')
    setNamaSalesTerpilih('')
    setInputAngka('')
    setShowModal(true)
  }

  const bukaModalRestock = (jenis) => {
    setActiveItem(null)
    setModalType(jenis)
    setFormBaru({ nama: '', kategori: 'Bibit', modal: '', up: '', jual: '', stok_gudang: '', stok_toko: '', gambar: '' })
    setSelectedProductId('')
    setPencarianRestock('')
    setShowDropdownRestock(false)
    setInputAngka('')
    setShowModal(true)
  }

  const bukaModalEdit = (item) => {
    setActiveItem(item)
    setModalType('edit')
    setFormBaru({ 
      nama: item.nama, 
      kategori: item.kategori, 
      modal: formatRibuan(item.modal), 
      up: formatRibuan(item.up || 0),
      jual: formatRibuan(item.jual),
      stok_gudang: formatRibuan(item.stok_gudang),
      stok_toko: formatRibuan(item.stok_toko),
      gambar: item.gambar || '' 
    })
    setShowModal(true)
  }

  const handleProsesRestockBaru = async () => {
    if(!formBaru.nama || !formBaru.modal || !formBaru.jual || !formBaru.stok_gudang) return Swal.fire('Error', 'Nama, Modal, Jual, dan Stok wajib diisi!', 'error')
    try {
      const finalUp = formBaru.kategori === 'Produk Jadi' ? 0 : parseRibuan(formBaru.up)
      await addDoc(collection(db, 'produk'), {
        nama: formBaru.nama, 
        kategori: formBaru.kategori, 
        modal: parseRibuan(formBaru.modal),
        up: finalUp,
        jual: parseRibuan(formBaru.jual), 
        stok_gudang: parseRibuan(formBaru.stok_gudang),
        stok_toko: 0, stok_sales: 0, stok_sales_detail: {},
        gambar: formBaru.gambar 
      })
      Swal.fire('Berhasil!', 'Barang ditambahkan.', 'success')
      setShowModal(false)
    } catch (error) { Swal.fire('Gagal', error.message, 'error') }
  }

  const handleProsesRestockLama = async () => {
    const qtyTambah = parseRibuan(inputAngka)
    if (!selectedProductId || qtyTambah <= 0) return Swal.fire('Error', 'Pilih barang dan masukkan jumlah!', 'error')
    try {
      const barangLama = produkGudang.find(p => p.id === selectedProductId)
      await updateDoc(doc(db, 'produk', selectedProductId), { stok_gudang: barangLama.stok_gudang + qtyTambah })
      Swal.fire('Berhasil', `Stok gudang bertambah ${qtyTambah} pcs.`, 'success')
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
        Swal.fire('Berhasil', `Terkirim ${qty} item ke Toko.`, 'success')
      } else {
        if (!namaSalesTerpilih) return Swal.fire('Error', 'Pilih nama penerima stok!', 'error')
        
        // PEMBERSIH KARAKTER (SAFE REGEX)
        const amanNamaSales = namaSalesTerpilih.replace(/[\/~*\[\]]/g, '_')
        const stokPribadiLama = activeItem.stok_sales_detail[amanNamaSales] || 0
        
        await updateDoc(produkRef, { 
          stok_gudang: activeItem.stok_gudang - qty, 
          stok_sales: activeItem.stok_sales + qty, 
          [`stok_sales_detail.${amanNamaSales}`]: stokPribadiLama + qty 
        })
        Swal.fire('Berhasil', `Terkirim ${qty} item ke tas/box milik ${namaSalesTerpilih}.`, 'success')
      }
      setShowModal(false)
    } catch (error) { Swal.fire('Gagal', error.message, 'error') }
  }

  const handleProsesEditTas = async () => {
    const qtyBaru = parseRibuan(inputAngka)
    if (qtyBaru < 0 || inputAngka === '') return Swal.fire('Error', 'Masukkan angka yang valid!', 'error')
    if (!namaSalesTerpilih) return Swal.fire('Error', 'Pilih Sales!', 'error')

    // PEMBERSIH KARAKTER (SAFE REGEX)
    const amanNamaSales = namaSalesTerpilih.replace(/[\/~*\[\]]/g, '_')
    const stokLama = activeItem.stok_sales_detail[amanNamaSales] || 0
    const selisih = qtyBaru - stokLama

    try {
      const produkRef = doc(db, 'produk', activeItem.id)
      await updateDoc(produkRef, {
        stok_sales: activeItem.stok_sales + selisih,
        [`stok_sales_detail.${amanNamaSales}`]: qtyBaru
      })
      await addDoc(collection(db, 'log_aktivitas'), { waktu: new Date().toISOString(), user: userAktif, aksi: 'Revisi Tas Manual', detail: `Owner mengubah stok ${activeItem.nama} di tas ${namaSalesTerpilih} menjadi ${qtyBaru}` })
      Swal.fire('Berhasil', `Stok di tas ${namaSalesTerpilih} telah diperbaiki.`, 'success')
      setShowModal(false)
    } catch (err) { Swal.fire('Gagal', err.message, 'error') }
  }

  const handleProsesEdit = async () => {
    if(!formBaru.nama || !formBaru.modal || !formBaru.jual) return Swal.fire('Error', 'Nama, Modal, dan Jual tidak boleh kosong!', 'error')
    try {
      const finalUp = formBaru.kategori === 'Produk Jadi' ? 0 : parseRibuan(formBaru.up)
      const finalStokToko = formBaru.kategori === 'Produk Jadi' ? 0 : parseRibuan(formBaru.stok_toko)
      
      await updateDoc(doc(db, 'produk', activeItem.id), {
        nama: formBaru.nama, 
        kategori: formBaru.kategori, 
        modal: parseRibuan(formBaru.modal),
        up: finalUp,
        jual: parseRibuan(formBaru.jual),
        stok_gudang: parseRibuan(formBaru.stok_gudang),
        stok_toko: finalStokToko,
        gambar: formBaru.gambar 
      })
      rekamAktivitas('Edit Gudang', `Mengubah data/stok untuk barang: ${form.nama}`)
      Swal.fire('Berhasil', 'Profil & Stok Barang diperbarui!', 'success')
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

  const produkTampil = produkGudang.filter(p => {
    if (isInvestor && p.kategori === 'Produk Jadi') return false; 
    const cocokKategori = kategoriAktif === 'Semua' ? true : p.kategori === kategoriAktif
    const cocokPencarian = p.nama.toLowerCase().includes(pencarian.toLowerCase())
    return cocokKategori && cocokPencarian
  })
  const listKategori = isInvestor ? ['Semua', 'Bibit', 'Botol'] : ['Semua', 'Bibit', 'Botol', 'Produk Jadi'];

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative">
      
      <div className="bg-slate-900 text-white shadow-lg p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 p-2 rounded-full transition-colors border border-slate-700 shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold tracking-wide hidden sm:block">
            {isInvestor ? 'Transparansi Stok' : 'Stok Gudang Master'}
          </h1>
        </div>
        <div className="flex gap-2">
          {!isInvestor && (
            <>
              <button onClick={() => bukaModalRestock('restock_lama')} className="bg-indigo-900/50 text-indigo-200 border border-indigo-800 hover:bg-indigo-800 px-3 py-1.5 md:px-4 md:py-2 rounded-xl font-bold text-xs md:text-sm shadow-sm transition-all">
                + Tambah Stok
              </button>
              <button onClick={() => bukaModalRestock('restock_baru')} className="bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white px-3 py-1.5 md:px-4 md:py-2 rounded-xl font-bold text-xs md:text-sm shadow-md transition-all">
                + Barang Baru
              </button>
            </>
          )}
        </div>
      </div>

      <div className="bg-white border-b border-slate-200 p-3 z-10 flex flex-col lg:flex-row gap-3 shadow-sm flex-shrink-0">
        <div className="flex bg-slate-100 rounded-xl p-1 overflow-x-auto gap-1">
          {listKategori.map(kat => (
            <button key={kat} onClick={() => setKategoriAktif(kat)} className={`px-4 py-2 text-xs font-bold rounded-lg whitespace-nowrap transition-all ${kategoriAktif === kat ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-200'}`}>{kat}</button>
          ))}
        </div>
        
        <div className="flex flex-1 gap-2">
          <input type="text" placeholder="🔍 Cari barang..." value={pencarian} onChange={e => setPencarian(e.target.value)} className="flex-1 bg-slate-50 border border-slate-200 px-4 py-2 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium text-sm w-full min-w-0" />
          <div className="flex bg-slate-100 p-1 rounded-xl shrink-0">
            <button onClick={() => setViewMode('card')} className={`p-2 rounded-lg text-sm transition-all ${viewMode === 'card' ? 'bg-white shadow text-indigo-600' : 'text-slate-500 hover:bg-slate-200'}`}>
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M5 3a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2H5zM5 11a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2H5zM11 5a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V5zM11 13a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg>
            </button>
            <button onClick={() => setViewMode('list')} className={`p-2 rounded-lg text-sm transition-all ${viewMode === 'list' ? 'bg-white shadow text-indigo-600' : 'text-slate-500 hover:bg-slate-200'}`}>
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 10a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 15a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" /></svg>
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 md:p-6 bg-slate-50/50">
        <div className="max-w-6xl mx-auto">
          {produkTampil.length === 0 ? (
            <div className="text-center py-10 bg-white rounded-2xl border-dashed shadow-sm">Barang tidak ditemukan.</div>
          ) : (
            <>
              {viewMode === 'card' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-in fade-in">
                  {produkTampil.map(item => (
                    <div key={item.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 flex flex-col justify-between hover:shadow-lg transition-all group overflow-hidden">
                      
                      <div className="w-full h-32 bg-slate-100 rounded-xl mb-3 flex items-center justify-center overflow-hidden border border-slate-100 shrink-0">
                        {item.gambar ? (
                          <img src={item.gambar} alt={item.nama} className="w-full h-full object-cover transform group-hover:scale-110 transition-transform duration-500" />
                        ) : (
                          <span className="text-3xl opacity-20">📸</span>
                        )}
                      </div>

                      <div>
                        <div className="flex justify-between items-start mb-2">
                          <h3 className="font-bold text-slate-800 text-lg leading-tight line-clamp-2">{item.nama}</h3>
                          <span className={`text-[9px] px-2 py-1 rounded-md font-bold uppercase shrink-0 ${item.kategori === 'Produk Jadi' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>{item.kategori}</span>
                        </div>
                        
                        <div className="flex gap-2 mb-4 mt-3 border-b border-slate-100 pb-3">
                          {!isInvestor && (
                            <>
                              <div className="flex-1"><p className="text-[9px] font-bold text-slate-400 mb-0.5 uppercase">Modal</p><p className="text-xs font-extrabold text-red-500">Rp {item.modal?.toLocaleString('id-ID')}</p></div>
                              <div className="flex-1 border-l border-slate-100 pl-2"><p className="text-[9px] font-bold text-slate-400 mb-0.5 uppercase">Up</p><p className="text-xs font-extrabold text-amber-500">Rp {item.up?.toLocaleString('id-ID') || 0}</p></div>
                            </>
                          )}
                          <div className={`flex-1 ${!isInvestor ? 'border-l border-slate-100 pl-2' : ''}`}>
                            <p className="text-[9px] font-bold text-slate-400 mb-0.5 uppercase">Harga Jual</p>
                            <p className="text-xs font-extrabold text-emerald-600">Rp {item.jual?.toLocaleString('id-ID')}</p>
                          </div>
                        </div>
                      </div>
                      
                      <div className="mt-auto">
                        <div className={`grid ${!isInvestor ? 'grid-cols-3' : 'grid-cols-2'} gap-2 mb-4 bg-slate-50 p-2 rounded-xl border border-slate-100`}>
                          <div className="text-center border-r border-slate-200"><p className="text-[9px] font-bold text-slate-500 mb-0.5">GUDANG</p><p className="font-black text-sm text-slate-800">{item.stok_gudang?.toLocaleString('id-ID')}</p></div>
                          <div className={`text-center ${!isInvestor ? 'border-r border-slate-200' : ''}`}><p className="text-[9px] font-bold text-slate-500 mb-0.5">TOKO</p><p className="font-black text-sm text-indigo-700">{item.stok_toko?.toLocaleString('id-ID')}</p></div>
                          {!isInvestor && (
                            <div className="text-center"><p className="text-[9px] font-bold text-slate-500 mb-0.5">TAS LAPANGAN</p><p className="font-black text-sm text-purple-700">{item.stok_sales?.toLocaleString('id-ID')}</p></div>
                          )}
                        </div>
                        
                        {!isInvestor && (
                          <div className="flex gap-1.5 flex-col">
                            <div className="flex gap-1.5">
                              <button onClick={() => bukaModalEdit(item)} className="flex-1 bg-slate-100 font-bold py-2 rounded-lg text-xs hover:bg-slate-200 transition-colors">✏️ Edit</button>
                              
                              {item.kategori !== 'Produk Jadi' && (
                                <button onClick={() => bukaModalTransfer(item, 'transfer')} className="flex-[1.5] bg-indigo-50 text-indigo-700 font-bold py-2 rounded-lg text-xs border border-indigo-200 hover:bg-indigo-100">🏪 Kirim Toko</button>
                              )}
                              
                              {item.kategori === 'Produk Jadi' && (
                                <button onClick={() => bukaModalTransfer(item, 'transfer_sales')} className="flex-[1.5] bg-purple-50 text-purple-700 font-bold py-2 rounded-lg text-xs border border-purple-200 hover:bg-purple-100">🎒 Kirim Ke Tas</button>
                              )}
                            </div>
                            
                            {item.kategori === 'Produk Jadi' && isOwner && (
                               <button onClick={() => bukaModalEditTas(item)} className="w-full bg-amber-50 text-amber-700 font-bold py-2 rounded-lg text-xs border border-amber-200 hover:bg-amber-100 transition-colors shadow-sm">
                                 ⚠️ Revisi Tas (Manual)
                               </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {viewMode === 'list' && (
                <div className="flex flex-col gap-2 animate-in fade-in">
                  {produkTampil.map(item => (
                    <div key={item.id} className="bg-white rounded-xl shadow-sm border border-slate-200 p-2 md:p-3 flex items-center justify-between gap-1.5 md:gap-4 hover:shadow-md transition-all">
                      <div className="flex-1 min-w-0 pr-1 flex items-center gap-3"> 
                        
                        <div className="w-10 h-10 bg-slate-100 rounded-lg border border-slate-200 shrink-0 overflow-hidden flex justify-center items-center">
                           {item.gambar ? <img src={item.gambar} className="w-full h-full object-cover" /> : <span className="text-[10px]">📷</span>}
                        </div>

                        <div>
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className={`text-[8px] md:text-[9px] px-1.5 py-0.5 rounded font-bold uppercase shrink-0 ${item.kategori === 'Produk Jadi' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
                              <span className="sm:hidden">{item.kategori === 'Produk Jadi' ? 'PJ' : item.kategori.substring(0,3)}</span>
                              <span className="hidden sm:inline">{item.kategori}</span>
                            </span>
                            <h3 className="font-bold text-slate-800 text-xs md:text-sm truncate">{item.nama}</h3>
                          </div>
                          <div className="flex gap-2 text-[9px] md:text-xs text-slate-500 truncate">
                            {!isInvestor && (
                              <>
                                <span>M: <b className="text-red-500">{item.modal?.toLocaleString('id-ID')}</b></span>
                                <span>U: <b className="text-amber-500">{item.up?.toLocaleString('id-ID') || 0}</b></span>
                              </>
                            )}
                            <span>J: <b className="text-emerald-600">{item.jual?.toLocaleString('id-ID')}</b></span>
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex gap-1 md:gap-3 bg-slate-50 p-1 md:px-3 md:py-1.5 rounded-lg border border-slate-100 shrink-0">
                        <div className="text-center w-5 md:w-auto" title="Stok Gudang"><p className="text-[7px] md:text-[8px] font-bold text-slate-400">G</p><p className="font-black text-[10px] md:text-sm text-slate-700">{item.stok_gudang}</p></div>
                        <div className="w-px bg-slate-200"></div>
                        <div className="text-center w-5 md:w-auto" title="Stok Toko"><p className="text-[7px] md:text-[8px] font-bold text-slate-400">T</p><p className="font-black text-[10px] md:text-sm text-indigo-600">{item.stok_toko}</p></div>
                        
                        {!isInvestor && (
                          <>
                            <div className="w-px bg-slate-200"></div>
                            <div className="text-center w-5 md:w-auto" title="Stok Lapangan (Total)"><p className="text-[7px] md:text-[8px] font-bold text-slate-400">L</p><p className="font-black text-[10px] md:text-sm text-purple-600">{item.stok_sales}</p></div>
                          </>
                        )}
                      </div>
                      
                      {!isInvestor && (
                        <div className="flex gap-1 shrink-0">
                          
                          <button onClick={() => bukaModalEdit(item)} className="p-1.5 md:px-3 md:py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg transition-colors flex items-center justify-center" title="Edit Data">
                            <span className="text-xs">✏️ <span className="hidden lg:inline ml-1">Edit</span></span>
                          </button>
                          
                          {item.kategori !== 'Produk Jadi' && (
                            <button onClick={() => bukaModalTransfer(item, 'transfer')} className="p-1.5 md:px-3 md:py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold rounded-lg transition-colors flex items-center justify-center" title="Kirim ke Toko">
                              <span className="text-xs">🏪 <span className="hidden lg:inline ml-1">Toko</span></span>
                            </button>
                          )}
                          
                          {item.kategori === 'Produk Jadi' && (
                            <button onClick={() => bukaModalTransfer(item, 'transfer_sales')} className="p-1.5 md:px-3 md:py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 font-bold rounded-lg transition-colors flex items-center justify-center" title="Kirim ke Tas Lapangan">
                              <span className="text-xs">🎒 <span className="hidden lg:inline ml-1">Tas</span></span>
                            </button>
                          )}

                          {item.kategori === 'Produk Jadi' && isOwner && (
                            <button onClick={() => bukaModalEditTas(item)} className="p-1.5 md:px-3 md:py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 font-bold rounded-lg transition-colors flex items-center justify-center" title="Revisi Tas">
                              <span className="text-xs">⚠️ <span className="hidden lg:inline ml-1">Revisi</span></span>
                            </button>
                          )}
                          
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {showModal && !isInvestor && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md my-auto overflow-hidden animate-in zoom-in duration-200">
            <div className={`p-4 flex justify-between items-center text-white ${modalType === 'transfer' ? 'bg-indigo-600' : modalType === 'transfer_sales' ? 'bg-purple-600' : modalType === 'edit_tas_sales' ? 'bg-amber-500' : modalType === 'edit' ? 'bg-slate-800' : 'bg-emerald-600'}`}>
              <h3 className="font-bold text-lg">
                {modalType === 'transfer' ? 'Kirim ke Etalase Toko' : 
                 modalType === 'transfer_sales' ? 'Isi Tas Lapangan' : 
                 modalType === 'edit_tas_sales' ? 'Revisi Tas Manual' : 
                 modalType === 'edit' ? 'Ubah Profil & Stok' : 
                 modalType === 'restock_lama' ? 'Tambah Stok Gudang' : 'Barang Baru'}
              </h3>
              <button onClick={() => setShowModal(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            
            <div className="p-6">
              
              {(modalType === 'transfer' || modalType === 'transfer_sales' || modalType === 'edit_tas_sales') && (
                <>
                  <div className="text-center mb-6">
                    <h4 className="font-bold text-xl text-slate-800">{activeItem?.nama}</h4>
                    {modalType !== 'edit_tas_sales' && (
                      <p className="text-sm text-slate-500 mt-1">Sisa Gudang Utama: <span className="font-bold text-indigo-600">{activeItem?.stok_gudang?.toLocaleString('id-ID')}</span></p>
                    )}
                  </div>

                  {(modalType === 'transfer_sales' || modalType === 'edit_tas_sales') && (
                    <div className="mb-4">
                      <label className="block text-sm font-bold text-slate-600 mb-2">Pilih Tas / Nama Sales:</label>
                      <select 
                        value={namaSalesTerpilih} 
                        onChange={e => setNamaSalesTerpilih(e.target.value)}
                        className={`w-full p-3 rounded-xl font-bold focus:outline-none focus:ring-2 ${modalType === 'edit_tas_sales' ? 'bg-amber-50 border-amber-200 text-amber-800 focus:ring-amber-500' : 'bg-purple-50 border-purple-200 text-purple-800 focus:ring-purple-500'}`}
                      >
                        <option value="" disabled>-- Klik Untuk Memilih --</option>
                        <option value={userAktif}>Saya Sendiri ({userAktif})</option>
                        {salesList.map(s => <option key={s.id} value={s.nama}>Sales: {s.nama}</option>)}
                      </select>
                      
                      {modalType === 'edit_tas_sales' && namaSalesTerpilih && (
                        <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded-lg text-center animate-in zoom-in">
                           <span className="text-xs font-bold text-slate-500">Stok Tas Saat Ini:</span>
                           {/* PEMBERSIH KARAKTER UNTUK MENAMPILKAN ANGKA TAS YANG BENAR */}
                           <h3 className="text-3xl font-black text-slate-800 mt-1">{activeItem.stok_sales_detail[namaSalesTerpilih.replace(/[\/~*\[\]]/g, '_')] || 0}</h3>
                        </div>
                      )}
                    </div>
                  )}

                  <label className="block text-sm font-bold text-slate-600 mb-2 mt-4">
                    {modalType === 'transfer' ? 'Jumlah Dikirim ke Etalase Toko' : 
                     modalType === 'edit_tas_sales' ? 'Revisi MENJADI Angka Baru (Pcs)' : 'Jumlah Barang Bawaan'}
                  </label>
                  
                  <input type="text" inputMode="numeric" value={inputAngka} onChange={(e) => setInputAngka(formatRibuan(e.target.value))} placeholder="Ketik angka..." className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl font-black text-2xl text-center text-slate-800 mb-6 focus:border-indigo-500 outline-none shadow-inner" />
                  
                  {modalType === 'edit_tas_sales' ? (
                    <button onClick={handleProsesEditTas} className="w-full text-white py-4 rounded-xl font-bold text-lg shadow-md bg-amber-500 hover:bg-amber-600">Simpan Revisi Tas</button>
                  ) : (
                    <button onClick={handleProsesTransfer} className={`w-full text-white py-4 rounded-xl font-bold text-lg shadow-md ${modalType === 'transfer' ? 'bg-indigo-600 hover:bg-indigo-700' : 'bg-purple-600 hover:bg-purple-700'}`}>Proses Pengiriman</button>
                  )}
                </>
              )}

              {modalType === 'restock_lama' && (
                <div className="space-y-4">
                  <div className="flex flex-col">
                    <label className="block text-xs font-bold text-slate-600 mb-1">Cari & Pilih Barang yang Masuk</label>
                    <input 
                      type="text" 
                      value={pencarianRestock}
                      onChange={(e) => {
                        setPencarianRestock(e.target.value)
                        setShowDropdownRestock(true)
                        setSelectedProductId('') 
                      }}
                      onFocus={() => setShowDropdownRestock(true)}
                      placeholder="🔍 Ketik nama barang..."
                      className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    
                    {showDropdownRestock && (
                      <div className="w-full mt-2 bg-white border border-slate-200 rounded-xl shadow-inner max-h-48 overflow-y-auto">
                        {produkGudang
                          .filter(p => p.nama.toLowerCase().includes(pencarianRestock.toLowerCase()))
                          .map(p => (
                            <div 
                              key={p.id} 
                              onClick={() => {
                                setSelectedProductId(p.id)
                                setPencarianRestock(p.nama) 
                                setShowDropdownRestock(false)
                              }}
                              className="p-3 hover:bg-emerald-50 cursor-pointer border-b border-slate-100 last:border-0"
                            >
                              <div className="font-bold text-slate-800 text-sm">{p.nama}</div>
                              <div className="text-[10px] font-bold text-slate-500 mt-1">Sisa Gudang: <span className="text-indigo-600">{p.stok_gudang}</span> • Kategori: {p.kategori}</div>
                            </div>
                        ))}
                        {produkGudang.filter(p => p.nama.toLowerCase().includes(pencarianRestock.toLowerCase())).length === 0 && (
                          <div className="p-3 text-center text-xs text-slate-400 font-bold">Barang tidak ditemukan</div>
                        )}
                      </div>
                    )}
                  </div>
                  
                  {selectedProductId && (
                    <div className="animate-in fade-in">
                      <label className="block text-xs font-bold text-slate-600 mb-1">Jumlah Tambahan Stok Masuk (Pcs/ml)</label>
                      <input type="text" inputMode="numeric" value={inputAngka} onChange={e => setInputAngka(formatRibuan(e.target.value))} placeholder="Contoh: 150" className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl font-black text-2xl text-center text-emerald-700 outline-none focus:border-emerald-500 shadow-inner" />
                      
                      <button onClick={handleProsesRestockLama} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-4 rounded-xl font-bold shadow-md mt-6 transition-colors">
                        Simpan Tambahan Stok
                      </button>
                    </div>
                  )}
                </div>
              )}

              {(modalType === 'edit' || modalType === 'restock_baru') && (
                <div className="space-y-4 max-h-[60vh] overflow-y-auto p-1">
                  
                  <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl text-center">
                     <label className="block text-xs font-bold text-slate-600 mb-3 uppercase tracking-wider">Foto Produk</label>
                     <div className="flex items-center justify-center gap-4">
                        <div className="w-20 h-20 bg-white border-2 border-dashed border-slate-300 rounded-lg overflow-hidden flex justify-center items-center relative group">
                           {formBaru.gambar ? (
                             <><img src={formBaru.gambar} className="w-full h-full object-cover" /><div onClick={() => setFormBaru({...formBaru, gambar: ''})} className="absolute inset-0 bg-black/50 flex justify-center items-center opacity-0 group-hover:opacity-100 cursor-pointer text-white text-xs font-bold transition-opacity">Hapus</div></>
                           ) : <span className="text-2xl opacity-20">📷</span>}
                        </div>
                        <input type="file" accept="image/*" capture="environment" onChange={handleImageUpload} className="text-xs font-bold text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:text-indigo-700 cursor-pointer hover:file:bg-indigo-100" />
                     </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Nama Barang</label>
                    <input type="text" value={formBaru.nama} onChange={e => setFormBaru({...formBaru, nama: e.target.value})} placeholder="Ketik nama produk..." className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none" />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Kategori Produk</label>
                    <select value={formBaru.kategori} onChange={e => setFormBaru({...formBaru, kategori: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-slate-800 outline-none">
                      <option value="Bibit">Bibit Parfum</option>
                      <option value="Botol">Botol</option>
                      <option value="Produk Jadi">Produk Jadi (Lapangan)</option>
                    </select>
                  </div>

                  <div className={`grid ${formBaru.kategori === 'Produk Jadi' ? 'grid-cols-2' : 'grid-cols-3'} gap-3`}>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">H. Modal</label>
                      <input type="text" inputMode="numeric" value={formBaru.modal} onChange={e => setFormBaru({...formBaru, modal: formatRibuan(e.target.value)})} placeholder="1.000" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-red-500 outline-none focus:border-red-400" />
                    </div>
                    {formBaru.kategori !== 'Produk Jadi' && (
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">H. Up / Opr</label>
                        <input type="text" inputMode="numeric" value={formBaru.up} onChange={e => setFormBaru({...formBaru, up: formatRibuan(e.target.value)})} placeholder="200" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-amber-500 outline-none focus:border-amber-400" />
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">H. Jual</label>
                      <input type="text" inputMode="numeric" value={formBaru.jual} onChange={e => setFormBaru({...formBaru, jual: formatRibuan(e.target.value)})} placeholder="1.500" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-emerald-600 outline-none focus:border-emerald-400" />
                    </div>
                  </div>

                  {modalType === 'restock_baru' && (
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Stok Awal Masuk Gudang</label>
                      <input type="text" inputMode="numeric" value={formBaru.stok_gudang} onChange={e => setFormBaru({...formBaru, stok_gudang: formatRibuan(e.target.value)})} placeholder="Jumlah masuk pertama..." className="w-full bg-indigo-50 border border-indigo-200 p-3 rounded-xl font-black text-indigo-700 outline-none focus:ring-2 focus:ring-indigo-400" />
                    </div>
                  )}

                  {modalType === 'edit' && (
                    <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 mt-3">
                      <div>
                        <label className="block text-[9px] font-bold text-slate-600 mb-1 uppercase">Stok Gudang</label>
                        <input type="text" inputMode="numeric" value={formBaru.stok_gudang} onChange={e => setFormBaru({...formBaru, stok_gudang: formatRibuan(e.target.value)})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-slate-800 outline-none focus:border-indigo-400" />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold text-slate-600 mb-1 uppercase">
                          Stok Toko {formBaru.kategori === 'Produk Jadi' && <span className="text-red-500 normal-case">(Dinonaktifkan)</span>}
                        </label>
                        <input 
                          type="text" 
                          inputMode="numeric" 
                          value={formBaru.kategori === 'Produk Jadi' ? '0' : formBaru.stok_toko} 
                          onChange={e => setFormBaru({...formBaru, stok_toko: formatRibuan(e.target.value)})} 
                          disabled={formBaru.kategori === 'Produk Jadi'}
                          className={`w-full border p-3 rounded-xl font-black outline-none ${formBaru.kategori === 'Produk Jadi' ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed' : 'bg-slate-50 border-slate-200 text-indigo-700 focus:border-indigo-400'}`} 
                        />
                      </div>
                    </div>
                  )}

                  {modalType === 'edit' ? (
                    <div className="flex gap-2 mt-6 pt-4 border-t border-slate-100">
                      <button onClick={handleHapusBarang} className="w-1/3 text-red-500 bg-red-50 hover:bg-red-100 border border-red-200 py-3.5 rounded-xl font-bold transition-colors">Hapus</button>
                      <button onClick={handleProsesEdit} className="w-2/3 bg-slate-800 hover:bg-slate-900 text-white py-3.5 rounded-xl font-bold shadow-md transition-colors">Simpan Perubahan</button>
                    </div>
                  ) : (
                    <button onClick={handleProsesRestockBaru} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 rounded-xl font-bold mt-4 shadow-md transition-colors">Simpan Barang Baru</button>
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
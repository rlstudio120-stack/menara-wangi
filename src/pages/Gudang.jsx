import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
// Import alat komunikasi Firebase
import { collection, onSnapshot, addDoc, doc, updateDoc } from 'firebase/firestore'
import { db } from '../firebase' // Memanggil kunci Firebase yang kita buat tadi

function Gudang() {
  const navigate = useNavigate()
  
  // State Data Gudang (Sekarang kosong, menunggu data dari awan)
  const [produkGudang, setProdukGudang] = useState([])

  // ================= 1. BACA DATA REAL-TIME DARI FIREBASE =================
  useEffect(() => {
    // onSnapshot akan "menonton" database terus-menerus. Kalau ada perubahan, layar langsung update!
    const unsub = onSnapshot(collection(db, 'produk'), (snapshot) => {
      const dataDariAwan = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }))
      setProdukGudang(dataDariAwan)
    })
    
    return () => unsub() // Bersihkan memori jika pindah halaman
  }, [])


  // State untuk Kontrol Pop-up
  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState('') 
  const [activeItem, setActiveItem] = useState(null)
  const [inputAngka, setInputAngka] = useState('')

  // State untuk menampung ketikan form Tambah Barang Baru
  const [formBaru, setFormBaru] = useState({ nama: '', kategori: 'Bibit', modal: '', jual: '', stok: '' })

  const bukaModalTransfer = (item) => {
    setActiveItem(item)
    setModalType('transfer')
    setInputAngka('')
    setShowModal(true)
  }

  const bukaModalRestock = () => {
    setActiveItem(null)
    setModalType('restock')
    setFormBaru({ nama: '', kategori: 'Bibit', modal: '', jual: '', stok: '' })
    setShowModal(true)
  }

  // ================= 2. SIMPAN BARANG BARU KE FIREBASE =================
  const handleProsesRestock = async () => {
    if(!formBaru.nama || !formBaru.modal || !formBaru.jual || !formBaru.stok) {
      return alert('Lengkapi semua data!')
    }

    try {
      // Perintah addDoc untuk menambah data ke koleksi "produk" di Firebase
      await addDoc(collection(db, 'produk'), {
        nama: formBaru.nama,
        kategori: formBaru.kategori,
        modal: Number(formBaru.modal),
        jual: Number(formBaru.jual),
        stok: Number(formBaru.stok)
      })
      alert('Berhasil! Barang telah tersimpan di Database Awan.')
      setShowModal(false)
    } catch (error) {
      alert('Gagal menyimpan: ' + error.message)
    }
  }

  // ================= 3. UPDATE STOK (TRANSFER) KE FIREBASE =================
  const handleProsesTransfer = async () => {
    const qty = parseInt(inputAngka)
    if (!qty || qty <= 0) return alert('Peringatan: Masukkan angka yang benar!')
    if (qty > activeItem.stok) return alert('Gagal: Stok di Gudang tidak mencukupi!')

    try {
      // Perintah updateDoc untuk mengedit data yang sudah ada di Firebase
      const produkRef = doc(db, 'produk', activeItem.id)
      await updateDoc(produkRef, {
        stok: activeItem.stok - qty
      })
      alert(`Sukses! ${qty} ${activeItem.kategori === 'Botol' ? 'pcs' : 'ml'} ${activeItem.nama} dikurangi dari gudang.`)
      setShowModal(false)
    } catch (error) {
      alert('Gagal update stok: ' + error.message)
    }
  }

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans">
      
      {/* HEADER GUDANG */}
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full transition-colors shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide">Stok Gudang Master</h1>
        </div>
        <button onClick={bukaModalRestock} className="bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white px-4 py-2 rounded-xl font-bold text-sm shadow-md flex items-center gap-2 transition-all transform hover:scale-[1.02]">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path></svg>
          <span className="hidden sm:inline">Restock / Baru</span>
        </button>
      </div>

      {/* AREA KONTEN UTAMA */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="max-w-6xl mx-auto">
          
          <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 mb-6 flex gap-3 items-center">
             <input type="text" placeholder="🔍 Cari nama barang di gudang..." className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium" />
          </div>

          {/* JIKA DATA KOSONG */}
          {produkGudang.length === 0 ? (
            <div className="text-center py-10 bg-white rounded-2xl border border-slate-200 border-dashed">
              <p className="text-slate-400 font-bold mb-2">Database masih kosong</p>
              <p className="text-sm text-slate-400">Silakan klik tombol "Restock / Baru" untuk menambah data pertama Anda.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {produkGudang.map(item => (
                <div key={item.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 hover:shadow-md transition-all flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-start mb-2">
                      <h3 className="font-bold text-slate-800 text-lg leading-tight">{item.nama}</h3>
                      <span className={`text-[10px] px-2 py-1 rounded-md font-bold uppercase tracking-wider ${item.kategori === 'Bibit' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'}`}>{item.kategori}</span>
                    </div>
                    <div className="flex gap-4 mb-4 mt-3">
                      <div>
                        <p className="text-xs text-slate-500 font-bold mb-1">Harga Modal</p>
                        <p className="text-sm font-extrabold text-red-500">Rp {item.modal?.toLocaleString('id-ID')}</p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500 font-bold mb-1">Harga Jual</p>
                        <p className="text-sm font-extrabold text-emerald-600">Rp {item.jual?.toLocaleString('id-ID')}</p>
                      </div>
                    </div>
                  </div>
                  
                  <div className="border-t border-slate-100 pt-4 mt-auto">
                    <div className="flex justify-between items-center mb-3">
                      <span className="text-sm font-bold text-slate-600">Sisa Stok Gudang</span>
                      <span className={`font-black text-xl px-3 py-1 rounded-lg ${item.stok < 100 ? 'bg-red-100 text-red-700 animate-pulse' : 'bg-slate-100 text-slate-800'}`}>
                        {item.stok?.toLocaleString('id-ID')} <span className="text-xs font-bold">{item.kategori === 'Botol' ? 'pcs' : 'ml'}</span>
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => bukaModalTransfer(item)} className="w-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold py-2.5 rounded-xl text-sm transition-colors border border-indigo-200">Kirim ke Toko</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ================= MODAL MULTIFUNGSI ================= */}
      {showModal && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className={`p-4 flex justify-between items-center text-white ${modalType === 'transfer' ? 'bg-indigo-600' : 'bg-emerald-600'}`}>
              <h3 className="font-bold text-lg">{modalType === 'transfer' ? 'Transfer ke Toko' : 'Restock Gudang'}</h3>
              <button onClick={() => setShowModal(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 flex items-center justify-center font-bold">X</button>
            </div>
            
            <div className="p-6">
              {modalType === 'transfer' ? (
                // FORM TRANSFER
                <>
                  <div className="text-center mb-6">
                    <h4 className="font-bold text-xl text-slate-800">{activeItem?.nama}</h4>
                    <p className="text-sm text-slate-500 mt-1">Stok Tersedia: <span className="font-bold text-indigo-600">{activeItem?.stok} {activeItem?.kategori === 'Botol' ? 'pcs' : 'ml'}</span></p>
                  </div>
                  <label className="block text-sm font-bold text-slate-600 mb-2">Jumlah Dikirim</label>
                  <input 
                    type="number" 
                    value={inputAngka}
                    onChange={(e) => setInputAngka(e.target.value)}
                    placeholder="Masukkan angka..." 
                    className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-xl text-center mb-6" 
                  />
                  <button onClick={handleProsesTransfer} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-4 rounded-xl font-bold text-lg shadow-md transition-all">Proses Pengiriman</button>
                </>
              ) : (
                // FORM RESTOCK BARU
                <>
                  <div className="space-y-4 mb-6">
                    <div>
                      <label className="block text-sm font-bold text-slate-600 mb-1">Nama Barang</label>
                      <input type="text" value={formBaru.nama} onChange={e => setFormBaru({...formBaru, nama: e.target.value})} placeholder="Contoh: Baccarat" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium" />
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-slate-600 mb-1">Kategori</label>
                      <select value={formBaru.kategori} onChange={e => setFormBaru({...formBaru, kategori: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold">
                        <option value="Bibit">Bibit Parfum (ml)</option>
                        <option value="Campuran">Campuran / Alkohol (ml)</option>
                        <option value="Botol">Botol (pcs)</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-bold text-slate-600 mb-1">Harga Modal</label>
                        <input type="number" value={formBaru.modal} onChange={e => setFormBaru({...formBaru, modal: e.target.value})} placeholder="Rp" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold text-red-500" />
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-slate-600 mb-1">Harga Jual</label>
                        <input type="number" value={formBaru.jual} onChange={e => setFormBaru({...formBaru, jual: e.target.value})} placeholder="Rp" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold text-emerald-600" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-slate-600 mb-1">Jumlah Masuk Awal</label>
                      <input type="number" value={formBaru.stok} onChange={e => setFormBaru({...formBaru, stok: e.target.value})} placeholder="Qty" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold" />
                    </div>
                  </div>
                  <button onClick={handleProsesRestock} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-4 rounded-xl font-bold text-lg shadow-md transition-all">Simpan ke Gudang</button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

export default Gudang
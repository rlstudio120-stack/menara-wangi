import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

function Gudang() {
  const navigate = useNavigate()
  
  // Data State Gudang yang bisa berubah-ubah
  const [produkGudang, setProdukGudang] = useState([
    { id: 1, nama: 'Baccarat Rouge 540', kategori: 'Bibit', modal: 1500, jual: 2500, stok: 4500 },
    { id: 2, nama: 'Black Opium', kategori: 'Bibit', modal: 1200, jual: 2000, stok: 80 },
    { id: 3, nama: 'Botol Kaca 30ml', kategori: 'Botol', modal: 3000, jual: 5000, stok: 500 },
    { id: 4, nama: 'Alkohol Absolute', kategori: 'Campuran', modal: 200, jual: 500, stok: 15000 },
  ])

  // State untuk Kontrol Pop-up
  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState('') 
  const [activeItem, setActiveItem] = useState(null)
  
  // State untuk menampung ketikan inputan angka
  const [inputAngka, setInputAngka] = useState('')

  const bukaModalTransfer = (item) => {
    setActiveItem(item)
    setModalType('transfer')
    setInputAngka('') // Kosongkan form
    setShowModal(true)
  }

  const bukaModalRestock = () => {
    setActiveItem(null)
    setModalType('restock')
    setShowModal(true)
  }

  // ================= OTOG LOGIKA =================

  const handleProsesTransfer = () => {
    const qty = parseInt(inputAngka)
    if (!qty || qty <= 0) {
      alert('Peringatan: Masukkan angka yang benar!')
      return
    }
    if (qty > activeItem.stok) {
      alert('Gagal: Stok di Gudang tidak mencukupi!')
      return
    }

    // Rumus mengurangi stok Gudang
    setProdukGudang(produkGudang.map(item => 
      item.id === activeItem.id ? { ...item, stok: item.stok - qty } : item
    ))
    
    alert(`Sukses! ${qty} ${activeItem.kategori === 'Botol' ? 'pcs' : 'ml'} ${activeItem.nama} telah dikirim ke Toko.`)
    setShowModal(false)
  }

  const handleProsesRestock = () => {
    // Karena form restock baru belum kita buat variabelnya semua, 
    // kita beri alert saja untuk saat ini sebagai penanda.
    alert('Simulasi: Barang baru berhasil ditambahkan ke Gudang!')
    setShowModal(false)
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
          
          {/* Kotak Pencarian */}
          <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 mb-6 flex gap-3 items-center">
             <input type="text" placeholder="🔍 Cari nama barang di gudang..." className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium" />
          </div>

          {/* Grid Kartu Gudang */}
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
                      <p className="text-sm font-extrabold text-red-500">Rp {item.modal.toLocaleString('id-ID')}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500 font-bold mb-1">Harga Jual</p>
                      <p className="text-sm font-extrabold text-emerald-600">Rp {item.jual.toLocaleString('id-ID')}</p>
                    </div>
                  </div>
                </div>
                
                <div className="border-t border-slate-100 pt-4 mt-auto">
                  <div className="flex justify-between items-center mb-3">
                    <span className="text-sm font-bold text-slate-600">Sisa Stok Gudang</span>
                    <span className={`font-black text-xl px-3 py-1 rounded-lg ${item.stok < 100 ? 'bg-red-100 text-red-700 animate-pulse' : 'bg-slate-100 text-slate-800'}`}>
                      {item.stok.toLocaleString('id-ID')} <span className="text-xs font-bold">{item.kategori === 'Botol' ? 'pcs' : 'ml'}</span>
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <button className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2.5 rounded-xl text-sm transition-colors">Edit Data</button>
                    <button onClick={() => bukaModalTransfer(item)} className="flex-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold py-2.5 rounded-xl text-sm transition-colors border border-indigo-200">Kirim ke Toko</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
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
                      <input type="text" placeholder="Contoh: Baccarat" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-sm font-bold text-slate-600 mb-1">Harga Modal</label>
                        <input type="number" placeholder="Rp" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold text-red-500" />
                      </div>
                      <div>
                        <label className="block text-sm font-bold text-slate-600 mb-1">Harga Jual</label>
                        <input type="number" placeholder="Rp" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold text-emerald-600" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-bold text-slate-600 mb-1">Jumlah Masuk</label>
                      <input type="number" placeholder="Qty" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 font-bold" />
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
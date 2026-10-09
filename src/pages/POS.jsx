import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

function POS() {
  const navigate = useNavigate()
  
  // Data Dummy Produk (Nanti akan ditarik dari Firebase/Google Script)
  const dummyProducts = [
    { id: 1, nama: 'Baccarat Rouge 540', kategori: 'Bibit', harga: 2500, stok: 1500 },
    { id: 2, nama: 'Black Opium', kategori: 'Bibit', harga: 2000, stok: 50 }, // Stok menipis
    { id: 3, nama: 'Botol Kaca 30ml', kategori: 'Botol', harga: 5000, stok: 120 },
    { id: 4, nama: 'Alkohol Absolute', kategori: 'Campuran', harga: 500, stok: 5000 },
    { id: 5, nama: 'Dior Sauvage', kategori: 'Bibit', harga: 3000, stok: 800 },
  ]

  const [keranjang, setKeranjang] = useState([])

  // Fungsi tambah ke keranjang
  const tambahKeKeranjang = (produk) => {
    const ada = keranjang.find(item => item.id === produk.id)
    if (ada) {
      setKeranjang(keranjang.map(item => item.id === produk.id ? { ...item, qty: item.qty + (produk.kategori === 'Botol' ? 1 : 10) } : item))
    } else {
      setKeranjang([...keranjang, { ...produk, qty: produk.kategori === 'Botol' ? 1 : 10 }])
    }
  }

  // Menghitung total belanja
  const totalBelanja = keranjang.reduce((total, item) => total + (item.harga * item.qty), 0)

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans">
      
      {/* HEADER KASIR */}
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full transition-colors shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide">Mesin Kasir V2</h1>
        </div>
        <div className="bg-indigo-100 text-indigo-800 px-4 py-1.5 rounded-full font-bold text-sm border border-indigo-200 shadow-inner">
          <span className="hidden sm:inline">Kasir: </span>Raden Lukman
        </div>
      </div>

      {/* AREA UTAMA (KIRI: PRODUK, KANAN: KERANJANG) */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden p-2 gap-2">
        
        {/* KOLOM KIRI: DAFTAR PRODUK */}
        <div className="w-full md:w-8/12 flex flex-col bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          {/* Filter & Pencarian */}
          <div className="p-4 border-b border-slate-100 bg-slate-50/50">
            <input type="text" placeholder="🔍 Ketik nama parfum atau botol..." className="w-full bg-white border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium shadow-sm mb-3" />
            <div className="flex gap-2 overflow-x-auto pb-1">
              <button className="bg-indigo-600 text-white px-5 py-2 rounded-full font-bold text-sm shadow-md whitespace-nowrap">Semua</button>
              <button className="bg-white text-slate-600 border border-slate-200 px-5 py-2 rounded-full font-bold text-sm hover:bg-slate-50 whitespace-nowrap">Bibit Cair</button>
              <button className="bg-white text-slate-600 border border-slate-200 px-5 py-2 rounded-full font-bold text-sm hover:bg-slate-50 whitespace-nowrap">Botol & Mix</button>
            </div>
          </div>
          
          {/* Grid Produk */}
          <div className="flex-1 p-4 overflow-y-auto bg-slate-50/30">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {dummyProducts.map(produk => (
                <div key={produk.id} onClick={() => tambahKeKeranjang(produk)} className="bg-white border border-slate-200 rounded-2xl p-3 cursor-pointer hover:border-indigo-400 hover:shadow-md transition-all group flex flex-col justify-between">
                  <div>
                    <h3 className="font-bold text-slate-800 text-sm leading-tight group-hover:text-indigo-600">{produk.nama}</h3>
                    <span className={`inline-block mt-1 text-[10px] px-2 py-0.5 rounded-md font-bold ${produk.kategori === 'Bibit' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'}`}>{produk.kategori}</span>
                  </div>
                  <div className="mt-3">
                    <p className="text-indigo-600 font-extrabold text-sm">Rp {produk.harga.toLocaleString('id-ID')}<span className="text-xs text-slate-400 font-normal">/{produk.kategori === 'Botol' ? 'pcs' : 'ml'}</span></p>
                    <div className="w-full bg-slate-100 rounded-full h-1.5 mt-2 overflow-hidden">
                       <div className={`h-1.5 rounded-full ${produk.stok < 100 ? 'bg-red-500' : 'bg-slate-400'}`} style={{width: '70%'}}></div>
                    </div>
                    <p className={`text-[10px] mt-1 font-bold ${produk.stok < 100 ? 'text-red-500' : 'text-slate-500'}`}>Sisa Stok: {produk.stok}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* KOLOM KANAN: KERANJANG (BILL) */}
        <div className="w-full md:w-4/12 flex flex-col bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden mt-2 md:mt-0">
          <div className="bg-indigo-50 p-4 border-b border-indigo-100 flex justify-between items-center">
            <h2 className="font-bold text-indigo-900 flex items-center gap-2">
              <svg className="w-5 h-5 text-indigo-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"></path></svg>
              Keranjang Bill
            </h2>
            <span className="bg-indigo-600 text-white text-xs font-bold px-2 py-1 rounded-lg">{keranjang.length} Item</span>
          </div>
          
          <div className="p-3 border-b border-slate-100">
            <input type="text" placeholder="🔍 Cari Pelanggan..." className="w-full bg-slate-100 border-none p-2.5 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-300 text-sm font-semibold" />
          </div>

          <div className="flex-1 overflow-y-auto p-3 bg-slate-50">
            {keranjang.length === 0 ? (
              <div className="h-full flex flex-col justify-center items-center text-slate-400">
                <svg className="w-16 h-16 mb-2 opacity-20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"></path></svg>
                <p className="text-sm font-medium">Keranjang masih kosong</p>
              </div>
            ) : (
              <div className="space-y-2">
                {keranjang.map((item, index) => (
                  <div key={index} className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex justify-between items-center">
                    <div className="flex-1">
                      <h4 className="text-sm font-bold text-slate-800 line-clamp-1">{item.nama}</h4>
                      <p className="text-xs text-slate-500">Rp {item.harga.toLocaleString('id-ID')}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input type="number" value={item.qty} readOnly className="w-12 text-center bg-slate-100 border-none rounded-lg text-sm font-bold py-1" />
                      <div className="text-right w-20">
                        <p className="text-sm font-extrabold text-indigo-700">Rp {(item.harga * item.qty).toLocaleString('id-ID')}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white p-4 border-t border-slate-200 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
            <div className="flex justify-between items-center mb-1">
              <span className="text-slate-500 text-sm font-bold">Total Belanja</span>
              <span className="text-slate-800 font-bold">Rp {totalBelanja.toLocaleString('id-ID')}</span>
            </div>
            <div className="flex justify-between items-center mb-4 pb-4 border-b border-dashed border-slate-300">
              <span className="text-slate-500 text-sm font-bold">Diskon</span>
              <span className="text-red-500 font-bold">- Rp 0</span>
            </div>
            <div className="flex justify-between items-end mb-4">
              <span className="text-slate-800 font-extrabold text-lg">TOTAL AKHIR</span>
              <span className="text-indigo-700 font-black text-2xl">Rp {totalBelanja.toLocaleString('id-ID')}</span>
            </div>
            <button disabled={keranjang.length === 0} className={`w-full py-4 rounded-2xl font-bold text-lg shadow-lg transition-all ${keranjang.length === 0 ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white transform hover:scale-[1.02]'}`}>
              {keranjang.length === 0 ? 'Pilih Produk Dulu' : 'BAYAR SEKARANG'}
            </button>
          </div>
        </div>

      </div>
    </div>
  )
}

export default POS
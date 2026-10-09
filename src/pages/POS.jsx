import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
// Import alat komunikasi Firebase
import { collection, onSnapshot, addDoc, doc, updateDoc } from 'firebase/firestore'
import { db } from '../firebase'

function POS() {
  const navigate = useNavigate()
  
  // 1. State Produk yang ditarik dari Firebase (bukan dummy lagi)
  const [produkList, setProdukList] = useState([])

  // Menarik data dari Firebase secara Real-Time
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'produk'), (snapshot) => {
      const dataDariAwan = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }))
      setProdukList(dataDariAwan)
    })
    return () => unsub() // Bersihkan memori saat tutup halaman
  }, [])

  // State Keranjang & Pembayaran
  const [keranjang, setKeranjang] = useState([])
  const [showModal, setShowModal] = useState(false)
  const [metodeBayar, setMetodeBayar] = useState('Tunai')
  const [uangDiterima, setUangDiterima] = useState('')

  // ================= LOGIKA KERANJANG =================
  const tambahKeKeranjang = (produk) => {
    if (produk.stok <= 0) {
      return alert('Maaf, stok barang ini sedang kosong!')
    }

    const ada = keranjang.find(item => item.id === produk.id)
    if (ada) {
      setKeranjang(keranjang.map(item => item.id === produk.id ? { ...item, qty: Number(item.qty) + (produk.kategori === 'Botol' ? 1 : 10) } : item))
    } else {
      setKeranjang([...keranjang, { ...produk, qty: produk.kategori === 'Botol' ? 1 : 10 }])
    }
  }

  const ubahQtyItem = (id, newQty) => {
    const parsedQty = newQty === '' ? '' : parseInt(newQty)
    setKeranjang(keranjang.map(item => item.id === id ? { ...item, qty: parsedQty } : item))
  }

  const hapusItem = (id) => setKeranjang(keranjang.filter(item => item.id !== id))

  const totalBelanja = keranjang.reduce((total, item) => total + (item.jual * (Number(item.qty) || 0)), 0)
  // Menghitung Laba Bersih
  const totalModal = keranjang.reduce((total, item) => total + (item.modal * (Number(item.qty) || 0)), 0)
  const labaBersih = totalBelanja - totalModal
  
  // ================= LOGIKA PEMBAYARAN & FIREBASE =================
  const nominalDiterima = parseInt(uangDiterima.replace(/\./g, '')) || 0
  const kembalian = nominalDiterima - totalBelanja
  const isUangKurang = metodeBayar === 'Tunai' && nominalDiterima < totalBelanja

  const handleProsesBayar = async () => {
    try {
      // 1. Simpan Laporan Transaksi ke Firebase
      const tanggalSekarang = new Date().toISOString()
      await addDoc(collection(db, 'transaksi'), {
        tanggal: tanggalSekarang,
        sumber: 'Toko (Kasir)',
        petugas: 'Raden Lukman',
        metode: metodeBayar,
        omset: totalBelanja,
        laba: labaBersih,
        items: keranjang // Simpan juga detail barang yang dibeli
      })

      // 2. Potong Stok Barang di Gudang (Satu per satu sesuai keranjang)
      for (const item of keranjang) {
        const produkRef = doc(db, 'produk', item.id)
        const sisaStok = item.stok - item.qty
        await updateDoc(produkRef, { stok: sisaStok })
      }

      alert('Transaksi Berhasil Disimpan & Stok Gudang Terpotong Otomatis! (Siap Print Bluetooth)')
      setKeranjang([])
      setShowModal(false)
      setUangDiterima('')
    } catch (error) {
      alert('Gagal memproses transaksi: ' + error.message)
    }
  }

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative">
      
      {/* HEADER */}
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full transition-colors shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide">Mesin Kasir V2</h1>
        </div>
        <div className="bg-indigo-100 text-indigo-800 px-4 py-1.5 rounded-full font-bold text-sm border border-indigo-200">
          Kasir Aktif
        </div>
      </div>

      {/* AREA UTAMA */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden p-2 gap-2">
        {/* KOLOM KIRI: PRODUK */}
        <div className="w-full md:w-8/12 flex flex-col bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-4 border-b border-slate-100 bg-slate-50/50">
            <input type="text" placeholder="🔍 Cari parfum atau botol..." className="w-full bg-white border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium shadow-sm mb-3" />
          </div>
          
          <div className="flex-1 p-4 overflow-y-auto bg-slate-50/30">
            {produkList.length === 0 ? (
              <div className="text-center py-10 text-slate-400 font-bold">Menunggu data dari Gudang...</div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {produkList.map(produk => (
                  <div key={produk.id} onClick={() => tambahKeKeranjang(produk)} className={`bg-white border border-slate-200 rounded-2xl p-3 cursor-pointer hover:border-indigo-500 hover:shadow-md transition-all flex flex-col justify-between ${produk.stok <= 0 ? 'opacity-50 grayscale' : ''}`}>
                    <div>
                      <h3 className="font-bold text-slate-800 text-sm">{produk.nama}</h3>
                      <span className="inline-block mt-1 text-[10px] px-2 py-0.5 rounded-md font-bold bg-blue-100 text-blue-700">{produk.kategori}</span>
                    </div>
                    <div className="mt-3">
                      <p className="text-indigo-600 font-extrabold text-sm">Rp {produk.jual?.toLocaleString('id-ID')}</p>
                      <p className={`text-[10px] mt-1 font-bold ${produk.stok < 100 ? 'text-red-500 animate-pulse' : 'text-slate-500'}`}>Sisa Stok: {produk.stok}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* KOLOM KANAN: KERANJANG */}
        <div className="w-full md:w-4/12 flex flex-col bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="bg-indigo-50 p-4 border-b border-indigo-100 flex justify-between items-center">
            <h2 className="font-bold text-indigo-900">Keranjang Bill</h2>
            <span className="bg-indigo-600 text-white text-xs font-bold px-2 py-1 rounded-lg">{keranjang.length} Item</span>
          </div>

          <div className="flex-1 overflow-y-auto p-3 bg-slate-50">
            {keranjang.length === 0 ? (
              <div className="h-full flex flex-col justify-center items-center text-slate-400">
                <p className="text-sm font-medium">Keranjang masih kosong</p>
              </div>
            ) : (
              <div className="space-y-2">
                {keranjang.map(item => (
                  <div key={item.id} className="bg-white p-3 rounded-xl border border-slate-200 flex flex-col gap-2 shadow-sm">
                    <div className="flex justify-between items-start">
                      <div className="flex-1">
                        <h4 className="text-sm font-bold text-slate-800 line-clamp-1">{item.nama}</h4>
                        <p className="text-xs text-slate-500">Rp {item.jual?.toLocaleString('id-ID')} / {item.kategori === 'Botol' ? 'pcs' : 'ml'}</p>
                      </div>
                      <button onClick={() => hapusItem(item.id)} className="text-red-400 hover:text-red-600 font-bold px-2 py-1 bg-red-50 rounded-lg text-xs">Hapus</button>
                    </div>
                    
                    <div className="flex justify-between items-center bg-slate-50 p-2 rounded-lg border border-slate-100">
                      <div className="flex items-center gap-2">
                        <input type="number" value={item.qty} onChange={(e) => ubahQtyItem(item.id, e.target.value)} className="w-16 text-center bg-white border border-slate-300 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-lg text-sm font-bold py-1.5 outline-none transition-all" min="1" />
                        <span className="text-xs font-bold text-slate-500">{item.kategori === 'Botol' ? 'pcs' : 'ml'}</span>
                      </div>
                      <p className="text-sm font-extrabold text-indigo-700">Rp {(item.jual * (Number(item.qty) || 0)).toLocaleString('id-ID')}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white p-4 border-t border-slate-200 shadow-md">
            <div className="flex justify-between items-end mb-4">
              <span className="text-slate-800 font-extrabold text-lg">TOTAL AKHIR</span>
              <span className="text-indigo-700 font-black text-2xl">Rp {totalBelanja.toLocaleString('id-ID')}</span>
            </div>
            <button onClick={() => setShowModal(true)} disabled={keranjang.length === 0} className={`w-full py-4 rounded-2xl font-bold text-lg shadow-lg transition-all ${keranjang.length === 0 ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white transform hover:scale-[1.02]'}`}>
              {keranjang.length === 0 ? 'Pilih Produk Dulu' : 'BAYAR SEKARANG'}
            </button>
          </div>
        </div>
      </div>

      {/* ================= MODAL PEMBAYARAN ================= */}
      {showModal && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="bg-indigo-600 p-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-lg">Proses Pembayaran</h3>
              <button onClick={() => setShowModal(false)} className="text-indigo-200 hover:text-white bg-indigo-700/50 rounded-full w-8 h-8 flex items-center justify-center font-bold">X</button>
            </div>
            <div className="p-6">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-5 flex justify-between items-center">
                <span className="font-bold text-slate-600">Total Tagihan</span>
                <span className="font-black text-2xl text-indigo-700">Rp {totalBelanja.toLocaleString('id-ID')}</span>
              </div>
              <div className="mb-4">
                <label className="block text-sm font-bold text-slate-600 mb-2">Metode Pembayaran</label>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => {setMetodeBayar('Tunai'); setUangDiterima('')}} className={`py-3 rounded-xl font-bold transition-all border-2 ${metodeBayar === 'Tunai' ? 'bg-indigo-50 border-indigo-500 text-indigo-700' : 'bg-white border-slate-200 text-slate-500 hover:border-indigo-200'}`}>💵 Tunai</button>
                  <button onClick={() => {setMetodeBayar('QRIS'); setUangDiterima(totalBelanja.toString())}} className={`py-3 rounded-xl font-bold transition-all border-2 ${metodeBayar === 'QRIS' ? 'bg-indigo-50 border-indigo-500 text-indigo-700' : 'bg-white border-slate-200 text-slate-500 hover:border-indigo-200'}`}>📱 QRIS</button>
                </div>
              </div>
              {metodeBayar === 'Tunai' && (
                <div className="mb-5">
                  <label className="block text-sm font-bold text-slate-600 mb-2">Uang Diterima (Rp)</label>
                  <input type="number" value={uangDiterima} onChange={(e) => setUangDiterima(e.target.value)} placeholder="Masukkan nominal..." className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-xl text-slate-800 shadow-inner" />
                  {uangDiterima && (
                    <div className={`mt-3 p-3 rounded-xl flex justify-between items-center ${isUangKurang ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>
                      <span className="font-bold text-sm">Kembalian</span>
                      <span className="font-black text-xl">{isUangKurang ? 'Uang Kurang!' : `Rp ${kembalian.toLocaleString('id-ID')}`}</span>
                    </div>
                  )}
                </div>
              )}
              <button onClick={handleProsesBayar} disabled={isUangKurang || (metodeBayar === 'Tunai' && !uangDiterima)} className={`w-full py-4 rounded-xl font-bold text-lg shadow-md transition-all flex justify-center items-center gap-2 ${(isUangKurang || (metodeBayar === 'Tunai' && !uangDiterima)) ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700 text-white'}`}>
                CETAK STRUK & SIMPAN
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default POS
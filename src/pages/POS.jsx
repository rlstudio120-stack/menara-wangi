import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, writeBatch, increment } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function POS() {
  const navigate = useNavigate()
  
  const userNama = localStorage.getItem('userNama') || 'Kasir'
  
  const [produkList, setProdukList] = useState([])
  const [pelangganList, setPelangganList] = useState([])
  const [pencarian, setPencarian] = useState('')
  const [kategoriAktif, setKategoriAktif] = useState('Semua')

  const [keranjang, setKeranjang] = useState([])
  
  const [showModalBayar, setShowModalBayar] = useState(false)
  const [pelangganAktif, setPelangganAktif] = useState('Pelanggan Umum')
  const [metodeBayar, setMetodeBayar] = useState('Tunai')
  const [uangDiterima, setUangDiterima] = useState('')

  useEffect(() => {
    // Ambil produk yang punya stok di Toko
    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setProdukList(data.filter(p => p.stok_toko > 0))
    })

    const unsubPelanggan = onSnapshot(collection(db, 'pelanggan'), (snapshot) => {
      setPelangganList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    return () => { unsubProduk(); unsubPelanggan() }
  }, [])

  const formatRibuan = (angka) => {
    if (!angka) return '0'
    return parseInt(angka, 10).toLocaleString('id-ID')
  }

  const parseRibuan = (angkaString) => {
    if (!angkaString) return 0
    return parseInt(angkaString.toString().replace(/\./g, ''), 10) || 0
  }

  const tambahKeKeranjang = (produk) => {
    const adaDiKeranjang = keranjang.find(item => item.id === produk.id)
    if (adaDiKeranjang) {
      if (adaDiKeranjang.qty >= produk.stok_toko) {
        return Swal.fire({ toast: true, position: 'top-end', showConfirmButton: false, timer: 1500, icon: 'warning', title: 'Stok Etalase Habis!' })
      }
      setKeranjang(keranjang.map(item => item.id === produk.id ? { ...item, qty: item.qty + 1 } : item))
    } else {
      setKeranjang([...keranjang, { 
        id: produk.id, 
        nama: produk.nama, 
        jual: produk.jual, 
        modal: produk.modal || 0, 
        up: produk.up || 0, // Merekam Harga Up secara rahasia
        stok_toko: produk.stok_toko, 
        qty: 1 
      }])
    }
  }

  const ubahQty = (id, delta) => {
    setKeranjang(keranjang.map(item => {
      if (item.id === id) {
        const newQty = item.qty + delta
        if (newQty > item.stok_toko) {
          Swal.fire({ toast: true, position: 'top-end', showConfirmButton: false, timer: 1500, icon: 'warning', title: 'Stok Maksimal!' })
          return item
        }
        return { ...item, qty: newQty }
      }
      return item
    }).filter(item => item.qty > 0))
  }

  const totalTagihan = keranjang.reduce((sum, item) => sum + (item.jual * item.qty), 0)
  const kembali = parseRibuan(uangDiterima) - totalTagihan

  const handleProsesBayar = async () => {
    if (keranjang.length === 0) return Swal.fire('Kosong!', 'Keranjang masih kosong.', 'warning')
    if (metodeBayar === 'Tunai' && parseRibuan(uangDiterima) < totalTagihan) {
      return Swal.fire('Kurang!', 'Uang yang diterima kurang dari total tagihan.', 'error')
    }

    Swal.fire({ title: 'Memproses Transaksi...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })

    // MENGHITUNG KEUANGAN SECARA RAHASIA (Sesuai Permintaan Owner)
    const totalModal = keranjang.reduce((sum, item) => sum + (item.modal * item.qty), 0)
    const totalUp = keranjang.reduce((sum, item) => sum + (item.up * item.qty), 0)
    const totalOmset = totalTagihan
    
    const labaKotor = totalOmset - totalModal
    const labaBersih = labaKotor - totalUp // Laba Final setelah disisihkan untuk Operasional Toko

    try {
      // 1. Simpan Transaksi Lengkap
      await addDoc(collection(db, 'transaksi'), {
        waktu: new Date().toISOString(),
        tanggal: new Date().toISOString().split('T')[0],
        petugas: userNama,
        pelanggan: pelangganAktif,
        metode: metodeBayar,
        sumber: 'Toko Fisik',
        items: keranjang,
        omset: totalOmset,
        modal: totalModal,
        dana_operasional: totalUp, // Uang simpanan Owner
        laba_kotor: labaKotor,
        laba_bersih: labaBersih,
        laba: labaBersih, // Disimpan sebagai laba untuk kompatibilitas Dashboard
        is_rekapan_shift: false
      })

      // 2. Potong Stok Toko secara massal dengan Batch
      const batch = writeBatch(db)
      keranjang.forEach(item => {
        const ref = doc(db, 'produk', item.id)
        batch.update(ref, { stok_toko: increment(-item.qty) })
      })
      
      // Jika pelanggan terdaftar, tambah poinnya (Asumsi 1 Poin per kelipatan Rp 10.000)
      if (pelangganAktif !== 'Pelanggan Umum') {
        const dPelanggan = pelangganList.find(p => p.nama === pelangganAktif)
        if (dPelanggan) {
          const poinDapat = Math.floor(totalOmset / 10000)
          const pRef = doc(db, 'pelanggan', dPelanggan.id)
          batch.update(pRef, { 
            total_belanja: increment(totalOmset),
            poin: increment(poinDapat)
          })
        }
      }

      await batch.commit()

      Swal.fire({
        icon: 'success',
        title: 'Lunas!',
        text: metodeBayar === 'Tunai' ? `Kembalian: Rp ${formatRibuan(kembali)}` : 'Pembayaran Non-Tunai Berhasil',
        confirmButtonText: 'Transaksi Baru'
      }).then(() => {
        setKeranjang([])
        setShowModalBayar(false)
        setUangDiterima('')
        setPelangganAktif('Pelanggan Umum')
      })

    } catch (error) {
      Swal.fire('Gagal', error.message, 'error')
    }
  }

  const produkTampil = produkList.filter(p => {
    const cocokKategori = kategoriAktif === 'Semua' ? true : p.kategori === kategoriAktif
    const cocokPencarian = p.nama.toLowerCase().includes(pencarian.toLowerCase())
    return cocokKategori && cocokPencarian
  })

  return (
    <div className="h-screen flex flex-col md:flex-row bg-slate-100 font-sans overflow-hidden relative">
      
      {/* KIRI: DAFTAR PRODUK */}
      <div className="flex-1 flex flex-col h-[60vh] md:h-screen border-r border-slate-200 bg-slate-50">
        
        {/* Header Kiri */}
        <div className="bg-slate-900 text-white shadow-md p-4 flex justify-between items-center z-10 shrink-0">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 p-2 rounded-full transition-colors border border-slate-700 shadow-sm">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
            </button>
            <h1 className="text-xl font-bold tracking-wide">Mesin Kasir</h1>
          </div>
          <div className="bg-blue-900/50 text-blue-200 px-4 py-1.5 rounded-full font-bold text-xs border border-blue-800 shadow-sm">
            Toko Fisik
          </div>
        </div>

        {/* Filter & Search */}
        <div className="bg-white border-b border-slate-200 p-3 shrink-0 flex flex-col sm:flex-row gap-3 shadow-sm">
          <div className="flex bg-slate-100 rounded-xl p-1 overflow-x-auto gap-1">
            {['Semua', 'Bibit', 'Botol', 'Produk Jadi'].map(kat => (
              <button 
                key={kat} 
                onClick={() => setKategoriAktif(kat)} 
                className={`px-4 py-2 text-xs font-bold rounded-lg whitespace-nowrap transition-all ${kategoriAktif === kat ? 'bg-blue-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-200'}`}
              >
                {kat}
              </button>
            ))}
          </div>
          <input type="text" placeholder="🔍 Cari barang..." value={pencarian} onChange={e => setPencarian(e.target.value)} className="flex-1 bg-slate-50 border border-slate-200 px-4 py-2 rounded-xl focus:ring-2 focus:ring-blue-500 font-medium text-sm w-full min-w-0" />
        </div>

        {/* Grid Produk */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {produkTampil.length === 0 ? (
              <div className="col-span-full text-center py-10 text-slate-400 font-bold">Produk kosong atau stok habis.</div>
            ) : (
              produkTampil.map(p => (
                <div 
                  key={p.id} 
                  onClick={() => tambahKeKeranjang(p)}
                  className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 hover:border-blue-500 hover:shadow-md transition-all cursor-pointer flex flex-col group select-none relative overflow-hidden"
                >
                  <div className="absolute top-0 right-0 bg-blue-100 text-blue-700 text-[9px] font-black px-2 py-1 rounded-bl-lg">Sisa: {p.stok_toko}</div>
                  <span className={`text-[8px] px-1.5 py-0.5 rounded font-bold uppercase shrink-0 w-max mb-2 ${p.kategori === 'Produk Jadi' ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-500'}`}>{p.kategori}</span>
                  <h3 className="font-extrabold text-slate-800 text-sm leading-tight mb-2 flex-1">{p.nama}</h3>
                  <p className="text-base font-black text-emerald-600 group-hover:scale-105 transition-transform origin-left">Rp {formatRibuan(p.jual)}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* KANAN: KERANJANG BELANJA */}
      <div className="w-full md:w-[380px] lg:w-[450px] bg-white flex flex-col h-[40vh] md:h-screen shrink-0 shadow-[-10px_0_15px_-3px_rgba(0,0,0,0.05)] z-20">
        
        <div className="p-4 bg-slate-50 border-b border-slate-200 shrink-0 flex justify-between items-center">
          <h2 className="font-black text-slate-800 flex items-center gap-2">🛒 Keranjang</h2>
          {keranjang.length > 0 && (
            <button onClick={() => setKeranjang([])} className="text-xs font-bold text-red-500 hover:text-red-700 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg transition-colors border border-red-100">Kosongkan</button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
          {keranjang.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-slate-400">
              <span className="text-6xl mb-4 grayscale opacity-20">🛍️</span>
              <p className="font-bold">Keranjang masih kosong.</p>
              <p className="text-xs">Klik produk di sebelah kiri.</p>
            </div>
          ) : (
            keranjang.map(item => (
              <div key={item.id} className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-2 animate-in fade-in slide-in-from-right-4">
                <div className="flex justify-between items-start">
                  <h4 className="font-bold text-slate-800 text-sm leading-tight pr-2">{item.nama}</h4>
                  <p className="font-black text-emerald-600 text-sm whitespace-nowrap">Rp {formatRibuan(item.jual * item.qty)}</p>
                </div>
                <div className="flex justify-between items-center mt-1">
                  <p className="text-xs font-bold text-slate-400">@ {formatRibuan(item.jual)}</p>
                  <div className="flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200">
                    <button onClick={() => ubahQty(item.id, -1)} className="w-8 h-8 flex items-center justify-center font-black text-slate-600 hover:bg-white hover:shadow-sm rounded-md transition-all">-</button>
                    <span className="w-8 text-center font-black text-sm">{item.qty}</span>
                    <button onClick={() => ubahQty(item.id, 1)} className="w-8 h-8 flex items-center justify-center font-black text-blue-600 hover:bg-white hover:shadow-sm rounded-md transition-all">+</button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Total & Checkout Area */}
        <div className="bg-white border-t-2 border-slate-100 p-4 shrink-0 shadow-[0_-10px_15px_-3px_rgba(0,0,0,0.05)] rounded-t-3xl relative z-30">
          <div className="flex justify-between items-end mb-4">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-widest">Total Tagihan</p>
            <h2 className="text-4xl font-black text-blue-600 leading-none">Rp {formatRibuan(totalTagihan)}</h2>
          </div>
          <button 
            onClick={() => setShowModalBayar(true)}
            disabled={keranjang.length === 0}
            className="w-full bg-gradient-to-r from-blue-600 to-indigo-700 hover:from-blue-700 hover:to-indigo-800 text-white font-bold py-4 md:py-5 rounded-2xl shadow-lg transition-all transform hover:-translate-y-1 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none text-lg md:text-xl flex items-center justify-center gap-2"
          >
            💰 BAYAR SEKARANG
          </button>
        </div>

      </div>

      {/* ================= MODAL PEMBAYARAN ================= */}
      {showModalBayar && (
        <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm flex justify-center items-end md:items-center z-50 md:p-4">
          <div className="bg-white rounded-t-[32px] md:rounded-[32px] shadow-2xl w-full max-w-lg animate-in slide-in-from-bottom-10 md:zoom-in duration-300 overflow-hidden flex flex-col max-h-[90vh]">
            
            <div className="p-6 bg-slate-50 border-b border-slate-200 text-center relative shrink-0">
              <button onClick={() => setShowModalBayar(false)} className="absolute top-6 right-6 bg-slate-200 hover:bg-slate-300 text-slate-600 rounded-full w-8 h-8 font-bold flex items-center justify-center transition-colors">X</button>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-1">Total Tagihan</p>
              <h2 className="text-5xl font-black text-blue-600 tracking-tighter">Rp {formatRibuan(totalTagihan)}</h2>
            </div>
            
            <div className="p-6 space-y-6 overflow-y-auto">
              
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-2 uppercase tracking-wider">Identitas Pembeli</label>
                <select 
                  value={pelangganAktif} 
                  onChange={e => setPelangganAktif(e.target.value)}
                  className="w-full bg-white border border-slate-300 p-4 rounded-xl font-bold text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none shadow-sm appearance-none"
                >
                  <option value="Pelanggan Umum">Pelanggan Umum (Tanpa Nama)</option>
                  {pelangganList.map(p => (
                    <option key={p.id} value={p.nama}>{p.nama} - {p.no_hp || 'No HP Kosong'}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-2 uppercase tracking-wider">Metode Pembayaran</label>
                <div className="grid grid-cols-3 gap-2">
                  {['Tunai', 'QRIS', 'Transfer'].map(metode => (
                    <button 
                      key={metode}
                      onClick={() => {
                        setMetodeBayar(metode)
                        if (metode !== 'Tunai') setUangDiterima(formatRibuan(totalTagihan))
                        else setUangDiterima('')
                      }}
                      className={`py-3 rounded-xl font-bold text-sm transition-all border ${metodeBayar === metode ? 'bg-blue-600 text-white border-blue-600 shadow-md transform scale-105' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
                    >
                      {metode}
                    </button>
                  ))}
                </div>
              </div>

              {metodeBayar === 'Tunai' && (
                <div className="animate-in fade-in slide-in-from-top-2">
                  <label className="block text-xs font-bold text-slate-600 mb-2 uppercase tracking-wider">Uang Diterima (Rp)</label>
                  <input 
                    type="text" 
                    inputMode="numeric"
                    value={uangDiterima} 
                    onChange={e => setUangDiterima(formatRibuan(e.target.value))}
                    placeholder="Contoh: 50.000" 
                    className="w-full bg-slate-50 border-2 border-slate-200 p-4 rounded-xl font-black text-3xl text-center text-slate-800 focus:border-blue-500 outline-none transition-colors"
                  />
                  
                  {/* Kalkulator Cepat */}
                  <div className="grid grid-cols-4 gap-2 mt-3">
                    {[50000, 100000, 150000, 200000].map(nom => (
                      <button 
                        key={nom} 
                        onClick={() => setUangDiterima(formatRibuan(nom))}
                        className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 rounded-lg text-xs transition-colors"
                      >
                        {nom / 1000}k
                      </button>
                    ))}
                  </div>

                  {parseRibuan(uangDiterima) >= totalTagihan && (
                    <div className="mt-4 bg-emerald-50 border border-emerald-200 p-4 rounded-xl text-center animate-in zoom-in duration-200">
                      <p className="text-xs font-bold text-emerald-600 uppercase mb-1">Uang Kembalian</p>
                      <p className="text-3xl font-black text-emerald-600">Rp {formatRibuan(kembali)}</p>
                    </div>
                  )}
                </div>
              )}

              <button 
                onClick={handleProsesBayar} 
                className="w-full bg-slate-900 hover:bg-black text-white py-5 rounded-xl font-bold shadow-xl transition-all text-lg"
              >
                PROSES TRANSAKSI
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

export default POS
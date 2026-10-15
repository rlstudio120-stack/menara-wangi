import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, updateDoc, getDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function POS() {
  const navigate = useNavigate()
  
  // ================= 1. STATE DATA UTAMA =================
  const [produkList, setProdukList] = useState([])
  const [pelangganList, setPelangganList] = useState([])
  const [nominalPerPoin, setNominalPerPoin] = useState(50000) 
  
  // STATE PENGATURAN TOKO (Untuk Struk)
  const [pengaturanToko, setPengaturanToko] = useState({
    nama_toko: 'Hisyam Parfum',
    no_wa: '',
    ukuran_kertas: '58mm'
  })
  
  const [kategoriAktif, setKategoriAktif] = useState('Semua')
  const [pencarianProduk, setPencarianProduk] = useState('')
  const [pencarianPelanggan, setPencarianPelanggan] = useState('')

  const [keranjang, setKeranjang] = useState([])
  const [pelangganTerpilih, setPelangganTerpilih] = useState(null)
  const [diskonManual, setDiskonManual] = useState('')
  const [poinDipakai, setPoinDipakai] = useState('')
  
  const [holdBills, setHoldBills] = useState([])

  const [showModalBayar, setShowModalBayar] = useState(false)
  const [showModalPelanggan, setShowModalPelanggan] = useState(false)
  const [showModalHold, setShowModalHold] = useState(false)
  
  const [metodeBayar, setMetodeBayar] = useState('Tunai')
  const [uangDiterima, setUangDiterima] = useState('')

  const [mobileView, setMobileView] = useState('produk')

  // ================= 2. BACA DATA FIREBASE =================
  useEffect(() => {
    const fetchPengaturan = async () => {
      const docPoin = await getDoc(doc(db, 'pengaturan', 'poin'))
      if (docPoin.exists() && docPoin.data().nominal_per_poin) {
        setNominalPerPoin(docPoin.data().nominal_per_poin)
      }
      
      const docToko = await getDoc(doc(db, 'pengaturan', 'toko'))
      if (docToko.exists()) {
        setPengaturanToko({
          nama_toko: docToko.data().nama_toko || 'Hisyam Parfum',
          no_wa: docToko.data().no_wa || '',
          ukuran_kertas: docToko.data().ukuran_kertas || '58mm'
        })
      }
    }
    fetchPengaturan()

    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      const semuaProduk = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setProdukList(semuaProduk.filter(p => p.kategori !== 'Produk Jadi'))
    })
    
    const unsubPelanggan = onSnapshot(collection(db, 'pelanggan'), (snapshot) => {
      setPelangganList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })
    
    return () => { unsubProduk(); unsubPelanggan() }
  }, [])

  // ================= 3. RUMUS & KALKULASI =================
  const formatRibuan = (angka) => {
    if (!angka) return ''
    const raw = angka.toString().replace(/\D/g, '')
    return raw ? parseInt(raw, 10).toLocaleString('id-ID') : ''
  }

  const parseRibuan = (angkaString) => {
    if (!angkaString) return 0
    return parseInt(angkaString.toString().replace(/\./g, ''), 10) || 0
  }

  const subTotal = keranjang.reduce((total, item) => total + (item.jual * (Number(item.qty) || 0)), 0)
  const totalModal = keranjang.reduce((total, item) => total + (item.modal * (Number(item.qty) || 0)), 0)
  const nominalDiskon = parseRibuan(diskonManual)
  const nominalPoin = parseRibuan(poinDipakai)
  const grandTotal = subTotal - nominalDiskon - nominalPoin
  const labaBersih = grandTotal - totalModal

  // ================= 4. LOGIKA KERANJANG =================
  const tambahKeKeranjang = (produk) => {
    if (!produk.stok_toko || produk.stok_toko <= 0) {
      return Swal.fire({ icon: 'error', title: 'Stok Habis!', text: 'Stok di etalase toko kosong.' })
    }

    const ada = keranjang.find(item => item.id === produk.id)
    if (ada) {
      if (ada.qty + 1 > produk.stok_toko) return Swal.fire({ icon: 'warning', title: 'Limit Stok', text: 'Melebihi sisa stok Toko.' })
      setKeranjang(keranjang.map(item => item.id === produk.id ? { ...item, qty: Number(item.qty) + (produk.kategori === 'Botol' ? 1 : 10) } : item))
    } else {
      setKeranjang([...keranjang, { ...produk, qty: produk.kategori === 'Botol' ? 1 : 10 }])
    }
    
    const Toast = Swal.mixin({ toast: true, position: 'top-end', showConfirmButton: false, timer: 1000 })
    Toast.fire({ icon: 'success', title: `${produk.nama} ditambahkan` })
  }

  const hapusItem = (id) => setKeranjang(keranjang.filter(item => item.id !== id))
  
  const ubahQtyItem = (id, newQty) => {
    const qtyInt = parseInt(newQty)
    const itemTarget = keranjang.find(i => i.id === id)
    if (qtyInt > itemTarget.stok_toko) {
      Swal.fire({ icon: 'warning', title: 'Limit Stok', text: `Stok toko tersisa ${itemTarget.stok_toko}.` })
      return
    }
    setKeranjang(keranjang.map(item => item.id === id ? { ...item, qty: newQty === '' ? '' : qtyInt } : item))
  }

  const prosesKlikBayar = () => {
    const totalCairan = keranjang
      .filter(item => item.kategori === 'Bibit' || item.kategori === 'Campuran')
      .reduce((sum, item) => sum + (Number(item.qty) || 0), 0)

    const itemBotol = keranjang.filter(item => item.kategori === 'Botol')
    let totalKapasitasBotol = 0
    let botolTerdeteksi = itemBotol.length > 0
    let semuaKapasitasDikenali = true

    itemBotol.forEach(botol => {
      const match = botol.nama.match(/(\d+)\s*ml/i)
      if (match) {
        totalKapasitasBotol += parseInt(match[1]) * Number(botol.qty)
      } else {
        semuaKapasitasDikenali = false
      }
    })

    if (botolTerdeteksi && semuaKapasitasDikenali && totalCairan > totalKapasitasBotol) {
      Swal.fire({
        title: 'Kapasitas Luber! ⚠️',
        html: `Racikan: <b>${totalCairan} ml</b><br/>Kapasitas Botol: <b>${totalKapasitasBotol} ml</b><br/><br/><span style="color:red">Cairan melebihi kapasitas botol!</span>`,
        icon: 'error', 
        showCancelButton: true,
        confirmButtonColor: '#d33',
        cancelButtonColor: '#4f46e5',
        confirmButtonText: 'Tetap Paksa Bayar',
        cancelButtonText: 'Kembali Edit'
      }).then((result) => {
        if (result.isConfirmed) setShowModalBayar(true)
      })
      return 
    }
    setShowModalBayar(true)
  }

  const simpanHoldBill = () => {
    if (keranjang.length === 0) return
    const waktu = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    setHoldBills([...holdBills, {
      id: Date.now(),
      waktu,
      nama: pelangganTerpilih ? pelangganTerpilih.nama : 'Tamu Umum',
      items: keranjang,
      pelanggan: pelangganTerpilih
    }])
    setKeranjang([])
    setPelangganTerpilih(null)
    setDiskonManual('')
    setPoinDipakai('')
    Swal.fire({ icon: 'success', title: 'Disimpan!', text: 'Bill ditahan di memori.', timer: 1500, showConfirmButton: false })
  }

  const bukaHoldBill = (bill) => {
    setKeranjang(bill.items)
    setPelangganTerpilih(bill.pelanggan)
    setHoldBills(holdBills.filter(b => b.id !== bill.id))
    setShowModalHold(false)
    setMobileView('keranjang') 
  }

  const nominalDiterima = parseRibuan(uangDiterima)
  const isUangKurang = metodeBayar === 'Tunai' && nominalDiterima < grandTotal
  
  // ================= 5. FUNGSI CETAK STRUK THERMAL =================
  const cetakStruk = (dataTrx) => {
    // 58mm biasanya memiliki area cetak sekitar 48mm, 80mm sekitar 72mm
    const maxWidth = pengaturanToko.ukuran_kertas === '80mm' ? '76mm' : '48mm'
    const fontSize = pengaturanToko.ukuran_kertas === '80mm' ? '14px' : '11px'
    
    const printWindow = window.open('', 'PRINT', 'height=600,width=400')
    
    // Desain Khusus Printer Thermal Kertas Roll (Hitam Putih Murni)
    const htmlContent = `
      <html>
        <head>
          <title>Struk - ${pengaturanToko.nama_toko}</title>
          <style>
            @page { margin: 0; size: auto; }
            body { 
              font-family: 'Courier New', Courier, monospace; 
              width: ${maxWidth}; 
              margin: 0; 
              padding: 0 5px; 
              font-size: ${fontSize};
              color: #000;
              line-height: 1.2;
            }
            h2 { text-align: center; margin: 5px 0; font-size: ${pengaturanToko.ukuran_kertas === '80mm' ? '18px' : '14px'}; text-transform: uppercase;}
            p { margin: 2px 0; }
            .center { text-align: center; }
            .divider { border-bottom: 1px dashed #000; margin: 5px 0; }
            .flex { display: flex; justify-content: space-between; }
            .bold { font-weight: bold; }
            .item-name { margin-bottom: 2px; }
          </style>
        </head>
        <body>
          <h2>${pengaturanToko.nama_toko}</h2>
          ${pengaturanToko.no_wa ? `<p class="center">WA: ${pengaturanToko.no_wa}</p>` : ''}
          <div class="divider"></div>
          <p>Tgl : ${dataTrx.tanggal}</p>
          <p>Kasir: Kasir Utama</p>
          <p>Plg  : ${dataTrx.pelanggan}</p>
          <div class="divider"></div>
          
          ${dataTrx.items.map(item => `
            <div>
              <p class="item-name">${item.nama}</p>
              <div class="flex">
                <span>${item.qty} x${item.jual.toLocaleString('id-ID')}</span>
                <span>${(item.qty * item.jual).toLocaleString('id-ID')}</span>
              </div>
            </div>
          `).join('')}
          
          <div class="divider"></div>
          <div class="flex"><span>Subtotal:</span><span>${dataTrx.subTotal.toLocaleString('id-ID')}</span></div>
          ${dataTrx.diskon > 0 ? `<div class="flex"><span>Diskon:</span><span>-${dataTrx.diskon.toLocaleString('id-ID')}</span></div>` : ''}
          ${dataTrx.poinDipakai > 0 ? `<div class="flex"><span>Poin Pakai:</span><span>-${dataTrx.poinDipakai.toLocaleString('id-ID')}</span></div>` : ''}
          
          <div class="divider"></div>
          <div class="flex bold"><span>TOTAL:</span><span>${dataTrx.grandTotal.toLocaleString('id-ID')}</span></div>
          <div class="flex"><span>Bayar (${dataTrx.metode}):</span><span>${dataTrx.uangDiterima.toLocaleString('id-ID')}</span></div>
          ${dataTrx.metode === 'Tunai' ? `<div class="flex"><span>Kembali:</span><span>${dataTrx.kembalian.toLocaleString('id-ID')}</span></div>` : ''}
          
          <div class="divider"></div>
          <p class="center mt-2">Terima Kasih</p>
          <p class="center">Barang yang sudah dibeli tidak dapat ditukar.</p>
          <br/><br/><br/><br/><br/>
        </body>
      </html>
    `
    
    printWindow.document.write(htmlContent)
    printWindow.document.close()
    printWindow.focus()
    
    // Beri waktu 0.25 detik agar CSS dimuat browser sebelum jendela print muncul
    setTimeout(() => {
      printWindow.print()
      printWindow.close()
    }, 250)
  }

  const handleProsesBayar = async () => {
    if (isUangKurang) return
    Swal.showLoading()

    try {
      // 1. Catat ke Database
      const waktuTrx = new Date()
      await addDoc(collection(db, 'transaksi'), {
        tanggal: waktuTrx.toISOString(),
        sumber: 'Toko (Kasir)',
        petugas: 'Kasir',
        metode: metodeBayar,
        omset: grandTotal,
        laba: labaBersih,
        diskon: nominalDiskon,
        poin_dipakai: nominalPoin,
        pelanggan: pelangganTerpilih ? pelangganTerpilih.nama : 'Umum',
        items: keranjang
      })

      // 2. Potong Stok
      for (const item of keranjang) {
        const produkRef = doc(db, 'produk', item.id)
        await updateDoc(produkRef, { stok_toko: item.stok_toko - item.qty })
      }

      // 3. Tambah Poin Pelanggan
      if (pelangganTerpilih) {
        const pelangganRef = doc(db, 'pelanggan', pelangganTerpilih.id)
        const totalBelanjaLama = pelangganTerpilih.total_belanja || 0
        const totalBelanjaBaru = totalBelanjaLama + grandTotal
        const poinHadiah = Math.floor(grandTotal / nominalPerPoin) 
        const poinAkhir = pelangganTerpilih.poin - nominalPoin + poinHadiah
        
        await updateDoc(pelangganRef, { 
          poin: poinAkhir,
          total_belanja: totalBelanjaBaru 
        })
      }

      // 4. SIAPKAN DATA UNTUK STRUK LALU CETAK!
      const dataTrxStruk = {
        tanggal: waktuTrx.toLocaleString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
        pelanggan: pelangganTerpilih ? pelangganTerpilih.nama : 'Umum',
        items: [...keranjang],
        subTotal,
        diskon: nominalDiskon,
        poinDipakai: nominalPoin,
        grandTotal,
        metode: metodeBayar,
        uangDiterima: nominalDiterima || grandTotal,
        kembalian: nominalDiterima ? nominalDiterima - grandTotal : 0
      }
      
      // PANGGIL FUNGSI CETAK!
      cetakStruk(dataTrxStruk)

      Swal.fire({ icon: 'success', title: 'Transaksi Berhasil!', text: 'Struk sedang dicetak...' })
      
      // 5. Bersihkan Layar Kasir
      setKeranjang([])
      setPelangganTerpilih(null)
      setDiskonManual('')
      setPoinDipakai('')
      setShowModalBayar(false)
      setUangDiterima('')
      setMobileView('produk') 

    } catch (error) { 
      Swal.fire({ icon: 'error', title: 'Gagal', text: error.message }) 
    }
  }

  const produkTampil = produkList.filter(p => {
    const cocokKategori = kategoriAktif === 'Semua' ? true : p.kategori === kategoriAktif
    const cocokCari = p.nama.toLowerCase().includes(pencarianProduk.toLowerCase())
    return cocokKategori && cocokCari
  })
  
  const pelangganTampil = pelangganList.filter(p => p.nama.toLowerCase().includes(pencarianPelanggan.toLowerCase()) || p.no_hp.includes(pencarianPelanggan))

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative overflow-hidden">
      
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full transition-colors shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide hidden sm:block">Mesin Kasir V2</h1>
        </div>
        <button onClick={() => setShowModalHold(true)} className="bg-amber-100 text-amber-700 hover:bg-amber-200 px-4 py-1.5 rounded-full font-bold text-sm border border-amber-200 transition-colors flex items-center gap-2">
          <span>Hold Bill</span>
          {holdBills.length > 0 && <span className="bg-amber-500 text-white px-2 py-0.5 rounded-full text-xs shadow-sm">{holdBills.length}</span>}
        </button>
      </div>

      <div className="md:hidden flex bg-white p-2 border-b border-slate-200 gap-2 flex-shrink-0 z-10">
        <button 
          onClick={() => setMobileView('produk')} 
          className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm ${mobileView === 'produk' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}
        >
          🛍️ Menu Produk
        </button>
        <button 
          onClick={() => setMobileView('keranjang')} 
          className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition-all relative shadow-sm ${mobileView === 'keranjang' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'}`}
        >
          🛒 Keranjang
          {keranjang.length > 0 && (
            <span className="absolute -top-2 -right-2 bg-red-500 text-white text-[10px] px-2 py-1 rounded-full shadow-md animate-bounce">
              {keranjang.length}
            </span>
          )}
        </button>
      </div>

      <div className="flex-1 overflow-hidden flex flex-col md:flex-row p-2 gap-2">
        
        {/* ================= KOLOM KIRI: PRODUK ================= */}
        <div className={`w-full md:w-8/12 h-full flex-col bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden ${mobileView === 'produk' ? 'flex' : 'hidden md:flex'}`}>
          
          <div className="p-2 border-b border-slate-100 bg-slate-50 flex flex-col sm:flex-row gap-2 flex-shrink-0">
            <div className="flex bg-white rounded-lg shadow-sm border border-slate-200 overflow-hidden">
              {['Semua', 'Bibit', 'Botol', 'Campuran'].map(kat => (
                <button key={kat} onClick={() => setKategoriAktif(kat)} className={`px-3 py-2 text-xs font-bold flex-1 transition-colors ${kategoriAktif === kat ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                  {kat}
                </button>
              ))}
            </div>
            <input type="text" placeholder="🔍 Cari parfum..." value={pencarianProduk} onChange={e => setPencarianProduk(e.target.value)} className="flex-1 bg-white border border-slate-200 px-3 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-medium shadow-sm" />
          </div>
          
          <div className="flex-1 p-3 overflow-y-auto bg-slate-50/50">
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {produkTampil.map(produk => {
                let tema = { border: 'hover:border-indigo-400', badge: 'bg-indigo-100 text-indigo-700', icon: '✨' }
                if (produk.kategori === 'Bibit') {
                  tema = { border: 'hover:border-amber-400', badge: 'bg-amber-100 text-amber-700 border-amber-200', icon: '💧' }
                } else if (produk.kategori === 'Botol') {
                  tema = { border: 'hover:border-blue-400', badge: 'bg-blue-100 text-blue-700 border-blue-200', icon: '🧪' }
                } else if (produk.kategori === 'Campuran') {
                  tema = { border: 'hover:border-emerald-400', badge: 'bg-emerald-100 text-emerald-700 border-emerald-200', icon: '🍃' }
                }
                const isHabis = produk.stok_toko <= 0;
                
                return (
                  <div 
                    key={produk.id} 
                    onClick={() => !isHabis && tambahKeKeranjang(produk)} 
                    className={`relative bg-white rounded-xl p-2.5 cursor-pointer transition-all duration-300 flex flex-col justify-between border-2 border-transparent shadow-[0_2px_8px_-3px_rgba(0,0,0,0.05)]
                      ${isHabis ? 'opacity-50 grayscale cursor-not-allowed border-slate-200' : `hover:shadow-md hover:-translate-y-1 ${tema.border}`}`}
                  >
                    <div className="flex justify-between items-start mb-2">
                      <span className={`text-[9px] px-2 py-0.5 rounded font-bold uppercase tracking-wider border ${tema.badge}`}>
                        {tema.icon} {produk.kategori}
                      </span>
                    </div>
                    <div>
                      <h3 className="font-extrabold text-slate-800 text-xs leading-snug mb-1 line-clamp-2">{produk.nama}</h3>
                      <p className="text-indigo-600 font-black text-sm">Rp {produk.jual?.toLocaleString('id-ID')}</p>
                    </div>
                    <div className="mt-2 pt-2 border-t border-slate-100 flex justify-between items-center">
                      <span className="text-[10px] font-bold text-slate-500">Stok Toko</span>
                      <span className={`text-xs font-black px-1.5 py-0.5 rounded ${produk.stok_toko < 100 ? 'bg-red-100 text-red-600 animate-pulse' : 'bg-slate-100 text-slate-700'}`}>
                        {produk.stok_toko || 0} <span className="text-[9px] font-bold">{produk.kategori === 'Botol' ? 'pcs' : 'ml'}</span>
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* ================= KOLOM KANAN: KERANJANG ================= */}
        <div className={`w-full md:w-4/12 h-full flex-col bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden ${mobileView === 'keranjang' ? 'flex' : 'hidden md:flex'}`}>
          
          <div className="bg-indigo-50 p-3 border-b border-indigo-100 flex flex-col gap-2 flex-shrink-0">
            <div className="flex justify-between items-center">
              <h2 className="font-bold text-indigo-900 text-sm">Nota Transaksi</h2>
              <span className="bg-indigo-600 text-white text-[10px] font-bold px-2 py-1 rounded-lg">{keranjang.length} Item</span>
            </div>
            <button onClick={() => setShowModalPelanggan(true)} className={`w-full py-2 px-3 rounded-lg border-2 border-dashed font-bold text-xs flex justify-between items-center transition-all ${pelangganTerpilih ? 'bg-emerald-50 border-emerald-400 text-emerald-700' : 'bg-white border-indigo-300 text-indigo-600 hover:bg-indigo-100'}`}>
              <span>{pelangganTerpilih ? `👥 ${pelangganTerpilih.nama}` : '+ Pilih Pelanggan Member'}</span>
              {pelangganTerpilih && <span className="bg-emerald-600 text-white text-[9px] px-2 py-0.5 rounded-full">{pelangganTerpilih.poin} Poin</span>}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2 bg-slate-50 space-y-2">
            {keranjang.length === 0 ? (
              <div className="h-full flex flex-col justify-center items-center text-slate-400"><p className="text-sm font-bold">Keranjang kosong</p></div>
            ) : (
              keranjang.map(item => (
                <div key={item.id} className="bg-white p-2.5 rounded-xl border border-slate-200 flex flex-col gap-2 shadow-sm">
                  <div className="flex justify-between items-start">
                    <div className="flex-1 pr-2">
                      <h4 className="text-xs font-bold text-slate-800 line-clamp-1">{item.nama}</h4>
                      <p className="text-[10px] text-slate-500">Rp {item.jual?.toLocaleString('id-ID')} / {item.kategori === 'Botol' ? 'pcs' : 'ml'}</p>
                    </div>
                    <button onClick={() => hapusItem(item.id)} className="text-red-400 hover:text-red-600 font-bold px-2 py-1 bg-red-50 rounded-md text-[10px]">Hapus</button>
                  </div>
                  <div className="flex justify-between items-center bg-slate-50 p-1.5 rounded-lg border border-slate-100">
                    <div className="flex items-center gap-1.5">
                      <input type="text" inputMode="numeric" value={item.qty} onChange={(e) => ubahQtyItem(item.id, e.target.value)} className="w-12 text-center bg-white border border-slate-300 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 rounded-md text-xs font-bold py-1 outline-none" min="1" />
                      <span className="text-[10px] font-bold text-slate-500">{item.kategori === 'Botol' ? 'pcs' : 'ml'}</span>
                    </div>
                    <p className="text-xs font-extrabold text-indigo-700 whitespace-nowrap">Rp {(item.jual * (Number(item.qty) || 0)).toLocaleString('id-ID')}</p>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="bg-white p-3 border-t border-slate-200 shadow-[0_-10px_15px_-3px_rgba(0,0,0,0.05)] flex-shrink-0">
            
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-bold text-slate-500">Subtotal</span>
              <span className="text-xs font-bold text-slate-800">Rp {subTotal.toLocaleString('id-ID')}</span>
            </div>
            
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs font-bold text-red-500 w-16">Diskon</span>
              <input type="text" inputMode="numeric" value={diskonManual} onChange={e => setDiskonManual(formatRibuan(e.target.value))} placeholder="Rp" className="flex-1 bg-red-50 text-red-600 border border-red-200 px-2 py-1 rounded-md text-xs font-bold text-right outline-none focus:border-red-400" />
            </div>

            {pelangganTerpilih && pelangganTerpilih.poin > 0 && (
              <div className="flex items-center gap-2 mb-2 pb-2 border-b border-slate-100">
                <span className="text-xs font-bold text-amber-500 w-16">Poin Pakai</span>
                <input type="text" inputMode="numeric" value={poinDipakai} onChange={e => {
                    const val = parseRibuan(e.target.value)
                    if (val > pelangganTerpilih.poin) return Swal.fire({ icon: 'warning', title: 'Poin Kurang', text: 'Maksimal: ' + pelangganTerpilih.poin })
                    setPoinDipakai(formatRibuan(val))
                  }} placeholder={`Max: ${pelangganTerpilih.poin}`} className="flex-1 bg-amber-50 text-amber-700 border border-amber-200 px-2 py-1 rounded-md text-xs font-bold text-right outline-none focus:border-amber-400" />
              </div>
            )}

            <div className="flex justify-between items-end mb-3 pt-1">
              <span className="text-slate-800 font-extrabold text-sm">TOTAL</span>
              <span className="text-indigo-700 font-black text-xl whitespace-nowrap">Rp {grandTotal > 0 ? grandTotal.toLocaleString('id-ID') : 0}</span>
            </div>
            
            <div className="flex gap-2">
              <button onClick={simpanHoldBill} disabled={keranjang.length === 0} className="w-1/3 py-2.5 rounded-xl font-bold text-xs bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-300 disabled:opacity-50">Hold</button>
              <button onClick={prosesKlikBayar} disabled={keranjang.length === 0 || grandTotal < 0} className="w-2/3 py-2.5 rounded-xl font-bold text-sm text-white shadow-lg bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 disabled:opacity-50">BAYAR</button>
            </div>
          </div>
        </div>
      </div>

      {/* ================= MODAL PEMBAYARAN ================= */}
      {showModalBayar && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="bg-indigo-600 p-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-lg">Proses Pembayaran</h3>
              <button onClick={() => setShowModalBayar(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            <div className="p-6">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-5 text-center shadow-inner">
                <span className="font-bold text-slate-500 text-sm block mb-1">TOTAL TAGIHAN</span>
                <span className="font-black text-4xl text-indigo-700">Rp {grandTotal > 0 ? grandTotal.toLocaleString('id-ID') : 0}</span>
              </div>
              <div className="mb-4">
                <label className="block text-sm font-bold text-slate-600 mb-2">Metode Pembayaran</label>
                <div className="grid grid-cols-3 gap-2">
                  <button onClick={() => {setMetodeBayar('Tunai'); setUangDiterima('')}} className={`py-2 rounded-xl font-bold text-sm transition-all border-2 ${metodeBayar === 'Tunai' ? 'bg-indigo-50 border-indigo-500 text-indigo-700' : 'bg-white border-slate-200 text-slate-500'}`}>💵 Tunai</button>
                  <button onClick={() => {setMetodeBayar('QRIS'); setUangDiterima(formatRibuan(grandTotal))}} className={`py-2 rounded-xl font-bold text-sm transition-all border-2 ${metodeBayar === 'QRIS' ? 'bg-indigo-50 border-indigo-500 text-indigo-700' : 'bg-white border-slate-200 text-slate-500'}`}>📱 QRIS</button>
                  <button onClick={() => {setMetodeBayar('Transfer'); setUangDiterima(formatRibuan(grandTotal))}} className={`py-2 rounded-xl font-bold text-sm transition-all border-2 ${metodeBayar === 'Transfer' ? 'bg-indigo-50 border-indigo-500 text-indigo-700' : 'bg-white border-slate-200 text-slate-500'}`}>💳 Transfer</button>
                </div>
              </div>
              {metodeBayar === 'Tunai' && (
                <div className="mb-5 animate-in fade-in duration-300">
                  <label className="block text-sm font-bold text-slate-600 mb-2">Uang Diterima (Rp)</label>
                  <input type="text" inputMode="numeric" value={uangDiterima} onChange={(e) => setUangDiterima(formatRibuan(e.target.value))} placeholder="Nominal tunai..." className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-2xl text-slate-800 text-center shadow-inner" />
                  
                  {uangDiterima && (
                    <div className={`mt-3 p-3 rounded-xl flex justify-between items-center ${isUangKurang ? 'bg-red-50 text-red-700 border-red-200 border' : 'bg-emerald-50 text-emerald-700 border-emerald-200 border'}`}>
                      <span className="font-bold text-sm">Kembalian</span>
                      <span className="font-black text-xl">{isUangKurang ? 'Uang Kurang!' : `Rp ${(nominalDiterima - grandTotal).toLocaleString('id-ID')}`}</span>
                    </div>
                  )}
                </div>
              )}
              <button onClick={handleProsesBayar} disabled={isUangKurang || (metodeBayar === 'Tunai' && !uangDiterima)} className={`w-full py-4 rounded-xl font-bold text-lg shadow-md transition-all mt-2 ${(isUangKurang || (metodeBayar === 'Tunai' && !uangDiterima)) ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700 text-white'}`}>
                🖨️ CETAK STRUK & SIMPAN
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL HOLD & PELANGGAN ================= */}
      {showModalHold && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[80vh]">
            <div className="bg-amber-500 p-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-lg">Daftar Hold Bill</h3>
              <button onClick={() => setShowModalHold(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            <div className="p-4 overflow-y-auto space-y-3">
              {holdBills.length === 0 ? (
                <p className="text-center text-slate-400 font-bold py-10">Tidak ada bill tertahan.</p>
              ) : (
                holdBills.map((bill) => (
                  <div key={bill.id} className="bg-slate-50 border border-slate-200 p-4 rounded-xl flex justify-between items-center">
                    <div>
                      <h4 className="font-bold text-slate-800">{bill.nama}</h4>
                      <p className="text-xs text-slate-500">Pkl {bill.waktu} • {bill.items.length} Item</p>
                    </div>
                    <button onClick={() => bukaHoldBill(bill)} className="bg-amber-100 text-amber-700 font-bold px-4 py-2 rounded-lg hover:bg-amber-200">Buka</button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {showModalPelanggan && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden flex flex-col h-[80vh]">
            <div className="bg-indigo-600 p-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-lg">Pilih Pelanggan</h3>
              <button onClick={() => setShowModalPelanggan(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            <div className="p-4 border-b">
              <input type="text" value={pencarianPelanggan} onChange={e => setPencarianPelanggan(e.target.value)} placeholder="Cari nama / no HP..." className="w-full bg-slate-100 border-none p-3 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium" />
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              <div onClick={() => { setPelangganTerpilih(null); setShowModalPelanggan(false); }} className="bg-slate-50 p-3 rounded-xl border border-slate-200 cursor-pointer hover:border-indigo-400 text-center font-bold text-slate-500">
                Kosongkan (Tamu Umum)
              </div>
              {pelangganTampil.map(p => (
                <div key={p.id} onClick={() => { setPelangganTerpilih(p); setShowModalPelanggan(false); }} className="bg-white p-3 rounded-xl border border-slate-200 cursor-pointer hover:border-indigo-500 hover:bg-indigo-50 transition-colors flex justify-between items-center">
                  <div>
                    <h4 className="font-bold text-slate-800">{p.nama}</h4>
                    <p className="text-xs text-slate-500">{p.no_hp}</p>
                  </div>
                  <span className="bg-amber-100 text-amber-700 px-2 py-1 rounded-md text-xs font-bold">{p.poin} Poin</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

export default POS
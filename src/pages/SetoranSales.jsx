import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, doc, updateDoc, addDoc } from 'firebase/firestore'
import { db, auth } from '../firebase'
import Swal from 'sweetalert2'

function SetoranSales() {
  const navigate = useNavigate()
  
  const [salesList, setSalesList] = useState([])
  const [produkJadi, setProdukJadi] = useState([])
  const [transaksiHariIni, setTransaksiHariIni] = useState([])

  const userAktif = auth.currentUser ? (auth.currentUser.displayName || auth.currentUser.email.split('@')[0]) : 'Owner'

  useEffect(() => {
    // 1. Ambil daftar Sales (Termasuk Owner jika bawa barang)
    const unsubSales = onSnapshot(collection(db, 'sales'), (snapshot) => {
      const dataSales = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setSalesList([{ id: 'owner', nama: localStorage.getItem('userNama') || 'Owner' }, ...dataSales])
    })

    // 2. Ambil data produk untuk melihat stok tas masing-masing
    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      const semua = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setProdukJadi(semua.filter(p => p.kategori === 'Produk Jadi'))
    })

    // 3. Ambil transaksi HARI INI saja
    const hariIni = new Date().toISOString().split('T')[0] // Format: YYYY-MM-DD
    const unsubTrx = onSnapshot(collection(db, 'transaksi'), (snapshot) => {
      const trx = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      const trxFilter = trx.filter(t => t.tanggal.startsWith(hariIni) && t.sumber === 'Kanvas (Lapangan)')
      setTransaksiHariIni(trxFilter)
    })

    return () => { unsubSales(); unsubProduk(); unsubTrx() }
  }, [userAktif])

  // ================= PERBAIKAN: HELPER MENDAPATKAN STOK (CASE INSENSITIVE) =================
  const getStokPribadi = (produk, namaSales) => {
    if (!produk || !produk.stok_sales_detail || !namaSales) return 0
    const keyYangCocok = Object.keys(produk.stok_sales_detail).find(k => k.trim().toLowerCase() === namaSales.trim().toLowerCase())
    return keyYangCocok ? produk.stok_sales_detail[keyYangCocok] : 0
  }

  // ================= FUNGSI TARIK STOK KE GUDANG =================
  const handleTarikStok = async (namaSales) => {
    // Cari barang apa saja yang dibawa oleh Sales ini
    const barangBawaan = produkJadi.filter(p => getStokPribadi(p, namaSales) > 0)
    
    if (barangBawaan.length === 0) return Swal.fire('Tas Kosong', `${namaSales} tidak membawa barang apapun.`, 'info')

    const konfirmasi = await Swal.fire({
      title: 'Tarik Sisa Stok?',
      text: `Semua sisa barang di tas/box ${namaSales} akan dikembalikan ke Gudang Utama.`,
      icon: 'warning', showCancelButton: true, confirmButtonText: 'Ya, Tarik Sekarang!',
      confirmButtonColor: '#4f46e5'
    })

    if (konfirmasi.isConfirmed) {
      Swal.showLoading()
      try {
        let totalDitarik = 0
        for (const produk of barangBawaan) {
          // Cari key yang benar dari database dengan ignore case
          const keyYangCocok = Object.keys(produk.stok_sales_detail).find(k => k.trim().toLowerCase() === namaSales.trim().toLowerCase())
          const qtyDiTas = produk.stok_sales_detail[keyYangCocok]
          const produkRef = doc(db, 'produk', produk.id)
          
          await updateDoc(produkRef, {
            stok_gudang: (produk.stok_gudang || 0) + qtyDiTas,
            stok_sales: (produk.stok_sales || 0) - qtyDiTas,
            [`stok_sales_detail.${keyYangCocok}`]: 0
          })
          totalDitarik += qtyDiTas
        }

        await addDoc(collection(db, 'log_aktivitas'), { 
          waktu: new Date().toISOString(), user: userAktif, aksi: 'Tarik Sisa Lapangan', 
          detail: `Menarik ${totalDitarik} pcs sisa barang dari tas ${namaSales} kembali ke Gudang.` 
        })

        Swal.fire('Berhasil!', `Seluruh sisa stok milik ${namaSales} telah kembali ke Gudang.`, 'success')
      } catch (error) { Swal.fire('Error', error.message, 'error') }
    }
  }

  // ================= FUNGSI TERIMA SETORAN UANG =================
  const handleTerimaSetoran = async (namaSales, totalUang) => {
    if (totalUang <= 0) return Swal.fire('Nihil', 'Tidak ada uang yang perlu disetor.', 'info')

    const konfirmasi = await Swal.fire({
      title: 'Terima Setoran?',
      html: `Terima setoran uang tunai dari <b>${namaSales}</b> sebesar <b style="font-size:24px; color:#15803d; display:block; margin-top:10px;">Rp ${totalUang.toLocaleString('id-ID')}</b>`,
      icon: 'question', showCancelButton: true, confirmButtonText: 'Ya, Terima & Lunas!',
      confirmButtonColor: '#10b981'
    })

    if (konfirmasi.isConfirmed) {
      Swal.showLoading()
      try {
        // Pengecekan Case Insensitive untuk transaksi
        const trxBelumSetor = transaksiHariIni.filter(t => 
          (t.petugas || '').trim().toLowerCase() === namaSales.trim().toLowerCase() && !t.status_setoran
        )
        
        for (const trx of trxBelumSetor) {
          await updateDoc(doc(db, 'transaksi', trx.id), { 
            status_setoran: 'Lunas',
            waktu_setor: new Date().toISOString(),
            penerima_setoran: userAktif
          })
        }

        await addDoc(collection(db, 'log_aktivitas'), { 
          waktu: new Date().toISOString(), user: userAktif, aksi: 'Terima Setoran Kanvas', 
          detail: `Menerima setoran uang Rp ${totalUang.toLocaleString('id-ID')} dari ${namaSales}.` 
        })

        Swal.fire('Lunas!', `Setoran uang dari ${namaSales} telah diterima.`, 'success')
      } catch (error) { Swal.fire('Error', error.message, 'error') }
    }
  }

  // Filter agar yang tampil hanya sales yang tasnya tidak kosong ATAU belum menyetor uang
  const dataTampil = salesList.map(sales => {
    const bawaan = produkJadi.filter(p => getStokPribadi(p, sales.nama) > 0)
    const totalPcs = bawaan.reduce((sum, p) => sum + getStokPribadi(p, sales.nama), 0)

    const trxSales = transaksiHariIni.filter(t => (t.petugas || '').trim().toLowerCase() === (sales.nama || '').trim().toLowerCase())
    const belumSetor = trxSales.filter(t => !t.status_setoran).reduce((sum, t) => sum + (t.omset || 0), 0)
    const sudahSetor = trxSales.filter(t => t.status_setoran === 'Lunas').reduce((sum, t) => sum + (t.omset || 0), 0)

    // Hitung rincian laku & retur dari transaksi yang BELUM disetor
    let totalLaku = 0, totalRetur = 0
    trxSales.filter(t => !t.status_setoran).forEach(t => {
      if (t.items) {
        t.items.forEach(i => {
          totalLaku += (Number(i.qty) || 0)
          totalRetur += (Number(i.retur) || 0)
        })
      }
    })

    return { ...sales, bawaan, totalPcs, belumSetor, sudahSetor, totalLaku, totalRetur }
  }).filter(s => s.totalPcs > 0 || s.belumSetor > 0 || s.sudahSetor > 0)

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative">
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg></button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide hidden sm:block">Pemantauan & Setoran Kanvas</h1>
        </div>
        <div className="bg-amber-100 text-amber-800 px-3 py-1 rounded-full font-bold text-xs border border-amber-200 shadow-sm flex gap-2 items-center">
          <span>🛡️</span> Audit Harian
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50">
        <div className="max-w-6xl mx-auto">
          
          <div className="mb-6">
            <h2 className="text-lg font-black text-slate-800 mb-1">Daftar Antrean Setoran</h2>
            <p className="text-xs font-bold text-slate-500">Hanya menampilkan tim yang memiliki tagihan uang hari ini atau memiliki sisa barang di tas/box.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {dataTampil.length === 0 ? (
              <div className="col-span-full bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center shadow-sm">
                <span className="text-5xl block mb-3">🍻</span>
                <h3 className="font-bold text-slate-600 text-lg">Semua Clear!</h3>
                <p className="text-slate-400 font-bold text-sm">Tidak ada tunggakan setoran uang atau sisa barang di lapangan saat ini.</p>
              </div>
            ) : (
              dataTampil.map(sales => (
                <div key={sales.id} className="bg-white rounded-[24px] shadow-sm border border-slate-200 overflow-hidden flex flex-col transition-all hover:shadow-lg group">
                  
                  {/* Header Profil */}
                  <div className="bg-slate-800 p-4 text-white flex justify-between items-center relative overflow-hidden">
                    <div className="absolute right-0 top-0 w-24 h-24 bg-indigo-500 opacity-20 rounded-full blur-xl transform translate-x-1/3 -translate-y-1/3"></div>
                    <div className="flex gap-3 items-center relative z-10">
                      <div className="w-12 h-12 bg-gradient-to-br from-indigo-400 to-blue-600 rounded-2xl flex justify-center items-center font-black text-xl shadow-inner border border-indigo-300">
                        {sales.nama.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <h3 className="font-black text-lg uppercase tracking-wide leading-tight">{sales.nama}</h3>
                        <p className="text-[10px] text-indigo-200 font-bold bg-slate-900/50 px-2 py-0.5 rounded mt-1 inline-block">
                          {sales.id === 'owner' ? 'Hak Akses: Owner' : 'Hak Akses: Sales Lapangan'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex flex-col gap-5">
                    
                    {/* Bagian Uang Setoran */}
                    <div className="bg-emerald-50 rounded-2xl border border-emerald-200 p-4 relative overflow-hidden shadow-inner">
                      <div className="absolute -right-4 -bottom-4 text-6xl opacity-10">💰</div>
                      <p className="text-[10px] font-bold text-emerald-800 uppercase mb-1 flex items-center gap-1"><span>💵</span> Belum Disetor (Hari Ini)</p>
                      
                      <div className="flex justify-between items-end mb-3 relative z-10">
                        <span className="text-3xl font-black text-emerald-700 tracking-tighter">Rp {sales.belumSetor.toLocaleString('id-ID')}</span>
                      </div>
                      
                      {/* Info Laku & Retur di Dalam Tagihan */}
                      <div className="flex gap-2 mb-3 relative z-10">
                        <span className="bg-white/60 text-emerald-800 text-[10px] font-bold px-2 py-1 rounded border border-emerald-100 shadow-sm">Laku: {sales.totalLaku} pcs</span>
                        <span className="bg-white/60 text-amber-800 text-[10px] font-bold px-2 py-1 rounded border border-emerald-100 shadow-sm">Retur: {sales.totalRetur} pcs</span>
                      </div>

                      {sales.sudahSetor > 0 && (
                        <div className="text-[10px] font-bold text-emerald-600 bg-emerald-100/80 px-2 py-1.5 rounded-lg mb-3 flex justify-between relative z-10 border border-emerald-200">
                          <span>Sudah Disetor:</span> <span>Rp {sales.sudahSetor.toLocaleString('id-ID')}</span>
                        </div>
                      )}
                      
                      <button 
                        onClick={() => handleTerimaSetoran(sales.nama, sales.belumSetor)}
                        disabled={sales.belumSetor <= 0}
                        className="w-full relative z-10 bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-200 disabled:text-emerald-500 text-white py-3 rounded-xl font-bold text-sm transition-transform hover:-translate-y-0.5 shadow-md flex justify-center items-center gap-2"
                      >
                        {sales.belumSetor <= 0 ? '✔️ Setoran Lunas' : 'Terima Uang Fisik'}
                      </button>
                    </div>

                    {/* Bagian Tas / Box Fisik */}
                    <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 flex-1 flex flex-col shadow-inner">
                      <div className="flex justify-between items-center mb-3">
                        <p className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1"><span>🎒</span> Isi Tas Fisik</p>
                        <span className="bg-indigo-100 text-indigo-700 font-black text-xs px-2.5 py-0.5 rounded-full border border-indigo-200">{sales.totalPcs} pcs</span>
                      </div>
                      
                      <div className="flex-1 overflow-y-auto max-h-36 pr-2 space-y-2 mb-4 no-scrollbar">
                        {sales.bawaan.length === 0 ? (
                          <div className="text-xs font-bold text-slate-400 text-center py-6 border-2 border-dashed border-slate-200 rounded-xl bg-white">Tas Kosong / Tidak Bawa</div>
                        ) : (
                          sales.bawaan.map(p => (
                            <div key={p.id} className="flex justify-between items-center bg-white border border-slate-200 p-2 rounded-xl shadow-sm">
                              <span className="text-xs font-bold text-slate-700 truncate pr-2">{p.nama}</span>
                              <span className="text-xs font-black text-indigo-600 bg-indigo-50 px-2 py-1 rounded-lg border border-indigo-100">{getStokPribadi(p, sales.nama)}</span>
                            </div>
                          ))
                        )}
                      </div>

                      <button 
                        onClick={() => handleTarikStok(sales.nama)}
                        disabled={sales.totalPcs <= 0}
                        className="w-full bg-white hover:bg-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 text-indigo-700 py-3 rounded-xl font-bold text-xs transition-colors border-2 border-indigo-100 mt-auto flex justify-center items-center gap-2 shadow-sm"
                      >
                        {sales.totalPcs <= 0 ? 'Tas Sudah Kosong' : 'Kembalikan Sisa ke Gudang'}
                      </button>
                    </div>

                  </div>
                </div>
              ))
            )}
          </div>

        </div>
      </div>
    </div>
  )
}

export default SetoranSales
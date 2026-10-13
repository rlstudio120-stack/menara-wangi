import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, doc, updateDoc, addDoc, query, where } from 'firebase/firestore'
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
      // Tambahkan Owner "Saya Sendiri" ke dalam pantauan tas
      setSalesList([{ id: 'owner', nama: userAktif }, ...dataSales])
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

  // ================= FUNGSI TARIK STOK KE GUDANG =================
  const handleTarikStok = async (namaSales) => {
    // Cari barang apa saja yang dibawa oleh Sales ini
    const barangBawaan = produkJadi.filter(p => (p.stok_sales_detail?.[namaSales] || 0) > 0)
    
    if (barangBawaan.length === 0) return Swal.fire('Tas Kosong', `${namaSales} tidak membawa barang apapun.`, 'info')

    const konfirmasi = await Swal.fire({
      title: 'Tarik Sisa Stok?',
      text: `Semua sisa barang di tas/box ${namaSales} akan dikembalikan ke Gudang Utama.`,
      icon: 'warning', showCancelButton: true, confirmButtonText: 'Ya, Tarik Sekarang!'
    })

    if (konfirmasi.isConfirmed) {
      Swal.showLoading()
      try {
        let totalDitarik = 0
        for (const produk of barangBawaan) {
          const qtyDiTas = produk.stok_sales_detail[namaSales]
          const produkRef = doc(db, 'produk', produk.id)
          
          await updateDoc(produkRef, {
            stok_gudang: produk.stok_gudang + qtyDiTas,
            stok_sales: produk.stok_sales - qtyDiTas,
            [`stok_sales_detail.${namaSales}`]: 0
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
      html: `Terima setoran uang tunai dari <b>${namaSales}</b> sebesar <b class="text-indigo-600">Rp ${totalUang.toLocaleString('id-ID')}</b>?`,
      icon: 'question', showCancelButton: true, confirmButtonText: 'Ya, Terima & Lunas!'
    })

    if (konfirmasi.isConfirmed) {
      Swal.showLoading()
      try {
        const trxBelumSetor = transaksiHariIni.filter(t => t.petugas === namaSales && !t.status_setoran)
        
        // Tandai semua transaksi hari ini sebagai LUNAS/SETOR
        for (const trx of trxBelumSetor) {
          await updateDoc(doc(db, 'transaksi', trx.id), { status_setoran: 'Lunas' })
        }

        await addDoc(collection(db, 'log_aktivitas'), { 
          waktu: new Date().toISOString(), user: userAktif, aksi: 'Terima Setoran Kanvas', 
          detail: `Menerima setoran uang Rp ${totalUang.toLocaleString('id-ID')} dari ${namaSales}.` 
        })

        Swal.fire('Lunas!', `Setoran uang dari ${namaSales} telah diterima.`, 'success')
      } catch (error) { Swal.fire('Error', error.message, 'error') }
    }
  }

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative">
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg></button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide">Pemantauan & Setoran Kanvas</h1>
        </div>
        <div className="bg-amber-100 text-amber-800 px-3 py-1 rounded-full font-bold text-xs border border-amber-200 shadow-sm">Audit Harian</div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          
          {salesList.map(sales => {
            // 1. Hitung Stok Bawaan Sales
            const bawaan = produkJadi.filter(p => (p.stok_sales_detail?.[sales.nama] || 0) > 0)
            const totalPcs = bawaan.reduce((sum, p) => sum + p.stok_sales_detail[sales.nama], 0)

            // 2. Hitung Uang Setoran Hari Ini
            const trxSales = transaksiHariIni.filter(t => t.petugas === sales.nama)
            const belumSetor = trxSales.filter(t => !t.status_setoran).reduce((sum, t) => sum + t.omset, 0)
            const sudahSetor = trxSales.filter(t => t.status_setoran === 'Lunas').reduce((sum, t) => sum + t.omset, 0)

            return (
              <div key={sales.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col transition-all hover:shadow-md">
                {/* Header Profil */}
                <div className="bg-slate-800 p-4 text-white flex justify-between items-center">
                  <div>
                    <h3 className="font-black text-lg uppercase tracking-wide">{sales.nama}</h3>
                    <p className="text-xs text-slate-300 font-bold">{sales.id === 'owner' ? 'Hak Akses: Owner' : 'Hak Akses: Sales Lapangan'}</p>
                  </div>
                  <div className="w-10 h-10 bg-slate-600 rounded-full flex justify-center items-center font-black text-xl border-2 border-slate-500">
                    {sales.nama.charAt(0).toUpperCase()}
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col gap-4">
                  {/* Bagian Uang Setoran */}
                  <div className="bg-emerald-50 rounded-xl border border-emerald-200 p-3">
                    <p className="text-[10px] font-bold text-emerald-800 uppercase mb-1">Setoran Tunai (Hari Ini)</p>
                    <div className="flex justify-between items-end mb-2">
                      <span className="text-2xl font-black text-emerald-700 tracking-tight">Rp {belumSetor.toLocaleString('id-ID')}</span>
                      {sudahSetor > 0 && <span className="text-[10px] font-bold text-emerald-500 bg-emerald-100 px-1.5 py-0.5 rounded">Telah Disetor: Rp {sudahSetor.toLocaleString('id-ID')}</span>}
                    </div>
                    <button 
                      onClick={() => handleTerimaSetoran(sales.nama, belumSetor)}
                      disabled={belumSetor <= 0}
                      className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white py-2 rounded-lg font-bold text-xs transition-colors"
                    >
                      Terima Setoran Uang
                    </button>
                  </div>

                  {/* Bagian Tas / Box Fisik */}
                  <div className="bg-slate-50 rounded-xl border border-slate-200 p-3 flex-1 flex flex-col">
                    <div className="flex justify-between items-center mb-2">
                      <p className="text-[10px] font-bold text-slate-500 uppercase">Isi Tas/Box Fisik</p>
                      <span className="bg-purple-100 text-purple-700 font-bold text-[10px] px-2 py-0.5 rounded-full">{totalPcs} pcs</span>
                    </div>
                    
                    <div className="flex-1 overflow-y-auto max-h-32 pr-1 mb-2 space-y-1.5">
                      {bawaan.length === 0 ? (
                        <p className="text-xs font-bold text-slate-400 text-center py-4 border border-dashed rounded-lg">Tas kosong / Tidak bawa barang</p>
                      ) : (
                        bawaan.map(p => (
                          <div key={p.id} className="flex justify-between items-center bg-white border border-slate-100 p-1.5 rounded-md shadow-sm">
                            <span className="text-xs font-bold text-slate-700 truncate pr-2">{p.nama}</span>
                            <span className="text-xs font-black text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">{p.stok_sales_detail[sales.nama]}</span>
                          </div>
                        ))
                      )}
                    </div>

                    <button 
                      onClick={() => handleTarikStok(sales.nama)}
                      disabled={totalPcs <= 0}
                      className="w-full bg-slate-200 hover:bg-slate-300 disabled:bg-slate-100 disabled:text-slate-400 text-slate-800 py-2 rounded-lg font-bold text-xs transition-colors border border-slate-300 mt-auto"
                    >
                      Kembalikan Semua Sisa ke Gudang
                    </button>
                  </div>
                </div>
              </div>
            )
          })}

        </div>
      </div>
    </div>
  )
}

export default SetoranSales
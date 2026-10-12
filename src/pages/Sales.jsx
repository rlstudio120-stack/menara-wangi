import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Sales() {
  const navigate = useNavigate()
  
  const [salesList, setSalesList] = useState([])
  const [transaksiList, setTransaksiList] = useState([])
  const [pencarian, setPencarian] = useState('')
  
  // Tab Aktif: 'anggota' atau 'laporan'
  const [activeTab, setActiveTab] = useState('anggota')

  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState('tambah')
  const [activeId, setActiveId] = useState(null)
  const [form, setForm] = useState({ nama: '', no_hp: '', area_tugas: '', target_bulanan: 0 })

  // ================= BACA DATA =================
  useEffect(() => {
    const unsubSales = onSnapshot(collection(db, 'sales'), (snapshot) => {
      setSalesList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    const unsubTrx = onSnapshot(collection(db, 'transaksi'), (snapshot) => {
      setTransaksiList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    return () => { unsubSales(); unsubTrx() }
  }, [])

  // ================= BUKA MODAL =================
  const bukaModalTambah = () => {
    setModalType('tambah')
    setForm({ nama: '', no_hp: '', area_tugas: '', target_bulanan: 0 })
    setShowModal(true)
  }

  const bukaModalEdit = (sales) => {
    setModalType('edit')
    setActiveId(sales.id)
    setForm({ 
      nama: sales.nama, 
      no_hp: sales.no_hp || '', 
      area_tugas: sales.area_tugas || '',
      target_bulanan: sales.target_bulanan || 0 
    })
    setShowModal(true)
  }

  // ================= SIMPAN / HAPUS =================
  const handleSimpan = async () => {
    if (!form.nama) return Swal.fire({ icon: 'error', title: 'Oops...', text: 'Nama Sales wajib diisi!' })

    try {
      if (modalType === 'tambah') {
        await addDoc(collection(db, 'sales'), { ...form, target_bulanan: Number(form.target_bulanan) || 0 })
        Swal.fire({ icon: 'success', title: 'Berhasil!', text: 'Anggota Sales baru ditambahkan.', timer: 1500, showConfirmButton: false })
      } else {
        await updateDoc(doc(db, 'sales', activeId), { ...form, target_bulanan: Number(form.target_bulanan) })
        Swal.fire({ icon: 'success', title: 'Diperbarui!', text: 'Data Sales berhasil diubah.', timer: 1500, showConfirmButton: false })
      }
      setShowModal(false)
    } catch (error) { Swal.fire({ icon: 'error', title: 'Gagal', text: error.message }) }
  }

  const handleHapus = (id, nama) => {
    Swal.fire({
      title: 'Hapus Sales?', text: `Yakin memecat/menghapus data ${nama}?`, icon: 'warning',
      showCancelButton: true, confirmButtonColor: '#ef4444', cancelButtonColor: '#94a3b8', confirmButtonText: 'Ya, Hapus!'
    }).then(async (result) => {
      if (result.isConfirmed) {
        await deleteDoc(doc(db, 'sales', id))
        Swal.fire({ icon: 'success', title: 'Terhapus!', timer: 1500, showConfirmButton: false })
      }
    })
  }

  // ================= LOGIKA LAPORAN KINERJA =================
  // Menghitung omset masing-masing sales berdasarkan transaksi
  const hitungKinerjaSales = () => {
    return salesList.map(sales => {
      const trxSales = transaksiList.filter(t => t.sumber === 'Kanvas (Lapangan)' && t.petugas === sales.nama)
      
      let totalOmset = 0
      let totalLaba = 0
      let totalQty = 0

      trxSales.forEach(trx => {
        totalOmset += (trx.omset || 0)
        totalLaba += (trx.laba || 0)
        if(trx.items) {
          trx.items.forEach(item => totalQty += (item.qty || 0))
        }
      })

      return {
        ...sales,
        kinerja_omset: totalOmset,
        kinerja_laba: totalLaba,
        kinerja_qty: totalQty
      }
    })
  }

  const dataKinerja = hitungKinerjaSales()

  const dataTampil = dataKinerja.filter(s => 
    s.nama.toLowerCase().includes(pencarian.toLowerCase()) || 
    s.area_tugas?.toLowerCase().includes(pencarian.toLowerCase())
  )

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans">
      
      {/* HEADER */}
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide hidden sm:block">Manajemen Sales</h1>
        </div>
        <button onClick={bukaModalTambah} className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-4 py-2 rounded-xl font-bold text-sm shadow-md transition-all hover:scale-[1.02]">
          + Sales Baru
        </button>
      </div>

      {/* TAB NAVIGASI */}
      <div className="bg-white border-b border-slate-200 px-4 pt-2 flex gap-4 shadow-sm z-10">
        <button 
          onClick={() => setActiveTab('anggota')}
          className={`pb-3 px-2 font-bold text-sm transition-all border-b-4 ${activeTab === 'anggota' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-400 hover:text-slate-600'}`}
        >
          Data Anggota Sales
        </button>
        <button 
          onClick={() => setActiveTab('laporan')}
          className={`pb-3 px-2 font-bold text-sm transition-all border-b-4 ${activeTab === 'laporan' ? 'border-indigo-600 text-indigo-700' : 'border-transparent text-slate-400 hover:text-slate-600'}`}
        >
          Laporan Kinerja
        </button>
      </div>

      {/* PENCARIAN (Hanya tampil di tab anggota) */}
      {activeTab === 'anggota' && (
        <div className="p-4 md:px-6 pb-0">
          <div className="max-w-6xl mx-auto">
            <input type="text" value={pencarian} onChange={(e) => setPencarian(e.target.value)} placeholder="🔍 Cari nama sales atau area tugas..." className="w-full bg-white border border-slate-200 p-3 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium shadow-sm" />
          </div>
        </div>
      )}

      {/* KONTEN UTAMA */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="max-w-6xl mx-auto">
          
          {/* ================= TAB 1: ANGGOTA ================= */}
          {activeTab === 'anggota' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {dataTampil.length === 0 ? (
                <div className="col-span-full text-center py-10 bg-white rounded-2xl border-dashed">Belum ada data Sales.</div>
              ) : (
                dataTampil.map(s => (
                  <div key={s.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 flex flex-col justify-between group">
                    <div>
                      <div className="flex justify-between items-start mb-2">
                        <h3 className="font-extrabold text-slate-800 text-lg uppercase tracking-tight">{s.nama}</h3>
                        <span className="bg-indigo-100 text-indigo-700 text-[10px] font-bold px-2 py-1 rounded-md">SALES</span>
                      </div>
                      <p className="text-sm font-bold text-slate-600 flex items-center gap-1.5 mb-1">
                        <span className="text-base">📍</span> Area: {s.area_tugas || 'Belum ditentukan'}
                      </p>
                      <p className="text-xs text-slate-500 flex items-center gap-1.5">
                        <span className="text-base">📱</span> {s.no_hp || '-'}
                      </p>
                    </div>
                    
                    <div className="mt-4 pt-4 border-t border-slate-100 flex gap-2">
                      <button onClick={() => bukaModalEdit(s)} className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 rounded-xl text-sm transition-colors">Edit</button>
                      <button onClick={() => handleHapus(s.id, s.nama)} className="flex-1 bg-red-50 hover:bg-red-100 text-red-600 font-bold py-2 rounded-xl text-sm transition-colors border border-red-100">Hapus</button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* ================= TAB 2: LAPORAN KINERJA ================= */}
          {activeTab === 'laporan' && (
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-4 bg-slate-50 border-b border-slate-100">
                <h3 className="font-bold text-slate-700 text-sm">Akumulasi Kinerja Sales (Sepanjang Waktu)</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-500 text-xs uppercase tracking-wider">
                      <th className="p-4 font-bold border-b border-slate-200">Nama Sales</th>
                      <th className="p-4 font-bold border-b border-slate-200">Area Tugas</th>
                      <th className="p-4 font-bold border-b border-slate-200 text-right">Barang Terjual</th>
                      <th className="p-4 font-bold border-b border-slate-200 text-right">Total Omset Disetor</th>
                    </tr>
                  </thead>
                  <tbody className="text-sm">
                    {dataKinerja.length === 0 ? (
                      <tr><td colSpan="4" className="p-4 text-center text-slate-400 font-bold">Tidak ada data.</td></tr>
                    ) : (
                      dataKinerja.map(s => (
                        <tr key={s.id} className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                          <td className="p-4 font-extrabold text-slate-800">{s.nama}</td>
                          <td className="p-4 font-bold text-slate-500">{s.area_tugas || '-'}</td>
                          <td className="p-4 font-black text-emerald-600 text-right">{s.kinerja_qty} <span className="text-[10px] font-bold text-slate-400">pcs</span></td>
                          <td className="p-4 font-black text-indigo-700 text-right">Rp {s.kinerja_omset.toLocaleString('id-ID')}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* ================= MODAL TAMBAH/EDIT ================= */}
      {showModal && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md animate-in fade-in zoom-in duration-200 overflow-hidden">
            <div className="bg-blue-600 p-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-lg">{modalType === 'tambah' ? 'Tambah Sales' : 'Edit Sales'}</h3>
              <button onClick={() => setShowModal(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            
            <div className="p-6 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nama Lengkap Sales</label>
                <input type="text" value={form.nama} onChange={e => setForm({...form, nama: e.target.value})} placeholder="Ketik nama sales..." className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:ring-2 focus:ring-blue-500 font-bold text-slate-800" />
              </div>
              
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Nomor HP / WA</label>
                  <input type="tel" value={form.no_hp} onChange={e => setForm({...form, no_hp: e.target.value})} placeholder="08..." className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Area Tugas</label>
                  <input type="text" value={form.area_tugas} onChange={e => setForm({...form, area_tugas: e.target.value})} placeholder="Contoh: Bangkalan" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm" />
                </div>
              </div>

              <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 mt-2 hidden">
                 {/* Disembunyikan dulu, disiapkan untuk update jika ada fitur target bulanan */}
                <label className="block text-xs font-bold text-emerald-800 mb-1">Target Penjualan Bulanan (Pcs)</label>
                <input type="number" value={form.target_bulanan} onChange={e => setForm({...form, target_bulanan: e.target.value})} className="w-full bg-white border border-emerald-300 p-2 rounded-xl font-black text-emerald-700" />
              </div>
              
              <button onClick={handleSimpan} className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3.5 rounded-xl font-bold shadow-md mt-4">Simpan Data Sales</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Sales
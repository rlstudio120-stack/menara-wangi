import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Pelanggan() {
  const navigate = useNavigate()
  
  // BARU: Ambil Role User yang sedang login
  const userRole = localStorage.getItem('userRole') || 'Sales'

  const [pelangganList, setPelangganList] = useState([])
  const [pencarian, setPencarian] = useState('')
  
  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState('tambah')
  const [activeId, setActiveId] = useState(null)
  
  const [form, setForm] = useState({ nama: '', no_hp: '', alamat: '', total_belanja: 0, poin: 0 })

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'pelanggan'), (snapshot) => {
      setPelangganList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })
    return () => unsub()
  }, [])

  const bukaModalTambah = () => {
    setModalType('tambah')
    setForm({ nama: '', no_hp: '', alamat: '', total_belanja: 0, poin: 0 })
    setShowModal(true)
  }

  const bukaModalEdit = (pelanggan) => {
    setModalType('edit')
    setActiveId(pelanggan.id)
    setForm({ 
      nama: pelanggan.nama, 
      no_hp: pelanggan.no_hp || '', 
      alamat: pelanggan.alamat || '',
      total_belanja: pelanggan.total_belanja || 0,
      poin: pelanggan.poin || 0
    })
    setShowModal(true)
  }

  const handleSimpan = async () => {
    if (!form.nama) return Swal.fire('Oops...', 'Nama Pelanggan wajib diisi!', 'error')

    try {
      if (modalType === 'tambah') {
        await addDoc(collection(db, 'pelanggan'), { 
          ...form, 
          total_belanja: Number(form.total_belanja), 
          poin: Number(form.poin) 
        })
        Swal.fire('Berhasil!', 'Pelanggan baru ditambahkan.', 'success')
      } else {
        await updateDoc(doc(db, 'pelanggan', activeId), { 
          ...form, 
          total_belanja: Number(form.total_belanja), 
          poin: Number(form.poin) 
        })
        Swal.fire('Diperbarui!', 'Data pelanggan berhasil diubah.', 'success')
      }
      setShowModal(false)
    } catch (error) { Swal.fire('Gagal', error.message, 'error') }
  }

  const handleHapus = (id, nama) => {
    Swal.fire({
      title: 'Hapus Pelanggan?', text: `Yakin menghapus data ${nama}?`, icon: 'warning',
      showCancelButton: true, confirmButtonColor: '#ef4444', confirmButtonText: 'Ya, Hapus!'
    }).then(async (result) => {
      if (result.isConfirmed) {
        await deleteDoc(doc(db, 'pelanggan', id))
        Swal.fire('Terhapus!', '', 'success')
      }
    })
  }

  const dataTampil = pelangganList.filter(p => 
    p.nama.toLowerCase().includes(pencarian.toLowerCase()) || 
    (p.no_hp && p.no_hp.includes(pencarian)) ||
    (p.alamat && p.alamat.toLowerCase().includes(pencarian.toLowerCase()))
  )

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans">
      
      {/* ===== HEADER SERAGAM TEMA GELAP ===== */}
      <div className="bg-slate-900 text-white shadow-lg p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 p-2 rounded-full transition-colors border border-slate-700 shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold tracking-wide hidden sm:block">Database Pelanggan</h1>
        </div>
        <button onClick={bukaModalTambah} className="bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white px-4 py-2 rounded-xl font-bold text-sm shadow-md transition-all hover:scale-[1.02]">
          + Pelanggan Baru
        </button>
      </div>

      <div className="p-4 pb-0 z-10 flex-shrink-0">
        <div className="max-w-4xl mx-auto">
          <input type="text" value={pencarian} onChange={(e) => setPencarian(e.target.value)} placeholder="🔍 Cari nama, nomor HP, atau alamat..." className="w-full bg-white border border-slate-200 p-3 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium shadow-sm" />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="max-w-4xl mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {dataTampil.length === 0 ? (
              <div className="col-span-full text-center py-10 text-slate-400 font-bold bg-white rounded-2xl border border-dashed">Belum ada data pelanggan.</div>
            ) : (
              dataTampil.map(p => (
                <div key={p.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 hover:shadow-md transition-all flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-start mb-2">
                      <h3 className="font-extrabold text-slate-800 text-lg uppercase tracking-tight">{p.nama}</h3>
                      <div className="bg-amber-100 text-amber-700 px-3 py-1 rounded-lg text-center flex-shrink-0 border border-amber-200">
                        <p className="text-[9px] font-bold">POIN</p>
                        <p className="font-black text-lg leading-none">{p.poin || 0}</p>
                      </div>
                    </div>
                    
                    <div className="space-y-1.5 mt-3 border-t border-slate-100 pt-3">
                      <p className="text-xs font-bold text-slate-600 flex items-center gap-2">
                        <span className="text-lg">📱</span> {p.no_hp || 'Belum ada nomor'}
                      </p>
                      <p className="text-xs font-bold text-slate-600 flex items-start gap-2">
                        <span className="text-lg leading-none">📍</span> 
                        <span className="line-clamp-2">{p.alamat || 'Belum ada alamat'}</span>
                      </p>
                    </div>
                  </div>
                  
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <div>
                      <p className="text-[10px] text-slate-400 font-bold">Total Belanja</p>
                      <p className="font-black text-emerald-600">Rp {(p.total_belanja || 0).toLocaleString('id-ID')}</p>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => bukaModalEdit(p)} className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-4 py-2 rounded-xl text-xs transition-colors">Edit</button>
                      
                      {/* BARU: Tombol Hapus hanya muncul untuk Owner / Super Admin */}
                      {(userRole === 'Owner' || userRole === 'Super Admin') && (
                        <button onClick={() => handleHapus(p.id, p.nama)} className="bg-red-50 hover:bg-red-100 text-red-600 font-bold px-3 py-2 rounded-xl text-xs border border-red-100">Hapus</button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {showModal && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md animate-in fade-in zoom-in duration-200 overflow-hidden">
            <div className="bg-emerald-600 p-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-lg">{modalType === 'tambah' ? 'Tambah Pelanggan' : 'Edit Pelanggan'}</h3>
              <button onClick={() => setShowModal(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nama Lengkap</label>
                <input type="text" value={form.nama} onChange={e => setForm({...form, nama: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:ring-2 focus:ring-emerald-500 font-bold text-slate-800" />
              </div>
              
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nomor HP / WhatsApp</label>
                <input type="tel" value={form.no_hp} onChange={e => setForm({...form, no_hp: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm" />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Alamat Pengiriman (Online)</label>
                <textarea value={form.alamat} onChange={e => setForm({...form, alamat: e.target.value})} rows="2" placeholder="Jalan, Desa, Kecamatan..." className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm resize-none"></textarea>
              </div>

              {/* BARU: Input Total Belanja dan Poin disembunyikan dari Kasir/Sales */}
              {(userRole === 'Owner' || userRole === 'Super Admin') && (
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200">
                    <label className="block text-[10px] font-bold text-emerald-800 mb-1 uppercase">Total Belanja (Rp)</label>
                    <input type="number" value={form.total_belanja} onChange={e => setForm({...form, total_belanja: e.target.value})} className="w-full bg-white border border-emerald-300 p-2 rounded-lg font-black text-emerald-700" />
                  </div>
                  <div className="bg-amber-50 p-3 rounded-xl border border-amber-200">
                    <label className="block text-[10px] font-bold text-amber-800 mb-1 uppercase">Poin Member</label>
                    <input type="number" value={form.poin} onChange={e => setForm({...form, poin: e.target.value})} className="w-full bg-white border border-amber-300 p-2 rounded-lg font-black text-amber-700" />
                  </div>
                </div>
              )}
              
              <button onClick={handleSimpan} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 rounded-xl font-bold shadow-md mt-2">Simpan Data Pelanggan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Pelanggan
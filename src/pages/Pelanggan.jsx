import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2' // <-- Alat Pop-up Keren!

function Pelanggan() {
  const navigate = useNavigate()
  const [pelangganList, setPelangganList] = useState([])
  const [pencarian, setPencarian] = useState('')

  // Modal State
  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState('tambah') // 'tambah' atau 'edit'
  const [activeId, setActiveId] = useState(null)
  const [form, setForm] = useState({ nama: '', no_hp: '', poin: 0 })

  // ================= BACA DATA FIREBASE =================
  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'pelanggan'), (snapshot) => {
      setPelangganList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })
    return () => unsub()
  }, [])

  // ================= FUNGSI BUKA MODAL =================
  const bukaModalTambah = () => {
    setModalType('tambah')
    setForm({ nama: '', no_hp: '', poin: 0 })
    setShowModal(true)
  }

  const bukaModalEdit = (pelanggan) => {
    setModalType('edit')
    setActiveId(pelanggan.id)
    setForm({ nama: pelanggan.nama, no_hp: pelanggan.no_hp, poin: pelanggan.poin })
    setShowModal(true)
  }

  // ================= AKSI DATABASE DENGAN SWEETALERT =================
  const handleSimpan = async () => {
    if (!form.nama || !form.no_hp) {
      // POP-UP GAGAL KEREN
      return Swal.fire({ icon: 'error', title: 'Oops...', text: 'Nama dan No HP wajib diisi!' })
    }

    try {
      if (modalType === 'tambah') {
        await addDoc(collection(db, 'pelanggan'), {
          nama: form.nama,
          no_hp: form.no_hp,
          poin: Number(form.poin) || 0
        })
        // POP-UP SUKSES KEREN
        Swal.fire({ icon: 'success', title: 'Berhasil!', text: 'Pelanggan baru ditambahkan.', timer: 1500, showConfirmButton: false })
      } else {
        await updateDoc(doc(db, 'pelanggan', activeId), {
          nama: form.nama,
          no_hp: form.no_hp,
          poin: Number(form.poin)
        })
        Swal.fire({ icon: 'success', title: 'Diperbarui!', text: 'Data pelanggan berhasil diubah.', timer: 1500, showConfirmButton: false })
      }
      setShowModal(false)
    } catch (error) {
      Swal.fire({ icon: 'error', title: 'Gagal Menyimpan', text: error.message })
    }
  }

  const handleHapus = (id, nama) => {
    // POP-UP KONFIRMASI KEREN
    Swal.fire({
      title: 'Hapus Pelanggan?',
      text: `Anda yakin ingin menghapus data ${nama}?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#94a3b8',
      confirmButtonText: 'Ya, Hapus!',
      cancelButtonText: 'Batal'
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          await deleteDoc(doc(db, 'pelanggan', id))
          Swal.fire({ icon: 'success', title: 'Terhapus!', text: 'Data pelanggan telah dilenyapkan.', timer: 1500, showConfirmButton: false })
        } catch (error) {
          Swal.fire({ icon: 'error', title: 'Gagal Menghapus', text: error.message })
        }
      }
    })
  }

  // Filter pencarian
  const dataTampil = pelangganList.filter(p => p.nama.toLowerCase().includes(pencarian.toLowerCase()) || p.no_hp.includes(pencarian))

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans">
      
      {/* HEADER */}
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full transition-colors shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide">Database Pelanggan</h1>
        </div>
        <button onClick={bukaModalTambah} className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white px-4 py-2 rounded-xl font-bold text-sm shadow-md transition-all transform hover:scale-[1.02]">
          + Pelanggan Baru
        </button>
      </div>

      {/* KONTEN */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="max-w-5xl mx-auto">
          
          {/* Pencarian */}
          <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 mb-6 flex gap-3 items-center">
             <input 
               type="text" 
               value={pencarian}
               onChange={(e) => setPencarian(e.target.value)}
               placeholder="🔍 Cari nama atau no handphone pelanggan..." 
               className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-medium" 
             />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {dataTampil.map(p => (
              <div key={p.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 hover:shadow-md transition-all flex flex-col justify-between group">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="font-extrabold text-slate-800 text-lg">{p.nama}</h3>
                    <p className="text-sm font-medium text-slate-500 mt-1 flex items-center gap-1">
                      📱 {p.no_hp}
                    </p>
                  </div>
                  <div className="bg-amber-100 text-amber-700 px-3 py-1 rounded-lg border border-amber-200 text-center">
                    <p className="text-[10px] font-bold">POIN</p>
                    <p className="font-black text-lg leading-tight">{p.poin}</p>
                  </div>
                </div>
                
                <div className="flex gap-2 border-t border-slate-100 pt-4 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                  <button onClick={() => bukaModalEdit(p)} className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 rounded-xl text-sm transition-colors">Edit</button>
                  <button onClick={() => handleHapus(p.id, p.nama)} className="flex-1 bg-red-50 hover:bg-red-100 text-red-600 font-bold py-2 rounded-xl text-sm transition-colors border border-red-100">Hapus</button>
                </div>
              </div>
            ))}
          </div>
          
          {dataTampil.length === 0 && (
             <div className="text-center py-12 bg-white rounded-2xl border border-slate-200 border-dashed">
               <p className="text-slate-400 font-bold">Tidak ada data pelanggan ditemukan.</p>
             </div>
          )}
        </div>
      </div>

      {/* ================= MODAL TAMBAH/EDIT ================= */}
      {showModal && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md animate-in fade-in zoom-in duration-200 overflow-hidden">
            <div className="bg-indigo-600 p-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-lg">{modalType === 'tambah' ? 'Tambah Pelanggan' : 'Edit Pelanggan'}</h3>
              <button onClick={() => setShowModal(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 flex items-center justify-center font-bold">X</button>
            </div>
            
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-600 mb-1">Nama Lengkap</label>
                <input type="text" value={form.nama} onChange={e => setForm({...form, nama: e.target.value})} placeholder="Nama pelanggan" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-slate-800" />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-600 mb-1">Nomor WhatsApp / HP</label>
                <input type="tel" value={form.no_hp} onChange={e => setForm({...form, no_hp: e.target.value})} placeholder="0812xxxxxx" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-slate-800" />
              </div>
              <div className="bg-amber-50 p-3 rounded-xl border border-amber-200">
                <label className="block text-sm font-bold text-amber-800 mb-1">Jumlah Poin Saat Ini</label>
                <input type="number" value={form.poin} onChange={e => setForm({...form, poin: e.target.value})} className="w-full bg-white border border-amber-300 p-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 font-black text-amber-700 text-lg" />
              </div>
              
              <button onClick={handleSimpan} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-4 rounded-xl font-bold text-lg shadow-md transition-all mt-4">
                Simpan Data
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

export default Pelanggan
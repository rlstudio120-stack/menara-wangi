import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

// ================= DATABASE MASTER WILAYAH MADURA =================
const DATA_WILAYAH = {
  "Bangkalan": ["Arosbaya", "Bangkalan", "Blega", "Burneh", "Galis", "Geger", "Kamal", "Klampis", "Kokop", "Konang", "Kwanyar", "Labang", "Modung", "Sepulu", "Socah", "Tanah Merah", "Tanjung Bumi", "Tragah"],
  "Sampang": ["Banyuates", "Camplong", "Jrengik", "Karang Penang", "Kedungdung", "Ketapang", "Omben", "Pangarengan", "Robatal", "Sampang", "Sokobanah", "Sreseh", "Tambelangan", "Torjun"],
  "Pamekasan": ["Batumarmar", "Galis", "Kadur", "Larangan", "Pademawu", "Pamekasan", "Palengaan", "Pasean", "Proppo", "Tlanakan", "Waru", "Pakong", "Pegantenan"],
  "Sumenep": ["Ambunten", "Arjasa", "Batang-Batang", "Batuan", "Batuputih", "Bluto", "Dasuk", "Dungkek", "Ganding", "Gapura", "Gayam", "Giligenting", "Guluk-Guluk", "Kalianget", "Kangayan", "Kota Sumenep", "Lenteng", "Manding", "Masalembu", "Nonggunong", "Pasongsongan", "Pragaan", "Raas", "Rubaru", "Sapeken", "Saronggi", "Talango"]
}

function Outlet() {
  const navigate = useNavigate()
  const [outletList, setOutletList] = useState([])
  const [pencarian, setPencarian] = useState('')

  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState('tambah')
  const [activeId, setActiveId] = useState(null)
  
  const [form, setForm] = useState({ 
    nama_toko: '', pemilik: '', no_hp: '', alamat: '', 
    kabupaten: 'Pamekasan', kecamatan: '', total_terjual: 0 
  })

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'outlets'), (snapshot) => {
      setOutletList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })
    return () => unsub()
  }, [])

  const bukaModalTambah = () => {
    setModalType('tambah')
    // Default Pamekasan, dan kecamatan dikosongkan agar user wajib milih
    setForm({ nama_toko: '', pemilik: '', no_hp: '', alamat: '', kabupaten: 'Pamekasan', kecamatan: '', total_terjual: 0 })
    setShowModal(true)
  }

  const bukaModalEdit = (outlet) => {
    setModalType('edit')
    setActiveId(outlet.id)
    setForm({ 
      nama_toko: outlet.nama_toko, 
      pemilik: outlet.pemilik, 
      no_hp: outlet.no_hp, 
      alamat: outlet.alamat, 
      kabupaten: outlet.kabupaten || 'Pamekasan',
      kecamatan: outlet.kecamatan || '',
      total_terjual: outlet.total_terjual || 0 
    })
    setShowModal(true)
  }

  const handleSimpan = async () => {
    if (!form.nama_toko || !form.pemilik || !form.kecamatan) {
      return Swal.fire({ icon: 'error', title: 'Oops...', text: 'Nama Toko, Pemilik, dan Kecamatan wajib diisi!' })
    }

    try {
      if (modalType === 'tambah') {
        await addDoc(collection(db, 'outlets'), { ...form, total_terjual: Number(form.total_terjual) || 0 })
        Swal.fire({ icon: 'success', title: 'Berhasil!', text: 'Outlet baru ditambahkan.', timer: 1500, showConfirmButton: false })
      } else {
        await updateDoc(doc(db, 'outlets', activeId), { ...form, total_terjual: Number(form.total_terjual) })
        Swal.fire({ icon: 'success', title: 'Diperbarui!', text: 'Data outlet berhasil diubah.', timer: 1500, showConfirmButton: false })
      }
      setShowModal(false)
    } catch (error) { Swal.fire({ icon: 'error', title: 'Gagal', text: error.message }) }
  }

  const handleHapus = (id, nama_toko) => {
    Swal.fire({
      title: 'Hapus Outlet?', text: `Yakin hapus data ${nama_toko}?`, icon: 'warning',
      showCancelButton: true, confirmButtonColor: '#ef4444', cancelButtonColor: '#94a3b8', confirmButtonText: 'Ya, Hapus!'
    }).then(async (result) => {
      if (result.isConfirmed) {
        await deleteDoc(doc(db, 'outlets', id))
        Swal.fire({ icon: 'success', title: 'Terhapus!', timer: 1500, showConfirmButton: false })
      }
    })
  }

  const dataTampil = outletList.filter(o => 
    o.nama_toko.toLowerCase().includes(pencarian.toLowerCase()) || 
    o.kecamatan?.toLowerCase().includes(pencarian.toLowerCase()) ||
    o.kabupaten?.toLowerCase().includes(pencarian.toLowerCase())
  )

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative overflow-hidden">
      
      {/* HEADER */}
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide hidden sm:block">Database Outlet</h1>
        </div>
        <button onClick={bukaModalTambah} className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-4 py-2 rounded-xl font-bold text-sm shadow-md transition-all hover:scale-[1.02]">
          + Outlet Baru
        </button>
      </div>

      {/* KONTEN */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6">
        <div className="max-w-6xl mx-auto">
          <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 mb-6">
             <input type="text" value={pencarian} onChange={(e) => setPencarian(e.target.value)} placeholder="🔍 Cari nama outlet, kecamatan, atau kabupaten..." className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {dataTampil.map(o => (
              <div key={o.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 hover:shadow-md transition-all flex flex-col justify-between group">
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <h3 className="font-extrabold text-slate-800 text-lg uppercase tracking-tight">{o.nama_toko}</h3>
                    <p className="text-sm font-bold text-indigo-600 mt-0.5">👤 {o.pemilik}</p>
                  </div>
                  <div className="bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-lg border border-emerald-200 text-center flex-shrink-0">
                    <p className="text-[9px] font-bold tracking-wider">AKUMULASI LAKU</p>
                    <p className="font-black text-xl leading-tight">{o.total_terjual}</p>
                  </div>
                </div>
                
                <div className="mb-4">
                  <p className="text-xs text-slate-500 flex items-center gap-1.5 mb-1"><span className="text-base">📱</span> {o.no_hp || '-'}</p>
                  <p className="text-xs font-bold text-slate-600 flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-md mt-2">
                    <span className="text-base">📍</span> Kec. {o.kecamatan}, {o.kabupaten}
                  </p>
                </div>
                
                <div className="flex gap-2 border-t border-slate-100 pt-4 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity mt-auto">
                  <button onClick={() => bukaModalEdit(o)} className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 rounded-xl text-sm transition-colors">Edit</button>
                  <button onClick={() => handleHapus(o.id, o.nama_toko)} className="flex-1 bg-red-50 hover:bg-red-100 text-red-600 font-bold py-2 rounded-xl text-sm border border-red-100">Hapus</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ================= MODAL TAMBAH/EDIT ================= */}
      {showModal && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md animate-in fade-in zoom-in duration-200 overflow-hidden">
            <div className="bg-blue-600 p-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-lg">{modalType === 'tambah' ? 'Tambah Outlet' : 'Edit Outlet'}</h3>
              <button onClick={() => setShowModal(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            
            <div className="p-6 space-y-3 max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nama Toko & Pemilik</label>
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" value={form.nama_toko} onChange={e => setForm({...form, nama_toko: e.target.value})} placeholder="Nama Toko..." className="w-full bg-slate-50 border p-2.5 rounded-xl font-bold text-sm" />
                  <input type="text" value={form.pemilik} onChange={e => setForm({...form, pemilik: e.target.value})} placeholder="Pemilik..." className="w-full bg-slate-50 border p-2.5 rounded-xl font-bold text-sm" />
                </div>
              </div>
              
              {/* OPSI WILAYAH OTOMATIS BERSARANG (CASCADING) */}
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Wilayah (Kabupaten & Kecamatan)</label>
                <div className="grid grid-cols-2 gap-2">
                  {/* Pilihan Kabupaten */}
                  <select 
                    value={form.kabupaten} 
                    onChange={e => setForm({...form, kabupaten: e.target.value, kecamatan: ''})} 
                    className="w-full bg-slate-50 border p-2.5 rounded-xl font-bold text-sm text-blue-700"
                  >
                    {Object.keys(DATA_WILAYAH).map(kab => (
                      <option key={kab} value={kab}>{kab}</option>
                    ))}
                  </select>
                  
                  {/* Pilihan Kecamatan menyesuaikan Kabupaten */}
                  <select 
                    value={form.kecamatan} 
                    onChange={e => setForm({...form, kecamatan: e.target.value})} 
                    className="w-full bg-slate-50 border p-2.5 rounded-xl font-bold text-sm text-blue-700"
                  >
                    <option value="" disabled>-- Pilih Kecamatan --</option>
                    {form.kabupaten && DATA_WILAYAH[form.kabupaten].map(kec => (
                      <option key={kec} value={kec}>{kec}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nomor HP</label>
                <input type="tel" value={form.no_hp} onChange={e => setForm({...form, no_hp: e.target.value})} placeholder="0812xxxx" className="w-full bg-slate-50 border p-2.5 rounded-xl font-bold text-sm" />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Alamat Lengkap</label>
                <textarea value={form.alamat} onChange={e => setForm({...form, alamat: e.target.value})} placeholder="Nama jalan, desa..." rows="2" className="w-full bg-slate-50 border p-2.5 rounded-xl font-bold text-sm resize-none"></textarea>
              </div>
              
              <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 mt-2">
                <label className="block text-xs font-bold text-emerald-800 mb-1">Akumulasi Awal (Pcs)</label>
                <input type="number" value={form.total_terjual} onChange={e => setForm({...form, total_terjual: e.target.value})} className="w-full bg-white border border-emerald-300 p-2 rounded-xl font-black text-emerald-700" />
              </div>
              
              <button onClick={handleSimpan} className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 rounded-xl font-bold text-sm shadow-md mt-4">Simpan Data Outlet</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Outlet
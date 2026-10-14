import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, doc, updateDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Sales() {
  const navigate = useNavigate()
  const [salesList, setSalesList] = useState([])
  const [pencarian, setPencarian] = useState('')
  
  const [showModal, setShowModal] = useState(false)
  const [activeId, setActiveId] = useState(null)
  
  const [form, setForm] = useState({ nama: '', no_hp: '' })

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'sales'), (snapshot) => {
      setSalesList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })
    return () => unsub()
  }, [])

  const bukaModalEdit = (sales) => {
    setActiveId(sales.id)
    setForm({ nama: sales.nama, no_hp: sales.no_hp })
    setShowModal(true)
  }

  const handleSimpan = async () => {
    try {
      await updateDoc(doc(db, 'sales', activeId), { no_hp: form.no_hp })
      // Juga update di tabel 'users' jika ada
      await updateDoc(doc(db, 'users', activeId), { no_hp: form.no_hp })
      
      Swal.fire('Diperbarui!', 'Nomor kontak sales berhasil diubah.', 'success')
      setShowModal(false)
    } catch (error) { Swal.fire('Gagal', error.message, 'error') }
  }

  const dataTampil = salesList.filter(s => 
    s.nama.toLowerCase().includes(pencarian.toLowerCase()) || 
    (s.no_hp || '').includes(pencarian)
  )

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans">
      
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide hidden sm:block">Kinerja Tim Sales</h1>
        </div>
      </div>

      <div className="p-4 pb-0 z-10 flex-shrink-0">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row gap-3">
          <input type="text" value={pencarian} onChange={(e) => setPencarian(e.target.value)} placeholder="🔍 Cari nama atau nomor HP..." className="flex-1 bg-white border border-slate-200 p-3 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium shadow-sm" />
          <div className="bg-indigo-50 text-indigo-800 px-4 py-3 rounded-xl font-bold text-sm border border-indigo-200 flex items-center justify-center whitespace-nowrap shadow-sm">
            Total: {salesList.length} Sales
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="max-w-5xl mx-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {dataTampil.length === 0 ? (
              <div className="col-span-full text-center py-10 text-slate-400 font-bold bg-white rounded-2xl border border-dashed">Belum ada data tim sales.</div>
            ) : (
              dataTampil.map(s => (
                <div key={s.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 hover:shadow-md transition-all flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-start mb-4">
                      <div className="w-12 h-12 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center font-black text-xl mb-3">
                        {s.nama.charAt(0).toUpperCase()}
                      </div>
                      <span className="bg-slate-100 text-slate-500 text-[10px] font-bold px-2 py-1 rounded">Tim Lapangan</span>
                    </div>
                    <h3 className="font-extrabold text-slate-800 text-lg uppercase tracking-tight line-clamp-1">{s.nama}</h3>
                    <p className="text-sm font-bold text-slate-500 mt-1 flex items-center gap-2">
                      <span>📱</span> {s.no_hp || 'Belum ada nomor'}
                    </p>
                  </div>
                  
                  <div className="mt-5 pt-3 border-t border-slate-100 flex gap-2">
                    <button onClick={() => bukaModalEdit(s)} className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 rounded-xl text-xs transition-colors">Edit Kontak</button>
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
            <div className="bg-indigo-600 p-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-lg">Edit Kontak Sales</h3>
              <button onClick={() => setShowModal(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nama Sales</label>
                <input type="text" disabled={true} value={form.nama} className="w-full bg-slate-100 border border-slate-200 p-3 rounded-xl font-bold text-slate-500 cursor-not-allowed" title="Nama hanya bisa diubah dari menu Manajemen Akun" />
                <p className="text-[10px] font-bold text-slate-400 mt-1">*Nama dikunci. Silakan ubah melalui Manajemen Akun Pegawai.</p>
              </div>
              
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nomor HP / WhatsApp</label>
                <input type="tel" value={form.no_hp} onChange={e => setForm({...form, no_hp: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm" />
              </div>
              
              <button onClick={handleSimpan} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3.5 rounded-xl font-bold shadow-md mt-2">Simpan Perubahan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Sales
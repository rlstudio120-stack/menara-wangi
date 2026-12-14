import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Pelanggan() {
  const navigate = useNavigate()
  
  const userRole = localStorage.getItem('userRole') || 'Kasir'
  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'
  const isAdminOrOwner = isOwner || userRole === 'Admin'

  const [pelangganList, setPelangganList] = useState([])
  const [pencarian, setPencarian] = useState('')
  
  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState('tambah')
  const [activeId, setActiveId] = useState(null)
  
  const [form, setForm] = useState({
    nomor_pelanggan: '',
    nama: '',
    no_hp: '',
    alamat: '',
    total_belanja: 0,
    poin: 0
  })

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'pelanggan'), (snapshot) => {
      setPelangganList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
    })
    return () => unsub()
  }, [])

  const getMaxNomorUrut = () => {
    let maxUrut = 0
    pelangganList.forEach(p => {
      const match = String(p.nomor_pelanggan || '').match(/(\d+)/)
      if (match) {
        const angka = parseInt(match[1], 10)
        if (angka > maxUrut) maxUrut = angka
      }
    })
    return maxUrut
  }

  const generateNomorPelanggan = () => {
    const maxUrut = getMaxNomorUrut()
    const urutanBerikutnya = Math.max(maxUrut + 1, pelangganList.length + 1)
    return `PLG-${String(urutanBerikutnya).padStart(4, '0')}`
  }

  const pelangganTanpaNomor = pelangganList.filter(p => !(p.nomor_pelanggan || '').trim())

  const handleGenerateNomorMassal = async () => {
    if (pelangganTanpaNomor.length === 0) return

    const konfirmasi = await Swal.fire({
      icon: 'question',
      title: 'Beri Nomor Pelanggan Otomatis?',
      html: `Ditemukan <b>${pelangganTanpaNomor.length} pelanggan lama</b> yang belum memiliki nomor.<br/>Sistem akan mengisi nomor urut otomatis (PLG-0001, dst.). Lanjutkan?`,
      showCancelButton: true,
      confirmButtonText: 'Ya, Generate Semua',
      cancelButtonText: 'Batal',
      confirmButtonColor: '#4f46e5'
    })

    if (!konfirmasi.isConfirmed) return

    try {
      Swal.fire({ title: 'Membuat Nomor...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })
      const batch = writeBatch(db)
      let nomorBerikutnya = getMaxNomorUrut() + 1

      const urutLama = [...pelangganTanpaNomor].sort((a, b) =>
        (a.nama || '').localeCompare(b.nama || '', 'id')
      )

      urutLama.forEach(p => {
        const kodeBaru = `PLG-${String(nomorBerikutnya).padStart(4, '0')}`
        batch.update(doc(db, 'pelanggan', p.id), { nomor_pelanggan: kodeBaru })
        nomorBerikutnya++
      })

      await batch.commit()
      Swal.fire('Berhasil!', `${urutLama.length} pelanggan lama kini sudah memiliki nomor pelanggan.`, 'success')
    } catch (error) {
      Swal.fire('Gagal', error.message, 'error')
    }
  }

  const bukaModalTambah = () => {
    setModalType('tambah')
    setForm({
      nomor_pelanggan: generateNomorPelanggan(),
      nama: '',
      no_hp: '',
      alamat: '',
      total_belanja: 0,
      poin: 0
    })
    setShowModal(true)
  }

  const bukaModalEdit = (pelanggan) => {
    setModalType('edit')
    setActiveId(pelanggan.id)
    setForm({
      nomor_pelanggan: pelanggan.nomor_pelanggan || generateNomorPelanggan(),
      nama: pelanggan.nama || '',
      no_hp: pelanggan.no_hp || '',
      alamat: pelanggan.alamat || '',
      total_belanja: pelanggan.total_belanja || 0,
      poin: pelanggan.poin || 0
    })
    setShowModal(true)
  }

  const handleSimpan = async () => {
    const nomorBersih = (form.nomor_pelanggan || '').trim().toUpperCase()
    const namaBersih = (form.nama || '').trim()

    if (!nomorBersih) return Swal.fire('Oops...', 'Nomor Pelanggan wajib diisi!', 'error')
    if (!namaBersih) return Swal.fire('Oops...', 'Nama Pelanggan wajib diisi!', 'error')

    const duplikatNomor = pelangganList.find(
      p => (p.nomor_pelanggan || '').trim().toUpperCase() === nomorBersih &&
        (modalType === 'tambah' || p.id !== activeId)
    )
    if (duplikatNomor) {
      return Swal.fire(
        'Nomor Sudah Dipakai!',
        `Nomor ${nomorBersih} sudah digunakan oleh pelanggan ${duplikatNomor.nama}.`,
        'warning'
      )
    }

    try {
      if (modalType === 'tambah') {
        const payloadTambah = {
          nomor_pelanggan: nomorBersih,
          nama: namaBersih,
          no_hp: (form.no_hp || '').trim(),
          alamat: (form.alamat || '').trim(),
          total_belanja: isAdminOrOwner ? (Number(form.total_belanja) || 0) : 0,
          poin: isAdminOrOwner ? (Number(form.poin) || 0) : 0,
          tanggal_daftar: new Date().toISOString()
        }
        await addDoc(collection(db, 'pelanggan'), payloadTambah)
        Swal.fire('Berhasil!', `Pelanggan [${nomorBersih}] ${namaBersih} ditambahkan.`, 'success')
      } else {
        const payloadEdit = {
          nomor_pelanggan: nomorBersih,
          nama: namaBersih,
          no_hp: (form.no_hp || '').trim(),
          alamat: (form.alamat || '').trim()
        }
        if (isAdminOrOwner) {
          payloadEdit.total_belanja = Number(form.total_belanja) || 0
          payloadEdit.poin = Number(form.poin) || 0
        }
        await updateDoc(doc(db, 'pelanggan', activeId), payloadEdit)
        Swal.fire('Diperbarui!', 'Data pelanggan berhasil diubah.', 'success')
      }
      setShowModal(false)
    } catch (error) {
      Swal.fire('Gagal', error.message, 'error')
    }
  }

  const handleHapus = (id, nama) => {
    Swal.fire({
      title: 'Hapus Pelanggan?',
      text: `Yakin menghapus data ${nama}?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Ya, Hapus!'
    }).then(async (result) => {
      if (result.isConfirmed) {
        await deleteDoc(doc(db, 'pelanggan', id))
        Swal.fire('Terhapus!', '', 'success')
      }
    })
  }

  const dataTampil = pelangganList
    .filter(p => {
      const kata = pencarian.toLowerCase()
      return (
        (p.nomor_pelanggan || '').toLowerCase().includes(kata) ||
        (p.nama || '').toLowerCase().includes(kata) ||
        (p.no_hp && p.no_hp.includes(pencarian)) ||
        (p.alamat && p.alamat.toLowerCase().includes(kata))
      )
    })
    .sort((a, b) => (a.nomor_pelanggan || 'ZZZ').localeCompare(b.nomor_pelanggan || 'ZZZ', 'id', { numeric: true }))

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans">
      
      <div className="bg-slate-900 text-white shadow-lg p-4 flex justify-between items-center gap-2 z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 p-2 rounded-full transition-colors border border-slate-700 shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold tracking-wide hidden sm:block">Database Pelanggan</h1>
        </div>

        <div className="flex items-center gap-2">
          {pelangganTanpaNomor.length > 0 && (
            <button
              onClick={handleGenerateNomorMassal}
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 rounded-xl font-bold text-xs sm:text-sm shadow-md transition-all flex items-center gap-1.5"
              title="Isi nomor otomatis untuk semua pelanggan lama yang belum bernomor"
            >
              <span>🔢</span> Beri Nomor ({pelangganTanpaNomor.length})
            </button>
          )}
          <button onClick={bukaModalTambah} className="bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white px-4 py-2 rounded-xl font-bold text-xs sm:text-sm shadow-md transition-all hover:scale-[1.02]">
            + Pelanggan Baru
          </button>
        </div>
      </div>

      <div className="p-4 pb-0 z-10 flex-shrink-0">
        <div className="max-w-4xl mx-auto">
          <input
            type="text"
            value={pencarian}
            onChange={(e) => setPencarian(e.target.value)}
            placeholder="🔍 Cari nomor pelanggan (PLG-...), nama, HP, atau alamat..."
            className="w-full bg-white border border-slate-200 p-3 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium shadow-sm"
          />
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
                    <div className="flex justify-between items-start gap-2 mb-2">
                      <div className="min-w-0">
                        <span className="inline-block bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-black px-2 py-0.5 rounded-md mb-1">
                          {p.nomor_pelanggan || 'TANPA NOMOR'}
                        </span>
                        <h3 className="font-extrabold text-slate-800 text-lg uppercase tracking-tight leading-tight break-words">{p.nama}</h3>
                      </div>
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
                      
                      {isOwner && (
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
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md animate-in fade-in zoom-in duration-200 overflow-hidden max-h-[92vh] flex flex-col">
            <div className="bg-emerald-600 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg">{modalType === 'tambah' ? 'Tambah Pelanggan' : 'Edit Pelanggan'}</h3>
              <button onClick={() => setShowModal(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            
            <div className="p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nomor Pelanggan <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  value={form.nomor_pelanggan}
                  onChange={e => setForm({ ...form, nomor_pelanggan: e.target.value.toUpperCase() })}
                  placeholder="Contoh: PLG-0001"
                  className="w-full bg-indigo-50/70 border border-indigo-200 p-3 rounded-xl focus:ring-2 focus:ring-indigo-500 font-black text-indigo-800 text-sm outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nama Lengkap <span className="text-red-500">*</span></label>
                <input
                  type="text"
                  value={form.nama}
                  onChange={e => setForm({ ...form, nama: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:ring-2 focus:ring-emerald-500 font-bold text-slate-800 outline-none"
                />
              </div>
              
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nomor HP / WhatsApp</label>
                <input
                  type="tel"
                  value={form.no_hp}
                  onChange={e => setForm({ ...form, no_hp: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Alamat Pengiriman (Online)</label>
                <textarea
                  value={form.alamat}
                  onChange={e => setForm({ ...form, alamat: e.target.value })}
                  rows="2"
                  placeholder="Jalan, Desa, Kecamatan..."
                  className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm resize-none outline-none"
                ></textarea>
              </div>

              {/* POIN & NOMINAL BELANJA: HANYA BISA DIUBAH ADMIN & OWNER, KASIR HANYA MELIHAT */}
              {isAdminOrOwner ? (
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200">
                    <label className="block text-[10px] font-bold text-emerald-800 mb-1 uppercase">Total Belanja (Rp)</label>
                    <input
                      type="number"
                      value={form.total_belanja}
                      onChange={e => setForm({ ...form, total_belanja: e.target.value })}
                      className="w-full bg-white border border-emerald-300 p-2 rounded-lg font-black text-emerald-700"
                    />
                  </div>
                  <div className="bg-amber-50 p-3 rounded-xl border border-amber-200">
                    <label className="block text-[10px] font-bold text-amber-800 mb-1 uppercase">Poin Member</label>
                    <input
                      type="number"
                      value={form.poin}
                      onChange={e => setForm({ ...form, poin: e.target.value })}
                      className="w-full bg-white border border-amber-300 p-2 rounded-lg font-black text-amber-700"
                    />
                  </div>
                </div>
              ) : (
                modalType === 'edit' && (
                  <div className="space-y-1.5 pt-2">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-slate-100 p-3 rounded-xl border border-slate-200">
                        <span className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">Total Belanja</span>
                        <span className="font-black text-emerald-700 text-base">
                          Rp {(Number(form.total_belanja) || 0).toLocaleString('id-ID')}
                        </span>
                      </div>
                      <div className="bg-slate-100 p-3 rounded-xl border border-slate-200">
                        <span className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">Poin Member</span>
                        <span className="font-black text-amber-700 text-base">
                          {Number(form.poin) || 0} Poin
                        </span>
                      </div>
                    </div>
                    <p className="text-[10px] font-bold text-slate-400 text-center">
                      🔒 Perubahan poin & nominal belanja hanya dapat dilakukan oleh Admin / Owner.
                    </p>
                  </div>
                )
              )}
              
              <button onClick={handleSimpan} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 rounded-xl font-bold shadow-md mt-2">
                Simpan Data Pelanggan
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Pelanggan
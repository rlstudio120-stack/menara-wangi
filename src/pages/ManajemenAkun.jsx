import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, doc, setDoc, updateDoc } from 'firebase/firestore'
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth'
import { getApp, getApps, initializeApp } from 'firebase/app'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function ManajemenAkun() {
  const navigate = useNavigate()
  const userRole = localStorage.getItem('userRole') || 'Kasir'
  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'
  const isSuperAdmin = localStorage.getItem('userNama') === 'Owner / Super Admin'

  const [usersList, setUsersList] = useState([])
  const [pencarian, setPencarian] = useState('')

  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState('tambah')
  const [activeId, setActiveId] = useState(null)

  const [form, setForm] = useState({
    username: '',
    password: '',
    nama_lengkap: '',
    no_hp: '',
    role: 'Kasir',
    status: 'Aktif',
    tanggal_gajian: 1,
    gaji_pokok: 500000,
    uang_makan: 15000,
    bonus_omset: 100000
  })

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'users'), (snapshot) => {
      setUsersList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
    })
    return () => unsub()
  }, [])

  if (!isOwner) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-slate-100 p-4">
        <div className="bg-white p-8 rounded-3xl shadow-xl text-center max-w-sm w-full border border-red-100">
          <div className="text-5xl mb-4">⛔</div>
          <h1 className="text-xl font-bold mb-2">Akses Terlarang</h1>
          <p className="text-sm text-slate-500 mb-6">Manajemen Akun hanya boleh diakses oleh Owner.</p>
          <button onClick={() => navigate('/dashboard')} className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold">Kembali</button>
        </div>
      </div>
    )
  }

  const formatRupiah = (angka) => Math.round(angka || 0).toLocaleString('id-ID')
  const fnNum = (val, key) => setForm({ ...form, [key]: Number(val.replace(/\D/g, '')) })

  const bukaModalTambah = () => {
    setModalType('tambah')
    setForm({
      username: '',
      password: '',
      nama_lengkap: '',
      no_hp: '',
      role: 'Kasir',
      status: 'Aktif',
      tanggal_gajian: 1,
      gaji_pokok: 500000,
      uang_makan: 15000,
      bonus_omset: 100000
    })
    setShowModal(true)
  }

  const bukaModalEdit = (user) => {
    setModalType('edit')
    setActiveId(user.id)
    setForm({
      username: user.username,
      password: '',
      nama_lengkap: user.nama_lengkap,
      no_hp: user.no_hp || '',
      role: user.role,
      status: user.status,
      tanggal_gajian: Number(user.tanggal_gajian) || 1,
      gaji_pokok: Number(user.gaji_pokok) || 500000,
      uang_makan: Number(user.uang_makan) || 15000,
      bonus_omset: user.bonus_omset !== undefined ? Number(user.bonus_omset) : 100000
    })
    setShowModal(true)
  }

  const handleSimpan = async () => {
    if (!form.username || !form.nama_lengkap) return Swal.fire('Error', 'Username dan Nama wajib diisi!', 'error')

    const dataGaji = (form.role === 'Admin' || form.role === 'Kasir')
      ? {
          tanggal_gajian: Math.min(28, Math.max(1, Number(form.tanggal_gajian) || 1)),
          gaji_pokok: Number(form.gaji_pokok) || 0,
          uang_makan: Number(form.uang_makan) || 0,
          bonus_omset: Number(form.bonus_omset) || 0
        }
      : {}

    Swal.showLoading()
    try {
      if (modalType === 'tambah') {
        if (!form.password || form.password.length < 6) return Swal.fire('Error', 'Password minimal 6 karakter!', 'error')

        const usernameBersih = form.username.replace(/\s+/g, '').toLowerCase()
        const formatEmail = `${usernameBersih}@menarawangi.app`

        const secondaryApp = getApps().find(app => app.name === 'SecondaryApp') || initializeApp(getApp().options, 'SecondaryApp')
        const secondaryAuth = getAuth(secondaryApp)

        const userCred = await createUserWithEmailAndPassword(secondaryAuth, formatEmail, form.password)
        const uid = userCred.user.uid

        await setDoc(doc(db, 'users', uid), {
          uid,
          username: usernameBersih,
          nama_lengkap: form.nama_lengkap,
          no_hp: form.no_hp,
          role: form.role,
          status: form.status,
          ...dataGaji,
          dibuat_pada: new Date().toISOString()
        })

        await signOut(secondaryAuth)

        setShowModal(false)
        Swal.fire('Akun Tercipta!', `Akun <b>${form.nama_lengkap}</b> (${form.role}) berhasil ditambahkan.`, 'success')
      } else {
        await updateDoc(doc(db, 'users', activeId), {
          nama_lengkap: form.nama_lengkap,
          no_hp: form.no_hp,
          role: form.role,
          status: form.status,
          ...dataGaji
        })

        Swal.fire('Tersimpan', 'Profil & pengaturan gaji pegawai diperbarui!', 'success')
        setShowModal(false)
      }
    } catch (error) {
      if (error.code === 'auth/email-already-in-use') {
        Swal.fire('Gagal', 'Username ini sudah dipakai orang lain!', 'error')
      } else {
        Swal.fire('Gagal', error.message, 'error')
      }
    }
  }

  const toggleStatus = async (user) => {
    const statusBaru = user.status === 'Aktif' ? 'Nonaktif' : 'Aktif'
    const konfirmasi = await Swal.fire({
      title: `${statusBaru}kan Akun?`,
      text: `Apakah Anda yakin ingin mengubah status ${user.nama_lengkap}?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: `Ya, ${statusBaru}kan!`
    })

    if (konfirmasi.isConfirmed) {
      await updateDoc(doc(db, 'users', user.id), { status: statusBaru })
      Swal.fire('Berhasil!', `Akun sekarang ${statusBaru}.`, 'success')
    }
  }

  const dataTampil = usersList.filter(u => {
    const cocokPencarian = (u.nama_lengkap || '').toLowerCase().includes(pencarian.toLowerCase()) ||
      (u.username || '').toLowerCase().includes(pencarian.toLowerCase()) ||
      (u.role || '').toLowerCase().includes(pencarian.toLowerCase())
    const cocokHakAkses = isSuperAdmin ? true : u.role !== 'Owner'
    return cocokPencarian && cocokHakAkses
  })

  const getRoleBadge = (role) => {
    if (role === 'Owner') return 'bg-amber-100 text-amber-700'
    if (role === 'Admin') return 'bg-indigo-100 text-indigo-700 border border-indigo-200'
    return 'bg-emerald-100 text-emerald-700'
  }

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative">
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide">Manajemen Akun & Gaji</h1>
        </div>
        <button onClick={bukaModalTambah} className="bg-gradient-to-r from-emerald-500 to-teal-600 text-white px-5 py-2 rounded-xl font-bold shadow-md hover:scale-105 transition-all">+ Akun Baru</button>
      </div>

      <div className="p-4 border-b border-slate-200 bg-white">
        <input type="text" placeholder="🔍 Cari nama, username, atau posisi..." value={pencarian} onChange={e => setPencarian(e.target.value)} className="w-full max-w-2xl bg-slate-50 border border-slate-200 p-3 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium" />
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50">
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {isSuperAdmin ? (
            <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-2xl shadow-sm border border-slate-700 p-5 flex flex-col justify-between text-white relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-indigo-500 opacity-20 rounded-full blur-2xl transform translate-x-1/2 -translate-y-1/2"></div>
              <div className="flex justify-between items-start mb-4 relative z-10">
                <div>
                  <span className="bg-blue-500 text-white text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider mb-2 inline-block">Developer Sistem</span>
                  <h3 className="font-black text-xl">Super Admin</h3>
                </div>
                <span className="text-4xl drop-shadow-lg">💻</span>
              </div>
              <p className="text-xs text-slate-300 font-bold bg-slate-800/80 p-2.5 rounded-lg border border-slate-700 relative z-10">*Akun Anda (Developer) memiliki akses mutlak untuk membuat atau mengedit klien (Owner).</p>
            </div>
          ) : (
            <div className="bg-gradient-to-br from-amber-500 to-amber-700 rounded-2xl shadow-sm border border-amber-600 p-5 flex flex-col justify-between text-white relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-yellow-300 opacity-20 rounded-full blur-2xl transform translate-x-1/2 -translate-y-1/2"></div>
              <div className="flex justify-between items-start mb-4 relative z-10">
                <div>
                  <span className="bg-amber-900/50 text-amber-100 text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider mb-2 inline-block backdrop-blur-sm border border-amber-400/30">Pemilik Bisnis</span>
                  <h3 className="font-black text-xl">Owner Sistem</h3>
                </div>
                <span className="text-4xl drop-shadow-lg transform -rotate-12">👑</span>
              </div>
              <p className="text-xs text-amber-50 font-bold bg-amber-900/40 p-2.5 rounded-lg border border-amber-500/50 relative z-10">*Anda adalah Owner. Atur akun Admin & Kasir beserta tanggal gajian dan nominal gajinya di sini.</p>
            </div>
          )}

          {dataTampil.map(user => (
            <div key={user.id} className={`bg-white rounded-2xl shadow-sm border p-5 flex flex-col justify-between transition-all ${user.status === 'Nonaktif' ? 'border-red-300 bg-red-50/30 grayscale-[50%]' : 'border-slate-200'}`}>
              <div>
                <div className="flex justify-between items-start mb-3">
                  <span className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider ${getRoleBadge(user.role)}`}>
                    {user.role}
                  </span>
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded flex items-center gap-1 cursor-pointer ${user.status === 'Aktif' ? 'bg-blue-100 text-blue-700 hover:bg-blue-200' : 'bg-red-100 text-red-700 hover:bg-red-200'}`} onClick={() => toggleStatus(user)} title="Klik untuk mengubah status">
                    <span className={`w-2 h-2 rounded-full ${user.status === 'Aktif' ? 'bg-blue-500' : 'bg-red-500'}`}></span>
                    {user.status}
                  </span>
                </div>
                <h3 className="font-black text-slate-800 text-lg">{user.nama_lengkap}</h3>
                <p className="text-sm font-bold text-slate-500 mb-1">🔑 @{user.username}</p>
                {user.no_hp && <p className="text-xs font-bold text-slate-400">📱 {user.no_hp}</p>}

                {(user.role === 'Admin' || user.role === 'Kasir') && (
                  <div className="mt-3 pt-3 border-t border-slate-100 space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-slate-400 font-bold">📅 Tanggal Gajian</span>
                      <span className="font-black text-indigo-700">Setiap Tgl {user.tanggal_gajian || 1}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400 font-bold">💵 Gaji Pokok</span>
                      <span className="font-black text-slate-700">Rp {formatRupiah(user.gaji_pokok || 500000)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400 font-bold">🍚 Uang Makan</span>
                      <span className="font-bold text-emerald-700">Rp {formatRupiah(user.uang_makan || 15000)}/hr</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex gap-2">
                <button onClick={() => bukaModalEdit(user)} className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 rounded-xl text-xs transition-colors">Edit Profil & Gaji</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {showModal && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in duration-200">
            <div className="bg-indigo-600 p-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-lg">{modalType === 'tambah' ? 'Buat Akun Baru' : 'Edit Profil & Gaji'}</h3>
              <button onClick={() => setShowModal(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Pilih Jabatan</label>
                  <select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })} className="w-full bg-slate-50 border p-3 rounded-xl font-bold text-sm">
                    {isSuperAdmin && <option value="Owner">Owner (Pemilik)</option>}
                    <option value="Admin">Admin Toko</option>
                    <option value="Kasir">Kasir Toko</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Status Login</label>
                  <select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })} className={`w-full border p-3 rounded-xl font-bold text-sm ${form.status === 'Aktif' ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-red-50 text-red-700 border-red-200'}`}>
                    <option value="Aktif">Aktif (Bisa Login)</option>
                    <option value="Nonaktif">Nonaktif (Diblokir)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nama Lengkap Tampil</label>
                <input type="text" value={form.nama_lengkap} onChange={e => setForm({ ...form, nama_lengkap: e.target.value })} placeholder="Contoh: Budi Jatmiko" className="w-full bg-slate-50 border p-3 rounded-xl font-bold text-slate-800" />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nomor WhatsApp / HP</label>
                <input type="tel" value={form.no_hp} onChange={e => setForm({ ...form, no_hp: e.target.value })} placeholder="0812xxxx" className="w-full bg-slate-50 border p-3 rounded-xl font-bold text-slate-800" />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Username Login {modalType === 'edit' && '(Tidak bisa diubah)'}</label>
                <input type="text" disabled={modalType === 'edit'} value={form.username} onChange={e => setForm({ ...form, username: e.target.value.toLowerCase() })} placeholder="Tanpa spasi (misal: budi123)" className="w-full bg-slate-50 border p-3 rounded-xl font-bold text-slate-800 disabled:opacity-50" />
              </div>

              {modalType === 'tambah' && (
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Password (Min. 6 Karakter)</label>
                  <input type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="••••••" className="w-full bg-slate-50 border p-3 rounded-xl font-bold text-slate-800" />
                </div>
              )}

              {(form.role === 'Admin' || form.role === 'Kasir') && (
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <h4 className="text-xs font-black text-indigo-800 uppercase tracking-wider">💰 Pengaturan Gaji Karyawan Ini</h4>

                  <div className="bg-indigo-50 p-3 rounded-xl border border-indigo-200">
                    <label className="block text-[10px] font-bold text-indigo-800 mb-1 uppercase">Tanggal Gajian Tiap Bulan</label>
                    <select
                      value={form.tanggal_gajian}
                      onChange={e => setForm({ ...form, tanggal_gajian: Number(e.target.value) })}
                      className="w-full bg-white border border-indigo-300 p-2.5 rounded-lg font-black text-indigo-800 text-sm outline-none"
                    >
                      {Array.from({ length: 28 }, (_, i) => i + 1).map(tgl => (
                        <option key={tgl} value={tgl}>Setiap Tanggal {tgl}</option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">Gaji Pokok (Rp)</label>
                      <input type="text" inputMode="numeric" value={form.gaji_pokok.toLocaleString('id-ID')} onChange={e => fnNum(e.target.value, 'gaji_pokok')} className="w-full bg-slate-50 border p-2.5 rounded-xl font-black text-slate-800" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">Uang Makan / Hr (Rp)</label>
                      <input type="text" inputMode="numeric" value={form.uang_makan.toLocaleString('id-ID')} onChange={e => fnNum(e.target.value, 'uang_makan')} className="w-full bg-slate-50 border p-2.5 rounded-xl font-black text-emerald-700" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Bonus Target Omzet Toko (Rp, isi 0 jika tidak ada)</label>
                    <input type="text" inputMode="numeric" value={form.bonus_omset.toLocaleString('id-ID')} onChange={e => fnNum(e.target.value, 'bonus_omset')} className="w-full bg-slate-50 border p-2.5 rounded-xl font-black text-indigo-700" />
                  </div>
                </div>
              )}

              <button onClick={handleSimpan} className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3.5 rounded-xl font-bold shadow-md mt-4">Simpan Akun</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default ManajemenAkun
import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc } from 'firebase/firestore'
import { db, auth } from '../firebase'
import Swal from 'sweetalert2'
import * as XLSX from 'xlsx' // <-- BARU: Library untuk Excel

const DATA_WILAYAH = {
  "Bangkalan": ["Arosbaya", "Bangkalan", "Blega", "Burneh", "Galis", "Geger", "Kamal", "Klampis", "Kokop", "Konang", "Kwanyar", "Labang", "Modung", "Sepulu", "Socah", "Tanah Merah", "Tanjung Bumi", "Tragah"],
  "Sampang": ["Banyuates", "Camplong", "Jrengik", "Karang Penang", "Kedungdung", "Ketapang", "Omben", "Pangarengan", "Robatal", "Sampang", "Sokobanah", "Sreseh", "Tambelangan", "Torjun"],
  "Pamekasan": ["Batumarmar", "Galis", "Kadur", "Larangan", "Pademawu", "Pamekasan", "Palengaan", "Pasean", "Proppo", "Tlanakan", "Waru", "Pakong", "Pegantenan"],
  "Sumenep": ["Ambunten", "Arjasa", "Batang-Batang", "Batuan", "Batuputih", "Bluto", "Dasuk", "Dungkek", "Ganding", "Gapura", "Gayam", "Giligenting", "Guluk-Guluk", "Kalianget", "Kangayan", "Kota Sumenep", "Lenteng", "Manding", "Masalembu", "Nonggunong", "Pasongsongan", "Pragaan", "Raas", "Rubaru", "Sapeken", "Saronggi", "Talango"]
}

function Outlet() {
  const navigate = useNavigate()
  const fileInputRef = useRef(null) // Referensi untuk input file tersembunyi
  
  const [outletList, setOutletList] = useState([])
  const [pencarian, setPencarian] = useState('')
  const [filterKab, setFilterKab] = useState('Semua') 
  const [viewMode, setViewMode] = useState('list') 

  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState('tambah')
  const [activeId, setActiveId] = useState(null)
  
  const userAktif = auth.currentUser ? auth.currentUser.email : 'Sistem'

  const [form, setForm] = useState({ 
    nama_toko: '', pemilik: '', no_hp: '', alamat: '', 
    kabupaten: 'Pamekasan', kecamatan: '', total_terjual: 0,
    diinput_oleh: userAktif 
  })

  useEffect(() => {
    const unsubOut = onSnapshot(collection(db, 'outlets'), (snapshot) => {
      setOutletList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })
    return () => unsubOut()
  }, [])

  // ================= FITUR EXCEL (BARU) =================

  // 1. Fungsi Download Template
  const downloadTemplate = () => {
    // Definisi kolom sesuai struktur database kita
    const dataTemplate = [{
      Nama_Toko: "Toko Barokah Contoh",
      Pemilik: "Bapak Budi",
      Kabupaten: "Pamekasan",
      Kecamatan: "Pademawu",
      No_HP: "081234567890",
      Alamat: "Jl. Raya Pademawu No. 1",
      Akumulasi_Awal: 0
    }]

    const worksheet = XLSX.utils.json_to_sheet(dataTemplate)
    
    // Melebarkan kolom secara otomatis agar rapi saat dibuka
    worksheet['!cols'] = [{wch: 25}, {wch: 20}, {wch: 15}, {wch: 15}, {wch: 15}, {wch: 30}, {wch: 15}]

    const workbook = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook, worksheet, "Data_Outlet")
    XLSX.writeFile(workbook, "Template_Import_Outlet.xlsx")
  }

  // 2. Fungsi Proses Upload Excel
  const handleFileUpload = (e) => {
    const file = e.target.files[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = async (event) => {
      try {
        const data = new Uint8Array(event.target.result)
        const workbook = XLSX.read(data, { type: 'array' })
        const sheetName = workbook.SheetNames[0]
        const worksheet = workbook.Sheets[sheetName]
        const json = XLSX.utils.sheet_to_json(worksheet)

        if (json.length === 0) {
          return Swal.fire('Kosong', 'File Excel Anda kosong!', 'warning')
        }

        const konfirmasi = await Swal.fire({
          title: 'Siap Mengimpor?',
          html: `Ditemukan <b>${json.length}</b> data outlet di dalam file Excel.<br/>Lanjutkan proses import?`,
          icon: 'question',
          showCancelButton: true,
          confirmButtonText: 'Ya, Import Sekarang!'
        })

        if (konfirmasi.isConfirmed) {
          // Tampilkan loading karena upload ratusan data butuh 1-2 detik
          Swal.fire({ title: 'Memproses...', text: 'Jangan tutup halaman ini.', allowOutsideClick: false })
          Swal.showLoading()

          let sukses = 0
          let gagal = 0

          // Looping data Excel untuk dimasukkan ke Firebase
          for (const row of json) {
            try {
              if (row.Nama_Toko) { // Pastikan kolom nama toko tidak kosong
                await addDoc(collection(db, 'outlets'), {
                  nama_toko: row.Nama_Toko || 'Tanpa Nama',
                  pemilik: row.Pemilik || '-',
                  kabupaten: row.Kabupaten || 'Pamekasan',
                  kecamatan: row.Kecamatan || '-',
                  no_hp: row.No_HP ? String(row.No_HP) : '', // Pastikan jadi text
                  alamat: row.Alamat || '-',
                  total_terjual: Number(row.Akumulasi_Awal) || 0,
                  diinput_oleh: userAktif, // Tercatat masuk oleh orang yg meng-upload
                  tanggal_input: new Date().toISOString()
                })
                sukses++
              }
            } catch (err) { gagal++ }
          }

          Swal.fire({
            icon: 'success',
            title: 'Selesai!',
            html: `Berhasil tersimpan: <b>${sukses}</b> Outlet.<br/>Gagal: <b>${gagal}</b>.`
          })
        }
      } catch (error) {
        Swal.fire('Error File', 'Terjadi kesalahan saat membaca file Excel.', 'error')
      }
      
      // Kosongkan input agar bisa upload file yang sama jika diperlukan
      e.target.value = null 
    }
    reader.readAsArrayBuffer(file)
  }

  // ================= FUNGSI CRUD STANDAR =================
  const bukaModalTambah = () => {
    setModalType('tambah')
    setForm({ nama_toko: '', pemilik: '', no_hp: '', alamat: '', kabupaten: 'Pamekasan', kecamatan: '', total_terjual: 0, diinput_oleh: userAktif })
    setShowModal(true)
  }

  const bukaModalEdit = (outlet) => {
    setModalType('edit')
    setActiveId(outlet.id)
    setForm({ 
      nama_toko: outlet.nama_toko, pemilik: outlet.pemilik, no_hp: outlet.no_hp, alamat: outlet.alamat, 
      kabupaten: outlet.kabupaten || 'Pamekasan', kecamatan: outlet.kecamatan || '', 
      total_terjual: outlet.total_terjual || 0,
      diinput_oleh: outlet.diinput_oleh || 'Sistem Lama' 
    })
    setShowModal(true)
  }

  const handleSimpan = async () => {
    if (!form.nama_toko || !form.pemilik || !form.kecamatan) return Swal.fire('Oops...', 'Nama Toko, Pemilik, dan Kecamatan wajib diisi!', 'error')

    try {
      if (modalType === 'tambah') {
        await addDoc(collection(db, 'outlets'), { ...form, total_terjual: Number(form.total_terjual) || 0, tanggal_input: new Date().toISOString() })
        Swal.fire('Berhasil!', 'Outlet baru ditambahkan.', 'success')
      } else {
        await updateDoc(doc(db, 'outlets', activeId), { ...form, total_terjual: Number(form.total_terjual) })
        Swal.fire('Diperbarui!', 'Data outlet berhasil diubah.', 'success')
      }
      setShowModal(false)
    } catch (error) { Swal.fire('Gagal', error.message, 'error') }
  }

  const handleHapus = (id, nama_toko) => {
    Swal.fire({
      title: 'Hapus Outlet?', text: `Yakin hapus data ${nama_toko}?`, icon: 'warning',
      showCancelButton: true, confirmButtonColor: '#ef4444', confirmButtonText: 'Ya, Hapus!'
    }).then(async (result) => {
      if (result.isConfirmed) {
        await deleteDoc(doc(db, 'outlets', id))
        Swal.fire('Terhapus!', '', 'success')
      }
    })
  }

  const dataTampil = outletList.filter(o => {
    const cocokKab = filterKab === 'Semua' ? true : o.kabupaten === filterKab
    const cocokCari = o.nama_toko.toLowerCase().includes(pencarian.toLowerCase()) || 
                      o.kecamatan?.toLowerCase().includes(pencarian.toLowerCase()) ||
                      o.diinput_oleh?.toLowerCase().includes(pencarian.toLowerCase())
    return cocokKab && cocokCari
  })

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative overflow-hidden">
      
      {/* HEADER UTAMA */}
      <div className="bg-white shadow-sm p-4 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide">Database Outlet</h1>
        </div>
        
        {/* GRUP TOMBOL AKSI: DOWNLOAD TEMPLATE, UPLOAD EXCEL, TAMBAH MANUAL */}
        <div className="flex flex-wrap gap-2 w-full md:w-auto">
          {/* Input file Excel tersembunyi */}
          <input type="file" accept=".xlsx, .xls" ref={fileInputRef} onChange={handleFileUpload} className="hidden" />
          
          <button onClick={downloadTemplate} className="flex-1 md:flex-none bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 px-3 py-2 rounded-xl font-bold text-xs md:text-sm shadow-sm transition-all">
            ⬇️ Template Excel
          </button>
          <button onClick={() => fileInputRef.current.click()} className="flex-1 md:flex-none bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 px-3 py-2 rounded-xl font-bold text-xs md:text-sm shadow-sm transition-all">
            ⬆️ Upload Excel
          </button>
          <button onClick={bukaModalTambah} className="w-full md:w-auto bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-4 py-2 rounded-xl font-bold text-sm shadow-md transition-all hover:scale-[1.02]">
            + Input Manual
          </button>
        </div>
      </div>

      {/* FILTER & TOGGLE VIEW */}
      <div className="bg-white border-b border-slate-200 p-3 z-10 flex flex-col lg:flex-row gap-3 shadow-sm flex-shrink-0">
        <div className="flex bg-slate-100 rounded-xl p-1 overflow-x-auto gap-1">
          {['Semua', 'Bangkalan', 'Sampang', 'Pamekasan', 'Sumenep'].map(kab => (
            <button key={kab} onClick={() => setFilterKab(kab)} className={`px-4 py-2 text-xs font-bold rounded-lg whitespace-nowrap transition-all ${filterKab === kab ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-200'}`}>
              {kab}
            </button>
          ))}
        </div>
        
        <div className="flex flex-1 gap-2">
          <input type="text" placeholder="🔍 Cari nama outlet, kecamatan, atau penginput..." value={pencarian} onChange={e => setPencarian(e.target.value)} className="flex-1 bg-slate-50 border border-slate-200 px-4 py-2 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium text-sm w-full min-w-0" />
          <div className="flex bg-slate-100 p-1 rounded-xl shrink-0">
            <button onClick={() => setViewMode('card')} className={`p-2 rounded-lg text-sm transition-all ${viewMode === 'card' ? 'bg-white shadow text-indigo-600' : 'text-slate-500 hover:bg-slate-200'}`}>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z"></path></svg>
            </button>
            <button onClick={() => setViewMode('list')} className={`p-2 rounded-lg text-sm transition-all ${viewMode === 'list' ? 'bg-white shadow text-indigo-600' : 'text-slate-500 hover:bg-slate-200'}`}>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16"></path></svg>
            </button>
          </div>
        </div>
      </div>

      {/* KONTEN OUTLET */}
      <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50/50">
        <div className="max-w-6xl mx-auto">
          {dataTampil.length === 0 ? (
             <div className="text-center py-12 bg-white rounded-2xl border border-slate-200 border-dashed">
               <p className="text-slate-400 font-bold">Tidak ada data outlet ditemukan.</p>
             </div>
          ) : (
            <>
              {/* TAMPILAN KARTU */}
              {viewMode === 'card' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-in fade-in">
                  {dataTampil.map(o => (
                    <div key={o.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 hover:shadow-lg transition-all flex flex-col justify-between group">
                      <div className="flex justify-between items-start mb-3">
                        <div>
                          <h3 className="font-extrabold text-slate-800 text-lg uppercase tracking-tight">{o.nama_toko}</h3>
                          <p className="text-sm font-bold text-indigo-600 mt-0.5">👤 {o.pemilik}</p>
                        </div>
                        <div className="bg-emerald-50 text-emerald-700 px-3 py-1.5 rounded-lg border border-emerald-200 text-center flex-shrink-0">
                          <p className="text-[9px] font-bold tracking-wider">AKUMULASI</p>
                          <p className="font-black text-xl leading-tight">{o.total_terjual}</p>
                        </div>
                      </div>
                      
                      <div className="mb-4 space-y-2">
                        <p className="text-xs font-bold text-slate-600 flex items-center gap-1.5 bg-slate-100 p-1.5 rounded-md">
                          <span className="text-base">📍</span> Kec. {o.kecamatan}, {o.kabupaten}
                        </p>
                        <div className="flex justify-between text-[10px] text-slate-500 font-bold border-t border-slate-100 pt-2">
                          <span>📱 {o.no_hp || '-'}</span>
                          <span className="text-blue-600 bg-blue-50 px-2 py-0.5 rounded">✍️ Oleh: {o.diinput_oleh}</span>
                        </div>
                      </div>
                      
                      <div className="flex gap-2 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity mt-auto">
                        <button onClick={() => bukaModalEdit(o)} className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-2 rounded-xl text-sm transition-colors">Edit</button>
                        <button onClick={() => handleHapus(o.id, o.nama_toko)} className="flex-1 bg-red-50 hover:bg-red-100 text-red-600 font-bold py-2 rounded-xl text-sm border border-red-100">Hapus</button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* TAMPILAN LIST */}
              {viewMode === 'list' && (
                <div className="flex flex-col gap-2 animate-in fade-in">
                  {dataTampil.map(o => (
                    <div key={o.id} className="bg-white rounded-xl shadow-sm border border-slate-200 p-3 md:p-4 flex items-center justify-between gap-4 hover:shadow-md transition-all">
                      
                      <div className="flex-1 min-w-0 pr-2">
                        <h3 className="font-bold text-slate-800 text-sm truncate uppercase">{o.nama_toko} <span className="text-xs text-indigo-500 lowercase capitalize ml-1">({o.pemilik})</span></h3>
                        <div className="flex gap-3 text-[10px] md:text-xs text-slate-500 truncate mt-1">
                          <span>📍 {o.kecamatan}, {o.kabupaten}</span>
                          <span className="hidden sm:inline">📱 {o.no_hp || '-'}</span>
                          <span className="text-blue-600 font-bold">✍️ Oleh: {o.diinput_oleh}</span>
                        </div>
                      </div>
                      
                      <div className="bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-100 shrink-0 text-center">
                        <p className="text-[8px] font-bold text-emerald-600 uppercase">Akumulasi</p>
                        <p className="font-black text-sm text-emerald-700">{o.total_terjual}</p>
                      </div>

                      <div className="flex gap-1.5 shrink-0">
                        <button onClick={() => bukaModalEdit(o)} className="p-2 md:px-4 md:py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg text-xs transition-colors flex items-center" title="Edit">
                          <svg className="w-4 h-4 sm:mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path></svg>
                          <span className="hidden sm:inline">Edit</span>
                        </button>
                        <button onClick={() => handleHapus(o.id, o.nama_toko)} className="p-2 md:px-4 md:py-2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-100 font-bold rounded-lg text-xs transition-colors flex items-center" title="Hapus">
                          <svg className="w-4 h-4 sm:mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                          <span className="hidden sm:inline">Hapus</span>
                        </button>
                      </div>

                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ================= MODAL TAMBAH/EDIT MANUAL ================= */}
      {showModal && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md animate-in fade-in zoom-in duration-200 overflow-hidden">
            <div className="bg-blue-600 p-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-lg">{modalType === 'tambah' ? 'Tambah Outlet' : 'Edit Outlet'}</h3>
              <button onClick={() => setShowModal(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            
            <div className="p-6 space-y-3 max-h-[75vh] overflow-y-auto">
              <div className="bg-blue-50 p-3 rounded-xl border border-blue-100 mb-2 flex justify-between items-center shadow-inner">
                <span className="text-xs font-bold text-blue-800">Sistem mendeteksi pembuat:</span>
                <span className="bg-blue-600 text-white px-3 py-1 rounded-lg text-xs font-bold shadow-md">{form.diinput_oleh}</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nama Toko & Pemilik</label>
                <div className="grid grid-cols-2 gap-2">
                  <input type="text" value={form.nama_toko} onChange={e => setForm({...form, nama_toko: e.target.value})} placeholder="Nama Toko..." className="w-full bg-slate-50 border p-2.5 rounded-xl font-bold text-sm" />
                  <input type="text" value={form.pemilik} onChange={e => setForm({...form, pemilik: e.target.value})} placeholder="Pemilik..." className="w-full bg-slate-50 border p-2.5 rounded-xl font-bold text-sm" />
                </div>
              </div>
              
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Wilayah (Kabupaten & Kecamatan)</label>
                <div className="grid grid-cols-2 gap-2">
                  <select value={form.kabupaten} onChange={e => setForm({...form, kabupaten: e.target.value, kecamatan: ''})} className="w-full bg-slate-50 border p-2.5 rounded-xl font-bold text-sm text-blue-700">
                    {Object.keys(DATA_WILAYAH).map(kab => <option key={kab} value={kab}>{kab}</option>)}
                  </select>
                  <select value={form.kecamatan} onChange={e => setForm({...form, kecamatan: e.target.value})} className="w-full bg-slate-50 border p-2.5 rounded-xl font-bold text-sm text-blue-700">
                    <option value="" disabled>-- Kecamatan --</option>
                    {form.kabupaten && DATA_WILAYAH[form.kabupaten].map(kec => <option key={kec} value={kec}>{kec}</option>)}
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
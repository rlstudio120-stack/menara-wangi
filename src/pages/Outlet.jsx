import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'
import * as XLSX from 'xlsx'

const DATA_WILAYAH = {
  "Pamekasan": ["Batumarmar", "Galis", "Kadur", "Larangan", "Pademawu", "Pakong", "Pamekasan", "Pasean", "Pegantenan", "Proppo", "Tlanakan", "Waru"],
  "Sumenep": ["Ambunten", "Arjasa", "Batang Batang", "Batuan", "Batuputih", "Bluto", "Dasuk", "Dungkek", "Ganding", "Gapura", "Gayam", "Giligenting", "Guluk-Guluk", "Kalianget", "Kangayan", "Kota Sumenep", "Lenteng", "Manding", "Masalembu", "Nonggunong", "Pasongsongan", "Pragaan", "Raas", "Rubaru", "Sapeken", "Saronggi", "Talango"],
  "Sampang": ["Banyuates", "Camplong", "Jrengik", "Karang Penang", "Kedungdung", "Ketapang", "Omben", "Pangarengan", "Robatal", "Sampang", "Sokobanah", "Sreseh", "Tambelangan", "Torjun"],
  "Bangkalan": ["Arosbaya", "Bangkalan", "Blega", "Burneh", "Galis", "Geger", "Kamal", "Klampis", "Kokop", "Konang", "Kwanyar", "Labang", "Modung", "Sepulu", "Socah", "Tanah Merah", "Tanjung Bumi", "Tragah"]
}

function Outlet() {
  const navigate = useNavigate()
  const [outletList, setOutletList] = useState([])
  const [transaksiList, setTransaksiList] = useState([]) 
  const [produkJadiList, setProdukJadiList] = useState([])
  
  const [pencarian, setPencarian] = useState('')
  const [filterKab, setFilterKab] = useState('Semua')
  const [filterKec, setFilterKec] = useState('Semua')
  const [filterStatus, setFilterStatus] = useState('Semua') 
  const [viewMode, setViewMode] = useState('list') 
  
  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState('tambah')
  const [activeId, setActiveId] = useState(null)
  
  const [form, setForm] = useState({ nama_toko: '', pemilik: '', no_hp: '', kabupaten: '', kecamatan: '', alamat: '' })

  const [showDetailModal, setShowDetailModal] = useState(false)
  const [outletDetail, setOutletDetail] = useState(null)

  const [editTitipanMode, setEditTitipanMode] = useState(false)
  const [tempTitipan, setTempTitipan] = useState([])

  const userRole = localStorage.getItem('userRole') || 'Sales'
  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'

  useEffect(() => {
    const unsubOutlet = onSnapshot(collection(db, 'outlets'), (snapshot) => {
      setOutletList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    const unsubTrx = onSnapshot(collection(db, 'transaksi'), (snapshot) => {
      const semuaTrx = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setTransaksiList(semuaTrx.filter(t => t.sumber === 'Kanvas (Lapangan)'))
    })

    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      const semuaProd = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setProdukJadiList(semuaProd.filter(p => p.kategori === 'Produk Jadi'))
    })

    return () => { unsubOutlet(); unsubTrx(); unsubProduk() }
  }, [])

  const parseTitipan = (titipanArray) => {
    if (!titipanArray || titipanArray.length === 0) return { roll: 0, spray: 0, lain: 0, total: 0 }
    let roll = 0, spray = 0, lain = 0
    titipanArray.forEach(t => {
      const nama = (t.nama || '').toLowerCase()
      const qty = Number(t.qty) || 0
      if (qty > 0) {
        if (nama.includes('roll')) roll += qty
        else if (nama.includes('spray')) spray += qty
        else lain += qty
      }
    })
    return { roll, spray, lain, total: roll + spray + lain }
  }

  const bukaDetailOutlet = (outlet) => {
    setOutletDetail(outlet)
    setEditTitipanMode(false) 
    setShowDetailModal(true)
  }

  const bukaModalTambah = () => {
    setModalType('tambah')
    setForm({ nama_toko: '', pemilik: '', no_hp: '', kabupaten: '', kecamatan: '', alamat: '' })
    setShowModal(true)
  }

  const bukaModalEdit = (outlet) => {
    setShowDetailModal(false) 
    setModalType('edit')
    setActiveId(outlet.id)
    setForm({
      nama_toko: outlet.nama_toko, pemilik: outlet.pemilik, no_hp: outlet.no_hp,
      kabupaten: outlet.kabupaten, kecamatan: outlet.kecamatan, alamat: outlet.alamat
    })
    setShowModal(true)
  }

  const handleSimpan = async () => {
    if (!form.nama_toko || !form.kabupaten || !form.kecamatan) {
      return Swal.fire('Oops...', 'Nama Toko, Kabupaten, dan Kecamatan wajib diisi!', 'error')
    }
    const dataSimpan = { ...form, nama: form.nama_toko }

    try {
      if (modalType === 'tambah') {
        await addDoc(collection(db, 'outlets'), dataSimpan)
        Swal.fire('Berhasil!', 'Outlet baru ditambahkan.', 'success')
      } else {
        await updateDoc(doc(db, 'outlets', activeId), dataSimpan)
        Swal.fire('Diperbarui!', 'Data outlet berhasil diubah.', 'success')
      }
      setShowModal(false)
    } catch (error) { Swal.fire('Gagal', error.message, 'error') }
  }

  const handleHapus = (id, nama) => {
    Swal.fire({
      title: 'Hapus Outlet?', text: `Yakin menghapus toko ${nama}? Data titipan dan tagihannya akan ikut hilang!`, icon: 'warning',
      showCancelButton: true, confirmButtonColor: '#ef4444', confirmButtonText: 'Ya, Hapus!'
    }).then(async (result) => {
      if (result.isConfirmed) {
        await deleteDoc(doc(db, 'outlets', id))
        setShowDetailModal(false) 
        Swal.fire('Terhapus!', '', 'success')
      }
    })
  }

  const downloadDataLengkap = () => {
    if (outletList.length === 0) return Swal.fire('Kosong', 'Belum ada data outlet untuk di-export.', 'info')
    
    const dataExport = outletList.map(o => {
      const titip = parseTitipan(o.titipan_aktif)
      return {
        ID_OUTLET: o.id, 
        NAMA_TOKO: o.nama_toko || o.nama || '',
        PEMILIK: o.pemilik || '',
        NO_HP: o.no_hp || '',
        KABUPATEN: o.kabupaten || '',
        KECAMATAN: o.kecamatan || '',
        ALAMAT_LENGKAP: o.alamat || '',
        TITIPAN_ROLL_ON: titip.roll,
        TITIPAN_SPRAY: titip.spray
      }
    })
    
    const ws = XLSX.utils.json_to_sheet(dataExport)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, "Data_Outlet")
    XLSX.writeFile(wb, "Backup_Data_Outlet.xlsx")
  }

  const downloadTemplateKosong = () => {
    const ws = XLSX.utils.json_to_sheet([{
      ID_OUTLET: "", 
      NAMA_TOKO: "Toko Berkah", PEMILIK: "Budi", NO_HP: "08123456789",
      KABUPATEN: "Pamekasan", KECAMATAN: "Tlanakan", ALAMAT_LENGKAP: "Jl. Raya Tlanakan No. 1",
      TITIPAN_ROLL_ON: 10, TITIPAN_SPRAY: 5
    }])
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, "Template")
    XLSX.writeFile(wb, "Template_Upload_Outlet.xlsx")
  }

  const handleUploadExcel = (e) => {
    const file = e.target.files[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = async (evt) => {
      try {
        const bstr = evt.target.result
        const wb = XLSX.read(bstr, { type: 'binary' })
        const wsname = wb.SheetNames[0]
        const data = XLSX.utils.sheet_to_json(wb.Sheets[wsname])

        if (data.length === 0) return Swal.fire('Kosong', 'File Excel tidak ada isinya.', 'error')

        Swal.fire({ title: 'Memproses Data...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })
        
        let suksesUploadBaru = 0
        let suksesUpdateLama = 0
        
        for (const row of data) {
          if (row.NAMA_TOKO && row.KABUPATEN && row.KECAMATAN) {
            
            const titipanAktifArray = []
            const qtyRoll = Number(row.TITIPAN_ROLL_ON) || 0
            const qtySpray = Number(row.TITIPAN_SPRAY) || 0
            
            if (qtyRoll > 0) titipanAktifArray.push({ id: 'dummy-roll', nama: 'Roll On', qty: qtyRoll })
            if (qtySpray > 0) titipanAktifArray.push({ id: 'dummy-spray', nama: 'Spray', qty: qtySpray })

            if (row.ID_OUTLET) {
              try {
                await updateDoc(doc(db, 'outlets', String(row.ID_OUTLET)), {
                  nama_toko: String(row.NAMA_TOKO), 
                  nama: String(row.NAMA_TOKO), 
                  pemilik: String(row.PEMILIK || ''), 
                  no_hp: String(row.NO_HP || ''),
                  kabupaten: String(row.KABUPATEN), 
                  kecamatan: String(row.KECAMATAN), 
                  alamat: String(row.ALAMAT_LENGKAP || ''),
                  titipan_aktif: titipanAktifArray 
                })
                suksesUpdateLama++
              } catch (updateErr) { console.error("Gagal update ID:", row.ID_OUTLET, updateErr) }
            } else {
              try {
                await addDoc(collection(db, 'outlets'), {
                  nama_toko: String(row.NAMA_TOKO), 
                  nama: String(row.NAMA_TOKO), 
                  pemilik: String(row.PEMILIK || ''), 
                  no_hp: String(row.NO_HP || ''),
                  kabupaten: String(row.KABUPATEN), 
                  kecamatan: String(row.KECAMATAN), 
                  alamat: String(row.ALAMAT_LENGKAP || ''),
                  titipan_aktif: titipanAktifArray,
                  bonus_terhutang: 0,
                  total_terjual: 0
                })
                suksesUploadBaru++
              } catch (addErr) { console.error("Gagal tambah baru:", row.NAMA_TOKO, addErr) }
            }
          }
        }
        Swal.fire('Selesai', `Berhasil update (sinkronisasi) ${suksesUpdateLama} toko, dan tambah ${suksesUploadBaru} toko baru.`, 'success')
      } catch (err) {
        Swal.fire('Gagal', 'Format file salah atau terjadi kesalahan.', 'error')
      }
    }
    reader.readAsBinaryString(file)
  }

  const mulaiEditTitipan = () => {
    setTempTitipan([...(outletDetail.titipan_aktif || [])])
    setEditTitipanMode(true)
  }

  const ubahQtyTitipanTemp = (index, newVal) => {
    const arr = [...tempTitipan]
    arr[index].qty = Number(newVal)
    setTempTitipan(arr)
  }

  const tambahItemTitipan = (idProduk) => {
    if (!idProduk) return
    const prod = produkJadiList.find(p => p.id === idProduk)
    if (!prod) return
    
    const ada = tempTitipan.find(t => t.id === prod.id || t.nama.toLowerCase() === prod.nama.toLowerCase())
    if (!ada) {
      setTempTitipan([...tempTitipan, { id: prod.id, nama: prod.nama, qty: 1 }])
    }
  }

  const simpanEditTitipan = async () => {
    const cleanTitipan = tempTitipan.filter(t => t.qty > 0)
    try {
      await updateDoc(doc(db, 'outlets', outletDetail.id), { titipan_aktif: cleanTitipan })
      setOutletDetail({ ...outletDetail, titipan_aktif: cleanTitipan })
      setEditTitipanMode(false)
      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Titipan direvisi.', showConfirmButton: false, timer: 1500 })
    } catch (err) { Swal.fire('Error', err.message, 'error') }
  }

  const formatWA = (nomor) => {
    if (!nomor) return null
    let cleaned = nomor.replace(/\D/g, '')
    if (cleaned.startsWith('0')) cleaned = '62' + cleaned.substring(1)
    return cleaned
  }

  const buatLinkWA = (outlet) => {
    const nomor = formatWA(outlet.no_hp)
    if (!nomor) return null
    const sapaanPemilik = outlet.pemilik ? `Bos ${outlet.pemilik}` : 'Bapak/Ibu'
    const pesan = `Halo ${sapaanPemilik}, saya dari Hisyam Parfum. Izin mengabari, tujuan rute kunjungan saya selanjutnya adalah ke toko Bapak/Ibu (${outlet.nama_toko}). Mohon ditunggu ya 🙏`
    return `https://wa.me/${nomor}?text=${encodeURIComponent(pesan)}`
  }

  // ================= PERBAIKAN: LOGIKA STATUS TOKO (ANTI-TYPO & DETEKSI STOK) =================
  const hariIni = new Date()
  
  const outletDenganStatus = outletList.map(outlet => {
    // Bersihkan nama dari spasi berlebih untuk dicocokkan
    const namaTokoLokal1 = String(outlet.nama_toko || '').trim().toLowerCase()
    const namaTokoLokal2 = String(outlet.nama || '').trim().toLowerCase()
    
    const trxTokoIni = transaksiList.filter(t => {
      const pelTrx = String(t.pelanggan || '').trim().toLowerCase()
      return pelTrx === namaTokoLokal1 || pelTrx === namaTokoLokal2
    })
    
    let tglTerakhirStr = null
    if (trxTokoIni.length > 0) {
      const trxTerbaru = trxTokoIni.sort((a, b) => new Date(b.tanggal) - new Date(a.tanggal))[0]
      tglTerakhirStr = trxTerbaru.tanggal
    }

    let statusToko = 'Kritis' 
    let selisihHari = -1 
    let hasTitipan = false

    if (outlet.titipan_aktif && Array.isArray(outlet.titipan_aktif)) {
      hasTitipan = outlet.titipan_aktif.some(t => Number(t.qty) > 0)
    }

    if (tglTerakhirStr) {
      // Ambil tanggal murni tanpa jam agar tidak timezone-shifting (menghindari hasil negatif)
      const tglTrx = new Date(tglTerakhirStr)
      tglTrx.setHours(0,0,0,0)
      const tglSkrg = new Date(hariIni)
      tglSkrg.setHours(0,0,0,0)
      
      const diffTime = tglSkrg.getTime() - tglTrx.getTime()
      selisihHari = Math.floor(diffTime / (1000 * 60 * 60 * 24))
      if (selisihHari < 0) selisihHari = 0

      if (selisihHari <= 14) statusToko = 'Aktif'
      else if (selisihHari <= 30) statusToko = 'Waspada'
      else statusToko = 'Kritis'
    } else {
      // Jika toko tidak punya transaksi, tapi masih ada sisa stok titipan di tokonya
      if (hasTitipan) {
        statusToko = 'Aktif'
        selisihHari = 0
      }
    }

    return { ...outlet, statusToko, selisihHari, tglTerakhirStr }
  })

  const listKecamatanSesuaiKab = filterKab === 'Semua' 
    ? [] 
    : [...new Set(outletDenganStatus.filter(o => String(o.kabupaten || '').toLowerCase() === filterKab.toLowerCase()).map(o => o.kecamatan).filter(Boolean))]

  const dataTampil = outletDenganStatus.filter(o => {
    const stringNama = String(o.nama_toko || '').toLowerCase()
    const stringKab = String(o.kabupaten || '').toLowerCase()
    const stringKec = String(o.kecamatan || '').toLowerCase()
    
    const cocokPencarian = stringNama.includes(pencarian.toLowerCase()) || 
                           stringKab.includes(pencarian.toLowerCase()) ||
                           stringKec.includes(pencarian.toLowerCase())
                           
    const cocokKabupaten = filterKab === 'Semua' ? true : stringKab === filterKab.toLowerCase()
    const cocokKecamatan = filterKec === 'Semua' ? true : stringKec === filterKec.toLowerCase()
    const cocokStatus = filterStatus === 'Semua' ? true : o.statusToko === filterStatus
    
    return cocokPencarian && cocokKabupaten && cocokKecamatan && cocokStatus
  })

  const getDotColor = (statusToko) => {
    if (statusToko === 'Aktif') return 'bg-emerald-500'
    if (statusToko === 'Waspada') return 'bg-amber-400'
    return 'bg-red-500'
  }

  // Tampilan Lencana Detail Modal
  const getBadgeStatus = (statusToko, selisihHari, tglStr) => {
    if (statusToko === 'Aktif') {
      if (selisihHari === 0 && !tglStr) return { color: 'bg-emerald-100 text-emerald-700 border-emerald-200', text: `🟢 Aktif (Data Excel/Manual)` }
      return { color: 'bg-emerald-100 text-emerald-700 border-emerald-200', text: `🟢 Aktif (${selisihHari} hr)` }
    }
    if (statusToko === 'Waspada') return { color: 'bg-amber-100 text-amber-700 border-amber-200', text: `🟡 Waspada (${selisihHari} hr)` }
    
    const textTampil = selisihHari === -1 ? '🔴 Toko Baru / Mati' : `🔴 Kritis (${selisihHari} hr)`
    return { color: 'bg-red-100 text-red-700 border-red-200', text: textTampil }
  }

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans">
      
      <div className="bg-slate-900 text-white shadow-lg p-4 flex justify-between items-center z-10 flex-shrink-0 flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 p-2 rounded-full transition-colors border border-slate-700 shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold tracking-wide hidden sm:block">Database Outlet</h1>
        </div>
        
        <div className="flex gap-2">
          {isOwner && (
            <>
              <button onClick={downloadTemplateKosong} title="Download Template Kosong" className="hidden lg:block bg-blue-900/50 text-blue-200 hover:bg-blue-800 px-4 py-2 rounded-xl font-bold text-xs shadow-sm transition-colors border border-blue-800">
                📥 Template
              </button>
              <button onClick={downloadDataLengkap} className="hidden sm:block bg-emerald-900/50 text-emerald-200 hover:bg-emerald-800 px-4 py-2 rounded-xl font-bold text-xs shadow-sm transition-colors border border-emerald-800">
                💾 Export Data
              </button>
              <label className="hidden sm:block bg-amber-900/50 text-amber-200 hover:bg-amber-800 px-4 py-2 rounded-xl font-bold text-xs shadow-sm transition-colors border border-amber-800 cursor-pointer">
                📤 Upload Excel
                <input type="file" accept=".xlsx, .xls" onChange={handleUploadExcel} className="hidden" />
              </label>
            </>
          )}
          <button onClick={bukaModalTambah} className="bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white px-4 py-2 rounded-xl font-bold text-sm shadow-md transition-all hover:scale-[1.02]">
            + Outlet Baru
          </button>
        </div>
      </div>

      <div className="p-4 pb-0 z-10 flex-shrink-0">
        <div className="max-w-6xl mx-auto space-y-3">
          
          <div className="flex flex-col sm:flex-row gap-3">
            <input type="text" value={pencarian} onChange={(e) => setPencarian(e.target.value)} placeholder="🔍 Cari nama toko, kabupaten, atau kecamatan..." className="flex-1 bg-white border border-slate-200 p-3 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium shadow-sm" />
            <div className="bg-emerald-50 text-emerald-800 px-4 py-3 rounded-xl font-bold text-sm border border-emerald-200 flex items-center justify-center whitespace-nowrap shadow-sm">
              Total: {dataTampil.length} Toko
            </div>
          </div>

          <div className="flex flex-col sm:flex-row justify-between items-center gap-3">
            
            <div className="flex bg-white rounded-xl shadow-sm border border-slate-200 p-1 w-full sm:w-auto overflow-x-auto">
              {['Semua', 'Pamekasan', 'Sumenep', 'Sampang', 'Bangkalan'].map(kab => (
                <button 
                  key={kab} 
                  onClick={() => { setFilterKab(kab); setFilterKec('Semua'); }}
                  className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${filterKab === kab ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                >
                  {kab}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto">
              {filterKab !== 'Semua' && listKecamatanSesuaiKab.length > 0 && (
                <select 
                  value={filterKec} 
                  onChange={(e) => setFilterKec(e.target.value)}
                  className="bg-white rounded-xl shadow-sm border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 shrink-0"
                >
                  <option value="Semua">Semua Kec.</option>
                  {listKecamatanSesuaiKab.map(kec => (
                    <option key={kec} value={kec}>{kec}</option>
                  ))}
                </select>
              )}

              <select 
                value={filterStatus} 
                onChange={(e) => setFilterStatus(e.target.value)}
                className="bg-white rounded-xl shadow-sm border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500 shrink-0"
              >
                <option value="Semua">Semua Status</option>
                <option value="Aktif">🟢 Aktif</option>
                <option value="Waspada">🟡 Waspada</option>
                <option value="Kritis">🔴 Kritis</option>
              </select>

              <div className="flex bg-white rounded-xl shadow-sm border border-slate-200 p-1 shrink-0">
                <button 
                  onClick={() => setViewMode('grid')} 
                  className={`px-3 py-2 rounded-lg transition-colors ${viewMode === 'grid' ? 'bg-indigo-100 text-indigo-700' : 'text-slate-400 hover:bg-slate-50'}`}
                >
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M5 3a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2H5zM5 11a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2H5zM11 5a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V5zM11 13a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg>
                </button>
                <button 
                  onClick={() => setViewMode('list')} 
                  className={`px-3 py-2 rounded-lg transition-colors ${viewMode === 'list' ? 'bg-indigo-100 text-indigo-700' : 'text-slate-400 hover:bg-slate-50'}`}
                >
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 10a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 15a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" /></svg>
                </button>
              </div>
            </div>
            
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="max-w-6xl mx-auto">
          
          {dataTampil.length === 0 ? (
            <div className="text-center py-10 text-slate-400 font-bold bg-white rounded-2xl border border-dashed shadow-sm">
              Tidak ada outlet yang sesuai dengan filter pencarian.
            </div>
          ) : viewMode === 'grid' ? (
            
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {dataTampil.map(o => {
                const titip = parseTitipan(o.titipan_aktif)
                const hasHutang = (o.bonus_terhutang || o.bonus_terhutang_roll || o.bonus_terhutang_spray) > 0
                const linkWA = buatLinkWA(o)
                
                return (
                  <div 
                    key={o.id} 
                    onClick={() => bukaDetailOutlet(o)}
                    className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 hover:border-indigo-400 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between group relative overflow-hidden"
                  >
                    {o.statusToko === 'Kritis' && <div className="absolute top-0 right-0 w-24 h-24 bg-red-500 opacity-5 rounded-full blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>}

                    <div>
                      <div className="flex justify-between items-start mb-3 relative z-10">
                        <div className="flex items-center gap-2">
                          <span className={`w-3 h-3 rounded-full border border-white shadow-sm shrink-0 ${getDotColor(o.statusToko)}`} title={`Status: ${o.statusToko}`}></span>
                          <h3 className="font-extrabold text-slate-800 text-lg uppercase tracking-tight line-clamp-1 group-hover:text-indigo-700 transition-colors">{o.nama_toko}</h3>
                        </div>
                        {hasHutang && <span className="bg-red-100 text-red-600 px-2 py-0.5 rounded text-[9px] font-black shrink-0 border border-red-200 mt-1">🚨 HUTANG</span>}
                      </div>

                      <div className="space-y-1.5 border-t border-slate-100 pt-3 relative z-10">
                        <p className="text-xs font-bold text-slate-600 flex items-center gap-2"><span>👤</span> {o.pemilik || '-'}</p>
                        
                        <div className="flex justify-between items-center">
                          <p className="text-xs font-bold text-slate-600 flex items-center gap-2"><span>📱</span> {o.no_hp || '-'}</p>
                          {linkWA && (
                            <a 
                              href={linkWA} target="_blank" rel="noopener noreferrer" 
                              onClick={(e) => e.stopPropagation()} 
                              className="bg-[#25D366]/10 hover:bg-[#25D366]/20 text-[#128C7E] px-2 py-1 rounded text-[10px] font-black flex items-center gap-1 transition-colors border border-[#25D366]/30 shadow-sm"
                            >
                              💬 Chat WA
                            </a>
                          )}
                        </div>

                        <p className="text-xs font-bold text-slate-600 flex items-start gap-2">
                          <span>📍</span> <span className="line-clamp-2">{o.kecamatan}, {o.kabupaten}</span>
                        </p>
                      </div>
                    </div>
                    
                    <div className="mt-4 pt-3 border-t border-slate-100 flex justify-between items-center relative z-10">
                      <div className="text-[10px] font-bold text-slate-500">
                        📦 Titipan: <span className="text-indigo-600">{titip.total}</span> pcs
                      </div>
                      <span className="text-[10px] font-black text-indigo-500 group-hover:underline">Lihat Detail →</span>
                    </div>
                  </div>
                )
              })}
            </div>
            
          ) : (
            
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-x-auto">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold tracking-wider">
                  <tr>
                    <th className="p-4 rounded-tl-2xl">Nama Toko</th>
                    <th className="p-4">Pemilik & Kontak</th>
                    <th className="p-4">Alamat</th>
                    <th className="p-4 text-center">Info Outlet</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {dataTampil.map(o => {
                    const hasHutang = (o.bonus_terhutang || o.bonus_terhutang_roll || o.bonus_terhutang_spray) > 0
                    const linkWA = buatLinkWA(o)
                    
                    return (
                      <tr key={o.id} onClick={() => bukaDetailOutlet(o)} className="hover:bg-indigo-50/50 transition-colors cursor-pointer group">
                        <td className="p-4">
                          <div className="flex items-center gap-2 mb-1">
                            <span className={`w-3 h-3 rounded-full border border-white shadow-sm shrink-0 ${getDotColor(o.statusToko)}`} title={`Status: ${o.statusToko}`}></span>
                            <p className="font-extrabold text-slate-800 text-base group-hover:text-indigo-700 transition-colors">{o.nama_toko}</p>
                          </div>
                          {hasHutang && <span className="bg-red-100 text-red-600 px-1.5 py-0.5 rounded text-[9px] font-black border border-red-200 inline-block mt-0.5">🚨 HUTANG BONUS</span>}
                        </td>
                        <td className="p-4">
                          <p className="font-bold text-slate-700">{o.pemilik || '-'}</p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <p className="text-xs text-slate-500">{o.no_hp || '-'}</p>
                            {linkWA && (
                              <a 
                                href={linkWA} target="_blank" rel="noopener noreferrer" 
                                onClick={(e) => e.stopPropagation()} 
                                className="bg-[#25D366]/10 hover:bg-[#25D366]/20 text-[#128C7E] px-1.5 py-0.5 rounded text-[9px] font-black flex items-center gap-1 transition-colors border border-[#25D366]/30"
                              >
                                💬 WA
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="p-4">
                          <p className="font-bold text-slate-700">{o.kecamatan}, {o.kabupaten}</p>
                          <p className="text-xs text-slate-500 max-w-[200px] truncate" title={o.alamat}>{o.alamat}</p>
                        </td>
                        <td className="p-4 text-center">
                          <span className="bg-indigo-50 text-indigo-700 font-bold px-4 py-2 rounded-lg text-xs group-hover:bg-indigo-100 transition-colors">
                            Buka Detail
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            
          )}
          
        </div>
      </div>

      {showDetailModal && outletDetail && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md animate-in fade-in zoom-in duration-200 overflow-hidden flex flex-col max-h-[90vh]">
            
            <div className="bg-slate-800 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg leading-none">Profil Outlet</h3>
              <button onClick={() => setShowDetailModal(false)} className="bg-white/10 hover:bg-white/20 rounded-full w-8 h-8 font-bold text-sm">X</button>
            </div>
            
            <div className="p-5 overflow-y-auto bg-slate-50 space-y-4">
              
              <div className="text-center border-b border-slate-200 pb-4">
                <h2 className="text-2xl font-black text-slate-800 uppercase tracking-tight mb-2">{outletDetail.nama_toko}</h2>
                {(() => {
                  const badgeInfo = getBadgeStatus(outletDetail.statusToko, outletDetail.selisihHari, outletDetail.tglTerakhirStr)
                  return (
                    <span className={`inline-block px-3 py-1 rounded-full border text-[10px] font-black mb-2 shadow-sm ${badgeInfo.color}`}>
                      Status: {badgeInfo.text}
                    </span>
                  )
                })()}
                <p className="text-xs font-bold text-slate-500">{outletDetail.kecamatan}, {outletDetail.kabupaten}</p>
                <div className="mt-2 flex justify-center gap-2 text-[10px] font-bold">
                  <span className="bg-slate-100 text-slate-600 px-2 py-1 rounded-md border border-slate-200">👤 {outletDetail.pemilik || 'Tanpa Nama'}</span>
                  <span className="bg-slate-100 text-slate-600 px-2 py-1 rounded-md border border-slate-200">📱 {outletDetail.no_hp || 'Tanpa No HP'}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm text-center">
                  <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Total Laku (All Time)</p>
                  <p className="text-xl font-black text-indigo-600">{outletDetail.total_terjual || 0} <span className="text-xs">pcs</span></p>
                </div>
                
                {/* LOGIKA TAMPILAN HUTANG SPESIFIK / GLOBAL */}
                <div className={`p-3 rounded-xl border shadow-sm text-center ${ (outletDetail.bonus_terhutang || outletDetail.bonus_terhutang_roll || outletDetail.bonus_terhutang_spray) > 0 ? 'bg-red-50 border-red-200' : 'bg-white border-slate-200'}`}>
                  <p className={`text-[10px] font-bold uppercase mb-1 ${ (outletDetail.bonus_terhutang || outletDetail.bonus_terhutang_roll || outletDetail.bonus_terhutang_spray) > 0 ? 'text-red-500' : 'text-slate-400'}`}>Hutang Bonus</p>
                  
                  {outletDetail.bonus_terhutang > 0 && <p className="text-xl font-black text-red-600">{outletDetail.bonus_terhutang} <span className="text-[9px]">Pcs (Bebas)</span></p>}
                  
                  <div className="flex flex-col gap-0.5 items-center">
                    {(outletDetail.bonus_terhutang_roll || 0) > 0 && <p className="text-sm font-black text-red-600 leading-tight">{outletDetail.bonus_terhutang_roll} <span className="text-[9px]">Roll</span></p>}
                    {(outletDetail.bonus_terhutang_spray || 0) > 0 && <p className="text-sm font-black text-red-600 leading-tight">{outletDetail.bonus_terhutang_spray} <span className="text-[9px]">Spray</span></p>}
                    {!outletDetail.bonus_terhutang && !(outletDetail.bonus_terhutang_roll) && !(outletDetail.bonus_terhutang_spray) && <p className="text-xl font-black text-slate-800">0</p>}
                  </div>
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">📦 Barang Titipan Aktif</h3>
                  {isOwner && !editTitipanMode && (
                     <button onClick={mulaiEditTitipan} className="text-[10px] font-black text-blue-600 bg-blue-50 px-2 py-1 rounded border border-blue-200 hover:bg-blue-100">✏️ EDIT TITIPAN</button>
                  )}
                </div>
                
                {editTitipanMode ? (
                  <div className="space-y-2 animate-in fade-in">
                     {tempTitipan.map((t, idx) => (
                        <div key={idx} className="flex justify-between items-center bg-slate-50 p-2 rounded-lg border border-slate-100">
                           <span className="font-bold text-slate-700 text-xs truncate w-1/2">{t.nama}</span>
                           <input type="number" min="0" value={t.qty} onChange={(e) => ubahQtyTitipanTemp(idx, e.target.value)} className="w-16 p-1 text-center font-black border border-slate-300 rounded focus:outline-none focus:border-blue-500" />
                        </div>
                     ))}
                     
                     <select onChange={(e) => tambahItemTitipan(e.target.value)} value="" className="w-full text-xs font-bold text-slate-500 p-2 rounded border border-slate-200 mt-2 outline-none">
                        <option value="" disabled>+ Tambah Barang Baru</option>
                        {produkJadiList.map(p => <option key={p.id} value={p.id}>{p.nama}</option>)}
                     </select>
                     
                     <div className="flex gap-2 pt-2 mt-2 border-t border-slate-100">
                        <button onClick={() => setEditTitipanMode(false)} className="flex-1 text-xs font-bold bg-slate-200 text-slate-700 py-2 rounded-lg">Batal</button>
                        <button onClick={simpanEditTitipan} className="flex-[2] text-xs font-bold bg-blue-600 text-white py-2 rounded-lg shadow-sm">Simpan Titipan</button>
                     </div>
                  </div>
                ) : (
                  <>
                    {(!outletDetail.titipan_aktif || outletDetail.titipan_aktif.length === 0) ? (
                      <p className="text-center text-xs font-bold text-slate-400 py-4 bg-slate-50 rounded-lg">Tidak ada barang dititipkan.</p>
                    ) : (
                      <>
                        <div className="flex gap-2 mb-3">
                          {(() => {
                            const titip = parseTitipan(outletDetail.titipan_aktif)
                            return (
                              <>
                                <span className="bg-blue-50 text-blue-700 border border-blue-100 px-2 py-1 rounded text-[10px] font-bold flex-1 text-center">Roll: {titip.roll}</span>
                                <span className="bg-emerald-50 text-emerald-700 border border-emerald-100 px-2 py-1 rounded text-[10px] font-bold flex-1 text-center">Spray: {titip.spray}</span>
                                {titip.lain > 0 && <span className="bg-slate-100 text-slate-600 border border-slate-200 px-2 py-1 rounded text-[10px] font-bold flex-1 text-center">Lain: {titip.lain}</span>}
                              </>
                            )
                          })()}
                        </div>
                        <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                          {outletDetail.titipan_aktif.map((t, idx) => (
                            <li key={idx} className="flex justify-between items-center bg-slate-50 p-2 rounded-lg border border-slate-100 text-xs">
                              <span className="font-bold text-slate-700">{t.nama}</span>
                              <span className="bg-indigo-100 text-indigo-700 font-black px-2 py-0.5 rounded">{t.qty}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </>
                )}
              </div>

              <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
                <p className="text-[10px] font-bold text-slate-400 uppercase mb-1">Alamat Lengkap:</p>
                <p className="text-xs font-medium text-slate-600">{outletDetail.alamat || 'Tidak ada detail alamat.'}</p>
              </div>

            </div>

            {!editTitipanMode && (
              <div className="p-4 bg-white border-t border-slate-200 shrink-0 flex gap-2">
                <button onClick={() => bukaModalEdit(outletDetail)} className="flex-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold py-3 rounded-xl transition-colors text-sm border border-indigo-200">
                  ✏️ Edit Profil
                </button>
                {(userRole === 'Owner' || userRole === 'Super Admin') && (
                  <button onClick={() => handleHapus(outletDetail.id, outletDetail.nama_toko)} className="flex-1 bg-red-50 hover:bg-red-100 text-red-600 font-bold py-3 rounded-xl transition-colors text-sm border border-red-200">
                    🗑️ Hapus
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {showModal && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md animate-in fade-in zoom-in duration-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-indigo-600 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg">{modalType === 'tambah' ? 'Tambah Outlet' : 'Edit Outlet'}</h3>
              <button onClick={() => setShowModal(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            
            <div className="p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nama Toko *</label>
                <input type="text" value={form.nama_toko} onChange={e => setForm({...form, nama_toko: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500" />
              </div>
              
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Nama Pemilik</label>
                  <input type="text" value={form.pemilik} onChange={e => setForm({...form, pemilik: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Nomor HP</label>
                  <input type="tel" value={form.no_hp} onChange={e => setForm({...form, no_hp: e.target.value})} placeholder="08..." className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Kabupaten *</label>
                  <select 
                    value={form.kabupaten} 
                    onChange={e => setForm({...form, kabupaten: e.target.value, kecamatan: ''})} 
                    className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="" disabled>-- Pilih --</option>
                    {Object.keys(DATA_WILAYAH).map(kab => (
                      <option key={kab} value={kab}>{kab}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Kecamatan *</label>
                  <select 
                    value={form.kecamatan} 
                    onChange={e => setForm({...form, kecamatan: e.target.value})} 
                    disabled={!form.kabupaten}
                    className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50"
                  >
                    <option value="" disabled>-- Pilih --</option>
                    {form.kabupaten && DATA_WILAYAH[form.kabupaten].map(kec => (
                      <option key={kec} value={kec}>{kec}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Alamat Lengkap</label>
                <textarea rows="2" value={form.alamat} onChange={e => setForm({...form, alamat: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm resize-none"></textarea>
              </div>
              
              <button onClick={handleSimpan} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3.5 rounded-xl font-bold shadow-md mt-2">Simpan Outlet</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Outlet
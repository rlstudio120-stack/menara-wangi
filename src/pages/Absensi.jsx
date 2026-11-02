import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy, doc, deleteDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Absensi() {
  const navigate = useNavigate()
  const userRole = localStorage.getItem('userRole') || 'Sales'
  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'

  const [absensiList, setAbsensiList] = useState([])
  const [usersList, setUsersList] = useState([])
  
  const [tabAktif, setTabAktif] = useState('Kasir')
  const [filterWaktu, setFilterWaktu] = useState('Hari Ini')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const qAbsen = query(collection(db, 'absensi'), orderBy('tanggal', 'desc'))
    const unsubAbsen = onSnapshot(qAbsen, (snapshot) => {
      setAbsensiList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
      setLoading(false)
    })

    const unsubUsers = onSnapshot(collection(db, 'users'), (snapshot) => {
      setUsersList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    return () => { unsubAbsen(); unsubUsers() }
  }, [])

  if (!isOwner) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-slate-100 p-4">
        <div className="bg-white p-8 rounded-3xl shadow-xl text-center max-w-sm w-full border border-red-100">
          <div className="text-5xl mb-4">⛔</div>
          <h1 className="text-xl font-bold mb-2">Akses Terlarang</h1>
          <p className="text-sm text-slate-500 mb-6">Halaman ini adalah pusat rekap absensi yang hanya boleh diakses oleh Owner.</p>
          <button onClick={() => navigate('/dashboard')} className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold">Kembali</button>
        </div>
      </div>
    )
  }

  const absensiPegawai = absensiList.map(a => {
    const namaAbsen = (a.user || '').toLowerCase().trim()
    const userData = usersList.find(u => 
      (u.nama_lengkap || '').toLowerCase().trim() === namaAbsen || 
      (u.username || '').toLowerCase().trim() === namaAbsen
    )
    
    return {
      ...a,
      rolePegawai: userData ? userData.role : 'Kasir'
    }
  })

  const getFilteredData = () => {
    const hariIni = new Date()
    return absensiPegawai.filter(item => {
      const tglString = item.tanggal
      if (!tglString) return true
      const tglItem = new Date(tglString)
      
      let passDate = true
      if (filterWaktu === 'Hari Ini') passDate = tglItem.toDateString() === hariIni.toDateString()
      else if (filterWaktu === 'Bulan Ini') passDate = tglItem.getMonth() === hariIni.getMonth() && tglItem.getFullYear() === hariIni.getFullYear()
      else if (filterWaktu === 'Pilih Tanggal') {
        if (!startDate && !endDate) passDate = true 
        else {
          const tTime = tglItem.getTime()
          const sTime = startDate ? new Date(startDate).setHours(0,0,0,0) : 0
          const eTime = endDate ? new Date(endDate).setHours(23,59,59,999) : Infinity
          passDate = tTime >= sTime && tTime <= eTime
        }
      }

      let passRole = true
      if (tabAktif === 'Kasir') {
        passRole = item.rolePegawai === 'Kasir' || item.rolePegawai === 'Investor'
      } else if (tabAktif === 'Lapangan') {
        passRole = item.rolePegawai === 'Sales' || item.rolePegawai === 'Owner' || item.rolePegawai === 'Super Admin'
      }

      return passDate && passRole
    })
  }

  const dataTampil = getFilteredData()

  const getMapLink = (lokasi) => {
    if (!lokasi) return null
    return `https://www.google.com/maps?q=${lokasi.replace(/\s+/g, '')}`
  }

  // FUNGSI BARU: HAPUS ABSENSI
  const handleHapusAbsen = (id, nama) => {
    Swal.fire({
      title: 'Hapus Data Absen?',
      html: `Yakin ingin menghapus kehadiran <b>${nama}</b> secara permanen?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#94a3b8',
      confirmButtonText: 'Ya, Hapus!'
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          await deleteDoc(doc(db, 'absensi', id))
          Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Data kehadiran dihapus.', showConfirmButton: false, timer: 2000 })
        } catch (error) {
          Swal.fire('Gagal', error.message, 'error')
        }
      }
    })
  }

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans overflow-hidden">
      
      <div className="bg-slate-900 text-white shadow-lg p-4 flex flex-col sm:flex-row justify-between items-center gap-3 z-10 shrink-0">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 p-2 rounded-full transition-colors shrink-0 border border-slate-700 shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold tracking-wide">Pantau Kehadiran GPS</h1>
        </div>
        <div className="flex bg-white/10 rounded-xl p-1 shadow-inner overflow-x-auto w-full sm:w-auto border border-slate-700">
          {['Hari Ini', 'Bulan Ini', 'Semua Waktu', 'Pilih Tanggal'].map(w => (
            <button 
              key={w} onClick={() => setFilterWaktu(w)}
              className={`flex-1 sm:flex-none px-4 py-1.5 rounded-lg text-xs md:text-sm font-bold transition-all whitespace-nowrap ${filterWaktu === w ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-300 hover:bg-white/20'}`}
            >
              {w}
            </button>
          ))}
        </div>
      </div>

      {filterWaktu === 'Pilih Tanggal' && (
        <div className="bg-white border-b border-slate-200 px-4 py-2 flex flex-wrap justify-center items-center gap-2 md:gap-4 shrink-0 z-10 animate-in slide-in-from-top-2">
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
            <span className="text-xs font-bold text-slate-500">Dari:</span>
            <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="text-xs font-bold bg-white border border-slate-200 rounded px-2 py-1 outline-none focus:border-indigo-500 text-slate-700 cursor-pointer" />
          </div>
          <span className="text-slate-400 font-bold hidden md:block">Sampai</span>
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200">
            <span className="text-xs font-bold text-slate-500 md:hidden">Sampai:</span>
            <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="text-xs font-bold bg-white border border-slate-200 rounded px-2 py-1 outline-none focus:border-indigo-500 text-slate-700 cursor-pointer" />
          </div>
        </div>
      )}

      {/* TAB PEMISAH ABSENSI */}
      <div className="bg-white border-b border-slate-200 px-4 py-2 shrink-0 z-10 flex justify-center gap-2">
        {['Kasir', 'Lapangan'].map(tab => (
          <button 
            key={tab} onClick={() => setTabAktif(tab)}
            className={`px-6 py-2 rounded-full text-sm font-black transition-all shadow-sm ${tabAktif === tab ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200 border border-slate-200'}`}
          >
            {tab === 'Kasir' ? '🏪 ' : '🛵 '}
            Bagian {tab}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50/50">
        <div className="max-w-6xl mx-auto">
          
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-[70vh] animate-in fade-in slide-in-from-bottom-4">
            
            <div className="p-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center shrink-0">
              <h3 className="font-bold text-slate-800 flex items-center gap-2">
                <span>{tabAktif === 'Kasir' ? '🏪' : '🛵'}</span> 
                Tabel Absensi & GPS ({dataTampil.length} Rekord)
              </h3>
            </div>

            <div className="overflow-x-auto overflow-y-auto flex-1">
              <table className="w-full text-left text-sm whitespace-nowrap">
                <thead className="bg-white border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold tracking-wider sticky top-0 z-10">
                  <tr>
                    <th className="p-4 bg-white">Tanggal</th>
                    <th className="p-4 bg-white">Nama Pegawai</th>
                    <th className="p-4 bg-white text-center text-blue-600">Jam Masuk</th>
                    <th className="p-4 bg-white text-center">Lokasi GPS Masuk</th>
                    <th className="p-4 bg-white text-center text-orange-600">Jam Pulang</th>
                    <th className="p-4 bg-white text-center text-emerald-600">Status Uang Makan</th>
                    <th className="p-4 bg-white text-center text-red-500">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr><td colSpan="7" className="p-10 text-center text-slate-400 font-bold">Memuat koordinat GPS...</td></tr>
                  ) : dataTampil.length === 0 ? (
                    <tr><td colSpan="7" className="p-10 text-center text-slate-400 font-bold border-2 border-dashed border-slate-200 rounded-xl m-4">Tidak ada data absensi untuk periode ini.</td></tr>
                  ) : (
                    dataTampil.map((absen, idx) => (
                      <tr key={absen.id || idx} className="hover:bg-slate-50 transition-colors">
                        <td className="p-4 font-bold text-slate-700">
                          {new Date(absen.tanggal).toLocaleDateString('id-ID', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' })}
                        </td>
                        <td className="p-4">
                          <p className="font-black text-slate-800">{absen.user}</p>
                          <p className="text-[9px] font-bold text-slate-400 uppercase">{absen.rolePegawai}</p>
                        </td>
                        <td className="p-4 text-center font-black text-blue-600 text-lg bg-blue-50/30">
                          {absen.waktu_masuk || '--:--'}
                        </td>
                        <td className="p-4 text-center">
                          {absen.lokasi_masuk ? (
                            <a 
                              href={getMapLink(absen.lokasi_masuk)} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-blue-100 text-blue-700 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors border border-slate-200 hover:border-blue-300 shadow-sm"
                            >
                              <span>📍</span> Buka Peta
                            </a>
                          ) : (
                            <span className="text-xs text-slate-400 font-bold">Tidak Terdeteksi</span>
                          )}
                        </td>
                        <td className="p-4 text-center font-black text-orange-600 text-lg bg-orange-50/30">
                          {absen.waktu_pulang || '--:--'}
                        </td>
                        <td className="p-4 text-center">
                          {absen.uang_makan_cair ? (
                            <span className="bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full text-[10px] font-black border border-emerald-300 inline-flex items-center gap-1 shadow-sm">
                              <span>✅</span> CAIR
                            </span>
                          ) : (
                            <span className="bg-red-50 text-red-600 px-3 py-1 rounded-full text-[10px] font-black border border-red-200 inline-flex items-center gap-1">
                              <span>❌</span> TIDAK
                            </span>
                          )}
                        </td>
                        <td className="p-4 text-center">
                          <button 
                            onClick={() => handleHapusAbsen(absen.id, absen.user)} 
                            className="bg-red-50 text-red-600 hover:bg-red-100 hover:text-red-700 p-2 rounded-lg text-xs font-bold transition-colors border border-red-100 shadow-sm active:scale-95"
                          >
                            🗑️ Hapus
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

    </div>
  )
}

export default Absensi
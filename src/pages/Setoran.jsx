import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, query, orderBy, doc, writeBatch } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Setoran() {
  const navigate = useNavigate()
  
  const userNama = localStorage.getItem('userNama') || 'Kasir'
  
  // State Hari Ini
  const [totalTunai, setTotalTunai] = useState(0)
  const [totalQRIS, setTotalQRIS] = useState(0)
  const [totalTransfer, setTotalTransfer] = useState(0)
  const [pengeluaranKasir, setPengeluaranKasir] = useState(0)
  const [trxCount, setTrxCount] = useState(0)

  // Menyimpan data pengeluaran agar bisa ditampilkan sebagai rincian
  const [daftarPengeluaran, setDaftarPengeluaran] = useState([])

  const [activeTrxIds, setActiveTrxIds] = useState([])
  const [activePengeluaranIds, setActivePengeluaranIds] = useState([])

  const [riwayatShift, setRiwayatShift] = useState([])

  // State Modal Pengeluaran
  const [showModalPengeluaran, setShowModalPengeluaran] = useState(false)
  const [formPengeluaran, setFormPengeluaran] = useState({ keterangan: '', nominal: '' })

  useEffect(() => {
    const hariIni = new Date().toISOString().split('T')[0]

    const unsubTrx = onSnapshot(collection(db, 'transaksi'), (snapshot) => {
      let tunai = 0, qris = 0, transfer = 0, count = 0
      let unrecordedIds = []

      snapshot.docs.forEach(document => {
        const data = document.data()
        if (data.sumber !== 'Kanvas (Lapangan)' && data.tanggal && data.tanggal.startsWith(hariIni) && !data.is_rekapan_shift) {
          count++
          unrecordedIds.push(document.id)
          if (data.metode === 'Tunai') tunai += data.omset
          else if (data.metode === 'QRIS') qris += data.omset
          else if (data.metode === 'Transfer') transfer += data.omset
        }
      })
      
      setTotalTunai(tunai)
      setTotalQRIS(qris)
      setTotalTransfer(transfer)
      setTrxCount(count)
      setActiveTrxIds(unrecordedIds)
    })

    const unsubKeluar = onSnapshot(collection(db, 'pengeluaran'), (snapshot) => {
      let keluarLaci = 0
      let unrecordedIds = []
      let listKeluar = []

      snapshot.docs.forEach(document => {
        const data = document.data()
        if (data.tanggal && data.tanggal.startsWith(hariIni) && data.sumber === 'Toko Fisik' && !data.is_rekapan_shift) {
          keluarLaci += (data.nominal || 0)
          unrecordedIds.push(document.id)
          listKeluar.push({ id: document.id, ...data })
        }
      })
      
      // Urutkan pengeluaran dari yang terbaru
      listKeluar.sort((a, b) => new Date(b.tanggal) - new Date(a.tanggal))

      setPengeluaranKasir(keluarLaci)
      setActivePengeluaranIds(unrecordedIds)
      setDaftarPengeluaran(listKeluar)
    })

    const qShift = query(collection(db, 'laporan_shift'), orderBy('waktu_tutup', 'desc'))
    const unsubShift = onSnapshot(qShift, (snapshot) => {
      setRiwayatShift(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    return () => { unsubTrx(); unsubKeluar(); unsubShift() }
  }, [])

  const uangLaciSeharusnya = totalTunai - pengeluaranKasir
  const omsetKotorTotal = totalTunai + totalQRIS + totalTransfer

  const formatTanggal = (isoString) => {
    const date = new Date(isoString)
    return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  }

  const formatRibuan = (angka) => {
    const raw = angka.toString().replace(/\D/g, '')
    return raw ? parseInt(raw, 10).toLocaleString('id-ID') : ''
  }

  const handleSimpanPengeluaran = async () => {
    const nom = parseInt(formPengeluaran.nominal.replace(/\D/g, '')) || 0
    if (nom <= 0) return Swal.fire('Error', 'Nominal pengeluaran tidak valid!', 'error')
    if (!formPengeluaran.keterangan.trim()) return Swal.fire('Error', 'Keterangan wajib diisi!', 'error')

    Swal.showLoading()
    try {
      await addDoc(collection(db, 'pengeluaran'), {
        tanggal: new Date().toISOString(),
        petugas: userNama,
        nominal: nom,
        keterangan: formPengeluaran.keterangan,
        sumber: 'Toko Fisik',
        is_rekapan_shift: false
      })
      
      Swal.fire({ toast: true, position: 'top-end', showConfirmButton: false, timer: 1500, icon: 'success', title: 'Pengeluaran Dicatat' })
      setShowModalPengeluaran(false)
      setFormPengeluaran({ keterangan: '', nominal: '' })
    } catch (err) {
      Swal.fire('Gagal', err.message, 'error')
    }
  }

  const handleTutupShift = () => {
    if (trxCount === 0) {
      return Swal.fire({ icon: 'warning', title: 'Sudah Bersih', text: 'Tidak ada transaksi baru yang perlu direkap saat ini.' })
    }

    Swal.fire({
      title: 'Tutup Shift Sekarang?',
      html: `Uang fisik yang harus ada di laci kasir: <br/><b style="font-size:24px; color:#10b981;">Rp ${uangLaciSeharusnya.toLocaleString('id-ID')}</b><br/><br/>Setelah ditutup, angka akan di-reset menjadi Rp 0 untuk shift berikutnya.`,
      icon: 'info',
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      cancelButtonColor: '#94a3b8',
      confirmButtonText: 'Ya, Simpan Laporan!',
      cancelButtonText: 'Batal'
    }).then(async (result) => {
      if (result.isConfirmed) {
        Swal.fire({ title: 'Menyimpan & Me-reset Data...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })
        
        try {
          await addDoc(collection(db, 'laporan_shift'), {
            waktu_tutup: new Date().toISOString(),
            petugas: userNama,
            total_struk: trxCount,
            total_tunai: totalTunai,
            total_qris: totalQRIS,
            total_transfer: totalTransfer,
            pengeluaran_laci: pengeluaranKasir,
            setoran_tunai: uangLaciSeharusnya,
            omset_kotor: omsetKotorTotal
          })

          const batch = writeBatch(db)

          activeTrxIds.forEach(id => {
            const ref = doc(db, 'transaksi', id)
            batch.update(ref, { is_rekapan_shift: true })
          })

          activePengeluaranIds.forEach(id => {
            const ref = doc(db, 'pengeluaran', id)
            batch.update(ref, { is_rekapan_shift: true })
          })

          await batch.commit()
          
          Swal.fire({ icon: 'success', title: 'Shift Berhasil Ditutup!', text: 'Layar kasir telah di-reset untuk shift selanjutnya.', timer: 2500, showConfirmButton: false })
        } catch (error) {
          Swal.fire({ icon: 'error', title: 'Gagal', text: error.message })
        }
      }
    })
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans relative">
      
      <div className="bg-slate-900 text-white shadow-lg p-4 flex justify-between items-center z-10 sticky top-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 p-2 rounded-full transition-colors border border-slate-700 shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold tracking-wide">Setoran & Tutup Shift</h1>
        </div>
        <div className="bg-emerald-900/50 text-emerald-200 px-4 py-1.5 rounded-full font-bold text-xs border border-emerald-800 shadow-sm">
          Kasir Aktif: {userNama.split(' ')[0]}
        </div>
      </div>

      <div className="flex-1 p-4 md:p-6 max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-slate-800">Status Transaksi Berjalan</h2>
          
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
              <p className="text-xs font-bold text-slate-500 mb-1">💵 Tunai</p>
              <h3 className="text-lg font-black text-slate-800">Rp {totalTunai.toLocaleString('id-ID')}</h3>
            </div>
            <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
              <p className="text-xs font-bold text-slate-500 mb-1">📱 QRIS</p>
              <h3 className="text-lg font-black text-indigo-600">Rp {totalQRIS.toLocaleString('id-ID')}</h3>
            </div>
            <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
              <p className="text-xs font-bold text-slate-500 mb-1">💳 Transfer</p>
              <h3 className="text-lg font-black text-blue-600">Rp {totalTransfer.toLocaleString('id-ID')}</h3>
            </div>
          </div>

          <div className="bg-white p-5 rounded-2xl shadow-md border-2 border-indigo-100 relative overflow-hidden">
            
            <div className="flex justify-between items-center mb-4">
              <p className="text-sm font-bold text-slate-600">Pengeluaran Laci Kasir:</p>
              <button 
                onClick={() => setShowModalPengeluaran(true)} 
                className="bg-orange-100 text-orange-700 hover:bg-orange-200 px-3 py-1.5 rounded-lg text-xs font-black transition-colors border border-orange-200 flex items-center gap-1 shadow-sm"
              >
                <span className="text-sm leading-none">+</span> Catat Keluar
              </button>
            </div>

            {/* DAFTAR RINCIAN PENGELUARAN YANG DILAKUKAN HARI INI */}
            {daftarPengeluaran.length > 0 && (
              <div className="mb-4 space-y-2 max-h-32 overflow-y-auto pr-1">
                {daftarPengeluaran.map(p => (
                  <div key={p.id} className="flex justify-between items-center text-xs bg-red-50/50 p-2.5 rounded-lg border border-red-100">
                    <span className="font-bold text-slate-700 truncate pr-2">{p.keterangan}</span>
                    <span className="font-black text-red-500 whitespace-nowrap">- Rp {p.nominal.toLocaleString('id-ID')}</span>
                  </div>
                ))}
              </div>
            )}
            
            <div className="flex justify-between items-end border-t border-slate-100 pt-4">
              <div>
                <p className="text-xs font-bold text-indigo-500 uppercase tracking-wider mb-1">Uang Fisik Wajib Disetor</p>
                <h2 className="text-4xl font-black text-emerald-600 leading-none">
                  {uangLaciSeharusnya < 0 ? `-Rp ${Math.abs(uangLaciSeharusnya).toLocaleString('id-ID')}` : `Rp ${uangLaciSeharusnya.toLocaleString('id-ID')}`}
                </h2>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-bold text-slate-400">Total Transaksi</p>
                <p className="text-sm font-bold text-slate-700">{trxCount} Struk</p>
              </div>
            </div>

            {trxCount > 0 ? (
              <button 
                onClick={handleTutupShift}
                className="w-full mt-6 bg-gradient-to-r from-indigo-600 to-blue-700 hover:from-indigo-700 hover:to-blue-800 text-white py-4 rounded-xl font-bold text-lg shadow-lg transition-all transform hover:-translate-y-1"
              >
                🔐 TUTUP SHIFT & REKAP SEKARANG
              </button>
            ) : (
              <div className="w-full mt-6 bg-emerald-50 border border-emerald-200 text-emerald-700 py-4 rounded-xl font-bold text-sm text-center flex items-center justify-center gap-2">
                <span className="text-lg">✅</span> Semua transaksi sudah direkap. Laci aman.
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 flex flex-col h-full">
          <h2 className="text-lg font-bold text-slate-800">Arsip Tutup Shift / Setoran</h2>
          
          <div className="bg-white flex-1 rounded-2xl shadow-sm border border-slate-200 p-4 overflow-y-auto">
            {riwayatShift.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-400 font-bold">Belum ada riwayat setoran.</div>
            ) : (
              <div className="space-y-3">
                {riwayatShift.map((shift) => (
                  <div key={shift.id} className="p-4 rounded-xl border border-slate-100 bg-slate-50 hover:bg-white hover:shadow-md transition-all">
                    <div className="flex justify-between items-start mb-3 border-b border-slate-200 pb-2">
                      <div>
                        <h4 className="font-bold text-slate-800 text-sm">{formatTanggal(shift.waktu_tutup)}</h4>
                        <p className="text-xs text-slate-500">Kasir: <span className="font-bold text-slate-700">{shift.petugas}</span></p>
                      </div>
                      <span className="bg-indigo-100 text-indigo-700 text-[10px] font-bold px-2 py-1 rounded-md">{shift.total_struk} Transaksi</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <p className="text-slate-500 font-bold mb-0.5">Setoran Tunai (Fisik)</p>
                        <p className="font-black text-emerald-600 text-sm">Rp {shift.setoran_tunai?.toLocaleString('id-ID')}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-slate-500 font-bold mb-0.5">Total Omset Kotor</p>
                        <p className="font-black text-indigo-600 text-sm">Rp {shift.omset_kotor?.toLocaleString('id-ID')}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>

      {/* ================= MODAL INPUT PENGELUARAN TOKO ================= */}
      {/* PENGGUNAAN CLASS FIXED AGAR TIDAK TENGGELAM SAAT DI-SCROLL */}
      {showModalPengeluaran && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-sm animate-in fade-in zoom-in duration-200 overflow-hidden flex flex-col">
            <div className="bg-orange-500 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg flex items-center gap-2"><span>💸</span> Ambil Uang Laci</h3>
              <button onClick={() => setShowModalPengeluaran(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Keterangan / Keperluan</label>
                <input 
                  type="text" 
                  value={formPengeluaran.keterangan} 
                  onChange={e => setFormPengeluaran({...formPengeluaran, keterangan: e.target.value})} 
                  placeholder="Ketik keperluan (misal: Beli Kresek, Parkir...)" 
                  className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm outline-none focus:border-orange-500" 
                />
              </div>
              
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nominal Terpakai (Rp)</label>
                <input 
                  type="text" 
                  inputMode="numeric" 
                  value={formPengeluaran.nominal} 
                  onChange={e => setFormPengeluaran({...formPengeluaran, nominal: formatRibuan(e.target.value)})} 
                  placeholder="Contoh: 15.000" 
                  className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-2xl text-slate-800 outline-none focus:border-orange-500" 
                />
              </div>

              <button 
                onClick={handleSimpanPengeluaran} 
                className="w-full bg-orange-500 hover:bg-orange-600 text-white py-3.5 rounded-xl font-bold shadow-md mt-4 transition-colors"
              >
                Catat Pengeluaran
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

export default Setoran
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function BagiHasil() {
  const navigate = useNavigate()
  const userRole = localStorage.getItem('userRole') || 'Sales'

  const isInvestor = userRole === 'Investor'
  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'

  // ================= GENERATOR DAFTAR PERIODE (15 - 14) =================
  const generateDaftarPeriode = () => {
    const periods = []
    const today = new Date()
    let currentMonth = today.getMonth()
    let currentYear = today.getFullYear()
    
    if (today.getDate() < 15) {
      currentMonth -= 1
    }

    for (let i = 0; i < 12; i++) {
      const startDate = new Date(currentYear, currentMonth - i, 15, 0, 0, 0)
      const endDate = new Date(currentYear, currentMonth - i + 1, 14, 23, 59, 59)
      
      const label = `${startDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} - ${endDate.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}`
      
      periods.push({
        id: `periode-${i}`,
        label,
        start: startDate,
        end: endDate
      })
    }
    return periods
  }

  const [daftarPeriode] = useState(generateDaftarPeriode())
  const [periodeAktif, setPeriodeAktif] = useState(daftarPeriode[0])

  const [investorList, setInvestorList] = useState([])
  const [transaksiList, setTransaksiList] = useState([])
  const [produkList, setProdukList] = useState([]) 
  
  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState('tambah')
  const [activeId, setActiveId] = useState(null)
  const [form, setForm] = useState({ nama: '', bank: '', norek: '', an: '', persentase: '' })

  const hariIni = new Date()
  const tanggalHariIni = hariIni.getDate()
  const isWaktuBagiHasil = isOwner && (tanggalHariIni === 14 || tanggalHariIni === 15) && periodeAktif.id === 'periode-0'

  useEffect(() => {
    const unsubInvestor = onSnapshot(collection(db, 'investor'), (snapshot) => {
      setInvestorList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    const unsubTrx = onSnapshot(collection(db, 'transaksi'), (snapshot) => {
      setTransaksiList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      setProdukList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })

    return () => { unsubInvestor(); unsubTrx(); unsubProduk() }
  }, [])

  if (!isOwner && !isInvestor) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-slate-100 p-4">
        <div className="bg-white p-8 rounded-3xl shadow-xl text-center max-w-sm w-full">
          <div className="text-5xl mb-4">⛔</div>
          <h1 className="text-xl font-bold mb-2">Akses Terlarang</h1>
          <p className="text-sm text-slate-500 mb-6">Halaman ini khusus untuk pantauan Owner dan Investor.</p>
          <button onClick={() => navigate('/dashboard')} className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold">Kembali</button>
        </div>
      </div>
    )
  }

  // ================= MESIN HITUNG TERPUSAT (HANYA TOKO FISIK) =================
  const getModalAkurat = (trx) => {
    let mod = Number(trx.modal) || 0
    if (mod === 0 && trx.items && Array.isArray(trx.items)) {
      mod = trx.items.reduce((sum, i) => {
        let itemModal = Number(i.modal) || 0
        if (itemModal === 0) {
          const prodMatched = produkList.find(p => p.nama === i.nama)
          if (prodMatched) itemModal = Number(prodMatched.modal) || 0
        }
        return sum + (itemModal * (Number(i.qty) || 0))
      }, 0)
    }
    return mod
  }

  const trxTokoPeriode = transaksiList.filter(trx => {
    const trxDate = new Date(trx.tanggal)
    return trxDate >= periodeAktif.start && trxDate <= periodeAktif.end && trx.sumber && trx.sumber.includes('Toko')
  })

  // METRIK GLOBAL TOKO
  const totalOmsetToko = trxTokoPeriode.reduce((sum, trx) => sum + (Number(trx.omset) || 0), 0)
  const totalModalAsli = trxTokoPeriode.reduce((sum, trx) => sum + getModalAkurat(trx), 0)
  const totalUP = trxTokoPeriode.reduce((sum, trx) => sum + (Number(trx.dana_operasional) || 0), 0)

  // LOGIKA INVESTOR
  const totalModalPenjualan = totalModalAsli + totalUP
  const labaBersihToko = totalOmsetToko - totalModalPenjualan

  // BAGI HASIL
  const porsiInvestorTerkumpul = labaBersihToko > 0 ? labaBersihToko * 0.40 : 0
  const porsiOwner = labaBersihToko > 0 ? labaBersihToko * 0.60 : 0

  const totalPersenTerpakai = investorList.reduce((sum, inv) => sum + (Number(inv.persentase) || 0), 0)
  const sisaPersen = 100 - totalPersenTerpakai

  const formatRibuan = (angka) => Math.round(angka).toLocaleString('id-ID')

  const bukaModalTambah = () => {
    setModalType('tambah')
    setForm({ nama: '', bank: '', norek: '', an: '', persentase: '' })
    setShowModal(true)
  }

  const bukaModalEdit = (inv) => {
    setModalType('edit')
    setActiveId(inv.id)
    setForm({ nama: inv.nama, bank: inv.bank, norek: inv.norek, an: inv.an, persentase: inv.persentase })
    setShowModal(true)
  }

  const handleSimpan = async () => {
    const inputPersen = Number(form.persentase)
    if (!form.nama || !form.norek || !form.persentase) return Swal.fire('Error', 'Nama, No Rekening, dan Persentase wajib diisi!', 'error')
    
    const persenTersedia = modalType === 'tambah' 
      ? sisaPersen 
      : sisaPersen + Number(investorList.find(i => i.id === activeId)?.persentase || 0)

    const persenInputBulat = Math.round(inputPersen * 100)
    const persenTersediaBulat = Math.round(persenTersedia * 100)

    if (persenInputBulat > persenTersediaBulat) {
      return Swal.fire('Gagal', `Sisa kuota persentase hanya ${persenTersedia.toFixed(2)}%`, 'error')
    }

    try {
      if (modalType === 'tambah') {
        await addDoc(collection(db, 'investor'), form)
        Swal.fire('Berhasil', 'Investor ditambahkan.', 'success')
      } else {
        await updateDoc(doc(db, 'investor', activeId), form)
        Swal.fire('Diperbarui', 'Data investor diubah.', 'success')
      }
      setShowModal(false)
    } catch (error) { Swal.fire('Gagal', error.message, 'error') }
  }

  const handleHapus = (id) => {
    Swal.fire({
      title: 'Hapus Investor?', text: "Data ini tidak bisa dikembalikan!", icon: 'warning',
      showCancelButton: true, confirmButtonColor: '#d33', confirmButtonText: 'Ya, Hapus!'
    }).then(async (result) => {
      if (result.isConfirmed) {
        await deleteDoc(doc(db, 'investor', id))
        Swal.fire('Terhapus!', '', 'success')
      }
    })
  }

  const handleCopy = (teks) => {
    navigator.clipboard.writeText(teks)
    Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'No Rekening Disalin!', showConfirmButton: false, timer: 1500 })
  }

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans overflow-hidden relative">
      
      <div className="bg-slate-900 text-white shadow-lg p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 p-2 rounded-full transition-colors">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold">{isOwner ? 'Distribusi Bagi Hasil' : 'Transparansi Bagi Hasil'}</h1>
        </div>
        {isOwner && (
          <button onClick={bukaModalTambah} disabled={sisaPersen <= 0} className="bg-emerald-500 hover:bg-emerald-600 text-white px-4 py-2 rounded-xl font-bold text-sm shadow-md transition-all disabled:opacity-50">
            + Tambah Investor
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-6">
        <div className="max-w-6xl mx-auto space-y-6">
          
          {isOwner && isWaktuBagiHasil && (
            <div className="bg-red-500 text-white p-4 rounded-2xl shadow-lg border border-red-600 flex items-start gap-4 animate-in slide-in-from-top-4">
              <div className="text-4xl">🚨</div>
              <div>
                <h2 className="font-black text-lg uppercase tracking-wider mb-1">Waktunya Pembagian Hasil!</h2>
                <p className="font-medium text-sm text-red-50">Hari ini adalah tanggal {tanggalHariIni}. Segera rekap data laba bersih dan siapkan dana untuk ditransfer ke rekening para investor selambat-lambatnya besok.</p>
              </div>
            </div>
          )}

          <div className="bg-white p-4 md:p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col items-center justify-center text-center">
            <p className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-2">Pilih Periode Perhitungan</p>
            <select 
              value={periodeAktif.id}
              onChange={(e) => setPeriodeAktif(daftarPeriode.find(p => p.id === e.target.value))}
              className="bg-indigo-50 border border-indigo-200 text-indigo-700 font-black text-lg md:text-xl py-2 px-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer text-center w-full max-w-md appearance-none shadow-sm"
            >
              {daftarPeriode.map(p => (
                <option key={p.id} value={p.id}>{p.label} {p.id === 'periode-0' ? '(Saat Ini)' : ''}</option>
              ))}
            </select>
          </div>

          {/* TAMPILAN OWNER */}
          {isOwner && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Total Laba Bersih</p>
                <h2 className="text-2xl font-black text-slate-800">Rp {formatRibuan(labaBersihToko)}</h2>
                <p className="text-[10px] font-bold text-emerald-600 mt-2 bg-emerald-50 inline-block px-2 py-1 rounded">Dasar Pembagian 60:40</p>
              </div>
              <div className="bg-amber-50 p-5 rounded-2xl shadow-sm border border-amber-200">
                <p className="text-[10px] font-bold text-amber-600 uppercase tracking-widest mb-1">Dana Operasional (Up)</p>
                <h2 className="text-2xl font-black text-amber-600">Rp {formatRibuan(totalUP)}</h2>
                <p className="text-[10px] font-bold text-amber-700 mt-2 bg-amber-100 inline-block px-2 py-1 rounded">Tidak Dibagikan (Aman)</p>
              </div>
              <div className="bg-blue-600 text-white p-5 rounded-2xl shadow-sm relative overflow-hidden">
                <div className="absolute -right-4 -bottom-4 opacity-10 text-8xl">👑</div>
                <p className="text-[10px] font-bold text-blue-200 uppercase tracking-widest mb-1">Hak Owner (60%)</p>
                <h2 className="text-2xl font-black text-white relative z-10">Rp {formatRibuan(porsiOwner)}</h2>
                <p className="text-[10px] font-bold text-blue-100 mt-2">Masuk ke Kas Utama</p>
              </div>
              <div className="bg-indigo-600 text-white p-5 rounded-2xl shadow-sm relative overflow-hidden">
                <div className="absolute -right-4 -bottom-4 opacity-10 text-8xl">👥</div>
                <p className="text-[10px] font-bold text-indigo-200 uppercase tracking-widest mb-1">Hak Investor (40%)</p>
                <h2 className="text-2xl font-black text-white relative z-10">Rp {formatRibuan(porsiInvestorTerkumpul)}</h2>
                <p className="text-[10px] font-bold text-indigo-100 mt-2">Dibagi ke {investorList.length} orang</p>
              </div>
            </div>
          )}

          {/* TAMPILAN INVESTOR */}
          {isInvestor && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Omset Toko</p>
                <h2 className="text-2xl font-black text-slate-800">Rp {formatRibuan(totalOmsetToko)}</h2>
              </div>
              <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[10px] font-bold text-red-500 uppercase tracking-widest mb-1" title="Modal Asli + Biaya Operasional (UP)">Modal Penjualan</p>
                <h2 className="text-2xl font-black text-red-600">Rp {formatRibuan(totalModalPenjualan)}</h2>
              </div>
              <div className="bg-blue-50 p-5 rounded-2xl shadow-sm border border-blue-200">
                <p className="text-[10px] font-bold text-blue-600 uppercase tracking-widest mb-1">Laba Bersih</p>
                <h2 className="text-2xl font-black text-blue-700">Rp {formatRibuan(labaBersihToko)}</h2>
              </div>
              <div className="bg-indigo-600 text-white p-5 rounded-2xl shadow-sm relative overflow-hidden">
                <div className="absolute -right-4 -bottom-4 opacity-10 text-8xl">👥</div>
                <p className="text-[10px] font-bold text-indigo-200 uppercase tracking-widest mb-1">Hak Investor (40%)</p>
                <h2 className="text-2xl font-black text-white relative z-10">Rp {formatRibuan(porsiInvestorTerkumpul)}</h2>
                <p className="text-[10px] font-bold text-indigo-100 mt-2">Dibagi ke {investorList.length} orang</p>
              </div>
            </div>
          )}

          {isOwner && (
            <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex items-center justify-between">
              <div>
                <p className="font-bold text-slate-700">Kapasitas Slot Investor</p>
                <p className="text-[10px] md:text-xs text-slate-500">Berdasarkan 100% dari Porsi Hak Investor (40% Laba Bersih)</p>
              </div>
              <div className="text-right">
                <p className="text-xl md:text-2xl font-black text-indigo-600">{totalPersenTerpakai.toFixed(2)}% Terpakai</p>
                <p className={`text-xs font-bold ${sisaPersen <= 0 ? 'text-red-500' : 'text-emerald-500'}`}>
                  Sisa Kuota: {sisaPersen.toFixed(2)}%
                </p>
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-100 bg-slate-50">
              <h3 className="font-bold text-slate-800">Rincian Transfer Investor</h3>
            </div>
            <div className="divide-y divide-slate-100">
              {investorList.length === 0 ? (
                <div className="p-10 text-center text-slate-400 font-bold">Belum ada data investor.</div>
              ) : (
                [...investorList]
                  .sort((a, b) => Number(b.persentase) - Number(a.persentase)) 
                  .map((inv, index) => {
                    const nominalDapat = porsiInvestorTerkumpul * (Number(inv.persentase) / 100)
                    return (
                      <div key={inv.id} className="p-4 flex flex-col md:flex-row justify-between md:items-center gap-4 hover:bg-slate-50 transition-colors">
                        <div className="flex items-start gap-4">
                          <div className="w-10 h-10 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-black shrink-0 mt-1">{index + 1}</div>
                          <div>
                            <h4 className="font-bold text-slate-800 text-lg">{inv.nama}</h4>
                            
                            <div className="flex items-center gap-2 mt-1">
                              <p className="text-xs font-medium text-slate-500">
                                <span className="font-bold text-slate-700">{inv.bank}</span> • <span className="font-mono text-slate-800">{inv.norek}</span>
                              </p>
                              <button 
                                onClick={() => handleCopy(inv.norek)}
                                className="bg-slate-200 hover:bg-slate-300 text-slate-600 px-2 py-0.5 rounded text-[10px] font-bold transition-colors shadow-sm"
                                title="Copy No Rekening"
                              >
                                📋 Copy
                              </button>
                            </div>
                            <p className="text-xs font-medium text-slate-500 mt-0.5">a/n {inv.an || inv.nama}</p>
                          </div>
                        </div>
                        
                        <div className="flex items-center justify-between md:justify-end gap-4 md:gap-6 bg-slate-100 md:bg-transparent p-3 md:p-0 rounded-xl">
                          <div className="text-left md:text-right">
                            <p className="text-[9px] font-bold text-slate-400 uppercase">Porsi Bagi Hasil</p>
                            <p className="font-black text-lg text-indigo-600">{Number(inv.persentase).toFixed(2)}%</p>
                          </div>
                          <div className="text-right">
                            <p className="text-[9px] font-bold text-slate-400 uppercase">Nominal Diterima</p>
                            <p className="font-black text-xl text-emerald-600 whitespace-nowrap">Rp {formatRibuan(nominalDapat)}</p>
                          </div>
                          {isOwner && (
                            <div className="flex flex-col gap-1 border-l border-slate-200 pl-4 ml-2 shrink-0">
                              <button onClick={() => bukaModalEdit(inv)} className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-3 py-1 rounded hover:bg-indigo-100">Edit</button>
                              <button onClick={() => handleHapus(inv.id)} className="text-[10px] font-bold text-red-600 bg-red-50 px-3 py-1 rounded hover:bg-red-100">Hapus</button>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                })
              )}
            </div>
          </div>

        </div>
      </div>

      {showModal && isOwner && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in duration-200">
            <div className="bg-indigo-600 p-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-lg">{modalType === 'tambah' ? 'Tambah Investor Baru' : 'Edit Investor'}</h3>
              <button onClick={() => setShowModal(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nama Investor *</label>
                <input type="text" value={form.nama} onChange={e => setForm({...form, nama: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Nama Bank</label>
                  <input type="text" value={form.bank} onChange={e => setForm({...form, bank: e.target.value})} placeholder="Contoh: BSI" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm outline-none" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">No Rekening *</label>
                  <input type="text" value={form.norek} onChange={e => setForm({...form, norek: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm outline-none" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Atas Nama (A/N) Rekening</label>
                <input type="text" value={form.an} onChange={e => setForm({...form, an: e.target.value})} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm outline-none" />
              </div>

              <div className="border-t border-slate-100 pt-3">
                <div className="flex justify-between items-end mb-1">
                  <label className="block text-xs font-bold text-slate-600">Persentase Bagi Hasil (%) *</label>
                  <span className="text-[10px] font-bold text-indigo-600">Maks. Tersedia: {modalType === 'tambah' ? sisaPersen.toFixed(2) : (sisaPersen + Number(investorList.find(i => i.id === activeId)?.persentase || 0)).toFixed(2)}%</span>
                </div>
                <input type="number" step="0.01" value={form.persentase} onChange={e => setForm({...form, persentase: e.target.value})} placeholder="Contoh: 39.47" className="w-full bg-indigo-50 border border-indigo-200 p-3 rounded-xl font-black text-indigo-700 outline-none focus:ring-2 focus:ring-indigo-500 text-lg" />
              </div>

              <button onClick={handleSimpan} className="w-full bg-slate-900 hover:bg-black text-white py-4 rounded-xl font-bold shadow-md mt-4 transition-colors">
                Simpan Data Investor
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default BagiHasil
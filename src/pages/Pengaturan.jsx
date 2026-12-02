import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, doc, getDoc, setDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Pengaturan() {
  const navigate = useNavigate()
  const userRole = localStorage.getItem('userRole') || 'Kasir'
  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'

  const [form, setForm] = useState({
    nama_toko: 'Menara Wangi',
    no_wa: '08123456789',
    logo_url: '',
    ukuran_kertas: '58mm',
    dana_operasional_per_ml: 250,

    limit_stok_kritis_bibit: 10,
    limit_stok_kritis_botol: 10,
    kelipatan_poin_ml: 10,
    target_omset_bulanan: 15000000,
    min_jam_kerja_kasir: 8,

    botol_bonus_id: '',
    botol_bonus_nama: ''
  })

  const [produkBotolList, setProdukBotolList] = useState([])
  const [pencarianBotol, setPencarianBotol] = useState('')
  const [showDropdownBotol, setShowDropdownBotol] = useState(false)

  useEffect(() => {
    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      const dataBotol = snapshot.docs
        .map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
        .filter(p => p.kategori === 'Botol' && p.stok_toko > 0)
        .sort((a, b) => a.nama.localeCompare(b.nama))

      setProdukBotolList(dataBotol)
    })

    const ambilPengaturan = async () => {
      const docToko = await getDoc(doc(db, 'pengaturan', 'toko'))
      const docPoin = await getDoc(doc(db, 'pengaturan', 'poin'))
      const docKasir = await getDoc(doc(db, 'pengaturan', 'kasir'))

      let dataBaru = { ...form }
      if (docToko.exists()) {
        const td = docToko.data()
        dataBaru = {
          ...dataBaru,
          ...td,
          ukuran_kertas: td.ukuran_kertas || '58mm',
          dana_operasional_per_ml: td.dana_operasional_per_ml !== undefined ? Number(td.dana_operasional_per_ml) : 250
        }
      }

      if (docPoin.exists()) {
        const p = docPoin.data()
        dataBaru.kelipatan_poin_ml = p.kelipatan_poin_ml || 10
        dataBaru.botol_bonus_id = p.botol_bonus_id || ''
        dataBaru.botol_bonus_nama = p.botol_bonus_nama || ''
      }

      if (docKasir.exists()) {
        const kd = docKasir.data()
        dataBaru.limit_stok_kritis_bibit = kd.limit_stok_kritis_bibit || kd.limit_stok_kritis || 10
        dataBaru.limit_stok_kritis_botol = kd.limit_stok_kritis_botol || kd.limit_stok_kritis || 10
        dataBaru.target_omset_bulanan = kd.target_omset_bulanan || 15000000
        dataBaru.min_jam_kerja_kasir = kd.min_jam_kerja_kasir || 8
      }

      setForm(dataBaru)
      setPencarianBotol(dataBaru.botol_bonus_nama)
    }
    ambilPengaturan()
    return () => unsubProduk()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!isOwner) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-slate-100 p-4">
        <div className="bg-white p-8 rounded-3xl shadow-xl text-center max-w-sm w-full border border-red-100">
          <div className="text-5xl mb-4">⛔</div>
          <h1 className="text-xl font-bold mb-2">Akses Terlarang</h1>
          <p className="text-sm text-slate-500 mb-6">Halaman Pengaturan hanya boleh diakses oleh Owner.</p>
          <button onClick={() => navigate('/dashboard')} className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold">Kembali</button>
        </div>
      </div>
    )
  }

  const handleLogoUpload = (e) => {
    const file = e.target.files[0]
    if (file) {
      if (file.size > 1024 * 1024) return Swal.fire('Terlalu Besar!', 'Ukuran gambar maksimal adalah 1 MB.', 'error')
      const reader = new FileReader()
      reader.onloadend = () => setForm({ ...form, logo_url: reader.result })
      reader.readAsDataURL(file)
    }
  }

  const handlePilihBotolBonus = (botol) => {
    if (botol) {
      setForm({ ...form, botol_bonus_id: botol.id, botol_bonus_nama: botol.nama })
      setPencarianBotol(botol.nama)
    } else {
      setForm({ ...form, botol_bonus_id: '', botol_bonus_nama: '' })
      setPencarianBotol('')
    }
    setShowDropdownBotol(false)
  }

  const handleSimpan = async () => {
    Swal.showLoading()
    try {
      await setDoc(doc(db, 'pengaturan', 'toko'), {
        nama_toko: form.nama_toko,
        no_wa: form.no_wa,
        logo_url: form.logo_url,
        ukuran_kertas: form.ukuran_kertas,
        dana_operasional_per_ml: Number(form.dana_operasional_per_ml) || 0
      })

      await setDoc(doc(db, 'pengaturan', 'poin'), {
        kelipatan_poin_ml: Number(form.kelipatan_poin_ml),
        botol_bonus_id: form.botol_bonus_id,
        botol_bonus_nama: form.botol_bonus_nama
      })

      await setDoc(doc(db, 'pengaturan', 'kasir'), {
        limit_stok_kritis_bibit: Number(form.limit_stok_kritis_bibit),
        limit_stok_kritis_botol: Number(form.limit_stok_kritis_botol),
        target_omset_bulanan: Number(form.target_omset_bulanan),
        min_jam_kerja_kasir: Number(form.min_jam_kerja_kasir)
      })

      Swal.fire('Tersimpan!', 'Semua pengaturan toko telah diperbarui.', 'success')
    } catch (error) {
      Swal.fire('Gagal', error.message, 'error')
    }
  }

  const fnNum = (val, key) => setForm({ ...form, [key]: Number(val.replace(/\D/g, '')) })

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative">
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide hidden sm:block">Pengaturan Toko</h1>
        </div>
        <button onClick={handleSimpan} className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-xl font-bold shadow-md">Simpan</button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* KOLOM KIRI: Branding, Dana Operasional & POS */}
          <div className="space-y-6">
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
              <h2 className="text-lg font-black text-slate-800 mb-4 flex items-center gap-2">🏢 Branding & Identitas</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-bold text-slate-600 mb-2">Logo Toko / Sistem</label>
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 bg-slate-100 rounded-xl border-2 border-dashed border-slate-300 flex items-center justify-center overflow-hidden shrink-0 relative group">
                      {form.logo_url ? (
                        <>
                          <img src={form.logo_url} alt="Logo" className="w-full h-full object-contain bg-white" />
                          <div onClick={() => setForm({ ...form, logo_url: '' })} className="absolute inset-0 bg-black/50 text-white flex justify-center items-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-xs font-bold">Hapus</div>
                        </>
                      ) : (<span className="text-2xl opacity-50">🖼️</span>)}
                    </div>
                    <div className="flex-1">
                      <input type="file" accept="image/png, image/jpeg, image/jpg" onChange={handleLogoUpload} className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer" />
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-bold text-slate-600 mb-1">Nama Toko</label>
                    <input type="text" value={form.nama_toko} onChange={e => setForm({ ...form, nama_toko: e.target.value })} className="w-full bg-slate-50 border p-2.5 rounded-xl font-bold text-slate-800" />
                  </div>
                  <div>
                    <label className="block text-sm font-bold text-slate-600 mb-1">No. WhatsApp</label>
                    <input type="tel" value={form.no_wa} onChange={e => setForm({ ...form, no_wa: e.target.value })} className="w-full bg-slate-50 border p-2.5 rounded-xl font-bold text-slate-800" />
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-sm border border-amber-200 relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-amber-500 text-white text-[9px] font-black px-3 py-1 rounded-bl-lg uppercase tracking-wider">Kas Operasional</div>
              <h2 className="text-lg font-black text-amber-700 mb-2 flex items-center gap-2">💰 Penyisihan Dana Operasional (Up)</h2>
              <p className="text-xs text-slate-500 mb-4">
                Setiap ml bibit parfum terjual akan otomatis menyisihkan nominal ini ke <b>Kas Operasional Toko</b> (untuk gaji karyawan, listrik, dan kebutuhan toko).
              </p>
              <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 flex items-center justify-between gap-3">
                <div>
                  <label className="block text-xs font-black text-amber-900">Nominal Sisih per 1 ml Bibit</label>
                  <span className="text-[10px] font-bold text-amber-700">Contoh: 10 ml = Rp {(form.dana_operasional_per_ml * 10).toLocaleString('id-ID')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black text-amber-700">Rp</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={form.dana_operasional_per_ml.toLocaleString('id-ID')}
                    onChange={e => fnNum(e.target.value, 'dana_operasional_per_ml')}
                    className="w-24 bg-white border border-amber-300 p-2 rounded-lg font-black text-amber-800 text-center outline-none focus:ring-2 focus:ring-amber-400"
                  />
                  <span className="text-xs font-bold text-amber-700">/ ml</span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
              <h2 className="text-lg font-black text-slate-800 mb-4 flex items-center gap-2">💻 Pengaturan POS & Printer</h2>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-4">
                <label className="block text-sm font-bold text-slate-600 mb-2">Ukuran Kertas Printer Thermal</label>
                <div className="grid grid-cols-2 gap-3">
                  <label className={`cursor-pointer border-2 rounded-xl p-3 flex flex-col items-center justify-center transition-all ${form.ukuran_kertas === '58mm' ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-500'}`}>
                    <input type="radio" name="kertas" value="58mm" checked={form.ukuran_kertas === '58mm'} onChange={() => setForm({ ...form, ukuran_kertas: '58mm' })} className="hidden" />
                    <span className="font-black text-lg">58mm</span>
                    <span className="text-[10px] font-bold text-center mt-1">(Printer Kecil / Bluetooth)</span>
                  </label>
                  <label className={`cursor-pointer border-2 rounded-xl p-3 flex flex-col items-center justify-center transition-all ${form.ukuran_kertas === '80mm' ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-500'}`}>
                    <input type="radio" name="kertas" value="80mm" checked={form.ukuran_kertas === '80mm'} onChange={() => setForm({ ...form, ukuran_kertas: '80mm' })} className="hidden" />
                    <span className="font-black text-lg">80mm</span>
                    <span className="text-[10px] font-bold text-center mt-1">(Printer Meja / Kasir Besar)</span>
                  </label>
                </div>
              </div>

              <div className="bg-red-50 p-4 rounded-xl border border-red-200">
                <label className="block text-sm font-bold text-red-800 mb-1">Limit Peringatan Stok Kritis</label>
                <p className="text-[10px] text-red-600 mb-3">Kasir akan melihat peringatan merah jika sisa produk menyentuh angka ini.</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-white p-3 rounded-lg border border-red-200 flex flex-col items-center">
                    <span className="text-[10px] font-bold text-slate-500 mb-1">BIBIT PARFUM</span>
                    <div className="flex items-center gap-1">
                      <input type="number" value={form.limit_stok_kritis_bibit} onChange={e => setForm({ ...form, limit_stok_kritis_bibit: e.target.value })} className="w-16 bg-red-50 border border-red-300 p-1.5 rounded font-black text-red-800 text-center outline-none" />
                      <span className="text-[10px] font-bold text-red-700">ml</span>
                    </div>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-red-200 flex flex-col items-center">
                    <span className="text-[10px] font-bold text-slate-500 mb-1">BOTOL KOSONG</span>
                    <div className="flex items-center gap-1">
                      <input type="number" value={form.limit_stok_kritis_botol} onChange={e => setForm({ ...form, limit_stok_kritis_botol: e.target.value })} className="w-16 bg-red-50 border border-red-300 p-1.5 rounded font-black text-red-800 text-center outline-none" />
                      <span className="text-[10px] font-bold text-red-700">Pcs</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* KOLOM KANAN: Poin Member & Aturan Global Karyawan */}
          <div className="space-y-6">
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-emerald-500 text-white text-[9px] font-black px-3 py-1 rounded-bl-lg uppercase tracking-wider">Member & HRD</div>
              <h2 className="text-lg font-black text-emerald-600 mb-4 flex items-center gap-2">🎁 Poin Member & Aturan Karyawan</h2>
              <div className="space-y-4">
                <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200">
                  <h3 className="text-xs font-black text-emerald-900 uppercase mb-3 border-b border-emerald-200 pb-2">Aturan Poin Member</h3>

                  <div className="mb-4">
                    <label className="block text-[10px] font-bold text-emerald-800 mb-1">Syarat 1 Poin (Dalam Mili / ml)</label>
                    <div className="flex items-center gap-3">
                      <input type="number" value={form.kelipatan_poin_ml} onChange={e => setForm({ ...form, kelipatan_poin_ml: e.target.value })} className="w-24 bg-white border border-emerald-300 p-2.5 rounded-lg font-black text-emerald-800 text-center focus:outline-none focus:ring-2 focus:ring-emerald-400" />
                      <span className="text-xs font-bold text-emerald-800">ml Bibit = 1 Poin</span>
                    </div>
                  </div>

                  <div className="relative">
                    <label className="block text-[10px] font-bold text-emerald-800 mb-1">Cari Botol Default untuk Penukaran 10 Poin</label>
                    <div className="flex gap-2 relative">
                      <input
                        type="text"
                        placeholder="🔍 Ketik nama botol..."
                        value={pencarianBotol}
                        onChange={(e) => {
                          setPencarianBotol(e.target.value)
                          setShowDropdownBotol(true)
                          setForm({ ...form, botol_bonus_id: '' })
                        }}
                        onFocus={() => setShowDropdownBotol(true)}
                        className={`w-full text-xs font-bold p-2.5 rounded-lg border outline-none bg-white ${form.botol_bonus_id ? 'border-emerald-500 text-emerald-900' : 'border-emerald-300 text-slate-800 focus:border-emerald-500'}`}
                      />
                      {form.botol_bonus_id && (
                        <span className="absolute right-3 top-2.5 text-[10px] bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded font-black">TERPILIH</span>
                      )}
                    </div>

                    {showDropdownBotol && (
                      <div className="absolute z-[99] mt-1 w-full bg-white border border-slate-200 rounded-xl shadow-xl max-h-48 overflow-y-auto">
                        <div className="sticky top-0 bg-slate-100 p-2 border-b border-slate-200 flex justify-between items-center text-[10px] font-bold text-slate-500">
                          <span>Klik botol di bawah ini:</span>
                          <button onClick={() => setShowDropdownBotol(false)} className="bg-slate-200 px-2 py-0.5 rounded hover:bg-slate-300">Tutup</button>
                        </div>
                        {produkBotolList
                          .filter(b => b.nama.toLowerCase().includes(pencarianBotol.toLowerCase()) || (b.jenis && b.jenis.toLowerCase().includes(pencarianBotol.toLowerCase())))
                          .map(b => (
                            <div
                              key={b.id}
                              onClick={() => handlePilihBotolBonus(b)}
                              className="p-3 hover:bg-emerald-50 cursor-pointer border-b border-slate-100 last:border-0"
                            >
                              <div className="flex justify-between items-start">
                                <div>
                                  <div className="font-bold text-slate-800 text-sm">{b.nama}</div>
                                  <div className="text-[10px] text-slate-500 mt-0.5">
                                    {b.jenis && <span className="font-bold text-indigo-500 mr-2">[{b.jenis}]</span>}
                                    Stok Toko: <span className="font-bold text-emerald-600">{b.stok_toko} pcs</span>
                                  </div>
                                </div>
                                {form.botol_bonus_id === b.id && <span className="text-emerald-500 text-xl font-black">✓</span>}
                              </div>
                            </div>
                          ))}
                        {produkBotolList.filter(b => b.nama.toLowerCase().includes(pencarianBotol.toLowerCase())).length === 0 && (
                          <div className="p-4 text-center text-xs text-slate-400 font-bold bg-slate-50">Tidak ada botol di Stok Toko yang cocok.</div>
                        )}
                      </div>
                    )}

                    {!form.botol_bonus_id && (
                      <p className="text-[9px] text-amber-700 font-bold mt-1.5 p-1.5 bg-amber-50 border border-amber-200 rounded-md">
                        💡 Anda bisa mengisi botol bonus nanti setelah memasukkan stok botol ke Etalase Toko.
                      </p>
                    )}
                  </div>
                </div>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                  <h3 className="text-xs font-black text-slate-800 uppercase">Aturan Global Karyawan (Admin & Kasir)</h3>

                  <div className="bg-amber-50 p-3 rounded-lg border border-amber-200 flex justify-between items-center">
                    <div>
                      <label className="block text-[10px] font-bold text-amber-800 mb-0.5 uppercase">Syarat Uang Makan Harian</label>
                      <span className="text-[9px] text-amber-600">Durasi absensi minimal per shift</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <input type="number" value={form.min_jam_kerja_kasir} onChange={e => setForm({ ...form, min_jam_kerja_kasir: e.target.value })} className="w-14 bg-white border border-amber-300 p-1.5 rounded font-black text-amber-800 text-center outline-none" min="1" max="24" />
                      <span className="text-[10px] font-bold text-amber-700">Jam</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-indigo-600 mb-1">Target Omset Bulanan Toko (Syarat Bonus)</label>
                    <input type="text" inputMode="numeric" value={form.target_omset_bulanan.toLocaleString('id-ID')} onChange={e => fnNum(e.target.value, 'target_omset_bulanan')} className="w-full bg-indigo-50 border border-indigo-200 p-2.5 rounded-lg font-black text-indigo-700" />
                  </div>

                  <div className="bg-blue-50 border border-blue-200 p-3 rounded-xl text-[11px] font-bold text-blue-800 leading-relaxed">
                    📅 <b>Tanggal Gajian, Gaji Pokok, Uang Makan, dan Bonus</b> diatur masing-masing per karyawan di menu{' '}
                    <button onClick={() => navigate('/akun')} className="underline text-indigo-700 hover:text-indigo-900">
                      Akun Pegawai
                    </button>.
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Pengaturan
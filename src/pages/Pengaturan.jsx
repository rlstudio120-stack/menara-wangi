import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Pengaturan() {
  const navigate = useNavigate()
  
  const [form, setForm] = useState({
    nama_toko: 'Hisyam Parfum',
    no_wa: '08123456789',
    logo_url: '',
    target_bonus_outlet: 100,
    target_bonus_sales: 500,
    nominal_per_poin: 50000 // Standar: Tiap kelipatan 50rb dapat 1 poin
  })

  useEffect(() => {
    const ambilPengaturan = async () => {
      const docToko = await getDoc(doc(db, 'pengaturan', 'toko'))
      const docBonus = await getDoc(doc(db, 'pengaturan', 'bonus'))
      const docPoin = await getDoc(doc(db, 'pengaturan', 'poin'))

      let dataBaru = { ...form }
      if (docToko.exists()) {
        dataBaru = { ...dataBaru, ...docToko.data() }
      }
      if (docBonus.exists()) {
        dataBaru.target_bonus_outlet = docBonus.data().target || 100
        dataBaru.target_bonus_sales = docBonus.data().target_sales || 500
      }
      if (docPoin.exists()) {
        dataBaru.nominal_per_poin = docPoin.data().nominal_per_poin || 50000
      }
      setForm(dataBaru)
    }
    ambilPengaturan()
  }, [])

  const handleLogoUpload = (e) => {
    const file = e.target.files[0]
    if (file) {
      if (file.size > 1024 * 1024) return Swal.fire('Terlalu Besar!', 'Ukuran gambar maksimal adalah 1 MB.', 'error')
      const reader = new FileReader()
      reader.onloadend = () => setForm({ ...form, logo_url: reader.result })
      reader.readAsDataURL(file)
    }
  }

  const handleSimpan = async () => {
    Swal.showLoading()
    try {
      await setDoc(doc(db, 'pengaturan', 'toko'), { nama_toko: form.nama_toko, no_wa: form.no_wa, logo_url: form.logo_url })
      await setDoc(doc(db, 'pengaturan', 'bonus'), { target: Number(form.target_bonus_outlet), target_sales: Number(form.target_bonus_sales) })
      // Simpan Pengaturan Poin Baru
      await setDoc(doc(db, 'pengaturan', 'poin'), { nominal_per_poin: Number(form.nominal_per_poin) })

      Swal.fire('Tersimpan!', 'Semua pengaturan global telah diperbarui.', 'success')
    } catch (error) { Swal.fire('Gagal', error.message, 'error') }
  }

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative">
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg></button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide">Pengaturan Sistem (Owner)</h1>
        </div>
        <button onClick={handleSimpan} className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-xl font-bold shadow-md">Simpan Perubahan</button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50">
        <div className="max-w-4xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
          
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
            <h2 className="text-lg font-black text-slate-800 mb-4 flex items-center gap-2">🏢 Branding & Identitas</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-600 mb-2">Logo Toko / Sistem</label>
                <div className="flex items-center gap-4">
                  <div className="w-16 h-16 bg-slate-100 rounded-xl border-2 border-dashed border-slate-300 flex items-center justify-center overflow-hidden shrink-0 relative group">
                    {form.logo_url ? (
                      <><img src={form.logo_url} alt="Logo" className="w-full h-full object-contain bg-white" /><div onClick={() => setForm({ ...form, logo_url: '' })} className="absolute inset-0 bg-black/50 text-white flex justify-center items-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer text-xs font-bold">Hapus</div></>
                    ) : (<span className="text-2xl opacity-50">🖼️</span>)}
                  </div>
                  <div className="flex-1">
                     <input type="file" accept="image/png, image/jpeg, image/jpg" onChange={handleLogoUpload} className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer" />
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-600 mb-1">Nama Toko</label>
                <input type="text" value={form.nama_toko} onChange={e => setForm({...form, nama_toko: e.target.value})} className="w-full bg-slate-50 border p-2.5 rounded-xl font-bold text-slate-800" />
              </div>
              <div>
                <label className="block text-sm font-bold text-slate-600 mb-1">No. WhatsApp</label>
                <input type="tel" value={form.no_wa} onChange={e => setForm({...form, no_wa: e.target.value})} className="w-full bg-slate-50 border p-2.5 rounded-xl font-bold text-slate-800" />
              </div>
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
              <h2 className="text-lg font-black text-amber-600 mb-4 flex items-center gap-2">🎁 Target Bonus (Kanvas)</h2>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-amber-50 p-3 rounded-xl border border-amber-200">
                  <label className="block text-[10px] font-bold text-amber-800 uppercase mb-1">Target Outlet (Pcs)</label>
                  <input type="number" value={form.target_bonus_outlet} onChange={e => setForm({...form, target_bonus_outlet: e.target.value})} className="w-full bg-white border border-amber-300 p-2.5 rounded-xl font-black text-amber-700" />
                </div>
                <div className="bg-purple-50 p-3 rounded-xl border border-purple-200">
                  <label className="block text-[10px] font-bold text-purple-800 uppercase mb-1">Target Sales (Pcs)</label>
                  <input type="number" value={form.target_bonus_sales} onChange={e => setForm({...form, target_bonus_sales: e.target.value})} className="w-full bg-white border border-purple-300 p-2.5 rounded-xl font-black text-purple-700" />
                </div>
              </div>
            </div>

            {/* PENGATURAN POIN PELANGGAN TOKO */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-emerald-500 text-white text-[9px] font-black px-3 py-1 rounded-bl-lg uppercase tracking-wider">Kasir Toko</div>
              <h2 className="text-lg font-black text-emerald-600 mb-3 flex items-center gap-2">💳 Sistem Poin Member</h2>
              <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200">
                <label className="block text-xs font-bold text-emerald-800 mb-2">Nilai Belanja untuk 1 Poin (Rp)</label>
                <div className="relative">
                  <span className="absolute left-3 top-3 font-bold text-slate-400">Rp</span>
                  <input type="text" inputMode="numeric" value={form.nominal_per_poin.toLocaleString('id-ID')} onChange={e => {
                    const val = e.target.value.replace(/\D/g, '')
                    setForm({...form, nominal_per_poin: Number(val)})
                  }} className="w-full bg-white border border-emerald-300 p-3 pl-10 rounded-xl font-black text-emerald-700 text-lg" />
                </div>
                <p className="text-[11px] text-emerald-700 mt-2 font-bold leading-tight">
                  Contoh: Jika diatur Rp 50.000, maka pelanggan yang berbelanja Rp 120.000 akan otomatis mendapatkan <b className="text-emerald-900">2 Poin</b> di mesin kasir.
                </p>
              </div>
            </div>
          </div>

        </div>
      </div>
    </div>
  )
}

export default Pengaturan
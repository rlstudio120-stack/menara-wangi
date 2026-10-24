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
    ukuran_kertas: '58mm',
    target_bonus_outlet: 100,
    
    // PENGATURAN TARGET SALES
    mode_target_sales: 'Pcs', 
    target_sales: 50,
    bonus_sales_pcs: 1,

    // BARU: PENGATURAN KASIR
    limit_stok_kritis: 10,
    kelipatan_poin_ml: 10, 
    gaji_pokok_kasir: 500000,
    uang_makan_harian: 15000,
    bonus_omset_bulanan: 100000,
    target_omset_bulanan: 15000000,

    izin_pengeluaran: false
  })

  useEffect(() => {
    const ambilPengaturan = async () => {
      const docToko = await getDoc(doc(db, 'pengaturan', 'toko'))
      const docBonus = await getDoc(doc(db, 'pengaturan', 'bonus'))
      const docPoin = await getDoc(doc(db, 'pengaturan', 'poin'))
      const docFitur = await getDoc(doc(db, 'pengaturan', 'fitur_sales'))
      const docKasir = await getDoc(doc(db, 'pengaturan', 'kasir'))

      let dataBaru = { ...form }
      if (docToko.exists()) {
        dataBaru = { ...dataBaru, ...docToko.data() }
        if (!docToko.data().ukuran_kertas) dataBaru.ukuran_kertas = '58mm'
      }
      if (docBonus.exists()) {
        dataBaru.target_bonus_outlet = docBonus.data().target || 100
        dataBaru.mode_target_sales = docBonus.data().mode_target_sales || 'Pcs'
        dataBaru.target_sales = docBonus.data().target_sales || 50
        dataBaru.bonus_sales_pcs = docBonus.data().bonus_sales_pcs || 1
      }
      if (docPoin.exists()) {
        // Karena sistem berubah, poin tidak lagi pakai nominal uang
        dataBaru.kelipatan_poin_ml = docPoin.data().kelipatan_poin_ml || 10
      }
      if (docFitur.exists()) {
        dataBaru.izin_pengeluaran = docFitur.data().izin_pengeluaran || false
      }
      if (docKasir.exists()) {
        dataBaru.limit_stok_kritis = docKasir.data().limit_stok_kritis || 10
        dataBaru.gaji_pokok_kasir = docKasir.data().gaji_pokok_kasir || 500000
        dataBaru.uang_makan_harian = docKasir.data().uang_makan_harian || 15000
        dataBaru.bonus_omset_bulanan = docKasir.data().bonus_omset_bulanan || 100000
        dataBaru.target_omset_bulanan = docKasir.data().target_omset_bulanan || 15000000
      }
      setForm(dataBaru)
    }
    ambilPengaturan()
  // eslint-disable-next-line react-hooks/exhaustive-deps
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
      await setDoc(doc(db, 'pengaturan', 'toko'), { 
        nama_toko: form.nama_toko, no_wa: form.no_wa, logo_url: form.logo_url, ukuran_kertas: form.ukuran_kertas
      })
      await setDoc(doc(db, 'pengaturan', 'bonus'), { 
        target: Number(form.target_bonus_outlet), 
        mode_target_sales: form.mode_target_sales,
        target_sales: Number(form.target_sales),
        bonus_sales_pcs: Number(form.bonus_sales_pcs)
      })
      await setDoc(doc(db, 'pengaturan', 'poin'), { kelipatan_poin_ml: Number(form.kelipatan_poin_ml) })
      await setDoc(doc(db, 'pengaturan', 'fitur_sales'), { izin_pengeluaran: form.izin_pengeluaran }) 
      await setDoc(doc(db, 'pengaturan', 'kasir'), {
        limit_stok_kritis: Number(form.limit_stok_kritis),
        gaji_pokok_kasir: Number(form.gaji_pokok_kasir),
        uang_makan_harian: Number(form.uang_makan_harian),
        bonus_omset_bulanan: Number(form.bonus_omset_bulanan),
        target_omset_bulanan: Number(form.target_omset_bulanan)
      })

      Swal.fire('Tersimpan!', 'Semua pengaturan global telah diperbarui.', 'success')
    } catch (error) { Swal.fire('Gagal', error.message, 'error') }
  }

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative">
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg></button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide hidden sm:block">Pengaturan Sistem</h1>
        </div>
        <button onClick={handleSimpan} className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-xl font-bold shadow-md">Simpan</button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50">
        <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-6">
          
          {/* KOLOM KIRI */}
          <div className="space-y-6">
            
            {/* BRANDING */}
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
                <div className="grid grid-cols-2 gap-3">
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
            </div>

            {/* PRINTER & POS */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
              <h2 className="text-lg font-black text-slate-800 mb-4 flex items-center gap-2">💻 Pengaturan POS & Printer</h2>
              
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-4">
                <label className="block text-sm font-bold text-slate-600 mb-2">Ukuran Kertas Printer Thermal</label>
                <div className="grid grid-cols-2 gap-3">
                  <label className={`cursor-pointer border-2 rounded-xl p-3 flex flex-col items-center justify-center transition-all ${form.ukuran_kertas === '58mm' ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-500'}`}>
                    <input type="radio" name="kertas" value="58mm" checked={form.ukuran_kertas === '58mm'} onChange={() => setForm({...form, ukuran_kertas: '58mm'})} className="hidden" />
                    <span className="font-black text-lg">58mm</span>
                    <span className="text-[10px] font-bold text-center mt-1">(Printer Kecil / Bluetooth)</span>
                  </label>
                  <label className={`cursor-pointer border-2 rounded-xl p-3 flex flex-col items-center justify-center transition-all ${form.ukuran_kertas === '80mm' ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-500'}`}>
                    <input type="radio" name="kertas" value="80mm" checked={form.ukuran_kertas === '80mm'} onChange={() => setForm({...form, ukuran_kertas: '80mm'})} className="hidden" />
                    <span className="font-black text-lg">80mm</span>
                    <span className="text-[10px] font-bold text-center mt-1">(Printer Meja / Kasir Besar)</span>
                  </label>
                </div>
              </div>

              <div className="bg-red-50 p-4 rounded-xl border border-red-200">
                <label className="block text-sm font-bold text-red-800 mb-1">Limit Peringatan Stok Kritis</label>
                <p className="text-[10px] text-red-600 mb-2">Kasir akan melihat tanda merah jika sisa produk di bawah angka ini.</p>
                <div className="flex items-center gap-3">
                  <input type="number" value={form.limit_stok_kritis} onChange={e => setForm({...form, limit_stok_kritis: e.target.value})} className="w-24 bg-white border border-red-300 p-2.5 rounded-lg font-black text-red-800 text-center focus:outline-none focus:ring-2 focus:ring-red-400" />
                  <span className="text-xs font-bold text-red-700">Pcs / ml</span>
                </div>
              </div>
            </div>

          </div>

          {/* KOLOM KANAN */}
          <div className="space-y-6">
            
            {/* PENGATURAN KASIR & MEMBER (BARU) */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-emerald-500 text-white text-[9px] font-black px-3 py-1 rounded-bl-lg uppercase tracking-wider">Kasir Toko</div>
              <h2 className="text-lg font-black text-emerald-600 mb-4 flex items-center gap-2">👥 Gaji Kasir & Member Poin</h2>
              
              <div className="space-y-4">
                
                {/* Aturan Poin Member */}
                <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200">
                  <h3 className="text-xs font-black text-emerald-900 uppercase mb-2">Aturan Poin Member</h3>
                  <p className="text-[10px] text-emerald-700 mb-3 font-medium">Berapa kelipatan Mililiter (ml) Bibit yang dibeli pelanggan agar mendapat 1 Poin?</p>
                  <div className="flex items-center gap-3">
                    <input type="number" value={form.kelipatan_poin_ml} onChange={e => setForm({...form, kelipatan_poin_ml: e.target.value})} className="w-24 bg-white border border-emerald-300 p-2.5 rounded-lg font-black text-emerald-800 text-center focus:outline-none focus:ring-2 focus:ring-emerald-400" />
                    <span className="text-xs font-bold text-emerald-800">Mili (ml) = 1 Poin</span>
                  </div>
                </div>

                {/* Gaji Kasir */}
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <h3 className="text-xs font-black text-slate-800 uppercase mb-3">Aturan Gaji Bulanan Kasir</h3>
                  
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">Gaji Pokok (Rp)</label>
                      <input 
                        type="text" inputMode="numeric" 
                        value={form.gaji_pokok_kasir.toLocaleString('id-ID')} 
                        onChange={e => {
                          const val = e.target.value.replace(/\D/g, '')
                          setForm({...form, gaji_pokok_kasir: Number(val)})
                        }} 
                        className="w-full bg-white border border-slate-300 p-2.5 rounded-lg font-black text-slate-800" 
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">Uang Makan / Hari (Rp)</label>
                      <input 
                        type="text" inputMode="numeric" 
                        value={form.uang_makan_harian.toLocaleString('id-ID')} 
                        onChange={e => {
                          const val = e.target.value.replace(/\D/g, '')
                          setForm({...form, uang_makan_harian: Number(val)})
                        }} 
                        className="w-full bg-white border border-slate-300 p-2.5 rounded-lg font-black text-slate-800" 
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3">
                    <div>
                      <label className="block text-[10px] font-bold text-indigo-600 mb-1">Syarat Target Omset (Rp)</label>
                      <input 
                        type="text" inputMode="numeric" 
                        value={form.target_omset_bulanan.toLocaleString('id-ID')} 
                        onChange={e => {
                          const val = e.target.value.replace(/\D/g, '')
                          setForm({...form, target_omset_bulanan: Number(val)})
                        }} 
                        className="w-full bg-indigo-50 border border-indigo-200 p-2.5 rounded-lg font-black text-indigo-700" 
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-emerald-600 mb-1">Bonus Jp Capai Target (Rp)</label>
                      <input 
                        type="text" inputMode="numeric" 
                        value={form.bonus_omset_bulanan.toLocaleString('id-ID')} 
                        onChange={e => {
                          const val = e.target.value.replace(/\D/g, '')
                          setForm({...form, bonus_omset_bulanan: Number(val)})
                        }} 
                        className="w-full bg-emerald-50 border border-emerald-200 p-2.5 rounded-lg font-black text-emerald-700" 
                      />
                    </div>
                  </div>

                </div>
              </div>
            </div>

            {/* TARGET OUTLET & SALES */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-amber-500 text-white text-[9px] font-black px-3 py-1 rounded-bl-lg uppercase tracking-wider">Kanvas Lapangan</div>
              <h2 className="text-lg font-black text-amber-600 mb-4 flex items-center gap-2">🎯 Target Lapangan</h2>
              
              <div className="space-y-4">
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <h3 className="text-xs font-black text-slate-800 uppercase mb-2">1. Target Outlet (Toko)</h3>
                  <p className="text-[10px] text-slate-500 mb-3 font-medium">Berapa akumulasi barang laku agar Outlet dapat bonus?</p>
                  <div className="flex items-center gap-3">
                    <input type="number" value={form.target_bonus_outlet} onChange={e => setForm({...form, target_bonus_outlet: e.target.value})} className="w-24 bg-white border border-slate-300 p-2.5 rounded-lg font-black text-slate-800 text-center" />
                    <span className="text-xs font-bold text-slate-600">Pcs / Botol</span>
                  </div>
                </div>

                <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-200">
                  <h3 className="text-xs font-black text-indigo-900 uppercase mb-2">2. Target Insentif Sales</h3>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[10px] font-bold text-indigo-800 mb-1">Mode Target</label>
                      <select 
                        value={form.mode_target_sales} 
                        onChange={e => setForm({...form, mode_target_sales: e.target.value})}
                        className="w-full bg-white border border-indigo-300 p-2.5 rounded-lg font-bold text-indigo-900"
                      >
                        <option value="Pcs">📦 Total Produk Laku (Pcs)</option>
                        <option value="Omset">💰 Total Omset (Rupiah)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-indigo-800 mb-1">
                          Nominal Target {form.mode_target_sales === 'Omset' ? '(Rp)' : '(Pcs)'}
                        </label>
                        <input 
                          type="text" inputMode="numeric"
                          value={form.mode_target_sales === 'Omset' ? form.target_sales.toLocaleString('id-ID') : form.target_sales} 
                          onChange={e => {
                            const val = e.target.value.replace(/\D/g, '')
                            setForm({...form, target_sales: Number(val)})
                          }} 
                          className="w-full bg-white border border-indigo-300 p-2.5 rounded-lg font-black text-indigo-700" 
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-indigo-800 mb-1">Hadiah (Pcs)</label>
                        <input 
                          type="number" value={form.bonus_sales_pcs} 
                          onChange={e => setForm({...form, bonus_sales_pcs: e.target.value})} 
                          className="w-full bg-white border border-indigo-300 p-2.5 rounded-lg font-black text-emerald-600" 
                        />
                      </div>
                    </div>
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
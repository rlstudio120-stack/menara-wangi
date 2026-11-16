import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, doc, getDoc, setDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Pengaturan() {
  const navigate = useNavigate()
  
  const [form, setForm] = useState({
    nama_toko: 'Hisyam Parfum',
    no_wa: '08123456789',
    logo_url: '',
    ukuran_kertas: '58mm',

    // --- PENGATURAN KASIR ---
    limit_stok_kritis_bibit: 10,
    limit_stok_kritis_botol: 10,
    kelipatan_poin_ml: 10, 
    gaji_pokok_kasir: 500000,
    uang_makan_harian: 15000,
    bonus_omset_bulanan: 100000,
    target_omset_bulanan: 15000000,
    min_jam_kerja_kasir: 8,
    izin_pengeluaran: false,

    // --- PENGATURAN BONUS POIN ---
    botol_bonus_id: '',
    botol_bonus_nama: '',

    // --- HRD SALES ---
    siklus_gaji_sales: 'Bulanan',
    gaji_pokok_sales: 2500000,
    uang_makan_sales: 15000,
    syarat_um_sales_harian: 1500000,
    target_sales_t1: 50000000, bonus_sales_t1: 1500000,
    target_sales_t2: 40000000, bonus_sales_t2: 1000000,
    target_sales_t3: 35000000, bonus_sales_t3: 700000,

    // --- TARGET BONUS OUTLET (LAPANGAN) ---
    mode_bonus_outlet: 'Global', 
    target_bonus_global: 100,
    target_bonus_roll: 10,
    target_bonus_spray: 10
  })

  // State Khusus Pencarian Botol Bonus
  const [produkBotolList, setProdukBotolList] = useState([])
  const [pencarianBotol, setPencarianBotol] = useState('')
  const [showDropdownBotol, setShowDropdownBotol] = useState(false)

  useEffect(() => {
    // Ambil data produk realtime
    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      const dataBotol = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() }))
        // PERBAIKAN: Hanya Botol & Harus ada di Stok Toko
        .filter(p => p.kategori === 'Botol' && (p.stok_toko > 0))
        // PERBAIKAN: Diurutkan secara Abjad A-Z
        .sort((a, b) => a.nama.localeCompare(b.nama))
      
      setProdukBotolList(dataBotol)
    })

    const ambilPengaturan = async () => {
      const docToko = await getDoc(doc(db, 'pengaturan', 'toko'))
      const docBonus = await getDoc(doc(db, 'pengaturan', 'bonus'))
      const docPoin = await getDoc(doc(db, 'pengaturan', 'poin'))
      const docFitur = await getDoc(doc(db, 'pengaturan', 'fitur_sales'))
      const docKasir = await getDoc(doc(db, 'pengaturan', 'kasir'))
      const docSalesHrd = await getDoc(doc(db, 'pengaturan', 'sales_hrd'))

      let dataBaru = { ...form }
      if (docToko.exists()) {
        dataBaru = { ...dataBaru, ...docToko.data() }
        if (!docToko.data().ukuran_kertas) dataBaru.ukuran_kertas = '58mm'
      }
      
      if (docBonus.exists()) {
        const bd = docBonus.data()
        dataBaru.mode_bonus_outlet = bd.mode_bonus_outlet || 'Global'
        dataBaru.target_bonus_global = bd.target_bonus_global || bd.target || 100
        dataBaru.target_bonus_roll = bd.target_bonus_roll || 10
        dataBaru.target_bonus_spray = bd.target_bonus_spray || 10
      }
      
      if (docPoin.exists()) {
        const p = docPoin.data()
        dataBaru.kelipatan_poin_ml = p.kelipatan_poin_ml || 10
        dataBaru.botol_bonus_id = p.botol_bonus_id || ''
        dataBaru.botol_bonus_nama = p.botol_bonus_nama || ''
      }
      if (docFitur.exists()) {
        dataBaru.izin_pengeluaran = docFitur.data().izin_pengeluaran || false
      }
      if (docKasir.exists()) {
        const kd = docKasir.data()
        dataBaru.limit_stok_kritis_bibit = kd.limit_stok_kritis_bibit || kd.limit_stok_kritis || 10
        dataBaru.limit_stok_kritis_botol = kd.limit_stok_kritis_botol || kd.limit_stok_kritis || 10
        dataBaru.gaji_pokok_kasir = kd.gaji_pokok_kasir || 500000
        dataBaru.uang_makan_harian = kd.uang_makan_harian || 15000
        dataBaru.bonus_omset_bulanan = kd.bonus_omset_bulanan || 100000
        dataBaru.target_omset_bulanan = kd.target_omset_bulanan || 15000000
        dataBaru.min_jam_kerja_kasir = kd.min_jam_kerja_kasir || 8 
      }
      if (docSalesHrd.exists()) {
        const d = docSalesHrd.data()
        dataBaru.siklus_gaji_sales = d.siklus_gaji_sales || 'Bulanan' 
        dataBaru.gaji_pokok_sales = d.gaji_pokok_sales || 2500000
        dataBaru.uang_makan_sales = d.uang_makan_sales || 15000
        dataBaru.syarat_um_sales_harian = d.syarat_um_sales_harian || 1500000
        dataBaru.target_sales_t1 = d.target_sales_t1 || 50000000; dataBaru.bonus_sales_t1 = d.bonus_sales_t1 || 1500000
        dataBaru.target_sales_t2 = d.target_sales_t2 || 40000000; dataBaru.bonus_sales_t2 = d.bonus_sales_t2 || 1000000
        dataBaru.target_sales_t3 = d.target_sales_t3 || 35000000; dataBaru.bonus_sales_t3 = d.bonus_sales_t3 || 700000
      }
      
      setForm(dataBaru)
      setPencarianBotol(dataBaru.botol_bonus_nama) // Set text pencarian awal dengan nama yang sudah tersimpan
    }
    ambilPengaturan()
    return () => { unsubProduk() }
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

  // Handle Pilih Botol Custom
  const handlePilihBotolBonus = (botol) => {
    if (botol) {
       setForm({ ...form, botol_bonus_id: botol.id, botol_bonus_nama: botol.nama });
       setPencarianBotol(botol.nama);
    } else {
       setForm({ ...form, botol_bonus_id: '', botol_bonus_nama: '' });
       setPencarianBotol('');
    }
    setShowDropdownBotol(false);
  }

  const handleSimpan = async () => {
    if (!form.botol_bonus_id) {
       return Swal.fire('Peringatan', 'Harap pilih Botol Default untuk Bonus Poin Member terlebih dahulu!', 'warning');
    }

    Swal.showLoading()
    try {
      await setDoc(doc(db, 'pengaturan', 'toko'), { 
        nama_toko: form.nama_toko, no_wa: form.no_wa, logo_url: form.logo_url, ukuran_kertas: form.ukuran_kertas
      })
      await setDoc(doc(db, 'pengaturan', 'bonus'), { 
        mode_bonus_outlet: form.mode_bonus_outlet,
        target_bonus_global: Number(form.target_bonus_global),
        target_bonus_roll: Number(form.target_bonus_roll),
        target_bonus_spray: Number(form.target_bonus_spray)
      })
      
      await setDoc(doc(db, 'pengaturan', 'poin'), { 
        kelipatan_poin_ml: Number(form.kelipatan_poin_ml),
        botol_bonus_id: form.botol_bonus_id,
        botol_bonus_nama: form.botol_bonus_nama
      })

      await setDoc(doc(db, 'pengaturan', 'fitur_sales'), { izin_pengeluaran: form.izin_pengeluaran }) 
      await setDoc(doc(db, 'pengaturan', 'kasir'), {
        limit_stok_kritis_bibit: Number(form.limit_stok_kritis_bibit),
        limit_stok_kritis_botol: Number(form.limit_stok_kritis_botol),
        gaji_pokok_kasir: Number(form.gaji_pokok_kasir),
        uang_makan_harian: Number(form.uang_makan_harian),
        bonus_omset_bulanan: Number(form.bonus_omset_bulanan),
        target_omset_bulanan: Number(form.target_omset_bulanan),
        min_jam_kerja_kasir: Number(form.min_jam_kerja_kasir)
      })
      await setDoc(doc(db, 'pengaturan', 'sales_hrd'), {
        siklus_gaji_sales: form.siklus_gaji_sales, 
        gaji_pokok_sales: Number(form.gaji_pokok_sales),
        uang_makan_sales: Number(form.uang_makan_sales),
        syarat_um_sales_harian: Number(form.syarat_um_sales_harian),
        target_sales_t1: Number(form.target_sales_t1), bonus_sales_t1: Number(form.bonus_sales_t1),
        target_sales_t2: Number(form.target_sales_t2), bonus_sales_t2: Number(form.bonus_sales_t2),
        target_sales_t3: Number(form.target_sales_t3), bonus_sales_t3: Number(form.bonus_sales_t3)
      })

      Swal.fire('Tersimpan!', 'Semua pengaturan global telah diperbarui.', 'success')
    } catch (error) { Swal.fire('Gagal', error.message, 'error') }
  }

  const fnNum = (val, key) => setForm({ ...form, [key]: Number(val.replace(/\D/g, '')) })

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
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-6">
          
          {/* KOLOM KIRI (Branding, Printer, Kasir, Poin) */}
          <div className="space-y-6">
            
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
                <p className="text-[10px] text-red-600 mb-3">Kasir akan melihat peringatan merah jika sisa produk menyentuh angka ini.</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-white p-3 rounded-lg border border-red-200 flex flex-col items-center">
                    <span className="text-[10px] font-bold text-slate-500 mb-1">BIBIT PARFUM</span>
                    <div className="flex items-center gap-1">
                      <input type="number" value={form.limit_stok_kritis_bibit} onChange={e => setForm({...form, limit_stok_kritis_bibit: e.target.value})} className="w-16 bg-red-50 border border-red-300 p-1.5 rounded font-black text-red-800 text-center outline-none" />
                      <span className="text-[10px] font-bold text-red-700">ml</span>
                    </div>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-red-200 flex flex-col items-center">
                    <span className="text-[10px] font-bold text-slate-500 mb-1">BOTOL KOSONG</span>
                    <div className="flex items-center gap-1">
                      <input type="number" value={form.limit_stok_kritis_botol} onChange={e => setForm({...form, limit_stok_kritis_botol: e.target.value})} className="w-16 bg-red-50 border border-red-300 p-1.5 rounded font-black text-red-800 text-center outline-none" />
                      <span className="text-[10px] font-bold text-red-700">Pcs</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-emerald-500 text-white text-[9px] font-black px-3 py-1 rounded-bl-lg uppercase tracking-wider">Kasir Toko</div>
              <h2 className="text-lg font-black text-emerald-600 mb-4 flex items-center gap-2">👥 HRD Kasir & Poin</h2>
              <div className="space-y-4">
                
                {/* SETTING POIN & BOTOL BONUS (SMART SEARCH) */}
                <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200">
                  <h3 className="text-xs font-black text-emerald-900 uppercase mb-3 border-b border-emerald-200 pb-2">Aturan Poin Member</h3>
                  
                  <div className="mb-4">
                    <label className="block text-[10px] font-bold text-emerald-800 mb-1">Syarat 1 Poin (Dalam Mili / ml)</label>
                    <div className="flex items-center gap-3">
                      <input type="number" value={form.kelipatan_poin_ml} onChange={e => setForm({...form, kelipatan_poin_ml: e.target.value})} className="w-24 bg-white border border-emerald-300 p-2.5 rounded-lg font-black text-emerald-800 text-center focus:outline-none focus:ring-2 focus:ring-emerald-400" />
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
                          setPencarianBotol(e.target.value);
                          setShowDropdownBotol(true);
                          setForm({ ...form, botol_bonus_id: '' }); // Reset ID jika diketik manual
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
                      <p className="text-[9px] text-red-500 font-bold mt-1.5 p-1.5 bg-red-50 border border-red-100 rounded-md">⚠️ Botol bonus belum dipilih (Atau belum diklik). Kasir Toko tidak akan bisa mengklaim poin member.</p>
                    )}
                  </div>
                </div>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <h3 className="text-xs font-black text-slate-800 uppercase mb-3">Gaji Bulanan Kasir (Siklus 15-14)</h3>
                  
                  <div className="bg-amber-50 p-3 rounded-lg border border-amber-200 mb-3 flex justify-between items-center">
                    <div>
                      <label className="block text-[10px] font-bold text-amber-800 mb-0.5 uppercase">Syarat Uang Makan</label>
                      <span className="text-[9px] text-amber-600">Durasi absensi minimal per shift</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <input type="number" value={form.min_jam_kerja_kasir} onChange={e => setForm({...form, min_jam_kerja_kasir: e.target.value})} className="w-14 bg-white border border-amber-300 p-1.5 rounded font-black text-amber-800 text-center outline-none" min="1" max="24" />
                      <span className="text-[10px] font-bold text-amber-700">Jam</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">Gaji Pokok (Rp)</label>
                      <input type="text" inputMode="numeric" value={form.gaji_pokok_kasir.toLocaleString('id-ID')} onChange={e => fnNum(e.target.value, 'gaji_pokok_kasir')} className="w-full bg-white border border-slate-300 p-2.5 rounded-lg font-black text-slate-800" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">Uang Makan / Hari (Rp)</label>
                      <input type="text" inputMode="numeric" value={form.uang_makan_harian.toLocaleString('id-ID')} onChange={e => fnNum(e.target.value, 'uang_makan_harian')} className="w-full bg-white border border-slate-300 p-2.5 rounded-lg font-black text-slate-800" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3">
                    <div>
                      <label className="block text-[10px] font-bold text-indigo-600 mb-1">Syarat Omset (Rp)</label>
                      <input type="text" inputMode="numeric" value={form.target_omset_bulanan.toLocaleString('id-ID')} onChange={e => fnNum(e.target.value, 'target_omset_bulanan')} className="w-full bg-indigo-50 border border-indigo-200 p-2.5 rounded-lg font-black text-indigo-700" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-emerald-600 mb-1">Bonus Jp (Rp)</label>
                      <input type="text" inputMode="numeric" value={form.bonus_omset_bulanan.toLocaleString('id-ID')} onChange={e => fnNum(e.target.value, 'bonus_omset_bulanan')} className="w-full bg-emerald-50 border border-emerald-200 p-2.5 rounded-lg font-black text-emerald-700" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
            
          </div>

          {/* KOLOM KANAN (Khusus Sales & Lapangan) */}
          <div className="space-y-6">
            
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-blue-500 text-white text-[9px] font-black px-3 py-1 rounded-bl-lg uppercase tracking-wider">Sales Lapangan</div>
              <h2 className="text-lg font-black text-blue-600 mb-4 flex items-center gap-2">👔 HRD Sales Lapangan</h2>
              
              <div className="space-y-4">
                
                {/* OPSI SIKLUS GAJI SALES */}
                <div className="bg-blue-50 p-4 rounded-xl border border-blue-200">
                  <h3 className="text-xs font-black text-blue-900 uppercase mb-2">Pilih Siklus Kerja Sales</h3>
                  <div className="grid grid-cols-2 gap-2">
                    <button 
                      onClick={() => setForm({...form, siklus_gaji_sales: 'Bulanan'})}
                      className={`p-2 rounded-lg text-xs font-bold border-2 transition-all ${form.siklus_gaji_sales === 'Bulanan' ? 'bg-blue-600 text-white border-blue-700 shadow-md' : 'bg-white text-slate-500 border-slate-200 hover:border-blue-300'}`}
                    >
                      Bulan Kalender<br/><span className="text-[9px] font-normal">(Tgl 1 - Akhir Bulan)</span>
                    </button>
                    <button 
                      onClick={() => setForm({...form, siklus_gaji_sales: '15-14'})}
                      className={`p-2 rounded-lg text-xs font-bold border-2 transition-all ${form.siklus_gaji_sales === '15-14' ? 'bg-blue-600 text-white border-blue-700 shadow-md' : 'bg-white text-slate-500 border-slate-200 hover:border-blue-300'}`}
                    >
                      Siklus Potong<br/><span className="text-[9px] font-normal">(Tgl 15 - 14)</span>
                    </button>
                  </div>
                </div>

                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                  <h3 className="text-xs font-black text-slate-800 uppercase mb-3">1. Gaji Pokok & Uang Makan</h3>
                  <div className="grid grid-cols-2 gap-3 mb-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">Gaji Pokok (Rp)</label>
                      <input type="text" inputMode="numeric" value={form.gaji_pokok_sales.toLocaleString('id-ID')} onChange={e => fnNum(e.target.value, 'gaji_pokok_sales')} className="w-full bg-white border border-slate-300 p-2.5 rounded-lg font-black text-slate-800" />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1">Uang Makan / Hr (Rp)</label>
                      <input type="text" inputMode="numeric" value={form.uang_makan_sales.toLocaleString('id-ID')} onChange={e => fnNum(e.target.value, 'uang_makan_sales')} className="w-full bg-white border border-slate-300 p-2.5 rounded-lg font-black text-slate-800" />
                    </div>
                  </div>
                  <div className="border-t border-slate-200 pt-3">
                    <label className="block text-[10px] font-bold text-red-600 mb-1">Syarat Omset Harian Untuk Uang Makan (Rp)</label>
                    <input type="text" inputMode="numeric" value={form.syarat_um_sales_harian.toLocaleString('id-ID')} onChange={e => fnNum(e.target.value, 'syarat_um_sales_harian')} className="w-full bg-red-50 border border-red-200 p-2.5 rounded-lg font-black text-red-700" />
                  </div>
                </div>

                <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-200">
                  <h3 className="text-xs font-black text-indigo-900 uppercase mb-3">2. Bonus Omset Bulanan (Berjenjang)</h3>
                  <div className="space-y-3">
                    <div className="flex items-center gap-1 sm:gap-2">
                      <span className="w-9 shrink-0 whitespace-nowrap text-[10px] font-bold text-indigo-800">Tier 1</span>
                      <input type="text" inputMode="numeric" value={form.target_sales_t1.toLocaleString('id-ID')} onChange={e => fnNum(e.target.value, 'target_sales_t1')} className="min-w-0 flex-1 bg-white border border-indigo-300 p-2 rounded-lg font-black text-indigo-700 text-xs text-center" placeholder="Target Rp" title="Target Omset Rp" />
                      <span className="shrink-0 text-indigo-500 font-black text-sm sm:text-base">👉</span>
                      <input type="text" inputMode="numeric" value={form.bonus_sales_t1.toLocaleString('id-ID')} onChange={e => fnNum(e.target.value, 'bonus_sales_t1')} className="min-w-0 flex-1 bg-white border border-emerald-300 p-2 rounded-lg font-black text-emerald-600 text-xs text-center" placeholder="Bonus Rp" title="Bonus Rp" />
                    </div>
                    <div className="flex items-center gap-1 sm:gap-2">
                      <span className="w-9 shrink-0 whitespace-nowrap text-[10px] font-bold text-indigo-800">Tier 2</span>
                      <input type="text" inputMode="numeric" value={form.target_sales_t2.toLocaleString('id-ID')} onChange={e => fnNum(e.target.value, 'target_sales_t2')} className="min-w-0 flex-1 bg-white border border-indigo-300 p-2 rounded-lg font-black text-indigo-700 text-xs text-center" />
                      <span className="shrink-0 text-indigo-500 font-black text-sm sm:text-base">👉</span>
                      <input type="text" inputMode="numeric" value={form.bonus_sales_t2.toLocaleString('id-ID')} onChange={e => fnNum(e.target.value, 'bonus_sales_t2')} className="min-w-0 flex-1 bg-white border border-emerald-300 p-2 rounded-lg font-black text-emerald-600 text-xs text-center" />
                    </div>
                    <div className="flex items-center gap-1 sm:gap-2">
                      <span className="w-9 shrink-0 whitespace-nowrap text-[10px] font-bold text-indigo-800">Tier 3</span>
                      <input type="text" inputMode="numeric" value={form.target_sales_t3.toLocaleString('id-ID')} onChange={e => fnNum(e.target.value, 'target_sales_t3')} className="min-w-0 flex-1 bg-white border border-indigo-300 p-2 rounded-lg font-black text-indigo-700 text-xs text-center" />
                      <span className="shrink-0 text-indigo-500 font-black text-sm sm:text-base">👉</span>
                      <input type="text" inputMode="numeric" value={form.bonus_sales_t3.toLocaleString('id-ID')} onChange={e => fnNum(e.target.value, 'bonus_sales_t3')} className="min-w-0 flex-1 bg-white border border-emerald-300 p-2 rounded-lg font-black text-emerald-600 text-xs text-center" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-amber-500 text-white text-[9px] font-black px-3 py-1 rounded-bl-lg uppercase tracking-wider">Kanvas Lapangan</div>
              <h2 className="text-lg font-black text-amber-600 mb-4 flex items-center gap-2">🎯 Target Lapangan (Barang)</h2>
              
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div className="flex justify-between items-center mb-3">
                  <h3 className="text-xs font-black text-slate-800 uppercase">Pilih Mode Bonus Outlet</h3>
                </div>
                
                <div className="grid grid-cols-2 gap-2 mb-4">
                  <div 
                    onClick={() => setForm({...form, mode_bonus_outlet: 'Global'})}
                    className={`cursor-pointer border-2 p-3 rounded-xl text-center transition-all ${form.mode_bonus_outlet === 'Global' ? 'bg-amber-100 border-amber-500 text-amber-800 shadow-sm' : 'bg-white border-slate-200 text-slate-500 hover:border-amber-300'}`}
                  >
                    <h4 className="font-black text-sm mb-1">Mode Bebas</h4>
                    <p className="text-[9px] leading-tight">1 Target gabungan untuk dapat bonus bebas.</p>
                  </div>
                  <div 
                    onClick={() => setForm({...form, mode_bonus_outlet: 'Spesifik'})}
                    className={`cursor-pointer border-2 p-3 rounded-xl text-center transition-all ${form.mode_bonus_outlet === 'Spesifik' ? 'bg-amber-100 border-amber-500 text-amber-800 shadow-sm' : 'bg-white border-slate-200 text-slate-500 hover:border-amber-300'}`}
                  >
                    <h4 className="font-black text-sm mb-1">Mode Spesifik</h4>
                    <p className="text-[9px] leading-tight">Pisah target antara Roll On & Spray.</p>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200">
                  {form.mode_bonus_outlet === 'Global' ? (
                    <div className="animate-in fade-in zoom-in duration-300">
                      <p className="text-[10px] text-slate-500 mb-2 font-medium">Berapa total produk terjual (campur) agar outlet berhak memilih 1 Bonus (Bebas Roll/Spray)?</p>
                      <div className="flex items-center gap-3">
                        <input type="number" value={form.target_bonus_global} onChange={e => setForm({...form, target_bonus_global: e.target.value})} className="w-24 bg-amber-50 border border-amber-300 p-2.5 rounded-lg font-black text-amber-800 text-center focus:outline-none focus:ring-2 focus:ring-amber-500" />
                        <span className="text-xs font-bold text-slate-600">Pcs (Total Akumulasi)</span>
                      </div>
                    </div>
                  ) : (
                    <div className="animate-in fade-in zoom-in duration-300 space-y-3">
                      <p className="text-[10px] text-slate-500 mb-2 font-medium">Target laku spesifik untuk memicu bonus produk yang sama.</p>
                      <div className="flex justify-between items-center bg-purple-50 p-2 rounded-lg border border-purple-100">
                        <span className="text-[10px] font-bold text-purple-800">Target ROLL ON</span>
                        <div className="flex items-center gap-2">
                          <input type="number" value={form.target_bonus_roll} onChange={e => setForm({...form, target_bonus_roll: e.target.value})} className="w-16 bg-white border border-purple-300 p-1.5 rounded font-black text-purple-800 text-center outline-none" />
                          <span className="text-[10px] font-bold text-purple-600 w-10">Pcs</span>
                        </div>
                      </div>
                      <div className="flex justify-between items-center bg-blue-50 p-2 rounded-lg border border-blue-100">
                        <span className="text-[10px] font-bold text-blue-800">Target SPRAY</span>
                        <div className="flex items-center gap-2">
                          <input type="number" value={form.target_bonus_spray} onChange={e => setForm({...form, target_bonus_spray: e.target.value})} className="w-16 bg-white border border-blue-300 p-1.5 rounded font-black text-blue-800 text-center outline-none" />
                          <span className="text-[10px] font-bold text-blue-600 w-10">Pcs</span>
                        </div>
                      </div>
                    </div>
                  )}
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
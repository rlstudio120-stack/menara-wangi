import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, doc, getDoc, setDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Pengaturan() {
  const navigate = useNavigate()
  const userRole = localStorage.getItem('userRole') || 'Kasir'
  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'

  const parseJamDesimal = (val, fallback = 6) => {
    const cleaned = String(val ?? '').trim().replace(',', '.')
    const num = parseFloat(cleaned)
    if (!Number.isFinite(num) || num <= 0) return fallback
    return Math.min(24, Number(num.toFixed(2)))
  }

  const [loadingLokasi, setLoadingLokasi] = useState(false)

  const [form, setForm] = useState({
    nama_toko: 'Menara Wangi',
    no_wa: '08123456789',
    logo_url: '',
    ukuran_kertas: '58mm',
    dana_operasional_per_ml: 250,
    lat: '',
    lng: '',
    radiusMeter: 100,

    limit_stok_kritis_bibit: 10,
    limit_stok_kritis_botol: 10,
    kelipatan_poin_rp: 10000,
    uang_makan_harian: 15000,
    bonus_full_bulanan: 50000,
    min_jam_kerja_kasir: '6'
  })

  const [shiftConfig, setShiftConfig] = useState({
    shift1_mulai: '08:00',
    shift1_selesai: '14:30',
    shift2_mulai: '14:30',
    shift2_selesai: '21:00',
    anggota_shift1: [],
    anggota_shift2: []
  })

  const [karyawanList, setKaryawanList] = useState([])

  useEffect(() => {
    const unsubUsers = onSnapshot(collection(db, 'users'), (snapshot) => {
      const list = snapshot.docs
        .map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
        .filter(u => (u.role === 'Admin' || u.role === 'Kasir') && u.status !== 'Nonaktif')
        .sort((a, b) => (a.nama_lengkap || '').localeCompare(b.nama_lengkap || ''))
      setKaryawanList(list)
    })

    const ambilPengaturan = async () => {
      const docToko = await getDoc(doc(db, 'pengaturan', 'toko'))
      const docPoin = await getDoc(doc(db, 'pengaturan', 'poin'))
      const docKasir = await getDoc(doc(db, 'pengaturan', 'kasir'))
      const docShift = await getDoc(doc(db, 'pengaturan', 'shift'))

      let dataBaru = { ...form }
      if (docToko.exists()) {
        const td = docToko.data()
        dataBaru = {
          ...dataBaru,
          ...td,
          ukuran_kertas: td.ukuran_kertas || '58mm',
          dana_operasional_per_ml: td.dana_operasional_per_ml !== undefined ? Number(td.dana_operasional_per_ml) : 250,
          lat: td.lat !== undefined && td.lat !== null && td.lat !== '' ? String(td.lat) : '',
          lng: td.lng !== undefined && td.lng !== null && td.lng !== '' ? String(td.lng) : '',
          radiusMeter: td.radiusMeter !== undefined && td.radiusMeter !== null && td.radiusMeter !== '' ? Number(td.radiusMeter) : 100
        }
      }

      if (docPoin.exists()) {
        const p = docPoin.data()
        dataBaru.kelipatan_poin_rp = Number(p.kelipatan_poin_rp) || 10000
      }

      if (docKasir.exists()) {
        const kd = docKasir.data()
        dataBaru.limit_stok_kritis_bibit = kd.limit_stok_kritis_bibit || kd.limit_stok_kritis || 10
        dataBaru.limit_stok_kritis_botol = kd.limit_stok_kritis_botol || kd.limit_stok_kritis || 10
        dataBaru.uang_makan_harian = kd.uang_makan_harian !== undefined ? Number(kd.uang_makan_harian) : 15000
        dataBaru.bonus_full_bulanan = kd.bonus_full_bulanan !== undefined ? Number(kd.bonus_full_bulanan) : 50000
        const jamRaw = kd.min_jam_kerja_kasir !== undefined && kd.min_jam_kerja_kasir !== null && kd.min_jam_kerja_kasir !== ''
          ? kd.min_jam_kerja_kasir
          : 6
        dataBaru.min_jam_kerja_kasir = String(jamRaw).replace('.', ',')
      }

      if (docShift.exists()) {
        const sd = docShift.data()
        setShiftConfig({
          shift1_mulai: sd.shift1_mulai || '08:00',
          shift1_selesai: sd.shift1_selesai || '14:30',
          shift2_mulai: sd.shift2_mulai || '14:30',
          shift2_selesai: sd.shift2_selesai || '21:00',
          anggota_shift1: sd.anggota_shift1 || [],
          anggota_shift2: sd.anggota_shift2 || []
        })
      }

      setForm(dataBaru)
    }
    ambilPengaturan()
    return () => {
      unsubUsers()
    }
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

  const setShiftKaryawan = (uid, targetShift) => {
    const s1 = shiftConfig.anggota_shift1.filter(id => id !== uid)
    const s2 = shiftConfig.anggota_shift2.filter(id => id !== uid)
    if (targetShift === '1') s1.push(uid)
    if (targetShift === '2') s2.push(uid)
    setShiftConfig({ ...shiftConfig, anggota_shift1: s1, anggota_shift2: s2 })
  }

  const handleRollingShift = () => {
    Swal.fire({
      title: 'Rolling / Tukar Shift Mingguan?',
      text: 'Seluruh anggota Shift 1 akan pindah ke Shift 2, dan anggota Shift 2 pindah ke Shift 1.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#4f46e5',
      confirmButtonText: '🔄 Ya, Tukar Sekarang!'
    }).then(async (res) => {
      if (res.isConfirmed) {
        const nextShift = {
          ...shiftConfig,
          anggota_shift1: [...shiftConfig.anggota_shift2],
          anggota_shift2: [...shiftConfig.anggota_shift1]
        }
        setShiftConfig(nextShift)
        await setDoc(doc(db, 'pengaturan', 'shift'), nextShift)
        Swal.fire('Berhasil Di-Rolling!', 'Jadwal Shift 1 dan Shift 2 sudah ditukar & disimpan.', 'success')
      }
    })
  }

  const handleUbahLat = (val) => {
    const match = val.trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/)
    if (match) {
      setForm(prev => ({ ...prev, lat: match[1], lng: match[2] }))
      return
    }
    setForm(prev => ({ ...prev, lat: val }))
  }

  const handleAmbilLokasiToko = () => {
    if (!navigator.geolocation) {
      return Swal.fire('Tidak Mendukung', 'Browser/HP tidak mendukung GPS.', 'error')
    }
    setLoadingLokasi(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm(prev => ({
          ...prev,
          lat: pos.coords.latitude.toFixed(6),
          lng: pos.coords.longitude.toFixed(6)
        }))
        setLoadingLokasi(false)
        Swal.fire({
          toast: true, position: 'top-end', icon: 'success',
          title: `GPS toko didapat (akurasi ±${Math.round(pos.coords.accuracy)} m)`,
          showConfirmButton: false, timer: 2200
        })
      },
      (err) => {
        setLoadingLokasi(false)
        Swal.fire(
          'Gagal Mengambil GPS',
          err.code === 1
            ? 'Izin lokasi ditolak. Aktifkan izin lokasi browser lalu coba lagi.'
            : 'Sinyal GPS gagal dibaca. Coba ulangi di area lebih terbuka.',
          'error'
        )
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    )
  }

  const handleSimpan = async () => {
    const latRaw = String(form.lat ?? '').trim().replace(',', '.')
    const lngRaw = String(form.lng ?? '').trim().replace(',', '.')
    const latFinal = latRaw === '' ? null : parseFloat(latRaw)
    const lngFinal = lngRaw === '' ? null : parseFloat(lngRaw)

    if ((latRaw !== '' && !Number.isFinite(latFinal)) || (lngRaw !== '' && !Number.isFinite(lngFinal))) {
      return Swal.fire('Koordinat Tidak Valid', 'Pastikan Latitude & Longitude berupa angka (contoh: -7.17447 dan 113.47480).', 'warning')
    }
    if ((latFinal !== null && lngFinal === null) || (latFinal === null && lngFinal !== null)) {
      return Swal.fire('Koordinat Belum Lengkap', 'Isi keduanya (Latitude & Longitude), atau kosongkan keduanya untuk menonaktifkan geofencing.', 'warning')
    }

    const radiusFinal = Math.max(10, Number(form.radiusMeter) || 100)
    const jamFinal = parseJamDesimal(form.min_jam_kerja_kasir, 6)

    Swal.showLoading()
    try {
      await setDoc(doc(db, 'pengaturan', 'toko'), {
        nama_toko: form.nama_toko,
        no_wa: form.no_wa,
        logo_url: form.logo_url,
        ukuran_kertas: form.ukuran_kertas,
        dana_operasional_per_ml: Number(form.dana_operasional_per_ml) || 0,
        lat: latFinal,
        lng: lngFinal,
        radiusMeter: radiusFinal
      }, { merge: true })

      await setDoc(doc(db, 'pengaturan', 'poin'), {
        kelipatan_poin_rp: Number(form.kelipatan_poin_rp) || 10000
      })

      await setDoc(doc(db, 'pengaturan', 'kasir'), {
        limit_stok_kritis_bibit: Number(form.limit_stok_kritis_bibit),
        limit_stok_kritis_botol: Number(form.limit_stok_kritis_botol),
        uang_makan_harian: Number(form.uang_makan_harian) || 0,
        bonus_full_bulanan: Number(form.bonus_full_bulanan) || 0,
        min_jam_kerja_kasir: jamFinal
      }, { merge: true })

      await setDoc(doc(db, 'pengaturan', 'shift'), shiftConfig)

      setForm(prev => ({
        ...prev,
        radiusMeter: radiusFinal,
        min_jam_kerja_kasir: String(jamFinal).replace('.', ',')
      }))

      Swal.fire('Tersimpan!', 'Semua pengaturan toko, lokasi GPS & jadwal shift telah diperbarui.', 'success')
    } catch (error) {
      Swal.fire('Gagal', error.message, 'error')
    }
  }

  const fnNum = (val, key) => setForm({ ...form, [key]: Number(val.replace(/\D/g, '')) })
  const minJamNum = parseJamDesimal(form.min_jam_kerja_kasir, 0)
  const totalMenitMin = Math.round(minJamNum * 60)
  const jamBulatPreview = Math.floor(totalMenitMin / 60)
  const sisaMenitPreview = totalMenitMin % 60
  const latValid = form.lat !== '' && Number.isFinite(parseFloat(String(form.lat).replace(',', '.')))
  const lngValid = form.lng !== '' && Number.isFinite(parseFloat(String(form.lng).replace(',', '.')))

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative">
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide hidden sm:block">Pengaturan Toko</h1>
        </div>
        <button onClick={handleSimpan} className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-xl font-bold shadow-md">Simpan Semua</button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* KOLOM KIRI: Branding, Dana Operasional, POS */}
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
              <div className="bg-white rounded-2xl p-6 shadow-sm border border-emerald-200 relative overflow-hidden">
                <div className="absolute top-0 right-0 bg-emerald-600 text-white text-[9px] font-black px-3 py-1 rounded-bl-lg uppercase tracking-wider">Geofencing</div>
                <h2 className="text-lg font-black text-emerald-800 mb-1 flex items-center gap-2">📍 Titik Lokasi Toko (Absensi GPS)</h2>
                <p className="text-xs text-slate-500 mb-4">
                  Klik tombol GPS saat Anda berada di dalam toko, atau tempel koordinat dari Google Maps (contoh: <b>-7.17447, 113.47480</b>) ke kolom Latitude.
                </p>

                <div className="space-y-3">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleAmbilLokasiToko}
                      disabled={loadingLokasi}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2.5 rounded-xl font-bold text-xs shadow-sm transition-colors"
                    >
                      {loadingLokasi ? '📡 Mengambil GPS...' : '📍 Ambil Lokasi Sekarang (GPS)'}
                    </button>
                    {latValid && lngValid && (
                      <a
                        href={`https://www.google.com/maps?q=${String(form.lat).replace(',', '.')},${String(form.lng).replace(',', '.')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-4 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center"
                      >
                        🗺️ Cek Peta
                      </a>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1 uppercase">Latitude</label>
                      <input
                        type="text"
                        value={form.lat}
                        onChange={e => handleUbahLat(e.target.value)}
                        placeholder="-7.174470"
                        className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl font-bold text-xs text-slate-800 outline-none focus:ring-2 focus:ring-emerald-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 mb-1 uppercase">Longitude</label>
                      <input
                        type="text"
                        value={form.lng}
                        onChange={e => setForm({ ...form, lng: e.target.value })}
                        placeholder="113.474800"
                        className="w-full bg-slate-50 border border-slate-200 p-2.5 rounded-xl font-bold text-xs text-slate-800 outline-none focus:ring-2 focus:ring-emerald-400"
                      />
                    </div>
                  </div>

                  <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 flex items-center justify-between gap-3">
                    <div>
                      <label className="block text-[10px] font-black text-emerald-900 uppercase">Radius Maksimal Absen</label>
                      <span className="text-[9px] font-bold text-emerald-700">Disarankan 50–100 m agar sinyal GPS HP indoor tidak ditolak</span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        min="10"
                        max="5000"
                        value={form.radiusMeter}
                        onChange={e => setForm({ ...form, radiusMeter: e.target.value })}
                        className="w-20 bg-white border border-emerald-300 p-1.5 rounded-lg font-black text-emerald-800 text-center text-sm"
                      />
                      <span className="text-[10px] font-bold text-emerald-700">meter</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-6 shadow-sm border border-amber-200 relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-amber-500 text-white text-[9px] font-black px-3 py-1 rounded-bl-lg uppercase tracking-wider">Kas Operasional</div>
              <h2 className="text-lg font-black text-amber-700 mb-2 flex items-center gap-2">💰 Penyisihan Dana Operasional (Up)</h2>
              <p className="text-xs text-slate-500 mb-4">
                Setiap ml bibit parfum terjual (khusus transaksi <b>Eceran</b>) otomatis menyisihkan nominal ini ke <b>Kas Operasional Toko</b>.
              </p>
              <div className="bg-amber-50 p-4 rounded-xl border border-amber-200 flex items-center justify-between gap-3">
                <div>
                  <label className="block text-xs font-black text-amber-900">Nominal Sisih per 1 ml Bibit</label>
                  <span className="text-[10px] font-bold text-amber-700">10 ml = Rp {(form.dana_operasional_per_ml * 10).toLocaleString('id-ID')}</span>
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
              <h2 className="text-lg font-black text-slate-800 mb-4 flex items-center gap-2">💻 Pengaturan POS, Printer & Poin</h2>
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

              <div className="bg-red-50 p-4 rounded-xl border border-red-200 mb-4">
                <label className="block text-sm font-bold text-red-800 mb-2">Limit Peringatan Stok Kritis</label>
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

              <div className="bg-emerald-50 p-4 rounded-xl border border-emerald-200">
                <h3 className="text-xs font-black text-emerald-900 uppercase mb-3 border-b border-emerald-200 pb-2">Aturan Poin Member</h3>
                <div>
                  <label className="block text-[10px] font-bold text-emerald-800 mb-1">Syarat 1 Poin (Khusus Pembelian / Isi Ulang Bibit Eceran)</label>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-emerald-800">Rp</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={form.kelipatan_poin_rp.toLocaleString('id-ID')}
                      onChange={e => fnNum(e.target.value, 'kelipatan_poin_rp')}
                      className="w-28 bg-white border border-emerald-300 p-2 rounded-lg font-black text-emerald-800 text-center"
                    />
                    <span className="text-xs font-bold text-emerald-800">Bibit = 1 Poin</span>
                  </div>
                  <div className="mt-2.5 bg-white/80 border border-emerald-200 rounded-lg p-2.5 text-[10px] font-bold text-emerald-800 space-y-1">
                    <p>• Setiap kelipatan <b>10 Poin</b> otomatis menjadi <b>Potongan Harga Rp 10.000</b> di Mesin Kasir (berlaku akumulasi / langsung saat mencapai 10 poin).</p>
                    <p className="text-emerald-600">*Botol kosong dan transaksi grosir tidak dihitung poin.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* KOLOM KANAN: Shift & Rolling Mingguan + Uang Makan & Bonus Full */}
          <div className="space-y-6">
            {/* PENGATURAN SHIFT & ROLLING */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-indigo-200 relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-indigo-600 text-white text-[9px] font-black px-3 py-1 rounded-bl-lg uppercase tracking-wider">Rolling Mingguan</div>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <h2 className="text-lg font-black text-indigo-800 flex items-center gap-2">⏰ Jadwal Shift Karyawan</h2>
                <button
                  onClick={handleRollingShift}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl font-bold text-xs shadow-md transition-all active:scale-95 flex items-center justify-center gap-1.5"
                >
                  🔄 Rolling / Tukar Shift
                </button>
              </div>

              {/* JAM SHIFT 1 & SHIFT 2 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                <div className="bg-sky-50 p-3.5 rounded-xl border border-sky-200">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-xs font-black text-sky-900">☀️ SHIFT 1 (Pagi)</span>
                    <span className="text-[10px] font-black bg-sky-200 text-sky-900 px-2 py-0.5 rounded-full">
                      {shiftConfig.anggota_shift1.length} Orang
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="time" value={shiftConfig.shift1_mulai} onChange={e => setShiftConfig({ ...shiftConfig, shift1_mulai: e.target.value })} className="flex-1 bg-white border border-sky-300 p-1.5 rounded-lg text-xs font-black text-sky-900 text-center" />
                    <span className="text-xs font-bold text-sky-600">–</span>
                    <input type="time" value={shiftConfig.shift1_selesai} onChange={e => setShiftConfig({ ...shiftConfig, shift1_selesai: e.target.value })} className="flex-1 bg-white border border-sky-300 p-1.5 rounded-lg text-xs font-black text-sky-900 text-center" />
                  </div>
                </div>

                <div className="bg-purple-50 p-3.5 rounded-xl border border-purple-200">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-xs font-black text-purple-900">🌙 SHIFT 2 (Siang/Malam)</span>
                    <span className="text-[10px] font-black bg-purple-200 text-purple-900 px-2 py-0.5 rounded-full">
                      {shiftConfig.anggota_shift2.length} Orang
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input type="time" value={shiftConfig.shift2_mulai} onChange={e => setShiftConfig({ ...shiftConfig, shift2_mulai: e.target.value })} className="flex-1 bg-white border border-purple-300 p-1.5 rounded-lg text-xs font-black text-purple-900 text-center" />
                    <span className="text-xs font-bold text-purple-600">–</span>
                    <input type="time" value={shiftConfig.shift2_selesai} onChange={e => setShiftConfig({ ...shiftConfig, shift2_selesai: e.target.value })} className="flex-1 bg-white border border-purple-300 p-1.5 rounded-lg text-xs font-black text-purple-900 text-center" />
                  </div>
                </div>
              </div>

              {/* PEMBAGIAN ANGGOTA SHIFT */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider mb-2.5">Pembagian Tim Pekan Ini:</p>
                {karyawanList.length === 0 ? (
                  <p className="text-xs text-slate-400 font-bold text-center py-4">Belum ada akun Admin/Kasir aktif.</p>
                ) : (
                  <div className="space-y-2">
                    {karyawanList.map(k => {
                      const inS1 = shiftConfig.anggota_shift1.includes(k.id)
                      const inS2 = shiftConfig.anggota_shift2.includes(k.id)
                      return (
                        <div key={k.id} className="bg-white p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-slate-800 text-xs truncate">{k.nama_lengkap}</p>
                            <p className="text-[9px] font-bold text-slate-400 uppercase">{k.role}</p>
                          </div>
                          <div className="flex gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setShiftKaryawan(k.id, inS1 ? '' : '1')}
                              className={`px-3 py-1.5 rounded-lg text-[10px] font-black border transition-all ${inS1 ? 'bg-sky-500 text-white border-sky-600 shadow-sm' : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-sky-50'}`}
                            >
                              Shift 1
                            </button>
                            <button
                              type="button"
                              onClick={() => setShiftKaryawan(k.id, inS2 ? '' : '2')}
                              className={`px-3 py-1.5 rounded-lg text-[10px] font-black border transition-all ${inS2 ? 'bg-purple-600 text-white border-purple-700 shadow-sm' : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-purple-50'}`}
                            >
                              Shift 2
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* UANG MAKAN & BONUS FULL 1 BULAN */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200 relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-emerald-500 text-white text-[9px] font-black px-3 py-1 rounded-bl-lg uppercase tracking-wider">Tunjangan Global</div>
              <h2 className="text-lg font-black text-emerald-700 mb-4 flex items-center gap-2">🍚 Uang Makan & Bonus Kehadiran</h2>

              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-emerald-50 p-3.5 rounded-xl border border-emerald-200">
                    <label className="block text-[10px] font-bold text-emerald-800 mb-1 uppercase">Uang Makan / Hari (Rp)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={form.uang_makan_harian.toLocaleString('id-ID')}
                      onChange={e => fnNum(e.target.value, 'uang_makan_harian')}
                      className="w-full bg-white border border-emerald-300 p-2.5 rounded-lg font-black text-emerald-800 text-lg"
                    />
                  </div>
                  <div className="bg-indigo-50 p-3.5 rounded-xl border border-indigo-200">
                    <label className="block text-[10px] font-bold text-indigo-800 mb-1 uppercase">Bonus Masuk Full 1 Bln (Rp)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={form.bonus_full_bulanan.toLocaleString('id-ID')}
                      onChange={e => fnNum(e.target.value, 'bonus_full_bulanan')}
                      className="w-full bg-white border border-indigo-300 p-2.5 rounded-lg font-black text-indigo-800 text-lg"
                    />
                  </div>
                </div>

                <div className="bg-amber-50 p-3.5 rounded-xl border border-amber-200 flex justify-between items-center gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-amber-900 uppercase">Syarat Minimal Jam Kerja / Shift</label>
                    <span className="text-[9px] text-amber-700 block">Bisa desimal, contoh: <b>6,5</b> untuk 6 jam 30 menit</span>
                    {totalMenitMin > 0 && (
                      <span className="text-[10px] font-black text-amber-800 mt-0.5 block">
                        = {jamBulatPreview} jam{sisaMenitPreview > 0 ? ` ${sisaMenitPreview} menit` : ''} ({totalMenitMin} menit)
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={form.min_jam_kerja_kasir}
                      onChange={e => setForm({ ...form, min_jam_kerja_kasir: e.target.value.replace(/[^0-9.,]/g, '') })}
                      placeholder="6,5"
                      className="w-16 bg-white border border-amber-300 p-1.5 rounded font-black text-amber-800 text-center outline-none focus:ring-2 focus:ring-amber-400"
                    />
                    <span className="text-[10px] font-bold text-amber-700">Jam</span>
                  </div>
                </div>

                <div className="bg-blue-50 border border-blue-200 p-3.5 rounded-xl text-[11px] font-bold text-blue-800 leading-relaxed">
                  📅 <b>Gaji Pokok, Potongan Tidak Masuk per Hari, dan Tanggal Gajian</b> masing-masing karyawan (sesuai lama mengabdi) diatur di menu{' '}
                  <button onClick={() => navigate('/akun')} className="underline text-indigo-700 hover:text-indigo-900">
                    Akun & Gaji Tim
                  </button>.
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
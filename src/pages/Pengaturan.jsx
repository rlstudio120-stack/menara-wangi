// src/pages/Pengaturan.jsx
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, doc, getDoc, setDoc, addDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'
import {
  backupDatabaseExcel,
  unduhBlobBackup,
  bisaShareFileBackup,
  KOLEKSI_BACKUP
} from '../utils/backupExcel'
import {
  isPrinterNativeAvailable,
  getPairedPrinters,
  getSavedPrinter,
  savePrinter,
  clearSavedPrinter,
  testPrintBluetooth,
  renderLogoThermalPreview,
  DEFAULT_LOGO_STRUK_MODE,
  DEFAULT_LOGO_STRUK_THRESHOLD
} from '../utils/thermalPrinter'

const INITIAL_FORM = {
  nama_toko: 'Menara Wangi',
  info_struk: '',
  no_wa: '08123456789',
  logo_url: '',
  logo_struk_url: '',
  logo_struk_mode: DEFAULT_LOGO_STRUK_MODE,
  logo_struk_threshold: DEFAULT_LOGO_STRUK_THRESHOLD,
  tampilkan_logo_struk: true,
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
}

const MODE_LOGO_LIST = [
  { id: 'floyd', label: 'Titik-titik', desc: 'Halus ala Pizza Hut' },
  { id: 'atkinson', label: 'Titik Tajam', desc: 'Teks/garis lebih bersih' },
  { id: 'threshold', label: 'Hitam Pekat', desc: 'Tanpa titik (vektor)' }
]

const kompresLogoDataUrl = (
  file,
  maxDimensi = 360,
  maxPngBytes = 160 * 1024,
  maxJpegBytes = 260 * 1024
) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Format gambar tidak dapat diproses.'))
      img.onload = () => {
        const ratio = Math.min(1, maxDimensi / Math.max(img.width, img.height))
        const width = Math.max(1, Math.round(img.width * ratio))
        const height = Math.max(1, Math.round(img.height * ratio))

        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')

        const isPng = file.type === 'image/png'
        if (isPng) {
          ctx.clearRect(0, 0, width, height)
          ctx.drawImage(img, 0, 0, width, height)
          const pngData = canvas.toDataURL('image/png')
          if (pngData.length <= maxPngBytes) {
            resolve(pngData)
            return
          }
        }

        // Fallback ke JPEG berlatar putih jika file bukan PNG atau hasil PNG terlalu besar untuk Firestore
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, width, height)
        ctx.drawImage(img, 0, 0, width, height)
        let jpegData = canvas.toDataURL('image/jpeg', 0.85)
        if (jpegData.length > maxJpegBytes) {
          jpegData = canvas.toDataURL('image/jpeg', 0.65)
        }
        resolve(jpegData)
      }
      img.src = reader.result
    }
    reader.readAsDataURL(file)
  })

const escapeHtml = (str) => String(str ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;')

function Pengaturan() {
  const navigate = useNavigate()
  const userRole = localStorage.getItem('userRole') || 'Kasir'
  const userNama = localStorage.getItem('userNama') || 'Owner'
  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'

  const parseJamDesimal = (val, fallback = 6) => {
    const cleaned = String(val ?? '').trim().replace(',', '.')
    const num = parseFloat(cleaned)
    if (!Number.isFinite(num) || num <= 0) return fallback
    return Math.min(24, Number(num.toFixed(2)))
  }

  const [loadingLokasi, setLoadingLokasi] = useState(false)
  const [sedangBackup, setSedangBackup] = useState(false)
  const [progressBackup, setProgressBackup] = useState('')
  const [sertakanLogAktivitas, setSertakanLogAktivitas] = useState(false)
  const [backupTerakhir, setBackupTerakhir] = useState(null)

  const [form, setForm] = useState(INITIAL_FORM)
  const [previewLogoThermal, setPreviewLogoThermal] = useState('')

  const [shiftConfig, setShiftConfig] = useState({
    shift1_mulai: '08:00',
    shift1_selesai: '14:30',
    shift2_mulai: '14:30',
    shift2_selesai: '21:00',
    anggota_shift1: [],
    anggota_shift2: []
  })

  const [karyawanList, setKaryawanList] = useState([])

  // State printer thermal Bluetooth (diletakkan di atas agar tidak melanggar Rules of Hooks)
  const [daftarPrinterBt, setDaftarPrinterBt] = useState([])
  const [printerAktif, setPrinterAktif] = useState(() => getSavedPrinter())
  const [loadingPrinterBt, setLoadingPrinterBt] = useState(false)
  const [sedangTesPrint, setSedangTesPrint] = useState(false)
  const [errorPrinterBt, setErrorPrinterBt] = useState('')

  useEffect(() => {
    const unsubUsers = onSnapshot(collection(db, 'users'), (snapshot) => {
      const list = snapshot.docs
        .map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
        .filter(u => (u.role === 'Admin' || u.role === 'Kasir') && u.status !== 'Nonaktif')
        .sort((a, b) => (a.nama_lengkap || '').localeCompare(b.nama_lengkap || ''))
      setKaryawanList(list)
    })

    const ambilPengaturan = async () => {
      try {
        const [docToko, docPoin, docKasir, docShift] = await Promise.all([
          getDoc(doc(db, 'pengaturan', 'toko')),
          getDoc(doc(db, 'pengaturan', 'poin')),
          getDoc(doc(db, 'pengaturan', 'kasir')),
          getDoc(doc(db, 'pengaturan', 'shift'))
        ])

        let dataBaru = { ...INITIAL_FORM }
        if (docToko.exists()) {
          const td = docToko.data()
          const rawMode = String(td.logo_struk_mode || '').trim().toLowerCase()
          const modeValid = ['floyd', 'atkinson', 'threshold'].includes(rawMode)
            ? rawMode
            : DEFAULT_LOGO_STRUK_MODE
          const rawThreshold = Number(td.logo_struk_threshold)
          const thresholdValid = Number.isFinite(rawThreshold)
            ? Math.max(60, Math.min(220, Math.round(rawThreshold)))
            : DEFAULT_LOGO_STRUK_THRESHOLD

          dataBaru = {
            ...dataBaru,
            ...td,
            info_struk: td.info_struk || '',
            logo_url: td.logo_url || '',
            logo_struk_url: td.logo_struk_url || '',
            logo_struk_mode: modeValid,
            logo_struk_threshold: thresholdValid,
            tampilkan_logo_struk: td.tampilkan_logo_struk !== undefined ? Boolean(td.tampilkan_logo_struk) : true,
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
      } catch (err) {
        console.error('Gagal mengambil pengaturan:', err)
      }
    }

    ambilPengaturan()
    return () => {
      unsubUsers()
    }
  }, [])

  // Pratinjau bitmap logo thermal (identik dengan hasil cetak printer Bluetooth)
  const sumberLogoStruk = form.logo_struk_url || form.logo_url || ''
  useEffect(() => {
    let batal = false
    if (!sumberLogoStruk || form.tampilkan_logo_struk === false) {
      setPreviewLogoThermal('')
      return () => { batal = true }
    }
    const lebarPx = form.ukuran_kertas === '80mm' ? 320 : 224
    renderLogoThermalPreview(sumberLogoStruk, lebarPx, {
      mode: form.logo_struk_mode,
      threshold: form.logo_struk_threshold
    }).then((dataUrl) => {
      if (!batal) setPreviewLogoThermal(dataUrl)
    })
    return () => { batal = true }
  }, [
    sumberLogoStruk,
    form.tampilkan_logo_struk,
    form.ukuran_kertas,
    form.logo_struk_mode,
    form.logo_struk_threshold
  ])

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

  const rekamAktivitas = async (aksi, detail) => {
    try {
      await addDoc(collection(db, 'log_aktivitas'), {
        waktu: new Date().toISOString(),
        user: userNama,
        aksi,
        detail
      })
    } catch (error) {
      console.error('Gagal merekam aktivitas:', error)
    }
  }

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    if (file.size > 5 * 1024 * 1024) {
      return Swal.fire('Terlalu Besar!', 'Pilih file gambar maksimal 5 MB (nanti otomatis diperkecil).', 'error')
    }

    try {
      const hasilDataUrl = await kompresLogoDataUrl(file, 360, 160 * 1024, 260 * 1024)
      if (hasilDataUrl.length > 350 * 1024) {
        return Swal.fire('Logo Terlalu Berat', 'Gunakan gambar logo yang lebih sederhana agar ukuran tetap ringan di database.', 'warning')
      }
      if (hasilDataUrl.length + (form.logo_struk_url?.length || 0) > 650 * 1024) {
        return Swal.fire('Total Gambar Terlalu Besar', 'Kombinasi Logo Toko & Logo Struk melebihi batas aman database. Kecilkan salah satu gambar.', 'warning')
      }
      setForm(prev => ({ ...prev, logo_url: hasilDataUrl }))
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: `Logo toko siap (~${Math.round(hasilDataUrl.length / 1024)} KB). Klik Simpan Semua!`,
        showConfirmButton: false,
        timer: 2500
      })
    } catch (err) {
      Swal.fire('Gagal Memproses Logo', err.message, 'error')
    }
  }

  const handleLogoStrukUpload = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    if (file.size > 5 * 1024 * 1024) {
      return Swal.fire('Terlalu Besar!', 'Pilih file gambar maksimal 5 MB (nanti otomatis diperkecil untuk struk).', 'error')
    }

    try {
      const hasilDataUrl = await kompresLogoDataUrl(file, 320, 120 * 1024, 180 * 1024)
      if (hasilDataUrl.length > 260 * 1024) {
        return Swal.fire('Logo Struk Terlalu Berat', 'Gunakan gambar hitam-putih sederhana agar cepat tercetak di printer Bluetooth.', 'warning')
      }
      if (hasilDataUrl.length + (form.logo_url?.length || 0) > 650 * 1024) {
        return Swal.fire('Total Gambar Terlalu Besar', 'Kombinasi Logo Toko & Logo Struk melebihi batas aman database. Kecilkan salah satu gambar.', 'warning')
      }
      setForm(prev => ({ ...prev, logo_struk_url: hasilDataUrl }))
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: `Logo khusus struk siap (~${Math.round(hasilDataUrl.length / 1024)} KB). Klik Simpan Semua!`,
        showConfirmButton: false,
        timer: 2500
      })
    } catch (err) {
      Swal.fire('Gagal Memproses Logo Struk', err.message, 'error')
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
        try {
          const nextShift = {
            ...shiftConfig,
            anggota_shift1: [...shiftConfig.anggota_shift2],
            anggota_shift2: [...shiftConfig.anggota_shift1]
          }
          setShiftConfig(nextShift)
          await setDoc(doc(db, 'pengaturan', 'shift'), nextShift)
          Swal.fire('Berhasil Di-Rolling!', 'Jadwal Shift 1 dan Shift 2 sudah ditukar & disimpan.', 'success')
        } catch (err) {
          Swal.fire('Gagal Rolling Shift', err.message, 'error')
        }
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
          toast: true,
          position: 'top-end',
          icon: 'success',
          title: `GPS toko didapat (akurasi ±${Math.round(pos.coords.accuracy)} m)`,
          showConfirmButton: false,
          timer: 2200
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
    const infoStrukFinal = String(form.info_struk ?? '').trim()
    const thresholdFinal = Math.max(60, Math.min(220, Math.round(Number(form.logo_struk_threshold) || DEFAULT_LOGO_STRUK_THRESHOLD)))
    const modeFinal = ['floyd', 'atkinson', 'threshold'].includes(form.logo_struk_mode)
      ? form.logo_struk_mode
      : DEFAULT_LOGO_STRUK_MODE

    Swal.fire({ title: 'Menyimpan pengaturan...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })
    try {
      await setDoc(doc(db, 'pengaturan', 'toko'), {
        nama_toko: form.nama_toko,
        info_struk: infoStrukFinal,
        no_wa: form.no_wa,
        logo_url: form.logo_url || '',
        logo_struk_url: form.logo_struk_url || '',
        logo_struk_mode: modeFinal,
        logo_struk_threshold: thresholdFinal,
        tampilkan_logo_struk: form.tampilkan_logo_struk !== false,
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
        info_struk: infoStrukFinal,
        logo_struk_mode: modeFinal,
        logo_struk_threshold: thresholdFinal,
        radiusMeter: radiusFinal,
        min_jam_kerja_kasir: String(jamFinal).replace('.', ',')
      }))

      Swal.fire('Tersimpan!', 'Semua pengaturan toko, logo thermal, lokasi GPS & jadwal shift telah diperbarui.', 'success')
    } catch (error) {
      Swal.fire('Gagal', error.message, 'error')
    }
  }

  const handleBagikanBackup = async (hasil) => {
    const target = hasil || backupTerakhir
    if (!target?.file) return
    try {
      await navigator.share({
        title: `Backup Database ${form.nama_toko}`,
        text: `File backup Excel (${target.totalDocs} dokumen)`,
        files: [target.file]
      })
    } catch (err) {
      if (err?.name !== 'AbortError') {
        Swal.fire('Gagal Membagikan', err.message, 'error')
      }
    }
  }

  const handleBackupExcel = async () => {
    if (sedangBackup) return

    const konfirmasi = await Swal.fire({
      title: 'Backup Database ke Excel?',
      html: `
        <div style="text-align:left; font-size:13px; color:#334155; line-height:1.5;">
          <p>Sistem akan membaca seluruh dokumen Firestore lalu membungkusnya ke dalam <b>1 file .xlsx multi-sheet</b>.</p>
          <p style="margin-top:8px;"><b>Status Log Aktivitas:</b> ${sertakanLogAktivitas ? 'Disertakan (bisa memakan lebih banyak kuota read)' : 'Dikecualikan (Backup Cepat)'}</p>
          <p style="margin-top:8px; color:#047857; font-size:12px;"><b>Aman:</b> Field sensitif pada koleksi <code>users</code> (password/PIN/token) otomatis disembunyikan.</p>
        </div>
      `,
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#059669',
      cancelButtonColor: '#94a3b8',
      confirmButtonText: '📥 Mulai Backup (.xlsx)',
      cancelButtonText: 'Batal'
    })

    if (!konfirmasi.isConfirmed) return

    setSedangBackup(true)
    setProgressBackup('Menyiapkan backup...')

    try {
      const hasil = await backupDatabaseExcel({
        namaToko: form.nama_toko,
        petugas: userNama,
        includeLogs: sertakanLogAktivitas,
        onProgress: (pesan) => setProgressBackup(pesan)
      })

      setBackupTerakhir(hasil)
      unduhBlobBackup(hasil.blob, hasil.filename)
      rekamAktivitas(
        'Backup Database Excel',
        `Mengunduh ${hasil.filename} (${hasil.totalDocs} dokumen, log aktivitas: ${sertakanLogAktivitas ? 'Ya' : 'Tidak'})`
      )

      const dapatShare = bisaShareFileBackup(hasil.file)
      const daftarStatsHtml = hasil.stats
        .map((s) => `<div style="display:flex; justify-content:space-between; font-size:12px; padding:2px 0; border-bottom:1px dashed #e2e8f0;">
          <span>${escapeHtml(s.nama)}</span>
          <b style="color:${s.status === 'OK' ? '#059669' : '#dc2626'};">${s.status === 'OK' ? `${s.jumlah} dok` : 'Gagal'}</b>
        </div>`)
        .join('')

      const warningHtml = hasil.warnings.length > 0
        ? `<div style="margin-top:10px; background:#fffbeb; border:1px solid #f59e0b; border-radius:10px; padding:8px 10px; text-align:left; font-size:11px; color:#92400e;">
            <b>Catatan (${hasil.warnings.length}):</b><br/>
            ${hasil.warnings.slice(0, 5).map(w => `• ${escapeHtml(w)}`).join('<br/>')}
            ${hasil.warnings.length > 5 ? `<br/>...dan ${hasil.warnings.length - 5} catatan lainnya di log.` : ''}
          </div>`
        : ''

      await Swal.fire({
        icon: 'success',
        title: 'Backup Selesai!',
        html: `
          <div style="text-align:left; font-size:13px; color:#334155;">
            <p style="margin-bottom:8px;">File <b>${escapeHtml(hasil.filename)}</b> (${hasil.totalDocs} dokumen) telah dibuat & diunduh.</p>
            <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:10px 12px; max-height:190px; overflow-y:auto;">
              ${daftarStatsHtml}
            </div>
            ${warningHtml}
            ${dapatShare ? '<p style="margin-top:10px; font-size:11px; color:#475569;">Jika di HP/APK file tidak muncul di folder Unduhan, tekan <b>Bagikan File</b> di bawah untuk simpan ke Drive atau kirim ke WhatsApp.</p>' : ''}
          </div>
        `,
        confirmButtonColor: '#0f172a',
        confirmButtonText: 'OK, Selesai',
        showDenyButton: dapatShare,
        denyButtonColor: '#2563eb',
        denyButtonText: '📤 Bagikan File',
        preDeny: () => {
          handleBagikanBackup(hasil)
          return false
        }
      })
    } catch (err) {
      Swal.fire('Backup Gagal', err.message, 'error')
    } finally {
      setSedangBackup(false)
      setProgressBackup('')
    }
  }

  // ==================== HANDLER PRINTER THERMAL BLUETOOTH ====================
  const printerNativeAktif = isPrinterNativeAvailable()

  const muatPrinterBluetooth = async () => {
    setLoadingPrinterBt(true)
    setErrorPrinterBt('')
    try {
      const list = await getPairedPrinters()
      setDaftarPrinterBt(list)
      if (list.length === 0) {
        setErrorPrinterBt('Belum ada perangkat ter-pair. Pasangkan printer thermal dulu di Pengaturan Bluetooth HP (PIN umumnya 0000 atau 1234).')
        Swal.fire('Tidak Ditemukan', 'Pair dulu printer thermal di Pengaturan Bluetooth HP (PIN biasanya 0000 atau 1234).', 'info')
      }
    } catch (err) {
      const pesan = err?.message || 'Gagal membaca daftar Bluetooth. Pastikan Bluetooth aktif & izin Perangkat di sekitar diizinkan.'
      setErrorPrinterBt(pesan)
      Swal.fire('Bluetooth Error', pesan, 'error')
    } finally {
      setLoadingPrinterBt(false)
    }
  }

  const pilihPrinterBt = (printer) => {
    savePrinter(printer)
    setPrinterAktif(printer)
    Swal.fire({
      toast: true,
      position: 'top-end',
      icon: 'success',
      title: `Printer aktif: ${printer.name}`,
      showConfirmButton: false,
      timer: 1800
    })
  }

  const hapusPrinterBt = () => {
    clearSavedPrinter()
    setPrinterAktif(null)
    Swal.fire({
      toast: true,
      position: 'top-end',
      icon: 'info',
      title: 'Pilihan printer dihapus',
      showConfirmButton: false,
      timer: 1500
    })
  }

  const tesCetakBt = async () => {
    if (!printerAktif?.address) {
      return Swal.fire('Printer Belum Dipilih', 'Muat daftar lalu pilih printer thermal Bluetooth terlebih dahulu.', 'warning')
    }
    setSedangTesPrint(true)
    try {
      Swal.fire({ title: 'Mengirim Tes Cetak...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })
      await testPrintBluetooth(form)
      Swal.fire('Selesai', 'Periksa hasil cetak di printer.', 'success')
    } catch (err) {
      Swal.fire('Gagal Tes Cetak', err?.message || 'Cek koneksi printer, pastikan menyala & dekat dengan HP.', 'error')
    } finally {
      setSedangTesPrint(false)
    }
  }

  const fnNum = (val, key) => setForm({ ...form, [key]: Number(val.replace(/\D/g, '')) })
  const minJamNum = parseJamDesimal(form.min_jam_kerja_kasir, 0)
  const totalMenitMin = Math.round(minJamNum * 60)
  const jamBulatPreview = Math.floor(totalMenitMin / 60)
  const sisaMenitPreview = totalMenitMin % 60
  const latValid = form.lat !== '' && Number.isFinite(parseFloat(String(form.lat).replace(',', '.')))
  const lngValid = form.lng !== '' && Number.isFinite(parseFloat(String(form.lng).replace(',', '.')))
  const daftarNamaKoleksi = KOLEKSI_BACKUP.filter(k => !k.isLog).map(k => k.nama).join(', ')
  const labelModeLogoAktif = MODE_LOGO_LIST.find(m => m.id === form.logo_struk_mode)?.label || 'Titik-titik'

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
          {/* KOLOM KIRI: Branding, Geofencing, Dana Operasional, POS */}
          <div className="space-y-6">
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
              <h2 className="text-lg font-black text-slate-800 mb-4 flex items-center gap-2">🏢 Branding & Identitas</h2>
              <div className="space-y-4">
                {/* Logo Toko Utama */}
                <div>
                  <label className="block text-sm font-bold text-slate-600 mb-2">Logo Toko Utama</label>
                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 bg-slate-100 rounded-xl border-2 border-dashed border-slate-300 flex items-center justify-center overflow-hidden shrink-0">
                      {form.logo_url ? (
                        <img src={form.logo_url} alt="Logo Toko" className="w-full h-full object-contain bg-white" />
                      ) : (<span className="text-2xl opacity-50">🖼️</span>)}
                    </div>
                    <div className="flex-1 space-y-1.5 min-w-0">
                      <input
                        type="file"
                        accept="image/png, image/jpeg, image/jpg"
                        onChange={handleLogoUpload}
                        className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
                      />
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[10px] text-slate-400 font-semibold">
                          Dipakai untuk identitas aplikasi &amp; fallback struk (maks. 360px).
                        </p>
                        {form.logo_url && (
                          <button
                            type="button"
                            onClick={() => setForm(prev => ({ ...prev, logo_url: '' }))}
                            className="text-[10px] font-black text-rose-600 hover:text-rose-700 shrink-0"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Logo Khusus Struk Thermal (Opsional) */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
                  <div>
                    <label className="block text-xs font-black text-slate-700 mb-1.5">
                      Logo Khusus Struk Thermal <span className="font-semibold text-slate-400">(Opsional)</span>
                    </label>
                    <div className="flex items-center gap-3">
                      <div className="w-14 h-14 bg-white rounded-xl border-2 border-dashed border-slate-300 flex items-center justify-center overflow-hidden shrink-0">
                        {form.logo_struk_url ? (
                          <img src={form.logo_struk_url} alt="Logo Struk" className="w-full h-full object-contain bg-white" />
                        ) : (
                          <span className="text-xl opacity-50">🧾</span>
                        )}
                      </div>
                      <div className="flex-1 space-y-1.5 min-w-0">
                        <input
                          type="file"
                          accept="image/png, image/jpeg, image/jpg"
                          onChange={handleLogoStrukUpload}
                          className="w-full text-xs text-slate-500 file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-[11px] file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[10px] text-slate-500 font-semibold leading-snug">
                            Kosongkan jika memakai Logo Toko Utama. Isi bila punya versi monokrom khusus struk.
                          </p>
                          {form.logo_struk_url && (
                            <button
                              type="button"
                              onClick={() => setForm(prev => ({ ...prev, logo_struk_url: '' }))}
                              className="text-[10px] font-black text-rose-600 hover:text-rose-700 shrink-0"
                            >
                              Hapus
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <label className="flex items-center gap-2.5 bg-white border border-slate-200 rounded-xl px-3 py-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={form.tampilkan_logo_struk !== false}
                      onChange={e => setForm(prev => ({ ...prev, tampilkan_logo_struk: e.target.checked }))}
                      className="w-4 h-4 accent-indigo-600 rounded"
                    />
                    <span className="text-xs font-bold text-slate-700">Tampilkan logo di bagian atas struk/nota</span>
                  </label>

                  {form.tampilkan_logo_struk !== false && sumberLogoStruk && (
                    <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-3">
                      <div>
                        <p className="text-[11px] font-black text-slate-700 mb-2">Gaya Cetak Logo Thermal</p>
                        <div className="grid grid-cols-3 gap-2">
                          {MODE_LOGO_LIST.map((mode) => {
                            const aktif = form.logo_struk_mode === mode.id
                            return (
                              <button
                                key={mode.id}
                                type="button"
                                onClick={() => setForm(prev => ({ ...prev, logo_struk_mode: mode.id }))}
                                className={`p-2 rounded-xl border-2 text-center transition-all ${
                                  aktif
                                    ? 'border-indigo-500 bg-indigo-50 text-indigo-800'
                                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                                }`}
                              >
                                <span className="block text-[11px] font-black leading-tight">{mode.label}</span>
                                <span className="block text-[9px] font-semibold opacity-80 mt-0.5 leading-tight">{mode.desc}</span>
                              </button>
                            )
                          })}
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <label className="text-[11px] font-black text-slate-700">
                            Kepadatan Titik / Kegelapan: <span className="text-indigo-700">{form.logo_struk_threshold}</span>
                          </label>
                          <button
                            type="button"
                            onClick={() => setForm(prev => ({ ...prev, logo_struk_threshold: DEFAULT_LOGO_STRUK_THRESHOLD }))}
                            className="text-[10px] font-black text-indigo-600 hover:text-indigo-800"
                          >
                            Reset ({DEFAULT_LOGO_STRUK_THRESHOLD})
                          </button>
                        </div>
                        <input
                          type="range"
                          min="60"
                          max="220"
                          step="5"
                          value={form.logo_struk_threshold}
                          onChange={e => setForm(prev => ({ ...prev, logo_struk_threshold: Number(e.target.value) }))}
                          className="w-full accent-indigo-600 cursor-pointer"
                        />
                        <div className="flex justify-between text-[9px] font-bold text-slate-400">
                          <span>Lebih Terang / Renggang</span>
                          <span>Lebih Gelap / Pekat</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-600 mb-1">Nama Toko</label>
                  <input type="text" value={form.nama_toko} onChange={e => setForm({ ...form, nama_toko: e.target.value })} className="w-full bg-slate-50 border p-2.5 rounded-xl font-bold text-slate-800" />
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-600 mb-1">
                    Informasi Tambahan Struk <span className="text-[11px] font-semibold text-slate-400">(di atas No. WA)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={form.info_struk}
                    onChange={e => setForm({ ...form, info_struk: e.target.value })}
                    placeholder="Contoh:&#10;Jl. Raya ...&#10;Buka Setiap Hari 08.00 - 21.00 / @instagram"
                    className="w-full bg-slate-50 border p-2.5 rounded-xl font-semibold text-sm text-slate-800 resize-y outline-none focus:ring-2 focus:ring-indigo-400"
                  />
                  <p className="text-[10px] text-slate-400 font-semibold mt-1">
                    Bisa diisi alamat toko, cabang, tagline, atau jam buka. Tekan Enter untuk baris baru; kosongkan bila tidak perlu.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-bold text-slate-600 mb-1">No. WhatsApp</label>
                  <input type="tel" value={form.no_wa} onChange={e => setForm({ ...form, no_wa: e.target.value })} className="w-full bg-slate-50 border p-2.5 rounded-xl font-bold text-slate-800" />
                </div>

                {(sumberLogoStruk || form.info_struk || form.nama_toko) && (
                  <div className="bg-white border border-dashed border-slate-300 rounded-xl p-3 text-center">
                    <p className="text-[9px] font-bold text-slate-400 uppercase mb-1.5">
                      Pratinjau Header Struk Thermal ({form.ukuran_kertas})
                    </p>
                    {sumberLogoStruk && form.tampilkan_logo_struk !== false && (
                      <div className="mb-1.5">
                        {previewLogoThermal ? (
                          <img
                            src={previewLogoThermal}
                            alt="Preview Bitmap Thermal"
                            className="mx-auto object-contain bg-white"
                            style={{
                              imageRendering: 'pixelated',
                              maxWidth: form.ukuran_kertas === '80mm' ? '160px' : '116px',
                              maxHeight: '80px'
                            }}
                          />
                        ) : (
                          <p className="text-[10px] font-bold text-slate-400 py-2">Memproses pratinjau...</p>
                        )}
                        <p className="text-[9px] font-semibold text-slate-400 mt-0.5">
                          Sumber: {form.logo_struk_url ? 'Logo Khusus Struk' : 'Logo Toko Utama'} · Mode: {labelModeLogoAktif} ({form.logo_struk_threshold})
                        </p>
                      </div>
                    )}
                    <p className="font-mono font-bold text-xs text-slate-900 uppercase">{form.nama_toko || 'NAMA TOKO'}</p>
                    {form.info_struk && (
                      <p className="font-mono text-[10px] text-slate-700 whitespace-pre-line leading-tight mt-0.5">{form.info_struk}</p>
                    )}
                    {form.no_wa && <p className="font-mono text-[10px] text-slate-600 mt-0.5">WA: {form.no_wa}</p>}
                  </div>
                )}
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

              {/* Ukuran Kertas */}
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

              {/* Koneksi Printer Thermal Bluetooth (APK Android) */}
              <div className="bg-indigo-50/60 p-4 rounded-xl border-2 border-indigo-200 mb-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-indigo-950">🖨️ Printer Thermal Bluetooth</h3>
                    <p className="text-[11px] font-semibold text-indigo-700/80">
                      Pair printer dulu di Pengaturan Bluetooth HP, lalu pilih di sini.
                    </p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-black border shrink-0 ${
                    printerNativeAktif
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : 'bg-amber-100 text-amber-800 border-amber-300'
                  }`}>
                    {printerNativeAktif ? 'APK Siap' : 'Mode Web'}
                  </span>
                </div>

                {!printerNativeAktif && (
                  <div className="bg-amber-50 border border-amber-300 text-amber-800 rounded-xl p-3 text-xs font-bold leading-relaxed">
                    Anda sedang membuka lewat browser web. Pemilihan &amp; Tes Cetak Bluetooth hanya aktif di aplikasi APK Android.
                  </div>
                )}

                <div className="bg-white border border-indigo-200 rounded-xl p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold text-slate-400 uppercase">Printer Tersimpan</p>
                    {printerAktif ? (
                      <>
                        <p className="text-sm font-black text-slate-800 truncate">{printerAktif.name}</p>
                        <p className="text-[11px] font-mono text-slate-500">{printerAktif.address}</p>
                      </>
                    ) : (
                      <p className="text-xs font-bold text-rose-600">Belum ada printer dipilih</p>
                    )}
                  </div>
                  {printerAktif && (
                    <button
                      type="button"
                      onClick={hapusPrinterBt}
                      className="px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-black shrink-0"
                    >
                      Hapus
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={muatPrinterBluetooth}
                    disabled={!printerNativeAktif || loadingPrinterBt}
                    className="py-3.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-400 text-white font-black text-sm shadow-sm active:scale-95 transition-all"
                  >
                    {loadingPrinterBt ? 'Memuat...' : '🔍 Muat Daftar Printer'}
                  </button>
                  <button
                    type="button"
                    onClick={tesCetakBt}
                    disabled={!printerNativeAktif || !printerAktif || sedangTesPrint}
                    className="py-3.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:bg-slate-200 disabled:text-slate-400 text-white font-black text-sm shadow-sm active:scale-95 transition-all"
                  >
                    {sedangTesPrint ? 'Mencetak...' : '🖨️ Tes Cetak Struk'}
                  </button>
                </div>

                {errorPrinterBt && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl p-3 text-xs font-bold leading-relaxed">
                    {errorPrinterBt}
                  </div>
                )}

                {daftarPrinterBt.length > 0 && (
                  <div className="space-y-2 pt-1">
                    <p className="text-[11px] font-black text-indigo-900 uppercase">
                      Pilih Perangkat ({daftarPrinterBt.length} ditemukan):
                    </p>
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-0.5">
                      {daftarPrinterBt.map((p) => {
                        const isAktif = printerAktif?.address === p.address
                        return (
                          <button
                            key={p.address}
                            type="button"
                            onClick={() => pilihPrinterBt(p)}
                            className={`w-full text-left px-3.5 py-3 rounded-xl border-2 flex items-center justify-between gap-2 transition-all active:scale-[0.99] ${
                              isAktif
                                ? 'bg-emerald-50 border-emerald-500 shadow-sm'
                                : 'bg-white border-slate-200 hover:border-indigo-400'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className={`text-sm font-black truncate ${isAktif ? 'text-emerald-900' : 'text-slate-800'}`}>
                                {p.name}
                              </p>
                              <p className="text-[11px] font-mono text-slate-500">{p.address}</p>
                            </div>
                            <span className={`px-2.5 py-1 rounded-lg text-[11px] font-black shrink-0 ${
                              isAktif
                                ? 'bg-emerald-600 text-white'
                                : 'bg-indigo-100 text-indigo-700'
                            }`}>
                              {isAktif ? 'Aktif' : 'Pilih'}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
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
                    <p>• Default: setiap kelipatan <b>10 Poin</b> otomatis menjadi <b>Potongan Harga Rp 10.000</b> di Mesin Kasir.</p>
                    <p>• Member bertanda <b>Simpan Poin (Tabung)</b> tidak dipotong otomatis — poin terus terkumpul sampai ditukar manual di kasir (misal akhir tahun).</p>
                    <p className="text-emerald-600">*Botol kosong dan transaksi grosir tidak dihitung poin.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* KOLOM KANAN: Shift & Rolling Mingguan, Uang Makan & Bonus Full, Backup Excel */}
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

            {/* BACKUP DATABASE EXCEL */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-teal-200 relative overflow-hidden">
              <div className="absolute top-0 right-0 bg-teal-600 text-white text-[9px] font-black px-3 py-1 rounded-bl-lg uppercase tracking-wider">Arsip Owner</div>
              <h2 className="text-lg font-black text-teal-800 mb-2 flex items-center gap-2">💾 Backup Database Excel (.xlsx)</h2>
              <p className="text-xs text-slate-500 mb-3 leading-relaxed">
                Menyimpan seluruh koleksi Firestore ke dalam 1 file Excel multi-sheet (termasuk sheet terpisah <b>transaksi_items</b> agar aman dari batas sel Excel).
              </p>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-600 mb-3 space-y-1">
                <p><b>Koleksi utama:</b> {daftarNamaKoleksi}</p>
                <p className="text-emerald-700 font-semibold">• Field sensitif (password/PIN/token) pada koleksi <code>users</code> otomatis dikecualikan.</p>
              </div>

              <label className="flex items-center gap-2.5 bg-teal-50/70 border border-teal-200 rounded-xl px-3 py-2.5 mb-4 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={sertakanLogAktivitas}
                  onChange={e => setSertakanLogAktivitas(e.target.checked)}
                  disabled={sedangBackup}
                  className="w-4 h-4 accent-teal-600 rounded"
                />
                <span className="text-xs font-bold text-teal-900">
                  Sertakan <code>log_aktivitas</code> (opsional — bisa ribuan baris & memakai kuota read lebih banyak)
                </span>
              </label>

              {sedangBackup && progressBackup && (
                <div className="mb-3 bg-indigo-50 border border-indigo-200 text-indigo-800 px-3 py-2 rounded-xl text-xs font-bold animate-pulse">
                  ⏳ {progressBackup}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  onClick={handleBackupExcel}
                  disabled={sedangBackup}
                  className="flex-1 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white py-3 px-4 rounded-xl font-black text-sm shadow-md transition-all active:scale-95"
                >
                  {sedangBackup ? '⏳ Memproses Backup...' : '📥 Download Backup Excel (.xlsx)'}
                </button>

                {backupTerakhir?.file && bisaShareFileBackup(backupTerakhir.file) && (
                  <button
                    type="button"
                    onClick={() => handleBagikanBackup(backupTerakhir)}
                    disabled={sedangBackup}
                    className="sm:w-auto bg-blue-600 hover:bg-blue-700 text-white py-3 px-4 rounded-xl font-bold text-xs shadow-md transition-all active:scale-95"
                  >
                    📤 Bagikan File Terakhir
                  </button>
                )}
              </div>

              {backupTerakhir && (
                <p className="text-[10px] font-bold text-slate-400 mt-2.5 text-center sm:text-left">
                  Terakhir dibackup: {backupTerakhir.filename} ({backupTerakhir.totalDocs} dokumen)
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Pengaturan
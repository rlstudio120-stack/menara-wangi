import { useState, useEffect, useRef } from 'react'
import { addDoc, updateDoc, collection, doc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

const CLOUD_NAME = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME
const UPLOAD_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET
const TAG_ABSENSI = 'absensi_menara_wangi'

const hitungJarakMeter = (lat1, lon1, lat2, lon2) => {
  const R = 6371000
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

const getTanggalLokal = () => {
  const d = new Date()
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

const getJamMenitLokal = () => {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const parseWaktuKeMenit = (waktuStr) => {
  if (!waktuStr) return null
  const parts = String(waktuStr).trim().replace(/\./g, ':').split(':').map(Number)
  if (parts.length < 2 || isNaN(parts[0]) || isNaN(parts[1])) return null
  return parts[0] * 60 + parts[1]
}

const normalisasiNomorWa = (no) => {
  const digits = String(no || '').replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('0')) return `62${digits.slice(1)}`
  if (digits.startsWith('62')) return digits
  return `62${digits}`
}

const parseJamDesimal = (val, fallback = 6) => {
  const cleaned = String(val ?? '').trim().replace(',', '.')
  const num = parseFloat(cleaned)
  return Number.isFinite(num) && num > 0 ? num : fallback
}

function ModalAbsenSelfie({
  isOpen,
  onClose,
  tipe = 'masuk', // 'masuk' | 'pulang'
  userData = {}, // { nama, shift, noWa }
  absenHariIni = null,
  pengaturanToko = {}, // { lat, lng, radiusMeter, minJamKerja }
  onSuccess
}) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)

  const [lokasi, setLokasi] = useState(null)
  const [errorGps, setErrorGps] = useState('')
  const [loadingGps, setLoadingGps] = useState(false)

  const [errorKamera, setErrorKamera] = useState('')
  const [fotoBlob, setFotoBlob] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const namaPegawai = userData.nama || localStorage.getItem('userNama') || 'Pegawai'
  const rawLat = pengaturanToko.lat ?? pengaturanToko.geofenceLat
  const rawLng = pengaturanToko.lng ?? pengaturanToko.geofenceLng
  const tokoLat = rawLat !== undefined && rawLat !== null && rawLat !== '' ? Number(String(rawLat).replace(',', '.')) : null
  const tokoLng = rawLng !== undefined && rawLng !== null && rawLng !== '' ? Number(String(rawLng).replace(',', '.')) : null
  const radiusMax = Number(pengaturanToko.radiusMeter ?? pengaturanToko.radius_meter) || 100
  const geofenceAktif = tokoLat !== null && tokoLng !== null && !isNaN(tokoLat) && !isNaN(tokoLng)
  const jarakMeter = geofenceAktif && lokasi ? hitungJarakMeter(lokasi.lat, lokasi.lng, tokoLat, tokoLng) : null
  const diLuarRadius = geofenceAktif && jarakMeter !== null && jarakMeter > radiusMax

  const stopKamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }
  }

  const ambilGps = () => {
    if (!navigator.geolocation) {
      setErrorGps('Perangkat/browser tidak mendukung GPS.')
      return
    }
    setLoadingGps(true)
    setErrorGps('')
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLokasi({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        setLoadingGps(false)
      },
      (err) => {
        setErrorGps(
          err.code === 1
            ? 'Izin lokasi GPS ditolak. Aktifkan lokasi di browser/HP.'
            : 'Gagal mengambil sinyal GPS. Coba ulangi.'
        )
        setLoadingGps(false)
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    )
  }

  useEffect(() => {
    if (!isOpen) return
    let aktif = true

    setFotoBlob(null)
    setPreviewUrl(prev => {
      if (prev) URL.revokeObjectURL(prev)
      return ''
    })
    setErrorKamera('')
    setLokasi(null)
    ambilGps()

    const startKamera = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setErrorKamera('Kamera tidak tersedia (pastikan membuka via HTTPS).')
          return
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false
        })
        if (!aktif) {
          stream.getTracks().forEach(t => t.stop())
          return
        }
        streamRef.current = stream
        if (videoRef.current) videoRef.current.srcObject = stream
      } catch {
        setErrorKamera('Izin kamera ditolak atau kamera sedang dipakai aplikasi lain.')
      }
    }

    startKamera()

    return () => {
      aktif = false
      stopKamera()
    }
  }, [isOpen])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  if (!isOpen) return null

  const handleAmbilFoto = () => {
    const video = videoRef.current
    if (!video || !video.videoWidth) return

    const targetW = Math.min(480, video.videoWidth)
    const targetH = Math.round((video.videoHeight / video.videoWidth) * targetW)
    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')

    ctx.save()
    ctx.translate(targetW, 0)
    ctx.scale(-1, 1)
    ctx.drawImage(video, 0, 0, targetW, targetH)
    ctx.restore()

    const jamWib = `${getTanggalLokal()} ${getJamMenitLokal()} WIB`
    const infoLokasi = lokasi
      ? `${lokasi.lat.toFixed(5)}, ${lokasi.lng.toFixed(5)}${jarakMeter !== null ? ` (${Math.round(jarakMeter)}m)` : ''}`
      : 'GPS belum terbaca'

    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)'
    ctx.fillRect(0, targetH - 46, targetW, 46)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 12px sans-serif'
    ctx.fillText(`${namaPegawai} • ${tipe === 'masuk' ? 'MASUK' : 'PULANG'}`, 10, targetH - 26)
    ctx.font = '11px sans-serif'
    ctx.fillStyle = '#cbd5e1'
    ctx.fillText(`${jamWib} | ${infoLokasi}`, 10, targetH - 10)

    canvas.toBlob(
      (blob) => {
        if (!blob) return
        setFotoBlob(blob)
        setPreviewUrl(prev => {
          if (prev) URL.revokeObjectURL(prev)
          return URL.createObjectURL(blob)
        })
      },
      'image/jpeg',
      0.6
    )
  }

  const uploadCloudinary = async (blob) => {
    if (!CLOUD_NAME || !UPLOAD_PRESET) {
      throw new Error('VITE_CLOUDINARY_CLOUD_NAME atau VITE_CLOUDINARY_UPLOAD_PRESET belum diatur.')
    }
    const formData = new FormData()
    formData.append('file', blob, `absen_${tipe}_${Date.now()}.jpg`)
    formData.append('upload_preset', UPLOAD_PRESET)
    formData.append('tags', TAG_ABSENSI)
    formData.append('asset_folder', TAG_ABSENSI)

    const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`, {
      method: 'POST',
      body: formData
    })
    const data = await res.json()
    if (!res.ok || !data.secure_url) {
      throw new Error(data.error?.message || 'Gagal mengunggah foto ke Cloudinary.')
    }
    return { url: data.secure_url, publicId: data.public_id }
  }

  const handleSimpan = async () => {
    if (!fotoBlob) {
      Swal.fire('Ambil Foto Dulu', 'Silakan ambil foto selfie terlebih dahulu.', 'warning')
      return
    }
    if (!lokasi) {
      Swal.fire('GPS Belum Terbaca', 'Tunggu hingga titik koordinat GPS muncul.', 'warning')
      return
    }
    if (diLuarRadius) {
      Swal.fire('Di Luar Radius Toko', `Jarak Anda saat ini ±${Math.round(jarakMeter)} meter (maksimal ${radiusMax} meter dari toko).`, 'error')
      return
    }
    if (tipe === 'pulang' && !absenHariIni?.id) {
      Swal.fire('Data Tidak Ditemukan', 'Belum ada absen masuk hari ini untuk ditutup.', 'warning')
      return
    }

    setSubmitting(true)
    try {
      const { url, publicId } = await uploadCloudinary(fotoBlob)
      const tanggal = getTanggalLokal()
      const jamSekarang = getJamMenitLokal()
      const koordinatStr = `${lokasi.lat.toFixed(6)},${lokasi.lng.toFixed(6)}`
      const jarakBulat = jarakMeter !== null ? Math.round(jarakMeter) : null

      if (tipe === 'masuk') {
        await addDoc(collection(db, 'absensi'), {
          user: namaPegawai,
          tanggal,
          shift: userData.shift || '',
          waktu_masuk: jamSekarang,
          waktu_pulang: null,
          lokasi_masuk: koordinatStr,
          jarak_masuk_meter: jarakBulat,
          foto_masuk_url: url,
          foto_masuk_public_id: publicId,
          uang_makan_cair: false,
          uang_makan_manual: false,
          dibuat_pada: new Date().toISOString()
        })
      } else {
        const updatePayload = {
          waktu_pulang: jamSekarang,
          lokasi_pulang: koordinatStr,
          jarak_pulang_meter: jarakBulat,
          foto_pulang_url: url,
          foto_pulang_public_id: publicId
        }
        if (!absenHariIni.uang_makan_manual && absenHariIni.waktu_masuk) {
          const mMasuk = parseWaktuKeMenit(absenHariIni.waktu_masuk)
          const mPulang = parseWaktuKeMenit(jamSekarang)
          if (mMasuk !== null && mPulang !== null) {
            let selisih = mPulang - mMasuk
            if (selisih < 0) selisih += 24 * 60
            const minJam = parseJamDesimal(pengaturanToko.minJamKerja ?? pengaturanToko.min_jam_kerja_kasir, 6)
            const minMenit = Math.round(minJam * 60)
            updatePayload.uang_makan_cair = selisih >= minMenit
          }
        }
        await updateDoc(doc(db, 'absensi', absenHariIni.id), updatePayload)
      }

      stopKamera()

      const mapLink = `https://www.google.com/maps?q=${koordinatStr}`
      const tglCantik = new Date().toLocaleDateString('id-ID', {
        weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'
      })
      const pesanWa = [
        `*LAPORAN ABSENSI - MENARA WANGI*`,
        ``,
        `👤 Nama: *${namaPegawai}*`,
        `📋 Status: *Absen ${tipe === 'masuk' ? 'MASUK' : 'PULANG'}*`,
        `📅 Tanggal: ${tglCantik}`,
        `⏰ Jam: *${jamSekarang} WIB*`,
        jarakBulat !== null ? `📏 Jarak dari toko: ±${jarakBulat} meter` : null,
        `📍 Lokasi Absen: ${mapLink}`
      ].filter(baris => baris !== null).join('\n')

      const noWa = normalisasiNomorWa(userData.noWa)
      const waUrl = `https://wa.me/${noWa}?text=${encodeURIComponent(pesanWa)}`

      await Swal.fire({
        icon: 'success',
        title: `Absen ${tipe === 'masuk' ? 'Masuk' : 'Pulang'} Berhasil!`,
        html: `
          <div style="font-size:13px; color:#334155; line-height:1.5;">
            Data jam <b>${jamSekarang} WIB</b> dan foto selfie telah tersimpan (foto disimpan 30 hari).
            ${!noWa ? '<p style="font-size:11px; color:#b45309; margin-top:8px;">Nomor WA belum terisi di profil akun — Anda dapat memilih kontak saat WhatsApp terbuka.</p>' : ''}
            <div style="margin-top:14px;">
              <a href="${waUrl}" target="_blank" rel="noopener noreferrer"
                style="display:inline-block; background:#16a34a; color:#ffffff; font-weight:800; padding:10px 18px; border-radius:12px; text-decoration:none;">
                📲 Kirim Bukti ke WhatsApp
              </a>
            </div>
          </div>
        `,
        confirmButtonColor: '#0f172a',
        confirmButtonText: 'Selesai'
      })

      if (onSuccess) onSuccess()
      onClose()
    } catch (err) {
      Swal.fire('Gagal Absen', err.message, 'error')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-slate-200">
        <div className={`p-4 text-white flex justify-between items-center ${tipe === 'masuk' ? 'bg-blue-600' : 'bg-orange-500'}`}>
          <div>
            <h3 className="font-black text-base">Absen {tipe === 'masuk' ? 'Masuk' : 'Pulang'} • Selfie & GPS</h3>
            <p className="text-xs opacity-90">{namaPegawai}{userData.shift ? ` • ${userData.shift}` : ''}</p>
          </div>
          <button onClick={() => { stopKamera(); onClose() }} className="bg-white/20 hover:bg-white/30 px-3 py-1 rounded-full font-bold text-sm">
            Tutup
          </button>
        </div>

        <div className="p-4 space-y-3">
          <div className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
            errorGps || diLuarRadius
              ? 'bg-red-50 border-red-200 text-red-700'
              : lokasi
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}>
            <div>
              {loadingGps && '📡 Mencari titik GPS...'}
              {!loadingGps && errorGps && `⚠️ ${errorGps}`}
              {!loadingGps && !errorGps && lokasi && (
                <>
                  <p>📍 GPS Aktif ({lokasi.lat.toFixed(5)}, {lokasi.lng.toFixed(5)})</p>
                  {geofenceAktif ? (
                    <p className="mt-0.5">
                      Jarak: ±{Math.round(jarakMeter)} m {diLuarRadius ? `(Maks ${radiusMax} m ❌)` : `(Dalam radius ✅)`}
                    </p>
                  ) : (
                    <p className="text-amber-700 mt-0.5">Geofencing toko belum diset (koordinat tetap dicatat)</p>
                  )}
                </>
              )}
            </div>
            <button onClick={ambilGps} className="bg-white border border-slate-300 px-2.5 py-1 rounded-lg text-[10px] font-black text-slate-700 shrink-0">
              Refresh
            </button>
          </div>

          <div className="relative bg-slate-900 rounded-2xl overflow-hidden aspect-[4/3] flex items-center justify-center">
            {errorKamera ? (
              <p className="text-xs text-red-300 font-bold p-4 text-center">{errorKamera}</p>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover scale-x-[-1] ${previewUrl ? 'hidden' : ''}`}
                />
                {previewUrl && (
                  <img src={previewUrl} alt="Preview Selfie" className="w-full h-full object-cover" />
                )}
              </>
            )}
          </div>

          <div className="flex gap-2">
            {!previewUrl ? (
              <button
                onClick={handleAmbilFoto}
                disabled={Boolean(errorKamera)}
                className="flex-1 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white py-3 rounded-xl font-black text-sm"
              >
                📸 Ambil Foto Selfie
              </button>
            ) : (
              <>
                <button
                  onClick={() => {
                    setFotoBlob(null)
                    setPreviewUrl(prev => {
                      if (prev) URL.revokeObjectURL(prev)
                      return ''
                    })
                  }}
                  disabled={submitting}
                  className="px-4 bg-slate-200 hover:bg-slate-300 text-slate-700 py-3 rounded-xl font-bold text-sm"
                >
                  Ulangi
                </button>
                <button
                  onClick={handleSimpan}
                  disabled={submitting || !lokasi || diLuarRadius}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white py-3 rounded-xl font-black text-sm"
                >
                  {submitting ? 'Mengunggah...' : `✅ Simpan Absen ${tipe === 'masuk' ? 'Masuk' : 'Pulang'}`}
                </button>
              </>
            )}
          </div>
          {fotoBlob && (
            <p className="text-[10px] text-center font-bold text-slate-400">
              Ukuran foto terkompresi: ±{Math.round(fotoBlob.size / 1024)} KB • Otomatis dihapus dari Cloudinary setelah 30 hari
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

export default ModalAbsenSelfie
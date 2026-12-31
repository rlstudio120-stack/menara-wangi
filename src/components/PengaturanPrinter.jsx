// src/components/PengaturanPrinter.jsx
import { useState, useEffect, useCallback } from 'react'
import Swal from 'sweetalert2'
import {
  isPrinterNativeAvailable,
  getPairedPrinters,
  getSavedPrinter,
  savePrinter,
  clearSavedPrinter,
  testPrintBluetooth
} from '../utils/thermalPrinter'

export default function PengaturanPrinter({
  namaToko = 'Menara Wangi',
  ukuranKertas = '58mm',
  onChange
}) {
  const isNative = isPrinterNativeAvailable()
  const [savedPrinter, setSavedPrinter] = useState(() => (isNative ? getSavedPrinter() : null))
  const [daftarPrinter, setDaftarPrinter] = useState([])
  const [memuatDaftar, setMemuatDaftar] = useState(false)
  const [errorDaftar, setErrorDaftar] = useState('')
  const [sedangTesCetak, setSedangTesCetak] = useState(false)

  const muatDaftarPrinter = useCallback(async ({ silent = false } = {}) => {
    if (!isNative) return
    setMemuatDaftar(true)
    setErrorDaftar('')
    try {
      const list = await getPairedPrinters()
      const validList = Array.isArray(list) ? list : []
      setDaftarPrinter(validList)
      if (validList.length === 0 && !silent) {
        setErrorDaftar('Belum ada perangkat Bluetooth yang ter-pair di HP ini.')
      }
    } catch (err) {
      const pesan = err?.message || 'Gagal membaca daftar Bluetooth. Pastikan Bluetooth aktif dan izin perangkat di sekitar sudah diberikan.'
      setDaftarPrinter([])
      setErrorDaftar(pesan)
    } finally {
      setMemuatDaftar(false)
    }
  }, [isNative])

  useEffect(() => {
    if (!isNative) return
    setSavedPrinter(getSavedPrinter())
    muatDaftarPrinter({ silent: true })
  }, [isNative, muatDaftarPrinter])

  const handlePilihPrinter = (printer) => {
    if (!printer?.address) {
      return Swal.fire({
        icon: 'warning',
        title: 'Perangkat Tidak Valid',
        text: 'Alamat MAC printer tidak terbaca. Coba ulangi pairing di pengaturan Bluetooth HP.'
      })
    }
    savePrinter(printer)
    const tersimpan = getSavedPrinter() || printer
    setSavedPrinter(tersimpan)
    if (onChange) onChange(tersimpan)

    Swal.fire({
      toast: true,
      position: 'top-end',
      icon: 'success',
      title: `Printer dipilih: ${tersimpan.name || tersimpan.address}`,
      showConfirmButton: false,
      timer: 1800
    })
  }

  const handleHapusPrinter = async () => {
    const konfirm = await Swal.fire({
      icon: 'question',
      title: 'Hapus Printer Tersimpan?',
      text: `Koneksi ke "${savedPrinter?.name || 'printer'}" akan dilepas dari HP ini.`,
      showCancelButton: true,
      confirmButtonText: 'Ya, Hapus',
      cancelButtonText: 'Batal',
      confirmButtonColor: '#ef4444'
    })
    if (!konfirm.isConfirmed) return

    clearSavedPrinter()
    setSavedPrinter(null)
    if (onChange) onChange(null)

    Swal.fire({
      toast: true,
      position: 'top-end',
      icon: 'info',
      title: 'Pilihan printer dihapus dari HP ini',
      showConfirmButton: false,
      timer: 1500
    })
  }

  const handleTesCetak = async () => {
    if (!savedPrinter) {
      return Swal.fire({
        icon: 'warning',
        title: 'Printer Belum Dipilih',
        text: 'Pilih dan simpan salah satu printer Bluetooth di daftar terlebih dahulu.'
      })
    }

    setSedangTesCetak(true)
    try {
      await testPrintBluetooth({
        namaToko,
        ukuranKertas,
        nama_toko: namaToko,
        ukuran_kertas: ukuranKertas
      })
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'Tes cetak berhasil dikirim!',
        showConfirmButton: false,
        timer: 1800
      })
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Gagal Tes Cetak',
        text: err?.message || 'Tidak bisa terhubung ke printer. Pastikan printer menyala, kertas terpasang, dan tidak sedang dipakai HP lain.'
      })
    } finally {
      setSedangTesCetak(false)
    }
  }

  if (!isNative) {
    return (
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-center space-y-1.5">
        <div className="text-2xl">🌐</div>
        <p className="text-xs font-black text-slate-700">Mode Browser Web Terdeteksi</p>
        <p className="text-[11px] text-slate-500 leading-relaxed">
          Pemilihan printer thermal Bluetooth hanya aktif di aplikasi <b>APK Android</b>. Saat dibuka lewat browser, cetak struk otomatis memakai dialog cetak browser.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {/* Status printer aktif yang tersimpan di HP ini */}
      <div
        className={`p-3.5 rounded-xl border-2 space-y-3 ${
          savedPrinter
            ? 'bg-emerald-50 border-emerald-300'
            : 'bg-amber-50 border-amber-300'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <span
              className={`inline-block text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded mb-1 ${
                savedPrinter
                  ? 'bg-emerald-600 text-white'
                  : 'bg-amber-500 text-white'
              }`}
            >
              {savedPrinter ? 'Printer Aktif' : 'Belum Dipilih'}
            </span>
            {savedPrinter ? (
              <>
                <p className="font-black text-sm text-emerald-950 truncate">
                  {savedPrinter.name || 'Printer Thermal'}
                </p>
                <p className="text-[11px] font-mono text-emerald-800/80 break-all">
                  {savedPrinter.address}
                </p>
              </>
            ) : (
              <p className="text-xs font-bold text-amber-900">
                Pilih salah satu perangkat Bluetooth di bawah agar bisa cetak struk langsung dari HP ini.
              </p>
            )}
          </div>
          <span className="text-2xl shrink-0">{savedPrinter ? '✅' : '🖨️'}</span>
        </div>

        {savedPrinter && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleTesCetak}
              disabled={sedangTesCetak}
              className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-xs py-2.5 px-3 rounded-lg shadow-sm transition-colors"
            >
              {sedangTesCetak ? 'Mengirim...' : '🖨️ Tes Cetak'}
            </button>
            <button
              type="button"
              onClick={handleHapusPrinter}
              disabled={sedangTesCetak}
              className="bg-white hover:bg-rose-50 text-rose-600 border border-rose-200 font-bold text-xs py-2.5 px-3 rounded-lg transition-colors shrink-0"
            >
              Hapus
            </button>
          </div>
        )}
      </div>

      {/* Daftar perangkat Bluetooth yang sudah di-pair di Android */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
          <span className="text-xs font-black text-slate-700">
            Perangkat Bluetooth Ter-pair
          </span>
          <button
            type="button"
            onClick={() => muatDaftarPrinter({ silent: false })}
            disabled={memuatDaftar}
            className="text-[11px] font-black text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2.5 py-1 rounded-lg disabled:opacity-50 transition-colors shrink-0"
          >
            {memuatDaftar ? 'Memuat...' : '🔄 Segarkan'}
          </button>
        </div>

        <div className="p-3 space-y-2 max-h-60 overflow-y-auto">
          {memuatDaftar ? (
            <p className="text-xs font-bold text-slate-400 text-center py-4">
              Membaca perangkat Bluetooth...
            </p>
          ) : errorDaftar ? (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-lg text-[11px] font-semibold leading-relaxed">
              {errorDaftar}
            </div>
          ) : daftarPrinter.length === 0 ? (
            <div className="text-center py-4 px-2 space-y-1">
              <p className="text-xs font-bold text-slate-500">
                Tidak ada perangkat Bluetooth terdeteksi.
              </p>
              <p className="text-[10px] text-slate-400">
                Pair printer lewat menu Pengaturan Bluetooth HP dulu, lalu tekan Segarkan.
              </p>
            </div>
          ) : (
            daftarPrinter.map((device) => {
              const aktif = savedPrinter?.address === device.address
              return (
                <div
                  key={device.address}
                  className={`p-2.5 rounded-lg border flex items-center justify-between gap-2 transition-colors ${
                    aktif
                      ? 'bg-emerald-50/70 border-emerald-300'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-slate-800 truncate">
                      {device.name || 'Printer Tanpa Nama'}
                    </p>
                    <p className="text-[10px] font-mono text-slate-500 truncate">
                      {device.address}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePilihPrinter(device)}
                    disabled={aktif}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-black shrink-0 transition-colors ${
                      aktif
                        ? 'bg-emerald-600 text-white cursor-default'
                        : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm'
                    }`}
                  >
                    {aktif ? 'Dipakai' : 'Pilih'}
                  </button>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
// src/utils/thermalPrinter.js
const STORAGE_MAC_KEY = 'bt_printer_mac'
const STORAGE_NAME_KEY = 'bt_printer_name'

export const DEFAULT_LOGO_STRUK_MODE = 'floyd' // 'floyd' | 'atkinson' | 'threshold'
export const DEFAULT_LOGO_STRUK_THRESHOLD = 160
const WHITE_CUTOFF = 244

export const isPrinterNativeAvailable = () => {
  return typeof window !== 'undefined' && Boolean(window.bluetoothSerial)
}

export const getSavedPrinter = () => {
  const address = localStorage.getItem(STORAGE_MAC_KEY) || ''
  const name = localStorage.getItem(STORAGE_NAME_KEY) || ''
  return address ? { address, name: name || address } : null
}

export const savePrinter = (printer) => {
  if (!printer?.address) return
  localStorage.setItem(STORAGE_MAC_KEY, String(printer.address).trim())
  localStorage.setItem(STORAGE_NAME_KEY, String(printer.name || printer.address).trim())
}

export const clearSavedPrinter = () => {
  localStorage.removeItem(STORAGE_MAC_KEY)
  localStorage.removeItem(STORAGE_NAME_KEY)
}

// Bungkus rejection string polos dari cordova-plugin-bluetooth-serial ke Error object
const btCall = (fn) =>
  new Promise((resolve, reject) => {
    try {
      fn(resolve, (err) => {
        if (err instanceof Error) reject(err)
        else if (typeof err === 'string' && err.trim()) reject(new Error(err.trim()))
        else reject(new Error(err?.message || 'Operasi Bluetooth gagal.'))
      })
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err || 'Bluetooth error')))
    }
  })

export const ensureBluetoothEnabled = async () => {
  if (!isPrinterNativeAvailable()) {
    throw new Error('Plugin Bluetooth hanya aktif di dalam aplikasi APK Android.')
  }
  try {
    await btCall((ok, err) => window.bluetoothSerial.isEnabled(ok, err))
  } catch {
    await btCall((ok, err) => window.bluetoothSerial.enable(ok, err))
  }
}

export const getPairedPrinters = async () => {
  await ensureBluetoothEnabled()
  const devices = await btCall((ok, err) => window.bluetoothSerial.list(ok, err))
  return Array.isArray(devices)
    ? devices
        .map((d) => ({
          name: String(d.name || 'Printer Bluetooth').trim(),
          address: String(d.address || d.id || '').trim()
        }))
        .filter((d) => Boolean(d.address))
    : []
}

const round2 = (num) => Number((Number(num) || 0).toFixed(2))

// Bersihkan karakter non-ASCII supaya tidak muncul simbol aneh di printer thermal
const cleanText = (str) =>
  String(str ?? '')
    .replace(/[•–—]/g, '-')
    .replace(/[×]/g, 'x')
    .replace(/[^\x20-\x7E\n]/g, '')

const textToBytes = (str) => {
  const clean = cleanText(str)
  const out = []
  for (let i = 0; i < clean.length; i++) {
    out.push(clean.charCodeAt(i) & 0xff)
  }
  return out
}

const wrapText = (text, width) => {
  const lines = []
  cleanText(text)
    .split('\n')
    .forEach((rawLine) => {
      const trimmed = rawLine.trim()
      if (!trimmed) return
      const words = trimmed.split(/\s+/)
      let current = ''
      words.forEach((word) => {
        if (!current) {
          current = word
        } else if (current.length + 1 + word.length <= width) {
          current += ` ${word}`
        } else {
          lines.push(current)
          current = word
        }
      })
      if (current) lines.push(current)
    })
  return lines
}

const formatPairLine = (left, right, width) => {
  const l = cleanText(left)
  const r = cleanText(right)
  const space = width - l.length - r.length
  if (space >= 1) return l + ' '.repeat(space) + r
  const maxLeft = Math.max(0, width - r.length - 1)
  return l.slice(0, maxLeft) + ' ' + r
}

const formatRupiah = (angka) => Math.round(Number(angka) || 0).toLocaleString('id-ID')

// Normalisasi opsi pemrosesan logo thermal
const normalizeLogoOptions = (options = {}) => {
  const rawMode = String(options?.mode || '').trim().toLowerCase()
  const mode = ['floyd', 'atkinson', 'threshold'].includes(rawMode)
    ? rawMode
    : DEFAULT_LOGO_STRUK_MODE

  const rawThr = Number(options?.threshold)
  const threshold = Number.isFinite(rawThr)
    ? Math.max(60, Math.min(220, Math.round(rawThr)))
    : DEFAULT_LOGO_STRUK_THRESHOLD

  return { mode, threshold }
}

const loadImageForThermal = (logoUrl) =>
  new Promise((resolve) => {
    const raw = String(logoUrl || '').trim()
    const lower = raw.toLowerCase()
    const valid =
      lower.startsWith('data:image/') || lower.startsWith('https://') || lower.startsWith('http://')
    if (!valid) return resolve(null)

    const img = new Image()
    if (!lower.startsWith('data:')) {
      img.crossOrigin = 'anonymous'
    }

    const timer = setTimeout(() => resolve(null), 3000)

    img.onload = () => {
      clearTimeout(timer)
      resolve(img)
    }

    img.onerror = () => {
      clearTimeout(timer)
      resolve(null)
    }

    img.src = raw
  })

// Bangun bitmap 1-bit (0 = putih, 1 = titik hitam) yang dipakai bersama oleh Preview & Printer
const buildThermalBitmap = (img, maxWidthPx = 224, options = {}) => {
  const { mode, threshold } = normalizeLogoOptions(options)
  const safeWidth = Math.max(8, Math.floor(maxWidthPx / 8) * 8)
  const ratio = img.naturalWidth > 0 ? img.naturalHeight / img.naturalWidth : 1
  const drawWidth = safeWidth
  const drawHeight = Math.min(160, Math.max(16, Math.round(drawWidth * ratio)))

  const canvas = document.createElement('canvas')
  canvas.width = drawWidth
  canvas.height = drawHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) return null

  // Isi latar putih agar logo PNG transparan tidak tercetak hitam pekat
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, drawWidth, drawHeight)
  ctx.drawImage(img, 0, 0, drawWidth, drawHeight)

  const { data } = ctx.getImageData(0, 0, drawWidth, drawHeight)
  const totalPixels = drawWidth * drawHeight
  const gray = new Float32Array(totalPixels)
  const isWhiteBg = new Uint8Array(totalPixels)
  const bits = new Uint8Array(totalPixels)

  // Geser kecerahan berbasis threshold (128 = netral; >128 lebih pekat/banyak titik)
  const biasDither = (threshold - 128) * 0.85

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4
    const r = data[idx]
    const g = data[idx + 1]
    const b = data[idx + 2]
    const a = data[idx + 3]
    const lum = 0.299 * r + 0.587 * g + 0.114 * b

    if (a < 20 || lum >= WHITE_CUTOFF) {
      isWhiteBg[i] = 1
      gray[i] = 255
    } else if (mode === 'threshold') {
      gray[i] = lum
    } else {
      gray[i] = Math.max(0, Math.min(255, lum - biasDither))
    }
  }

  if (mode === 'threshold') {
    for (let i = 0; i < totalPixels; i++) {
      bits[i] = isWhiteBg[i] ? 0 : gray[i] < threshold ? 1 : 0
    }
  } else {
    const tambahError = (nx, ny, delta) => {
      if (nx < 0 || nx >= drawWidth || ny < 0 || ny >= drawHeight) return
      const ni = ny * drawWidth + nx
      if (isWhiteBg[ni]) return
      const nextVal = gray[ni] + delta
      gray[ni] = nextVal < 0 ? 0 : nextVal > 255 ? 255 : nextVal
    }

    for (let y = 0; y < drawHeight; y++) {
      for (let x = 0; x < drawWidth; x++) {
        const i = y * drawWidth + x
        if (isWhiteBg[i]) {
          bits[i] = 0
          continue
        }
        const oldVal = gray[i]
        const newVal = oldVal < 128 ? 0 : 255
        bits[i] = newVal === 0 ? 1 : 0
        const err = oldVal - newVal

        if (mode === 'atkinson') {
          // Atkinson mendistribusikan 6/8 error -> garis/huruf lebih tajam & latar lebih bersih
          const e = err / 8
          tambahError(x + 1, y, e)
          tambahError(x + 2, y, e)
          tambahError(x - 1, y + 1, e)
          tambahError(x, y + 1, e)
          tambahError(x + 1, y + 1, e)
          tambahError(x, y + 2, e)
        } else {
          // Floyd-Steinberg -> gradasi titik halus ala struk Pizza Hut
          tambahError(x + 1, y, (err * 7) / 16)
          tambahError(x - 1, y + 1, (err * 3) / 16)
          tambahError(x, y + 1, (err * 5) / 16)
          tambahError(x + 1, y + 1, (err * 1) / 16)
        }
      }
    }
  }

  return { width: drawWidth, height: drawHeight, bits, mode, threshold }
}

// Menghasilkan gambar PNG data URL pratinjau yang identik bit-per-bit dengan hasil cetak thermal
export const renderLogoThermalPreview = async (logoUrl, maxWidthPx = 224, options = {}) => {
  const img = await loadImageForThermal(logoUrl)
  if (!img) return ''
  try {
    const bitmap = buildThermalBitmap(img, maxWidthPx, options)
    if (!bitmap) return ''

    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''

    const out = ctx.createImageData(bitmap.width, bitmap.height)
    const d = out.data
    const total = bitmap.width * bitmap.height
    for (let i = 0; i < total; i++) {
      const idx = i * 4
      if (bitmap.bits[i]) {
        d[idx] = 15
        d[idx + 1] = 23
        d[idx + 2] = 42
        d[idx + 3] = 255
      } else {
        d[idx] = 255
        d[idx + 1] = 255
        d[idx + 2] = 255
        d[idx + 3] = 255
      }
    }
    ctx.putImageData(out, 0, 0)
    return canvas.toDataURL('image/png')
  } catch {
    return ''
  }
}

// Konversi logo menjadi raster ESC/POS (GS v 0) hitam-putih / halftone titik-titik
const encodeLogoToEscPos = async (logoUrl, maxWidthPx = 224, options = {}) => {
  const img = await loadImageForThermal(logoUrl)
  if (!img) return []
  try {
    const bitmap = buildThermalBitmap(img, maxWidthPx, options)
    if (!bitmap) return []

    const widthBytes = bitmap.width / 8
    const header = [
      0x1d, 0x76, 0x30, 0x00,
      widthBytes & 0xff, (widthBytes >> 8) & 0xff,
      bitmap.height & 0xff, (bitmap.height >> 8) & 0xff
    ]
    const raster = []
    for (let y = 0; y < bitmap.height; y++) {
      for (let bx = 0; bx < widthBytes; bx++) {
        let byte = 0
        for (let bit = 0; bit < 8; bit++) {
          const x = bx * 8 + bit
          if (bitmap.bits[y * bitmap.width + x]) {
            byte |= 1 << (7 - bit)
          }
        }
        raster.push(byte)
      }
    }
    return [...header, ...raster, 0x0a]
  } catch {
    // Jika gambar diblokir CORS, tetap lanjut cetak struk tanpa logo
    return []
  }
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms))

const writeBytesToPrinter = async (macAddress, bytes) => {
  await ensureBluetoothEnabled()

  // Putus koneksi lama jika masih menggantung
  try {
    const connected = await btCall((ok, err) => window.bluetoothSerial.isConnected(ok, err))
    if (connected) {
      await btCall((ok, err) => window.bluetoothSerial.disconnect(ok, err))
      await delay(150)
    }
  } catch {
    // Abaikan jika belum tersambung
  }

  await btCall((ok, err) => window.bluetoothSerial.connect(macAddress, ok, err))
  await delay(150)

  const u8 = new Uint8Array(bytes)
  const chunkSize = 256
  try {
    for (let offset = 0; offset < u8.length; offset += chunkSize) {
      const slice = u8.subarray(offset, offset + chunkSize)
      const ab = slice.buffer.slice(slice.byteOffset, slice.byteOffset + slice.byteLength)
      await btCall((ok, err) => window.bluetoothSerial.write(ab, ok, err))
      await delay(30)
    }
    await delay(400)
  } finally {
    try {
      await btCall((ok, err) => window.bluetoothSerial.disconnect(ok, err))
    } catch {
      // Abaikan
    }
  }
}

const buildEscPosCommands = async (trx, pengaturanToko, { isCetakUlang = false } = {}) => {
  const is80mm = pengaturanToko?.ukuran_kertas === '80mm'
  const lineWidth = is80mm ? 48 : 32
  const divider = '-'.repeat(lineWidth) + '\n'
  const bytes = []

  // Reset printer
  bytes.push(0x1b, 0x40)

  // Center align + Logo (pakai logo_struk_url jika ada, fallback ke logo_url)
  bytes.push(0x1b, 0x61, 0x01)
  if (pengaturanToko?.tampilkan_logo_struk !== false) {
    const sumberLogo = pengaturanToko?.logo_struk_url || pengaturanToko?.logo_url || ''
    if (sumberLogo) {
      const logoBytes = await encodeLogoToEscPos(sumberLogo, is80mm ? 320 : 224, {
        mode: pengaturanToko?.logo_struk_mode,
        threshold: pengaturanToko?.logo_struk_threshold
      })
      if (logoBytes.length > 0) bytes.push(...logoBytes)
    }
  }

  // Nama Toko (Bold + Tinggi ganda)
  bytes.push(0x1b, 0x45, 0x01, 0x1d, 0x21, 0x01)
  wrapText((pengaturanToko?.nama_toko || 'Menara Wangi').toUpperCase(), lineWidth).forEach((ln) => {
    bytes.push(...textToBytes(ln + '\n'))
  })
  bytes.push(0x1d, 0x21, 0x00, 0x1b, 0x45, 0x00)

  // Info tambahan struk (multi-baris) & No. WA
  if (pengaturanToko?.info_struk) {
    wrapText(pengaturanToko.info_struk, lineWidth).forEach((ln) => {
      bytes.push(...textToBytes(ln + '\n'))
    })
  }
  if (pengaturanToko?.no_wa) {
    bytes.push(...textToBytes(`WA: ${pengaturanToko.no_wa}\n`))
  }

  // Left align + Header transaksi
  bytes.push(0x1b, 0x61, 0x00)
  bytes.push(...textToBytes(divider))
  const tgl = typeof trx.tanggal === 'string' && /^\d{2}\/\d{2}\/\d{4}/.test(trx.tanggal)
    ? trx.tanggal
    : new Date(trx.tanggal || Date.now()).toLocaleString('id-ID', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
  const jenisPenjualan = trx.jenis_penjualan ?? trx.jenisPenjualan ?? 'Eceran'

  bytes.push(...textToBytes(`Tgl  : ${tgl}\n`))
  bytes.push(...textToBytes(`Kasir: ${trx.petugas || 'Kasir'}\n`))
  bytes.push(...textToBytes(`Plg  : ${trx.pelanggan || 'Umum'}\n`))
  if (jenisPenjualan && jenisPenjualan !== 'Eceran') {
    bytes.push(0x1b, 0x45, 0x01)
    bytes.push(...textToBytes(`Jenis: ${String(jenisPenjualan).toUpperCase()}\n`))
    bytes.push(0x1b, 0x45, 0x00)
  }
  bytes.push(...textToBytes(divider))

  // Daftar barang (mendukung mode normal, Botol/Dus/Lusin, Segel 500ml, dan Beli Nominal [Rp])
  ;(trx.items || []).forEach((item) => {
    const isNominal = item.mode_input === 'nominal'
    const namaLine = `${item.nama || '-'}${isNominal ? ' [Rp]' : ''}`
    wrapText(namaLine, lineWidth).forEach((ln) => {
      bytes.push(...textToBytes(ln + '\n'))
    })

    const qtyNum = Number(String(item.qty ?? 0).replace(',', '.')) || 0
    const jualNum = Number(item.jual) || 0
    const qtyPerUnit = Number(item.qty_per_unit) || 1
    const qtyText = String(qtyNum).replace('.', ',')

    let infoSatuan = qtyText
    if (item.isSegel) {
      infoSatuan = `${qtyText} btl`
    } else if (item.kategori === 'Botol') {
      const labelUnit = item.satuan_label || 'pcs'
      infoSatuan = qtyPerUnit > 1
        ? `${qtyText} ${labelUnit} (${round2(qtyNum * qtyPerUnit)} pcs)`
        : `${qtyText} ${labelUnit}`
    } else if (item.kategori === 'Bibit' || item.kategori === 'Campuran') {
      infoSatuan = `${qtyText} ml`
    }

    const subtotalItem = isNominal && item.subtotal_final !== undefined
      ? Math.round(Number(item.subtotal_final) || 0)
      : Math.round(qtyNum * jualNum)

    const kiri = `${infoSatuan} x${formatRupiah(jualNum)}`
    const kanan = formatRupiah(subtotalItem)
    bytes.push(...textToBytes(formatPairLine(kiri, kanan, lineWidth) + '\n'))

    const selisihItem = isNominal ? Math.round(Number(item.selisih_pembulatan) || 0) : 0
    if (selisihItem !== 0) {
      const tanda = selisihItem > 0 ? '+' : '-'
      bytes.push(
        ...textToBytes(
          formatPairLine('Termasuk bulatan', `${tanda}${formatRupiah(Math.abs(selisihItem))}`, lineWidth) + '\n'
        )
      )
    }
  })

  // Total, pembulatan, diskon, poin & pembayaran
  const omset = Math.round(Number(trx.omset ?? trx.grandTotal) || 0)
  const diskon = Math.round(Number(trx.diskon) || 0)
  const persenDiskon = Number(trx.diskon_persen ?? trx.persenDiskon) || 0
  const potonganPoin = Math.round(Number(trx.potongan_poin ?? trx.potonganPoin) || 0)
  const poinDipakai = Number(trx.poin_dipakai ?? trx.poinDipakai) || 0
  const selisihPembulatan = Math.round(Number(trx.selisih_pembulatan ?? trx.selisihPembulatan) || 0)
  const subtotal = trx.subTotal !== undefined
    ? Math.round(Number(trx.subTotal) || 0)
    : omset + diskon + potonganPoin

  bytes.push(...textToBytes(divider))
  bytes.push(...textToBytes(formatPairLine('Subtotal:', formatRupiah(subtotal), lineWidth) + '\n'))
  if (selisihPembulatan !== 0) {
    const tanda = selisihPembulatan > 0 ? '+' : '-'
    bytes.push(
      ...textToBytes(
        formatPairLine('(Termasuk bulatan):', `${tanda}${formatRupiah(Math.abs(selisihPembulatan))}`, lineWidth) + '\n'
      )
    )
  }
  if (diskon > 0) {
    bytes.push(
      ...textToBytes(
        formatPairLine(`Diskon (${persenDiskon}%):`, `-${formatRupiah(diskon)}`, lineWidth) + '\n'
      )
    )
  }
  if (potonganPoin > 0) {
    bytes.push(
      ...textToBytes(
        formatPairLine(`Pot. Poin (${poinDipakai}pt):`, `-${formatRupiah(potonganPoin)}`, lineWidth) + '\n'
      )
    )
  }

  bytes.push(...textToBytes(divider))
  bytes.push(0x1b, 0x45, 0x01)
  bytes.push(...textToBytes(formatPairLine('TOTAL:', formatRupiah(omset), lineWidth) + '\n'))
  bytes.push(0x1b, 0x45, 0x00)

  const metode = trx.metode || 'Tunai'
  const uangDiterimaRaw = trx.uang_diterima !== undefined ? trx.uang_diterima : trx.uangDiterima
  const kembalianRaw = trx.kembalian

  if (metode === 'Campuran') {
    const nonTunaiNom = Math.round(
      Number(trx.omset_non_tunai) || ((Number(trx.omset_qris) || 0) + (Number(trx.omset_transfer) || 0))
    )
    const labelNonTunai =
      trx.metode_non_tunai ||
      trx.metodeCampuranNonTunai ||
      (Number(trx.omset_qris) > 0 ? 'QRIS' : Number(trx.omset_transfer) > 0 ? 'Transfer' : 'Non-Tunai')
    const tunaiBayar =
      trx.tunaiDiterimaCampuran !== undefined
        ? Math.round(Number(trx.tunaiDiterimaCampuran) || 0)
        : uangDiterimaRaw !== undefined
          ? Math.max(0, Math.round(Number(uangDiterimaRaw) || 0) - nonTunaiNom)
          : Math.round(Number(trx.omset_tunai) || 0)

    bytes.push(...textToBytes(formatPairLine('Tunai:', formatRupiah(tunaiBayar), lineWidth) + '\n'))
    bytes.push(...textToBytes(formatPairLine(`${labelNonTunai}:`, formatRupiah(nonTunaiNom), lineWidth) + '\n'))
    if (kembalianRaw !== undefined) {
      bytes.push(...textToBytes(formatPairLine('Kembali:', formatRupiah(kembalianRaw), lineWidth) + '\n'))
    }
  } else if (uangDiterimaRaw !== undefined) {
    bytes.push(...textToBytes(formatPairLine(`Bayar (${metode}):`, formatRupiah(uangDiterimaRaw), lineWidth) + '\n'))
    if (metode === 'Tunai' && kembalianRaw !== undefined) {
      bytes.push(...textToBytes(formatPairLine('Kembali:', formatRupiah(kembalianRaw), lineWidth) + '\n'))
    }
  } else {
    bytes.push(...textToBytes(formatPairLine('Metode:', metode, lineWidth) + '\n'))
  }

  const sisaPoin = trx.sisa_poin !== undefined ? trx.sisa_poin : trx.sisaPoin
  if (sisaPoin !== undefined && trx.pelanggan && trx.pelanggan !== 'Umum') {
    bytes.push(...textToBytes(divider))
    bytes.push(...textToBytes(formatPairLine('Sisa Poin Member:', `${sisaPoin} Poin`, lineWidth) + '\n'))
  }

  // Footer
  bytes.push(0x1b, 0x61, 0x01)
  if (isCetakUlang) {
    bytes.push(...textToBytes('\n*Cetak Ulang Arsip Laporan\n'))
  }
  bytes.push(...textToBytes(divider))
  bytes.push(...textToBytes('Terima Kasih\n'))
  bytes.push(...textToBytes('Barang yang sudah dibeli\ntidak dapat ditukar.\n'))
  bytes.push(0x1b, 0x64, 0x04) // Feed 4 baris kertas
  return bytes
}

export const printStrukBluetooth = async (trx, pengaturanToko, options = {}) => {
  const saved = getSavedPrinter()
  if (!saved?.address) {
    throw new Error('Printer Bluetooth belum dipilih. Silakan pilih di menu Pengaturan.')
  }
  const bytes = await buildEscPosCommands(trx, pengaturanToko, options)
  await writeBytesToPrinter(saved.address, bytes)
}

export const testPrintBluetooth = async (pengaturanToko) => {
  const saved = getSavedPrinter()
  const dummyTrx = {
    tanggal: new Date().toISOString(),
    petugas: 'Tes Printer',
    pelanggan: 'Umum',
    items: [
      {
        nama: `Tes Cetak Thermal (${saved?.name || 'Bluetooth'})`,
        qty: 1,
        jual: 0
      }
    ],
    omset: 0,
    diskon: 0,
    metode: 'Tunai',
    uang_diterima: 0,
    kembalian: 0
  }
  await printStrukBluetooth(dummyTrx, pengaturanToko, { isCetakUlang: false })
}
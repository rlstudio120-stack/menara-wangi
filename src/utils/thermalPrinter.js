// src/utils/thermalPrinter.js
const STORAGE_MAC_KEY = 'bt_printer_mac'
const STORAGE_NAME_KEY = 'bt_printer_name'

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
  localStorage.setItem(STORAGE_MAC_KEY, printer.address)
  localStorage.setItem(STORAGE_NAME_KEY, printer.name || printer.address)
}

export const clearSavedPrinter = () => {
  localStorage.removeItem(STORAGE_MAC_KEY)
  localStorage.removeItem(STORAGE_NAME_KEY)
}

const btCall = (fn) =>
  new Promise((resolve, reject) => {
    try {
      fn(resolve, reject)
    } catch (err) {
      reject(err)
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
    ? devices.map((d) => ({
        name: d.name || 'Printer Bluetooth',
        address: d.address || d.id
      }))
    : []
}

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

// Konversi logo menjadi raster ESC/POS (GS v 0) hitam-putih
const encodeLogoToEscPos = (logoUrl, maxWidthPx = 224) =>
  new Promise((resolve) => {
    const raw = String(logoUrl || '').trim()
    const lower = raw.toLowerCase()
    const valid =
      lower.startsWith('data:image/') || lower.startsWith('https://') || lower.startsWith('http://')
    if (!valid) return resolve([])

    const img = new Image()
    if (!lower.startsWith('data:')) {
      img.crossOrigin = 'anonymous'
    }

    const timer = setTimeout(() => resolve([]), 3000)

    img.onload = () => {
      clearTimeout(timer)
      try {
        const safeWidth = Math.floor(maxWidthPx / 8) * 8
        const ratio = img.naturalWidth > 0 ? img.naturalHeight / img.naturalWidth : 1
        const drawWidth = safeWidth
        const drawHeight = Math.min(160, Math.max(16, Math.round(drawWidth * ratio)))

        const canvas = document.createElement('canvas')
        canvas.width = drawWidth
        canvas.height = drawHeight
        const ctx = canvas.getContext('2d')
        if (!ctx) return resolve([])

        // Isi latar putih agar logo PNG transparan tidak tercetak hitam pekat
        ctx.fillStyle = '#FFFFFF'
        ctx.fillRect(0, 0, drawWidth, drawHeight)
        ctx.drawImage(img, 0, 0, drawWidth, drawHeight)

        const { data } = ctx.getImageData(0, 0, drawWidth, drawHeight)
        const widthBytes = drawWidth / 8
        const header = [
          0x1d, 0x76, 0x30, 0x00,
          widthBytes & 0xff, (widthBytes >> 8) & 0xff,
          drawHeight & 0xff, (drawHeight >> 8) & 0xff
        ]
        const raster = []
        for (let y = 0; y < drawHeight; y++) {
          for (let bx = 0; bx < widthBytes; bx++) {
            let byte = 0
            for (let bit = 0; bit < 8; bit++) {
              const x = bx * 8 + bit
              const idx = (y * drawWidth + x) * 4
              const r = data[idx]
              const g = data[idx + 1]
              const b = data[idx + 2]
              const a = data[idx + 3]
              const lum = a < 128 ? 255 : 0.299 * r + 0.587 * g + 0.114 * b
              if (lum < 140) byte |= 1 << (7 - bit)
            }
            raster.push(byte)
          }
        }
        resolve([...header, ...raster, 0x0a])
      } catch {
        // Jika gambar diblokir CORS, tetap lanjut cetak struk tanpa logo
        resolve([])
      }
    }

    img.onerror = () => {
      clearTimeout(timer)
      resolve([])
    }

    img.src = raw
  })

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
  const chunkSize = 512
  try {
    for (let offset = 0; offset < u8.length; offset += chunkSize) {
      const slice = u8.subarray(offset, offset + chunkSize)
      const ab = slice.buffer.slice(slice.byteOffset, slice.byteOffset + slice.byteLength)
      await btCall((ok, err) => window.bluetoothSerial.write(ab, ok, err))
      await delay(25)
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

  // Center align + Logo
  bytes.push(0x1b, 0x61, 0x01)
  if (pengaturanToko?.tampilkan_logo_struk !== false && pengaturanToko?.logo_url) {
    const logoBytes = await encodeLogoToEscPos(pengaturanToko.logo_url, is80mm ? 320 : 224)
    if (logoBytes.length > 0) bytes.push(...logoBytes)
  }

  // Nama Toko (Bold + Tinggi ganda jika muat)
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
  const tgl = new Date(trx.tanggal || Date.now()).toLocaleString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
  bytes.push(...textToBytes(`Tgl  : ${tgl}\n`))
  bytes.push(...textToBytes(`Kasir: ${trx.petugas || 'Kasir'}\n`))
  bytes.push(...textToBytes(`Plg  : ${trx.pelanggan || 'Umum'}\n`))
  if (trx.jenis_penjualan && trx.jenis_penjualan !== 'Eceran') {
    bytes.push(0x1b, 0x45, 0x01)
    bytes.push(...textToBytes(`Jenis: ${String(trx.jenis_penjualan).toUpperCase()}\n`))
    bytes.push(0x1b, 0x45, 0x00)
  }
  bytes.push(...textToBytes(divider))

  // Daftar barang
  ;(trx.items || []).forEach((item) => {
    wrapText(item.nama || '-', lineWidth).forEach((ln) => {
      bytes.push(...textToBytes(ln + '\n'))
    })
    const qtyNum = Number(String(item.qty ?? 0).replace(',', '.')) || 0
    const jualNum = Number(item.jual) || 0
    const kiri = `${String(item.qty ?? 0).replace('.', ',')} x ${formatRupiah(jualNum)}`
    const kanan = formatRupiah(Math.round(qtyNum * jualNum))
    bytes.push(...textToBytes(formatPairLine(kiri, kanan, lineWidth) + '\n'))
  })

  // Total & metode pembayaran
  const omset = Number(trx.omset) || 0
  const diskon = Number(trx.diskon) || 0
  const subtotal = omset + diskon
  bytes.push(...textToBytes(divider))
  bytes.push(...textToBytes(formatPairLine('Subtotal:', formatRupiah(subtotal), lineWidth) + '\n'))
  if (diskon > 0) {
    bytes.push(
      ...textToBytes(
        formatPairLine(`Diskon (${Number(trx.diskon_persen) || 0}%):`, `-${formatRupiah(diskon)}`, lineWidth) + '\n'
      )
    )
  }
  bytes.push(...textToBytes(divider))
  bytes.push(0x1b, 0x45, 0x01)
  bytes.push(...textToBytes(formatPairLine('TOTAL:', formatRupiah(omset), lineWidth) + '\n'))
  bytes.push(0x1b, 0x45, 0x00)

  if (trx.metode === 'Campuran') {
    bytes.push(...textToBytes(formatPairLine('Tunai:', formatRupiah(trx.omset_tunai), lineWidth) + '\n'))
    const nonTunaiNom = trx.omset_non_tunai || trx.omset_qris || trx.omset_transfer || 0
    bytes.push(
      ...textToBytes(
        formatPairLine(`${trx.metode_non_tunai || 'Non-Tunai'}:`, formatRupiah(nonTunaiNom), lineWidth) + '\n'
      )
    )
  } else {
    bytes.push(...textToBytes(formatPairLine('Metode:', trx.metode || 'Tunai', lineWidth) + '\n'))
  }

  // Footer
  bytes.push(0x1b, 0x61, 0x01)
  if (isCetakUlang) {
    bytes.push(...textToBytes('\n*Cetak Ulang Arsip Laporan\n'))
  }
  bytes.push(...textToBytes(divider))
  bytes.push(...textToBytes('Terima Kasih\n'))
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
  const dummyTrx = {
    tanggal: new Date().toISOString(),
    petugas: 'Tes Printer',
    pelanggan: 'Umum',
    items: [{ nama: 'Tes Cetak Thermal Bluetooth', qty: 1, jual: 0 }],
    omset: 0,
    diskon: 0,
    metode: 'Tunai'
  }
  await printStrukBluetooth(dummyTrx, pengaturanToko, { isCetakUlang: false })
}
import { collection, getDocs } from 'firebase/firestore'
import * as XLSX from 'xlsx'
import { saveAs } from 'file-saver'
import { db } from '../firebase'

const MAX_CELL_CHARS = 32700 // Batas aman Excel (maksimal asli 32.767 karakter/sel)

// Tambahkan nama koleksi lain di sini bila ada modul tambahan (misal: kanvas, investor, bagi_hasil)
export const KOLEKSI_BACKUP = [
  { nama: 'pengaturan', sheet: 'pengaturan' },
  { nama: 'status_laci', sheet: 'status_laci' },
  { nama: 'users', sheet: 'users', sembunyikanSensitif: true },
  { nama: 'karyawan', sheet: 'karyawan' },
  { nama: 'produk', sheet: 'produk' },
  { nama: 'pelanggan', sheet: 'pelanggan' },
  { nama: 'transaksi', sheet: 'transaksi', ekstrakItemsKe: 'transaksi_items' },
  { nama: 'pengeluaran', sheet: 'pengeluaran' },
  { nama: 'laporan_shift', sheet: 'laporan_shift' },
  { nama: 'absensi', sheet: 'absensi' },
  { nama: 'log_aktivitas', sheet: 'log_aktivitas', isLog: true },
  { nama: 'tarikan_laba', sheet: 'tarikan_laba' }
]

const SENSITIVE_KEYS = new Set([
  'password',
  'pin',
  'sandi',
  'pass',
  'passwd',
  'passwordhash',
  'password_hash',
  'secret',
  'token'
])

const bersihkanNamaSheet = (rawName, usedNames) => {
  let clean = String(rawName || 'sheet')
    .replace(/[:\\/?*[\]]/g, '_')
    .trim()
    .slice(0, 31) || 'sheet'

  let finalName = clean
  let counter = 2
  while (usedNames.has(finalName)) {
    const suffix = `_${counter}`
    finalName = `${clean.slice(0, 31 - suffix.length)}${suffix}`
    counter += 1
  }
  usedNames.add(finalName)
  return finalName
}

const konversiTimestamp = (val) => {
  if (val === null || val === undefined) return val
  if (typeof val === 'object' && typeof val.toDate === 'function') {
    return val.toDate().toISOString()
  }
  if (val instanceof Date) return val.toISOString()
  if (Array.isArray(val)) return val.map(konversiTimestamp)
  if (typeof val === 'object') {
    const hasil = {}
    for (const [k, v] of Object.entries(val)) {
      hasil[k] = konversiTimestamp(v)
    }
    return hasil
  }
  return val
}

const normalisasiNilaiSel = (val, key, koleksiNama, docId, warnings) => {
  if (val === null || val === undefined) return ''

  const normalized = konversiTimestamp(val)

  if (typeof normalized === 'number' || typeof normalized === 'boolean') {
    return normalized
  }

  let str = typeof normalized === 'string'
    ? normalized
    : JSON.stringify(normalized)

  if (str.length > MAX_CELL_CHARS) {
    if (str.startsWith('data:image/')) {
      const kb = Math.round(str.length / 1024)
      warnings.push(`${koleksiNama}/${docId} (${key}): data gambar Base64 (${kb} KB) melebihi batas sel Excel, disimpan sebagai penanda teks.`)
      return `[GAMBAR_BASE64_${kb}_KB_DISIMPAN_DI_FIRESTORE]`
    }
    warnings.push(`${koleksiNama}/${docId} (${key}): teks dipotong karena melebihi batas 32.767 karakter/sel Excel.`)
    return `${str.slice(0, MAX_CELL_CHARS - 45)} ...[DIPOTONG: batas sel Excel]`
  }

  return str
}

const hitungLebarKolom = (rows) => {
  if (!rows.length) return [{ wch: 28 }]
  const sample = rows.slice(0, 100)
  const keys = Object.keys(sample[0])
  return keys.map((key) => {
    let maxLen = key.length
    for (const row of sample) {
      const valLen = String(row[key] ?? '').length
      if (valLen > maxLen) maxLen = valLen
    }
    return { wch: Math.min(45, Math.max(12, maxLen + 2)) }
  })
}

const buatSheetDariRows = (rows) => {
  const dataSheet = rows.length > 0 ? rows : [{ keterangan: '(Kosong - 0 dokumen)' }]
  const ws = XLSX.utils.json_to_sheet(dataSheet)
  ws['!cols'] = hitungLebarKolom(dataSheet)
  return ws
}

export const bisaShareFileBackup = (file) => {
  try {
    return Boolean(
      file &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    )
  } catch {
    return false
  }
}

export const unduhBlobBackup = (blob, filename) => {
  try {
    saveAs(blob, filename)
    return true
  } catch {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1500)
    return true
  }
}

export const formatNamaFileBackup = (namaToko = 'Menara Wangi') => {
  const now = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  const tgl = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const jam = `${pad(now.getHours())}-${pad(now.getMinutes())}`
  const slug = String(namaToko || 'Menara_Wangi')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Menara_Wangi'
  return `Backup_${slug}_${tgl}_${jam}.xlsx`
}

export const backupDatabaseExcel = async ({
  namaToko = 'Menara Wangi',
  petugas = 'Owner',
  includeLogs = false,
  onProgress = () => {}
} = {}) => {
  const daftarTarget = KOLEKSI_BACKUP.filter((k) => includeLogs || !k.isLog)
  const wb = XLSX.utils.book_new()
  const usedNames = new Set()

  const stats = []
  const warnings = []
  const transaksiItemsRows = []
  let totalDocs = 0

  const ringkasanRows = []
  const sheetQueue = []

  const namaSheetRingkasan = bersihkanNamaSheet('ringkasan_backup', usedNames)

  for (let i = 0; i < daftarTarget.length; i++) {
    const target = daftarTarget[i]
    onProgress(`Membaca koleksi "${target.nama}" (${i + 1}/${daftarTarget.length})...`)

    try {
      const snap = await getDocs(collection(db, target.nama))
      const rows = []

      snap.forEach((docSnap) => {
        const rawData = docSnap.data() || {}
        const row = { doc_id: docSnap.id }

        if (target.ekstrakItemsKe && Array.isArray(rawData.items)) {
          rawData.items.forEach((item, idx) => {
            const qtyNum = Number(item?.qty) || 0
            const jualNum = Number(item?.jual) || 0
            const satuan = item?.isSegel
              ? 'btl_segel'
              : (item?.satuan_label || (item?.kategori === 'Botol' ? 'pcs' : 'ml'))

            transaksiItemsRows.push({
              transaksi_id: docSnap.id,
              tanggal: konversiTimestamp(rawData.tanggal) || '',
              petugas: rawData.petugas || '',
              sumber: rawData.sumber || '',
              jenis_penjualan: rawData.jenis_penjualan || 'Eceran',
              pelanggan: rawData.pelanggan || 'Umum',
              item_no: idx + 1,
              produk_id: item?.real_id || item?.id || '',
              nama: item?.nama || '',
              kategori: item?.kategori || '',
              qty: qtyNum,
              satuan,
              qty_pcs: Number(item?.qty_pcs) || qtyNum,
              harga_jual: jualNum,
              harga_modal: Number(item?.modal) || 0,
              subtotal: Math.round(jualNum * qtyNum),
              tier_label: item?.tier_label || '',
              is_segel: Boolean(item?.isSegel)
            })
          })
          row.jumlah_item = rawData.items.length
        }

        for (const [key, val] of Object.entries(rawData)) {
          if (key === 'doc_id') continue
          if (target.sembunyikanSensitif && SENSITIVE_KEYS.has(key.toLowerCase())) {
            continue
          }
          const colKey = target.ekstrakItemsKe && key === 'items' ? 'items_json' : key
          row[colKey] = normalisasiNilaiSel(val, key, target.nama, docSnap.id, warnings)
        }

        rows.push(row)
      })

      totalDocs += rows.length
      stats.push({ nama: target.nama, jumlah: rows.length, status: 'OK' })
      ringkasanRows.push({
        koleksi: target.nama,
        nama_sheet: target.sheet,
        jumlah_dokumen: rows.length,
        status: 'OK',
        catatan: target.sembunyikanSensitif
          ? 'Field sensitif (password/pin/token) sengaja tidak diekspor.'
          : (target.ekstrakItemsKe ? `Rincian barang diekstrak ke sheet "${target.ekstrakItemsKe}".` : '')
      })

      sheetQueue.push({
        name: bersihkanNamaSheet(target.sheet, usedNames),
        rows
      })

      if (target.ekstrakItemsKe) {
        const sheetItemsName = bersihkanNamaSheet(target.ekstrakItemsKe, usedNames)
        sheetQueue.push({
          name: sheetItemsName,
          rows: transaksiItemsRows
        })
        ringkasanRows.push({
          koleksi: `${target.nama}.items (turunan)`,
          nama_sheet: sheetItemsName,
          jumlah_dokumen: transaksiItemsRows.length,
          status: 'OK',
          catatan: 'Rincian per baris item agar aman dari batas sel Excel & mudah difilter.'
        })
      }
    } catch (err) {
      const pesanError = err?.message || 'Gagal dibaca'
      warnings.push(`Koleksi "${target.nama}" dilewati: ${pesanError}`)
      stats.push({ nama: target.nama, jumlah: 0, status: 'Gagal', error: pesanError })
      ringkasanRows.push({
        koleksi: target.nama,
        nama_sheet: '-',
        jumlah_dokumen: 0,
        status: 'Gagal',
        catatan: pesanError
      })
    }
  }

  onProgress('Menyusun file Excel (.xlsx)...')

  const waktuBackup = new Date().toISOString()
  const headerRingkasan = [
    {
      koleksi: 'META_BACKUP',
      nama_sheet: `${namaToko}`,
      jumlah_dokumen: totalDocs,
      status: 'SELESAI',
      catatan: `Waktu: ${new Date(waktuBackup).toLocaleString('id-ID')} | Oleh: ${petugas} | Log Aktivitas: ${includeLogs ? 'Disertakan' : 'Dikecualikan'}`
    },
    ...ringkasanRows
  ]

  XLSX.utils.book_append_sheet(wb, buatSheetDariRows(headerRingkasan), namaSheetRingkasan)
  sheetQueue.forEach(({ name, rows }) => {
    XLSX.utils.book_append_sheet(wb, buatSheetDariRows(rows), name)
  })

  const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
  const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  const blob = new Blob([buffer], { type: mime })
  const filename = formatNamaFileBackup(namaToko)
  const file = typeof File !== 'undefined'
    ? new File([blob], filename, { type: mime })
    : null

  return {
    blob,
    file,
    filename,
    stats,
    warnings,
    totalDocs,
    waktu: waktuBackup
  }
}
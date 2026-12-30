// src/utils/hitungNominalBibit.js

export const round2 = (num) => Number((Number(num) || 0).toFixed(2))

/**
 * Format angka rupiah untuk tampilan layar & struk HTML
 */
export function formatRupiah(angka) {
  const nilai = Math.round(Number(angka) || 0)
  const tanda = nilai < 0 ? '-' : ''
  return `${tanda}Rp ${Math.abs(nilai).toLocaleString('id-ID')}`
}

/**
 * Format angka desimal ml ala Indonesia (koma sebagai pemisah desimal)
 */
export function formatMl(nilai) {
  const angka = Number(nilai) || 0
  return angka.toLocaleString('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })
}

/**
 * Ekstrak kapasitas botol dari nama produk (sama dengan regex di POS.jsx)
 */
export function ekstrakKapasitasBotolMl(namaBotol) {
  const match = String(namaBotol || '').match(/(\d+)\s*ml/i)
  return match ? parseInt(match[1], 10) : 0
}

/**
 * Tentukan harga/ml & label tier Bibit mengikuti aturan persis di POS.jsx
 */
export function hitungHargaBibitByMode(produk, modeTransaksi = 'eceran') {
  const hargaEceran = Number(produk?.harga_eceran_asli ?? produk?.jual) || 0

  if (modeTransaksi === 'lusinan') {
    const hLusin = Number(produk?.harga_lusinan) || 0
    return {
      harga: hLusin > 0 ? hLusin : hargaEceran,
      labelTier: hLusin > 0 ? 'Lusinan' : 'Eceran'
    }
  }
  if (modeTransaksi === 'grosir_50') {
    const h50 = Number(produk?.harga_grosir_50) || 0
    return {
      harga: h50 > 0 ? h50 : hargaEceran,
      labelTier: h50 > 0 ? '50-100ml' : 'Eceran'
    }
  }
  if (modeTransaksi === 'grosir_250') {
    const h250 = Number(produk?.harga_grosir_250) || 0
    const h50 = Number(produk?.harga_grosir_50) || 0
    const h = h250 || h50 || hargaEceran
    return {
      harga: h,
      labelTier: h250 > 0 ? '250ml Up' : h50 > 0 ? '50-100ml' : 'Eceran'
    }
  }
  return { harga: hargaEceran, labelTier: 'Eceran' }
}

/**
 * Pembulatan volume ke step tertentu (0.5, 0.1, atau 'exact' 2 desimal)
 * modePembulatan: 'terdekat' | 'bawah'
 */
export function bulatkanVolume(rawVolume, roundingStep = 0.5, modePembulatan = 'terdekat') {
  if (!Number.isFinite(rawVolume) || rawVolume <= 0) return 0

  if (roundingStep === 'exact' || !roundingStep) {
    return round2(rawVolume)
  }

  const step = Number(roundingStep)
  if (!Number.isFinite(step) || step <= 0) return round2(rawVolume)

  const faktor = rawVolume / step
  const hasil =
    modePembulatan === 'bawah'
      ? Math.floor(faktor + 1e-9) * step
      : Math.round(faktor) * step

  return round2(hasil)
}

/**
 * Kalkulasi utama pembelian bibit parfum berdasarkan nominal (Rp -> ml)
 */
export function hitungBibitByNominal({
  nominalInput = 0,
  hargaPerMl = 0,
  modalPerMl = 0,
  stokTersediaMl = null,
  modeTransaksi = 'eceran',
  tierLabel = 'Eceran',
  danaOperasionalPerMl = 250,
  modeBotol = 'refill', // 'refill' | 'botol_terpisah' | 'include_botol'
  hargaBotol = 0,
  modalBotol = 0,
  kapasitasBotolMl = 0,
  roundingStep = 0.5,
  modePembulatan = 'terdekat',
  kunciNominal = true
}) {
  const nominal = Math.max(0, Math.round(Number(nominalInput) || 0))
  const hargaDasar = Math.max(0, Number(hargaPerMl) || 0)
  const hppBibitPerMl = Math.max(0, Number(modalPerMl) || 0)
  const biayaBotol = modeBotol === 'refill' ? 0 : Math.max(0, Math.round(Number(hargaBotol) || 0))
  const hppBotol = modeBotol === 'refill' ? 0 : Math.max(0, Math.round(Number(modalBotol) || 0))
  const kapasitas = Math.max(0, Number(kapasitasBotolMl) || 0)

  if (nominal <= 0) {
    return { valid: false, error: 'Masukkan nominal pembelian terlebih dahulu.' }
  }
  if (hargaDasar <= 0) {
    return { valid: false, error: 'Harga jual bibit per ml belum diatur (Rp 0).' }
  }

  const budgetBibit = modeBotol === 'include_botol' ? nominal - biayaBotol : nominal

  if (modeBotol === 'include_botol' && budgetBibit <= 0) {
    return {
      valid: false,
      error: `Nominal harus lebih besar dari harga botol (${formatRupiah(biayaBotol)}).`
    }
  }

  const rawVolume = budgetBibit / hargaDasar
  const volumeMl = bulatkanVolume(rawVolume, roundingStep, modePembulatan)

  if (volumeMl <= 0) {
    return {
      valid: false,
      error: 'Nominal terlalu kecil untuk ditakar pada pembulatan ini.'
    }
  }

  const subtotalBibitStandar = Math.round(volumeMl * hargaDasar)
  const subtotalBibitFinal = kunciNominal ? budgetBibit : subtotalBibitStandar
  const selisihPembulatan = subtotalBibitFinal - subtotalBibitStandar

  const totalBayar =
    modeBotol === 'botol_terpisah'
      ? subtotalBibitFinal + biayaBotol
      : modeBotol === 'include_botol'
        ? (kunciNominal ? nominal : subtotalBibitStandar + biayaBotol)
        : subtotalBibitFinal

  // Dana operasional hanya berlaku untuk mode Eceran
  const rateOperasional = modeTransaksi === 'eceran' ? Math.max(0, Number(danaOperasionalPerMl) || 0) : 0
  const danaOperasional = Math.round(volumeMl * rateOperasional)

  const modalBibitTotal = Math.round(volumeMl * hppBibitPerMl)
  const totalModal = modalBibitTotal + hppBotol
  const labaKotor = totalBayar - totalModal
  const labaBersih = labaKotor - danaOperasional

  const EPS = 1e-6
  const melebihiStok = stokTersediaMl !== null && volumeMl > Number(stokTersediaMl) + EPS
  const melebihiKapasitas = kapasitas > 0 && volumeMl > kapasitas + EPS

  let error = null
  if (melebihiStok) {
    error = `Stok bibit tidak mencukupi (tersedia ${formatMl(stokTersediaMl)} ml, butuh ${formatMl(volumeMl)} ml).`
  }

  const warning =
    !error && melebihiKapasitas
      ? `Volume bibit (${formatMl(volumeMl)} ml) melebihi kapasitas botol (${formatMl(kapasitas)} ml).`
      : null

  return {
    valid: !error,
    error,
    warning,
    melebihiStok,
    melebihiKapasitas,
    modeTransaksi,
    tierLabel,
    modeBotol,
    nominalInput: nominal,
    budgetBibit,
    hargaPerMl: hargaDasar,
    rawVolume: Number(rawVolume.toFixed(4)),
    volumeMl,
    hargaBotol: biayaBotol,
    modalBotol: hppBotol,
    subtotalBibitStandar,
    subtotalBibitFinal,
    selisihPembulatan,
    totalBayar,
    danaOperasional,
    modalBibitTotal,
    totalModal,
    labaKotor,
    labaBersih
  }
}

/**
 * Ambil subtotal bersih untuk 1 item keranjang (mendukung item normal & nominal)
 */
export function getSubtotalItemPOS(item) {
  if (item?.mode_input === 'nominal' && item?.subtotal_final !== undefined) {
    return Math.round(Number(item.subtotal_final) || 0)
  }
  const qty = parseFloat(String(item?.qty ?? 0).replace(',', '.')) || 0
  return Math.round((Number(item?.jual) || 0) * qty)
}

/**
 * Hitung ulang item nominal ketika mode transaksi berubah atau saat membuka Hold Bill
 */
export function hitungUlangItemNominal(item, produkMaster, modeTransaksi = 'eceran', danaOperasionalPerMl = 250) {
  if (!item || item.mode_input !== 'nominal') return item

  const master = produkMaster || item
  const sumberHarga = {
    ...master,
    harga_eceran_asli: Number(master.jual ?? item.harga_eceran_asli ?? item.jual) || 0
  }
  const infoHarga = hitungHargaBibitByMode(sumberHarga, modeTransaksi)
  const hasil = hitungBibitByNominal({
    nominalInput: Number(item.nominal_input) || getSubtotalItemPOS(item),
    hargaPerMl: infoHarga.harga,
    modalPerMl: Number(master.modal ?? item.modal) || 0,
    stokTersediaMl: null, // validasi stok ditangani di POS
    modeTransaksi,
    tierLabel: infoHarga.labelTier,
    danaOperasionalPerMl,
    modeBotol: item.mode_botol || 'refill',
    hargaBotol: Number(item.harga_botol_acuan) || 0,
    roundingStep: item.rounding_step ?? 0.5,
    kunciNominal: item.kunci_nominal !== false
  })

  if (!hasil.valid || typeof hasil.volumeMl !== 'number') {
    return {
      ...item,
      harga_eceran_asli: sumberHarga.harga_eceran_asli,
      modal: Number(master.modal ?? item.modal) || 0,
      stok_toko: round2(master.stok_toko ?? item.stok_toko)
    }
  }

  return {
    ...item,
    harga_eceran_asli: sumberHarga.harga_eceran_asli,
    jual: hasil.hargaPerMl,
    modal: Number(master.modal ?? item.modal) || 0,
    tier_label: infoHarga.labelTier,
    stok_toko: round2(master.stok_toko ?? item.stok_toko),
    qty: hasil.volumeMl,
    qty_pcs: hasil.volumeMl,
    budget_bibit: hasil.budgetBibit,
    subtotal_standar: hasil.subtotalBibitStandar,
    subtotal_final: hasil.subtotalBibitFinal,
    selisih_pembulatan: hasil.selisihPembulatan,
    raw_volume_ml: hasil.rawVolume
  }
}
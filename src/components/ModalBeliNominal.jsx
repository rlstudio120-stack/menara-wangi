// src/components/ModalBeliNominal.jsx
import { useState, useMemo, useEffect } from 'react'
import {
  round2,
  formatRupiah,
  formatMl,
  ekstrakKapasitasBotolMl,
  hitungHargaBibitByMode,
  hitungBibitByNominal,
  hitungVolumePenuhiBotol
} from '../utils/hitungNominalBibit'

const PILIHAN_NOMINAL_CEPAT = [10000, 15000, 20000, 25000, 30000, 50000, 75000, 100000]

const PILIHAN_PEMBULATAN = [
  { value: 0.5, label: '0,5 ml' },
  { value: 0.1, label: '0,1 ml' },
  { value: 'exact', label: 'Presisi' }
]

const formatRibuanInput = (angka) => {
  const raw = String(angka ?? '').replace(/\D/g, '')
  return raw ? parseInt(raw, 10).toLocaleString('id-ID') : ''
}

const parseDesimal = (val) => parseFloat(String(val ?? '').replace(',', '.')) || 0

const bersihkanInputDesimal = (val) => {
  let bersih = String(val ?? '').replace(/[^0-9.,]/g, '')
  const firstSep = bersih.search(/[.,]/)
  if (firstSep !== -1) {
    bersih = bersih.slice(0, firstSep + 1) + bersih.slice(firstSep + 1).replace(/[.,]/g, '')
  }
  return bersih
}

function ModalBeliNominal({
  produk,
  daftarBotol = [],
  daftarCampuran = [],
  modeTransaksi = 'eceran',
  danaOperasionalPerMl = 250,
  tampilkanDanaOperasional = false,
  stokSudahDiKeranjangMl = 0,
  botolDiKeranjangMap = {},
  campuranDiKeranjangMap = {},
  itemEdit = null,
  onClose,
  onConfirm
}) {
  const isEditing = Boolean(itemEdit)
  const isEditingNominal = Boolean(itemEdit && itemEdit.mode_input === 'nominal')

  const [nominalStr, setNominalStr] = useState('25000')
  const [includeBotol, setIncludeBotol] = useState(false)
  const [botolId, setBotolId] = useState('')
  const [tambahBotolKeKeranjang, setTambahBotolKeKeranjang] = useState(true)
  const [includeCampuran, setIncludeCampuran] = useState(false)
  const [campuranId, setCampuranId] = useState('')
  const [volumeCampuranStr, setVolumeCampuranStr] = useState('')
  const [tambahCampuranKeKeranjang, setTambahCampuranKeKeranjang] = useState(true)
  const [pesanPenuhiBotol, setPesanPenuhiBotol] = useState('')
  const [roundingStep, setRoundingStep] = useState(0.5)
  const [kunciNominal, setKunciNominal] = useState(true)

  const botolTersedia = useMemo(() => {
    return [...daftarBotol]
      .map(b => {
        const terpakai = Number(botolDiKeranjangMap[b.id]) || 0
        const sisaStok = Math.floor(round2(b.stok_toko) - terpakai)
        return { ...b, sisaStok }
      })
      .sort((a, b) => {
        const habisA = a.sisaStok <= 0
        const habisB = b.sisaStok <= 0
        if (habisA && !habisB) return 1
        if (!habisA && habisB) return -1
        return (Number(a.jual) || 0) - (Number(b.jual) || 0)
      })
  }, [daftarBotol, botolDiKeranjangMap])

  const campuranTersedia = useMemo(() => {
    return [...daftarCampuran]
      .map(c => {
        const terpakai = Number(campuranDiKeranjangMap[c.id]) || 0
        const sisaStok = Math.max(0, round2(round2(c.stok_toko) - terpakai))
        return { ...c, sisaStok }
      })
      .sort((a, b) => {
        const habisA = a.sisaStok <= 0
        const habisB = b.sisaStok <= 0
        if (habisA && !habisB) return 1
        if (!habisA && habisB) return -1
        return (Number(a.jual) || 0) - (Number(b.jual) || 0)
      })
  }, [daftarCampuran, campuranDiKeranjangMap])

  // Inisialisasi nilai saat modal dibuka / ganti produk
  useEffect(() => {
    if (!produk) return
    setPesanPenuhiBotol('')

    if (isEditingNominal) {
      setNominalStr(String(Math.round(Number(itemEdit.nominal_input) || Number(itemEdit.subtotal_final) || 25000)))
      const incBotolAwal = typeof itemEdit.include_botol === 'boolean'
        ? itemEdit.include_botol
        : itemEdit.mode_botol === 'include_botol'
      const incCampAwal = Boolean(itemEdit.include_campuran)
      setIncludeBotol(incBotolAwal)
      setIncludeCampuran(incCampAwal)
      setRoundingStep(itemEdit.rounding_step ?? 0.5)
      setKunciNominal(itemEdit.kunci_nominal !== false)
      setTambahBotolKeKeranjang(false)
      setTambahCampuranKeKeranjang(false)

      const matchBotol = itemEdit.nama_botol_acuan
        ? botolTersedia.find(b => b.nama === itemEdit.nama_botol_acuan)
        : null
      setBotolId(matchBotol ? matchBotol.id : (botolTersedia.find(b => b.sisaStok > 0)?.id || botolTersedia[0]?.id || ''))

      const matchCamp = itemEdit.nama_campuran_acuan
        ? campuranTersedia.find(c => c.nama === itemEdit.nama_campuran_acuan)
        : null
      setCampuranId(matchCamp ? matchCamp.id : (campuranTersedia.find(c => c.sisaStok > 0)?.id || campuranTersedia[0]?.id || ''))
      setVolumeCampuranStr(
        incCampAwal && Number(itemEdit.volume_campuran_acuan) > 0
          ? String(itemEdit.volume_campuran_acuan)
          : ''
      )
    } else if (isEditing) {
      const qtyLama = parseDesimal(itemEdit.qty)
      const perkiraanNominal = Math.round((Number(itemEdit.jual) || 0) * qtyLama)
      setNominalStr(String(perkiraanNominal > 0 ? perkiraanNominal : 25000))
      setIncludeBotol(false)
      setIncludeCampuran(false)
      setRoundingStep(0.5)
      setKunciNominal(true)
      setTambahBotolKeKeranjang(true)
      setTambahCampuranKeKeranjang(true)
      setBotolId(botolTersedia.find(b => b.sisaStok > 0)?.id || botolTersedia[0]?.id || '')
      setCampuranId(campuranTersedia.find(c => c.sisaStok > 0)?.id || campuranTersedia[0]?.id || '')
      setVolumeCampuranStr('')
    } else {
      setNominalStr('25000')
      setIncludeBotol(false)
      setIncludeCampuran(false)
      setRoundingStep(0.5)
      setKunciNominal(true)
      setTambahBotolKeKeranjang(true)
      setTambahCampuranKeKeranjang(true)
      setBotolId(botolTersedia.find(b => b.sisaStok > 0)?.id || botolTersedia[0]?.id || '')
      setCampuranId(campuranTersedia.find(c => c.sisaStok > 0)?.id || campuranTersedia[0]?.id || '')
      setVolumeCampuranStr('')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [produk?.id, itemEdit?.id])

  const infoHarga = useMemo(
    () => hitungHargaBibitByMode(produk, modeTransaksi),
    [produk, modeTransaksi]
  )

  const botolDipilih = useMemo(
    () => botolTersedia.find(b => b.id === botolId) || null,
    [botolTersedia, botolId]
  )

  const campuranDipilih = useMemo(
    () => campuranTersedia.find(c => c.id === campuranId) || null,
    [campuranTersedia, campuranId]
  )

  const stokTersediaMl = useMemo(
    () => Math.max(0, round2(round2(produk?.stok_toko) - round2(stokSudahDiKeranjangMl))),
    [produk?.stok_toko, stokSudahDiKeranjangMl]
  )

  const nominalInput = parseInt(String(nominalStr || '').replace(/\D/g, ''), 10) || 0
  const kapasitasBotol = (includeBotol && botolDipilih) ? ekstrakKapasitasBotolMl(botolDipilih.nama) : 0
  const volumeCampuranMl = includeCampuran ? round2(parseDesimal(volumeCampuranStr)) : 0
  const stokCampuranCek = (includeCampuran && tambahCampuranKeKeranjang && campuranDipilih)
    ? campuranDipilih.sisaStok
    : null

  const hasil = useMemo(
    () =>
      hitungBibitByNominal({
        nominalInput,
        hargaPerMl: infoHarga.harga,
        modalPerMl: Number(produk?.modal) || 0,
        stokTersediaMl,
        modeTransaksi,
        tierLabel: infoHarga.labelTier,
        danaOperasionalPerMl,
        includeBotol,
        hargaBotol: botolDipilih ? (Number(botolDipilih.jual) || 0) : 0,
        modalBotol: botolDipilih ? (Number(botolDipilih.modal) || 0) : 0,
        kapasitasBotolMl: kapasitasBotol,
        includeCampuran,
        volumeCampuranMl,
        hargaCampuranPerMl: campuranDipilih ? (Number(campuranDipilih.jual) || 0) : 0,
        modalCampuranPerMl: campuranDipilih ? (Number(campuranDipilih.modal) || 0) : 0,
        stokCampuranTersediaMl: stokCampuranCek,
        roundingStep,
        kunciNominal
      }),
    [
      nominalInput,
      infoHarga,
      produk?.modal,
      stokTersediaMl,
      modeTransaksi,
      danaOperasionalPerMl,
      includeBotol,
      botolDipilih,
      kapasitasBotol,
      includeCampuran,
      volumeCampuranMl,
      campuranDipilih,
      stokCampuranCek,
      roundingStep,
      kunciNominal
    ]
  )

  if (!produk) return null

  const botolBelumDipilih = includeBotol && !botolDipilih
  const botolTidakCukup = includeBotol && tambahBotolKeKeranjang && (!botolDipilih || botolDipilih.sisaStok < 1)
  const campuranBelumDipilih = includeCampuran && !campuranDipilih
  const campuranTidakCukup =
    includeCampuran &&
    tambahCampuranKeKeranjang &&
    (!campuranDipilih || volumeCampuranMl > campuranDipilih.sisaStok + 1e-6)
  const bisaSimpan =
    hasil.valid &&
    !botolBelumDipilih &&
    !botolTidakCukup &&
    !campuranBelumDipilih &&
    !campuranTidakCukup

  const handleToggleIncludeBotol = (checked) => {
    setIncludeBotol(checked)
    setPesanPenuhiBotol('')
    if (checked && !botolId && botolTersedia.length > 0) {
      setBotolId((botolTersedia.find(b => b.sisaStok > 0) || botolTersedia[0]).id)
    }
    if (checked && !isEditingNominal) {
      setTambahBotolKeKeranjang(true)
    }
  }

  const handleToggleIncludeCampuran = (checked) => {
    setIncludeCampuran(checked)
    setPesanPenuhiBotol('')
    if (checked && !campuranId && campuranTersedia.length > 0) {
      setCampuranId((campuranTersedia.find(c => c.sisaStok > 0) || campuranTersedia[0]).id)
    }
    if (checked && !isEditingNominal) {
      setTambahCampuranKeKeranjang(true)
    }
  }

  const handlePenuhiBotol = () => {
    const res = hitungVolumePenuhiBotol({
      nominalInput,
      hargaPerMl: infoHarga.harga,
      hargaBotol: botolDipilih ? (Number(botolDipilih.jual) || 0) : 0,
      kapasitasBotolMl: kapasitasBotol,
      hargaCampuranPerMl: campuranDipilih ? (Number(campuranDipilih.jual) || 0) : 0,
      roundingStep
    })
    if (!res.ok) {
      setPesanPenuhiBotol(res.error)
      return
    }
    setPesanPenuhiBotol('')
    setVolumeCampuranStr(String(res.volumeCampuranMl))
  }

  const handleSubmit = () => {
    if (!bisaSimpan || !onConfirm) return

    const itemBibit = {
      ...produk,
      id: isEditing ? itemEdit.id : `nom-${produk.id}-${Date.now()}`,
      real_id: produk.id,
      harga_eceran_asli: Number(produk.harga_eceran_asli ?? produk.jual) || 0,
      jual: hasil.hargaPerMl,
      modal: Number(produk.modal) || 0,
      tier_label: infoHarga.labelTier,
      stok_toko: round2(produk.stok_toko),
      qty: hasil.volumeMl,
      qty_pcs: hasil.volumeMl,
      mode_input: 'nominal',
      mode_botol: includeBotol ? 'include_botol' : 'refill',
      include_botol: includeBotol,
      include_campuran: includeCampuran,
      nominal_input: hasil.nominalInput,
      budget_bibit: hasil.budgetBibit,
      subtotal_standar: hasil.subtotalBibitStandar,
      subtotal_final: hasil.subtotalBibitFinal,
      selisih_pembulatan: hasil.selisihPembulatan,
      rounding_step: roundingStep,
      kunci_nominal: kunciNominal,
      harga_botol_acuan: hasil.hargaBotol,
      nama_botol_acuan: includeBotol ? (botolDipilih?.nama || '') : '',
      harga_campuran_acuan: hasil.biayaCampuran,
      harga_campuran_per_ml_acuan: hasil.hargaCampuranPerMl,
      volume_campuran_acuan: hasil.volumeCampuranMl,
      nama_campuran_acuan: includeCampuran ? (campuranDipilih?.nama || '') : '',
      raw_volume_ml: hasil.rawVolume
    }

    let itemBotol = null
    if (includeBotol && tambahBotolKeKeranjang && botolDipilih) {
      const hargaBotolPcs = Number(botolDipilih.jual) || 0
      const modalBotolPcs = Number(botolDipilih.modal) || 0
      itemBotol = {
        ...botolDipilih,
        real_id: botolDipilih.id,
        satuan_botol: 'ecer',
        satuan_label: 'pcs',
        qty_per_unit: 1,
        jual: hargaBotolPcs,
        modal: modalBotolPcs,
        harga_eceran_asli: hargaBotolPcs,
        modal_asli: modalBotolPcs,
        isi_per_dus: Number(botolDipilih.isi_per_dus) || 0,
        tier_label: 'Normal',
        stok_toko: round2(botolDipilih.stok_toko),
        qty: 1,
        qty_pcs: 1
      }
    }

    let itemCampuran = null
    if (includeCampuran && tambahCampuranKeKeranjang && campuranDipilih && hasil.volumeCampuranMl > 0) {
      const hargaCampPerMl = Number(campuranDipilih.jual) || 0
      const modalCampPerMl = Number(campuranDipilih.modal) || 0
      itemCampuran = {
        ...campuranDipilih,
        real_id: campuranDipilih.id,
        harga_eceran_asli: hargaCampPerMl,
        jual: hargaCampPerMl,
        modal: modalCampPerMl,
        tier_label: hargaCampPerMl === 0 ? 'Gratis' : 'Normal',
        stok_toko: round2(campuranDipilih.stok_toko),
        qty: hasil.volumeCampuranMl,
        qty_pcs: hasil.volumeCampuranMl
      }
    }

    onConfirm({
      itemBibit,
      itemBotol,
      itemCampuran,
      editItemId: isEditing ? itemEdit.id : null
    })
  }

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-2.5 sm:p-4">
      <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in duration-200 flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="bg-amber-600 p-4 flex justify-between items-center text-white shrink-0">
          <div className="min-w-0">
            <h3 className="font-black text-lg sm:text-xl leading-tight truncate">
              {isEditing ? 'Ubah Beli Nominal (Rp)' : 'Beli Parfum Nominal (Rp)'}
            </h3>
            <p className="text-sm font-bold text-amber-100 truncate mt-0.5">
              {produk.nama} • {formatRupiah(infoHarga.harga)}/ml ({infoHarga.labelTier})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="bg-black/20 hover:bg-black/40 rounded-full w-10 h-10 font-bold text-base shrink-0 ml-2"
          >
            X
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {/* Info Stok */}
          <div className="flex justify-between items-center gap-2 bg-amber-50 border border-amber-200 px-3.5 py-2.5 rounded-xl text-sm">
            <span className="font-bold text-amber-900">Sisa Stok Tersedia</span>
            <span className="font-black text-amber-800 text-right">
              {formatMl(stokTersediaMl)} ml
              {stokSudahDiKeranjangMl > 0 && (
                <span className="block sm:inline text-xs font-bold text-amber-600 sm:ml-1">
                  ({formatMl(stokSudahDiKeranjangMl)} ml di nota)
                </span>
              )}
            </span>
          </div>

          {/* Input Nominal */}
          <div className="space-y-2.5">
            <label className="block text-sm font-extrabold text-slate-700">
              Nominal Pembelian (Rp)
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-black text-slate-500">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                autoFocus
                onFocus={(e) => e.target.select()}
                value={formatRibuanInput(nominalStr)}
                onChange={(e) => {
                  setNominalStr(e.target.value.replace(/\D/g, ''))
                  setPesanPenuhiBotol('')
                }}
                placeholder="0"
                className="w-full bg-slate-50 border-2 border-amber-300 focus:border-amber-600 focus:ring-2 focus:ring-amber-200 py-3 pl-13 pr-4 rounded-xl font-black text-3xl sm:text-4xl text-slate-900 text-right outline-none shadow-inner"
              />
            </div>

            <div className="grid grid-cols-4 gap-2">
              {PILIHAN_NOMINAL_CEPAT.map((angka) => {
                const aktif = nominalInput === angka
                return (
                  <button
                    key={angka}
                    type="button"
                    onClick={() => {
                      setNominalStr(String(angka))
                      setPesanPenuhiBotol('')
                    }}
                    className={`py-2.5 rounded-xl text-sm font-black border transition-all active:scale-95 ${
                      aktif
                        ? 'bg-amber-600 text-white border-amber-700 shadow-sm'
                        : 'bg-slate-50 hover:bg-amber-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {angka / 1000}rb
                  </button>
                )
              })}
            </div>
          </div>

          {/* Termasuk dalam Harga (Botol / Campuran) */}
          <div className="space-y-2.5">
            <span className="block text-sm font-extrabold text-slate-700">
              Include dalam Nominal Ini
            </span>

            <div className="grid grid-cols-2 gap-2">
              <label
                className={`flex items-center gap-2.5 p-3 rounded-xl border-2 text-sm leading-tight font-black transition-all ${
                  botolTersedia.length === 0
                    ? 'opacity-40 cursor-not-allowed bg-slate-50 border-slate-200 text-slate-400'
                    : includeBotol
                      ? 'bg-amber-50 border-amber-600 text-amber-800 shadow-sm cursor-pointer'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={botolTersedia.length === 0}
                  checked={includeBotol}
                  onChange={(e) => handleToggleIncludeBotol(e.target.checked)}
                  className="h-5 w-5 rounded border-slate-300 text-amber-600 focus:ring-amber-500 shrink-0"
                />
                <span>Include Botol</span>
              </label>

              <label
                className={`flex items-center gap-2.5 p-3 rounded-xl border-2 text-sm leading-tight font-black transition-all ${
                  campuranTersedia.length === 0
                    ? 'opacity-40 cursor-not-allowed bg-slate-50 border-slate-200 text-slate-400'
                    : includeCampuran
                      ? 'bg-teal-50 border-teal-600 text-teal-800 shadow-sm cursor-pointer'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={campuranTersedia.length === 0}
                  checked={includeCampuran}
                  onChange={(e) => handleToggleIncludeCampuran(e.target.checked)}
                  className="h-5 w-5 rounded border-slate-300 text-teal-600 focus:ring-teal-500 shrink-0"
                />
                <span>Include Campuran</span>
              </label>
            </div>

            <p className="text-xs font-semibold text-slate-500 px-0.5 leading-snug">
              Kosongkan keduanya untuk refill. Botol terpisah bisa ditambah manual dari daftar produk.
            </p>

            {isEditingNominal && (includeBotol || includeCampuran) && (
              <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 px-3 py-2 rounded-lg leading-snug">
                Mode edit: centang ini hanya menghitung ulang budget bibit (item botol/campuran di nota bisa disesuaikan langsung).
              </p>
            )}

            {includeBotol && (
              <div className="space-y-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <select
                  value={botolId}
                  onChange={(e) => {
                    setBotolId(e.target.value)
                    setPesanPenuhiBotol('')
                  }}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-amber-500"
                >
                  {botolTersedia.map((b) => (
                    <option key={b.id} value={b.id} disabled={tambahBotolKeKeranjang && b.sisaStok < 1}>
                      {b.nama} — {formatRupiah(b.jual)} (Sisa: {b.sisaStok} pcs)
                    </option>
                  ))}
                </select>

                <label className="flex items-center gap-2.5 text-sm font-bold text-slate-700 cursor-pointer leading-snug">
                  <input
                    type="checkbox"
                    checked={tambahBotolKeKeranjang}
                    onChange={(e) => setTambahBotolKeKeranjang(e.target.checked)}
                    className="h-5 w-5 rounded border-slate-300 text-amber-600 focus:ring-amber-500 shrink-0"
                  />
                  <span>Tambahkan 1 pcs botol ini ke keranjang sekaligus</span>
                </label>

                {botolDipilih && kapasitasBotol === 0 && (
                  <p className="text-xs font-bold text-slate-500">
                    Catatan: kapasitas botol tidak terdeteksi dari nama produk.
                  </p>
                )}
              </div>
            )}

            {includeCampuran && (
              <div className="space-y-2.5 bg-teal-50/50 p-3 rounded-xl border border-teal-200">
                <select
                  value={campuranId}
                  onChange={(e) => {
                    setCampuranId(e.target.value)
                    setPesanPenuhiBotol('')
                  }}
                  className="w-full bg-white border border-teal-300 rounded-lg px-3 py-2.5 text-sm font-bold text-slate-800 outline-none focus:border-teal-500"
                >
                  {campuranTersedia.map((c) => (
                    <option key={c.id} value={c.id} disabled={tambahCampuranKeKeranjang && c.sisaStok <= 0}>
                      {c.nama} — {(Number(c.jual) || 0) === 0 ? 'GRATIS (Rp 0)' : `${formatRupiah(c.jual)}/ml`} (Sisa: {formatMl(c.sisaStok)} ml)
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={volumeCampuranStr}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        setVolumeCampuranStr(bersihkanInputDesimal(e.target.value))
                        setPesanPenuhiBotol('')
                      }}
                      placeholder="Volume (mis. 15)"
                      className="w-full bg-white border border-teal-300 rounded-lg pl-3.5 pr-11 py-2.5 text-base font-black text-slate-800 outline-none focus:border-teal-600"
                    />
                    <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-black text-teal-700">
                      ml
                    </span>
                  </div>

                  {includeBotol && kapasitasBotol > 0 && (
                    <button
                      type="button"
                      onClick={handlePenuhiBotol}
                      className="px-3.5 py-2.5 rounded-lg text-sm font-black bg-teal-600 hover:bg-teal-700 text-white shadow-sm shrink-0 active:scale-95 whitespace-nowrap"
                    >
                      ✨ Penuhi {kapasitasBotol} ml
                    </button>
                  )}
                </div>

                {pesanPenuhiBotol && (
                  <p className="text-xs font-bold text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-lg leading-snug">
                    {pesanPenuhiBotol}
                  </p>
                )}

                <label className="flex items-center gap-2.5 text-sm font-bold text-slate-700 cursor-pointer leading-snug">
                  <input
                    type="checkbox"
                    checked={tambahCampuranKeKeranjang}
                    onChange={(e) => setTambahCampuranKeKeranjang(e.target.checked)}
                    className="h-5 w-5 rounded border-slate-300 text-teal-600 focus:ring-teal-500 shrink-0"
                  />
                  <span>Tambahkan campuran ini ke keranjang (ikut potong stok)</span>
                </label>
              </div>
            )}
          </div>

          {/* Pembulatan & Kunci Nominal */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs sm:text-sm font-extrabold text-slate-600 mr-0.5">Bulatkan:</span>
              {PILIHAN_PEMBULATAN.map((opsi) => (
                <button
                  key={String(opsi.value)}
                  type="button"
                  onClick={() => {
                    setRoundingStep(opsi.value)
                    setPesanPenuhiBotol('')
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-black transition-all ${
                    roundingStep === opsi.value
                      ? 'bg-slate-800 text-white shadow-sm'
                      : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {opsi.label}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-2 text-sm font-extrabold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={kunciNominal}
                onChange={(e) => setKunciNominal(e.target.checked)}
                className="h-5 w-5 rounded border-slate-300 text-amber-600 focus:ring-amber-500 shrink-0"
              />
              <span>Kunci nominal pas</span>
            </label>
          </div>

          {/* Pesan Error / Peringatan */}
          {hasil.error && (
            <div className="bg-red-50 border border-red-200 text-red-700 p-3.5 rounded-xl text-sm font-bold leading-snug">
              {hasil.error}
            </div>
          )}

          {botolTidakCukup && (
            <div className="bg-red-50 border border-red-200 text-red-700 p-3.5 rounded-xl text-sm font-bold leading-snug">
              Stok botol yang dipilih sudah habis (atau sudah terpakai di keranjang).
            </div>
          )}

          {campuranTidakCukup && !hasil.error && (
            <div className="bg-red-50 border border-red-200 text-red-700 p-3.5 rounded-xl text-sm font-bold leading-snug">
              Stok campuran yang dipilih tidak mencukupi (tersisa {formatMl(campuranDipilih?.sisaStok || 0)} ml).
            </div>
          )}

          {hasil.warning && (
            <div className="bg-amber-50 border border-amber-300 text-amber-800 p-3.5 rounded-xl text-sm font-bold leading-snug">
              {hasil.warning}
            </div>
          )}

          {/* Ringkasan Hasil Hitung */}
          {typeof hasil.volumeMl === 'number' && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2 text-sm">
              <div className="flex justify-between items-baseline gap-2">
                <span className="font-semibold text-slate-600">Takaran Bibit</span>
                <span className="font-black text-base text-slate-900 text-right">
                  {formatMl(hasil.volumeMl)} ml{' '}
                  <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                    (awal: {formatMl(hasil.rawVolume)} ml)
                  </span>
                </span>
              </div>

              {hasil.includeCampuran && (
                <div className="flex justify-between items-baseline gap-2">
                  <span className="font-semibold text-teal-700">
                    Campuran ({formatMl(hasil.volumeCampuranMl)} ml)
                  </span>
                  <span className="font-bold text-teal-800 text-right">
                    {hasil.biayaCampuran === 0 ? 'Gratis (Rp 0)' : formatRupiah(hasil.biayaCampuran)}
                  </span>
                </div>
              )}

              {hasil.includeCampuran && (
                <div className="flex justify-between items-baseline gap-2">
                  <span className="font-semibold text-slate-600">Total Cairan</span>
                  <span className="font-black text-slate-800 text-right">
                    {formatMl(hasil.totalCairanMl)} ml
                  </span>
                </div>
              )}

              <div className="flex justify-between items-baseline gap-2">
                <span className="font-semibold text-slate-600">Harga Bibit Standar</span>
                <span className="font-bold text-slate-800 text-right">
                  {formatRupiah(hasil.subtotalBibitStandar)}
                </span>
              </div>

              {hasil.selisihPembulatan !== 0 && (
                <div className="flex justify-between items-baseline gap-2">
                  <span className="font-semibold text-amber-700">Penyesuaian Pembulatan</span>
                  <span className="font-black text-amber-700 text-right">
                    {hasil.selisihPembulatan > 0 ? '+' : ''}
                    {formatRupiah(hasil.selisihPembulatan)}
                  </span>
                </div>
              )}

              {hasil.hargaBotol > 0 && (
                <div className="flex justify-between items-baseline gap-2">
                  <span className="font-semibold text-slate-600">Harga Botol (1 pcs)</span>
                  <span className="font-bold text-slate-800 text-right">
                    {formatRupiah(hasil.hargaBotol)}
                  </span>
                </div>
              )}

              {tampilkanDanaOperasional && modeTransaksi === 'eceran' && (
                <div className="flex justify-between items-baseline gap-2">
                  <span className="font-semibold text-slate-500">
                    Dana Operasional ({formatRupiah(danaOperasionalPerMl)}/ml)
                  </span>
                  <span className="font-bold text-slate-600 text-right">
                    {formatRupiah(hasil.danaOperasional)}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center pt-2.5 border-t border-slate-300">
                <span className="font-extrabold text-slate-700 uppercase text-sm sm:text-base">
                  Total Item Ini
                </span>
                <span className="font-black text-2xl text-indigo-700">
                  {formatRupiah(hasil.totalBayar)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Footer Tombol */}
        <div className="p-3.5 bg-white border-t border-slate-200 flex gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-[30%] py-3.5 rounded-xl font-bold text-sm bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!bisaSimpan}
            onClick={handleSubmit}
            className={`w-[70%] py-3.5 rounded-xl font-black text-base shadow-md transition-all active:scale-95 ${
              bisaSimpan
                ? 'bg-amber-600 hover:bg-amber-700 text-white'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed'
            }`}
          >
            {isEditing ? 'Simpan Perubahan' : '+ Masukkan ke Nota'}
            {bisaSimpan ? ` (${formatRupiah(hasil.totalBayar)})` : ''}
          </button>
        </div>
      </div>
    </div>
  )
}

export default ModalBeliNominal
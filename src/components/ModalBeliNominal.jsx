// src/components/ModalBeliNominal.jsx
import { useState, useMemo, useEffect } from 'react'
import {
  round2,
  formatRupiah,
  formatMl,
  ekstrakKapasitasBotolMl,
  hitungHargaBibitByMode,
  hitungBibitByNominal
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

function ModalBeliNominal({
  produk,
  daftarBotol = [],
  modeTransaksi = 'eceran',
  danaOperasionalPerMl = 250,
  stokSudahDiKeranjangMl = 0,
  botolDiKeranjangMap = {},
  itemEdit = null,
  onClose,
  onConfirm
}) {
  const isEditing = Boolean(itemEdit)
  const isEditingNominal = Boolean(itemEdit && itemEdit.mode_input === 'nominal')

  const [nominalStr, setNominalStr] = useState('25000')
  const [modeBotol, setModeBotol] = useState('refill')
  const [botolId, setBotolId] = useState('')
  const [tambahBotolKeKeranjang, setTambahBotolKeKeranjang] = useState(true)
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

  // Inisialisasi nilai saat modal dibuka / ganti produk
  useEffect(() => {
    if (!produk) return

    if (isEditingNominal) {
      setNominalStr(String(Math.round(Number(itemEdit.nominal_input) || Number(itemEdit.subtotal_final) || 25000)))
      setModeBotol(itemEdit.mode_botol || 'refill')
      setRoundingStep(itemEdit.rounding_step ?? 0.5)
      setKunciNominal(itemEdit.kunci_nominal !== false)
      setTambahBotolKeKeranjang(false)

      const matchBotol = itemEdit.nama_botol_acuan
        ? botolTersedia.find(b => b.nama === itemEdit.nama_botol_acuan)
        : null
      setBotolId(matchBotol ? matchBotol.id : (botolTersedia[0]?.id || ''))
    } else if (isEditing) {
      const qtyLama = parseFloat(String(itemEdit.qty ?? 0).replace(',', '.')) || 0
      const perkiraanNominal = Math.round((Number(itemEdit.jual) || 0) * qtyLama)
      setNominalStr(String(perkiraanNominal > 0 ? perkiraanNominal : 25000))
      setModeBotol('refill')
      setRoundingStep(0.5)
      setKunciNominal(true)
      setTambahBotolKeKeranjang(true)
      setBotolId(botolTersedia.find(b => b.sisaStok > 0)?.id || botolTersedia[0]?.id || '')
    } else {
      setNominalStr('25000')
      setModeBotol('refill')
      setRoundingStep(0.5)
      setKunciNominal(true)
      setTambahBotolKeKeranjang(true)
      setBotolId(botolTersedia.find(b => b.sisaStok > 0)?.id || botolTersedia[0]?.id || '')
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

  const stokTersediaMl = useMemo(
    () => Math.max(0, round2(round2(produk?.stok_toko) - round2(stokSudahDiKeranjangMl))),
    [produk?.stok_toko, stokSudahDiKeranjangMl]
  )

  const nominalInput = parseInt(String(nominalStr || '').replace(/\D/g, ''), 10) || 0
  const kapasitasBotol = botolDipilih ? ekstrakKapasitasBotolMl(botolDipilih.nama) : 0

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
        modeBotol,
        hargaBotol: botolDipilih ? (Number(botolDipilih.jual) || 0) : 0,
        modalBotol: botolDipilih ? (Number(botolDipilih.modal) || 0) : 0,
        kapasitasBotolMl: kapasitasBotol,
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
      modeBotol,
      botolDipilih,
      kapasitasBotol,
      roundingStep,
      kunciNominal
    ]
  )

  if (!produk) return null

  const butuhBotol = modeBotol !== 'refill'
  const botolTidakCukup = butuhBotol && tambahBotolKeKeranjang && (!botolDipilih || botolDipilih.sisaStok < 1)
  const botolBelumDipilih = butuhBotol && !botolDipilih
  const bisaSimpan = hasil.valid && !botolTidakCukup && !botolBelumDipilih

  const handlePilihModeBotol = (modeBaru) => {
    setModeBotol(modeBaru)
    if (modeBaru !== 'refill' && !botolId && botolTersedia.length > 0) {
      setBotolId((botolTersedia.find(b => b.sisaStok > 0) || botolTersedia[0]).id)
    }
    if (modeBaru !== 'refill' && !isEditingNominal) {
      setTambahBotolKeKeranjang(true)
    }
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
      mode_botol: modeBotol,
      nominal_input: hasil.nominalInput,
      budget_bibit: hasil.budgetBibit,
      subtotal_standar: hasil.subtotalBibitStandar,
      subtotal_final: hasil.subtotalBibitFinal,
      selisih_pembulatan: hasil.selisihPembulatan,
      rounding_step: roundingStep,
      kunci_nominal: kunciNominal,
      harga_botol_acuan: hasil.hargaBotol,
      nama_botol_acuan: butuhBotol ? (botolDipilih?.nama || '') : '',
      raw_volume_ml: hasil.rawVolume
    }

    let itemBotol = null
    if (butuhBotol && tambahBotolKeKeranjang && botolDipilih) {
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

    onConfirm({
      itemBibit,
      itemBotol,
      editItemId: isEditing ? itemEdit.id : null
    })
  }

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-3 sm:p-4">
      <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-amber-600 p-4 flex justify-between items-center text-white shrink-0">
          <div className="min-w-0">
            <h3 className="font-black text-base sm:text-lg leading-tight truncate">
              {isEditing ? 'Ubah Beli Nominal (Rp)' : 'Beli Parfum Nominal (Rp)'}
            </h3>
            <p className="text-[11px] font-bold text-amber-100 truncate mt-0.5">
              {produk.nama} • {formatRupiah(infoHarga.harga)}/ml ({infoHarga.labelTier})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold text-sm shrink-0 ml-2"
          >
            X
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {/* Info Stok */}
          <div className="flex justify-between items-center bg-amber-50 border border-amber-200 px-3 py-2 rounded-xl text-xs">
            <span className="font-bold text-amber-900">Sisa Stok Tersedia</span>
            <span className="font-black text-amber-800">
              {formatMl(stokTersediaMl)} ml
              {stokSudahDiKeranjangMl > 0 && (
                <span className="text-[10px] font-bold text-amber-600 ml-1">
                  ({formatMl(stokSudahDiKeranjangMl)} ml di nota)
                </span>
              )}
            </span>
          </div>

          {/* Input Nominal */}
          <div className="space-y-2">
            <label className="block text-xs font-extrabold text-slate-600">
              Nominal Pembelian (Rp)
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-base font-black text-slate-400">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                autoFocus
                onFocus={(e) => e.target.select()}
                value={formatRibuanInput(nominalStr)}
                onChange={(e) => setNominalStr(e.target.value.replace(/\D/g, ''))}
                placeholder="0"
                className="w-full bg-slate-50 border-2 border-amber-300 focus:border-amber-600 focus:ring-2 focus:ring-amber-200 py-3 pl-12 pr-4 rounded-xl font-black text-2xl sm:text-3xl text-slate-900 text-right outline-none shadow-inner"
              />
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {PILIHAN_NOMINAL_CEPAT.map((angka) => {
                const aktif = nominalInput === angka
                return (
                  <button
                    key={angka}
                    type="button"
                    onClick={() => setNominalStr(String(angka))}
                    className={`py-2 rounded-lg text-xs font-black border transition-all active:scale-95 ${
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

          {/* Aturan Botol */}
          <div className="space-y-2">
            <span className="block text-xs font-extrabold text-slate-600">
              Aturan Harga Botol
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'refill', label: 'Refill' },
                { id: 'botol_terpisah', label: 'Botol Pisah' },
                { id: 'include_botol', label: 'Include Botol' }
              ].map((opsi) => {
                const aktif = modeBotol === opsi.id
                const nonaktif = opsi.id !== 'refill' && botolTersedia.length === 0
                return (
                  <button
                    key={opsi.id}
                    type="button"
                    disabled={nonaktif}
                    onClick={() => handlePilihModeBotol(opsi.id)}
                    className={`py-2 px-2 rounded-xl text-[11px] font-black border-2 transition-all active:scale-95 ${
                      aktif
                        ? 'bg-amber-50 border-amber-600 text-amber-800 shadow-sm'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    } ${nonaktif ? 'opacity-40 cursor-not-allowed' : ''}`}
                  >
                    {opsi.label}
                  </button>
                )
              })}
            </div>

            {butuhBotol && (
              <div className="space-y-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <select
                  value={botolId}
                  onChange={(e) => setBotolId(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-amber-500"
                >
                  {botolTersedia.map((b) => (
                    <option key={b.id} value={b.id} disabled={tambahBotolKeKeranjang && b.sisaStok < 1}>
                      {b.nama} — {formatRupiah(b.jual)} (Sisa: {b.sisaStok} pcs)
                    </option>
                  ))}
                </select>

                <label className="flex items-center gap-2 text-[11px] font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tambahBotolKeKeranjang}
                    onChange={(e) => setTambahBotolKeKeranjang(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                  />
                  Tambahkan 1 pcs botol ini ke keranjang sekaligus
                </label>

                {butuhBotol && botolDipilih && kapasitasBotol === 0 && (
                  <p className="text-[10px] font-bold text-slate-500">
                    Catatan: kapasitas botol tidak terdeteksi dari nama produk.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Pembulatan & Kunci Nominal */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-extrabold text-slate-500 mr-1">Bulatkan:</span>
              {PILIHAN_PEMBULATAN.map((opsi) => (
                <button
                  key={String(opsi.value)}
                  type="button"
                  onClick={() => setRoundingStep(opsi.value)}
                  className={`px-2 py-1 rounded-md text-[10px] font-black transition-all ${
                    roundingStep === opsi.value
                      ? 'bg-slate-800 text-white shadow-sm'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {opsi.label}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-1.5 text-[11px] font-extrabold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={kunciNominal}
                onChange={(e) => setKunciNominal(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
              />
              Kunci nominal pas
            </label>
          </div>

          {/* Pesan Error / Peringatan */}
          {hasil.error && (
            <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-xl text-xs font-bold">
              {hasil.error}
            </div>
          )}

          {botolTidakCukup && (
            <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-xl text-xs font-bold">
              Stok botol yang dipilih sudah habis (atau sudah terpakai di keranjang).
            </div>
          )}

          {hasil.warning && (
            <div className="bg-amber-50 border border-amber-300 text-amber-800 p-3 rounded-xl text-xs font-bold">
              {hasil.warning}
            </div>
          )}

          {/* Ringkasan Hasil Hitung */}
          {typeof hasil.volumeMl === 'number' && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="font-semibold text-slate-600">Takaran Bibit</span>
                <span className="font-black text-slate-900">
                  {formatMl(hasil.volumeMl)} ml{' '}
                  <span className="font-semibold text-slate-400">
                    (awal: {formatMl(hasil.rawVolume)} ml)
                  </span>
                </span>
              </div>

              <div className="flex justify-between">
                <span className="font-semibold text-slate-600">Harga Bibit Standar</span>
                <span className="font-bold text-slate-800">
                  {formatRupiah(hasil.subtotalBibitStandar)}
                </span>
              </div>

              {hasil.selisihPembulatan !== 0 && (
                <div className="flex justify-between">
                  <span className="font-semibold text-amber-700">Penyesuaian Pembulatan</span>
                  <span className="font-black text-amber-700">
                    {hasil.selisihPembulatan > 0 ? '+' : ''}
                    {formatRupiah(hasil.selisihPembulatan)}
                  </span>
                </div>
              )}

              {hasil.hargaBotol > 0 && (
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-600">Harga Botol (1 pcs)</span>
                  <span className="font-bold text-slate-800">
                    {formatRupiah(hasil.hargaBotol)}
                  </span>
                </div>
              )}

              {modeTransaksi === 'eceran' && (
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-500">
                    Dana Operasional ({formatRupiah(danaOperasionalPerMl)}/ml)
                  </span>
                  <span className="font-bold text-slate-600">
                    {formatRupiah(hasil.danaOperasional)}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center pt-2 border-t border-slate-200">
                <span className="font-extrabold text-slate-700 uppercase">Total Item Ini</span>
                <span className="font-black text-lg text-indigo-700">
                  {formatRupiah(hasil.totalBayar)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Footer Tombol */}
        <div className="p-3 bg-white border-t border-slate-200 flex gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-1/3 py-3 rounded-xl font-bold text-xs bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={!bisaSimpan}
            onClick={handleSubmit}
            className={`w-2/3 py-3 rounded-xl font-black text-sm shadow-md transition-all active:scale-95 ${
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
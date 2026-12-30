// src/components/PanelInputNominal.jsx
import React, { useMemo, useState } from 'react';
import {
  formatMl,
  formatRupiah,
  hitungBibitByNominal,
} from '../utils/hitungNominalBibit';

const PILIHAN_NOMINAL_CEPAT = [10000, 15000, 20000, 25000, 50000, 100000];

const PILIHAN_PEMBULATAN = [
  { value: 0.5, label: '0,5 ml' },
  { value: 0.1, label: '0,1 ml' },
  { value: 'exact', label: 'Presisi' },
];

export default function PanelInputNominal({
  produk, // { id, nama, hargaEceran, hargaTier, hppPerMl, stokMl }
  botolTerpilih = null, // { id, nama, kapasitasMl, hargaEceran } | null
  defaultModeBotol = 'refill',
  defaultRoundingStep = 0.5,
  defaultKunciNominal = true,
  cekGrosirOtomatis = false,
  onTambahKeranjang,
}) {
  const [nominalStr, setNominalStr] = useState('25000');
  const [modeBotol, setModeBotol] = useState(
    botolTerpilih ? defaultModeBotol : 'refill'
  );
  const [roundingStep, setRoundingStep] = useState(defaultRoundingStep);
  const [kunciNominal, setKunciNominal] = useState(defaultKunciNominal);

  const nominalInput = Number(nominalStr.replace(/[^\d]/g, '')) || 0;

  const hasil = useMemo(
    () =>
      hitungBibitByNominal({
        nominalInput,
        hargaPerMl: produk?.hargaEceran || 0,
        hargaTier: produk?.hargaTier || null,
        hppPerMl: produk?.hppPerMl || 0,
        stokBibitMl: produk?.stokMl ?? null,
        modeBotol,
        hargaBotol: botolTerpilih?.hargaEceran || 0,
        kapasitasBotolMl: botolTerpilih?.kapasitasMl || 0,
        roundingStep,
        kunciNominal,
        cekGrosirOtomatis,
      }),
    [
      nominalInput,
      produk,
      botolTerpilih,
      modeBotol,
      roundingStep,
      kunciNominal,
      cekGrosirOtomatis,
    ]
  );

  const handleUbahNominal = (e) => {
    setNominalStr(e.target.value.replace(/[^\d]/g, ''));
  };

  const handleSubmit = () => {
    if (!hasil.valid || !onTambahKeranjang) return;

    onTambahKeranjang({
      produkId: produk.id,
      namaProduk: produk.nama,
      modeInput: 'nominal',
      modeBotol,
      botolId: modeBotol === 'refill' ? null : botolTerpilih?.id ?? null,
      namaBotol: modeBotol === 'refill' ? null : botolTerpilih?.nama ?? null,
      tierAktif: hasil.tierAktif,
      // Field volume (ml) & subtotal langsung kompatibel dengan sistem stok/laporan lama
      qtyMl: hasil.volumeMl,
      hargaPerMl: hasil.hargaPerMl,
      hargaBotol: hasil.hargaBotol,
      subtotalBibitStandar: hasil.subtotalBibitStandar,
      subtotalBibit: hasil.subtotalBibitFinal,
      selisihPembulatan: hasil.selisihPembulatan,
      total: hasil.totalBayar,
      danaOperasional: hasil.danaOperasional,
      hppBibit: hasil.hppBibit,
      labaKotorBibit: hasil.labaKotorBibit,
      nominalInput: hasil.nominalInput,
    });
  };

  const kapasitas = Number(botolTerpilih?.kapasitasMl || 0);

  return (
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      {/* Info Produk */}
      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-base font-semibold text-slate-800">
            {produk?.nama || 'Pilih Bibit Parfum'}
          </h3>
          <p className="text-xs text-slate-500">
            Harga dasar: {formatRupiah(produk?.hargaEceran || 0)} / ml
          </p>
        </div>
        {produk?.stokMl !== undefined && (
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
            Stok: {formatMl(produk.stokMl)} ml
          </span>
        )}
      </div>

      {/* Input Nominal */}
      <div className="space-y-2">
        <label className="block text-xs font-medium text-slate-600">
          Nominal Pembelian (Rp)
        </label>
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">
            Rp
          </span>
          <input
            type="text"
            inputMode="numeric"
            value={nominalInput ? nominalInput.toLocaleString('id-ID') : ''}
            onChange={handleUbahNominal}
            placeholder="0"
            className="w-full rounded-lg border border-slate-300 py-2.5 pl-10 pr-3 text-lg font-bold text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
          />
        </div>

        {/* Tombol Nominal Cepat */}
        <div className="flex flex-wrap gap-1.5">
          {PILIHAN_NOMINAL_CEPAT.map((angka) => {
            const aktif = nominalInput === angka;
            return (
              <button
                key={angka}
                type="button"
                onClick={() => setNominalStr(String(angka))}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition ${
                  aktif
                    ? 'border-amber-600 bg-amber-600 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {angka / 1000}rb
              </button>
            );
          })}
        </div>
      </div>

      {/* Mode Botol */}
      <div className="space-y-1.5">
        <span className="block text-xs font-medium text-slate-600">
          Aturan Harga Botol
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { id: 'refill', label: 'Refill' },
            { id: 'botol_terpisah', label: 'Botol Pisah', butuhBotol: true },
            { id: 'include_botol', label: 'Include Botol', butuhBotol: true },
          ].map((opsi) => {
            const nonaktif = opsi.butuhBotol && !botolTerpilih;
            const aktif = modeBotol === opsi.id;
            return (
              <button
                key={opsi.id}
                type="button"
                disabled={nonaktif}
                onClick={() => setModeBotol(opsi.id)}
                className={`rounded-lg border px-2 py-2 text-xs font-medium transition ${
                  aktif
                    ? 'border-amber-600 bg-amber-50 text-amber-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                } ${nonaktif ? 'cursor-not-allowed opacity-40' : ''}`}
              >
                {opsi.label}
              </button>
            );
          })}
        </div>
        {botolTerpilih ? (
          <p className="text-[11px] text-slate-500">
            Botol dipilih: <strong>{botolTerpilih.nama}</strong> (
            {formatMl(kapasitas)} ml • {formatRupiah(botolTerpilih.hargaEceran)})
          </p>
        ) : (
          <p className="text-[11px] text-slate-400">
            Pilih botol dulu di form kasir untuk mengaktifkan mode botol pisah / include.
          </p>
        )}
      </div>

      {/* Pembulatan & Kunci Nominal */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-2.5">
        <div className="flex items-center gap-1">
          <span className="mr-1 text-[11px] font-medium text-slate-600">
            Bulatkan:
          </span>
          {PILIHAN_PEMBULATAN.map((opsi) => (
            <button
              key={String(opsi.value)}
              type="button"
              onClick={() => setRoundingStep(opsi.value)}
              className={`rounded px-2 py-1 text-[11px] font-medium transition ${
                roundingStep === opsi.value
                  ? 'bg-slate-800 text-white'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'
              }`}
            >
              {opsi.label}
            </button>
          ))}
        </div>

        <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-700">
          <input
            type="checkbox"
            checked={kunciNominal}
            onChange={(e) => setKunciNominal(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
          />
          Kunci nominal pas
        </label>
      </div>

      {/* Preview Hasil / Error */}
      {hasil.error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
          {hasil.error}
        </div>
      )}

      {typeof hasil.volumeMl === 'number' && (
        <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-600">Takaran Bibit</span>
            <span className="font-bold text-slate-900">
              {formatMl(hasil.volumeMl)} ml{' '}
              <span className="font-normal text-slate-400">
                (awal: {formatMl(hasil.rawVolume)} ml)
              </span>
            </span>
          </div>

          <div className="flex justify-between">
            <span className="text-slate-600">Tier & Harga</span>
            <span className="font-medium text-slate-800">
              {hasil.tierAktif.toUpperCase()} • {formatRupiah(hasil.hargaPerMl)}/ml
            </span>
          </div>

          {kapasitas > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-600">Kapasitas Botol</span>
              <span
                className={`font-medium ${
                  hasil.melebihiKapasitas ? 'text-red-600' : 'text-emerald-700'
                }`}
              >
                {formatMl(hasil.volumeMl)} / {formatMl(kapasitas)} ml
              </span>
            </div>
          )}

          {hasil.hargaBotol > 0 && (
            <div className="flex justify-between">
              <span className="text-slate-600">Harga Botol</span>
              <span className="font-medium text-slate-800">
                {formatRupiah(hasil.hargaBotol)}
              </span>
            </div>
          )}

          {hasil.selisihPembulatan !== 0 && (
            <div className="flex justify-between">
              <span className="text-slate-600">Selisih Pembulatan</span>
              <span className="font-medium text-amber-700">
                {hasil.selisihPembulatan > 0 ? '+' : ''}
                {formatRupiah(hasil.selisihPembulatan)}
              </span>
            </div>
          )}

          <div className="flex justify-between">
            <span className="text-slate-600">Dana Operasional (Rp250/ml)</span>
            <span className="font-medium text-slate-700">
              {formatRupiah(hasil.danaOperasional)}
            </span>
          </div>

          <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
            <span>Total Bayar</span>
            <span>{formatRupiah(hasil.totalBayar)}</span>
          </div>
        </div>
      )}

      {/* Tombol Aksi */}
      <button
        type="button"
        disabled={!hasil.valid}
        onClick={handleSubmit}
        className={`w-full rounded-lg py-3 text-sm font-semibold transition ${
          hasil.valid
            ? 'bg-amber-600 text-white hover:bg-amber-700 active:scale-[0.99]'
            : 'cursor-not-allowed bg-slate-200 text-slate-400'
        }`}
      >
        + Tambah ke Keranjang ({hasil.valid ? formatRupiah(hasil.totalBayar) : '-'})
      </button>
    </div>
  );
}
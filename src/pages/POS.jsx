// src/pages/POS.jsx
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, setDoc, increment, writeBatch, runTransaction, query, where } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'
import ModalBeliNominal from '../components/ModalBeliNominal'
import PengaturanPrinter from '../components/PengaturanPrinter'
import {
  round2,
  formatRupiah,
  formatMl,
  hitungHargaBibitByMode,
  getSubtotalItemPOS,
  hitungUlangItemNominal
} from '../utils/hitungNominalBibit'
import {
  isPrinterNativeAvailable,
  getSavedPrinter,
  printStrukBluetooth
} from '../utils/thermalPrinter'

const HOLD_BILLS_STORAGE_KEY = 'menara_wangi_hold_bills_v1'
const SINGLE_BATCH_SAFE_LIMIT = 498 // Firestore max 500 writes/batch (2 slot dipakai laporan_shift + status_laci)
const CHUNK_SIZE = 450
const PENDING_SHIFT_BACKUP_KEY = 'menara_wangi_pending_tutup_shift_v1'

const loadHoldBillsFromStorage = () => {
  try {
    const raw = localStorage.getItem(HOLD_BILLS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch (err) {
    console.error('Gagal membaca hold bills dari localStorage:', err)
    return []
  }
}

const bersihkanMetaNominal = (item) => {
  const {
    mode_input: _mi,
    mode_botol: _mb,
    nominal_input: _ni,
    budget_bibit: _bb,
    subtotal_standar: _ss,
    subtotal_final: _sf,
    selisih_pembulatan: _sp,
    rounding_step: _rs,
    kunci_nominal: _kn,
    include_botol: _ib,
    include_campuran: _ic,
    rasio_bibit: _rb,
    rasio_campuran: _rc,
    harga_botol_acuan: _hba,
    nama_botol_acuan: _nba,
    harga_campuran_acuan: _hca,
    harga_campuran_per_ml_acuan: _hcpma,
    volume_campuran_acuan: _vca,
    nama_campuran_acuan: _nca,
    raw_volume_ml: _rvm,
    ...sisa
  } = item
  return sisa
}

function POS() {
  const navigate = useNavigate()
  const userNama = localStorage.getItem('userNama') || 'Kasir'

  // Ubah menjadi true jika suatu saat tombol cepat (+5ml, +10ml, dst.) ingin ditampilkan kembali
  const SHOW_PRESET_BUTTONS = false

  const [produkList, setProdukList] = useState([])
  const [pelangganList, setPelangganList] = useState([])

  const [transaksiList, setTransaksiList] = useState([])
  const [pengeluaranTokoList, setPengeluaranTokoList] = useState([])

  const [pengaturanToko, setPengaturanToko] = useState({
    nama_toko: 'Menara Wangi',
    info_struk: '',
    no_wa: '',
    logo_url: '',
    tampilkan_logo_struk: true,
    ukuran_kertas: '58mm',
    dana_operasional_per_ml: 250
  })
  const [pengaturanKasir, setPengaturanKasir] = useState({
    limit_stok_kritis_bibit: 10,
    limit_stok_kritis_botol: 10
  })

  const [pengaturanPoin, setPengaturanPoin] = useState({
    kelipatan_poin_rp: 10000
  })

  // MODE TRANSAKSI: 'eceran' | 'lusinan' | 'grosir_50' | 'grosir_250' | 'segel_500'
  const [modeTransaksi, setModeTransaksi] = useState('eceran')
  // MODE INPUT BIBIT: 'ml' | 'nominal'
  const [inputBibitMode, setInputBibitMode] = useState('ml')
  const [modalNominalState, setModalNominalState] = useState(null)

  const [kategoriAktif, setKategoriAktif] = useState('Semua')
  const [pencarianProduk, setPencarianProduk] = useState('')
  const [pencarianPelanggan, setPencarianPelanggan] = useState('')

  // DEFAULT TAMPILAN KIRI: MODEL LIST
  const [viewMode, setViewMode] = useState('list')

  const [keranjang, setKeranjang] = useState([])
  const [pelangganTerpilih, setPelangganTerpilih] = useState(null)
  const [pakaiPoin, setPakaiPoin] = useState(false)

  const [diskonPersen, setDiskonPersen] = useState('')

  const [holdBills, setHoldBills] = useState(() => loadHoldBillsFromStorage())

  const [showModalBayar, setShowModalBayar] = useState(false)
  const [showModalPelanggan, setShowModalPelanggan] = useState(false)
  const [showModalHold, setShowModalHold] = useState(false)
  const [showModalPrinter, setShowModalPrinter] = useState(false)
  const [savedPrinter, setSavedPrinter] = useState(() => (
    isPrinterNativeAvailable() ? getSavedPrinter() : null
  ))

  const [modeTambahPelanggan, setModeTambahPelanggan] = useState(false)
  const [formPelangganBaru, setFormPelangganBaru] = useState({ nomor_pelanggan: '', nama: '', no_hp: '', alamat: '' })
  const [menyimpanPelanggan, setMenyimpanPelanggan] = useState(false)

  const [showModalRiwayatShift, setShowModalRiwayatShift] = useState(false)

  const [metodeBayar, setMetodeBayar] = useState('Tunai')
  const [uangDiterima, setUangDiterima] = useState('')

  const [metodeCampuranNonTunai, setMetodeCampuranNonTunai] = useState('QRIS')
  const [nominalCampuranNonTunai, setNominalCampuranNonTunai] = useState('')

  const [sedangBayar, setSedangBayar] = useState(false)
  const [sedangTutupShift, setSedangTutupShift] = useState(false)

  const [mobileView, setMobileView] = useState('produk')
  const [statusLaci, setStatusLaci] = useState(null)
  const [modalLaciBaru, setModalLaciBaru] = useState('')

  const [showModalPengeluaranToko, setShowModalPengeluaranToko] = useState(false)
  const [formPengeluaranToko, setFormPengeluaranToko] = useState({ nominal: '', keterangan: '' })

  const [showModalShift, setShowModalShift] = useState(false)
  const [formTutupShift, setFormTutupShift] = useState({ setoran: '', sisaLaci: '' })

  const segarkanStatusPrinter = () => {
    if (isPrinterNativeAvailable()) {
      setSavedPrinter(getSavedPrinter())
    } else {
      setSavedPrinter(null)
    }
  }

  const bukaModalPrinter = () => {
    segarkanStatusPrinter()
    setShowModalPrinter(true)
  }

  const tutupModalPrinter = () => {
    setShowModalPrinter(false)
    segarkanStatusPrinter()
  }

  const formatRibuanHTML = (angka) => Math.round(Number(angka) || 0).toLocaleString('id-ID')
  const formatRibuan = (angka) => {
    if (angka === '' || angka === null || angka === undefined) return ''
    const raw = angka.toString().replace(/\D/g, '')
    return raw ? parseInt(raw, 10).toLocaleString('id-ID') : ''
  }
  const parseRibuan = (angkaString) => parseInt(String(angkaString ?? '').replace(/\D/g, ''), 10) || 0

  const parseQty = (qtyStr) => {
    if (qtyStr === '' || qtyStr === null || qtyStr === undefined) return 0
    return parseFloat(String(qtyStr).replace(',', '.')) || 0
  }

  const escapeHtml = (str) => String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

  // Hitung total stok produk non-segel yang sudah ada di keranjang (mendukung multi-baris ml + nominal / botol)
  const getStokTerpakaiDiKeranjang = (produkId, excludeItemId = null, list = keranjang) => {
    return round2(
      list
        .filter(item => !item.isSegel && (item.real_id || item.id) === produkId && item.id !== excludeItemId)
        .reduce((sum, item) => {
          const faktor = item.kategori === 'Botol' ? (Number(item.qty_per_unit) || 1) : 1
          return sum + parseQty(item.qty) * faktor
        }, 0)
    )
  }

  // Sinkronkan holdBills ke localStorage agar tidak hilang saat refresh
  useEffect(() => {
    try {
      localStorage.setItem(HOLD_BILLS_STORAGE_KEY, JSON.stringify(holdBills))
    } catch (err) {
      console.error('Gagal menyimpan hold bills ke localStorage:', err)
    }
  }, [holdBills])

  useEffect(() => {
    const unsubToko = onSnapshot(
      doc(db, 'pengaturan', 'toko'),
      (docToko) => {
        if (docToko.exists()) {
          const td = docToko.data()
          setPengaturanToko({
            nama_toko: td.nama_toko || 'Menara Wangi',
            info_struk: td.info_struk || '',
            no_wa: td.no_wa || '',
            logo_url: td.logo_url || '',
            tampilkan_logo_struk: td.tampilkan_logo_struk !== undefined ? Boolean(td.tampilkan_logo_struk) : true,
            ukuran_kertas: td.ukuran_kertas || '58mm',
            dana_operasional_per_ml: td.dana_operasional_per_ml !== undefined ? Number(td.dana_operasional_per_ml) : 250
          })
        }
      },
      (err) => console.error('Gagal memantau pengaturan toko:', err)
    )

    const unsubKasir = onSnapshot(
      doc(db, 'pengaturan', 'kasir'),
      (docKasir) => {
        if (docKasir.exists()) {
          const kd = docKasir.data()
          const limitDefault = kd.limit_stok_kritis !== undefined && kd.limit_stok_kritis !== '' ? Number(kd.limit_stok_kritis) : 10
          const limitBibit = kd.limit_stok_kritis_bibit !== undefined && kd.limit_stok_kritis_bibit !== '' ? Number(kd.limit_stok_kritis_bibit) : limitDefault
          const limitBotol = kd.limit_stok_kritis_botol !== undefined && kd.limit_stok_kritis_botol !== '' ? Number(kd.limit_stok_kritis_botol) : limitDefault
          setPengaturanKasir({
            limit_stok_kritis_bibit: Number.isFinite(limitBibit) ? limitBibit : 10,
            limit_stok_kritis_botol: Number.isFinite(limitBotol) ? limitBotol : 10
          })
        }
      },
      (err) => console.error('Gagal memantau pengaturan kasir:', err)
    )

    const unsubPoin = onSnapshot(
      doc(db, 'pengaturan', 'poin'),
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data()
          setPengaturanPoin({
            kelipatan_poin_rp: Number(data.kelipatan_poin_rp) || 10000
          })
        }
      },
      (err) => console.error('Gagal memantau pengaturan poin:', err)
    )

    const unsubLaci = onSnapshot(
      doc(db, 'status_laci', 'sekarang'),
      (docSnap) => {
        if (docSnap.exists()) {
          const dataLaci = docSnap.data()
          setStatusLaci(dataLaci)
          if (!dataLaci.isOpen) setModalLaciBaru(formatRibuan(dataLaci.modal_awal ?? 0))
        } else {
          setStatusLaci({ isOpen: false })
          setModalLaciBaru('0')
        }
      },
      (err) => console.error('Gagal memantau status laci:', err)
    )

    const unsubProduk = onSnapshot(
      collection(db, 'produk'),
      (snapshot) => {
        const semuaProduk = snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
        setProdukList(semuaProduk.filter(p => p.kategori === 'Bibit' || p.kategori === 'Botol' || p.kategori === 'Campuran'))
      },
      (err) => console.error('Gagal memantau produk:', err)
    )

    const unsubPelanggan = onSnapshot(
      collection(db, 'pelanggan'),
      (snapshot) => {
        setPelangganList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
      },
      (err) => console.error('Gagal memantau pelanggan:', err)
    )

    const qTrx = query(
      collection(db, 'transaksi'),
      where('is_rekapan_shift', '==', false)
    )
    const unsubTrx = onSnapshot(
      qTrx,
      (snapshot) => {
        const dataTrx = snapshot.docs
          .map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
          .sort((a, b) => new Date(b.tanggal) - new Date(a.tanggal))
        setTransaksiList(dataTrx)
      },
      (err) => console.error('Gagal memantau transaksi shift aktif:', err)
    )

    const qPengToko = query(
      collection(db, 'pengeluaran'),
      where('is_rekapan_shift', '==', false)
    )
    const unsubPengToko = onSnapshot(
      qPengToko,
      (snapshot) => {
        setPengeluaranTokoList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
      },
      (err) => console.error('Gagal memantau pengeluaran shift aktif:', err)
    )

    return () => {
      unsubToko()
      unsubKasir()
      unsubPoin()
      unsubLaci()
      unsubProduk()
      unsubPelanggan()
      unsubTrx()
      unsubPengToko()
    }
  }, [])

  const generateNomorPelanggan = () => {
    let maxUrut = 0
    pelangganList.forEach(p => {
      const match = String(p.nomor_pelanggan || '').match(/(\d+)/)
      if (match) {
        const angka = parseInt(match[1], 10)
        if (angka > maxUrut) maxUrut = angka
      }
    })
    const urutanBerikutnya = Math.max(maxUrut + 1, pelangganList.length + 1)
    return `PLG-${String(urutanBerikutnya).padStart(4, '0')}`
  }

  // Konversi satuan Botol (Ecer / Lusin / Dus) memakai harga jual eceran normal
  const getInfoSatuanBotol = (produk, satuan = 'ecer') => {
    const hargaPerPcs = Number(produk.harga_eceran_asli ?? produk.jual) || 0
    const modalPerPcs = Number(produk.modal_asli ?? produk.modal) || 0
    const isiPerDus = Number(produk.isi_per_dus) || 0

    let satuanValid = satuan
    let qtyPerUnit = 1
    let satuanLabel = 'pcs'

    if (satuan === 'dus' && isiPerDus > 0) {
      satuanValid = 'dus'
      qtyPerUnit = isiPerDus
      satuanLabel = 'dus'
    } else if (satuan === 'lusin') {
      satuanValid = 'lusin'
      qtyPerUnit = 12
      satuanLabel = 'lsn'
    } else {
      satuanValid = 'ecer'
      qtyPerUnit = 1
      satuanLabel = 'pcs'
    }

    return {
      satuan_botol: satuanValid,
      satuan_label: satuanLabel,
      qty_per_unit: qtyPerUnit,
      jual: hargaPerPcs * qtyPerUnit,
      modal: modalPerPcs * qtyPerUnit,
      harga_eceran_asli: hargaPerPcs,
      modal_asli: modalPerPcs,
      isi_per_dus: isiPerDus
    }
  }

  const hitungHargaItem = (item, mode) => {
    const hargaEceran = Number(item.harga_eceran_asli ?? item.jual) || 0
    if (item.kategori !== 'Bibit') return { harga: hargaEceran, labelTier: 'Normal' }
    if (mode === 'segel_500') {
      const hSegel = Number(item.harga_segel_500) || 0
      return { harga: hSegel > 0 ? hSegel : hargaEceran * 500, labelTier: 'Segel 500ml' }
    }
    return hitungHargaBibitByMode(item, mode)
  }

  const resetStatePembayaran = () => {
    setMetodeBayar('Tunai')
    setMetodeCampuranNonTunai('QRIS')
    setUangDiterima('')
    setNominalCampuranNonTunai('')
  }

  const tutupModalBayar = () => {
    setShowModalBayar(false)
    resetStatePembayaran()
  }

  const bukaModalNominal = (produk, itemEdit = null) => {
    if (!statusLaci?.isOpen) {
      return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: 'Buka laci shift dulu!', showConfirmButton: false, timer: 1500 })
    }
    if (modeTransaksi === 'segel_500') {
      return Swal.fire({ toast: true, position: 'top', icon: 'info', title: 'Mode Segel 500ml memakai satuan botol.', showConfirmButton: false, timer: 1600 })
    }
    const produkMaster = produkList.find(p => p.id === (produk.real_id || produk.id)) || produk
    if (round2(produkMaster.stok_toko) <= 0) {
      return Swal.fire({ toast: true, position: 'top', icon: 'error', title: 'Stok toko habis!', showConfirmButton: false, timer: 1300 })
    }
    setModalNominalState({ produk: produkMaster, itemEdit })
  }

  const handleKonfirmasiBeliNominal = ({ itemBibit, itemBotol, itemCampuran, editItemId }) => {
    const peringatan = []
    let next = editItemId
      ? keranjang.map(item => (item.id === editItemId ? itemBibit : item))
      : [...keranjang, itemBibit]

    // Saat editItemId ada, ModalBeliNominal mengirim itemBotol/itemCampuran = null agar tidak dobel
    if (itemBotol) {
      const stokBotol = round2(itemBotol.stok_toko)
      const idxEcer = next.findIndex(
        i => (i.real_id || i.id) === itemBotol.real_id && !i.isSegel && (i.satuan_botol || 'ecer') === 'ecer'
      )
      if (idxEcer >= 0) {
        const existing = next[idxEcer]
        const qtyBaru = round2(parseQty(existing.qty) + 1)
        const pcsLain = getStokTerpakaiDiKeranjang(itemBotol.real_id, existing.id, next)
        if (qtyBaru + pcsLain <= stokBotol) {
          next = next.map((item, idx) =>
            idx === idxEcer
              ? { ...item, qty: qtyBaru, qty_pcs: qtyBaru, stok_toko: stokBotol }
              : item
          )
        } else {
          peringatan.push(`Stok ${itemBotol.nama} tidak cukup untuk +1 pcs`)
        }
      } else {
        const pcsLain = getStokTerpakaiDiKeranjang(itemBotol.real_id, null, next)
        if (1 + pcsLain <= stokBotol) {
          const idSudahDipakai = next.some(i => i.id === itemBotol.id)
          const botolBaru = idSudahDipakai
            ? { ...itemBotol, id: `${itemBotol.real_id}-ecer-${Date.now()}` }
            : itemBotol
          next = [...next, botolBaru]
        } else {
          peringatan.push(`Stok ${itemBotol.nama} tidak cukup`)
        }
      }
    }

    if (itemCampuran) {
      const tambahMl = round2(parseQty(itemCampuran.qty))
      const stokCampuran = round2(itemCampuran.stok_toko)
      if (tambahMl > 0) {
        const idxCamp = next.findIndex(
          i => (i.real_id || i.id) === itemCampuran.real_id && !i.isSegel && i.kategori === 'Campuran'
        )
        if (idxCamp >= 0) {
          const existing = next[idxCamp]
          const qtyBaru = round2(parseQty(existing.qty) + tambahMl)
          const mlLain = getStokTerpakaiDiKeranjang(itemCampuran.real_id, existing.id, next)
          if (qtyBaru + mlLain <= stokCampuran) {
            next = next.map((item, idx) =>
              idx === idxCamp
                ? { ...item, qty: qtyBaru, qty_pcs: qtyBaru, stok_toko: stokCampuran }
                : item
            )
          } else {
            const sisa = Math.max(0, round2(stokCampuran - mlLain - parseQty(existing.qty)))
            peringatan.push(`Stok ${itemCampuran.nama} tersisa ${formatMl(sisa)} ml`)
          }
        } else {
          const mlLain = getStokTerpakaiDiKeranjang(itemCampuran.real_id, null, next)
          if (tambahMl + mlLain <= stokCampuran) {
            const idSudahDipakai = next.some(i => i.id === itemCampuran.id)
            const campBaru = idSudahDipakai
              ? { ...itemCampuran, id: `${itemCampuran.real_id}-camp-${Date.now()}` }
              : { ...itemCampuran, qty: tambahMl, qty_pcs: tambahMl }
            next = [...next, campBaru]
          } else {
            peringatan.push(`Stok ${itemCampuran.nama} tersisa ${formatMl(Math.max(0, round2(stokCampuran - mlLain)))} ml`)
          }
        }
      }
    }

    setKeranjang(next)
    setModalNominalState(null)

    if (peringatan.length > 0) {
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'warning',
        title: `Bibit masuk, catatan: ${peringatan.join('; ')}`,
        showConfirmButton: false,
        timer: 2600
      })
    } else {
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: editItemId
          ? `${itemBibit.nama} (${formatMl(itemBibit.qty)} ml) diperbarui`
          : `${itemBibit.nama} (${formatMl(itemBibit.qty)} ml) ditambahkan`,
        showConfirmButton: false,
        timer: 1400
      })
    }
  }

  const gantiModeTransaksi = (modeBaru) => {
    if (modeBaru === modeTransaksi) return

    const wasSegel = modeTransaksi === 'segel_500'
    const isNowSegel = modeBaru === 'segel_500'

    if (wasSegel !== isNowSegel) {
      setKeranjang([])
      setDiskonPersen('')
      setPakaiPoin(false)
      setModeTransaksi(modeBaru)
      setKategoriAktif(isNowSegel ? 'Bibit' : 'Semua')
      if (isNowSegel) setInputBibitMode('ml')
      setModalNominalState(null)
      return
    }

    setModeTransaksi(modeBaru)
    if (modeBaru !== 'eceran') {
      setDiskonPersen('')
      setPakaiPoin(false)
    }

    const rateOps = Number(pengaturanToko.dana_operasional_per_ml) || 0

    setKeranjang(prev => prev.map(item => {
      const produkMaster = produkList.find(p => p.id === (item.real_id || item.id)) || item

      if (item.kategori === 'Botol') {
        const stokToko = round2(produkMaster.stok_toko ?? item.stok_toko)
        const sumberBotol = {
          ...produkMaster,
          harga_eceran_asli: Number(produkMaster.jual ?? item.harga_eceran_asli ?? item.jual) || 0,
          modal_asli: Number(produkMaster.modal ?? item.modal_asli ?? item.modal) || 0
        }
        const satuanSaatIni = item.satuan_botol || 'ecer'
        const qtySaatIni = parseQty(item.qty)
        const totalPcsSaatIni = round2(qtySaatIni * (Number(item.qty_per_unit) || 1))

        if (modeBaru === 'lusinan' && satuanSaatIni !== 'dus') {
          if (satuanSaatIni === 'lusin') {
            const infoBotol = getInfoSatuanBotol(sumberBotol, 'lusin')
            return {
              ...item,
              ...infoBotol,
              qty: item.qty,
              qty_pcs: round2(qtySaatIni * infoBotol.qty_per_unit),
              stok_toko: stokToko
            }
          }
          if (totalPcsSaatIni >= 12 && Math.abs(totalPcsSaatIni % 12) < 1e-6 && stokToko >= 12) {
            const infoBotol = getInfoSatuanBotol(sumberBotol, 'lusin')
            const jumlahLusin = Math.round(totalPcsSaatIni / 12)
            return {
              ...item,
              ...infoBotol,
              qty: jumlahLusin,
              qty_pcs: round2(jumlahLusin * 12),
              stok_toko: stokToko
            }
          }
          const infoBotol = getInfoSatuanBotol(sumberBotol, 'ecer')
          return {
            ...item,
            ...infoBotol,
            qty: item.qty,
            qty_pcs: totalPcsSaatIni,
            stok_toko: stokToko
          }
        }

        if (modeBaru === 'eceran' && satuanSaatIni !== 'ecer') {
          const infoBotol = getInfoSatuanBotol(sumberBotol, 'ecer')
          const pcsFinal = totalPcsSaatIni > 0 ? totalPcsSaatIni : 1
          return {
            ...item,
            ...infoBotol,
            qty: pcsFinal,
            qty_pcs: pcsFinal,
            stok_toko: stokToko
          }
        }

        const infoBotol = getInfoSatuanBotol(sumberBotol, satuanSaatIni)
        return {
          ...item,
          ...infoBotol,
          qty_pcs: round2(qtySaatIni * infoBotol.qty_per_unit),
          stok_toko: stokToko
        }
      }

      if (item.kategori !== 'Bibit') return item

      if (item.mode_input === 'nominal') {
        return hitungUlangItemNominal(item, produkMaster, modeBaru, rateOps)
      }

      const sumberHarga = {
        ...produkMaster,
        harga_eceran_asli: Number(produkMaster.jual ?? item.harga_eceran_asli ?? item.jual) || 0
      }
      const info = hitungHargaItem(sumberHarga, modeBaru)
      return {
        ...item,
        harga_eceran_asli: sumberHarga.harga_eceran_asli,
        jual: info.harga,
        modal: Number(produkMaster.modal ?? item.modal) || 0,
        tier_label: info.labelTier,
        stok_toko: round2(produkMaster.stok_toko ?? item.stok_toko)
      }
    }))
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
      console.error('Gagal merekam CCTV:', error)
    }
  }

  const bukaFormTambahPelanggan = (teksAwal = '') => {
    const teksBersih = teksAwal.trim()
    const apakahNomorHp = /^[0-9+\-\s]{6,}$/.test(teksBersih)
    setFormPelangganBaru({
      nomor_pelanggan: generateNomorPelanggan(),
      nama: apakahNomorHp ? '' : teksBersih,
      no_hp: apakahNomorHp ? teksBersih : '',
      alamat: ''
    })
    setModeTambahPelanggan(true)
  }

  const tutupModalPelanggan = () => {
    setShowModalPelanggan(false)
    setModeTambahPelanggan(false)
    setFormPelangganBaru({ nomor_pelanggan: '', nama: '', no_hp: '', alamat: '' })
  }

  const simpanPelangganBaruPOS = async (e) => {
    e.preventDefault()
    const noPelangganBersih = (formPelangganBaru.nomor_pelanggan || generateNomorPelanggan()).trim().toUpperCase()
    const namaBersih = formPelangganBaru.nama.trim()
    const hpBersih = formPelangganBaru.no_hp.trim()
    const alamatBersih = formPelangganBaru.alamat.trim()

    if (!namaBersih) {
      return Swal.fire('Nama Wajib Diisi', 'Silakan masukkan nama pelanggan terlebih dahulu.', 'warning')
    }

    const noDuplikat = pelangganList.find(
      p => (p.nomor_pelanggan || '').trim().toUpperCase() === noPelangganBersih
    )
    if (noDuplikat) {
      return Swal.fire({
        icon: 'warning',
        title: 'Nomor Pelanggan Sudah Dipakai!',
        text: `Nomor ${noPelangganBersih} sudah digunakan oleh ${noDuplikat.nama}.`
      })
    }

    if (hpBersih) {
      const hpDuplikat = pelangganList.find(
        p => (p.no_hp || '').replace(/\D/g, '') !== '' &&
          (p.no_hp || '').replace(/\D/g, '') === hpBersih.replace(/\D/g, '')
      )
      if (hpDuplikat) {
        return Swal.fire({
          icon: 'warning',
          title: 'No. HP Sudah Terdaftar!',
          html: `Nomor <b>${escapeHtml(hpBersih)}</b> sudah dipakai oleh member <b>${escapeHtml(hpDuplikat.nama)}</b>.<br/>Silakan pilih member tersebut dari daftar.`
        })
      }
    }

    const namaDuplikat = pelangganList.find(
      p => (p.nama || '').trim().toLowerCase() === namaBersih.toLowerCase()
    )
    if (namaDuplikat) {
      return Swal.fire({
        icon: 'warning',
        title: 'Nama Sudah Ada!',
        html: `Member bernama <b>${escapeHtml(namaDuplikat.nama)}</b> sudah terdaftar (${escapeHtml(namaDuplikat.alamat || namaDuplikat.no_hp || 'tanpa info tambahan')}).<br/><br/>Tambahkan pembeda di belakang nama (misal: <i>${escapeHtml(namaBersih)} - Alamat</i>) agar poin tidak tertukar.`
      })
    }

    setMenyimpanPelanggan(true)
    try {
      const dataBaru = {
        nomor_pelanggan: noPelangganBersih,
        nama: namaBersih,
        no_hp: hpBersih,
        alamat: alamatBersih,
        poin: 0,
        total_belanja: 0,
        tanggal_daftar: new Date().toISOString()
      }

      const docRef = await addDoc(collection(db, 'pelanggan'), dataBaru)

      rekamAktivitas(
        'Tambah Pelanggan (POS)',
        `Mendaftarkan member baru dari Kasir: [${noPelangganBersih}] ${namaBersih} (${hpBersih || 'Tanpa HP'})`
      )

      setPelangganTerpilih({ id: docRef.id, ...dataBaru })
      setPakaiPoin(false)
      setPencarianPelanggan('')
      tutupModalPelanggan()

      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: `[${noPelangganBersih}] ${namaBersih} terdaftar & dipilih!`,
        showConfirmButton: false,
        timer: 2000
      })
    } catch (error) {
      Swal.fire('Gagal Menyimpan', error.message, 'error')
    } finally {
      setMenyimpanPelanggan(false)
    }
  }

  let estimasiTunaiBaru = 0
  let pengeluaranShiftIni = 0

  const waktuBukaShift = statusLaci?.isOpen && statusLaci.waktu_buka ? new Date(statusLaci.waktu_buka) : null
  const trxShiftIni = waktuBukaShift
    ? transaksiList.filter(t => t.sumber === 'Toko (Kasir)' && !t.is_rekapan_shift && new Date(t.tanggal) >= waktuBukaShift)
    : []
  const pengeluaranShiftIniList = waktuBukaShift
    ? pengeluaranTokoList
        .filter(p => !p.is_rekapan_shift && p.sumber === 'Toko Fisik' && new Date(p.tanggal) >= waktuBukaShift)
        .sort((a, b) => new Date(b.tanggal) - new Date(a.tanggal))
    : []

  if (statusLaci && statusLaci.isOpen) {
    estimasiTunaiBaru = trxShiftIni.reduce((sum, trx) => {
      if (trx.metode === 'Tunai') return sum + (Number(trx.omset) || 0)
      if (trx.metode === 'Campuran') return sum + (Number(trx.omset_tunai) || 0)
      return sum
    }, 0)

    pengeluaranShiftIni = pengeluaranShiftIniList.reduce((sum, p) => sum + (Number(p.nominal) || 0), 0)
  }

  const prosesBukaLaci = async () => {
    const modalAwal = parseRibuan(modalLaciBaru)
    if (modalLaciBaru === '' || modalAwal < 0) return Swal.fire('Error', 'Masukkan modal awal receh (Boleh 0).', 'error')
    try {
      await setDoc(doc(db, 'status_laci', 'sekarang'), { isOpen: true, modal_awal: modalAwal, petugas_buka: userNama, waktu_buka: new Date().toISOString() }, { merge: true })
      try { localStorage.removeItem(PENDING_SHIFT_BACKUP_KEY) } catch { /* ignore */ }
      rekamAktivitas('Buka Laci Kasir', `Memulai Shift dengan modal receh Rp ${modalAwal.toLocaleString('id-ID')}`)
      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Laci Dibuka! Selamat berjualan.', showConfirmButton: false, timer: 2000 })
    } catch (err) {
      Swal.fire('Error', err.message, 'error')
    }
  }

  const commitBatchWithRetry = async (commitFn, maxAttempts = 3) => {
    let lastError
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await commitFn()
        return
      } catch (err) {
        lastError = err
        if (attempt < maxAttempts) {
          await new Promise(resolve => setTimeout(resolve, 400 * attempt))
        }
      }
    }
    throw lastError
  }

  const prosesTutupLaci = async () => {
    if (sedangTutupShift) return
    const setoran = parseRibuan(formTutupShift.setoran)
    const sisa = parseRibuan(formTutupShift.sisaLaci)

    if (formTutupShift.setoran === '' || formTutupShift.sisaLaci === '') {
      return Swal.fire('Error', 'Isi nominal setoran tunai dan uang sisa laci secara lengkap.', 'error')
    }

    setSedangTutupShift(true)
    try {
      Swal.fire({ title: 'Menutup Shift Kasir...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })

      let laporanShiftPayload = null
      let backupData = null
      try {
        const rawBackup = localStorage.getItem(PENDING_SHIFT_BACKUP_KEY)
        if (rawBackup) {
          const parsed = JSON.parse(rawBackup)
          if (parsed?.waktu_buka === statusLaci.waktu_buka && parsed?.laporanShiftPayload) {
            backupData = parsed
          }
        }
      } catch { /* ignore */ }

      if (backupData) {
        laporanShiftPayload = {
          ...backupData.laporanShiftPayload,
          setoran_tunai: setoran,
          sisa_di_laci: sisa,
          waktu_tutup: new Date().toISOString()
        }
      } else {
        let totalTunaiTrx = 0
        let totalQRIS = 0
        let totalTF = 0
        trxShiftIni.forEach(t => {
          if (t.metode === 'Campuran') {
            totalTunaiTrx += (Number(t.omset_tunai) || 0)
            totalQRIS += (Number(t.omset_qris) || 0)
            totalTF += (Number(t.omset_transfer) || 0)
          } else {
            if (t.metode === 'QRIS') totalQRIS += (Number(t.omset) || 0)
            else if (t.metode === 'Transfer') totalTF += (Number(t.omset) || 0)
            else totalTunaiTrx += (Number(t.omset) || 0)
          }
        })

        laporanShiftPayload = {
          waktu_buka: statusLaci.waktu_buka,
          waktu_tutup: new Date().toISOString(),
          petugas: userNama,
          modal_awal: Number(statusLaci.modal_awal) || 0,
          setoran_tunai: setoran,
          sisa_di_laci: sisa,
          pengeluaran_laci: pengeluaranShiftIni,
          total_qris: totalQRIS,
          total_transfer: totalTF,
          total_tunai_sistem: totalTunaiTrx,
          total_struk: trxShiftIni.length
        }
      }

      const statusLaciTutupPayload = {
        isOpen: false,
        modal_awal: sisa,
        petugas_tutup_terakhir: userNama,
        waktu_tutup_terakhir: new Date().toISOString()
      }

      const operasiBatch = []
      trxShiftIni.forEach(trx => operasiBatch.push({ col: 'transaksi', id: trx.id }))
      pengeluaranShiftIniList.forEach(p => operasiBatch.push({ col: 'pengeluaran', id: p.id }))

      const laporanRef = backupData?.laporanId
        ? doc(db, 'laporan_shift', backupData.laporanId)
        : doc(collection(db, 'laporan_shift'))
      const laciRef = doc(db, 'status_laci', 'sekarang')

      if (operasiBatch.length <= SINGLE_BATCH_SAFE_LIMIT && !backupData) {
        const batch = writeBatch(db)
        batch.set(laporanRef, laporanShiftPayload)
        operasiBatch.forEach(op => batch.update(doc(db, op.col, op.id), { is_rekapan_shift: true }))
        batch.set(laciRef, statusLaciTutupPayload)
        await batch.commit()
      } else {
        try {
          localStorage.setItem(PENDING_SHIFT_BACKUP_KEY, JSON.stringify({
            waktu_buka: statusLaci.waktu_buka,
            laporanId: laporanRef.id,
            laporanShiftPayload
          }))
        } catch { /* ignore */ }

        for (let i = 0; i < operasiBatch.length; i += CHUNK_SIZE) {
          const chunk = operasiBatch.slice(i, i + CHUNK_SIZE)
          await commitBatchWithRetry(async () => {
            const batch = writeBatch(db)
            chunk.forEach(op => {
              batch.update(doc(db, op.col, op.id), { is_rekapan_shift: true })
            })
            await batch.commit()
          })
        }

        await commitBatchWithRetry(async () => {
          const finalBatch = writeBatch(db)
          finalBatch.set(laporanRef, laporanShiftPayload)
          finalBatch.set(laciRef, statusLaciTutupPayload)
          await finalBatch.commit()
        })

        try { localStorage.removeItem(PENDING_SHIFT_BACKUP_KEY) } catch { /* ignore */ }
      }

      rekamAktivitas('Tutup Shift Kasir', `Menyetorkan tunai Rp ${setoran.toLocaleString('id-ID')} dan menyisakan laci Rp ${sisa.toLocaleString('id-ID')}`)

      setShowModalShift(false)
      setFormTutupShift({ setoran: '', sisaLaci: '' })

      await Swal.fire({
        icon: 'success',
        title: 'Shift Berakhir!',
        text: 'Laporan shift dan setoran tunai berhasil dikirim ke Owner.',
        confirmButtonText: 'Kembali ke Dashboard',
        allowOutsideClick: false
      })
      navigate('/dashboard')
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Gagal Menutup Shift',
        text: `${err.message}. Pastikan koneksi internet stabil lalu tekan "Tutup Shift & Rekap" lagi — rekap total shift sudah diamankan sementara.`
      })
    } finally {
      setSedangTutupShift(false)
    }
  }

  const simpanPengeluaranToko = async () => {
    const nom = parseRibuan(formPengeluaranToko.nominal)
    const ketBersih = formPengeluaranToko.keterangan.trim()
    if (nom <= 0 || !ketBersih) return Swal.fire('Error', 'Data tidak valid!', 'error')
    Swal.fire({ title: 'Menyimpan pengeluaran...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })
    try {
      await addDoc(collection(db, 'pengeluaran'), {
        tanggal: new Date().toISOString(),
        petugas: userNama,
        nominal: nom,
        keterangan: ketBersih,
        sumber: 'Toko Fisik',
        is_rekapan_shift: false
      })
      rekamAktivitas('Pengeluaran Toko', `Mencatat kas keluar Rp ${nom.toLocaleString('id-ID')} untuk ${ketBersih}`)
      Swal.fire('Tersimpan', `${ketBersih} Rp ${nom.toLocaleString('id-ID')} dicatat.`, 'success')
      setShowModalPengeluaranToko(false)
      setFormPengeluaranToko({ nominal: '', keterangan: '' })
    } catch (err) {
      Swal.fire('Gagal', err.message, 'error')
    }
  }

  const pelangganAktif = pelangganTerpilih
    ? (pelangganList.find(p => p.id === pelangganTerpilih.id) || pelangganTerpilih)
    : null

  // ==================== KALKULASI DANA OPERASIONAL, PEMBULATAN & POIN ====================
  const isModeGrosir = modeTransaksi !== 'eceran'

  const subTotal = Math.round(keranjang.reduce((total, item) => total + getSubtotalItemPOS(item), 0))
  const totalModal = Math.round(keranjang.reduce((total, item) => total + ((Number(item.modal) || 0) * parseQty(item.qty)), 0))
  const totalSelisihPembulatan = Math.round(
    keranjang.reduce(
      (sum, item) => sum + (item.mode_input === 'nominal' ? (Number(item.selisih_pembulatan) || 0) : 0),
      0
    )
  )

  const totalCairanBibit = round2(
    keranjang
      .filter(i => i.kategori === 'Bibit' && !i.isBonus)
      .reduce((sum, i) => {
        const q = parseQty(i.qty)
        return sum + (i.isSegel ? (Number(i.berat_ml) || 500) * q : q)
      }, 0)
  )

  const rateOperasionalPerMl = isModeGrosir ? 0 : (Number(pengaturanToko.dana_operasional_per_ml) || 0)
  const totalUp = Math.round(totalCairanBibit * rateOperasionalPerMl)

  const persenAktif = isModeGrosir ? 0 : Math.min(100, Math.max(0, Number(diskonPersen) || 0))
  const nominalDiskon = Math.round((subTotal * persenAktif) / 100)
  const totalSetelahDiskonPersen = Math.max(0, subTotal - nominalDiskon)

  const totalNominalBibit = Math.round(
    keranjang
      .filter(i => i.kategori === 'Bibit' && !i.isBonus)
      .reduce((sum, i) => sum + getSubtotalItemPOS(i), 0)
  )
  const nominalBibitSetelahDiskon = Math.round(totalNominalBibit * (1 - (persenAktif / 100)))
  const kelipatanPoinRp = Number(pengaturanPoin.kelipatan_poin_rp) || 10000
  const poinDidapat = (!isModeGrosir && kelipatanPoinRp > 0) ? Math.floor(nominalBibitSetelahDiskon / kelipatanPoinRp) : 0

  const poinAwalPelanggan = pelangganAktif ? (Number(pelangganAktif.poin) || 0) : 0
  const totalAkumulasiPoin = (!isModeGrosir && pelangganAktif) ? (poinAwalPelanggan + poinDidapat) : 0
  const jumlahKelipatan10 = (!isModeGrosir && pelangganAktif) ? Math.floor(totalAkumulasiPoin / 10) : 0

  const maksimalPotongan = Math.floor(totalSetelahDiskonPersen / 10000)
  const paketPotonganMaks = Math.min(jumlahKelipatan10, maksimalPotongan)
  const bisaTukarPoin = !isModeGrosir && Boolean(pelangganAktif) && paketPotonganMaks > 0
  const paketPotonganTerpakai = (bisaTukarPoin && pakaiPoin) ? paketPotonganMaks : 0
  const poinDigunakan = paketPotonganTerpakai * 10
  const potonganPoinRp = paketPotonganTerpakai * 10000
  const sisaPoinAkhir = (!isModeGrosir && pelangganAktif) ? (totalAkumulasiPoin - poinDigunakan) : poinAwalPelanggan

  const grandTotal = Math.max(0, totalSetelahDiskonPersen - potonganPoinRp)
  const labaKotor = grandTotal - totalModal
  const labaBersihFinal = labaKotor - totalUp

  const totalBotolKeranjang = round2(
    keranjang
      .filter(i => i.kategori === 'Botol' && !i.isBonus)
      .reduce((sum, i) => sum + (parseQty(i.qty) * (Number(i.qty_per_unit) || 1)), 0)
  )
  const jumlahAromaBibit = keranjang.filter(i => i.kategori === 'Bibit' && !i.isBonus).length

  const infoKapasitasBotol = (() => {
    if (modeTransaksi === 'segel_500') return null
    const totalBibitSaja = round2(
      keranjang
        .filter(item => item.kategori === 'Bibit' && !item.isBonus)
        .reduce((sum, item) => sum + parseQty(item.qty), 0)
    )
    const totalCairan = round2(
      keranjang
        .filter(item => (item.kategori === 'Bibit' || item.kategori === 'Campuran') && !item.isBonus)
        .reduce((sum, item) => sum + parseQty(item.qty), 0)
    )
    const itemBotol = keranjang.filter(item => item.kategori === 'Botol' && !item.isBonus)
    if (itemBotol.length === 0) return null
    let totalKapasitas = 0
    let semuaDikenali = true
    itemBotol.forEach(botol => {
      const match = (botol.nama || '').match(/(\d+)\s*ml/i)
      const totalPcsBotol = parseQty(botol.qty) * (Number(botol.qty_per_unit) || 1)
      if (match) totalKapasitas += parseInt(match[1], 10) * totalPcsBotol
      else semuaDikenali = false
    })
    if (!semuaDikenali) return null
    return {
      totalBibitSaja,
      totalCairan,
      totalKapasitas: round2(totalKapasitas),
      bibitMelebihi: totalBibitSaja > totalKapasitas,
      luber: totalCairan > totalKapasitas
    }
  })()

  // Klik produk di panel kiri (membuka ModalBeliNominal jika Bibit + mode By Rp)
  const tambahKeKeranjang = (produk) => {
    if (!statusLaci?.isOpen) return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: 'Buka laci shift dulu!', showConfirmButton: false, timer: 1500 })

    if (modeTransaksi === 'segel_500') {
      if (produk.kategori !== 'Bibit') return
      const stokGudang = round2(produk.stok_gudang)
      const segelKey = `segel-${produk.id}-500`
      const ada = keranjang.find(i => i.id === segelKey)
      const qtySekarang = ada ? parseQty(ada.qty) : 0

      if ((qtySekarang + 1) * 500 > stokGudang) {
        return Swal.fire({ toast: true, position: 'top', icon: 'error', title: `Stok gudang ${produk.nama} tidak cukup (${stokGudang} ml)`, showConfirmButton: false, timer: 1800 })
      }

      if (ada) {
        setKeranjang(prev => prev.map(i =>
          i.id === segelKey ? { ...i, qty: round2(qtySekarang + 1), stok_gudang: stokGudang } : i
        ))
      } else {
        const infoHarga = hitungHargaItem(produk, 'segel_500')
        setKeranjang(prev => [...prev, {
          id: segelKey,
          real_id: produk.id,
          nama: `${produk.nama} (Segel 500ml)`,
          kategori: 'Bibit',
          harga_eceran_asli: Number(produk.jual) || 0,
          jual: infoHarga.harga,
          modal: (Number(produk.modal) || 0) * 500,
          qty: 1,
          berat_ml: 500,
          isSegel: true,
          tier_label: 'Segel 500ml',
          stok_gudang: stokGudang,
          gambar: produk.gambar || produk.foto || produk.image_url || produk.logo_url || ''
        }])
      }
      return
    }

    if (produk.kategori === 'Bibit' && inputBibitMode === 'nominal') {
      bukaModalNominal(produk, null)
      return
    }

    const stokToko = round2(produk.stok_toko)
    if (stokToko <= 0) {
      return Swal.fire({ toast: true, position: 'top', icon: 'error', title: 'Stok toko habis!', showConfirmButton: false, timer: 1300 })
    }

    const ada = keranjang.find(
      item => (item.real_id || item.id) === produk.id && !item.isSegel && item.mode_input !== 'nominal'
    )

    if (produk.kategori === 'Botol') {
      const sumberBotol = {
        ...produk,
        harga_eceran_asli: Number(produk.jual) || 0,
        modal_asli: Number(produk.modal) || 0
      }

      if (ada) {
        const satuanAktif = ada.satuan_botol || 'ecer'
        const infoBotol = getInfoSatuanBotol(sumberBotol, satuanAktif)
        const qtyBaru = round2(parseQty(ada.qty) + 1)
        const qtyPcsBaru = round2(qtyBaru * infoBotol.qty_per_unit)
        const pcsLain = getStokTerpakaiDiKeranjang(produk.id, ada.id)

        if (qtyPcsBaru + pcsLain > stokToko) {
          return Swal.fire({
            toast: true, position: 'top', icon: 'warning',
            title: `Maksimal stok ${stokToko} pcs`,
            showConfirmButton: false, timer: 1300
          })
        }

        setKeranjang(prev => prev.map(item =>
          item.id === ada.id
            ? { ...item, ...infoBotol, qty: qtyBaru, qty_pcs: qtyPcsBaru, stok_toko: stokToko }
            : item
        ))
      } else {
        const pcsTerpakai = getStokTerpakaiDiKeranjang(produk.id)
        const sisaStokBotol = round2(stokToko - pcsTerpakai)
        if (sisaStokBotol < 1) {
          return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: `Stok ${produk.nama} sudah terpakai semua di nota`, showConfirmButton: false, timer: 1500 })
        }
        const satuanAwal = (modeTransaksi === 'lusinan' && sisaStokBotol >= 12) ? 'lusin' : 'ecer'
        const infoBotol = getInfoSatuanBotol(sumberBotol, satuanAwal)
        setKeranjang(prev => [...prev, {
          ...produk,
          real_id: produk.id,
          ...infoBotol,
          tier_label: 'Normal',
          stok_toko: stokToko,
          qty: 1,
          qty_pcs: infoBotol.qty_per_unit
        }])
      }
      return
    }

    const sumberHarga = { ...produk, harga_eceran_asli: Number(produk.jual) || 0 }
    const infoHarga = hitungHargaItem(sumberHarga, modeTransaksi)
    const mlLain = getStokTerpakaiDiKeranjang(produk.id, ada?.id || null)

    if (ada) {
      const qtyBaru = round2(parseQty(ada.qty) + 1)
      if (qtyBaru + mlLain > stokToko) {
        return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: `Maksimal sisa stok ${round2(stokToko - mlLain)} ml`, showConfirmButton: false, timer: 1500 })
      }
      setKeranjang(prev => prev.map(item =>
        item.id === ada.id
          ? {
              ...item,
              qty: qtyBaru,
              harga_eceran_asli: sumberHarga.harga_eceran_asli,
              jual: infoHarga.harga,
              modal: Number(produk.modal) || 0,
              tier_label: infoHarga.labelTier,
              stok_toko: stokToko
            }
          : item
      ))
    } else {
      const sisaMl = round2(stokToko - mlLain)
      if (sisaMl <= 0) {
        return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: `Stok ${produk.nama} sudah terpakai semua di nota`, showConfirmButton: false, timer: 1500 })
      }
      let qtyAwal = sisaMl < 1 ? sisaMl : 1
      if (produk.kategori === 'Bibit') {
        if (modeTransaksi === 'grosir_50' && sisaMl >= 50) qtyAwal = 50
        else if (modeTransaksi === 'grosir_250' && sisaMl >= 250) qtyAwal = 250
      }
      setKeranjang(prev => [...prev, {
        ...produk,
        real_id: produk.id,
        harga_eceran_asli: sumberHarga.harga_eceran_asli,
        jual: infoHarga.harga,
        modal: Number(produk.modal) || 0,
        tier_label: infoHarga.labelTier,
        stok_toko: stokToko,
        qty: qtyAwal
      }])
    }
  }

  const ubahSatuanBotol = (itemId, satuanBaru) => {
    const itemTarget = keranjang.find(i => i.id === itemId)
    if (!itemTarget || itemTarget.kategori !== 'Botol') return

    const produkMaster = produkList.find(p => p.id === (itemTarget.real_id || itemTarget.id)) || itemTarget
    const stokToko = round2(produkMaster.stok_toko ?? itemTarget.stok_toko)
    const pcsLain = getStokTerpakaiDiKeranjang(itemTarget.real_id || itemTarget.id, itemId)
    const sumberBotol = {
      ...produkMaster,
      harga_eceran_asli: Number(produkMaster.jual ?? itemTarget.harga_eceran_asli ?? itemTarget.jual) || 0,
      modal_asli: Number(produkMaster.modal ?? itemTarget.modal_asli ?? itemTarget.modal) || 0
    }

    if (satuanBaru === 'dus' && (Number(sumberBotol.isi_per_dus) || 0) <= 0) {
      return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: 'Isi per dus belum diatur di Gudang', showConfirmButton: false, timer: 1600 })
    }

    const infoBotol = getInfoSatuanBotol(sumberBotol, satuanBaru)
    if (infoBotol.qty_per_unit + pcsLain > stokToko) {
      return Swal.fire({
        toast: true, position: 'top', icon: 'warning',
        title: `Stok toko tidak cukup untuk 1 ${infoBotol.satuan_label} (butuh ${infoBotol.qty_per_unit} pcs, sisa ${round2(stokToko - pcsLain)} pcs)`,
        showConfirmButton: false, timer: 1800
      })
    }

    const qtySaatIni = Math.floor(parseQty(itemTarget.qty)) || 1
    const qtyFinal = (qtySaatIni * infoBotol.qty_per_unit + pcsLain > stokToko) ? 1 : qtySaatIni
    const qtyPcsFinal = round2(qtyFinal * infoBotol.qty_per_unit)

    setKeranjang(prev => prev.map(item =>
      item.id === itemId
        ? { ...item, ...infoBotol, qty: qtyFinal, qty_pcs: qtyPcsFinal, stok_toko: stokToko }
        : item
    ))
  }

  const hapusItem = (item) => {
    setKeranjang(prev => prev.filter(i => i.id !== item.id))
  }

  const ubahQtyItem = (id, newQty) => {
    const itemTarget = keranjang.find(i => i.id === id)
    if (!itemTarget) return

    // Botol & Segel 500ml hanya menerima bilangan bulat (tanpa desimal)
    const hanyaBulat = itemTarget.kategori === 'Botol' || Boolean(itemTarget.isSegel)
    let inputBersih = hanyaBulat
      ? String(newQty).replace(/\D/g, '')
      : String(newQty).replace(/[^0-9.,]/g, '')

    if (!hanyaBulat) {
      const firstSep = inputBersih.search(/[.,]/)
      if (firstSep !== -1) {
        inputBersih = inputBersih.slice(0, firstSep + 1) + inputBersih.slice(firstSep + 1).replace(/[.,]/g, '')
      }
    }
    const numVal = parseQty(inputBersih)

    const produkMaster = produkList.find(p => p.id === (itemTarget.real_id || itemTarget.id)) || itemTarget

    if (itemTarget.isSegel) {
      const stokGudang = round2(produkMaster.stok_gudang ?? itemTarget.stok_gudang)
      const beratMl = Number(itemTarget.berat_ml) || 500
      if (numVal * beratMl > stokGudang) {
        return Swal.fire({
          toast: true, position: 'top', icon: 'warning',
          title: `Maksimal stok gudang ${Math.floor(stokGudang / beratMl)} btl segel`,
          showConfirmButton: false, timer: 1500
        })
      }
      setKeranjang(prev => prev.map(item =>
        item.id === id ? { ...item, qty: inputBersih, stok_gudang: stokGudang } : item
      ))
      return
    }

    const stokToko = round2(produkMaster.stok_toko ?? itemTarget.stok_toko)
    const stokLain = getStokTerpakaiDiKeranjang(itemTarget.real_id || itemTarget.id, id)

    if (itemTarget.kategori === 'Botol') {
      const sumberBotol = {
        ...produkMaster,
        harga_eceran_asli: Number(produkMaster.jual ?? itemTarget.harga_eceran_asli ?? itemTarget.jual) || 0,
        modal_asli: Number(produkMaster.modal ?? itemTarget.modal_asli ?? itemTarget.modal) || 0
      }
      const infoBotol = getInfoSatuanBotol(sumberBotol, itemTarget.satuan_botol || 'ecer')
      const totalPcsBaru = round2(numVal * infoBotol.qty_per_unit)

      if (totalPcsBaru + stokLain > stokToko) {
        const maksUnit = Math.floor(Math.max(0, stokToko - stokLain) / infoBotol.qty_per_unit)
        return Swal.fire({
          toast: true, position: 'top', icon: 'warning',
          title: `Stok sisa ${round2(stokToko - stokLain)} pcs (maks ${maksUnit} ${infoBotol.satuan_label})`,
          showConfirmButton: false, timer: 1500
        })
      }

      setKeranjang(prev => prev.map(item =>
        item.id === id
          ? { ...item, ...infoBotol, qty: inputBersih, qty_pcs: totalPcsBaru, stok_toko: stokToko }
          : item
      ))
      return
    }

    if (numVal + stokLain > stokToko) {
      return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: `Sisa stok tersedia ${round2(stokToko - stokLain)} ml`, showConfirmButton: false, timer: 1300 })
    }

    const sumberHarga = {
      ...produkMaster,
      harga_eceran_asli: Number(produkMaster.jual ?? itemTarget.harga_eceran_asli ?? itemTarget.jual) || 0
    }
    const infoHarga = hitungHargaItem(sumberHarga, modeTransaksi)
    // Jika user mengubah angka ml secara manual pada item nominal, kembalikan baris ke mode hitung normal (ml x harga/ml)
    setKeranjang(prev => prev.map(item => {
      if (item.id !== id) return item
      const base = item.mode_input === 'nominal' ? bersihkanMetaNominal(item) : item
      return {
        ...base,
        qty: inputBersih,
        harga_eceran_asli: sumberHarga.harga_eceran_asli,
        jual: infoHarga.harga,
        modal: Number(produkMaster.modal ?? item.modal) || 0,
        tier_label: infoHarga.labelTier,
        stok_toko: stokToko
      }
    }))
  }

  const tambahPresetQtyItem = (item, nominalTambah) => {
    const qtySekarang = parseQty(item.qty)
    const qtyBaru = round2(qtySekarang + nominalTambah)
    ubahQtyItem(item.id, String(qtyBaru))
  }

  const resetQtyItem = (item) => {
    ubahQtyItem(item.id, '0')
  }

  const prosesKlikBayar = async () => {
    if (!statusLaci?.isOpen) {
      return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: 'Buka laci shift dulu!', showConfirmButton: false, timer: 1500 })
    }
    if (keranjang.length === 0) return

    const itemKosong = keranjang.find(item => parseQty(item.qty) <= 0)
    if (itemKosong) {
      return Swal.fire({
        icon: 'warning',
        title: 'Jumlah Item Belum Valid',
        text: `Jumlah untuk "${itemKosong.nama}" masih 0 atau kosong. Isi jumlah atau hapus item tersebut terlebih dahulu.`
      })
    }

    if (infoKapasitasBotol && (infoKapasitasBotol.bibitMelebihi || infoKapasitasBotol.luber)) {
      const hasil = await Swal.fire({
        icon: 'warning',
        title: 'Kapasitas Melebihi Botol!',
        html: `
          <div style="text-align:left; font-size:13px; line-height:1.5;">
            <p>• Total Bibit: <b>${infoKapasitasBotol.totalBibitSaja} ml</b></p>
            <p>• Total Cairan (Bibit + Campuran): <b>${infoKapasitasBotol.totalCairan} ml</b></p>
            <p>• Kapasitas Botol Terpilih: <b>${infoKapasitasBotol.totalKapasitas} ml</b></p>
            <hr style="margin:8px 0;"/>
            <p style="color:#b45309; font-weight:bold;">Jumlah ml melebihi ukuran botol yang dipilih. Tetap lanjutkan ke pembayaran?</p>
          </div>
        `,
        showCancelButton: true,
        confirmButtonText: 'Tetap Lanjut Bayar',
        cancelButtonText: 'Cek Ulang Keranjang',
        confirmButtonColor: '#d97706'
      })
      if (!hasil.isConfirmed) return
    }

    segarkanStatusPrinter()
    resetStatePembayaran()
    setShowModalBayar(true)
  }

  const handleTambahUang = (nominal) => {
    const current = parseRibuan(uangDiterima)
    setUangDiterima(formatRibuan(current + nominal))
  }

  const nominalDiterima = parseRibuan(uangDiterima)
  const nominalNonTunaiCampuran = parseRibuan(nominalCampuranNonTunai)

  let isUangKurang = false
  let isNonTunaiBerlebih = false
  let isCampuranTidakValid = false
  let pesanCampuran = ''
  let totalDiterima = 0
  let kembalianTrx = 0

  if (grandTotal > 0) {
    if (metodeBayar === 'Tunai') {
      isUangKurang = nominalDiterima < grandTotal
      totalDiterima = nominalDiterima
      kembalianTrx = nominalDiterima - grandTotal
    } else if (metodeBayar === 'QRIS' || metodeBayar === 'Transfer') {
      isUangKurang = false
      totalDiterima = grandTotal
      kembalianTrx = 0
    } else if (metodeBayar === 'Campuran') {
      isNonTunaiBerlebih = nominalNonTunaiCampuran > grandTotal
      if (nominalNonTunaiCampuran <= 0) {
        isCampuranTidakValid = true
        pesanCampuran = `Isi nominal ${metodeCampuranNonTunai} (> Rp 0) atau pilih metode Tunai.`
      } else if (nominalNonTunaiCampuran === grandTotal) {
        isCampuranTidakValid = true
        pesanCampuran = `Nominal ${metodeCampuranNonTunai} sudah penuh — pilih metode ${metodeCampuranNonTunai} langsung.`
      }
      totalDiterima = nominalDiterima + nominalNonTunaiCampuran
      isUangKurang = totalDiterima < grandTotal
      kembalianTrx = totalDiterima - grandTotal
    }
  } else {
    totalDiterima = 0
    kembalianTrx = 0
  }

  const simpanHoldBill = () => {
    if (keranjang.length === 0) return
    const waktu = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    setHoldBills(prev => [...prev, {
      id: Date.now(),
      waktu,
      nama: pelangganAktif ? pelangganAktif.nama : 'Tamu Umum',
      items: keranjang,
      pelanggan: pelangganAktif,
      modeTransaksi,
      diskonPersen,
      pakaiPoin
    }])
    setKeranjang([])
    setPelangganTerpilih(null)
    setDiskonPersen('')
    setPakaiPoin(false)
    setModeTransaksi('eceran')
    setKategoriAktif('Semua')
    setInputBibitMode('ml')
    Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Transaksi ditahan (Hold)', showConfirmButton: false, timer: 1200 })
  }

  const bukaHoldBill = async (bill) => {
    if (keranjang.length > 0) {
      const konfirm = await Swal.fire({
        icon: 'question',
        title: 'Ganti Isi Keranjang?',
        text: 'Keranjang aktif akan diganti dengan transaksi Hold yang dipilih.',
        showCancelButton: true,
        confirmButtonText: 'Ya, Buka Hold',
        cancelButtonText: 'Batal',
        confirmButtonColor: '#d97706'
      })
      if (!konfirm.isConfirmed) return
    }

    const modeBill = bill.modeTransaksi || 'eceran'
    const rateOps = Number(pengaturanToko.dana_operasional_per_ml) || 0

    const itemsTerbaru = (bill.items || []).map(item => {
      const master = produkList.find(p => p.id === (item.real_id || item.id))
      if (!master) return item
      if (item.isSegel) {
        const infoSegel = hitungHargaItem({ ...master, harga_eceran_asli: Number(master.jual) || 0 }, 'segel_500')
        return {
          ...item,
          stok_gudang: round2(master.stok_gudang),
          jual: infoSegel.harga,
          modal: (Number(master.modal) || 0) * (Number(item.berat_ml) || 500)
        }
      }
      if (item.kategori === 'Botol') {
        const sumberBotol = {
          ...master,
          harga_eceran_asli: Number(master.jual) || 0,
          modal_asli: Number(master.modal) || 0
        }
        const infoBotol = getInfoSatuanBotol(sumberBotol, item.satuan_botol || 'ecer')
        const qtyNum = parseQty(item.qty)
        return {
          ...item,
          ...infoBotol,
          qty_pcs: round2(qtyNum * infoBotol.qty_per_unit),
          stok_toko: round2(master.stok_toko)
        }
      }
      if (item.mode_input === 'nominal') {
        return hitungUlangItemNominal(item, master, modeBill, rateOps)
      }
      const sumberHarga = { ...master, harga_eceran_asli: Number(master.jual) || 0 }
      const infoHarga = hitungHargaItem(sumberHarga, modeBill)
      return {
        ...item,
        harga_eceran_asli: sumberHarga.harga_eceran_asli,
        jual: infoHarga.harga,
        modal: Number(master.modal) || 0,
        tier_label: infoHarga.labelTier,
        stok_toko: round2(master.stok_toko)
      }
    })

    setKeranjang(itemsTerbaru)
    setPelangganTerpilih(bill.pelanggan || null)
    setModeTransaksi(modeBill)
    setDiskonPersen(modeBill === 'eceran' ? (bill.diskonPersen || '') : '')
    setPakaiPoin(modeBill === 'eceran' ? Boolean(bill.pakaiPoin) : false)
    setKategoriAktif(modeBill === 'segel_500' ? 'Bibit' : 'Semua')
    setInputBibitMode('ml')
    setHoldBills(prev => prev.filter(b => b.id !== bill.id))
    setShowModalHold(false)
    setMobileView('keranjang')
  }

  const hapusHoldBill = async (bill) => {
    const konfirm = await Swal.fire({
      icon: 'warning',
      title: 'Hapus Hold Bill?',
      text: `Transaksi tertahan milik "${bill.nama}" akan dihapus.`,
      showCancelButton: true,
      confirmButtonText: 'Hapus',
      cancelButtonText: 'Batal',
      confirmButtonColor: '#ef4444'
    })
    if (!konfirm.isConfirmed) return
    setHoldBills(prev => prev.filter(b => b.id !== bill.id))
  }

  // ==================== CETAK STRUK (OTOMATIS BLUETOOTH DI APK / HTML DI WEB) ====================
  const cetakStrukHtml = (dataTrx, isCetakUlang = false) => {
    const is80mm = pengaturanToko.ukuran_kertas === '80mm'
    const maxWidth = is80mm ? '76mm' : '48mm'
    const fontSize = is80mm ? '14px' : '11px'
    const subNoteSize = is80mm ? '11px' : '9px'
    const logoMaxWidth = is80mm ? '45mm' : '32mm'
    const logoRaw = String(pengaturanToko.logo_url || '').trim()
    const logoValid = pengaturanToko.tampilkan_logo_struk !== false &&
      (logoRaw.startsWith('data:image/') || logoRaw.startsWith('https://') || logoRaw.startsWith('http://'))
    const printWindow = window.open('', 'PRINT', 'height=600,width=400')

    if (!printWindow) return false

    const htmlContent = `
      <html>
        <head>
          <title>Struk - ${escapeHtml(pengaturanToko.nama_toko)}</title>
          <style>
            @page { margin: 0; size: auto; }
            body { font-family: 'Courier New', Courier, monospace; width: ${maxWidth}; margin: 0; padding: 0 5px; font-size: ${fontSize}; color: #000; line-height: 1.2; }
            .logo-wrap { text-align: center; margin: 4px 0 4px; }
            .logo { max-width: ${logoMaxWidth}; max-height: 22mm; width: auto; height: auto; object-fit: contain; filter: grayscale(100%) contrast(150%); display: inline-block; }
            h2 { text-align: center; margin: 4px 0; font-size: ${is80mm ? '18px' : '14px'}; text-transform: uppercase; }
            p { margin: 2px 0; } .center { text-align: center; } .divider { border-bottom: 1px dashed #000; margin: 5px 0; }
            .flex { display: flex; justify-content: space-between; } .bold { font-weight: bold; } .item-name { margin-bottom: 1px; }
            .sub-note { font-size: ${subNoteSize}; margin-bottom: 2px; }
            .meta { display: flex; gap: 4px; margin: 1px 0; } .meta-label { min-width: 5.5ch; }
            .info-struk { white-space: pre-line; font-size: ${is80mm ? '12px' : '10px'}; margin: 2px 0; }
          </style>
        </head>
        <body>
          ${logoValid ? `<div class="logo-wrap"><img id="struk-logo" src="${escapeHtml(logoRaw)}" alt="Logo" class="logo" /></div>` : ''}
          <h2>${escapeHtml(pengaturanToko.nama_toko)}</h2>
          ${pengaturanToko.info_struk ? `<p class="center info-struk">${escapeHtml(pengaturanToko.info_struk)}</p>` : ''}
          ${pengaturanToko.no_wa ? `<p class="center">WA: ${escapeHtml(pengaturanToko.no_wa)}</p>` : ''}
          <div class="divider"></div>
          <div class="meta"><span class="meta-label">Tgl</span><span>: ${escapeHtml(dataTrx.tanggal)}</span></div>
          <div class="meta"><span class="meta-label">Kasir</span><span>: ${escapeHtml(dataTrx.petugas || userNama)}</span></div>
          <div class="meta"><span class="meta-label">Plg</span><span>: ${escapeHtml(dataTrx.pelanggan)}</span></div>
          ${dataTrx.jenisPenjualan && dataTrx.jenisPenjualan !== 'Eceran' ? `<p class="bold">Jenis: ${escapeHtml(dataTrx.jenisPenjualan.toUpperCase())}</p>` : ''}
          <div class="divider"></div>

          ${(dataTrx.items || []).map(item => {
            const qtyNum = Number(item.qty) || 0
            const jualNum = Number(item.jual) || 0
            const qtyPerUnit = Number(item.qty_per_unit) || 1
            const qtyText = String(qtyNum).replace('.', ',')
            let infoSatuan = `${qtyText} ml`
            if (item.isSegel) {
              infoSatuan = `${qtyText} btl`
            } else if (item.kategori === 'Botol') {
              const labelUnit = escapeHtml(item.satuan_label || 'pcs')
              infoSatuan = qtyPerUnit > 1
                ? `${qtyText} ${labelUnit} (${round2(qtyNum * qtyPerUnit)} pcs)`
                : `${qtyText} ${labelUnit}`
            }
            const isNominal = item.mode_input === 'nominal'
            const selisihItem = isNominal ? Math.round(Number(item.selisih_pembulatan) || 0) : 0
            const subtotalItem = getSubtotalItemPOS(item)
            return `
              <div style="margin-bottom:3px;">
                <p class="item-name">${escapeHtml(item.nama)}${isNominal ? ' [Rp]' : ''}</p>
                <div class="flex">
                  <span>${infoSatuan} x${jualNum.toLocaleString('id-ID')}</span>
                  <span>${subtotalItem.toLocaleString('id-ID')}</span>
                </div>
                ${isNominal && selisihItem !== 0 ? `
                  <div class="flex sub-note">
                    <span>Termasuk bulatan</span>
                    <span>${selisihItem > 0 ? '+' : ''}${selisihItem.toLocaleString('id-ID')}</span>
                  </div>
                ` : ''}
              </div>
            `
          }).join('')}

          <div class="divider"></div>
          <div class="flex"><span>Subtotal:</span><span>${Math.round(Number(dataTrx.subTotal) || 0).toLocaleString('id-ID')}</span></div>
          ${(Number(dataTrx.selisihPembulatan) || 0) !== 0 ? `<div class="flex sub-note"><span>(Termasuk bulatan):</span><span>${dataTrx.selisihPembulatan > 0 ? '+' : ''}${Math.round(dataTrx.selisihPembulatan).toLocaleString('id-ID')}</span></div>` : ''}
          ${dataTrx.diskon > 0 ? `<div class="flex"><span>Diskon (${dataTrx.persenDiskon}%):</span><span>-${Math.round(dataTrx.diskon).toLocaleString('id-ID')}</span></div>` : ''}
          ${dataTrx.potonganPoin > 0 ? `<div class="flex"><span>Pot. Poin (${dataTrx.poinDipakai}pt):</span><span>-${Math.round(dataTrx.potonganPoin).toLocaleString('id-ID')}</span></div>` : ''}

          <div class="divider"></div>
          <div class="flex bold"><span>TOTAL:</span><span>${Math.round(Number(dataTrx.grandTotal) || 0).toLocaleString('id-ID')}</span></div>

          ${dataTrx.metode === 'Campuran' ? `
            <div class="flex"><span>Tunai:</span><span>${Math.round(dataTrx.tunaiDiterimaCampuran ?? dataTrx.omset_tunai ?? 0).toLocaleString('id-ID')}</span></div>
            <div class="flex"><span>${escapeHtml(dataTrx.metodeCampuranNonTunai || 'Non-Tunai')}:</span><span>${Math.round(dataTrx.omset_non_tunai || 0).toLocaleString('id-ID')}</span></div>
            <div class="flex"><span>Kembali:</span><span>${Math.round(dataTrx.kembalian || 0).toLocaleString('id-ID')}</span></div>
          ` : `
            <div class="flex"><span>Bayar (${escapeHtml(dataTrx.metode)}):</span><span>${Math.round(Number(dataTrx.uangDiterima) || 0).toLocaleString('id-ID')}</span></div>
            ${dataTrx.metode === 'Tunai' ? `<div class="flex"><span>Kembali:</span><span>${Math.round(dataTrx.kembalian || 0).toLocaleString('id-ID')}</span></div>` : ''}
          `}

          ${dataTrx.sisaPoin !== undefined && dataTrx.pelanggan !== 'Umum' ? `
            <div class="divider"></div>
            <div class="flex"><span>Sisa Poin Member:</span><span>${dataTrx.sisaPoin} Poin</span></div>
          ` : ''}

          ${isCetakUlang ? `<p class="center sub-note" style="margin-top:6px;">*Cetak Ulang Arsip Laporan</p>` : ''}
          <div class="divider"></div>
          <p class="center" style="margin-top:8px;">Terima Kasih</p>
          <p class="center">Barang yang sudah dibeli tidak dapat ditukar.</p>
          <br/><br/><br/><br/><br/>
        </body>
      </html>
    `
    printWindow.document.write(htmlContent)
    printWindow.document.close()
    printWindow.focus()

    let sudahCetak = false
    const jalankanCetak = () => {
      if (sudahCetak || printWindow.closed) return
      sudahCetak = true
      printWindow.addEventListener('afterprint', () => {
        try { printWindow.close() } catch { /* ignore */ }
      })
      setTimeout(() => {
        try { printWindow.print() } catch { /* ignore */ }
      }, 150)
    }

    if (logoValid) {
      const imgEl = printWindow.document.getElementById('struk-logo')
      if (imgEl && !imgEl.complete) {
        imgEl.addEventListener('load', jalankanCetak)
        imgEl.addEventListener('error', () => {
          imgEl.style.display = 'none'
          jalankanCetak()
        })
        setTimeout(jalankanCetak, 2500)
      } else {
        if (imgEl && imgEl.naturalWidth === 0) imgEl.style.display = 'none'
        jalankanCetak()
      }
    } else {
      jalankanCetak()
    }

    return true
  }

  const cetakStruk = async (
    dataTrx,
    { tampilkanPeringatanPopup = true, tampilkanLoading = false, isCetakUlang = false } = {}
  ) => {
    if (isPrinterNativeAvailable()) {
      if (tampilkanLoading) {
        Swal.fire({
          title: 'Mencetak Struk Bluetooth...',
          text: 'Pastikan printer thermal menyala & dekat dengan HP.',
          allowOutsideClick: false,
          didOpen: () => Swal.showLoading()
        })
      }
      try {
        await printStrukBluetooth(dataTrx, pengaturanToko, { isCetakUlang })
        if (tampilkanLoading) {
          Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: 'Struk berhasil dicetak!',
            showConfirmButton: false,
            timer: 1800
          })
        }
        return { ok: true, mode: 'bluetooth', error: '' }
      } catch (err) {
        const pesan = err?.message || 'Gagal menghubungi printer thermal Bluetooth.'
        if (tampilkanPeringatanPopup) {
          await Swal.fire({
            icon: 'warning',
            title: 'Gagal Cetak Bluetooth',
            html: `<div style="font-size:13px; color:#334155; line-height:1.5;">
              <p>${escapeHtml(pesan)}</p>
              <p style="margin-top:8px; font-size:11px; color:#64748b;">Periksa printer &amp; sambungan lewat tombol <b>Printer</b> di bagian atas kasir, lalu cetak ulang dari menu <b>Riwayat</b>.</p>
            </div>`,
            confirmButtonColor: '#d97706',
            confirmButtonText: 'OK'
          })
        }
        return { ok: false, mode: 'bluetooth', error: pesan }
      }
    }

    // Dijalankan sinkron sebelum await apa pun agar user gesture tidak dianggap pop-up liar oleh browser
    const berhasil = cetakStrukHtml(dataTrx, isCetakUlang)
    if (!berhasil && tampilkanPeringatanPopup) {
      await Swal.fire({
        icon: 'warning',
        title: 'Pop-up Diblokir Browser',
        text: 'Transaksi sudah tersimpan. Izinkan pop-up untuk mencetak struk, lalu gunakan tombol Cetak di menu Riwayat.'
      })
    }
    return {
      ok: berhasil,
      mode: 'html',
      error: berhasil ? '' : 'Pop-up cetak diblokir browser.'
    }
  }

  const cetakStrukUlang = async (trx) => {
    const subTotalTrx = (Number(trx.omset) || 0) + (Number(trx.diskon) || 0) + (Number(trx.potongan_poin) || 0)
    const tanggalFormat = new Date(trx.tanggal).toLocaleString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    const nonTunaiNominal = Number(trx.omset_non_tunai) || ((Number(trx.omset_qris) || 0) + (Number(trx.omset_transfer) || 0))
    const metodeNonTunaiLabel = trx.metode_non_tunai || (Number(trx.omset_qris) > 0 ? 'QRIS' : Number(trx.omset_transfer) > 0 ? 'Transfer' : 'Non-Tunai')
    const uangDiterimaTersimpan = trx.uang_diterima !== undefined ? Number(trx.uang_diterima) : (Number(trx.omset) || 0)
    const kembalianTersimpan = trx.kembalian !== undefined ? Number(trx.kembalian) : 0
    const tunaiDiterimaCampuran = trx.metode === 'Campuran'
      ? Math.max(0, uangDiterimaTersimpan - nonTunaiNominal)
      : (Number(trx.omset_tunai) || 0)

    const dataTrxStruk = {
      tanggal: tanggalFormat,
      petugas: trx.petugas || userNama,
      pelanggan: trx.pelanggan || 'Umum',
      jenisPenjualan: trx.jenis_penjualan || 'Eceran',
      items: trx.items || [],
      subTotal: subTotalTrx,
      selisihPembulatan: Number(trx.selisih_pembulatan) || 0,
      diskon: Number(trx.diskon) || 0,
      persenDiskon: Number(trx.diskon_persen) || 0,
      potonganPoin: Number(trx.potongan_poin) || 0,
      poinDipakai: Number(trx.poin_dipakai) || 0,
      sisaPoin: trx.sisa_poin !== undefined ? Number(trx.sisa_poin) : undefined,
      grandTotal: Number(trx.omset) || 0,
      metode: trx.metode || 'Tunai',
      kembalian: kembalianTersimpan,
      omset_tunai: Number(trx.omset_tunai) || 0,
      tunaiDiterimaCampuran,
      omset_non_tunai: nonTunaiNominal,
      metodeCampuranNonTunai: metodeNonTunaiLabel,
      uangDiterima: uangDiterimaTersimpan
    }

    await cetakStruk(dataTrxStruk, {
      tampilkanPeringatanPopup: true,
      tampilkanLoading: isPrinterNativeAvailable(),
      isCetakUlang: true
    })
  }

  const handleProsesBayar = async (shouldPrint = true) => {
    if (sedangBayar) return
    if (keranjang.length === 0) return
    if (keranjang.some(i => parseQty(i.qty) <= 0)) {
      return Swal.fire({ icon: 'warning', title: 'Jumlah Item Tidak Valid', text: 'Pastikan semua item di keranjang memiliki jumlah lebih dari 0.' })
    }
    if (grandTotal > 0 && (isUangKurang || isNonTunaiBerlebih || isCampuranTidakValid)) return

    const stokTokoCek = {}
    const stokGudangCek = {}
    for (const item of keranjang) {
      const qtyNum = parseQty(item.qty)
      if (item.isSegel) {
        const targetId = item.real_id
        const qtyMl = round2((Number(item.berat_ml) || 500) * qtyNum)
        stokGudangCek[targetId] = round2((stokGudangCek[targetId] || 0) + qtyMl)
      } else {
        const targetId = item.real_id || item.id
        const qtyPerUnit = item.kategori === 'Botol' ? (Number(item.qty_per_unit) || 1) : 1
        const qtyPotong = round2(qtyNum * qtyPerUnit)
        stokTokoCek[targetId] = round2((stokTokoCek[targetId] || 0) + qtyPotong)
      }
    }

    const cariNamaItem = (id, isSegel) => {
      const found = keranjang.find(i => (isSegel ? i.isSegel && i.real_id === id : !i.isSegel && (i.real_id || i.id) === id))
      return found?.nama || id
    }

    for (const [id, butuh] of Object.entries(stokTokoCek)) {
      const master = produkList.find(p => p.id === id)
      if (!master) {
        return Swal.fire({
          icon: 'warning',
          title: 'Produk Tidak Ditemukan!',
          text: `Produk "${cariNamaItem(id, false)}" sudah dihapus dari database. Hapus item tersebut dari keranjang terlebih dahulu.`
        })
      }
      const tersedia = round2(master.stok_toko)
      if (butuh > tersedia) {
        return Swal.fire({
          icon: 'warning',
          title: 'Stok Toko Berubah!',
          text: `Stok "${master.nama}" tinggal ${tersedia}, tidak cukup untuk kebutuhan ${butuh}. Sesuaikan jumlah di keranjang terlebih dahulu.`
        })
      }
    }

    for (const [id, butuh] of Object.entries(stokGudangCek)) {
      const master = produkList.find(p => p.id === id)
      if (!master) {
        return Swal.fire({
          icon: 'warning',
          title: 'Produk Tidak Ditemukan!',
          text: `Produk "${cariNamaItem(id, true)}" sudah dihapus dari database. Hapus item tersebut dari keranjang terlebih dahulu.`
        })
      }
      const tersedia = round2(master.stok_gudang)
      if (butuh > tersedia) {
        return Swal.fire({
          icon: 'warning',
          title: 'Stok Gudang Berubah!',
          text: `Stok gudang "${master.nama}" tinggal ${tersedia} ml, tidak cukup untuk kebutuhan ${butuh} ml.`
        })
      }
    }

    const metodeFinal = grandTotal === 0 ? 'Tunai' : metodeBayar
    const memberSnapshot = pelangganAktif ? { ...pelangganAktif } : null
    const isModeGrosirSnapshot = isModeGrosir
    const isMemberEceranSnapshot = Boolean(memberSnapshot && !isModeGrosirSnapshot)
    const isMemberGrosirSnapshot = Boolean(memberSnapshot && isModeGrosirSnapshot)
    const poinAwalSnapshot = poinAwalPelanggan
    const poinDidapatSnapshot = poinDidapat
    const poinDigunakanSnapshot = poinDigunakan
    const potonganPoinSnapshot = potonganPoinRp
    const poinDisimpanSengajaSnapshot = bisaTukarPoin && !pakaiPoin
    const grandTotalSnapshot = grandTotal
    const kembalianSnapshot = grandTotal === 0 ? 0 : kembalianTrx
    const metodeCampuranLabelSnapshot = metodeCampuranNonTunai

    let omset_tunai = 0
    let omset_qris = 0
    let omset_transfer = 0
    let omset_non_tunai = 0
    let uangDiterimaFinal = 0

    if (grandTotal === 0) {
      omset_tunai = 0
      uangDiterimaFinal = 0
    } else if (metodeFinal === 'Tunai') {
      omset_tunai = grandTotal
      uangDiterimaFinal = nominalDiterima
    } else if (metodeFinal === 'QRIS') {
      omset_qris = grandTotal
      uangDiterimaFinal = grandTotal
    } else if (metodeFinal === 'Transfer') {
      omset_transfer = grandTotal
      uangDiterimaFinal = grandTotal
    } else if (metodeFinal === 'Campuran') {
      omset_non_tunai = nominalNonTunaiCampuran
      omset_tunai = Math.max(0, grandTotal - omset_non_tunai)
      uangDiterimaFinal = totalDiterima
      if (metodeCampuranLabelSnapshot === 'QRIS') omset_qris = omset_non_tunai
      else omset_transfer = omset_non_tunai
    }

    setSedangBayar(true)
    Swal.fire({ title: 'Menyimpan Transaksi...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })

    try {
      const waktuTrx = new Date()

      const keranjangFinal = keranjang.map(item => {
        const qtyNum = parseQty(item.qty)
        const qtyPerUnit = item.kategori === 'Botol' ? (Number(item.qty_per_unit) || 1) : 1
        return {
          ...item,
          qty: qtyNum,
          qty_pcs: round2(qtyNum * qtyPerUnit)
        }
      })

      const labelJenisPenjualan = {
        eceran: 'Eceran',
        lusinan: 'Grosir Lusinan',
        grosir_50: 'Grosir 50-100ml',
        grosir_250: 'Grosir 250ml Up',
        segel_500: 'Grosir Segel 500ml'
      }[modeTransaksi] || 'Eceran'

      const labelPelangganStruk = memberSnapshot
        ? `${memberSnapshot.nomor_pelanggan ? `[${memberSnapshot.nomor_pelanggan}] ` : ''}${memberSnapshot.nama}`
        : 'Umum'

      const baseDbPayload = {
        tanggal: waktuTrx.toISOString(),
        sumber: 'Toko (Kasir)',
        jenis_penjualan: labelJenisPenjualan,
        petugas: userNama,
        metode: metodeFinal,
        omset: grandTotalSnapshot,
        modal: totalModal,
        laba_kotor: labaKotor,
        dana_operasional: totalUp,
        total_ml_bibit: totalCairanBibit,
        selisih_pembulatan: totalSelisihPembulatan,
        laba_bersih: labaBersihFinal,
        laba: labaBersihFinal,
        diskon: nominalDiskon,
        diskon_persen: persenAktif,
        potongan_poin: potonganPoinSnapshot,
        poin_dipakai: poinDigunakanSnapshot,
        poin_didapat: poinDidapatSnapshot,
        uang_diterima: uangDiterimaFinal,
        kembalian: kembalianSnapshot,
        pelanggan: labelPelangganStruk,
        pelanggan_id: memberSnapshot ? memberSnapshot.id : '',
        nomor_pelanggan: memberSnapshot?.nomor_pelanggan || '',
        items: keranjangFinal,
        is_rekapan_shift: false,
        omset_tunai,
        omset_qris,
        omset_transfer,
        omset_non_tunai,
        metode_non_tunai: metodeFinal === 'Campuran' ? metodeCampuranLabelSnapshot : ''
      }

      const trxResult = await runTransaction(db, async (transaction) => {
        const allProdukIds = [...new Set([...Object.keys(stokTokoCek), ...Object.keys(stokGudangCek)])]
        const produkSnaps = await Promise.all(
          allProdukIds.map(id => transaction.get(doc(db, 'produk', id)))
        )

        const memberRef = memberSnapshot ? doc(db, 'pelanggan', memberSnapshot.id) : null
        const memberSnap = memberRef ? await transaction.get(memberRef) : null

        const produkMap = {}
        allProdukIds.forEach((id, idx) => {
          produkMap[id] = produkSnaps[idx]
        })

        for (const [id, butuh] of Object.entries(stokTokoCek)) {
          const snap = produkMap[id]
          if (!snap.exists()) {
            throw new Error(`Produk "${cariNamaItem(id, false)}" sudah dihapus dari database. Hapus item tersebut dari keranjang.`)
          }
          const tersedia = round2(snap.data().stok_toko)
          if (butuh > tersedia) {
            throw new Error(`Stok "${snap.data().nama || cariNamaItem(id, false)}" tinggal ${tersedia}, tidak cukup untuk kebutuhan ${butuh}.`)
          }
        }

        for (const [id, butuh] of Object.entries(stokGudangCek)) {
          const snap = produkMap[id]
          if (!snap.exists()) {
            throw new Error(`Produk "${cariNamaItem(id, true)}" sudah dihapus dari database. Hapus item tersebut dari keranjang.`)
          }
          const tersedia = round2(snap.data().stok_gudang)
          if (butuh > tersedia) {
            throw new Error(`Stok gudang "${snap.data().nama || cariNamaItem(id, true)}" tinggal ${tersedia} ml, tidak cukup untuk kebutuhan ${butuh} ml.`)
          }
        }

        let poinAwalFinal = 0
        let sisaPoinAkhirFinal = 0
        if (memberSnapshot) {
          if (!memberSnap.exists()) {
            throw new Error(`Data member "${memberSnapshot.nama || 'terpilih'}" tidak ditemukan di database (mungkin sudah dihapus). Pilih ulang pelanggan atau kosongkan ke Tamu Umum.`)
          }
          poinAwalFinal = Math.max(0, Math.round(Number(memberSnap.data().poin) || 0))
          if (!isModeGrosirSnapshot) {
            const totalAkumulasiFinal = poinAwalFinal + poinDidapatSnapshot
            if (totalAkumulasiFinal < poinDigunakanSnapshot) {
              throw new Error(`Poin member berubah di perangkat lain (poin saat ini ${poinAwalFinal} pt, tidak cukup untuk potongan ${poinDigunakanSnapshot} pt). Tutup modal bayar lalu cek ulang nota.`)
            }
            sisaPoinAkhirFinal = totalAkumulasiFinal - poinDigunakanSnapshot
          } else {
            sisaPoinAkhirFinal = poinAwalFinal
          }
        }

        const trxRef = doc(collection(db, 'transaksi'))
        transaction.set(trxRef, {
          ...baseDbPayload,
          poin_awal: memberSnapshot ? poinAwalFinal : 0,
          sisa_poin: memberSnapshot ? sisaPoinAkhirFinal : 0
        })

        for (const id of allProdukIds) {
          const updateProduk = {}
          if (stokTokoCek[id] > 0) updateProduk.stok_toko = increment(-round2(stokTokoCek[id]))
          if (stokGudangCek[id] > 0) updateProduk.stok_gudang = increment(-round2(stokGudangCek[id]))
          if (Object.keys(updateProduk).length > 0) {
            transaction.update(doc(db, 'produk', id), updateProduk)
          }
        }

        if (memberRef) {
          if (!isModeGrosirSnapshot) {
            transaction.update(memberRef, {
              poin: sisaPoinAkhirFinal,
              total_belanja: increment(grandTotalSnapshot)
            })
          } else {
            transaction.update(memberRef, {
              total_belanja: increment(grandTotalSnapshot)
            })
          }
        }

        return { poinAwalFinal, sisaPoinAkhirFinal }
      })

      const { poinAwalFinal, sisaPoinAkhirFinal } = trxResult

      const dataTrxStruk = {
        tanggal: waktuTrx.toLocaleString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
        petugas: userNama,
        pelanggan: labelPelangganStruk,
        jenisPenjualan: labelJenisPenjualan,
        items: [...keranjangFinal],
        subTotal,
        selisihPembulatan: totalSelisihPembulatan,
        diskon: nominalDiskon,
        persenDiskon: persenAktif,
        potonganPoin: potonganPoinSnapshot,
        poinDipakai: poinDigunakanSnapshot,
        sisaPoin: memberSnapshot ? sisaPoinAkhirFinal : undefined,
        grandTotal: grandTotalSnapshot,
        metode: metodeFinal,
        kembalian: kembalianSnapshot,
        omset_tunai,
        tunaiDiterimaCampuran: metodeFinal === 'Campuran' ? nominalDiterima : omset_tunai,
        omset_non_tunai,
        metodeCampuranNonTunai: metodeCampuranLabelSnapshot,
        uangDiterima: uangDiterimaFinal
      }

      setShowModalBayar(false)
      setKeranjang([])
      setPelangganTerpilih(null)
      setDiskonPersen('')
      setPakaiPoin(false)
      setModeTransaksi('eceran')
      setKategoriAktif('Semua')
      setInputBibitMode('ml')
      resetStatePembayaran()
      setMobileView('produk')

      const isNativeBt = isPrinterNativeAvailable()
      let hasilCetak = { ok: true, mode: isNativeBt ? 'bluetooth' : 'html', error: '' }

      if (!isMemberEceranSnapshot && shouldPrint) {
        if (isNativeBt) {
          Swal.fire({
            title: 'Mencetak Struk Bluetooth...',
            text: 'Transaksi sudah tersimpan. Mengirim struk ke printer...',
            allowOutsideClick: false,
            didOpen: () => Swal.showLoading()
          })
        }
        hasilCetak = await cetakStruk(dataTrxStruk, {
          tampilkanPeringatanPopup: false,
          tampilkanLoading: false,
          isCetakUlang: false
        })
      }

      const rincianMetodeHtml = (() => {
        if (grandTotalSnapshot === 0) {
          return `<div style="display:flex; justify-content:space-between;"><span>Pembayaran:</span><b>Rp 0 (Lunas)</b></div>`
        }
        if (metodeFinal === 'Campuran') {
          return `
            <div style="display:flex; justify-content:space-between;"><span>Metode:</span><b>Campuran (Tunai + ${escapeHtml(metodeCampuranLabelSnapshot)})</b></div>
            <div style="display:flex; justify-content:space-between;"><span>${escapeHtml(metodeCampuranLabelSnapshot)}:</span><b>Rp ${omset_non_tunai.toLocaleString('id-ID')}</b></div>
            <div style="display:flex; justify-content:space-between;"><span>Tunai Diterima:</span><b>Rp ${nominalDiterima.toLocaleString('id-ID')}</b></div>
            <div style="display:flex; justify-content:space-between; color:#059669;"><span>Kembalian:</span><b>Rp ${kembalianSnapshot.toLocaleString('id-ID')}</b></div>
          `
        }
        if (metodeFinal === 'Tunai') {
          return `
            <div style="display:flex; justify-content:space-between;"><span>Metode:</span><b>Tunai</b></div>
            <div style="display:flex; justify-content:space-between;"><span>Uang Diterima:</span><b>Rp ${uangDiterimaFinal.toLocaleString('id-ID')}</b></div>
            <div style="display:flex; justify-content:space-between; color:#059669;"><span>Kembalian:</span><b>Rp ${kembalianSnapshot.toLocaleString('id-ID')}</b></div>
          `
        }
        return `
          <div style="display:flex; justify-content:space-between;"><span>Metode:</span><b>${escapeHtml(metodeFinal)}</b></div>
          <div style="display:flex; justify-content:space-between;"><span>Total Dibayar:</span><b>Rp ${grandTotalSnapshot.toLocaleString('id-ID')}</b></div>
        `
      })()

      if (isMemberEceranSnapshot) {
        const namaMember = escapeHtml(memberSnapshot.nama || 'Member')
        const judulLabel = potonganPoinSnapshot > 0 ? 'Sisa Poin' : 'Total Poin Sekarang'
        const pesanInfoPoin = sisaPoinAkhirFinal >= 10
          ? 'Poin siap digunakan pada transaksi berikutnya.'
          : sisaPoinAkhirFinal === 0
            ? 'Kumpulkan 10 poin lagi untuk potongan Rp 10.000.'
            : `Kurang ${10 - sisaPoinAkhirFinal} poin lagi untuk potongan Rp 10.000.`
        const infoSinkronPoin = poinAwalFinal !== poinAwalSnapshot
          ? `<div style="margin-top:6px; font-size:11px; color:#0369a1; font-weight:700;">ℹ️ Poin awal disinkronkan dari server (${poinAwalSnapshot} → ${poinAwalFinal} pt).</div>`
          : ''

        const hasilMemberModal = await Swal.fire({
          icon: 'success',
          title: 'Transaksi Berhasil!',
          html: `
            <div style="font-size:14px; color:#334155; line-height:1.5;">
              <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:10px 12px; text-align:left; font-size:13px; margin-bottom:10px;">
                <div style="display:flex; justify-content:space-between; margin-bottom:3px;"><span>Total Tagihan:</span><b>Rp ${grandTotalSnapshot.toLocaleString('id-ID')}</b></div>
                ${rincianMetodeHtml}
              </div>
              <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:10px 12px; text-align:left; font-size:13px;">
                <div style="display:flex; justify-content:space-between;"><span>Poin Awal:</span><b>${poinAwalFinal} Poin</b></div>
                <div style="display:flex; justify-content:space-between; color:#059669;"><span>Poin Masuk:</span><b>+${poinDidapatSnapshot} Poin</b></div>
                ${potonganPoinSnapshot > 0
                  ? `<div style="display:flex; justify-content:space-between; color:#d97706;"><span>Tukar Poin:</span><b>-${poinDigunakanSnapshot} Poin (-Rp ${potonganPoinSnapshot.toLocaleString('id-ID')})</b></div>`
                  : poinDisimpanSengajaSnapshot
                    ? `<div style="display:flex; justify-content:space-between; color:#0369a1;"><span>Status Poin:</span><b>Disimpan (tanpa potongan)</b></div>`
                    : ''
                }
                ${infoSinkronPoin}
              </div>
              <div style="margin-top:12px; background:#ecfdf5; border:2px solid #10b981; border-radius:14px; padding:12px;">
                <div style="font-size:12px; font-weight:700; color:#047857; text-transform:uppercase; letter-spacing:0.5px;">
                  ${judulLabel} ${namaMember}
                </div>
                <div style="font-size:32px; font-weight:900; color:#059669; margin-top:4px;">
                  ${sisaPoinAkhirFinal} Poin
                </div>
                <div style="font-size:11px; font-weight:700; color:#047857; margin-top:4px;">
                  ${pesanInfoPoin}
                </div>
              </div>
            </div>
          `,
          confirmButtonColor: shouldPrint ? '#4f46e5' : '#059669',
          confirmButtonText: shouldPrint ? '🖨️ Cetak Struk & Selesai' : 'OK, Selesai',
          showDenyButton: true,
          denyButtonColor: shouldPrint ? '#64748b' : '#4f46e5',
          denyButtonText: shouldPrint ? 'Tutup Tanpa Cetak' : '🖨️ Cetak Struk',
          showLoaderOnConfirm: shouldPrint,
          showLoaderOnDeny: !shouldPrint,
          preConfirm: async () => {
            if (!shouldPrint) return true
            const res = await cetakStruk(dataTrxStruk, {
              tampilkanPeringatanPopup: false,
              tampilkanLoading: false,
              isCetakUlang: false
            })
            if (!res.ok) {
              Swal.showValidationMessage(
                res.mode === 'bluetooth'
                  ? `Gagal cetak Bluetooth: ${res.error} (cek lewat tombol Printer, atau pilih Tutup Tanpa Cetak lalu cetak ulang di Riwayat)`
                  : 'Pop-up cetak diblokir browser. Izinkan pop-up lalu klik lagi, atau pilih Tutup Tanpa Cetak lalu cetak ulang dari menu Riwayat.'
              )
              return false
            }
            return true
          },
          preDeny: async () => {
            if (shouldPrint) return true
            const res = await cetakStruk(dataTrxStruk, {
              tampilkanPeringatanPopup: false,
              tampilkanLoading: false,
              isCetakUlang: false
            })
            if (!res.ok) {
              Swal.showValidationMessage(
                res.mode === 'bluetooth'
                  ? `Gagal cetak Bluetooth: ${res.error}`
                  : 'Pop-up cetak diblokir browser. Izinkan pop-up lalu klik lagi, atau cetak ulang dari menu Riwayat.'
              )
              return false
            }
            return true
          },
          allowOutsideClick: false
        })

        if ((shouldPrint && hasilMemberModal.isConfirmed) || (!shouldPrint && hasilMemberModal.isDenied)) {
          Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: isNativeBt ? 'Struk dikirim ke printer Bluetooth!' : 'Struk siap dicetak!',
            showConfirmButton: false,
            timer: 1800
          })
        }
      } else if (shouldPrint && !hasilCetak.ok) {
        const isBtError = hasilCetak.mode === 'bluetooth'
        const hasilGagal = await Swal.fire({
          icon: 'warning',
          title: isBtError ? 'Tersimpan (Gagal Cetak Bluetooth)' : 'Tersimpan (Pop-up Diblokir)',
          html: `
            <div style="font-size:13px; color:#334155; text-align:left; line-height:1.5;">
              <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:10px 12px; margin-bottom:10px;">
                <div style="display:flex; justify-content:space-between;"><span>Total Tagihan:</span><b>Rp ${grandTotalSnapshot.toLocaleString('id-ID')}</b></div>
                ${rincianMetodeHtml}
              </div>
              ${isMemberGrosirSnapshot ? `<p style="color:#7e22ce; font-weight:700; margin-bottom:8px;">ℹ️ Mode Grosir: total belanja member diperbarui (poin tidak berubah: ${poinAwalFinal} Poin).</p>` : ''}
              <p style="color:#b45309; font-weight:700; margin-bottom:6px;">${escapeHtml(hasilCetak.error)}</p>
              <p>Transaksi sudah tersimpan. ${isBtError ? 'Pastikan printer menyala / sudah dipilih lewat tombol Printer di kasir, lalu tekan Coba Cetak Lagi atau cetak ulang dari Riwayat.' : 'Tekan tombol cetak di bawah atau cetak ulang dari menu Riwayat.'}</p>
            </div>
          `,
          confirmButtonColor: '#d97706',
          confirmButtonText: 'OK',
          showDenyButton: true,
          denyButtonColor: '#4f46e5',
          denyButtonText: '🖨️ Coba Cetak Lagi',
          showLoaderOnDeny: true,
          preDeny: async () => {
            const retryRes = await cetakStruk(dataTrxStruk, {
              tampilkanPeringatanPopup: false,
              tampilkanLoading: false,
              isCetakUlang: false
            })
            if (!retryRes.ok) {
              Swal.showValidationMessage(retryRes.error || 'Gagal mencetak struk.')
              return false
            }
            return true
          },
          allowOutsideClick: false
        })

        if (hasilGagal.isDenied) {
          Swal.fire({
            toast: true,
            position: 'top-end',
            icon: 'success',
            title: isBtError ? 'Struk dikirim ke printer Bluetooth!' : 'Struk siap dicetak!',
            showConfirmButton: false,
            timer: 1800
          })
        }
      } else {
        const labelMetodeToast = grandTotalSnapshot === 0 ? 'Rp 0' : metodeFinal
        const pesanToast = isMemberGrosirSnapshot
          ? `Tersimpan (${labelMetodeToast}) — Mode Grosir tanpa perubahan poin.`
          : shouldPrint
            ? `Tersimpan (${labelMetodeToast}) & Struk Dicetak!`
            : `Transaksi (${labelMetodeToast}) Tersimpan!`

        Swal.fire({
          toast: true,
          position: 'top-end',
          icon: 'success',
          title: pesanToast,
          timer: 2000,
          showConfirmButton: false
        })
      }
    } catch (error) {
      Swal.fire({ icon: 'error', title: 'Gagal', text: error.message })
    } finally {
      setSedangBayar(false)
    }
  }

  const produkTampil = produkList
    .filter(p => {
      if (modeTransaksi === 'segel_500' && p.kategori !== 'Bibit') return false
      const cocokKategori = kategoriAktif === 'Semua' ? true : p.kategori === kategoriAktif
      const kata = pencarianProduk.toLowerCase()
      const cocokCari =
        (p.nama || '').toLowerCase().includes(kata) ||
        (p.pabrik || '').toLowerCase().includes(kata) ||
        (p.jenis || '').toLowerCase().includes(kata)
      return cocokKategori && cocokCari
    })
    .sort((a, b) => {
      const isSegelMode = modeTransaksi === 'segel_500'
      const stokA = isSegelMode ? round2(a.stok_gudang) : round2(a.stok_toko)
      const stokB = isSegelMode ? round2(b.stok_gudang) : round2(b.stok_toko)
      const habisA = isSegelMode ? stokA < 500 : stokA <= 0
      const habisB = isSegelMode ? stokB < 500 : stokB <= 0
      if (habisA && !habisB) return 1
      if (!habisA && habisB) return -1
      return stokA - stokB
    })

  const pelangganTampil = pelangganList.filter(p => {
    const kataKunci = pencarianPelanggan.toLowerCase()
    return (
      (p.nomor_pelanggan || '').toLowerCase().includes(kataKunci) ||
      (p.nama || '').toLowerCase().includes(kataKunci) ||
      (p.no_hp || '').toLowerCase().includes(kataKunci) ||
      (p.alamat || '').toLowerCase().includes(kataKunci)
    )
  })

  const daftarBotolProduk = produkList.filter(p => p.kategori === 'Botol')
  const daftarCampuranProduk = produkList.filter(p => p.kategori === 'Campuran')
  const botolDiKeranjangMap = keranjang
    .filter(i => i.kategori === 'Botol' && !i.isSegel)
    .reduce((acc, i) => {
      const id = i.real_id || i.id
      acc[id] = round2((acc[id] || 0) + parseQty(i.qty) * (Number(i.qty_per_unit) || 1))
      return acc
    }, {})
  const campuranDiKeranjangMap = keranjang
    .filter(i => i.kategori === 'Campuran' && !i.isSegel)
    .reduce((acc, i) => {
      const id = i.real_id || i.id
      acc[id] = round2((acc[id] || 0) + parseQty(i.qty))
      return acc
    }, {})

  const tombolBayarNonaktif = sedangBayar || (grandTotal > 0 && (isUangKurang || isNonTunaiBerlebih || isCampuranTidakValid))

  // Kalkulasi selisih fisik pada modal tutup shift
  const totalFisikSeharusnyaShift = statusLaci?.isOpen
    ? (Number(statusLaci.modal_awal) || 0) + estimasiTunaiBaru - pengeluaranShiftIni
    : 0
  const adaInputTutupShift = formTutupShift.setoran !== '' || formTutupShift.sisaLaci !== ''
  const totalFisikDiinputShift = parseRibuan(formTutupShift.setoran) + parseRibuan(formTutupShift.sisaLaci)
  const selisihTutupShift = totalFisikDiinputShift - totalFisikSeharusnyaShift

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative overflow-hidden">
      <div className="bg-slate-900 text-white shadow-lg px-3 py-2.5 md:px-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 z-10 flex-shrink-0">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 p-2 rounded-lg transition-colors border border-slate-700 shadow-sm shrink-0">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <h1 className="text-lg md:text-xl font-bold tracking-wide truncate">Mesin Kasir</h1>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto hide-scrollbar pb-1 sm:pb-0">
          {statusLaci && statusLaci.isOpen ? (
            <button onClick={() => setShowModalShift(true)} className="bg-red-500 hover:bg-red-600 text-white px-3 sm:px-4 py-1.5 rounded-lg font-bold text-[10px] sm:text-xs shadow-md transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 border border-red-600">
              <span className="text-sm">🔒</span> Tutup Shift
            </button>
          ) : (
            <span className="bg-red-500/20 text-red-300 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider border border-red-500/50 animate-pulse flex items-center gap-1 shrink-0">
              🔒 Laci Terkunci
            </span>
          )}

          {statusLaci?.isOpen && (
            <>
              <button onClick={() => { segarkanStatusPrinter(); setShowModalRiwayatShift(true) }} className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 sm:px-4 py-1.5 rounded-lg font-bold text-[10px] sm:text-xs border border-slate-700 transition-colors flex items-center gap-1.5 shadow-sm whitespace-nowrap shrink-0">
                <span className="text-sm">🧾</span> Riwayat
              </button>

              <button onClick={() => setShowModalPengeluaranToko(true)} className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 sm:px-4 py-1.5 rounded-lg font-bold text-[10px] sm:text-xs border border-slate-700 transition-colors flex items-center gap-1.5 shadow-sm whitespace-nowrap shrink-0">
                <span className="text-sm">💸</span> Keluar
              </button>
            </>
          )}

          <button onClick={() => setShowModalHold(true)} className="bg-amber-500/20 text-amber-300 hover:bg-amber-500/40 px-3 sm:px-4 py-1.5 rounded-lg font-bold text-[10px] sm:text-xs border border-amber-500/50 transition-colors flex items-center gap-1.5 shadow-sm whitespace-nowrap shrink-0">
            <span className="text-sm">⏳</span> Hold
            {holdBills.length > 0 && <span className="bg-amber-500 text-white px-1.5 py-0.5 rounded-md text-[9px] sm:text-[10px] shadow-sm ml-1">{holdBills.length}</span>}
          </button>

          {isPrinterNativeAvailable() && (
            <button
              type="button"
              onClick={bukaModalPrinter}
              className={`px-3 sm:px-4 py-1.5 rounded-lg font-bold text-[10px] sm:text-xs border transition-colors flex items-center gap-1.5 shadow-sm whitespace-nowrap shrink-0 ${
                savedPrinter
                  ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/35 border-emerald-500/50'
                  : 'bg-amber-500/20 text-amber-200 hover:bg-amber-500/35 border-amber-400/60'
              }`}
              title={savedPrinter ? `Printer aktif: ${savedPrinter.name}` : 'Pilih printer thermal Bluetooth'}
            >
              <span className="text-sm">🖨️</span>
              <span>{savedPrinter ? 'Printer' : 'Pilih Printer'}</span>
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  savedPrinter ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                }`}
              />
            </button>
          )}
        </div>
      </div>

      {statusLaci && !statusLaci.isOpen && (
        <div className="fixed inset-0 z-40 bg-slate-900/80 backdrop-blur-sm flex flex-col items-center justify-center p-4">
          <div className="bg-white p-8 rounded-3xl shadow-2xl max-w-sm w-full text-center border-t-8 border-emerald-500 animate-in zoom-in duration-300">
            <div className="text-6xl mb-4 animate-bounce">🏪</div>
            <h2 className="text-2xl font-black text-slate-800 mb-2">Mulai Shift Kasir</h2>
            <p className="text-xs text-slate-500 mb-5 font-medium">Bapak/Ibu <b>{userNama}</b>, silakan hitung fisik uang receh (modal awal) di laci Anda saat ini.</p>
            <div className="text-left mb-6">
              <label className="block text-xs font-bold text-slate-600 mb-1">Modal Awal / Receh Laci (Rp)</label>
              <input
                type="text"
                inputMode="numeric"
                value={modalLaciBaru}
                onChange={e => setModalLaciBaru(formatRibuan(e.target.value))}
                className="w-full bg-emerald-50 border border-emerald-300 p-4 rounded-xl font-black text-3xl text-emerald-800 text-center outline-none focus:ring-2 focus:ring-emerald-500"
                placeholder="0"
              />
              <p className="text-[9px] text-slate-400 mt-1.5 text-center">Ketik 0 jika laci Anda benar-benar kosong.</p>
            </div>
            <div className="flex flex-col gap-2">
              <button onClick={prosesBukaLaci} className="w-full bg-slate-800 hover:bg-slate-900 text-white font-bold py-4 rounded-xl shadow-lg transition-transform hover:-translate-y-1">Buka Laci & Mulai Jualan 🚀</button>
              {isPrinterNativeAvailable() && (
                <button
                  type="button"
                  onClick={bukaModalPrinter}
                  className={`w-full font-bold py-3 rounded-xl transition-colors text-xs border flex items-center justify-center gap-1.5 ${
                    savedPrinter
                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                  }`}
                >
                  <span>🖨️</span>
                  <span>{savedPrinter ? `Printer: ${savedPrinter.name} (Ganti)` : 'Pilih Printer Bluetooth Dulu'}</span>
                </button>
              )}
              <button onClick={() => navigate('/dashboard')} className="w-full bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold py-3 rounded-xl transition-colors text-sm">Kembali ke Beranda</button>
            </div>
          </div>
        </div>
      )}

      {showModalShift && statusLaci && statusLaci.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in duration-200 flex flex-col max-h-[90vh]">
            <div className="p-4 flex justify-between items-center text-white bg-red-500 shrink-0">
              <h3 className="font-bold text-lg leading-none">Tutup Shift Kasir</h3>
              <button onClick={() => setShowModalShift(false)} className="bg-white/20 hover:bg-white/40 rounded-full w-8 h-8 font-bold text-sm">X</button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div className="flex justify-between items-center border-b border-slate-200 pb-2 mb-2">
                  <span className="text-[10px] font-bold text-slate-500 uppercase">Modal Laci Tadi</span>
                  <span className="font-black text-slate-700">Rp {formatRibuanHTML(statusLaci.modal_awal)}</span>
                </div>

                <div className="flex justify-between items-center mb-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase">Tunai Masuk (Penjualan)</span>
                  <span className="font-black text-emerald-600">+ Rp {formatRibuanHTML(estimasiTunaiBaru)}</span>
                </div>

                <div className="flex justify-between items-center mb-1 border-b border-slate-200 pb-2">
                  <span className="text-[10px] font-bold text-slate-500 uppercase">Pengeluaran Laci (Toko)</span>
                  <span className="font-black text-rose-600">- Rp {formatRibuanHTML(pengeluaranShiftIni)}</span>
                </div>

                <div className="flex justify-between items-center mt-2">
                  <span className="text-[10px] font-black text-indigo-800 uppercase">TOTAL FISIK SEHARUSNYA:</span>
                  <span className="font-black text-indigo-700 text-lg">
                    Rp {formatRibuanHTML(totalFisikSeharusnyaShift)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Uang TUNAI Yang Disetorkan (Rp)</label>
                <p className="text-[9px] text-slate-400 mb-2">Hitung uang fisik yang akan diserahkan ke Owner.</p>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formTutupShift.setoran}
                  onChange={e => setFormTutupShift({ ...formTutupShift, setoran: formatRibuan(e.target.value) })}
                  className="w-full bg-slate-50 border border-slate-300 p-3 rounded-xl font-black text-xl text-slate-800 outline-none focus:border-red-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Uang Sisa Ditinggal di Laci (Rp)</label>
                <p className="text-[9px] text-slate-400 mb-2">Uang receh yang disisakan untuk modal kasir shift berikutnya.</p>
                <input
                  type="text"
                  inputMode="numeric"
                  value={formTutupShift.sisaLaci}
                  onChange={e => setFormTutupShift({ ...formTutupShift, sisaLaci: formatRibuan(e.target.value) })}
                  className="w-full bg-amber-50 border border-amber-300 p-3 rounded-xl font-black text-xl text-amber-800 outline-none focus:border-amber-500"
                />
              </div>

              {adaInputTutupShift && (
                <div className={`p-3 rounded-xl border text-xs flex justify-between items-center font-bold ${
                  selisihTutupShift === 0
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : selisihTutupShift > 0
                      ? 'bg-blue-50 border-blue-200 text-blue-700'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}>
                  <span>
                    {selisihTutupShift === 0 ? '✅ Uang Fisik Pas' : selisihTutupShift > 0 ? 'Lebih' : 'Kurang'}
                    {' '}(Total: Rp {formatRibuanHTML(totalFisikDiinputShift)})
                  </span>
                  <span className="font-black text-sm">
                    {selisihTutupShift === 0 ? 'Rp 0' : `${selisihTutupShift > 0 ? '+' : '-'}${formatRibuanHTML(Math.abs(selisihTutupShift))}`}
                  </span>
                </div>
              )}

              <button
                onClick={prosesTutupLaci}
                disabled={sedangTutupShift}
                className="w-full bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white font-bold py-4 rounded-xl shadow-md transition-colors mt-2 text-lg"
              >
                {sedangTutupShift ? 'Memproses...' : 'Tutup Shift & Rekap 🔒'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showModalRiwayatShift && statusLaci?.isOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in duration-200 flex flex-col h-[85vh]">
            <div className="bg-blue-600 p-4 flex justify-between items-center text-white shrink-0 gap-2">
              <h3 className="font-bold text-lg flex items-center gap-2 truncate"><span>🧾</span> Buku Kas Shift Anda</h3>
              <div className="flex items-center gap-2 shrink-0">
                {isPrinterNativeAvailable() && (
                  <button
                    type="button"
                    onClick={bukaModalPrinter}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black border transition-colors flex items-center gap-1 ${
                      savedPrinter
                        ? 'bg-white/20 hover:bg-white/30 border-white/30 text-white'
                        : 'bg-amber-400 hover:bg-amber-300 border-amber-200 text-slate-900'
                    }`}
                  >
                    <span>🖨️</span>
                    <span>{savedPrinter ? 'Printer' : 'Pilih'}</span>
                  </button>
                )}
                <button onClick={() => setShowModalRiwayatShift(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold text-sm">X</button>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-b border-slate-200 shrink-0 grid grid-cols-3 gap-2">
              <div className="bg-white p-2 rounded-lg border border-slate-200 text-center shadow-sm">
                <p className="text-[9px] font-bold text-slate-400 uppercase">Omset Tunai Masuk</p>
                <p className="font-black text-emerald-600 text-sm truncate">Rp {formatRibuanHTML(estimasiTunaiBaru)}</p>
              </div>

              <div className="bg-white p-2 rounded-lg border border-slate-200 text-center shadow-sm">
                <p className="text-[9px] font-bold text-slate-400 uppercase">Non-Tunai (QRIS/TF)</p>
                <p className="font-black text-indigo-600 text-sm truncate">
                  Rp {formatRibuanHTML(trxShiftIni.reduce((sum, t) => {
                    let nonTunai = 0
                    if (t.metode === 'Campuran') {
                      nonTunai = Number(t.omset_non_tunai) || ((Number(t.omset_qris) || 0) + (Number(t.omset_transfer) || 0))
                    } else if (t.metode === 'QRIS' || t.metode === 'Transfer') {
                      nonTunai = Number(t.omset) || 0
                    }
                    return sum + nonTunai
                  }, 0))}
                </p>
              </div>

              <div className="bg-white p-2 rounded-lg border border-slate-200 text-center shadow-sm">
                <p className="text-[9px] font-bold text-slate-400 uppercase">Uang Keluar Toko</p>
                <p className="font-black text-rose-600 text-sm truncate">-Rp {formatRibuanHTML(pengeluaranShiftIni)}</p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-6">
              <div>
                <h4 className="font-black text-slate-700 text-sm mb-3 flex items-center gap-2 border-b border-slate-200 pb-2"><span>💸</span> Riwayat Pengeluaran Shift Ini</h4>
                {pengeluaranShiftIniList.length === 0 ? (
                  <p className="text-xs text-slate-400 font-bold text-center py-4 bg-slate-50 rounded-xl border border-dashed">Belum ada pengeluaran dicatat.</p>
                ) : (
                  <div className="space-y-2">
                    {pengeluaranShiftIniList.map(p => (
                      <div key={p.id} className="bg-rose-50 border border-rose-100 p-3 rounded-xl flex justify-between items-center">
                        <div>
                          <p className="font-bold text-slate-800 text-xs">{p.keterangan}</p>
                          <p className="text-[9px] text-slate-500 mt-0.5">{new Date(p.tanggal).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</p>
                        </div>
                        <span className="font-black text-rose-600 text-sm">-Rp {formatRibuanHTML(p.nominal)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="font-black text-slate-700 text-sm mb-3 flex items-center gap-2 border-b border-slate-200 pb-2"><span>🛍️</span> Riwayat Penjualan Shift Ini</h4>
                {trxShiftIni.length === 0 ? (
                  <p className="text-xs text-slate-400 font-bold text-center py-4 bg-slate-50 rounded-xl border border-dashed">Belum ada transaksi berhasil.</p>
                ) : (
                  <div className="space-y-2">
                    {trxShiftIni.map(trx => (
                      <div key={trx.id} className="bg-white border border-slate-200 p-3 rounded-xl shadow-sm hover:border-indigo-300 transition-colors">
                        <div className="flex justify-between items-start mb-2">
                          <div>
                            <p className="font-bold text-slate-800 text-xs leading-none">
                              {trx.pelanggan || 'Umum'}
                              {trx.jenis_penjualan && trx.jenis_penjualan !== 'Eceran' && (
                                <span className="ml-1.5 bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded text-[9px] font-black">{trx.jenis_penjualan}</span>
                              )}
                            </p>
                            <p className="text-[9px] text-slate-400 mt-1">{new Date(trx.tanggal).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</p>
                          </div>
                          <button onClick={() => cetakStrukUlang(trx)} className="bg-indigo-50 text-indigo-600 hover:bg-indigo-100 text-[10px] font-bold px-2 py-1 rounded border border-indigo-100">🖨️ Cetak</button>
                        </div>

                        <div className="bg-slate-50 p-2 rounded-lg border border-slate-100 mt-2 space-y-1">
                          <div className="flex justify-between items-center text-[10px] font-bold text-slate-500">
                            <span>Metode:</span>
                            <span className={trx.metode === 'Tunai' ? 'text-emerald-600' : 'text-indigo-600'}>{trx.metode}</span>
                          </div>
                          <div className="flex justify-between items-center text-xs font-black pt-1 border-t border-slate-200">
                            <span className="text-slate-700">Total Omset:</span>
                            <span className="text-slate-800">Rp {formatRibuanHTML(trx.omset)}</span>
                          </div>
                          {trx.metode === 'Campuran' && (
                            <div className="flex justify-between items-center text-[9px] font-bold pt-1">
                              <span className="text-emerald-600">Tunai: Rp {formatRibuanHTML(trx.omset_tunai)}</span>
                              <span className="text-indigo-600">Non: Rp {formatRibuanHTML(trx.omset_non_tunai || ((Number(trx.omset_qris) || 0) + (Number(trx.omset_transfer) || 0)))}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="md:hidden flex bg-white p-2 border-b border-slate-200 gap-2 flex-shrink-0 z-10">
        <button onClick={() => setMobileView('produk')} className={`flex-1 py-2.5 rounded-xl font-bold text-sm shadow-sm ${mobileView === 'produk' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>🛍️ Menu Produk</button>
        <button onClick={() => setMobileView('keranjang')} className={`flex-1 py-2.5 rounded-xl font-bold text-sm relative shadow-sm ${mobileView === 'keranjang' ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
          🛒 Keranjang
          {keranjang.length > 0 && <span className="absolute -top-2 -right-2 bg-red-500 text-white text-[10px] px-2 py-1 rounded-full shadow-md animate-bounce">{keranjang.length}</span>}
        </button>
      </div>

      {/* PANEL KIRI 5/12 & PANEL KANAN (NOTA) 7/12 */}
      <div className="flex-1 overflow-hidden flex flex-col md:flex-row p-2 gap-2">
        {/* PANEL KIRI: DAFTAR PRODUK */}
        <div className={`w-full md:w-5/12 lg:w-5/12 h-full flex-col bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden ${mobileView === 'produk' ? 'flex' : 'hidden md:flex'}`}>
          <div className="p-2 border-b border-slate-100 bg-slate-50 flex flex-col gap-1.5 flex-shrink-0">
            <div className="flex bg-white rounded-lg shadow-sm border border-slate-200 overflow-x-auto">
              {(modeTransaksi === 'segel_500' ? ['Bibit'] : ['Semua', 'Bibit', 'Botol', 'Campuran']).map(kat => (
                <button key={kat} onClick={() => setKategoriAktif(kat)} className={`px-2.5 py-1.5 text-xs font-bold flex-1 whitespace-nowrap transition-colors ${kategoriAktif === kat ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{kat}</button>
              ))}
            </div>

            {modeTransaksi !== 'segel_500' && (
              <div className="bg-white p-2 rounded-xl border-2 border-slate-200 shadow-sm space-y-1.5">
                <span className="block text-[11px] font-black text-slate-600 uppercase tracking-wide px-1">
                  Mode Input Bibit
                </span>
                <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setInputBibitMode('ml')}
                    className={`py-3 px-3 rounded-lg text-sm sm:text-base font-black transition-all active:scale-95 flex items-center justify-center gap-1.5 ${
                      inputBibitMode === 'ml'
                        ? 'bg-indigo-600 text-white shadow-md ring-2 ring-indigo-300'
                        : 'bg-white/80 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    💧 By ml
                  </button>
                  <button
                    type="button"
                    onClick={() => setInputBibitMode('nominal')}
                    className={`py-3 px-3 rounded-lg text-sm sm:text-base font-black transition-all active:scale-95 flex items-center justify-center gap-1.5 ${
                      inputBibitMode === 'nominal'
                        ? 'bg-amber-600 text-white shadow-md ring-2 ring-amber-300'
                        : 'bg-white/80 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    💰 By Rp
                  </button>
                </div>
              </div>
            )}

            <div className="flex gap-2 items-stretch">
              <input
                type="text"
                placeholder="🔍 Cari parfum / botol / pabrik..."
                value={pencarianProduk}
                onChange={e => setPencarianProduk(e.target.value)}
                className="flex-1 min-w-0 bg-white border-2 border-slate-300 px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm sm:text-base font-bold text-slate-800 placeholder:font-semibold placeholder:text-slate-400 shadow-sm"
              />

              <button
                onClick={() => setViewMode(viewMode === 'list' ? 'grid' : 'list')}
                className="bg-white border-2 border-slate-300 text-slate-600 hover:text-indigo-600 hover:border-indigo-400 hover:bg-indigo-50 px-4 py-3 rounded-xl font-bold shadow-sm transition-colors shrink-0 flex items-center justify-center text-base"
                title={`Ubah ke tampilan ${viewMode === 'list' ? 'Grid' : 'List'}`}
              >
                {viewMode === 'list' ? '🗂️' : '📄'}
              </button>
            </div>
          </div>

          <div className="flex-1 p-2 overflow-y-auto bg-slate-50/50">
            <div className={viewMode === 'grid' ? 'grid grid-cols-2 gap-2' : 'flex flex-col gap-1.5'}>
              {produkTampil.map(produk => {
                let tema = { border: 'hover:border-indigo-400', badge: 'bg-indigo-100 text-indigo-700', icon: '✨' }
                if (produk.kategori === 'Bibit') {
                  tema = { border: 'hover:border-amber-400', badge: 'bg-amber-100 text-amber-700 border-amber-200', icon: '💧' }
                } else if (produk.kategori === 'Botol') {
                  tema = { border: 'hover:border-blue-400', badge: 'bg-blue-100 text-blue-700 border-blue-200', icon: '🧪' }
                } else if (produk.kategori === 'Campuran') {
                  tema = { border: 'hover:border-teal-400', badge: 'bg-teal-100 text-teal-700 border-teal-200', icon: '⚗️' }
                }

                const isSegelMode = modeTransaksi === 'segel_500'
                const isBibitNominal = !isSegelMode && produk.kategori === 'Bibit' && inputBibitMode === 'nominal'
                const stokAktif = isSegelMode ? round2(produk.stok_gudang) : round2(produk.stok_toko)
                const limitKritis = produk.kategori === 'Botol' ? pengaturanKasir.limit_stok_kritis_botol : pengaturanKasir.limit_stok_kritis_bibit
                const isHabis = isSegelMode ? stokAktif < 500 : stokAktif <= 0
                const isKritis = !isHabis && !isSegelMode && stokAktif <= limitKritis
                const imgUrl = produk.gambar || produk.foto || produk.image_url || produk.logo_url
                const infoHargaKartu = hitungHargaItem(produk, modeTransaksi)
                const isiPerDus = produk.kategori === 'Botol' ? (Number(produk.isi_per_dus) || 0) : 0

                if (viewMode === 'list') {
                  return (
                    <div
                      key={produk.id}
                      onClick={() => !isHabis && tambahKeKeranjang(produk)}
                      className={`relative bg-white rounded-xl p-2 cursor-pointer transition-all duration-200 flex items-center gap-2.5 border-2 shadow-sm group active:scale-[0.99]
                        ${isHabis ? 'opacity-50 grayscale cursor-not-allowed border-slate-200' : isBibitNominal ? 'border-amber-200 hover:border-amber-500 hover:shadow-md' : isKritis ? 'border-red-300 shadow-md bg-red-50/30' : `border-transparent hover:shadow-md ${tema.border}`}`}
                    >
                      <div className="w-10 h-10 bg-slate-100 rounded-lg overflow-hidden shrink-0 flex items-center justify-center">
                        {imgUrl ? <img src={imgUrl} alt={produk.nama} className="w-full h-full object-cover" /> : <span className="text-lg opacity-30">{tema.icon}</span>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1 mb-0.5 flex-wrap">
                          <span className={`text-[8px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider shadow-sm border ${tema.badge}`}>{produk.kategori}</span>
                          {isBibitNominal && <span className="text-[8px] bg-amber-600 text-white px-1.5 py-0.5 rounded font-black">Input Rp</span>}
                          {produk.pabrik && <span className="text-[8px] bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded font-bold">{produk.pabrik}</span>}
                          {isiPerDus > 0 && <span className="text-[8px] bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded font-bold">1 Dus = {isiPerDus} pcs</span>}
                          {isKritis && <span className="text-[8px] bg-red-500 text-white px-1.5 py-0.5 rounded font-bold uppercase animate-pulse shadow-sm">Sisa {stokAktif}</span>}
                        </div>
                        <h3 className="font-extrabold text-slate-800 text-xs truncate">{produk.nama}</h3>
                        <p className="text-indigo-600 font-black text-xs">
                          {infoHargaKartu.harga > 0
                            ? `Rp ${infoHargaKartu.harga.toLocaleString('id-ID')}${isSegelMode ? ' /btl 500ml' : produk.kategori === 'Bibit' ? ' /ml' : ''}`
                            : 'Gratis (Rp 0)'}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-[8px] font-bold text-slate-400">{isSegelMode ? 'Gudang' : 'Stok'}</p>
                        <p className="text-xs font-black text-slate-700">{stokAktif}</p>
                      </div>
                    </div>
                  )
                }

                return (
                  <div
                    key={produk.id}
                    onClick={() => !isHabis && tambahKeKeranjang(produk)}
                    className={`relative bg-white rounded-xl p-2 cursor-pointer transition-all duration-200 flex flex-col justify-between border-2 shadow-[0_2px_8px_-3px_rgba(0,0,0,0.05)] group active:scale-[0.98]
                      ${isHabis ? 'opacity-50 grayscale cursor-not-allowed border-slate-200' : isBibitNominal ? 'border-amber-200 hover:border-amber-500 hover:shadow-md' : isKritis ? 'border-red-300 shadow-md bg-red-50/30' : `border-transparent hover:shadow-md ${tema.border}`}`}
                  >
                    <div className="w-full h-20 bg-slate-100 rounded-lg mb-1.5 overflow-hidden relative group-hover:opacity-90 transition-opacity">
                      {imgUrl ? (
                        <img src={imgUrl} alt={produk.nama} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-2xl opacity-30 bg-slate-200">
                          {tema.icon}
                        </div>
                      )}
                      <div className="absolute top-1 left-1 flex gap-1">
                        {isBibitNominal && <span className="text-[8px] bg-amber-600 text-white px-1.5 py-0.5 rounded font-black shadow-sm">Rp</span>}
                      </div>
                      <div className="absolute top-1 right-1">
                        <span className={`text-[8px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider shadow-sm border ${tema.badge}`}>
                          {produk.kategori}
                        </span>
                      </div>
                    </div>
                    <div>
                      <h3 className="font-extrabold text-slate-800 text-xs leading-snug mb-0.5 line-clamp-2">{produk.nama}</h3>
                      {produk.pabrik && (
                        <p className="text-[9px] font-bold text-amber-700 truncate mb-0.5">🏭 {produk.pabrik}</p>
                      )}
                      {isiPerDus > 0 && (
                        <p className="text-[9px] font-bold text-blue-700 truncate mb-0.5">📦 1 Dus = {isiPerDus} pcs</p>
                      )}
                      <p className="text-indigo-600 font-black text-xs">
                        {infoHargaKartu.harga > 0
                          ? `Rp ${infoHargaKartu.harga.toLocaleString('id-ID')}${isSegelMode ? ' /btl' : produk.kategori === 'Bibit' ? ' /ml' : ''}`
                          : 'Gratis (Rp 0)'}
                      </p>
                    </div>
                    <div className="mt-1 pt-1 border-t border-slate-100 flex justify-between items-center">
                      <span className="text-[9px] font-bold text-slate-500">{isSegelMode ? 'Gudang' : 'Stok'}</span>
                      <span className={`text-[11px] font-black px-1.5 py-0.5 rounded ${isKritis ? 'bg-red-500 text-white animate-pulse shadow-md' : 'bg-slate-100 text-slate-700'}`}>
                        {stokAktif} <span className="text-[9px] font-bold">{produk.kategori === 'Botol' ? 'pcs' : 'ml'}</span>
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>

        {/* PANEL KANAN: NOTA TRANSAKSI */}
        <div className={`w-full md:w-7/12 lg:w-7/12 h-full flex-col bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden ${mobileView === 'keranjang' ? 'flex' : 'hidden md:flex'}`}>
          <div className="bg-indigo-50 px-2.5 py-2 border-b border-indigo-100 flex flex-col gap-1.5 flex-shrink-0">
            <div className="flex items-center justify-between gap-1.5 flex-wrap">
              <div className="flex items-center gap-1.5 shrink-0">
                <h2 className="font-black text-indigo-950 text-sm">Nota</h2>
                <span className="bg-indigo-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-md">{keranjang.length}</span>
              </div>

              <div className="flex gap-0.5 bg-white p-0.5 rounded-lg border border-indigo-200 shadow-inner overflow-x-auto hide-scrollbar flex-1 min-w-[240px]">
                {[
                  { id: 'eceran', label: 'Eceran' },
                  { id: 'lusinan', label: 'Lusinan' },
                  { id: 'grosir_50', label: '50-100ml' },
                  { id: 'grosir_250', label: '250ml Up' },
                  { id: 'segel_500', label: '500ml Segel' }
                ].map(m => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => gantiModeTransaksi(m.id)}
                    className={`flex-1 py-1 px-1.5 rounded-md text-[10px] font-black transition-all whitespace-nowrap ${
                      modeTransaksi === m.id
                        ? m.id === 'eceran'
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'bg-purple-600 text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {keranjang.length > 0 && (
                <button
                  type="button"
                  onClick={() => { setKeranjang([]); setDiskonPersen('') }}
                  className="bg-red-100 hover:bg-red-200 text-red-700 text-[10px] font-bold px-2 py-1 rounded-md transition-colors shrink-0"
                >
                  Hapus Semua
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => { setModeTambahPelanggan(false); setShowModalPelanggan(true) }}
                className={`flex-1 py-3 px-4 rounded-xl border-2 font-black text-sm sm:text-base flex justify-between items-center transition-all min-w-0 shadow-sm active:scale-[0.99] ${
                  pelangganAktif
                    ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700'
                    : 'bg-indigo-600 border-indigo-700 text-white hover:bg-indigo-700'
                }`}
              >
                <span className="truncate">
                  {pelangganAktif
                    ? `👥 ${pelangganAktif.nomor_pelanggan ? `[${pelangganAktif.nomor_pelanggan}] ` : ''}${pelangganAktif.nama}`
                    : '+ Pilih Pelanggan Member (Poin & Potongan 10rb)'}
                </span>

                {pelangganAktif && (
                  <div className="flex items-center gap-1.5 shrink-0 ml-2">
                    {!isModeGrosir && (
                      <span className="text-[11px] font-bold text-emerald-100 hidden sm:inline">
                        {poinAwalPelanggan}+{poinDidapat}={totalAkumulasiPoin}pt (Sisa:{sisaPoinAkhir})
                      </span>
                    )}
                    <span className="bg-white text-emerald-700 text-xs font-black px-2.5 py-1 rounded-lg shadow-sm">
                      {isModeGrosir ? poinAwalPelanggan : totalAkumulasiPoin} Poin
                    </span>
                  </div>
                )}
              </button>

              {pelangganAktif && !isModeGrosir && potonganPoinRp > 0 && (
                <span className="bg-emerald-600 text-white px-2 py-1.5 rounded-lg text-[10px] font-black shrink-0 shadow-sm">
                  🎁 -Rp {potonganPoinRp.toLocaleString('id-ID')}
                </span>
              )}
            </div>

            {bisaTukarPoin && (
              <div className="bg-white border-2 border-emerald-200 p-2 rounded-xl space-y-1.5 shadow-sm">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-[11px] font-black text-slate-700">
                    🎁 {paketPotonganMaks * 10} pt siap ditukar
                  </span>
                  <span className={`text-[10px] font-extrabold ${pakaiPoin ? 'text-emerald-700' : 'text-sky-700'}`}>
                    {pakaiPoin ? 'Aktif: Dipakai' : 'Aktif: Disimpan'}
                  </span>
                </div>
                <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setPakaiPoin(false)}
                    className={`w-[38%] py-2.5 px-2.5 rounded-lg text-xs font-black transition-all active:scale-95 ${
                      !pakaiPoin
                        ? 'bg-sky-600 text-white shadow-sm ring-2 ring-sky-300'
                        : 'bg-white/80 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Simpan Poin
                  </button>
                  <button
                    type="button"
                    onClick={() => setPakaiPoin(true)}
                    className={`w-[62%] py-3.5 px-3 rounded-lg text-sm sm:text-base font-black transition-all active:scale-95 flex items-center justify-center gap-1 whitespace-nowrap ${
                      pakaiPoin
                        ? 'bg-emerald-600 text-white shadow-md ring-2 ring-emerald-300'
                        : 'bg-white text-emerald-700 border-2 border-emerald-400 hover:bg-emerald-50'
                    }`}
                  >
                    🎁 Pakai -Rp {(paketPotonganMaks * 10000).toLocaleString('id-ID')}
                  </button>
                </div>
              </div>
            )}

            {modeTransaksi === 'lusinan' && (
              <div className="bg-purple-50 border border-purple-200 px-2 py-1 rounded-md text-[10px] font-bold text-purple-900 flex justify-between items-center">
                <span>📦 Patokan Lusinan: 12 Botol (4 Aroma)</span>
                <span className="font-black">{totalBotolKeranjang} Btl • {jumlahAromaBibit} Aroma</span>
              </div>
            )}
            {modeTransaksi === 'segel_500' && (
              <div className="bg-purple-50 border border-purple-200 px-2 py-1 rounded-md text-[10px] font-bold text-purple-900">
                🔒 Klik parfum = 1 Botol Segel 500ml (potong stok Gudang)
              </div>
            )}
            {infoKapasitasBotol && (infoKapasitasBotol.bibitMelebihi || infoKapasitasBotol.luber) && (
              <div className="bg-amber-50 border border-amber-300 px-2 py-1 rounded-md text-[10px] font-bold text-amber-800">
                ⚠️ Cairan ({infoKapasitasBotol.totalCairan}ml) melebihi kapasitas botol ({infoKapasitasBotol.totalKapasitas}ml)
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-2 bg-slate-50 space-y-2">
            {keranjang.length === 0 ? (
              <div className="h-full flex flex-col justify-center items-center text-slate-400">
                <p className="text-sm font-bold">Keranjang kosong</p>
                <p className="text-[11px] mt-1">
                  {inputBibitMode === 'nominal' && modeTransaksi !== 'segel_500'
                    ? 'Mode By Rp aktif — klik parfum untuk memasukkan nominal rupiah'
                    : 'Klik produk di sebelah kiri untuk menambahkan'}
                </p>
              </div>
            ) : (
              keranjang.map(item => {
                const isBotol = item.kategori === 'Botol'
                const isBibitBiasa = item.kategori === 'Bibit' && !item.isSegel
                const isNominal = item.mode_input === 'nominal'
                const selisihItem = isNominal ? Math.round(Number(item.selisih_pembulatan) || 0) : 0
                const subtotalBaris = getSubtotalItemPOS(item)
                const labelSatuan = item.isSegel ? 'btl' : isBotol ? (item.satuan_label || 'pcs') : 'ml'
                const qtyPerUnit = isBotol ? (Number(item.qty_per_unit) || 1) : 1
                const totalPcsBotol = isBotol ? round2(parseQty(item.qty) * qtyPerUnit) : 0
                const isiPerDusItem = isBotol ? (Number(item.isi_per_dus) || 0) : 0
                const satuanBotolAktif = item.satuan_botol || 'ecer'

                return (
                  <div key={item.id} className={`p-3 rounded-xl border flex flex-col gap-2.5 shadow-sm ${item.isSegel ? 'bg-purple-50/50 border-purple-200' : isNominal ? 'bg-amber-50/40 border-amber-300' : 'bg-white border-slate-200'}`}>
                    {/* BARIS 1: Icon + Nama Produk & Info Harga (lebar penuh) + Tombol Hapus */}
                    <div className="flex items-start gap-2.5">
                      <div className="w-10 h-10 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center mt-0.5">
                        {(item.gambar || item.foto || item.image_url || item.logo_url) ? (
                          <img src={item.gambar || item.foto || item.image_url || item.logo_url} alt={item.nama} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-lg opacity-50">
                            {item.isSegel ? '🔒' : isBotol ? '🧪' : item.kategori === 'Campuran' ? '⚗️' : '💧'}
                          </span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="text-sm font-extrabold text-slate-800 leading-snug break-words">{item.nama}</h4>
                          {item.tier_label && item.tier_label !== 'Eceran' && item.tier_label !== 'Normal' && (
                            <span className="bg-purple-100 text-purple-700 text-[9px] font-black px-1.5 py-0.5 rounded shrink-0">
                              {item.tier_label}
                            </span>
                          )}
                          {isNominal && (
                            <span className="bg-amber-600 text-white text-[9px] font-black px-1.5 py-0.5 rounded shrink-0">
                              Beli Rp
                            </span>
                          )}
                        </div>

                        <div className="mt-1 flex items-center gap-x-2 gap-y-1 flex-wrap text-[11px] font-semibold text-slate-500">
                          <span className="whitespace-nowrap">
                            Rp {(Number(item.jual) || 0).toLocaleString('id-ID')} / {labelSatuan}
                          </span>
                          {isBotol && qtyPerUnit > 1 && (
                            <span className="text-blue-600 font-bold whitespace-nowrap">
                              (= {totalPcsBotol} pcs)
                            </span>
                          )}
                          {isNominal && (
                            <>
                              <span className="bg-amber-100 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded text-[10px] font-bold whitespace-nowrap">
                                Input: {formatRupiah(item.nominal_input)}
                                {(() => {
                                  const incBtl = item.include_botol ?? item.mode_botol === 'include_botol'
                                  const incCamp = Boolean(item.include_campuran)
                                  const rasioLbl = incCamp && item.rasio_bibit > 0 && item.rasio_campuran > 0
                                    ? ` ${item.rasio_bibit}:${item.rasio_campuran}`
                                    : ''
                                  const lbl = [incBtl ? 'btl' : '', incCamp ? `camp${rasioLbl}` : ''].filter(Boolean).join('+')
                                  return lbl ? ` (inc. ${lbl})` : ''
                                })()}
                              </span>
                              {selisihItem !== 0 && (
                                <span className="bg-amber-100/70 text-amber-800 px-1.5 py-0.5 rounded text-[10px] font-bold whitespace-nowrap">
                                  Bulatan {selisihItem > 0 ? '+' : ''}{formatRupiah(selisihItem)}
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => hapusItem(item)}
                        className="text-red-500 hover:bg-red-100 font-bold w-8 h-8 flex items-center justify-center bg-red-50 rounded-lg text-xs shrink-0 border border-red-100"
                        title="Hapus item"
                      >
                        ✕
                      </button>
                    </div>

                    {/* BARIS 2: Tombol Rp/Ubah Rp + Input Qty + Subtotal (sejajar & lega di HP) */}
                    <div className={`flex items-center justify-between gap-2 flex-wrap pt-2 border-t ${
                      item.isSegel ? 'border-purple-200/80' : isNominal ? 'border-amber-200/80' : 'border-slate-100'
                    }`}>
                      <div className="flex items-center gap-1.5">
                        {isBibitBiasa && (
                          <button
                            type="button"
                            onClick={() => bukaModalNominal(item, item)}
                            className={`px-3 py-2 rounded-xl text-xs font-black border-2 shrink-0 whitespace-nowrap transition-all active:scale-95 ${
                              isNominal
                                ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-700 shadow-sm'
                                : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-400'
                            }`}
                            title={isNominal ? 'Ubah nominal pembelian' : 'Ubah ke hitung berdasarkan nominal Rupiah'}
                          >
                            {isNominal ? 'Ubah Rp' : 'Rp'}
                          </button>
                        )}

                        <div className="flex items-center gap-1 shrink-0 bg-indigo-50/70 px-2 py-1 rounded-xl border-2 border-indigo-200 shadow-inner">
                          <input
                            type="text"
                            inputMode={isBotol || item.isSegel ? 'numeric' : 'decimal'}
                            value={item.qty}
                            onFocus={(e) => e.target.select()}
                            onChange={(e) => ubahQtyItem(item.id, e.target.value)}
                            className="w-12 sm:w-14 text-center bg-white border-2 border-indigo-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-200 rounded-lg text-sm sm:text-base font-black text-indigo-950 py-0.5 outline-none shadow-sm"
                          />
                          <span className="text-xs sm:text-sm font-black text-indigo-700 pr-0.5 whitespace-nowrap">
                            {labelSatuan}
                          </span>
                        </div>
                      </div>

                      <p className="text-sm sm:text-base font-black text-indigo-700 whitespace-nowrap ml-auto text-right shrink-0">
                        Rp {subtotalBaris.toLocaleString('id-ID')}
                      </p>
                    </div>

                    {/* BARIS 3 (KHUSUS BOTOL): Pilihan Satuan */}
                    {isBotol && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-100">
                        <span className="text-[10px] font-bold text-slate-400 mr-0.5">Satuan:</span>
                        <button
                          type="button"
                          onClick={() => ubahSatuanBotol(item.id, 'ecer')}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-black border transition-all active:scale-95 ${
                            satuanBotolAktif === 'ecer'
                              ? 'bg-blue-600 text-white border-blue-700 shadow-sm'
                              : 'bg-slate-50 hover:bg-blue-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          Ecer (1 pcs)
                        </button>
                        <button
                          type="button"
                          onClick={() => ubahSatuanBotol(item.id, 'lusin')}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-black border transition-all active:scale-95 ${
                            satuanBotolAktif === 'lusin'
                              ? 'bg-blue-600 text-white border-blue-700 shadow-sm'
                              : 'bg-slate-50 hover:bg-blue-50 text-slate-600 border-slate-200'
                          }`}
                        >
                          Lusin (12 pcs)
                        </button>
                        {isiPerDusItem > 0 && (
                          <button
                            type="button"
                            onClick={() => ubahSatuanBotol(item.id, 'dus')}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black border transition-all active:scale-95 ${
                              satuanBotolAktif === 'dus'
                                ? 'bg-blue-600 text-white border-blue-700 shadow-sm'
                                : 'bg-slate-50 hover:bg-blue-50 text-slate-600 border-slate-200'
                            }`}
                          >
                            Dus ({isiPerDusItem} pcs)
                          </button>
                        )}
                      </div>
                    )}

                    {SHOW_PRESET_BUTTONS && !item.isSegel && (
                      <div className="flex gap-1 flex-wrap items-center">
                        {(isBotol ? [1, 6, 12] : [5, 10, 15, 30, 50, 100, 250]).map(preset => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => tambahPresetQtyItem(item, preset)}
                            className="px-2 py-0.5 rounded text-[10px] font-black border bg-slate-100 hover:bg-indigo-100 hover:text-indigo-700 hover:border-indigo-300 text-slate-700 border-slate-200 transition-colors active:scale-95"
                          >
                            +{preset}{isBotol ? '' : 'ml'}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => resetQtyItem(item)}
                          className="px-2 py-0.5 rounded text-[10px] font-black border bg-red-50 hover:bg-red-100 text-red-600 border-red-200 transition-colors active:scale-95 ml-auto"
                        >
                          Reset
                        </button>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>

          <div className="bg-white px-3 py-2.5 border-t border-slate-200 shadow-[0_-6px_12px_-3px_rgba(0,0,0,0.05)] flex-shrink-0 space-y-2">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-bold text-slate-600">Subtotal: </span>
                <span className="font-black text-red-900 text-xl sm:text-3xl">Rp {subTotal.toLocaleString('id-ID')}</span>
              </div>

              {!isModeGrosir ? (
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-red-500">Diskon (%):</span>
                  <input
                    type="number"
                    value={diskonPersen}
                    onChange={e => {
                      const val = e.target.value
                      if (val === '') { setDiskonPersen(''); return }
                      const num = Number(val)
                      if (Number.isNaN(num)) return
                      setDiskonPersen(String(Math.min(100, Math.max(0, num))))
                    }}
                    placeholder="0"
                    max="100"
                    min="0"
                    className="w-12 bg-red-50 text-red-600 border border-red-200 px-1.5 py-0.5 rounded text-xs font-bold text-center outline-none focus:border-red-400"
                  />
                  {nominalDiskon > 0 && (
                    <span className="font-bold text-red-500 text-[11px]">(-Rp {nominalDiskon.toLocaleString('id-ID')})</span>
                  )}
                </div>
              ) : (
                <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                  Mode Grosir (Tanpa Poin & Pot. Ops)
                </span>
              )}
            </div>

            {totalSelisihPembulatan !== 0 && (
              <div className="flex justify-between items-center text-[11px] font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                <span>Termasuk penyesuaian pembulatan (Beli Rp)</span>
                <span>{totalSelisihPembulatan > 0 ? '+' : ''}{formatRupiah(totalSelisihPembulatan)}</span>
              </div>
            )}

            {potonganPoinRp > 0 ? (
              <div className="flex justify-between items-center text-[11px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                <span>🎁 Potongan Poin ({poinDigunakan} Poin)</span>
                <span>- Rp {potonganPoinRp.toLocaleString('id-ID')}</span>
              </div>
            ) : (bisaTukarPoin && !pakaiPoin) ? (
              <div className="flex justify-between items-center text-[11px] font-bold text-sky-700 bg-sky-50 px-2 py-0.5 rounded border border-sky-200">
                <span>💾 Poin disimpan (tanpa potongan)</span>
                <span>Tersedia -Rp {(paketPotonganMaks * 10000).toLocaleString('id-ID')}</span>
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-3 pt-1.5 border-t border-slate-100">
              <div className="min-w-0">
                <span className="text-[11px] font-extrabold text-slate-500 uppercase block leading-none mb-0.5">TOTAL BAYAR</span>
                <span className="text-indigo-700 font-black text-2xl sm:text-3xl lg:text-4xl whitespace-nowrap leading-none tracking-tight">
                  Rp {grandTotal > 0 ? grandTotal.toLocaleString('id-ID') : 0}
                </span>
              </div>

              <div className="flex gap-2 shrink-0 w-1/2 sm:w-5/12">
                <button
                  onClick={simpanHoldBill}
                  disabled={keranjang.length === 0}
                  className="w-1/3 py-3 rounded-xl font-bold text-xs bg-slate-100 text-slate-600 hover:bg-slate-200 border border-slate-300 disabled:opacity-50"
                >
                  Hold
                </button>
                <button
                  onClick={prosesKlikBayar}
                  disabled={keranjang.length === 0 || grandTotal < 0}
                  className="w-2/3 py-3 rounded-xl font-black text-base text-white shadow-md bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 disabled:opacity-50"
                >
                  BAYAR
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {modalNominalState && (
        <ModalBeliNominal
          produk={modalNominalState.produk}
          daftarBotol={daftarBotolProduk}
          daftarCampuran={daftarCampuranProduk}
          modeTransaksi={modeTransaksi}
          tampilkanDanaOperasional={String(userNama?.role || '').toLowerCase() === 'owner'}
          danaOperasionalPerMl={
            String(userNama?.role || '').toLowerCase() === 'owner'
              ? (Number(pengaturanToko.dana_operasional_per_ml) || 0)
              : 0
          }
          stokSudahDiKeranjangMl={getStokTerpakaiDiKeranjang(
            modalNominalState.produk.id,
            modalNominalState.itemEdit?.id || null
          )}
          botolDiKeranjangMap={botolDiKeranjangMap}
          campuranDiKeranjangMap={campuranDiKeranjangMap}
          itemEdit={modalNominalState.itemEdit}
          onClose={() => setModalNominalState(null)}
          onConfirm={handleKonfirmasiBeliNominal}
        />
      )}

      {showModalPrinter && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[1000] p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) tutupModalPrinter()
          }}
        >
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200 flex flex-col max-h-[90vh]">
            <div className="bg-slate-900 p-4 flex justify-between items-center text-white shrink-0 gap-2">
              <div className="min-w-0">
                <h3 className="font-bold text-lg leading-tight flex items-center gap-2">
                  <span>🖨️</span> Printer Struk (HP Ini)
                </h3>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Ukuran kertas toko: <b className="text-white">{pengaturanToko.ukuran_kertas}</b>
                </p>
              </div>
              <button
                type="button"
                onClick={tutupModalPrinter}
                className="bg-white/20 hover:bg-white/30 rounded-full w-8 h-8 font-bold text-sm shrink-0"
              >
                X
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-3">
              <div className="bg-indigo-50 border border-indigo-200 p-3 rounded-xl text-[11px] font-semibold text-indigo-900 leading-relaxed">
                Pastikan printer thermal sudah menyala dan di-<b>pair</b> lewat pengaturan Bluetooth HP ini. Pilihan hanya disimpan di HP ini dan tidak mengubah pengaturan toko.
              </div>

              <PengaturanPrinter
                namaToko={pengaturanToko.nama_toko}
                ukuranKertas={pengaturanToko.ukuran_kertas}
              />

              <p className="text-[10px] text-slate-400 text-center leading-relaxed px-2">
                Jika beberapa HP kasir memakai 1 printer yang sama, pastikan tidak menekan cetak pada detik yang bersamaan agar koneksi Bluetooth tidak bentrok.
              </p>
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-200 shrink-0">
              <button
                type="button"
                onClick={tutupModalPrinter}
                className="w-full bg-slate-800 hover:bg-slate-900 text-white font-bold py-3 rounded-xl text-sm shadow-sm transition-colors"
              >
                Selesai & Kembali ke Kasir
              </button>
            </div>
          </div>
        </div>
      )}

      {showModalPengeluaranToko && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-sm animate-in fade-in zoom-in duration-200 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-rose-500 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg flex items-center gap-2"><span>💸</span> Catat Keluar (Kasir)</h3>
              <button onClick={() => setShowModalPengeluaranToko(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              <div className="bg-rose-50 border border-rose-200 p-3 rounded-lg text-[10px] text-rose-700 font-bold leading-tight">
                Penting: Pengeluaran ini akan langsung dipotong dari total uang tunai yang wajib disetorkan pada saat tutup shift nanti.
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Keperluan / Keterangan</label>
                <input type="text" value={formPengeluaranToko.keterangan} onChange={e => setFormPengeluaranToko({ ...formPengeluaranToko, keterangan: e.target.value })} placeholder="Misal: Beli Galon, Token Listrik, Kresek..." className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm outline-none focus:border-rose-500" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nominal Terpakai (Rp)</label>
                <input type="text" inputMode="numeric" value={formPengeluaranToko.nominal} onChange={e => setFormPengeluaranToko({ ...formPengeluaranToko, nominal: formatRibuan(e.target.value) })} placeholder="Contoh: 20.000" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-3xl text-center text-rose-700 outline-none focus:border-rose-500 shadow-inner" />
              </div>
              <button onClick={simpanPengeluaranToko} className="w-full bg-rose-500 hover:bg-rose-600 text-white py-3.5 rounded-xl font-bold shadow-md mt-4 transition-colors">Simpan & Potong Laci</button>
            </div>
          </div>
        </div>
      )}

      {showModalBayar && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200 flex flex-col max-h-[92vh]">
            <div className="bg-indigo-600 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg">Proses Pembayaran</h3>
              <button onClick={tutupModalBayar} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            <div className="p-6 overflow-y-auto">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-5 text-center shadow-inner">
                <span className="font-bold text-slate-500 text-sm block mb-1">TOTAL TAGIHAN</span>
                <span className="font-black text-4xl text-indigo-700">Rp {grandTotal > 0 ? grandTotal.toLocaleString('id-ID') : 0}</span>
                {potonganPoinRp > 0 && (
                  <span className="block text-[11px] font-bold text-emerald-600 mt-1">
                    (Sudah termasuk potongan {poinDigunakan} poin: -Rp {potonganPoinRp.toLocaleString('id-ID')})
                  </span>
                )}
                {bisaTukarPoin && (
                  <div className="mt-3 pt-3 border-t border-slate-200 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPakaiPoin(false)}
                      className={`w-[38%] py-2.5 px-2 rounded-lg text-xs font-black border transition-all active:scale-95 ${
                        !pakaiPoin
                          ? 'bg-sky-600 text-white border-sky-700 shadow-sm'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      💾 Simpan Poin
                    </button>
                    <button
                      type="button"
                      onClick={() => setPakaiPoin(true)}
                      className={`w-[62%] py-3.5 px-3 rounded-lg text-sm sm:text-base font-black border-2 transition-all active:scale-95 whitespace-nowrap ${
                        pakaiPoin
                          ? 'bg-emerald-600 text-white border-emerald-700 shadow-md ring-2 ring-emerald-300'
                          : 'bg-white text-emerald-700 border-emerald-400 hover:bg-emerald-50'
                      }`}
                    >
                      🎁 Pakai -Rp {(paketPotonganMaks * 10000).toLocaleString('id-ID')}
                    </button>
                  </div>
                )}
              </div>

              {grandTotal === 0 ? (
                <div className="mb-5 bg-emerald-100 text-emerald-800 p-4 rounded-xl font-bold text-center border border-emerald-300 shadow-sm animate-pulse">
                  🎁 Transaksi Rp 0.<br /><span className="text-xs font-medium">Silakan langsung simpan.</span>
                </div>
              ) : (
                <>
                  <div className="mb-4">
                    <label className="block text-sm font-bold text-slate-600 mb-2">Metode Pembayaran</label>
                    <div className="grid grid-cols-4 gap-2">
                      <button onClick={() => { setMetodeBayar('Tunai'); setUangDiterima(''); setNominalCampuranNonTunai('') }} className={`py-2 rounded-xl font-bold text-[10px] sm:text-xs transition-all border-2 flex flex-col items-center justify-center ${metodeBayar === 'Tunai' ? 'bg-indigo-50 border-indigo-500 text-indigo-700' : 'bg-white border-slate-200 text-slate-500'}`}><span className="text-sm">💵</span> Tunai</button>
                      <button onClick={() => { setMetodeBayar('QRIS'); setUangDiterima(formatRibuan(grandTotal)); setNominalCampuranNonTunai('') }} className={`py-2 rounded-xl font-bold text-[10px] sm:text-xs transition-all border-2 flex flex-col items-center justify-center ${metodeBayar === 'QRIS' ? 'bg-indigo-50 border-indigo-500 text-indigo-700' : 'bg-white border-slate-200 text-slate-500'}`}><span className="text-sm">📱</span> QRIS</button>
                      <button onClick={() => { setMetodeBayar('Transfer'); setUangDiterima(formatRibuan(grandTotal)); setNominalCampuranNonTunai('') }} className={`py-2 rounded-xl font-bold text-[10px] sm:text-xs transition-all border-2 flex flex-col items-center justify-center ${metodeBayar === 'Transfer' ? 'bg-indigo-50 border-indigo-500 text-indigo-700' : 'bg-white border-slate-200 text-slate-500'}`}><span className="text-sm">💳</span> Transfer</button>
                      <button onClick={() => { setMetodeBayar('Campuran'); setUangDiterima(''); setNominalCampuranNonTunai('') }} className={`py-2 rounded-xl font-bold text-[10px] sm:text-xs transition-all border-2 flex flex-col items-center justify-center ${metodeBayar === 'Campuran' ? 'bg-indigo-50 border-indigo-500 text-indigo-700' : 'bg-white border-slate-200 text-slate-500'}`}><span className="text-sm">💵+📱</span> Campuran</button>
                    </div>
                  </div>

                  {metodeBayar === 'Tunai' && (
                    <div className="mb-5 animate-in fade-in duration-300">
                      <div className="flex justify-between items-center mb-2">
                        <label className="text-sm font-bold text-slate-600">Uang Diterima (Rp)</label>
                        <button
                          type="button"
                          onClick={() => setUangDiterima(formatRibuan(grandTotal))}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black px-3 py-1 rounded-lg shadow-sm active:scale-95"
                        >
                          ⚡ Uang Pas
                        </button>
                      </div>
                      <input type="text" inputMode="numeric" value={uangDiterima} onChange={(e) => setUangDiterima(formatRibuan(e.target.value))} placeholder="Ketik atau tekan tombol uang..." className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 font-black text-3xl text-slate-800 text-center shadow-inner" />

                      <div className="grid grid-cols-4 gap-2 mt-3">
                        {[2000, 5000, 10000, 20000, 50000, 100000].map(nom => (
                          <button key={nom} onClick={() => handleTambahUang(nom)} className="bg-slate-100 hover:bg-indigo-50 font-bold py-2.5 rounded-lg text-slate-700 hover:text-indigo-700 transition-colors border border-slate-200 text-sm shadow-sm active:scale-95">+{formatRibuan(nom)}</button>
                        ))}
                        <button onClick={() => handleTambahUang(1000)} className="bg-slate-100 font-bold py-2.5 rounded-lg text-slate-700 border border-slate-200 text-sm active:scale-95">+1.000</button>
                        <button onClick={() => setUangDiterima('')} className="bg-red-50 text-red-500 font-bold py-2.5 rounded-lg border border-red-100 text-sm active:scale-95">Reset</button>
                      </div>

                      {uangDiterima && (
                        <div className={`mt-4 p-3 rounded-xl flex justify-between items-center ${isUangKurang ? 'bg-red-50 text-red-700 border-red-200 border' : 'bg-emerald-50 text-emerald-700 border-emerald-200 border'}`}>
                          <span className="font-bold text-sm">Kembalian</span>
                          <span className="font-black text-xl">{isUangKurang ? 'Uang Kurang!' : `Rp ${(nominalDiterima - grandTotal).toLocaleString('id-ID')}`}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {metodeBayar === 'Campuran' && (
                    <div className="mb-5 animate-in fade-in duration-300 p-4 bg-indigo-50 border border-indigo-200 rounded-xl space-y-4">
                      <div>
                        <div className="flex justify-between items-center mb-1">
                          <label className="text-xs font-bold text-indigo-900">Uang Non-Tunai Diterima (Rp)</label>
                          <select
                            value={metodeCampuranNonTunai}
                            onChange={(e) => setMetodeCampuranNonTunai(e.target.value)}
                            className="text-xs font-bold bg-white text-indigo-700 border border-indigo-300 rounded px-2 py-1 outline-none cursor-pointer"
                          >
                            <option value="QRIS">Via QRIS</option>
                            <option value="Transfer">Via Transfer</option>
                          </select>
                        </div>
                        <input type="text" inputMode="numeric" value={nominalCampuranNonTunai} onChange={(e) => setNominalCampuranNonTunai(formatRibuan(e.target.value))} placeholder="Nominal QRIS/Transfer..." className="w-full bg-white border border-indigo-200 p-3 rounded-xl font-black text-xl text-indigo-800 text-center shadow-inner focus:outline-none focus:border-indigo-500" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-indigo-900 mb-1">Sisa Uang TUNAI Fisik Diterima (Rp)</label>
                        <input type="text" inputMode="numeric" value={uangDiterima} onChange={(e) => setUangDiterima(formatRibuan(e.target.value))} placeholder="Uang tunai dari pembeli..." className="w-full bg-white border border-indigo-200 p-3 rounded-xl font-black text-xl text-emerald-700 text-center shadow-inner focus:outline-none focus:border-emerald-500" />
                      </div>

                      {isNonTunaiBerlebih ? (
                        <div className="p-3 rounded-xl flex justify-between items-center bg-red-100 text-red-700 border-red-300 border gap-2">
                          <span className="font-bold text-xs">Nominal {metodeCampuranNonTunai} melebihi total tagihan!</span>
                          <span className="font-black text-xs shrink-0">Maks Rp {grandTotal.toLocaleString('id-ID')}</span>
                        </div>
                      ) : isCampuranTidakValid ? (
                        <div className="p-3 rounded-xl bg-amber-50 text-amber-800 border-amber-300 border text-xs font-bold">
                          ⚠️ {pesanCampuran}
                        </div>
                      ) : (nominalDiterima > 0 || nominalNonTunaiCampuran > 0) ? (
                        <div className={`p-3 rounded-xl flex justify-between items-center ${isUangKurang ? 'bg-red-100 text-red-700 border-red-300 border' : 'bg-emerald-100 text-emerald-800 border-emerald-300 border'}`}>
                          <span className="font-bold text-sm">Kembalian (Tunai)</span>
                          <span className="font-black text-lg">{isUangKurang ? 'Uang Kurang!' : `Rp ${(totalDiterima - grandTotal).toLocaleString('id-ID')}`}</span>
                        </div>
                      ) : null}
                    </div>
                  )}
                </>
              )}

              {/* Indikator & tombol cepat pilih printer thermal Bluetooth khusus di APK Android */}
              {isPrinterNativeAvailable() && (
                <div className={`mb-3 px-3 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-2 ${
                  savedPrinter
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-amber-50 border-amber-300 text-amber-800'
                }`}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate">
                      {savedPrinter
                        ? `🖨️ Printer: ${savedPrinter.name}`
                        : '⚠️ Printer Bluetooth belum dipilih'}
                    </p>
                    <p className="text-[10px] font-semibold opacity-80">
                      {savedPrinter
                        ? `Kertas ${pengaturanToko.ukuran_kertas} • Tersimpan di HP ini`
                        : 'Pilih printer yang sudah di-pair di Bluetooth HP'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={bukaModalPrinter}
                    className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black shrink-0 border transition-all active:scale-95 ${
                      savedPrinter
                        ? 'bg-white hover:bg-emerald-100 text-emerald-700 border-emerald-300'
                        : 'bg-amber-600 hover:bg-amber-700 text-white border-amber-700 shadow-sm'
                    }`}
                  >
                    {savedPrinter ? 'Ganti' : 'Pilih'}
                  </button>
                </div>
              )}

              <div className="flex gap-2 mt-2">
                <button
                  onClick={() => handleProsesBayar(false)}
                  disabled={tombolBayarNonaktif}
                  className={`w-1/3 py-3 rounded-xl font-bold text-sm shadow-md transition-all ${tombolBayarNonaktif ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-slate-800 hover:bg-slate-900 text-white'}`}
                >
                  Simpan Saja
                </button>
                <button
                  onClick={() => handleProsesBayar(true)}
                  disabled={tombolBayarNonaktif}
                  className={`w-2/3 py-3 rounded-xl font-bold text-sm shadow-md transition-all ${tombolBayarNonaktif ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700 text-white'}`}
                >
                  {sedangBayar ? 'Menyimpan...' : '🖨️ Cetak & Simpan'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showModalHold && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[80vh]">
            <div className="bg-amber-500 p-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-lg">Daftar Hold Bill</h3>
              <button onClick={() => setShowModalHold(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            <div className="p-4 overflow-y-auto space-y-3">
              {holdBills.length === 0 ? (
                <p className="text-center text-slate-400 font-bold py-10">Tidak ada bill tertahan.</p>
              ) : (
                holdBills.map((bill) => (
                  <div key={bill.id} className="bg-slate-50 border border-slate-200 p-4 rounded-xl flex justify-between items-center gap-2">
                    <div className="min-w-0 flex-1">
                      <h4 className="font-bold text-slate-800 truncate">{bill.nama}</h4>
                      <p className="text-xs text-slate-500">Pkl {bill.waktu} • {bill.items.length} Item</p>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <button onClick={() => hapusHoldBill(bill)} className="bg-red-50 text-red-500 font-bold px-3 py-2 rounded-lg hover:bg-red-100 text-xs" title="Hapus Hold">✕</button>
                      <button onClick={() => bukaHoldBill(bill)} className="bg-amber-100 text-amber-700 font-bold px-4 py-2 rounded-lg hover:bg-amber-200 text-xs">Buka</button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {showModalPelanggan && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden flex flex-col h-[82vh] animate-in zoom-in duration-200">
            <div className={`p-4 flex justify-between items-center text-white shrink-0 ${modeTambahPelanggan ? 'bg-emerald-600' : 'bg-indigo-600'}`}>
              <h3 className="font-bold text-lg">
                {modeTambahPelanggan ? '➕ Tambah Pelanggan Baru' : 'Pilih Pelanggan'}
              </h3>
              <button onClick={tutupModalPelanggan} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>

            {modeTambahPelanggan ? (
              <form onSubmit={simpanPelangganBaruPOS} className="flex-1 overflow-y-auto p-5 space-y-4 flex flex-col">
                <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl text-[11px] font-bold text-emerald-800 leading-relaxed">
                  💡 Pembelian bibit kelipatan 10 poin bisa ditukar potongan Rp 10.000 atau disimpan untuk transaksi berikutnya.
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Nomor Pelanggan <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    required
                    value={formPelangganBaru.nomor_pelanggan}
                    onChange={e => setFormPelangganBaru({ ...formPelangganBaru, nomor_pelanggan: e.target.value.toUpperCase() })}
                    placeholder="Contoh: PLG-0001"
                    className="w-full bg-indigo-50/70 border border-indigo-300 p-3 rounded-xl font-black text-sm text-indigo-800 outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Nama Pelanggan <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={formPelangganBaru.nama}
                    onChange={e => setFormPelangganBaru({ ...formPelangganBaru, nama: e.target.value })}
                    placeholder="Contoh: Ibu Siti / Mas Rudi..."
                    className="w-full bg-slate-50 border border-slate-300 p-3 rounded-xl font-bold text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">No. HP / WhatsApp</label>
                  <input
                    type="tel"
                    inputMode="tel"
                    value={formPelangganBaru.no_hp}
                    onChange={e => setFormPelangganBaru({ ...formPelangganBaru, no_hp: e.target.value })}
                    placeholder="Contoh: 081234567890"
                    className="w-full bg-slate-50 border border-slate-300 p-3 rounded-xl font-bold text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Alamat Lengkap / Desa</label>
                  <textarea
                    rows="2"
                    value={formPelangganBaru.alamat}
                    onChange={e => setFormPelangganBaru({ ...formPelangganBaru, alamat: e.target.value })}
                    placeholder="Contoh: Jl. Jokotole, Pamekasan..."
                    className="w-full bg-slate-50 border border-slate-300 p-3 rounded-xl font-bold text-sm text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 resize-none"
                  />
                </div>

                <div className="flex gap-2 pt-3 mt-auto border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setModeTambahPelanggan(false)}
                    disabled={menyimpanPelanggan}
                    className="w-1/3 py-3 rounded-xl font-bold text-xs bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200"
                  >
                    ← Kembali
                  </button>
                  <button
                    type="submit"
                    disabled={menyimpanPelanggan}
                    className="w-2/3 py-3 rounded-xl font-bold text-sm bg-emerald-600 hover:bg-emerald-700 text-white shadow-md disabled:opacity-50 transition-colors"
                  >
                    {menyimpanPelanggan ? 'Menyimpan...' : 'Simpan & Pilih Member ✅'}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="p-4 border-b space-y-2.5 shrink-0">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={pencarianPelanggan}
                      onChange={e => setPencarianPelanggan(e.target.value)}
                      placeholder="🔍 Cari No. Pelanggan / nama / HP..."
                      className="flex-1 bg-slate-100 border-none p-3 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium text-sm outline-none"
                    />
                    <button
                      onClick={() => bukaFormTambahPelanggan(pencarianPelanggan)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl font-bold text-xs shadow-sm transition-colors shrink-0 flex items-center gap-1"
                      title="Daftarkan pelanggan baru"
                    >
                      <span>➕</span> Baru
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-2">
                  <div onClick={() => { setPelangganTerpilih(null); setPakaiPoin(false); tutupModalPelanggan() }} className="bg-slate-50 p-3 rounded-xl border border-slate-200 cursor-pointer hover:border-indigo-400 text-center font-bold text-slate-500 text-xs">
                    Kosongkan (Tamu Umum)
                  </div>

                  {pelangganTampil.length === 0 ? (
                    <div className="text-center py-8 px-4 bg-slate-50 rounded-2xl border-2 border-dashed border-slate-200 space-y-3">
                      <p className="text-xs font-bold text-slate-500">
                        {pencarianPelanggan.trim()
                          ? `Pelanggan "${pencarianPelanggan}" belum terdaftar.`
                          : 'Belum ada data pelanggan.'}
                      </p>
                      <button
                        onClick={() => bukaFormTambahPelanggan(pencarianPelanggan)}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl font-bold text-xs shadow-md transition-colors"
                      >
                        ➕ Daftarkan {pencarianPelanggan.trim() ? `"${pencarianPelanggan.trim()}"` : 'Pelanggan Baru'}
                      </button>
                    </div>
                  ) : (
                    pelangganTampil.map(p => (
                      <div key={p.id} onClick={() => { setPelangganTerpilih(p); setPakaiPoin(false); tutupModalPelanggan() }} className="bg-white p-3 rounded-xl border border-slate-200 cursor-pointer hover:border-indigo-500 hover:bg-indigo-50 transition-colors flex justify-between items-start gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 mb-0.5">
                            {p.nomor_pelanggan && (
                              <span className="bg-indigo-100 text-indigo-800 px-1.5 py-0.5 rounded text-[10px] font-black shrink-0">
                                {p.nomor_pelanggan}
                              </span>
                            )}
                            <h4 className="font-bold text-slate-800 truncate">{p.nama}</h4>
                          </div>
                          <p className="text-xs text-slate-500">📞 {p.no_hp || '-'}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                            📍 {p.alamat || 'Alamat belum diisi'}
                          </p>
                        </div>
                        <span className="bg-amber-100 text-amber-700 px-2 py-1 rounded-md text-xs font-bold shrink-0">{p.poin || 0} Poin</span>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default POS
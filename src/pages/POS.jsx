import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, getDoc, setDoc, increment, writeBatch, query, orderBy } from 'firebase/firestore'
import { collection, onSnapshot, addDoc, doc, getDoc, setDoc, increment, writeBatch, query, orderBy } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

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
    no_wa: '',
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

  const [kategoriAktif, setKategoriAktif] = useState('Semua')
  const [pencarianProduk, setPencarianProduk] = useState('')
  const [pencarianPelanggan, setPencarianPelanggan] = useState('')

  // DEFAULT TAMPILAN KIRI: MODEL LIST
  const [viewMode, setViewMode] = useState('list')

  const [keranjang, setKeranjang] = useState([])
  const [pelangganTerpilih, setPelangganTerpilih] = useState(null)

  const [diskonPersen, setDiskonPersen] = useState('')

  const [holdBills, setHoldBills] = useState([])

  const [showModalBayar, setShowModalBayar] = useState(false)
  const [showModalPelanggan, setShowModalPelanggan] = useState(false)
  const [showModalHold, setShowModalHold] = useState(false)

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

  useEffect(() => {
    const fetchPengaturan = async () => {
      try {
        const docToko = await getDoc(doc(db, 'pengaturan', 'toko'))
        if (docToko.exists()) {
          const td = docToko.data()
          setPengaturanToko({
            nama_toko: td.nama_toko || 'Menara Wangi',
            no_wa: td.no_wa || '',
            ukuran_kertas: td.ukuran_kertas || '58mm',
            dana_operasional_per_ml: td.dana_operasional_per_ml !== undefined ? Number(td.dana_operasional_per_ml) : 250
          })
        }
        const docKasir = await getDoc(doc(db, 'pengaturan', 'kasir'))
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
      } catch (err) {
        console.error('Gagal memuat pengaturan:', err)
      try {
        const docToko = await getDoc(doc(db, 'pengaturan', 'toko'))
        if (docToko.exists()) {
          const td = docToko.data()
          setPengaturanToko({
            nama_toko: td.nama_toko || 'Menara Wangi',
            no_wa: td.no_wa || '',
            ukuran_kertas: td.ukuran_kertas || '58mm',
            dana_operasional_per_ml: td.dana_operasional_per_ml !== undefined ? Number(td.dana_operasional_per_ml) : 250
          })
        }
        const docKasir = await getDoc(doc(db, 'pengaturan', 'kasir'))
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
      } catch (err) {
        console.error('Gagal memuat pengaturan:', err)
      }
    }
    fetchPengaturan()

    const unsubPoin = onSnapshot(doc(db, 'pengaturan', 'poin'), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data()
        setPengaturanPoin({
          kelipatan_poin_rp: Number(data.kelipatan_poin_rp) || 10000
        })
      }
    })

    const unsubLaci = onSnapshot(doc(db, 'status_laci', 'sekarang'), (docSnap) => {
      if (docSnap.exists()) {
        const dataLaci = docSnap.data()
        setStatusLaci(dataLaci)
        if (!dataLaci.isOpen) setModalLaciBaru(formatRibuan(dataLaci.modal_awal ?? 0))
        if (!dataLaci.isOpen) setModalLaciBaru(formatRibuan(dataLaci.modal_awal ?? 0))
      } else {
        setStatusLaci({ isOpen: false })
        setModalLaciBaru('0')
        setModalLaciBaru('0')
      }
    })

    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      const semuaProduk = snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() }))
      setProdukList(semuaProduk.filter(p => p.kategori === 'Bibit' || p.kategori === 'Botol' || p.kategori === 'Campuran'))
    })

    const unsubPelanggan = onSnapshot(collection(db, 'pelanggan'), (snapshot) => {
      setPelangganList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
    })

    const qTrx = query(collection(db, 'transaksi'), orderBy('tanggal', 'desc'))
    const unsubTrx = onSnapshot(qTrx, (snapshot) => {
      setTransaksiList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
    })

    const unsubPengToko = onSnapshot(collection(db, 'pengeluaran'), (snapshot) => {
      setPengeluaranTokoList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
    })

    return () => {
      unsubLaci()
      unsubProduk()
      unsubPelanggan()
      unsubTrx()
      unsubPengToko()
      unsubPoin()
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

  // Konversi satuan Botol (Ecer / Lusin / Dus) memakai harga jual eceran normal (tanpa harga grosir botol)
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

  // Konversi satuan Botol (Ecer / Lusin / Dus) memakai harga jual eceran normal (tanpa harga grosir botol)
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
    const hargaEceran = Number(item.harga_eceran_asli ?? item.jual) || 0
    if (item.kategori !== 'Bibit') return { harga: hargaEceran, labelTier: 'Normal' }

    if (mode === 'lusinan') {
      const hLusin = Number(item.harga_lusinan) || 0
      return { harga: hLusin > 0 ? hLusin : hargaEceran, labelTier: hLusin > 0 ? 'Lusinan' : 'Eceran' }
      const hLusin = Number(item.harga_lusinan) || 0
      return { harga: hLusin > 0 ? hLusin : hargaEceran, labelTier: hLusin > 0 ? 'Lusinan' : 'Eceran' }
    }
    if (mode === 'grosir_50') {
      const h50 = Number(item.harga_grosir_50) || 0
      return { harga: h50 > 0 ? h50 : hargaEceran, labelTier: h50 > 0 ? '50-100ml' : 'Eceran' }
      const h50 = Number(item.harga_grosir_50) || 0
      return { harga: h50 > 0 ? h50 : hargaEceran, labelTier: h50 > 0 ? '50-100ml' : 'Eceran' }
    }
    if (mode === 'grosir_250') {
      const h250 = Number(item.harga_grosir_250) || 0
      const h50 = Number(item.harga_grosir_50) || 0
      const h = h250 || h50 || hargaEceran
      return { harga: h, labelTier: h250 > 0 ? '250ml Up' : h50 > 0 ? '50-100ml' : 'Eceran' }
      const h250 = Number(item.harga_grosir_250) || 0
      const h50 = Number(item.harga_grosir_50) || 0
      const h = h250 || h50 || hargaEceran
      return { harga: h, labelTier: h250 > 0 ? '250ml Up' : h50 > 0 ? '50-100ml' : 'Eceran' }
    }
    if (mode === 'segel_500') {
      const hSegel = Number(item.harga_segel_500) || 0
      return { harga: hSegel > 0 ? hSegel : hargaEceran * 500, labelTier: 'Segel 500ml' }
      const hSegel = Number(item.harga_segel_500) || 0
      return { harga: hSegel > 0 ? hSegel : hargaEceran * 500, labelTier: 'Segel 500ml' }
    }
    return { harga: hargaEceran, labelTier: 'Eceran' }
    return { harga: hargaEceran, labelTier: 'Eceran' }
  }

  const gantiModeTransaksi = (modeBaru) => {
    if (modeBaru === modeTransaksi) return

    const wasSegel = modeTransaksi === 'segel_500'
    const isNowSegel = modeBaru === 'segel_500'

    if (wasSegel !== isNowSegel) {
      setKeranjang([])
      setDiskonPersen('')
      setModeTransaksi(modeBaru)
      setKategoriAktif(isNowSegel ? 'Bibit' : 'Semua')
      setKategoriAktif(isNowSegel ? 'Bibit' : 'Semua')
      return
    }

    setModeTransaksi(modeBaru)
    if (modeBaru !== 'eceran') setDiskonPersen('')

    setKeranjang(prev => prev.map(item => {
      const produkMaster = produkList.find(p => p.id === (item.real_id || item.id)) || item

      if (item.kategori === 'Botol') {
        const stokToko = Number(produkMaster.stok_toko ?? item.stok_toko) || 0
        const sumberBotol = {
          ...produkMaster,
          harga_eceran_asli: Number(produkMaster.jual ?? item.harga_eceran_asli ?? item.jual) || 0,
          modal_asli: Number(produkMaster.modal ?? item.modal_asli ?? item.modal) || 0
        }

        if (modeBaru === 'lusinan' && item.satuan_botol !== 'dus' && stokToko >= 12) {
          const infoBotol = getInfoSatuanBotol(sumberBotol, 'lusin')
          return {
            ...item,
            ...infoBotol,
            qty: 1,
            qty_pcs: 12,
            stok_toko: stokToko
          }
        }

        if (modeBaru === 'eceran' && item.satuan_botol && item.satuan_botol !== 'ecer') {
          const infoBotol = getInfoSatuanBotol(sumberBotol, 'ecer')
          const totalPcsSaatIni = Number((parseQty(item.qty) * (Number(item.qty_per_unit) || 1)).toFixed(2)) || 1
          return {
            ...item,
            ...infoBotol,
            qty: totalPcsSaatIni,
            qty_pcs: totalPcsSaatIni,
            stok_toko: stokToko
          }
        }

        const infoBotol = getInfoSatuanBotol(sumberBotol, item.satuan_botol || 'ecer')
        const qtyVal = parseQty(item.qty)
        return {
          ...item,
          ...infoBotol,
          qty_pcs: Number((qtyVal * infoBotol.qty_per_unit).toFixed(2)),
          stok_toko: stokToko
        }
      }

      const produkMaster = produkList.find(p => p.id === (item.real_id || item.id)) || item

      if (item.kategori === 'Botol') {
        const stokToko = Number(produkMaster.stok_toko ?? item.stok_toko) || 0
        const sumberBotol = {
          ...produkMaster,
          harga_eceran_asli: Number(produkMaster.jual ?? item.harga_eceran_asli ?? item.jual) || 0,
          modal_asli: Number(produkMaster.modal ?? item.modal_asli ?? item.modal) || 0
        }

        if (modeBaru === 'lusinan' && item.satuan_botol !== 'dus' && stokToko >= 12) {
          const infoBotol = getInfoSatuanBotol(sumberBotol, 'lusin')
          return {
            ...item,
            ...infoBotol,
            qty: 1,
            qty_pcs: 12,
            stok_toko: stokToko
          }
        }

        if (modeBaru === 'eceran' && item.satuan_botol && item.satuan_botol !== 'ecer') {
          const infoBotol = getInfoSatuanBotol(sumberBotol, 'ecer')
          const totalPcsSaatIni = Number((parseQty(item.qty) * (Number(item.qty_per_unit) || 1)).toFixed(2)) || 1
          return {
            ...item,
            ...infoBotol,
            qty: totalPcsSaatIni,
            qty_pcs: totalPcsSaatIni,
            stok_toko: stokToko
          }
        }

        const infoBotol = getInfoSatuanBotol(sumberBotol, item.satuan_botol || 'ecer')
        const qtyVal = parseQty(item.qty)
        return {
          ...item,
          ...infoBotol,
          qty_pcs: Number((qtyVal * infoBotol.qty_per_unit).toFixed(2)),
          stok_toko: stokToko
        }
      }

      if (item.kategori !== 'Bibit') return item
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
        stok_toko: Number(produkMaster.stok_toko ?? item.stok_toko) || 0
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
        stok_toko: Number(produkMaster.stok_toko ?? item.stok_toko) || 0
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
    if (modalLaciBaru === '' || modalAwal < 0) return Swal.fire('Error', 'Masukkan modal awal receh (Boleh 0).', 'error')
    try {
      await setDoc(doc(db, 'status_laci', 'sekarang'), { isOpen: true, modal_awal: modalAwal, petugas_buka: userNama, waktu_buka: new Date().toISOString() }, { merge: true })
      rekamAktivitas('Buka Laci Kasir', `Memulai Shift dengan modal receh Rp ${modalAwal.toLocaleString('id-ID')}`)
      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Laci Dibuka! Selamat berjualan.', showConfirmButton: false, timer: 2000 })
    } catch (err) {
      Swal.fire('Error', err.message, 'error')
    }
  }

  const prosesTutupLaci = async () => {
    if (sedangTutupShift) return
    if (sedangTutupShift) return
    const setoran = parseRibuan(formTutupShift.setoran)
    const sisa = parseRibuan(formTutupShift.sisaLaci)

    if (formTutupShift.setoran === '' || formTutupShift.sisaLaci === '') {
      return Swal.fire('Error', 'Isi nominal setoran tunai dan uang sisa laci secara lengkap.', 'error')
    }
    if (formTutupShift.setoran === '' || formTutupShift.sisaLaci === '') {
      return Swal.fire('Error', 'Isi nominal setoran tunai dan uang sisa laci secara lengkap.', 'error')
    }

    setSedangTutupShift(true)
    setSedangTutupShift(true)
    try {
      Swal.fire({ title: 'Menutup Shift Kasir...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })
      Swal.fire({ title: 'Menutup Shift Kasir...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })

      let totalTunaiTrx = 0
      let totalQRIS = 0
      let totalTF = 0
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

      const laporanShiftPayload = {
      const laporanShiftPayload = {
        waktu_buka: statusLaci.waktu_buka,
        waktu_tutup: new Date().toISOString(),
        petugas: userNama,
        modal_awal: Number(statusLaci.modal_awal) || 0,
        modal_awal: Number(statusLaci.modal_awal) || 0,
        setoran_tunai: setoran,
        sisa_di_laci: sisa,
        pengeluaran_laci: pengeluaranShiftIni,
        total_qris: totalQRIS,
        total_transfer: totalTF,
        total_tunai_sistem: totalTunaiTrx,
        total_struk: trxShiftIni.length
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

      const laporanRef = doc(collection(db, 'laporan_shift'))
      const laciRef = doc(db, 'status_laci', 'sekarang')
      const CHUNK_SIZE = 450

      if (operasiBatch.length <= CHUNK_SIZE) {
        const batch = writeBatch(db)
        batch.set(laporanRef, laporanShiftPayload)
        operasiBatch.forEach(op => batch.update(doc(db, op.col, op.id), { is_rekapan_shift: true }))
        batch.set(laciRef, statusLaciTutupPayload)
        await batch.commit()
      } else {
        for (let i = 0; i < operasiBatch.length; i += CHUNK_SIZE) {
          const batch = writeBatch(db)
          operasiBatch.slice(i, i + CHUNK_SIZE).forEach(op => {
            batch.update(doc(db, op.col, op.id), { is_rekapan_shift: true })
          })
          await batch.commit()
        }
        const finalBatch = writeBatch(db)
        finalBatch.set(laporanRef, laporanShiftPayload)
        finalBatch.set(laciRef, statusLaciTutupPayload)
        await finalBatch.commit()
      }

      rekamAktivitas('Tutup Shift Kasir', `Menyetorkan tunai Rp ${setoran.toLocaleString('id-ID')} dan menyisakan laci Rp ${sisa.toLocaleString('id-ID')}`)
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

      const laporanRef = doc(collection(db, 'laporan_shift'))
      const laciRef = doc(db, 'status_laci', 'sekarang')
      const CHUNK_SIZE = 450

      if (operasiBatch.length <= CHUNK_SIZE) {
        const batch = writeBatch(db)
        batch.set(laporanRef, laporanShiftPayload)
        operasiBatch.forEach(op => batch.update(doc(db, op.col, op.id), { is_rekapan_shift: true }))
        batch.set(laciRef, statusLaciTutupPayload)
        await batch.commit()
      } else {
        for (let i = 0; i < operasiBatch.length; i += CHUNK_SIZE) {
          const batch = writeBatch(db)
          operasiBatch.slice(i, i + CHUNK_SIZE).forEach(op => {
            batch.update(doc(db, op.col, op.id), { is_rekapan_shift: true })
          })
          await batch.commit()
        }
        const finalBatch = writeBatch(db)
        finalBatch.set(laporanRef, laporanShiftPayload)
        finalBatch.set(laciRef, statusLaciTutupPayload)
        await finalBatch.commit()
      }

      rekamAktivitas('Tutup Shift Kasir', `Menyetorkan tunai Rp ${setoran.toLocaleString('id-ID')} dan menyisakan laci Rp ${sisa.toLocaleString('id-ID')}`)

      setShowModalShift(false)
      setFormTutupShift({ setoran: '', sisaLaci: '' })

      Swal.fire({
        icon: 'success',
        title: 'Shift Berakhir!',
        text: 'Laporan shift dan setoran tunai berhasil dikirim ke Owner.',
        confirmButtonText: 'Kembali ke Dashboard',
        allowOutsideClick: false
      }).then(() => { navigate('/dashboard') })

      Swal.fire({
        icon: 'success',
        title: 'Shift Berakhir!',
        text: 'Laporan shift dan setoran tunai berhasil dikirim ke Owner.',
        confirmButtonText: 'Kembali ke Dashboard',
        allowOutsideClick: false
      }).then(() => { navigate('/dashboard') })
    } catch (err) {
      Swal.fire('Error', err.message, 'error')
    } finally {
      setSedangTutupShift(false)
    } finally {
      setSedangTutupShift(false)
    }
  }

  const simpanPengeluaranToko = async () => {
    const nom = parseRibuan(formPengeluaranToko.nominal)
    const ketBersih = formPengeluaranToko.keterangan.trim()
    if (nom <= 0 || !ketBersih) return Swal.fire('Error', 'Data tidak valid!', 'error')
    Swal.fire({ title: 'Menyimpan pengeluaran...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })
    const ketBersih = formPengeluaranToko.keterangan.trim()
    if (nom <= 0 || !ketBersih) return Swal.fire('Error', 'Data tidak valid!', 'error')
    Swal.fire({ title: 'Menyimpan pengeluaran...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })
    try {
      await addDoc(collection(db, 'pengeluaran'), {
        tanggal: new Date().toISOString(),
        petugas: userNama,
        nominal: nom,
        keterangan: ketBersih,
        keterangan: ketBersih,
        sumber: 'Toko Fisik',
        is_rekapan_shift: false
      })
      rekamAktivitas('Pengeluaran Toko', `Mencatat kas keluar Rp ${nom.toLocaleString('id-ID')} untuk ${ketBersih}`)
      Swal.fire('Tersimpan', `${ketBersih} Rp ${nom.toLocaleString('id-ID')} dicatat.`, 'success')
      rekamAktivitas('Pengeluaran Toko', `Mencatat kas keluar Rp ${nom.toLocaleString('id-ID')} untuk ${ketBersih}`)
      Swal.fire('Tersimpan', `${ketBersih} Rp ${nom.toLocaleString('id-ID')} dicatat.`, 'success')
      setShowModalPengeluaranToko(false)
      setFormPengeluaranToko({ nominal: '', keterangan: '' })
    } catch (err) {
      Swal.fire('Gagal', err.message, 'error')
    }
  }

  // Sinkronkan pelanggan terpilih dengan data terbaru dari Firestore
  const pelangganAktif = pelangganTerpilih
    ? (pelangganList.find(p => p.id === pelangganTerpilih.id) || pelangganTerpilih)
    : null

  // Sinkronkan pelanggan terpilih dengan data terbaru dari Firestore
  const pelangganAktif = pelangganTerpilih
    ? (pelangganList.find(p => p.id === pelangganTerpilih.id) || pelangganTerpilih)
    : null

  // ==================== KALKULASI DANA OPERASIONAL & POIN POTONGAN OTOMATIS ====================
  const isModeGrosir = modeTransaksi !== 'eceran'

  const subTotal = Math.round(keranjang.reduce((total, item) => total + ((Number(item.jual) || 0) * parseQty(item.qty)), 0))
  const totalModal = Math.round(keranjang.reduce((total, item) => total + ((Number(item.modal) || 0) * parseQty(item.qty)), 0))

  const totalCairanBibit = keranjang
    .filter(i => i.kategori === 'Bibit')
    .reduce((sum, i) => {
      const q = parseQty(i.qty)
      return sum + (i.isSegel ? (Number(i.berat_ml) || 500) * q : q)
    }, 0)

  const rateOperasionalPerMl = isModeGrosir ? 0 : (Number(pengaturanToko.dana_operasional_per_ml) || 0)
  const totalUp = Math.round(totalCairanBibit * rateOperasionalPerMl)

  const persenAktif = isModeGrosir ? 0 : Math.min(100, Math.max(0, Number(diskonPersen) || 0))
  const persenAktif = isModeGrosir ? 0 : Math.min(100, Math.max(0, Number(diskonPersen) || 0))
  const nominalDiskon = Math.round((subTotal * persenAktif) / 100)
  const totalSetelahDiskonPersen = Math.max(0, subTotal - nominalDiskon)

  const totalNominalBibit = Math.round(
    keranjang
      .filter(i => i.kategori === 'Bibit')
      .reduce((sum, i) => sum + ((Number(i.jual) || 0) * parseQty(i.qty)), 0)
  )
  const nominalBibitSetelahDiskon = Math.round(totalNominalBibit * (1 - (persenAktif / 100)))
  const kelipatanPoinRp = Number(pengaturanPoin.kelipatan_poin_rp) || 10000
  const poinDidapat = (!isModeGrosir && kelipatanPoinRp > 0) ? Math.floor(nominalBibitSetelahDiskon / kelipatanPoinRp) : 0

  const poinAwalPelanggan = pelangganAktif ? (Number(pelangganAktif.poin) || 0) : 0
  const totalAkumulasiPoin = (!isModeGrosir && pelangganAktif) ? (poinAwalPelanggan + poinDidapat) : 0
  const jumlahKelipatan10 = (!isModeGrosir && pelangganAktif) ? Math.floor(totalAkumulasiPoin / 10) : 0
  const poinAwalPelanggan = pelangganAktif ? (Number(pelangganAktif.poin) || 0) : 0
  const totalAkumulasiPoin = (!isModeGrosir && pelangganAktif) ? (poinAwalPelanggan + poinDidapat) : 0
  const jumlahKelipatan10 = (!isModeGrosir && pelangganAktif) ? Math.floor(totalAkumulasiPoin / 10) : 0

  const maksimalPotongan = Math.floor(totalSetelahDiskonPersen / 10000)
  const paketPotonganTerpakai = Math.min(jumlahKelipatan10, maksimalPotongan)
  const poinDigunakan = paketPotonganTerpakai * 10
  const potonganPoinRp = paketPotonganTerpakai * 10000
  const sisaPoinAkhir = (!isModeGrosir && pelangganAktif) ? (totalAkumulasiPoin - poinDigunakan) : poinAwalPelanggan
  const sisaPoinAkhir = (!isModeGrosir && pelangganAktif) ? (totalAkumulasiPoin - poinDigunakan) : poinAwalPelanggan

  const grandTotal = Math.max(0, totalSetelahDiskonPersen - potonganPoinRp)
  const labaKotor = grandTotal - totalModal
  const labaBersihFinal = labaKotor - totalUp

  // Indikator info cepat di nota (menghitung total pcs botol termasuk Lsn/Dus)
  // Indikator info cepat di nota (menghitung total pcs botol termasuk Lsn/Dus)
  const totalBotolKeranjang = keranjang
    .filter(i => i.kategori === 'Botol' && !i.isBonus)
    .reduce((sum, i) => sum + (parseQty(i.qty) * (Number(i.qty_per_unit) || 1)), 0)
    .reduce((sum, i) => sum + (parseQty(i.qty) * (Number(i.qty_per_unit) || 1)), 0)
  const jumlahAromaBibit = keranjang.filter(i => i.kategori === 'Bibit' && !i.isBonus).length

  const infoKapasitasBotol = (() => {
    if (modeTransaksi === 'segel_500') return null
    const totalBibitSaja = keranjang
      .filter(item => item.kategori === 'Bibit' && !item.isBonus)
      .reduce((sum, item) => sum + parseQty(item.qty), 0)
    const totalCairan = keranjang
      .filter(item => (item.kategori === 'Bibit' || item.kategori === 'Campuran') && !item.isBonus)
      .reduce((sum, item) => sum + parseQty(item.qty), 0)
    const itemBotol = keranjang.filter(item => item.kategori === 'Botol' && !item.isBonus)
    if (itemBotol.length === 0) return null
    let totalKapasitas = 0
    let semuaDikenali = true
    itemBotol.forEach(botol => {
      const match = (botol.nama || '').match(/(\d+)\s*ml/i)
      const totalPcsBotol = parseQty(botol.qty) * (Number(botol.qty_per_unit) || 1)
      if (match) totalKapasitas += parseInt(match[1], 10) * totalPcsBotol
      const match = (botol.nama || '').match(/(\d+)\s*ml/i)
      const totalPcsBotol = parseQty(botol.qty) * (Number(botol.qty_per_unit) || 1)
      if (match) totalKapasitas += parseInt(match[1], 10) * totalPcsBotol
      else semuaDikenali = false
    })
    if (!semuaDikenali) return null
    return {
      totalBibitSaja,
      totalCairan,
      totalKapasitas,
      bibitMelebihi: totalBibitSaja > totalKapasitas,
      luber: totalCairan > totalKapasitas
    }
  })()

  // 1-KLIK TAMBAH KE KERANJANG (TANPA POP-UP)
  const tambahKeKeranjang = (produk) => {
    if (!statusLaci?.isOpen) return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: 'Buka laci shift dulu!', showConfirmButton: false, timer: 1500 })

    if (modeTransaksi === 'segel_500') {
      if (produk.kategori !== 'Bibit') return
      const stokGudang = Number(produk.stok_gudang) || 0
      const stokGudang = Number(produk.stok_gudang) || 0
      const segelKey = `segel-${produk.id}-500`
      const ada = keranjang.find(i => i.id === segelKey)
      const qtySekarang = ada ? parseQty(ada.qty) : 0

      if ((qtySekarang + 1) * 500 > stokGudang) {
        return Swal.fire({ toast: true, position: 'top', icon: 'error', title: `Stok gudang ${produk.nama} tidak cukup (${stokGudang} ml)`, showConfirmButton: false, timer: 1800 })
      }

      if (ada) {
        setKeranjang(prev => prev.map(i =>
          i.id === segelKey ? { ...i, qty: Number((qtySekarang + 1).toFixed(2)), stok_gudang: stokGudang } : i
        ))
        setKeranjang(prev => prev.map(i =>
          i.id === segelKey ? { ...i, qty: Number((qtySekarang + 1).toFixed(2)), stok_gudang: stokGudang } : i
        ))
      } else {
        const infoHarga = hitungHargaItem(produk, 'segel_500')
        setKeranjang(prev => [...prev, {
        setKeranjang(prev => [...prev, {
          id: segelKey,
          real_id: produk.id,
          nama: `${produk.nama} (Segel 500ml)`,
          kategori: 'Bibit',
          harga_eceran_asli: Number(produk.jual) || 0,
          harga_eceran_asli: Number(produk.jual) || 0,
          jual: infoHarga.harga,
          modal: (Number(produk.modal) || 0) * 500,
          qty: 1,
          berat_ml: 500,
          isSegel: true,
          tier_label: 'Segel 500ml',
          stok_gudang: stokGudang,
          gambar: produk.gambar || ''
        }])
      }
      return
    }

    const stokToko = Number(produk.stok_toko) || 0
    if (stokToko <= 0) {
    const stokToko = Number(produk.stok_toko) || 0
    if (stokToko <= 0) {
      return Swal.fire({ toast: true, position: 'top', icon: 'error', title: 'Stok toko habis!', showConfirmButton: false, timer: 1300 })
    }

    const ada = keranjang.find(item => (item.real_id || item.id) === produk.id && !item.isSegel)

    // Penanganan khusus kategori Botol (mendukung satuan Ecer / Lsn / Dus dengan harga eceran normal)
    if (produk.kategori === 'Botol') {
      const sumberBotol = {
        ...produk,
        harga_eceran_asli: Number(produk.jual) || 0,
        modal_asli: Number(produk.modal) || 0
      }

      if (ada) {
        const satuanAktif = ada.satuan_botol || 'ecer'
        const infoBotol = getInfoSatuanBotol(sumberBotol, satuanAktif)
        const qtyBaru = Number((parseQty(ada.qty) + 1).toFixed(2))
        const qtyPcsBaru = Number((qtyBaru * infoBotol.qty_per_unit).toFixed(2))

        if (qtyPcsBaru > stokToko) {
          return Swal.fire({
            toast: true, position: 'top', icon: 'warning',
            title: `Maksimal stok ${stokToko} pcs`,
            showConfirmButton: false, timer: 1300
          })
        }

        setKeranjang(prev => prev.map(item =>
          item.id === ada.id
            ? {
                ...item,
                ...infoBotol,
                qty: qtyBaru,
                qty_pcs: qtyPcsBaru,
                stok_toko: stokToko
              }
            : item
        ))
      } else {
        const satuanAwal = (modeTransaksi === 'lusinan' && stokToko >= 12) ? 'lusin' : 'ecer'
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

    if (ada) {
      const qtyBaru = Number((parseQty(ada.qty) + 1).toFixed(2))
      if (qtyBaru > stokToko) {
        return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: `Maksimal stok ${stokToko}`, showConfirmButton: false, timer: 1300 })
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
    const ada = keranjang.find(item => (item.real_id || item.id) === produk.id && !item.isSegel)

    // Penanganan khusus kategori Botol (mendukung satuan Ecer / Lsn / Dus dengan harga eceran normal)
    if (produk.kategori === 'Botol') {
      const sumberBotol = {
        ...produk,
        harga_eceran_asli: Number(produk.jual) || 0,
        modal_asli: Number(produk.modal) || 0
      }

      if (ada) {
        const satuanAktif = ada.satuan_botol || 'ecer'
        const infoBotol = getInfoSatuanBotol(sumberBotol, satuanAktif)
        const qtyBaru = Number((parseQty(ada.qty) + 1).toFixed(2))
        const qtyPcsBaru = Number((qtyBaru * infoBotol.qty_per_unit).toFixed(2))

        if (qtyPcsBaru > stokToko) {
          return Swal.fire({
            toast: true, position: 'top', icon: 'warning',
            title: `Maksimal stok ${stokToko} pcs`,
            showConfirmButton: false, timer: 1300
          })
        }

        setKeranjang(prev => prev.map(item =>
          item.id === ada.id
            ? {
                ...item,
                ...infoBotol,
                qty: qtyBaru,
                qty_pcs: qtyPcsBaru,
                stok_toko: stokToko
              }
            : item
        ))
      } else {
        const satuanAwal = (modeTransaksi === 'lusinan' && stokToko >= 12) ? 'lusin' : 'ecer'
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

    if (ada) {
      const qtyBaru = Number((parseQty(ada.qty) + 1).toFixed(2))
      if (qtyBaru > stokToko) {
        return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: `Maksimal stok ${stokToko}`, showConfirmButton: false, timer: 1300 })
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
      let qtyAwal = 1
      if (produk.kategori === 'Bibit') {
        if (modeTransaksi === 'grosir_50' && stokToko >= 50) qtyAwal = 50
        else if (modeTransaksi === 'grosir_250' && stokToko >= 250) qtyAwal = 250
        if (modeTransaksi === 'grosir_50' && stokToko >= 50) qtyAwal = 50
        else if (modeTransaksi === 'grosir_250' && stokToko >= 250) qtyAwal = 250
      }
      setKeranjang(prev => [...prev, {
      setKeranjang(prev => [...prev, {
        ...produk,
        real_id: produk.id,
        harga_eceran_asli: sumberHarga.harga_eceran_asli,
        real_id: produk.id,
        harga_eceran_asli: sumberHarga.harga_eceran_asli,
        jual: infoHarga.harga,
        modal: Number(produk.modal) || 0,
        modal: Number(produk.modal) || 0,
        tier_label: infoHarga.labelTier,
        stok_toko: stokToko,
        stok_toko: stokToko,
        qty: qtyAwal
      }])
    }
  }

  // Ubah satuan Botol (Ecer / Lsn / Dus) di dalam keranjang dengan harga eceran normal
  const ubahSatuanBotol = (itemId, satuanBaru) => {
    const itemTarget = keranjang.find(i => i.id === itemId)
    if (!itemTarget || itemTarget.kategori !== 'Botol') return

    const produkMaster = produkList.find(p => p.id === (itemTarget.real_id || itemTarget.id)) || itemTarget
    const stokToko = Number(produkMaster.stok_toko ?? itemTarget.stok_toko) || 0
    const sumberBotol = {
      ...produkMaster,
      harga_eceran_asli: Number(produkMaster.jual ?? itemTarget.harga_eceran_asli ?? itemTarget.jual) || 0,
      modal_asli: Number(produkMaster.modal ?? itemTarget.modal_asli ?? itemTarget.modal) || 0
    }

    if (satuanBaru === 'dus' && (Number(sumberBotol.isi_per_dus) || 0) <= 0) {
      return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: 'Isi per dus belum diatur di Gudang', showConfirmButton: false, timer: 1600 })
    }

    const infoBotol = getInfoSatuanBotol(sumberBotol, satuanBaru)
    if (stokToko < infoBotol.qty_per_unit) {
      return Swal.fire({
        toast: true, position: 'top', icon: 'warning',
        title: `Stok toko tidak cukup untuk 1 ${infoBotol.satuan_label} (butuh ${infoBotol.qty_per_unit} pcs, sisa ${stokToko} pcs)`,
        showConfirmButton: false, timer: 1800
      })
    }

    const qtySaatIni = parseQty(itemTarget.qty) || 1
    const qtyFinal = (qtySaatIni * infoBotol.qty_per_unit > stokToko) ? 1 : qtySaatIni
    const qtyPcsFinal = Number((qtyFinal * infoBotol.qty_per_unit).toFixed(2))

    setKeranjang(prev => prev.map(item =>
      item.id === itemId
        ? {
            ...item,
            ...infoBotol,
            qty: qtyFinal,
            qty_pcs: qtyPcsFinal,
            stok_toko: stokToko
          }
        : item
    ))
  }

  // Ubah satuan Botol (Ecer / Lsn / Dus) di dalam keranjang dengan harga eceran normal
  const ubahSatuanBotol = (itemId, satuanBaru) => {
    const itemTarget = keranjang.find(i => i.id === itemId)
    if (!itemTarget || itemTarget.kategori !== 'Botol') return

    const produkMaster = produkList.find(p => p.id === (itemTarget.real_id || itemTarget.id)) || itemTarget
    const stokToko = Number(produkMaster.stok_toko ?? itemTarget.stok_toko) || 0
    const sumberBotol = {
      ...produkMaster,
      harga_eceran_asli: Number(produkMaster.jual ?? itemTarget.harga_eceran_asli ?? itemTarget.jual) || 0,
      modal_asli: Number(produkMaster.modal ?? itemTarget.modal_asli ?? itemTarget.modal) || 0
    }

    if (satuanBaru === 'dus' && (Number(sumberBotol.isi_per_dus) || 0) <= 0) {
      return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: 'Isi per dus belum diatur di Gudang', showConfirmButton: false, timer: 1600 })
    }

    const infoBotol = getInfoSatuanBotol(sumberBotol, satuanBaru)
    if (stokToko < infoBotol.qty_per_unit) {
      return Swal.fire({
        toast: true, position: 'top', icon: 'warning',
        title: `Stok toko tidak cukup untuk 1 ${infoBotol.satuan_label} (butuh ${infoBotol.qty_per_unit} pcs, sisa ${stokToko} pcs)`,
        showConfirmButton: false, timer: 1800
      })
    }

    const qtySaatIni = parseQty(itemTarget.qty) || 1
    const qtyFinal = (qtySaatIni * infoBotol.qty_per_unit > stokToko) ? 1 : qtySaatIni
    const qtyPcsFinal = Number((qtyFinal * infoBotol.qty_per_unit).toFixed(2))

    setKeranjang(prev => prev.map(item =>
      item.id === itemId
        ? {
            ...item,
            ...infoBotol,
            qty: qtyFinal,
            qty_pcs: qtyPcsFinal,
            stok_toko: stokToko
          }
        : item
    ))
  }

  const hapusItem = (item) => {
    setKeranjang(prev => prev.filter(i => i.id !== item.id))
    setKeranjang(prev => prev.filter(i => i.id !== item.id))
  }

  const ubahQtyItem = (id, newQty) => {
    let inputBersih = String(newQty).replace(/[^0-9.,]/g, '')
    const firstSep = inputBersih.search(/[.,]/)
    if (firstSep !== -1) {
      inputBersih = inputBersih.slice(0, firstSep + 1) + inputBersih.slice(firstSep + 1).replace(/[.,]/g, '')
    }
    let inputBersih = String(newQty).replace(/[^0-9.,]/g, '')
    const firstSep = inputBersih.search(/[.,]/)
    if (firstSep !== -1) {
      inputBersih = inputBersih.slice(0, firstSep + 1) + inputBersih.slice(firstSep + 1).replace(/[.,]/g, '')
    }
    const numVal = parseQty(inputBersih)

    const itemTarget = keranjang.find(i => i.id === id)
    if (!itemTarget) return

    const produkMaster = produkList.find(p => p.id === (itemTarget.real_id || itemTarget.id)) || itemTarget

    const produkMaster = produkList.find(p => p.id === (itemTarget.real_id || itemTarget.id)) || itemTarget

    if (itemTarget.isSegel) {
      const stokGudang = Number(produkMaster.stok_gudang ?? itemTarget.stok_gudang) || 0
      const beratMl = Number(itemTarget.berat_ml) || 500
      if (numVal * beratMl > stokGudang) {
        return Swal.fire({
          toast: true, position: 'top', icon: 'warning',
          title: `Maksimal stok gudang ${Math.floor(stokGudang / beratMl)} btl segel`,
          showConfirmButton: false, timer: 1500
        })
      const stokGudang = Number(produkMaster.stok_gudang ?? itemTarget.stok_gudang) || 0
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
      setKeranjang(prev => prev.map(item =>
        item.id === id ? { ...item, qty: inputBersih, stok_gudang: stokGudang } : item
      ))
      return
    }

    const stokToko = Number(produkMaster.stok_toko ?? itemTarget.stok_toko) || 0

    if (itemTarget.kategori === 'Botol') {
      const sumberBotol = {
        ...produkMaster,
        harga_eceran_asli: Number(produkMaster.jual ?? itemTarget.harga_eceran_asli ?? itemTarget.jual) || 0,
        modal_asli: Number(produkMaster.modal ?? itemTarget.modal_asli ?? itemTarget.modal) || 0
      }
      const infoBotol = getInfoSatuanBotol(sumberBotol, itemTarget.satuan_botol || 'ecer')
      const totalPcsBaru = Number((numVal * infoBotol.qty_per_unit).toFixed(2))

      if (totalPcsBaru > stokToko) {
        const maksUnit = Math.floor(stokToko / infoBotol.qty_per_unit)
        return Swal.fire({
          toast: true, position: 'top', icon: 'warning',
          title: `Stok sisa ${stokToko} pcs (maks ${maksUnit} ${infoBotol.satuan_label})`,
          showConfirmButton: false, timer: 1500
        })
      }

      setKeranjang(prev => prev.map(item =>
        item.id === id
          ? {
              ...item,
              ...infoBotol,
              qty: inputBersih,
              qty_pcs: totalPcsBaru,
              stok_toko: stokToko
            }
          : item
      ))
      return
    }

    if (numVal > stokToko) {
      return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: `Stok sisa ${stokToko}`, showConfirmButton: false, timer: 1300 })
    }

    const sumberHarga = {
      ...produkMaster,
      harga_eceran_asli: Number(produkMaster.jual ?? itemTarget.harga_eceran_asli ?? itemTarget.jual) || 0
    }
    const infoHarga = hitungHargaItem(sumberHarga, modeTransaksi)
    setKeranjang(prev => prev.map(item =>
      item.id === id
        ? {
            ...item,
            qty: inputBersih,
            harga_eceran_asli: sumberHarga.harga_eceran_asli,
            jual: infoHarga.harga,
            modal: Number(produkMaster.modal ?? item.modal) || 0,
            tier_label: infoHarga.labelTier,
            stok_toko: stokToko
          }
    const stokToko = Number(produkMaster.stok_toko ?? itemTarget.stok_toko) || 0

    if (itemTarget.kategori === 'Botol') {
      const sumberBotol = {
        ...produkMaster,
        harga_eceran_asli: Number(produkMaster.jual ?? itemTarget.harga_eceran_asli ?? itemTarget.jual) || 0,
        modal_asli: Number(produkMaster.modal ?? itemTarget.modal_asli ?? itemTarget.modal) || 0
      }
      const infoBotol = getInfoSatuanBotol(sumberBotol, itemTarget.satuan_botol || 'ecer')
      const totalPcsBaru = Number((numVal * infoBotol.qty_per_unit).toFixed(2))

      if (totalPcsBaru > stokToko) {
        const maksUnit = Math.floor(stokToko / infoBotol.qty_per_unit)
        return Swal.fire({
          toast: true, position: 'top', icon: 'warning',
          title: `Stok sisa ${stokToko} pcs (maks ${maksUnit} ${infoBotol.satuan_label})`,
          showConfirmButton: false, timer: 1500
        })
      }

      setKeranjang(prev => prev.map(item =>
        item.id === id
          ? {
              ...item,
              ...infoBotol,
              qty: inputBersih,
              qty_pcs: totalPcsBaru,
              stok_toko: stokToko
            }
          : item
      ))
      return
    }

    if (numVal > stokToko) {
      return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: `Stok sisa ${stokToko}`, showConfirmButton: false, timer: 1300 })
    }

    const sumberHarga = {
      ...produkMaster,
      harga_eceran_asli: Number(produkMaster.jual ?? itemTarget.harga_eceran_asli ?? itemTarget.jual) || 0
    }
    const infoHarga = hitungHargaItem(sumberHarga, modeTransaksi)
    setKeranjang(prev => prev.map(item =>
      item.id === id
        ? {
            ...item,
            qty: inputBersih,
            harga_eceran_asli: sumberHarga.harga_eceran_asli,
            jual: infoHarga.harga,
            modal: Number(produkMaster.modal ?? item.modal) || 0,
            tier_label: infoHarga.labelTier,
            stok_toko: stokToko
          }
        : item
    ))
  }

  const tambahPresetQtyItem = (item, nominalTambah) => {
    const qtySekarang = parseQty(item.qty)
    const qtyBaru = Number((qtySekarang + nominalTambah).toFixed(2))
    ubahQtyItem(item.id, String(qtyBaru))
  }

  const resetQtyItem = (item) => {
    ubahQtyItem(item.id, '0')
  }

  const prosesKlikBayar = async () => {
    if (!statusLaci?.isOpen) {
      return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: 'Buka laci shift dulu!', showConfirmButton: false, timer: 1500 })
    }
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
  let isNonTunaiBerlebih = false
  let totalDiterima = 0
  let kembalianTrx = 0

  if (metodeBayar === 'Tunai') {
    isUangKurang = nominalDiterima < grandTotal
    totalDiterima = nominalDiterima
    kembalianTrx = grandTotal === 0 ? 0 : nominalDiterima - grandTotal
    kembalianTrx = grandTotal === 0 ? 0 : nominalDiterima - grandTotal
  } else if (metodeBayar === 'Campuran') {
    isNonTunaiBerlebih = nominalNonTunaiCampuran > grandTotal
    isNonTunaiBerlebih = nominalNonTunaiCampuran > grandTotal
    totalDiterima = nominalDiterima + nominalNonTunaiCampuran
    isUangKurang = totalDiterima < grandTotal
    kembalianTrx = grandTotal === 0 ? 0 : totalDiterima - grandTotal
    kembalianTrx = grandTotal === 0 ? 0 : totalDiterima - grandTotal
  }

  const simpanHoldBill = () => {
    if (keranjang.length === 0) return
    const waktu = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    setHoldBills(prev => [...prev, {
    setHoldBills(prev => [...prev, {
      id: Date.now(),
      waktu,
      nama: pelangganAktif ? pelangganAktif.nama : 'Tamu Umum',
      nama: pelangganAktif ? pelangganAktif.nama : 'Tamu Umum',
      items: keranjang,
      pelanggan: pelangganAktif,
      modeTransaksi,
      diskonPersen
      pelanggan: pelangganAktif,
      modeTransaksi,
      diskonPersen
    }])
    setKeranjang([])
    setPelangganTerpilih(null)
    setDiskonPersen('')
    setModeTransaksi('eceran')
    Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Transaksi ditahan (Hold)', showConfirmButton: false, timer: 1200 })
  }

  const bukaHoldBill = (bill) => {
    const modeBill = bill.modeTransaksi || 'eceran'
    const modeBill = bill.modeTransaksi || 'eceran'
    setKeranjang(bill.items)
    setPelangganTerpilih(bill.pelanggan)
    setModeTransaksi(modeBill)
    setDiskonPersen(modeBill === 'eceran' ? (bill.diskonPersen || '') : '')
    setKategoriAktif(modeBill === 'segel_500' ? 'Bibit' : 'Semua')
    setHoldBills(prev => prev.filter(b => b.id !== bill.id))
    setModeTransaksi(modeBill)
    setDiskonPersen(modeBill === 'eceran' ? (bill.diskonPersen || '') : '')
    setKategoriAktif(modeBill === 'segel_500' ? 'Bibit' : 'Semua')
    setHoldBills(prev => prev.filter(b => b.id !== bill.id))
    setShowModalHold(false)
    setMobileView('keranjang')
  }

  const cetakStruk = (dataTrx, tampilkanPeringatanPopup = true) => {
    const maxWidth = pengaturanToko.ukuran_kertas === '80mm' ? '76mm' : '48mm'
    const fontSize = pengaturanToko.ukuran_kertas === '80mm' ? '14px' : '11px'
    const printWindow = window.open('', 'PRINT', 'height=600,width=400')

    if (!printWindow) {
      if (tampilkanPeringatanPopup) {
        Swal.fire({
          icon: 'warning',
          title: 'Pop-up Diblokir Browser',
          text: 'Transaksi sudah tersimpan. Izinkan pop-up untuk mencetak struk, lalu gunakan tombol Cetak di menu Riwayat.'
        })
      }
      return false
    }

    const htmlContent = `
      <html>
        <head>
          <title>Struk - ${escapeHtml(pengaturanToko.nama_toko)}</title>
          <title>Struk - ${escapeHtml(pengaturanToko.nama_toko)}</title>
          <style>
            @page { margin: 0; size: auto; }
            body { font-family: 'Courier New', Courier, monospace; width: ${maxWidth}; margin: 0; padding: 0 5px; font-size: ${fontSize}; color: #000; line-height: 1.2; }
            h2 { text-align: center; margin: 5px 0; font-size: ${pengaturanToko.ukuran_kertas === '80mm' ? '18px' : '14px'}; text-transform: uppercase; }
            p { margin: 2px 0; } .center { text-align: center; } .divider { border-bottom: 1px dashed #000; margin: 5px 0; }
            .flex { display: flex; justify-content: space-between; } .bold { font-weight: bold; } .item-name { margin-bottom: 2px; }
          </style>
        </head>
        <body>
          <h2>${escapeHtml(pengaturanToko.nama_toko)}</h2>
          ${pengaturanToko.no_wa ? `<p class="center">WA: ${escapeHtml(pengaturanToko.no_wa)}</p>` : ''}
          <h2>${escapeHtml(pengaturanToko.nama_toko)}</h2>
          ${pengaturanToko.no_wa ? `<p class="center">WA: ${escapeHtml(pengaturanToko.no_wa)}</p>` : ''}
          <div class="divider"></div>
          <p>Tgl : ${escapeHtml(dataTrx.tanggal)}</p>
          <p>Kasir: ${escapeHtml(dataTrx.petugas || userNama)}</p>
          <p>Plg  : ${escapeHtml(dataTrx.pelanggan)}</p>
          ${dataTrx.jenisPenjualan && dataTrx.jenisPenjualan !== 'Eceran' ? `<p class="bold">Jenis: ${escapeHtml(dataTrx.jenisPenjualan.toUpperCase())}</p>` : ''}
          <p>Tgl : ${escapeHtml(dataTrx.tanggal)}</p>
          <p>Kasir: ${escapeHtml(dataTrx.petugas || userNama)}</p>
          <p>Plg  : ${escapeHtml(dataTrx.pelanggan)}</p>
          ${dataTrx.jenisPenjualan && dataTrx.jenisPenjualan !== 'Eceran' ? `<p class="bold">Jenis: ${escapeHtml(dataTrx.jenisPenjualan.toUpperCase())}</p>` : ''}
          <div class="divider"></div>

          ${(dataTrx.items || []).map(item => {
            const qtyNum = Number(item.qty) || 0
            const jualNum = Number(item.jual) || 0
            const qtyPerUnit = Number(item.qty_per_unit) || 1
            const infoSatuan = item.kategori === 'Botol' && qtyPerUnit > 1
              ? `${String(qtyNum).replace('.', ',')} ${escapeHtml(item.satuan_label || '')} (${qtyNum * qtyPerUnit} pcs)`
              : `${String(qtyNum).replace('.', ',')}`
            return `
              <div>
                <p class="item-name">${escapeHtml(item.nama)}</p>
                <div class="flex">
                  <span>${infoSatuan} x${jualNum.toLocaleString('id-ID')}</span>
                  <span>${Math.round(qtyNum * jualNum).toLocaleString('id-ID')}</span>
                </div>
              </div>
            `
          }).join('')}
          ${(dataTrx.items || []).map(item => {
            const qtyNum = Number(item.qty) || 0
            const jualNum = Number(item.jual) || 0
            const qtyPerUnit = Number(item.qty_per_unit) || 1
            const infoSatuan = item.kategori === 'Botol' && qtyPerUnit > 1
              ? `${String(qtyNum).replace('.', ',')} ${escapeHtml(item.satuan_label || '')} (${qtyNum * qtyPerUnit} pcs)`
              : `${String(qtyNum).replace('.', ',')}`
            return `
              <div>
                <p class="item-name">${escapeHtml(item.nama)}</p>
                <div class="flex">
                  <span>${infoSatuan} x${jualNum.toLocaleString('id-ID')}</span>
                  <span>${Math.round(qtyNum * jualNum).toLocaleString('id-ID')}</span>
                </div>
              </div>
            `
          }).join('')}

          <div class="divider"></div>
          <div class="flex"><span>Subtotal:</span><span>${Math.round(Number(dataTrx.subTotal) || 0).toLocaleString('id-ID')}</span></div>
          ${dataTrx.diskon > 0 ? `<div class="flex"><span>Diskon (${dataTrx.persenDiskon}%):</span><span>-${Math.round(dataTrx.diskon).toLocaleString('id-ID')}</span></div>` : ''}
          ${dataTrx.potonganPoin > 0 ? `<div class="flex"><span>Pot. Poin (${dataTrx.poinDipakai}pt):</span><span>-${Math.round(dataTrx.potonganPoin).toLocaleString('id-ID')}</span></div>` : ''}
          <div class="flex"><span>Subtotal:</span><span>${Math.round(Number(dataTrx.subTotal) || 0).toLocaleString('id-ID')}</span></div>
          ${dataTrx.diskon > 0 ? `<div class="flex"><span>Diskon (${dataTrx.persenDiskon}%):</span><span>-${Math.round(dataTrx.diskon).toLocaleString('id-ID')}</span></div>` : ''}
          ${dataTrx.potonganPoin > 0 ? `<div class="flex"><span>Pot. Poin (${dataTrx.poinDipakai}pt):</span><span>-${Math.round(dataTrx.potonganPoin).toLocaleString('id-ID')}</span></div>` : ''}

          <div class="divider"></div>
          <div class="flex bold"><span>TOTAL:</span><span>${Math.round(Number(dataTrx.grandTotal) || 0).toLocaleString('id-ID')}</span></div>
          <div class="flex bold"><span>TOTAL:</span><span>${Math.round(Number(dataTrx.grandTotal) || 0).toLocaleString('id-ID')}</span></div>

          ${dataTrx.metode === 'Campuran' ? `
            <div class="flex"><span>Tunai:</span><span>${Math.round(dataTrx.omset_tunai || 0).toLocaleString('id-ID')}</span></div>
            <div class="flex"><span>${escapeHtml(dataTrx.metodeCampuranNonTunai || 'Non-Tunai')}:</span><span>${Math.round(dataTrx.omset_non_tunai || 0).toLocaleString('id-ID')}</span></div>
            <div class="flex"><span>Kembali:</span><span>${Math.round(dataTrx.kembalian || 0).toLocaleString('id-ID')}</span></div>
            <div class="flex"><span>Tunai:</span><span>${Math.round(dataTrx.omset_tunai || 0).toLocaleString('id-ID')}</span></div>
            <div class="flex"><span>${escapeHtml(dataTrx.metodeCampuranNonTunai || 'Non-Tunai')}:</span><span>${Math.round(dataTrx.omset_non_tunai || 0).toLocaleString('id-ID')}</span></div>
            <div class="flex"><span>Kembali:</span><span>${Math.round(dataTrx.kembalian || 0).toLocaleString('id-ID')}</span></div>
          ` : `
            <div class="flex"><span>Bayar (${escapeHtml(dataTrx.metode)}):</span><span>${Math.round(Number(dataTrx.uangDiterima) || 0).toLocaleString('id-ID')}</span></div>
            ${dataTrx.metode === 'Tunai' ? `<div class="flex"><span>Kembali:</span><span>${Math.round(dataTrx.kembalian || 0).toLocaleString('id-ID')}</span></div>` : ''}
            <div class="flex"><span>Bayar (${escapeHtml(dataTrx.metode)}):</span><span>${Math.round(Number(dataTrx.uangDiterima) || 0).toLocaleString('id-ID')}</span></div>
            ${dataTrx.metode === 'Tunai' ? `<div class="flex"><span>Kembali:</span><span>${Math.round(dataTrx.kembalian || 0).toLocaleString('id-ID')}</span></div>` : ''}
          `}

          ${dataTrx.sisaPoin !== undefined && dataTrx.pelanggan !== 'Umum' ? `
            <div class="divider"></div>
            <div class="flex"><span>Sisa Poin Member:</span><span>${dataTrx.sisaPoin} Poin</span></div>
          ` : ''}

          <div class="divider"></div>
          <p class="center" style="margin-top:8px;">Terima Kasih</p>
          <p class="center" style="margin-top:8px;">Terima Kasih</p>
          <p class="center">Barang yang sudah dibeli tidak dapat ditukar.</p>
          <br/><br/><br/><br/><br/>
        </body>
      </html>
    `
    printWindow.document.write(htmlContent)
    printWindow.document.close()
    printWindow.focus()
    setTimeout(() => { printWindow.print(); printWindow.close() }, 250)
    return true
  }

  const cetakStrukUlang = (trx) => {
    const subTotalTrx = (Number(trx.omset) || 0) + (Number(trx.diskon) || 0) + (Number(trx.potongan_poin) || 0)
    const tanggalFormat = new Date(trx.tanggal).toLocaleString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    const dataTrxStruk = {
      tanggal: tanggalFormat,
      petugas: trx.petugas || userNama,
      petugas: trx.petugas || userNama,
      pelanggan: trx.pelanggan || 'Umum',
      jenisPenjualan: trx.jenis_penjualan || 'Eceran',
      items: trx.items || [],
      subTotal: subTotalTrx,
      diskon: Number(trx.diskon) || 0,
      persenDiskon: Number(trx.diskon_persen) || 0,
      potonganPoin: Number(trx.potongan_poin) || 0,
      poinDipakai: Number(trx.poin_dipakai) || 0,
      grandTotal: Number(trx.omset) || 0,
      diskon: Number(trx.diskon) || 0,
      persenDiskon: Number(trx.diskon_persen) || 0,
      potonganPoin: Number(trx.potongan_poin) || 0,
      poinDipakai: Number(trx.poin_dipakai) || 0,
      grandTotal: Number(trx.omset) || 0,
      metode: trx.metode || 'Tunai',
      kembalian: 0,
      omset_tunai: Number(trx.omset_tunai) || 0,
      omset_non_tunai: Number(trx.omset_non_tunai || trx.omset_qris || trx.omset_transfer) || 0,
      omset_tunai: Number(trx.omset_tunai) || 0,
      omset_non_tunai: Number(trx.omset_non_tunai || trx.omset_qris || trx.omset_transfer) || 0,
      metodeCampuranNonTunai: trx.metode_non_tunai || 'Non-Tunai',
      uangDiterima: Number(trx.omset) || 0
      uangDiterima: Number(trx.omset) || 0
    }
    cetakStruk(dataTrxStruk, true)
  }

  const handleProsesBayar = async (shouldPrint = true) => {
    if (sedangBayar) return
    if (keranjang.length === 0) return
    if (keranjang.some(i => parseQty(i.qty) <= 0)) {
      return Swal.fire({ icon: 'warning', title: 'Jumlah Item Tidak Valid', text: 'Pastikan semua item di keranjang memiliki jumlah lebih dari 0.' })
    }
    if (grandTotal > 0 && (isUangKurang || isNonTunaiBerlebih)) return

    setSedangBayar(true)
    Swal.fire({ title: 'Menyimpan Transaksi...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })
    if (sedangBayar) return
    if (keranjang.length === 0) return
    if (keranjang.some(i => parseQty(i.qty) <= 0)) {
      return Swal.fire({ icon: 'warning', title: 'Jumlah Item Tidak Valid', text: 'Pastikan semua item di keranjang memiliki jumlah lebih dari 0.' })
    }
    if (grandTotal > 0 && (isUangKurang || isNonTunaiBerlebih)) return

    setSedangBayar(true)
    Swal.fire({ title: 'Menyimpan Transaksi...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })

    try {
      const waktuTrx = new Date()
      let omset_tunai = 0
      let omset_qris = 0
      let omset_transfer = 0
      let omset_non_tunai = 0
      let omset_tunai = 0
      let omset_qris = 0
      let omset_transfer = 0
      let omset_non_tunai = 0

      if (metodeBayar === 'Tunai') {
        omset_tunai = grandTotal
      } else if (metodeBayar === 'QRIS') {
        omset_qris = grandTotal
      } else if (metodeBayar === 'Transfer') {
        omset_transfer = grandTotal
      } else if (metodeBayar === 'Campuran') {
        omset_non_tunai = nominalNonTunaiCampuran
        omset_tunai = Math.max(0, grandTotal - omset_non_tunai)
        omset_tunai = Math.max(0, grandTotal - omset_non_tunai)
        if (metodeCampuranNonTunai === 'QRIS') omset_qris = omset_non_tunai
        else omset_transfer = omset_non_tunai
      }

      const keranjangFinal = keranjang.map(item => {
        const qtyNum = parseQty(item.qty)
        const qtyPerUnit = item.kategori === 'Botol' ? (Number(item.qty_per_unit) || 1) : 1
        return {
          ...item,
          qty: qtyNum,
          qty_pcs: Number((qtyNum * qtyPerUnit).toFixed(2))
        }
      })
      const keranjangFinal = keranjang.map(item => {
        const qtyNum = parseQty(item.qty)
        const qtyPerUnit = item.kategori === 'Botol' ? (Number(item.qty_per_unit) || 1) : 1
        return {
          ...item,
          qty: qtyNum,
          qty_pcs: Number((qtyNum * qtyPerUnit).toFixed(2))
        }
      })

      const labelJenisPenjualan = {
        eceran: 'Eceran',
        lusinan: 'Grosir Lusinan',
        grosir_50: 'Grosir 50-100ml',
        grosir_250: 'Grosir 250ml Up',
        segel_500: 'Grosir Segel 500ml'
      }[modeTransaksi] || 'Eceran'

      const labelPelangganStruk = pelangganAktif
        ? `${pelangganAktif.nomor_pelanggan ? `[${pelangganAktif.nomor_pelanggan}] ` : ''}${pelangganAktif.nama}`
      const labelPelangganStruk = pelangganAktif
        ? `${pelangganAktif.nomor_pelanggan ? `[${pelangganAktif.nomor_pelanggan}] ` : ''}${pelangganAktif.nama}`
        : 'Umum'

      const dbPayload = {
        tanggal: waktuTrx.toISOString(),
        sumber: 'Toko (Kasir)',
        jenis_penjualan: labelJenisPenjualan,
        petugas: userNama,
        metode: metodeBayar,
        omset: grandTotal,
        modal: totalModal,
        laba_kotor: labaKotor,
        dana_operasional: totalUp,
        total_ml_bibit: totalCairanBibit,
        laba_bersih: labaBersihFinal,
        laba: labaBersihFinal,
        diskon: nominalDiskon,
        diskon_persen: persenAktif,
        potongan_poin: potonganPoinRp,
        poin_dipakai: poinDigunakan,
        poin_didapat: poinDidapat,
        pelanggan: labelPelangganStruk,
        pelanggan_id: pelangganAktif ? pelangganAktif.id : '',
        nomor_pelanggan: pelangganAktif?.nomor_pelanggan || '',
        pelanggan_id: pelangganAktif ? pelangganAktif.id : '',
        nomor_pelanggan: pelangganAktif?.nomor_pelanggan || '',
        items: keranjangFinal,
        is_rekapan_shift: false,
        omset_tunai,
        omset_qris,
        omset_transfer,
        omset_non_tunai,
        metode_non_tunai: metodeBayar === 'Campuran' ? metodeCampuranNonTunai : ''
      }

      const batch = writeBatch(db)
      const trxRef = doc(collection(db, 'transaksi'))
      batch.set(trxRef, dbPayload)

      const trxRef = doc(collection(db, 'transaksi'))
      batch.set(trxRef, dbPayload)

      const stokTokoUpdates = {}
      const stokGudangUpdates = {}

      keranjangFinal.forEach(item => {
        if (item.isSegel) {
          const targetId = item.real_id
          const qtyMlGudang = (Number(item.berat_ml) || 500) * item.qty
          stokGudangUpdates[targetId] = (stokGudangUpdates[targetId] || 0) + qtyMlGudang
        } else {
          const targetId = item.real_id || item.id
          const qtyPotong = item.kategori === 'Botol' ? (Number(item.qty_pcs) || item.qty) : item.qty
          stokTokoUpdates[targetId] = (stokTokoUpdates[targetId] || 0) + qtyPotong
          const targetId = item.real_id || item.id
          const qtyPotong = item.kategori === 'Botol' ? (Number(item.qty_pcs) || item.qty) : item.qty
          stokTokoUpdates[targetId] = (stokTokoUpdates[targetId] || 0) + qtyPotong
        }
      })

      for (const [id, qtyDeduct] of Object.entries(stokTokoUpdates)) {
        batch.update(doc(db, 'produk', id), { stok_toko: increment(-qtyDeduct) })
        batch.update(doc(db, 'produk', id), { stok_toko: increment(-qtyDeduct) })
      }

      for (const [id, qtyDeductGudang] of Object.entries(stokGudangUpdates)) {
        batch.update(doc(db, 'produk', id), { stok_gudang: increment(-qtyDeductGudang) })
        batch.update(doc(db, 'produk', id), { stok_gudang: increment(-qtyDeductGudang) })
      }

      if (pelangganAktif && !isModeGrosir) {
        batch.update(doc(db, 'pelanggan', pelangganAktif.id), {
      if (pelangganAktif && !isModeGrosir) {
        batch.update(doc(db, 'pelanggan', pelangganAktif.id), {
          poin: sisaPoinAkhir,
          total_belanja: increment(grandTotal)
        })
      }

      await batch.commit()

      const dataTrxStruk = {
        tanggal: waktuTrx.toLocaleString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
        petugas: userNama,
        petugas: userNama,
        pelanggan: labelPelangganStruk,
        jenisPenjualan: labelJenisPenjualan,
        items: [...keranjangFinal],
        subTotal,
        diskon: nominalDiskon,
        persenDiskon: persenAktif,
        potonganPoin: potonganPoinRp,
        poinDipakai: poinDigunakan,
        sisaPoin: sisaPoinAkhir,
        grandTotal,
        metode: metodeBayar,
        kembalian: kembalianTrx,
        omset_tunai,
        omset_non_tunai,
        metodeCampuranNonTunai,
        uangDiterima: grandTotal === 0 ? 0 : metodeBayar === 'Campuran' ? totalDiterima : metodeBayar === 'Tunai' ? nominalDiterima : grandTotal
        uangDiterima: grandTotal === 0 ? 0 : metodeBayar === 'Campuran' ? totalDiterima : metodeBayar === 'Tunai' ? nominalDiterima : grandTotal
      }

      Swal.close()

      const popupCetakDiblokir = shouldPrint && !cetakStruk(dataTrxStruk, false)

      const bannerPopupDiblokir = popupCetakDiblokir
        ? `<div style="margin-top:12px; background:#fffbeb; border:1px solid #f59e0b; color:#92400e; border-radius:10px; padding:8px 10px; font-size:12px; font-weight:700; text-align:left;">
            ⚠️ Pop-up cetak diblokir browser. Izinkan pop-up atau cetak ulang lewat menu Riwayat.
          </div>`
        : ''

      if (pelangganAktif && !isModeGrosir) {
        const namaMember = escapeHtml(pelangganAktif.nama || 'Member')
        const judulLabel = potonganPoinRp > 0 ? 'Sisa Poin' : 'Total Poin Sekarang'
        const pesanInfoPoin = sisaPoinAkhir >= 10
          ? 'Poin siap digunakan pada transaksi berikutnya.'
          : sisaPoinAkhir === 0
            ? 'Kumpulkan 10 poin lagi untuk potongan Rp 10.000.'
            : `Kurang ${10 - sisaPoinAkhir} poin lagi untuk potongan Rp 10.000.`

        Swal.fire({
          icon: 'success',
          title: 'Transaksi Berhasil!',
          html: `
            <div style="font-size:14px; color:#334155; line-height:1.5;">
              <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:10px 12px; text-align:left; font-size:13px;">
                <div style="display:flex; justify-content:space-between;"><span>Poin Awal:</span><b>${poinAwalPelanggan} Poin</b></div>
                <div style="display:flex; justify-content:space-between; color:#059669;"><span>Poin Masuk:</span><b>+${poinDidapat} Poin</b></div>
                ${potonganPoinRp > 0
                  ? `<div style="display:flex; justify-content:space-between; color:#d97706;"><span>Potongan Otomatis:</span><b>-${poinDigunakan} Poin (-Rp ${potonganPoinRp.toLocaleString('id-ID')})</b></div>`
                  : ''
                }
              </div>
              <div style="margin-top:12px; background:#ecfdf5; border:2px solid #10b981; border-radius:14px; padding:12px;">
                <div style="font-size:12px; font-weight:700; color:#047857; text-transform:uppercase; letter-spacing:0.5px;">
                  ${judulLabel} ${namaMember}
                </div>
                <div style="font-size:32px; font-weight:900; color:#059669; margin-top:4px;">
                  ${sisaPoinAkhir} Poin
                </div>
                <div style="font-size:11px; font-weight:700; color:#047857; margin-top:4px;">
                  ${pesanInfoPoin}
                </div>
              </div>
              ${bannerPopupDiblokir}
            </div>
          `,
          confirmButtonColor: '#059669',
          confirmButtonText: 'OK, Selesai',
          allowOutsideClick: false
        })
      } else if (popupCetakDiblokir) {
        Swal.fire({
          icon: 'warning',
          title: 'Tersimpan (Pop-up Diblokir)',
          text: 'Transaksi sudah tersimpan, tetapi jendela cetak diblokir browser. Izinkan pop-up lalu cetak ulang dari menu Riwayat.',
          confirmButtonColor: '#d97706'
        })
      } else {
        Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: shouldPrint ? 'Tersimpan & Struk Dicetak!' : 'Transaksi Tersimpan!', timer: 1600, showConfirmButton: false })
      }

      setKeranjang([])
      setPelangganTerpilih(null)
      setDiskonPersen('')
      setModeTransaksi('eceran')
      setKategoriAktif('Semua')
      setMetodeBayar('Tunai')
      setMetodeCampuranNonTunai('QRIS')
      setKategoriAktif('Semua')
      setMetodeBayar('Tunai')
      setMetodeCampuranNonTunai('QRIS')
      setShowModalBayar(false)
      setUangDiterima('')
      setNominalCampuranNonTunai('')
      setMobileView('produk')
    } catch (error) {
      Swal.fire({ icon: 'error', title: 'Gagal', text: error.message })
    } finally {
      setSedangBayar(false)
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
      const cocokCari =
        (p.nama || '').toLowerCase().includes(kata) ||
        (p.pabrik || '').toLowerCase().includes(kata) ||
        (p.jenis || '').toLowerCase().includes(kata)
      return cocokKategori && cocokCari
    })
    .sort((a, b) => {
      const stokA = modeTransaksi === 'segel_500' ? (Number(a.stok_gudang) || 0) : (Number(a.stok_toko) || 0)
      const stokB = modeTransaksi === 'segel_500' ? (Number(b.stok_gudang) || 0) : (Number(b.stok_toko) || 0)
      const stokA = modeTransaksi === 'segel_500' ? (Number(a.stok_gudang) || 0) : (Number(a.stok_toko) || 0)
      const stokB = modeTransaksi === 'segel_500' ? (Number(b.stok_gudang) || 0) : (Number(b.stok_toko) || 0)
      if (stokA <= 0 && stokB > 0) return 1
      if (stokB <= 0 && stokA > 0) return -1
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
              <button onClick={() => setShowModalRiwayatShift(true)} className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 sm:px-4 py-1.5 rounded-lg font-bold text-[10px] sm:text-xs border border-slate-700 transition-colors flex items-center gap-1.5 shadow-sm whitespace-nowrap shrink-0">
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
        </div>
      </div>

      {statusLaci && !statusLaci.isOpen && (
        <div className="fixed inset-0 z-40 bg-slate-900/80 backdrop-blur-sm flex flex-col items-center justify-center p-4">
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

            <div className="p-6 space-y-5 overflow-y-auto">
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
                    Rp {formatRibuanHTML((Number(statusLaci.modal_awal) || 0) + estimasiTunaiBaru - pengeluaranShiftIni)}
                    Rp {formatRibuanHTML((Number(statusLaci.modal_awal) || 0) + estimasiTunaiBaru - pengeluaranShiftIni)}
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

              <button
                onClick={prosesTutupLaci}
                disabled={sedangTutupShift}
                className="w-full bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white font-bold py-4 rounded-xl shadow-md transition-colors mt-2 text-lg"
              >
                {sedangTutupShift ? 'Memproses...' : 'Tutup Shift & Rekap 🔒'}
              </button>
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
            <div className="bg-blue-600 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg flex items-center gap-2"><span>🧾</span> Buku Kas Shift Anda</h3>
              <button onClick={() => setShowModalRiwayatShift(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold text-sm">X</button>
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
                      nonTunai = Number(t.omset_non_tunai) || Number(t.omset_qris) || Number(t.omset_transfer) || 0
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
                              <span className="text-indigo-600">Non: Rp {formatRibuanHTML(trx.omset_non_tunai || trx.omset_qris || trx.omset_transfer)}</span>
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

      {/* PANEL KIRI 5/12 & PANEL KANAN (NOTA TRANSAKSI) LEBIH LEGA 7/12 */}
      <div className="flex-1 overflow-hidden flex flex-col md:flex-row p-2 gap-2">
        {/* PANEL KIRI: DAFTAR PRODUK (DEFAULT MODEL LIST) */}
        <div className={`w-full md:w-5/12 lg:w-5/12 h-full flex-col bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden ${mobileView === 'produk' ? 'flex' : 'hidden md:flex'}`}>
          <div className="p-2 border-b border-slate-100 bg-slate-50 flex flex-col gap-1.5 flex-shrink-0">
            <div className="flex bg-white rounded-lg shadow-sm border border-slate-200 overflow-x-auto">
              {(modeTransaksi === 'segel_500' ? ['Bibit'] : ['Semua', 'Bibit', 'Botol', 'Campuran']).map(kat => (
                <button key={kat} onClick={() => setKategoriAktif(kat)} className={`px-2.5 py-1.5 text-xs font-bold flex-1 whitespace-nowrap transition-colors ${kategoriAktif === kat ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>{kat}</button>
              ))}
            </div>

            <div className="flex gap-2 items-stretch">
              <input
                type="text"
                placeholder="🔍 Cari parfum / botol / pabrik..."
                value={pencarianProduk}
                onChange={e => setPencarianProduk(e.target.value)}
                className="flex-1 min-w-0 bg-white border-2 border-slate-300 px-4 py-3 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm sm:text-base font-bold text-slate-800 placeholder:font-semibold placeholder:text-slate-400 shadow-sm"
              />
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
                const stokAktif = isSegelMode ? (Number(produk.stok_gudang) || 0) : (Number(produk.stok_toko) || 0)
                const stokAktif = isSegelMode ? (Number(produk.stok_gudang) || 0) : (Number(produk.stok_toko) || 0)
                const limitKritis = produk.kategori === 'Botol' ? pengaturanKasir.limit_stok_kritis_botol : pengaturanKasir.limit_stok_kritis_bibit
                const isHabis = isSegelMode ? stokAktif < 500 : stokAktif <= 0
                const isKritis = !isHabis && !isSegelMode && stokAktif <= limitKritis
                const imgUrl = produk.gambar || produk.foto || produk.image_url || produk.logo_url
                const infoHargaKartu = hitungHargaItem(produk, modeTransaksi)
                const isiPerDus = produk.kategori === 'Botol' ? (Number(produk.isi_per_dus) || 0) : 0
                const isiPerDus = produk.kategori === 'Botol' ? (Number(produk.isi_per_dus) || 0) : 0

                if (viewMode === 'list') {
                  return (
                    <div
                      key={produk.id}
                      onClick={() => !isHabis && tambahKeKeranjang(produk)}
                      className={`relative bg-white rounded-xl p-2 cursor-pointer transition-all duration-200 flex items-center gap-2.5 border-2 border-transparent shadow-sm group active:scale-[0.99]
                        ${isHabis ? 'opacity-50 grayscale cursor-not-allowed border-slate-200' : isKritis ? 'border-red-300 shadow-md bg-red-50/30' : `hover:shadow-md ${tema.border}`}`}
                    >
                      <div className="w-10 h-10 bg-slate-100 rounded-lg overflow-hidden shrink-0 flex items-center justify-center">
                        {imgUrl ? <img src={imgUrl} alt={produk.nama} className="w-full h-full object-cover" /> : <span className="text-lg opacity-30">{tema.icon}</span>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1 mb-0.5 flex-wrap">
                          <span className={`text-[8px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider shadow-sm border ${tema.badge}`}>{produk.kategori}</span>
                          {produk.pabrik && <span className="text-[8px] bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded font-bold">{produk.pabrik}</span>}
                          {isiPerDus > 0 && <span className="text-[8px] bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded font-bold">1 Dus = {isiPerDus} pcs</span>}
                          {isiPerDus > 0 && <span className="text-[8px] bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded font-bold">1 Dus = {isiPerDus} pcs</span>}
                          {isKritis && <span className="text-[8px] bg-red-500 text-white px-1.5 py-0.5 rounded font-bold uppercase animate-pulse shadow-sm">Sisa {stokAktif}</span>}
                        </div>
                        <h3 className="font-extrabold text-slate-800 text-xs truncate">{produk.nama}</h3>
                        <p className="text-indigo-600 font-black text-xs">
                          {infoHargaKartu.harga > 0
                            ? `Rp ${infoHargaKartu.harga.toLocaleString('id-ID')}${isSegelMode ? ' /btl 500ml' : ''}`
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
                    className={`relative bg-white rounded-xl p-2 cursor-pointer transition-all duration-200 flex flex-col justify-between border-2 border-transparent shadow-[0_2px_8px_-3px_rgba(0,0,0,0.05)] group active:scale-[0.98]
                      ${isHabis ? 'opacity-50 grayscale cursor-not-allowed border-slate-200' : isKritis ? 'border-red-300 shadow-md bg-red-50/30' : `hover:shadow-md ${tema.border}`}`}
                  >
                    <div className="w-full h-20 bg-slate-100 rounded-lg mb-1.5 overflow-hidden relative group-hover:opacity-90 transition-opacity">
                      {imgUrl ? (
                        <img src={imgUrl} alt={produk.nama} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-2xl opacity-30 bg-slate-200">
                          {tema.icon}
                        </div>
                      )}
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
                      {isiPerDus > 0 && (
                        <p className="text-[9px] font-bold text-blue-700 truncate mb-0.5">📦 1 Dus = {isiPerDus} pcs</p>
                      )}
                      <p className="text-indigo-600 font-black text-xs">
                        {infoHargaKartu.harga > 0
                          ? `Rp ${infoHargaKartu.harga.toLocaleString('id-ID')}${isSegelMode ? ' /btl' : ''}`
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

        {/* PANEL KANAN: NOTA TRANSAKSI (7/12 LEBAR + HEADER RINGKAS AGAR DAFTAR BELANJA SANGAT LEGA) */}
        <div className={`w-full md:w-7/12 lg:w-7/12 h-full flex-col bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden ${mobileView === 'keranjang' ? 'flex' : 'hidden md:flex'}`}>
          {/* HEADER NOTA RINGKAS */}
          <div className="bg-indigo-50 px-2.5 py-2 border-b border-indigo-100 flex flex-col gap-1.5 flex-shrink-0">
            {/* Baris 1: Judul + 5 Tab Mode + Tombol Bersihkan */}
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

            {/* Baris 2: Pelanggan + Info Poin Digabung 1 Baris Kompak */}
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => { setModeTambahPelanggan(false); setShowModalPelanggan(true) }}
                className={`flex-1 py-3 px-4 rounded-xl border-2 font-black text-sm sm:text-base flex justify-between items-center transition-all min-w-0 shadow-sm active:scale-[0.99] ${
                  pelangganAktif
                  pelangganAktif
                    ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700'
                    : 'bg-indigo-600 border-indigo-700 text-white hover:bg-indigo-700'
                }`}
              >
                <span className="truncate">
                  {pelangganAktif
                    ? `👥 ${pelangganAktif.nomor_pelanggan ? `[${pelangganAktif.nomor_pelanggan}] ` : ''}${pelangganAktif.nama}`
                  {pelangganAktif
                    ? `👥 ${pelangganAktif.nomor_pelanggan ? `[${pelangganAktif.nomor_pelanggan}] ` : ''}${pelangganAktif.nama}`
                    : '+ Pilih Pelanggan Member (Poin & Potongan 10rb)'}
                </span>

                {pelangganAktif && (
                {pelangganAktif && (
                  <div className="flex items-center gap-1.5 shrink-0 ml-2">
                    {!isModeGrosir && (
                      <span className="text-[11px] font-bold text-emerald-100 hidden sm:inline">
                        {poinAwalPelanggan}+{poinDidapat}={totalAkumulasiPoin}pt (Sisa:{sisaPoinAkhir})
                      </span>
                    )}
                    <span className="bg-white text-emerald-700 text-xs font-black px-2.5 py-1 rounded-lg shadow-sm">
                      {isModeGrosir ? poinAwalPelanggan : totalAkumulasiPoin} Poin
                      {isModeGrosir ? poinAwalPelanggan : totalAkumulasiPoin} Poin
                    </span>
                  </div>
                )}
              </button>

              {pelangganAktif && !isModeGrosir && potonganPoinRp > 0 && (
              {pelangganAktif && !isModeGrosir && potonganPoinRp > 0 && (
                <span className="bg-emerald-600 text-white px-2 py-1.5 rounded-lg text-[10px] font-black shrink-0 shadow-sm">
                  🎁 -Rp {potonganPoinRp.toLocaleString('id-ID')}
                </span>
              )}
            </div>

            {/* Peringatan Kontekstual Tipis (Hanya muncul saat perlu) */}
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

          {/* AREA DAFTAR PRODUK YANG DIBELI (INPUT ANGKA DIPERBESAR MAKSIMAL + TOMBOL SATUAN ECER/LSN/DUS UNTUK BOTOL) */}
          {/* AREA DAFTAR PRODUK YANG DIBELI (INPUT ANGKA DIPERBESAR MAKSIMAL + TOMBOL SATUAN ECER/LSN/DUS UNTUK BOTOL) */}
          <div className="flex-1 overflow-y-auto p-2 bg-slate-50 space-y-2">
            {keranjang.length === 0 ? (
              <div className="h-full flex flex-col justify-center items-center text-slate-400">
                <p className="text-sm font-bold">Keranjang kosong</p>
                <p className="text-[11px] mt-1">Klik produk di sebelah kiri untuk menambahkan</p>
              </div>
            ) : (
              keranjang.map(item => {
                const isBotol = item.kategori === 'Botol'
                const labelSatuan = item.isSegel ? 'btl' : isBotol ? (item.satuan_label || 'pcs') : 'ml'
                const qtyPerUnit = isBotol ? (Number(item.qty_per_unit) || 1) : 1
                const totalPcsBotol = isBotol ? Number((parseQty(item.qty) * qtyPerUnit).toFixed(2)) : 0
                const isiPerDusItem = isBotol ? (Number(item.isi_per_dus) || 0) : 0
                const satuanBotolAktif = item.satuan_botol || 'ecer'

                return (
                  <div key={item.id} className={`px-3 py-2.5 rounded-xl border flex flex-col gap-2 shadow-sm ${item.isSegel ? 'bg-purple-50/50 border-purple-200' : 'bg-white border-slate-200'}`}>
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                        {(item.gambar || item.foto || item.image_url || item.logo_url) ? (
                          <img src={item.gambar || item.foto || item.image_url || item.logo_url} alt={item.nama} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-base opacity-50">
                            {item.isSegel ? '🔒' : isBotol ? '🧪' : item.kategori === 'Campuran' ? '⚗️' : '💧'}
                          </span>
                        )}
                      </div>
              keranjang.map(item => {
                const isBotol = item.kategori === 'Botol'
                const labelSatuan = item.isSegel ? 'btl' : isBotol ? (item.satuan_label || 'pcs') : 'ml'
                const qtyPerUnit = isBotol ? (Number(item.qty_per_unit) || 1) : 1
                const totalPcsBotol = isBotol ? Number((parseQty(item.qty) * qtyPerUnit).toFixed(2)) : 0
                const isiPerDusItem = isBotol ? (Number(item.isi_per_dus) || 0) : 0
                const satuanBotolAktif = item.satuan_botol || 'ecer'

                return (
                  <div key={item.id} className={`px-3 py-2.5 rounded-xl border flex flex-col gap-2 shadow-sm ${item.isSegel ? 'bg-purple-50/50 border-purple-200' : 'bg-white border-slate-200'}`}>
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                        {(item.gambar || item.foto || item.image_url || item.logo_url) ? (
                          <img src={item.gambar || item.foto || item.image_url || item.logo_url} alt={item.nama} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-base opacity-50">
                            {item.isSegel ? '🔒' : isBotol ? '🧪' : item.kategori === 'Campuran' ? '⚗️' : '💧'}
                          </span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1">
                          <h4 className="text-xs sm:text-sm font-extrabold truncate text-slate-800">{item.nama}</h4>
                          {item.tier_label && item.tier_label !== 'Eceran' && item.tier_label !== 'Normal' && (
                            <span className="bg-purple-100 text-purple-700 text-[9px] font-black px-1.5 py-0.5 rounded shrink-0">
                              {item.tier_label}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-semibold text-slate-500">
                          Rp {(Number(item.jual) || 0).toLocaleString('id-ID')} / {labelSatuan}
                          {isBotol && qtyPerUnit > 1 && (
                            <span className="ml-1.5 text-blue-600 font-bold">
                              (= {totalPcsBotol} pcs)
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1">
                          <h4 className="text-xs sm:text-sm font-extrabold truncate text-slate-800">{item.nama}</h4>
                          {item.tier_label && item.tier_label !== 'Eceran' && item.tier_label !== 'Normal' && (
                            <span className="bg-purple-100 text-purple-700 text-[9px] font-black px-1.5 py-0.5 rounded shrink-0">
                              {item.tier_label}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-semibold text-slate-500">
                          Rp {(Number(item.jual) || 0).toLocaleString('id-ID')} / {labelSatuan}
                          {isBotol && qtyPerUnit > 1 && (
                            <span className="ml-1.5 text-blue-600 font-bold">
                              (= {totalPcsBotol} pcs)
                            </span>
                          )}
                        </p>
                      </div>

                      {/* INPUT ANGKA PRODUK DIPERBESAR MAKSIMAL */}
                      <div className="flex items-center gap-1.5 shrink-0 bg-indigo-50/70 px-2 py-1.5 rounded-xl border-2 border-indigo-200 shadow-inner">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={item.qty}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => ubahQtyItem(item.id, e.target.value)}
                          className="w-12 sm:w-14 text-center bg-white border-2 border-indigo-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-200 rounded-lg text-sm sm:text-lg font-black text-indigo-950 py-0.5 outline-none shadow-sm"
                        />
                        <span className="text-xs sm:text-sm font-black text-indigo-700 pr-0.5">
                          {labelSatuan}
                        </span>
                      </div>
                      {/* INPUT ANGKA PRODUK DIPERBESAR MAKSIMAL */}
                      <div className="flex items-center gap-1.5 shrink-0 bg-indigo-50/70 px-2 py-1.5 rounded-xl border-2 border-indigo-200 shadow-inner">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={item.qty}
                          onFocus={(e) => e.target.select()}
                          onChange={(e) => ubahQtyItem(item.id, e.target.value)}
                          className="w-12 sm:w-14 text-center bg-white border-2 border-indigo-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-200 rounded-lg text-sm sm:text-lg font-black text-indigo-950 py-0.5 outline-none shadow-sm"
                        />
                        <span className="text-xs sm:text-sm font-black text-indigo-700 pr-0.5">
                          {labelSatuan}
                        </span>
                      </div>

                      <p className="text-sm sm:text-base font-black text-indigo-700 whitespace-nowrap min-w-[88px] text-right shrink-0">
                        Rp {Math.round((Number(item.jual) || 0) * parseQty(item.qty)).toLocaleString('id-ID')}
                      </p>
                      <p className="text-sm sm:text-base font-black text-indigo-700 whitespace-nowrap min-w-[88px] text-right shrink-0">
                        Rp {Math.round((Number(item.jual) || 0) * parseQty(item.qty)).toLocaleString('id-ID')}
                      </p>

                      <button onClick={() => hapusItem(item)} className="text-red-500 hover:bg-red-100 font-bold px-2.5 py-2 bg-red-50 rounded-lg text-xs shrink-0" title="Hapus item">
                        ✕
                      </button>
                    </div>

                    {/* PEMILIH SATUAN BOTOL (ECER / LUSIN / DUS) DENGAN HARGA NORMAL */}
                    {isBotol && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-slate-100">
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
                      <button onClick={() => hapusItem(item)} className="text-red-500 hover:bg-red-100 font-bold px-2.5 py-2 bg-red-50 rounded-lg text-xs shrink-0" title="Hapus item">
                        ✕
                      </button>
                    </div>

                    {/* PEMILIH SATUAN BOTOL (ECER / LUSIN / DUS) DENGAN HARGA NORMAL */}
                    {isBotol && (
                      <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-slate-100">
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

                    {/* TOMBOL CEPAT (+5ml, +10ml, DST.) DI-HIDE SESUAI PERMINTAAN OWNER */}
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
                    {/* TOMBOL CEPAT (+5ml, +10ml, DST.) DI-HIDE SESUAI PERMINTAAN OWNER */}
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

          {/* FOOTER TOTAL & TOMBOL BAYAR (TOTAL HARGA DIPERBESAR) */}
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

            {potonganPoinRp > 0 && (
              <div className="flex justify-between items-center text-[11px] font-black text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                <span>🎁 Potongan Poin ({poinDigunakan} Poin)</span>
                <span>- Rp {potonganPoinRp.toLocaleString('id-ID')}</span>
              </div>
            )}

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

      {showModalPengeluaranToko && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-sm animate-in fade-in zoom-in duration-200 overflow-hidden flex flex-col max-h-[92vh]">
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-sm animate-in fade-in zoom-in duration-200 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-rose-500 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg flex items-center gap-2"><span>💸</span> Catat Keluar (Kasir)</h3>
              <button onClick={() => setShowModalPengeluaranToko(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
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
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200 flex flex-col max-h-[92vh]">
            <div className="bg-indigo-600 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg">Proses Pembayaran</h3>
              <button onClick={() => setShowModalBayar(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            <div className="p-6 overflow-y-auto">
            <div className="p-6 overflow-y-auto">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 mb-5 text-center shadow-inner">
                <span className="font-bold text-slate-500 text-sm block mb-1">TOTAL TAGIHAN</span>
                <span className="font-black text-4xl text-indigo-700">Rp {grandTotal > 0 ? grandTotal.toLocaleString('id-ID') : 0}</span>
                {potonganPoinRp > 0 && (
                  <span className="block text-[11px] font-bold text-emerald-600 mt-1">
                    (Sudah termasuk potongan {poinDigunakan} poin: -Rp {potonganPoinRp.toLocaleString('id-ID')})
                  </span>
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
                      ) : (nominalDiterima > 0 || nominalNonTunaiCampuran > 0) ? (
                      {isNonTunaiBerlebih ? (
                        <div className="p-3 rounded-xl flex justify-between items-center bg-red-100 text-red-700 border-red-300 border gap-2">
                          <span className="font-bold text-xs">Nominal {metodeCampuranNonTunai} melebihi total tagihan!</span>
                          <span className="font-black text-xs shrink-0">Maks Rp {grandTotal.toLocaleString('id-ID')}</span>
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

              <div className="flex gap-2 mt-2">
                <button
                  onClick={() => handleProsesBayar(false)}
                  disabled={sedangBayar || (grandTotal > 0 && (isUangKurang || isNonTunaiBerlebih))}
                  className={`w-1/3 py-3 rounded-xl font-bold text-sm shadow-md transition-all ${sedangBayar || (grandTotal > 0 && (isUangKurang || isNonTunaiBerlebih)) ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-slate-800 hover:bg-slate-900 text-white'}`}
                >
                <button
                  onClick={() => handleProsesBayar(false)}
                  disabled={sedangBayar || (grandTotal > 0 && (isUangKurang || isNonTunaiBerlebih))}
                  className={`w-1/3 py-3 rounded-xl font-bold text-sm shadow-md transition-all ${sedangBayar || (grandTotal > 0 && (isUangKurang || isNonTunaiBerlebih)) ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-slate-800 hover:bg-slate-900 text-white'}`}
                >
                  Simpan Saja
                </button>
                <button
                  onClick={() => handleProsesBayar(true)}
                  disabled={sedangBayar || (grandTotal > 0 && (isUangKurang || isNonTunaiBerlebih))}
                  className={`w-2/3 py-3 rounded-xl font-bold text-sm shadow-md transition-all ${sedangBayar || (grandTotal > 0 && (isUangKurang || isNonTunaiBerlebih)) ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700 text-white'}`}
                >
                  {sedangBayar ? 'Menyimpan...' : '🖨️ Cetak & Simpan'}
                <button
                  onClick={() => handleProsesBayar(true)}
                  disabled={sedangBayar || (grandTotal > 0 && (isUangKurang || isNonTunaiBerlebih))}
                  className={`w-2/3 py-3 rounded-xl font-bold text-sm shadow-md transition-all ${sedangBayar || (grandTotal > 0 && (isUangKurang || isNonTunaiBerlebih)) ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700 text-white'}`}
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
                  <div key={bill.id} className="bg-slate-50 border border-slate-200 p-4 rounded-xl flex justify-between items-center">
                    <div>
                      <h4 className="font-bold text-slate-800">{bill.nama}</h4>
                      <p className="text-xs text-slate-500">Pkl {bill.waktu} • {bill.items.length} Item</p>
                    </div>
                    <button onClick={() => bukaHoldBill(bill)} className="bg-amber-100 text-amber-700 font-bold px-4 py-2 rounded-lg hover:bg-amber-200">Buka</button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {showModalPelanggan && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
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
                  💡 Pembelian bibit kelipatan 10 poin langsung otomatis mendapatkan potongan Rp 10.000 pada transaksi ini!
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
                  <div onClick={() => { setPelangganTerpilih(null); tutupModalPelanggan() }} className="bg-slate-50 p-3 rounded-xl border border-slate-200 cursor-pointer hover:border-indigo-400 text-center font-bold text-slate-500 text-xs">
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
                      <div key={p.id} onClick={() => { setPelangganTerpilih(p); tutupModalPelanggan() }} className="bg-white p-3 rounded-xl border border-slate-200 cursor-pointer hover:border-indigo-500 hover:bg-indigo-50 transition-colors flex justify-between items-start gap-2">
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
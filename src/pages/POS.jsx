import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, updateDoc, getDoc, setDoc, increment, writeBatch, query, orderBy } from 'firebase/firestore'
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

  const [mobileView, setMobileView] = useState('produk')
  const [statusLaci, setStatusLaci] = useState(null)
  const [modalLaciBaru, setModalLaciBaru] = useState('')

  const [showModalPengeluaranToko, setShowModalPengeluaranToko] = useState(false)
  const [formPengeluaranToko, setFormPengeluaranToko] = useState({ nominal: '', keterangan: '' })

  const [showModalShift, setShowModalShift] = useState(false)
  const [formTutupShift, setFormTutupShift] = useState({ setoran: '', sisaLaci: '' })

  useEffect(() => {
    const fetchPengaturan = async () => {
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
        setPengaturanKasir({
          limit_stok_kritis_bibit: kd.limit_stok_kritis_bibit || kd.limit_stok_kritis || 10,
          limit_stok_kritis_botol: kd.limit_stok_kritis_botol || kd.limit_stok_kritis || 10
        })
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
        if (!dataLaci.isOpen) setModalLaciBaru(formatRibuan(dataLaci.modal_awal || 0))
      } else {
        setStatusLaci({ isOpen: false })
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

  const formatRibuanHTML = (angka) => Math.round(angka || 0).toLocaleString('id-ID')
  const formatRibuan = (angka) => {
    if (!angka) return ''
    const raw = angka.toString().replace(/\D/g, '')
    return raw ? parseInt(raw, 10).toLocaleString('id-ID') : ''
  }
  const parseRibuan = (angkaString) => parseInt(String(angkaString).replace(/\D/g, ''), 10) || 0

  const parseQty = (qtyStr) => {
    if (!qtyStr) return 0
    return parseFloat(String(qtyStr).replace(',', '.')) || 0
  }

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

  const hitungHargaItem = (item, mode) => {
    if (item.kategori !== 'Bibit') return { harga: Number(item.jual) || 0, labelTier: 'Normal' }

    if (mode === 'lusinan') {
      const h = Number(item.harga_lusinan) || Number(item.jual) || 0
      return { harga: h, labelTier: item.harga_lusinan > 0 ? 'Lusinan' : 'Eceran' }
    }
    if (mode === 'grosir_50') {
      const h = Number(item.harga_grosir_50) || Number(item.jual) || 0
      return { harga: h, labelTier: item.harga_grosir_50 > 0 ? '50-100ml' : 'Eceran' }
    }
    if (mode === 'grosir_250') {
      const h = Number(item.harga_grosir_250) || Number(item.harga_grosir_50) || Number(item.jual) || 0
      return { harga: h, labelTier: item.harga_grosir_250 > 0 ? '250ml Up' : 'Eceran' }
    }
    if (mode === 'segel_500') {
      const h = Number(item.harga_segel_500) || (Number(item.jual) || 0) * 500
      return { harga: h, labelTier: 'Segel 500ml' }
    }
    return { harga: Number(item.jual) || 0, labelTier: 'Eceran' }
  }

  const hasHargaGrosirBotol = (produk) =>
  produk.kategori === 'Botol' && (
    Number(produk.harga_botol_grosir) > 0 ||
    Number(produk.harga_botol_lusin) > 0 ||
    (Number(produk.harga_botol_dus) > 0 && Number(produk.isi_per_dus) > 0)
  )

  const hitungHargaBotol = (produk, satuan) => {
    const ecer = Number(produk.harga_eceran_asli ?? produk.jual) || 0
    const modalPcs = Number(produk.modal_asli ?? produk.modal) || 0
    const hGrosir = Number(produk.harga_botol_grosir) || 0
    const hLusin = Number(produk.harga_botol_lusin) || 0
    const hDus = Number(produk.harga_botol_dus) || 0
    const isiDus = Number(produk.isi_per_dus) || 0

    if (satuan === 'grosir' && hGrosir > 0) {
      return { satuan_botol: 'grosir', harga: hGrosir, modal: modalPcs, qty_per_unit: 1, satuan_label: 'pcs', labelTier: 'Grosir' }
    }
    if (satuan === 'lusin' && hLusin > 0) {
      return { satuan_botol: 'lusin', harga: hLusin, modal: modalPcs * 12, qty_per_unit: 12, satuan_label: 'lusin', labelTier: 'Lusin (12 pcs)' }
    }
    if (satuan === 'dus' && hDus > 0 && isiDus > 0) {
      return { satuan_botol: 'dus', harga: hDus, modal: modalPcs * isiDus, qty_per_unit: isiDus, satuan_label: 'dus', labelTier: `Dus (${isiDus} pcs)` }
    }
    return { satuan_botol: 'ecer', harga: ecer, modal: modalPcs, qty_per_unit: 1, satuan_label: 'pcs', labelTier: 'Eceran' }
  }

  const getDefaultSatuanBotol = (produk, mode) => {
    const stok = Number(produk.stok_toko) || 0
    if (mode === 'lusinan' && Number(produk.harga_botol_lusin) > 0 && stok >= 12) return 'lusin'
    if ((mode === 'lusinan' || mode === 'grosir_50' || mode === 'grosir_250') && Number(produk.harga_botol_grosir) > 0) return 'grosir'
    return 'ecer'
  }

  const ubahSatuanBotol = (id, satuanBaru) => {
    const itemTarget = keranjang.find(i => i.id === id)
    if (!itemTarget || itemTarget.kategori !== 'Botol') return

    const produkMaster = produkList.find(p => p.id === (itemTarget.real_id || itemTarget.id)) || itemTarget
    const info = hitungHargaBotol({
      ...produkMaster,
      harga_eceran_asli: itemTarget.harga_eceran_asli ?? produkMaster.jual,
      modal_asli: itemTarget.modal_asli ?? produkMaster.modal
    }, satuanBaru)

    const stokToko = Number(produkMaster.stok_toko ?? itemTarget.stok_toko) || 0
    if (info.qty_per_unit > stokToko) {
      return Swal.fire({
        toast: true, position: 'top', icon: 'warning',
        title: `Stok toko sisa ${stokToko} pcs (kurang untuk 1 ${info.satuan_label} = ${info.qty_per_unit} pcs)`,
        showConfirmButton: false, timer: 2000
      })
    }

    const oldQpu = Number(itemTarget.qty_per_unit) || 1
    const qtyLama = parseQty(itemTarget.qty)
    let qtyBaru = oldQpu !== info.qty_per_unit ? 1 : qtyLama
    if (qtyBaru * info.qty_per_unit > stokToko) qtyBaru = 1

    setKeranjang(prev => prev.map(item =>
      item.id === id
        ? {
            ...item,
            jual: info.harga,
            modal: info.modal,
            satuan_botol: info.satuan_botol,
            qty_per_unit: info.qty_per_unit,
            satuan_label: info.satuan_label,
            tier_label: info.labelTier,
            stok_toko: stokToko,
            qty: qtyBaru
          }
        : item
    ))
  }

  const gantiModeTransaksi = (modeBaru) => {
    if (modeBaru === modeTransaksi) return

    const wasSegel = modeTransaksi === 'segel_500'
    const isNowSegel = modeBaru === 'segel_500'

    if (wasSegel !== isNowSegel) {
      setKeranjang([])
      setDiskonPersen('')
      setModeTransaksi(modeBaru)
      if (isNowSegel) setKategoriAktif('Bibit')
      return
    }

    setModeTransaksi(modeBaru)
    if (modeBaru !== 'eceran') setDiskonPersen('')

    setKeranjang(prev => prev.map(item => {
      if (item.kategori === 'Botol') {
        if (item.satuan_botol === 'dus') return item
        const produkMaster = produkList.find(p => p.id === (item.real_id || item.id)) || item
        const targetSatuan = getDefaultSatuanBotol(produkMaster, modeBaru)
        const infoBotol = hitungHargaBotol({
          ...produkMaster,
          harga_eceran_asli: item.harga_eceran_asli ?? produkMaster.jual,
          modal_asli: item.modal_asli ?? produkMaster.modal
        }, targetSatuan)
        const oldQpu = Number(item.qty_per_unit) || 1
        const stok = Number(produkMaster.stok_toko ?? item.stok_toko) || 0
        const qtyLama = parseQty(item.qty)
        let qtyBaru = oldQpu !== infoBotol.qty_per_unit ? 1 : qtyLama
        if (stok > 0 && qtyBaru * infoBotol.qty_per_unit > stok) qtyBaru = Math.max(1, Math.floor(stok / infoBotol.qty_per_unit))
        return {
          ...item,
          jual: infoBotol.harga,
          modal: infoBotol.modal,
          satuan_botol: infoBotol.satuan_botol,
          qty_per_unit: infoBotol.qty_per_unit,
          satuan_label: infoBotol.satuan_label,
          tier_label: infoBotol.labelTier,
          stok_toko: stok,
          qty: qtyBaru
        }
      }
      if (item.kategori !== 'Bibit') return item
      const info = hitungHargaItem(item, modeBaru)
      return { ...item, jual: info.harga, tier_label: info.labelTier }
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
          html: `Nomor <b>${hpBersih}</b> sudah dipakai oleh member <b>${hpDuplikat.nama}</b>.<br/>Silakan pilih member tersebut dari daftar.`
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
        html: `Member bernama <b>${namaDuplikat.nama}</b> sudah terdaftar (${namaDuplikat.alamat || namaDuplikat.no_hp || 'tanpa info tambahan'}).<br/><br/>Tambahkan pembeda di belakang nama (misal: <i>${namaBersih} - Alamat</i>) agar poin tidak tertukar.`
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

  const trxShiftIni = transaksiList.filter(t => t.sumber === 'Toko (Kasir)' && !t.is_rekapan_shift && statusLaci?.isOpen && new Date(t.tanggal) >= new Date(statusLaci.waktu_buka))
  const pengeluaranShiftIniList = pengeluaranTokoList.filter(p => !p.is_rekapan_shift && p.sumber === 'Toko Fisik' && statusLaci?.isOpen && new Date(p.tanggal) >= new Date(statusLaci.waktu_buka))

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
    if (modalAwal < 0 || modalLaciBaru === '') return Swal.fire('Error', 'Masukkan modal awal receh (Boleh 0).', 'error')
    try {
      await setDoc(doc(db, 'status_laci', 'sekarang'), { isOpen: true, modal_awal: modalAwal, petugas_buka: userNama, waktu_buka: new Date().toISOString() }, { merge: true })
      rekamAktivitas('Buka Laci Kasir', `Memulai Shift dengan modal receh Rp ${modalAwal.toLocaleString('id-ID')}`)
      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Laci Dibuka! Selamat berjualan.', showConfirmButton: false, timer: 2000 })
    } catch (err) {
      Swal.fire('Error', err.message, 'error')
    }
  }

  const prosesTutupLaci = async () => {
    const setoran = parseRibuan(formTutupShift.setoran)
    const sisa = parseRibuan(formTutupShift.sisaLaci)

    if (formTutupShift.setoran === '' || formTutupShift.sisaLaci === '') return Swal.fire('Error', 'Isi nominal setoran tunai dan uang sisa laci secara lengkap.', 'error')

    try {
      Swal.fire({ title: 'Menutup Shift Kasir...', didOpen: () => Swal.showLoading() })

      let totalTunaiTrx = 0; let totalQRIS = 0; let totalTF = 0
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

      await addDoc(collection(db, 'laporan_shift'), {
        waktu_buka: statusLaci.waktu_buka,
        waktu_tutup: new Date().toISOString(),
        petugas: userNama,
        modal_awal: statusLaci.modal_awal,
        setoran_tunai: setoran,
        sisa_di_laci: sisa,
        pengeluaran_laci: pengeluaranShiftIni,
        total_qris: totalQRIS,
        total_transfer: totalTF,
        total_tunai_sistem: totalTunaiTrx,
        total_struk: trxShiftIni.length
      })
      rekamAktivitas('Tutup Shift Kasir', `Menyetorkan tunai Rp ${setoran.toLocaleString('id-ID')} dan menyisakan laci Rp ${sisa.toLocaleString('id-ID')}`)

      for (const trx of trxShiftIni) await updateDoc(doc(db, 'transaksi', trx.id), { is_rekapan_shift: true })
      for (const p of pengeluaranShiftIniList) await updateDoc(doc(db, 'pengeluaran', p.id), { is_rekapan_shift: true })

      await setDoc(doc(db, 'status_laci', 'sekarang'), { isOpen: false, modal_awal: sisa, petugas_tutup_terakhir: userNama, waktu_tutup_terakhir: new Date().toISOString() })

      Swal.fire({ icon: 'success', title: 'Shift Berakhir!', text: 'Laporan shift dan setoran tunai berhasil dikirim ke Owner.', confirmButtonText: 'Kembali ke Dashboard', allowOutsideClick: false })
        .then(() => { navigate('/dashboard') })

      setShowModalShift(false)
      setFormTutupShift({ setoran: '', sisaLaci: '' })
    } catch (err) {
      Swal.fire('Error', err.message, 'error')
    }
  }

  const simpanPengeluaranToko = async () => {
    const nom = parseRibuan(formPengeluaranToko.nominal)
    if (nom <= 0 || !formPengeluaranToko.keterangan) return Swal.fire('Error', 'Data tidak valid!', 'error')
    Swal.showLoading()
    try {
      await addDoc(collection(db, 'pengeluaran'), {
        tanggal: new Date().toISOString(),
        petugas: userNama,
        nominal: nom,
        keterangan: formPengeluaranToko.keterangan,
        sumber: 'Toko Fisik',
        is_rekapan_shift: false
      })
      rekamAktivitas('Pengeluaran Toko', `Mencatat kas keluar Rp ${nom.toLocaleString('id-ID')} untuk ${formPengeluaranToko.keterangan}`)
      Swal.fire('Tersimpan', `${formPengeluaranToko.keterangan} Rp ${nom.toLocaleString('id-ID')} dicatat.`, 'success')
      setShowModalPengeluaranToko(false)
      setFormPengeluaranToko({ nominal: '', keterangan: '' })
    } catch (err) {
      Swal.fire('Gagal', err.message, 'error')
    }
  }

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

  const persenAktif = isModeGrosir ? 0 : (Number(diskonPersen) || 0)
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

  const poinAwalPelanggan = pelangganTerpilih ? (Number(pelangganTerpilih.poin) || 0) : 0
  const totalAkumulasiPoin = (!isModeGrosir && pelangganTerpilih) ? (poinAwalPelanggan + poinDidapat) : 0
  const jumlahKelipatan10 = (!isModeGrosir && pelangganTerpilih) ? Math.floor(totalAkumulasiPoin / 10) : 0

  const maksimalPotongan = Math.floor(totalSetelahDiskonPersen / 10000)
  const paketPotonganTerpakai = Math.min(jumlahKelipatan10, maksimalPotongan)
  const poinDigunakan = paketPotonganTerpakai * 10
  const potonganPoinRp = paketPotonganTerpakai * 10000
  const sisaPoinAkhir = (!isModeGrosir && pelangganTerpilih) ? (totalAkumulasiPoin - poinDigunakan) : poinAwalPelanggan

  const grandTotal = Math.max(0, totalSetelahDiskonPersen - potonganPoinRp)
  const labaKotor = grandTotal - totalModal
  const labaBersihFinal = labaKotor - totalUp

  // Indikator info cepat di nota (non-blocking)
  const totalBotolKeranjang = keranjang
    .filter(i => i.kategori === 'Botol' && !i.isBonus)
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
      const match = botol.nama.match(/(\d+)\s*ml/i)
      if (match) totalKapasitas += parseInt(match[1], 10) * parseQty(botol.qty) * (Number(botol.qty_per_unit) || 1)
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
      const stokGudang = produk.stok_gudang || 0
      const segelKey = `segel-${produk.id}-500`
      const ada = keranjang.find(i => i.id === segelKey)
      const qtySekarang = ada ? parseQty(ada.qty) : 0

      if ((qtySekarang + 1) * 500 > stokGudang) {
        return Swal.fire({ toast: true, position: 'top', icon: 'error', title: `Stok gudang ${produk.nama} tidak cukup (${stokGudang} ml)`, showConfirmButton: false, timer: 1800 })
      }

      if (ada) {
        setKeranjang(keranjang.map(i => i.id === segelKey ? { ...i, qty: qtySekarang + 1 } : i))
      } else {
        const infoHarga = hitungHargaItem(produk, 'segel_500')
        setKeranjang([...keranjang, {
          id: segelKey,
          real_id: produk.id,
          nama: `${produk.nama} (Segel 500ml)`,
          kategori: 'Bibit',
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

    if (!produk.stok_toko || produk.stok_toko <= 0) {
      return Swal.fire({ toast: true, position: 'top', icon: 'error', title: 'Stok toko habis!', showConfirmButton: false, timer: 1300 })
    }

    const ada = keranjang.find(item => (item.real_id || item.id) === produk.id && !item.isSegel)
      if (ada && produk.kategori === 'Botol') {
        const qtyBaru = parseQty(ada.qty) + 1
        const qpu = Number(ada.qty_per_unit) || 1
        if (qtyBaru * qpu > produk.stok_toko) {
          const maksUnit = Math.floor(produk.stok_toko / qpu)
          return Swal.fire({
            toast: true, position: 'top', icon: 'warning',
            title: `Stok toko sisa ${produk.stok_toko} pcs (maks ${maksUnit} ${ada.satuan_label || 'pcs'})`,
            showConfirmButton: false, timer: 1600
          })
        }
        setKeranjang(keranjang.map(item =>
          item.id === ada.id ? { ...item, qty: qtyBaru, stok_toko: produk.stok_toko } : item
        ))
        return
      }
      if (!ada && produk.kategori === 'Botol') {
        const satuanAwal = getDefaultSatuanBotol(produk, modeTransaksi)
        const infoBotol = hitungHargaBotol(produk, satuanAwal)
        setKeranjang([...keranjang, {
          ...produk,
          real_id: produk.id,
          harga_eceran_asli: Number(produk.jual) || 0,
          modal_asli: Number(produk.modal) || 0,
          jual: infoBotol.harga,
          modal: infoBotol.modal,
          satuan_botol: infoBotol.satuan_botol,
          qty_per_unit: infoBotol.qty_per_unit,
          satuan_label: infoBotol.satuan_label,
          tier_label: infoBotol.labelTier,
          qty: 1
        }])
        return
      }

    if (ada) {
      const qtyLama = parseQty(ada.qty)
      const qtyBaru = qtyLama + 1
      if (qtyBaru > produk.stok_toko) {
        return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: `Maksimal stok ${produk.stok_toko}`, showConfirmButton: false, timer: 1300 })
      }
      const infoHarga = hitungHargaItem(produk, modeTransaksi)
      setKeranjang(keranjang.map(item =>
        item.id === produk.id && !item.isSegel
          ? { ...item, qty: qtyBaru, jual: infoHarga.harga, tier_label: infoHarga.labelTier }
          : item
      ))
    } else {
      let qtyAwal = 1
      if (produk.kategori === 'Bibit') {
        if (modeTransaksi === 'grosir_50' && produk.stok_toko >= 50) qtyAwal = 50
        else if (modeTransaksi === 'grosir_250' && produk.stok_toko >= 250) qtyAwal = 250
      }
      const infoHarga = hitungHargaItem(produk, modeTransaksi)
      setKeranjang([...keranjang, {
        ...produk,
        harga_eceran_asli: Number(produk.jual) || 0,
        jual: infoHarga.harga,
        tier_label: infoHarga.labelTier,
        qty: qtyAwal
      }])
    }
  }

  const hapusItem = (item) => {
    setKeranjang(keranjang.filter(i => i.id !== item.id))
  }

  const ubahQtyItem = (id, newQty) => {
    const inputBersih = String(newQty).replace(/[^0-9.,]/g, '')
    const numVal = parseQty(inputBersih)

    const itemTarget = keranjang.find(i => i.id === id)
    if (!itemTarget) return

    if (itemTarget.isSegel) {
      if (numVal * 500 > itemTarget.stok_gudang) {
        return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: `Maksimal stok gudang ${Math.floor(itemTarget.stok_gudang / 500)} btl segel`, showConfirmButton: false, timer: 1500 })
      }
      setKeranjang(keranjang.map(item => item.id === id ? { ...item, qty: inputBersih } : item))
      return
    }

    if (itemTarget.kategori === 'Botol') {
      const qpu = Number(itemTarget.qty_per_unit) || 1
      const stokTerbaru = produkList.find(p => p.id === (itemTarget.real_id || itemTarget.id))?.stok_toko ?? itemTarget.stok_toko
      if (numVal * qpu > stokTerbaru) {
        const maksUnit = Math.floor(stokTerbaru / qpu)
        return Swal.fire({
          toast: true, position: 'top', icon: 'warning',
          title: `Stok sisa ${stokTerbaru} pcs (maks ${maksUnit} ${itemTarget.satuan_label || 'pcs'})`,
          showConfirmButton: false, timer: 1600
        })
      }
      setKeranjang(keranjang.map(item => item.id === id ? { ...item, qty: inputBersih, stok_toko: stokTerbaru } : item))
      return
    }

    if (numVal > itemTarget.stok_toko) {
      return Swal.fire({ toast: true, position: 'top', icon: 'warning', title: `Stok sisa ${itemTarget.stok_toko}`, showConfirmButton: false, timer: 1300 })
    }

    const infoHarga = hitungHargaItem(itemTarget, modeTransaksi)
    setKeranjang(keranjang.map(item =>
      item.id === id
        ? { ...item, qty: inputBersih, jual: infoHarga.harga, tier_label: infoHarga.labelTier }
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
    if (keranjang.length === 0) return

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
  let totalDiterima = 0
  let kembalianTrx = 0

  if (metodeBayar === 'Tunai') {
    isUangKurang = nominalDiterima < grandTotal
    totalDiterima = nominalDiterima
    kembalianTrx = nominalDiterima - grandTotal
  } else if (metodeBayar === 'Campuran') {
    totalDiterima = nominalDiterima + nominalNonTunaiCampuran
    isUangKurang = totalDiterima < grandTotal
    kembalianTrx = totalDiterima - grandTotal
  }

  const simpanHoldBill = () => {
    if (keranjang.length === 0) return
    const waktu = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
    setHoldBills([...holdBills, {
      id: Date.now(),
      waktu,
      nama: pelangganTerpilih ? pelangganTerpilih.nama : 'Tamu Umum',
      items: keranjang,
      pelanggan: pelangganTerpilih,
      modeTransaksi
    }])
    setKeranjang([])
    setPelangganTerpilih(null)
    setDiskonPersen('')
    setModeTransaksi('eceran')
    Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Transaksi ditahan (Hold)', showConfirmButton: false, timer: 1200 })
  }

  const bukaHoldBill = (bill) => {
    setKeranjang(bill.items)
    setPelangganTerpilih(bill.pelanggan)
    setModeTransaksi(bill.modeTransaksi || 'eceran')
    setHoldBills(holdBills.filter(b => b.id !== bill.id))
    setShowModalHold(false)
    setMobileView('keranjang')
  }

  const cetakStruk = (dataTrx) => {
    const maxWidth = pengaturanToko.ukuran_kertas === '80mm' ? '76mm' : '48mm'
    const fontSize = pengaturanToko.ukuran_kertas === '80mm' ? '14px' : '11px'
    const printWindow = window.open('', 'PRINT', 'height=600,width=400')

    const htmlContent = `
      <html>
        <head>
          <title>Struk - ${pengaturanToko.nama_toko}</title>
          <style>
            @page { margin: 0; size: auto; }
            body { font-family: 'Courier New', Courier, monospace; width: ${maxWidth}; margin: 0; padding: 0 5px; font-size: ${fontSize}; color: #000; line-height: 1.2; }
            h2 { text-align: center; margin: 5px 0; font-size: ${pengaturanToko.ukuran_kertas === '80mm' ? '18px' : '14px'}; text-transform: uppercase; }
            p { margin: 2px 0; } .center { text-align: center; } .divider { border-bottom: 1px dashed #000; margin: 5px 0; }
            .flex { display: flex; justify-content: space-between; } .bold { font-weight: bold; } .item-name { margin-bottom: 2px; }
          </style>
        </head>
        <body>
          <h2>${pengaturanToko.nama_toko}</h2>
          ${pengaturanToko.no_wa ? `<p class="center">WA: ${pengaturanToko.no_wa}</p>` : ''}
          <div class="divider"></div>
          <p>Tgl : ${dataTrx.tanggal}</p>
          <p>Kasir: ${userNama}</p>
          <p>Plg  : ${dataTrx.pelanggan}</p>
          ${dataTrx.jenisPenjualan && dataTrx.jenisPenjualan !== 'Eceran' ? `<p class="bold">Jenis: ${dataTrx.jenisPenjualan.toUpperCase()}</p>` : ''}
          <div class="divider"></div>

          ${dataTrx.items.map(item => `
            <div>
              <p class="item-name">${item.nama}${item.kategori === 'Botol' && item.satuan_botol && item.satuan_botol !== 'ecer' ? ` (${item.tier_label})` : ''}</p>
              <div class="flex">
                <span>${String(item.qty).replace('.', ',')}${item.satuan_label && item.satuan_label !== 'pcs' ? ` ${item.satuan_label}` : ''} x${item.jual.toLocaleString('id-ID')}</span>
                <span>${(item.qty * item.jual).toLocaleString('id-ID')}</span>
              </div>
            </div>
          `).join('')}

          <div class="divider"></div>
          <div class="flex"><span>Subtotal:</span><span>${dataTrx.subTotal.toLocaleString('id-ID')}</span></div>
          ${dataTrx.diskon > 0 ? `<div class="flex"><span>Diskon (${dataTrx.persenDiskon}%):</span><span>-${dataTrx.diskon.toLocaleString('id-ID')}</span></div>` : ''}
          ${dataTrx.potonganPoin > 0 ? `<div class="flex"><span>Pot. Poin (${dataTrx.poinDipakai}pt):</span><span>-${dataTrx.potonganPoin.toLocaleString('id-ID')}</span></div>` : ''}

          <div class="divider"></div>
          <div class="flex bold"><span>TOTAL:</span><span>${dataTrx.grandTotal.toLocaleString('id-ID')}</span></div>

          ${dataTrx.metode === 'Campuran' ? `
            <div class="flex"><span>Tunai:</span><span>${(dataTrx.omset_tunai || 0).toLocaleString('id-ID')}</span></div>
            <div class="flex"><span>${dataTrx.metodeCampuranNonTunai || 'Non-Tunai'}:</span><span>${(dataTrx.omset_non_tunai || 0).toLocaleString('id-ID')}</span></div>
            <div class="flex"><span>Kembali:</span><span>${dataTrx.kembalian.toLocaleString('id-ID')}</span></div>
          ` : `
            <div class="flex"><span>Bayar (${dataTrx.metode}):</span><span>${dataTrx.uangDiterima.toLocaleString('id-ID')}</span></div>
            ${dataTrx.metode === 'Tunai' ? `<div class="flex"><span>Kembali:</span><span>${dataTrx.kembalian.toLocaleString('id-ID')}</span></div>` : ''}
          `}

          ${dataTrx.sisaPoin !== undefined && dataTrx.pelanggan !== 'Umum' ? `
            <div class="divider"></div>
            <div class="flex"><span>Sisa Poin Member:</span><span>${dataTrx.sisaPoin} Poin</span></div>
          ` : ''}

          <div class="divider"></div>
          <p class="center mt-2">Terima Kasih</p>
          <p class="center">Barang yang sudah dibeli tidak dapat ditukar.</p>
          <br/><br/><br/><br/><br/>
        </body>
      </html>
    `
    printWindow.document.write(htmlContent)
    printWindow.document.close()
    printWindow.focus()
    setTimeout(() => { printWindow.print(); printWindow.close() }, 250)
  }

  const cetakStrukUlang = (trx) => {
    const subTotalTrx = (Number(trx.omset) || 0) + (Number(trx.diskon) || 0) + (Number(trx.potongan_poin) || 0)
    const tanggalFormat = new Date(trx.tanggal).toLocaleString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
    const dataTrxStruk = {
      tanggal: tanggalFormat,
      pelanggan: trx.pelanggan || 'Umum',
      jenisPenjualan: trx.jenis_penjualan || 'Eceran',
      items: trx.items || [],
      subTotal: subTotalTrx,
      diskon: trx.diskon || 0,
      persenDiskon: trx.diskon_persen || 0,
      potonganPoin: trx.potongan_poin || 0,
      poinDipakai: trx.poin_dipakai || 0,
      grandTotal: trx.omset || 0,
      metode: trx.metode || 'Tunai',
      kembalian: 0,
      omset_tunai: trx.omset_tunai || 0,
      omset_non_tunai: trx.omset_non_tunai || trx.omset_qris || trx.omset_transfer || 0,
      metodeCampuranNonTunai: trx.metode_non_tunai || 'Non-Tunai',
      uangDiterima: trx.omset || 0
    }
    cetakStruk(dataTrxStruk)
  }

  const handleProsesBayar = async (shouldPrint = true) => {
    if (grandTotal > 0 && isUangKurang) return
    Swal.showLoading()

    try {
      const waktuTrx = new Date()
      let omset_tunai = 0; let omset_qris = 0; let omset_transfer = 0; let omset_non_tunai = 0

      if (metodeBayar === 'Tunai') {
        omset_tunai = grandTotal
      } else if (metodeBayar === 'QRIS') {
        omset_qris = grandTotal
      } else if (metodeBayar === 'Transfer') {
        omset_transfer = grandTotal
      } else if (metodeBayar === 'Campuran') {
        omset_non_tunai = nominalNonTunaiCampuran
        omset_tunai = grandTotal - omset_non_tunai
        if (metodeCampuranNonTunai === 'QRIS') omset_qris = omset_non_tunai
        else omset_transfer = omset_non_tunai
      }

      const keranjangFinal = keranjang.map(item => {
        const qtyNum = parseQty(item.qty)
        return {
          ...item,
          qty: qtyNum,
          ...(item.kategori === 'Botol' ? { qty_pcs: qtyNum * (Number(item.qty_per_unit) || 1) } : {})
        }
      })

      const labelJenisPenjualan = {
        eceran: 'Eceran',
        lusinan: 'Grosir Lusinan',
        grosir_50: 'Grosir 50-100ml',
        grosir_250: 'Grosir 250ml Up',
        segel_500: 'Grosir Segel 500ml'
      }[modeTransaksi] || 'Eceran'

      const labelPelangganStruk = pelangganTerpilih
        ? `${pelangganTerpilih.nomor_pelanggan ? `[${pelangganTerpilih.nomor_pelanggan}] ` : ''}${pelangganTerpilih.nama}`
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
        pelanggan_id: pelangganTerpilih ? pelangganTerpilih.id : '',
        nomor_pelanggan: pelangganTerpilih?.nomor_pelanggan || '',
        items: keranjangFinal,
        is_rekapan_shift: false,
        omset_tunai,
        omset_qris,
        omset_transfer,
        omset_non_tunai,
        metode_non_tunai: metodeBayar === 'Campuran' ? metodeCampuranNonTunai : ''
      }

      await addDoc(collection(db, 'transaksi'), dbPayload)

      const batch = writeBatch(db)
      const stokTokoUpdates = {}
      const stokGudangUpdates = {}

      keranjangFinal.forEach(item => {
        if (item.isSegel) {
          const targetId = item.real_id
          const qtyMlGudang = (Number(item.berat_ml) || 500) * item.qty
          stokGudangUpdates[targetId] = (stokGudangUpdates[targetId] || 0) + qtyMlGudang
        } else {
          const targetId = item.real_id || item.id
          const qtyDeduct = item.qty * (Number(item.qty_per_unit) || 1)
          stokTokoUpdates[targetId] = (stokTokoUpdates[targetId] || 0) + qtyDeduct
        }
      })

      for (const [id, qtyDeduct] of Object.entries(stokTokoUpdates)) {
        const produkRef = doc(db, 'produk', id)
        batch.update(produkRef, { stok_toko: increment(-qtyDeduct) })
      }

      for (const [id, qtyDeductGudang] of Object.entries(stokGudangUpdates)) {
        const produkRef = doc(db, 'produk', id)
        batch.update(produkRef, { stok_gudang: increment(-qtyDeductGudang) })
      }

      if (pelangganTerpilih && !isModeGrosir) {
        const pelangganRef = doc(db, 'pelanggan', pelangganTerpilih.id)
        batch.update(pelangganRef, {
          poin: sisaPoinAkhir,
          total_belanja: increment(grandTotal)
        })
      }

      await batch.commit()

      const dataTrxStruk = {
        tanggal: waktuTrx.toLocaleString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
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
        uangDiterima: metodeBayar === 'Campuran' ? totalDiterima : (nominalDiterima || grandTotal)
      }

      if (shouldPrint) cetakStruk(dataTrxStruk)

      if (potonganPoinRp > 0) {
        Swal.fire({
          icon: 'success',
          title: 'Transaksi Berhasil!',
          html: `
            <div style="font-size:14px; color:#334155; line-height:1.5;">
              Potongan Poin otomatis sebesar <b style="color:#059669;">Rp ${potonganPoinRp.toLocaleString('id-ID')}</b> (${poinDigunakan} poin) telah diterapkan.
              <div style="margin-top:14px; background:#ecfdf5; border:2px solid #10b981; border-radius:14px; padding:12px;">
                <div style="font-size:12px; font-weight:700; color:#047857; text-transform:uppercase; letter-spacing:0.5px;">
                  Sisa Poin ${pelangganTerpilih.nama}
                </div>
                <div style="font-size:32px; font-weight:900; color:#059669; margin-top:4px;">
                  ${sisaPoinAkhir} Poin
                </div>
              </div>
            </div>
          `,
          confirmButtonColor: '#059669',
          confirmButtonText: 'OK, Selesai'
        })
      } else {
        Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: shouldPrint ? 'Tersimpan & Struk Dicetak!' : 'Transaksi Tersimpan!', timer: 1600, showConfirmButton: false })
      }

      setKeranjang([])
      setPelangganTerpilih(null)
      setDiskonPersen('')
      setModeTransaksi('eceran')
      setShowModalBayar(false)
      setUangDiterima('')
      setNominalCampuranNonTunai('')
      setMobileView('produk')
    } catch (error) {
      Swal.fire({ icon: 'error', title: 'Gagal', text: error.message })
    }
  }

  const produkTampil = produkList
    .filter(p => {
      if (modeTransaksi === 'segel_500' && p.kategori !== 'Bibit') return false
      const cocokKategori = kategoriAktif === 'Semua' ? true : p.kategori === kategoriAktif
      const kata = pencarianProduk.toLowerCase()
      const cocokCari = p.nama.toLowerCase().includes(kata) || (p.pabrik && p.pabrik.toLowerCase().includes(kata)) || (p.jenis && p.jenis.toLowerCase().includes(kata))
      return cocokKategori && cocokCari
    })
    .sort((a, b) => {
      const stokA = modeTransaksi === 'segel_500' ? (a.stok_gudang || 0) : (a.stok_toko || 0)
      const stokB = modeTransaksi === 'segel_500' ? (b.stok_gudang || 0) : (b.stok_toko || 0)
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
        <div className="absolute inset-0 z-40 bg-slate-900/80 backdrop-blur-sm flex flex-col items-center justify-center p-4">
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
                    Rp {formatRibuanHTML((statusLaci.modal_awal || 0) + estimasiTunaiBaru - pengeluaranShiftIni)}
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

              <button onClick={prosesTutupLaci} className="w-full bg-red-500 hover:bg-red-600 text-white font-bold py-4 rounded-xl shadow-md transition-colors mt-2 text-lg">Tutup Shift & Rekap 🔒</button>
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
                const stokAktif = isSegelMode ? (produk.stok_gudang || 0) : (produk.stok_toko || 0)
                const limitKritis = produk.kategori === 'Botol' ? pengaturanKasir.limit_stok_kritis_botol : pengaturanKasir.limit_stok_kritis_bibit
                const isHabis = isSegelMode ? stokAktif < 500 : stokAktif <= 0
                const isKritis = !isHabis && !isSegelMode && stokAktif <= limitKritis
                const imgUrl = produk.gambar || produk.foto || produk.image_url || produk.logo_url

                const infoHargaKartu = produk.kategori === 'Botol'
                  ? hitungHargaBotol(produk, getDefaultSatuanBotol(produk, modeTransaksi))
                  : hitungHargaItem(produk, modeTransaksi)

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
                          {isKritis && <span className="text-[8px] bg-red-500 text-white px-1.5 py-0.5 rounded font-bold uppercase animate-pulse shadow-sm">Sisa {stokAktif}</span>}
                        </div>
                        <h3 className="font-extrabold text-slate-800 text-xs truncate">{produk.nama}</h3>
                        <p className="text-indigo-600 font-black text-xs">
                          {infoHargaKartu.harga > 0
                            ? `Rp ${infoHargaKartu.harga.toLocaleString('id-ID')}${isSegelMode ? ' /btl 500ml' : infoHargaKartu.satuan_botol === 'lusin' ? ' /lsn' : ''}`
                            : 'Gratis (Rp 0)'}
                        </p>
                        {hasHargaGrosirBotol(produk) && (
                          <div className="flex flex-wrap gap-1 mt-0.5 text-[9px] font-bold">
                            {Number(produk.harga_botol_grosir) > 0 && <span className="bg-blue-50 text-blue-700 px-1 rounded">Grs: {Number(produk.harga_botol_grosir).toLocaleString('id-ID')}</span>}
                            {Number(produk.harga_botol_lusin) > 0 && <span className="bg-indigo-50 text-indigo-700 px-1 rounded">Lsn: {Number(produk.harga_botol_lusin).toLocaleString('id-ID')}</span>}
                            {Number(produk.harga_botol_dus) > 0 && Number(produk.isi_per_dus) > 0 && <span className="bg-sky-50 text-sky-700 px-1 rounded">Dus({produk.isi_per_dus}): {Number(produk.harga_botol_dus).toLocaleString('id-ID')}</span>}
                          </div>
                        )}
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
                      <p className="text-indigo-600 font-black text-xs">
                        {infoHargaKartu.harga > 0
                          ? `Rp ${infoHargaKartu.harga.toLocaleString('id-ID')}${isSegelMode ? ' /btl' : infoHargaKartu.satuan_botol === 'lusin' ? ' /lsn' : ''}`
                          : 'Gratis (Rp 0)'}
                      </p>
                      {hasHargaGrosirBotol(produk) && (
                        <div className="flex flex-wrap gap-1 mt-0.5 text-[9px] font-bold">
                          {Number(produk.harga_botol_grosir) > 0 && <span className="bg-blue-50 text-blue-700 px-1 rounded">Grs: {Number(produk.harga_botol_grosir).toLocaleString('id-ID')}</span>}
                          {Number(produk.harga_botol_lusin) > 0 && <span className="bg-indigo-50 text-indigo-700 px-1 rounded">Lsn: {Number(produk.harga_botol_lusin).toLocaleString('id-ID')}</span>}
                          {Number(produk.harga_botol_dus) > 0 && Number(produk.isi_per_dus) > 0 && <span className="bg-sky-50 text-sky-700 px-1 rounded">Dus({produk.isi_per_dus}): {Number(produk.harga_botol_dus).toLocaleString('id-ID')}</span>}
                        </div>
                      )}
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
                  pelangganTerpilih
                    ? 'bg-emerald-600 border-emerald-700 text-white hover:bg-emerald-700'
                    : 'bg-indigo-600 border-indigo-700 text-white hover:bg-indigo-700'
                }`}
              >
                <span className="truncate">
                  {pelangganTerpilih
                    ? `👥 ${pelangganTerpilih.nomor_pelanggan ? `[${pelangganTerpilih.nomor_pelanggan}] ` : ''}${pelangganTerpilih.nama}`
                    : '+ Pilih Pelanggan Member (Poin & Potongan 10rb)'}
                </span>

                {pelangganTerpilih && (
                  <div className="flex items-center gap-1.5 shrink-0 ml-2">
                    {!isModeGrosir && (
                      <span className="text-[11px] font-bold text-emerald-100 hidden sm:inline">
                        {poinAwalPelanggan}+{poinDidapat}={totalAkumulasiPoin}pt (Sisa:{sisaPoinAkhir})
                      </span>
                    )}
                    <span className="bg-white text-emerald-700 text-xs font-black px-2.5 py-1 rounded-lg shadow-sm">
                      {totalAkumulasiPoin} Poin
                    </span>
                  </div>
                )}
              </button>

              {pelangganTerpilih && !isModeGrosir && potonganPoinRp > 0 && (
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

          {/* AREA DAFTAR PRODUK YANG DIBELI (INPUT ANGKA DIPERBESAR MAKSIMAL, TOMBOL CEPAT DI-HIDE) */}
          <div className="flex-1 overflow-y-auto p-2 bg-slate-50 space-y-2">
            {keranjang.length === 0 ? (
              <div className="h-full flex flex-col justify-center items-center text-slate-400">
                <p className="text-sm font-bold">Keranjang kosong</p>
                <p className="text-[11px] mt-1">Klik produk di sebelah kiri untuk menambahkan</p>
              </div>
            ) : (
              keranjang.map(item => {
                const produkBotol = item.kategori === 'Botol'
                  ? (produkList.find(p => p.id === (item.real_id || item.id)) || item)
                  : item
                const satuanAktif = item.satuan_botol || 'ecer'
                const hargaEcer = Number(item.harga_eceran_asli ?? produkBotol.jual) || 0
                const hargaGrosir = Number(produkBotol.harga_botol_grosir) || 0
                const hargaLusin = Number(produkBotol.harga_botol_lusin) || 0
                const hargaDus = Number(produkBotol.harga_botol_dus) || 0
                const isiDus = Number(produkBotol.isi_per_dus) || 0
                const stokTokoBotol = Number(produkBotol.stok_toko ?? item.stok_toko) || 0
                const labelSatuan = item.isSegel ? 'btl' : item.kategori === 'Botol' ? (item.satuan_label || 'pcs') : 'ml'
                const totalPcsBotol = item.kategori === 'Botol' ? parseQty(item.qty) * (Number(item.qty_per_unit) || 1) : 0

                return (
                  <div key={item.id} className={`px-3 py-2.5 rounded-xl border flex flex-col gap-2 shadow-sm ${item.isSegel ? 'bg-purple-50/50 border-purple-200' : 'bg-white border-slate-200'}`}>
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-lg border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                        {(item.gambar || item.foto || item.image_url || item.logo_url) ? (
                          <img src={item.gambar || item.foto || item.image_url || item.logo_url} alt={item.nama} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-base opacity-50">
                            {item.isSegel ? '🔒' : item.kategori === 'Botol' ? '🧪' : item.kategori === 'Campuran' ? '⚗️' : '💧'}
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
                          {item.kategori === 'Botol' && (Number(item.qty_per_unit) || 1) > 1 && (
                            <span className="ml-1 text-[10px] font-bold text-indigo-600">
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

                      <p className="text-sm sm:text-base font-black text-indigo-700 whitespace-nowrap min-w-[88px] text-right shrink-0">
                        Rp {((Number(item.jual) || 0) * parseQty(item.qty)).toLocaleString('id-ID')}
                      </p>

                      <button onClick={() => hapusItem(item)} className="text-red-500 hover:bg-red-100 font-bold px-2.5 py-2 bg-red-50 rounded-lg text-xs shrink-0" title="Hapus item">
                        ✕
                      </button>
                    </div>

                    {/* PEMILIH SATUAN BOTOL: ECER / GROSIR / LUSIN / DUS */}
                    {hasHargaGrosirBotol(produkBotol) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-100">
                        <span className="text-[10px] font-bold text-slate-400 mr-0.5">Satuan:</span>

                        <button
                          type="button"
                          onClick={() => ubahSatuanBotol(item.id, 'ecer')}
                          className={`px-2 py-1 rounded-lg text-[10px] font-black border transition-all active:scale-95 ${
                            satuanAktif === 'ecer'
                              ? 'bg-slate-800 text-white border-slate-900 shadow-sm'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          Ecer · {hargaEcer.toLocaleString('id-ID')}
                        </button>

                        {hargaGrosir > 0 && (
                          <button
                            type="button"
                            onClick={() => ubahSatuanBotol(item.id, 'grosir')}
                            className={`px-2 py-1 rounded-lg text-[10px] font-black border transition-all active:scale-95 ${
                              satuanAktif === 'grosir'
                                ? 'bg-blue-600 text-white border-blue-700 shadow-sm'
                                : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                            }`}
                          >
                            Grs · {hargaGrosir.toLocaleString('id-ID')}
                          </button>
                        )}

                        {hargaLusin > 0 && (
                          <button
                            type="button"
                            onClick={() => ubahSatuanBotol(item.id, 'lusin')}
                            className={`px-2 py-1 rounded-lg text-[10px] font-black border transition-all active:scale-95 ${
                              satuanAktif === 'lusin'
                                ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                                : 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                            } ${stokTokoBotol < 12 ? 'opacity-50' : ''}`}
                            title={stokTokoBotol < 12 ? `Stok sisa ${stokTokoBotol} pcs (kurang untuk 1 lusin)` : '12 pcs per lusin'}
                          >
                            Lsn (12) · {hargaLusin.toLocaleString('id-ID')}
                          </button>
                        )}

                        {hargaDus > 0 && isiDus > 0 && (
                          <button
                            type="button"
                            onClick={() => ubahSatuanBotol(item.id, 'dus')}
                            className={`px-2 py-1 rounded-lg text-[10px] font-black border transition-all active:scale-95 ${
                              satuanAktif === 'dus'
                                ? 'bg-sky-600 text-white border-sky-700 shadow-sm'
                                : 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100'
                            } ${stokTokoBotol < isiDus ? 'opacity-50' : ''}`}
                            title={stokTokoBotol < isiDus ? `Stok sisa ${stokTokoBotol} pcs (kurang untuk 1 dus)` : `${isiDus} pcs per dus`}
                          >
                            Dus ({isiDus}) · {hargaDus.toLocaleString('id-ID')}
                          </button>
                        )}

                        <span className="ml-auto text-[10px] font-bold text-slate-400">
                          Stok: {stokTokoBotol} pcs
                        </span>
                      </div>
                    )}

                    {/* TOMBOL CEPAT (+5ml, +10ml, DST.) DI-HIDE SESUAI PERMINTAAN OWNER */}
                    {SHOW_PRESET_BUTTONS && !item.isSegel && (
                      <div className="flex gap-1 flex-wrap items-center">
                        {(item.kategori === 'Botol' ? [1, 6, 12] : [5, 10, 15, 30, 50, 100, 250]).map(preset => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => tambahPresetQtyItem(item, preset)}
                            className="px-2 py-0.5 rounded text-[10px] font-black border bg-slate-100 hover:bg-indigo-100 hover:text-indigo-700 hover:border-indigo-300 text-slate-700 border-slate-200 transition-colors active:scale-95"
                          >
                            +{preset}{item.kategori === 'Botol' ? '' : 'ml'}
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
                    onChange={e => setDiskonPersen(e.target.value)}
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
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-sm animate-in fade-in zoom-in duration-200 overflow-hidden flex flex-col">
            <div className="bg-rose-500 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg flex items-center gap-2"><span>💸</span> Catat Keluar (Kasir)</h3>
              <button onClick={() => setShowModalPengeluaranToko(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>

            <div className="p-6 space-y-4">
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
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="bg-indigo-600 p-4 flex justify-between items-center text-white">
              <h3 className="font-bold text-lg">Proses Pembayaran</h3>
              <button onClick={() => setShowModalBayar(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            <div className="p-6">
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

                      {nominalDiterima > 0 || nominalNonTunaiCampuran > 0 ? (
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
                <button onClick={() => handleProsesBayar(false)} disabled={grandTotal > 0 && isUangKurang} className={`w-1/3 py-3 rounded-xl font-bold text-sm shadow-md transition-all ${grandTotal > 0 && isUangKurang ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-slate-800 hover:bg-slate-900 text-white'}`}>
                  Simpan Saja
                </button>
                <button onClick={() => handleProsesBayar(true)} disabled={grandTotal > 0 && isUangKurang} className={`w-2/3 py-3 rounded-xl font-bold text-sm shadow-md transition-all ${grandTotal > 0 && isUangKurang ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-indigo-600 hover:bg-indigo-700 text-white'}`}>
                  🖨️ Cetak & Simpan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showModalHold && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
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
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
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
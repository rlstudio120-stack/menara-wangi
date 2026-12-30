import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy, doc, getDoc, addDoc, deleteDoc, writeBatch, increment, getDocs, where } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'
import { isPrinterNativeAvailable, getSavedPrinter, printStrukBluetooth } from '../utils/thermalPrinter'

const escapeHtml = (str) => String(str ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;')

function Laporan() {
  const navigate = useNavigate()
  const userRole = localStorage.getItem('userRole') || 'Kasir'
  const userNama = localStorage.getItem('userNama') || 'Owner'

  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'
  const isAdmin = userRole === 'Admin'

  const [transaksiList, setTransaksiList] = useState([])
  const [logShift, setLogShift] = useState([])
  const [pengeluaranTokoList, setPengeluaranTokoList] = useState([])
  const [produkList, setProdukList] = useState([])

  const [tarikanLabaList, setTarikanLabaList] = useState([])
  const [showModalLaba, setShowModalLaba] = useState(false)
  const [formLaba, setFormLaba] = useState({ nominal: '', keterangan: '' })

  const [showModalOpr, setShowModalOpr] = useState(false)
  const [formOpr, setFormOpr] = useState({ nominal: '', keterangan: '' })

  const [pengaturanToko, setPengaturanToko] = useState({
    nama_toko: 'Menara Wangi',
    info_struk: '',
    no_wa: '',
    logo_url: '',
    tampilkan_logo_struk: true,
    ukuran_kertas: '58mm'
  })
  const [pengaturanPoin, setPengaturanPoin] = useState({ kelipatan_poin_rp: 10000 })

  const [filterWaktu, setFilterWaktu] = useState('Bulan Ini')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  const [filterPromo, setFilterPromo] = useState('Semua')
  const [filterKasir, setFilterKasir] = useState('Semua')
  const [filterProdukToko, setFilterProdukToko] = useState('')

  const [loading, setLoading] = useState(true)

  const [showModalTrx, setShowModalTrx] = useState(false)
  const [selectedTrx, setSelectedTrx] = useState(null)

  const [showModalPeringkat, setShowModalPeringkat] = useState(false)
  const [kategoriPeringkat, setKategoriPeringkat] = useState('Bibit')
  const [urutanPeringkat, setUrutanPeringkat] = useState('terlaris')
  const [cariPeringkat, setCariPeringkat] = useState('')

  useEffect(() => {
    const unsubToko = onSnapshot(doc(db, 'pengaturan', 'toko'), (docToko) => {
      if (docToko.exists()) {
        const td = docToko.data()
        setPengaturanToko({
          nama_toko: td.nama_toko || 'Menara Wangi',
          info_struk: td.info_struk || '',
          no_wa: td.no_wa || '',
          logo_url: td.logo_url || '',
          tampilkan_logo_struk: td.tampilkan_logo_struk !== undefined ? Boolean(td.tampilkan_logo_struk) : true,
          ukuran_kertas: td.ukuran_kertas || '58mm'
        })
      }
    })

    const fetchPoin = async () => {
      const docPoin = await getDoc(doc(db, 'pengaturan', 'poin'))
      if (docPoin.exists()) {
        setPengaturanPoin({ kelipatan_poin_rp: Number(docPoin.data().kelipatan_poin_rp) || 10000 })
      }
    }
    fetchPoin()

    const qTrx = query(collection(db, 'transaksi'), orderBy('tanggal', 'desc'))
    const unsubTrx = onSnapshot(qTrx, (snapshot) => {
      setTransaksiList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
      setLoading(false)
    })

    const qShift = query(collection(db, 'laporan_shift'), orderBy('waktu_tutup', 'desc'))
    const unsubShift = onSnapshot(qShift, (snapshot) => {
      setLogShift(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
    })

    const unsubPengToko = onSnapshot(query(collection(db, 'pengeluaran'), orderBy('tanggal', 'desc')), (snapshot) => {
      setPengeluaranTokoList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
    })

    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      setProdukList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
    })

    const unsubLaba = onSnapshot(query(collection(db, 'tarikan_laba'), orderBy('tanggal', 'desc')), (snapshot) => {
      setTarikanLabaList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
    })

    return () => {
      unsubToko()
      unsubTrx()
      unsubShift()
      unsubPengToko()
      unsubProduk()
      unsubLaba()
    }
  }, [])

  if (!isOwner && !isAdmin) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-slate-100 p-4">
        <div className="bg-white p-8 rounded-3xl shadow-xl text-center max-w-sm w-full border border-red-100">
          <div className="text-5xl mb-4">⛔</div>
          <h1 className="text-xl font-bold mb-2">Akses Terlarang</h1>
          <p className="text-sm text-slate-500 mb-6">Halaman Laporan hanya dapat dibuka oleh Owner dan Admin.</p>
          <button onClick={() => navigate('/dashboard')} className="w-full bg-slate-900 text-white py-3 rounded-xl font-bold">Kembali</button>
        </div>
      </div>
    )
  }

  const formatRibuanHTML = (angka) => Math.round(angka || 0).toLocaleString('id-ID')
  const formatRibuanInput = (angka) => {
    if (!angka) return ''
    const raw = angka.toString().replace(/\D/g, '')
    return raw ? parseInt(raw, 10).toLocaleString('id-ID') : ''
  }
  const parseRibuan = (angkaString) => parseInt(String(angkaString).replace(/\D/g, ''), 10) || 0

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

  const getFilteredData = (dataArray, dateKey = 'tanggal', fallbackKey = 'waktu') => {
    const hariIni = new Date()
    return dataArray.filter(item => {
      const tglString = item[dateKey] || item[fallbackKey] || item.tanggal
      if (!tglString) return true
      const tglItem = new Date(tglString)

      if (filterWaktu === 'Hari Ini') return tglItem.toDateString() === hariIni.toDateString()
      if (filterWaktu === 'Bulan Ini') {
        return tglItem.getMonth() === hariIni.getMonth() && tglItem.getFullYear() === hariIni.getFullYear()
      }
      if (filterWaktu === 'Pilih Tanggal') {
        if (!startDate && !endDate) return true
        const tTime = tglItem.getTime()
        const sTime = startDate ? new Date(startDate).setHours(0, 0, 0, 0) : 0
        const eTime = endDate ? new Date(endDate).setHours(23, 59, 59, 999) : Infinity
        return tTime >= sTime && tTime <= eTime
      }
      return true
    })
  }

  const semuaDataTampil = getFilteredData(transaksiList, 'tanggal')
  const shiftTampil = getFilteredData(logShift, 'waktu_tutup', 'waktu')
  const pengeluaranTokoTampil = getFilteredData(pengeluaranTokoList, 'tanggal')
  const tarikanLabaTampil = getFilteredData(tarikanLabaList, 'tanggal')

  const dataToko = semuaDataTampil.filter(t => !t.sumber || t.sumber.includes('Toko'))
  const listKasirToko = [...new Set(dataToko.map(t => t.petugas || 'Umum'))]

  const getModalAkurat = (trx) => {
    let mod = Number(trx.modal) || 0
    if (mod === 0 && trx.items && Array.isArray(trx.items)) {
      mod = trx.items.reduce((sum, i) => {
        let itemModal = Number(i.modal) || 0
        if (itemModal === 0) {
          const prodMatched = produkList.find(p => p.nama === i.nama)
          if (prodMatched) itemModal = Number(prodMatched.modal) || 0
        }
        return sum + (itemModal * (Number(i.qty) || 0))
      }, 0)
    }
    return mod
  }

  // METRIK KEUANGAN (KHUSUS OWNER - 100% MILIK OWNER)
  const totalOmsetToko = dataToko.reduce((sum, item) => sum + (Number(item.omset) || 0), 0)
  const totalModalAsliToko = dataToko.reduce((sum, item) => sum + getModalAkurat(item), 0)
  const totalDanaOperasionalMasuk = dataToko.reduce((sum, item) => sum + (Number(item.dana_operasional) || 0), 0)
  const totalLabaBersihOwner = totalOmsetToko - totalModalAsliToko - totalDanaOperasionalMasuk

  const totalPengeluaranOperasional = pengeluaranTokoTampil.reduce((sum, item) => sum + (Number(item.nominal) || 0), 0)
  const saldoKasOperasional = totalDanaOperasionalMasuk - totalPengeluaranOperasional

  const totalLabaDitarikOwner = tarikanLabaTampil.reduce((sum, item) => sum + (Number(item.nominal) || 0), 0)
  const maxBisaDitarik = totalLabaBersihOwner - totalLabaDitarikOwner

  const totalItemTerjual = dataToko.reduce((sum, trx) => {
    return sum + (trx.items ? trx.items.reduce((s, i) => s + (Number(i.qty) || 0), 0) : 0)
  }, 0)

  const dataTabelTampil = dataToko.filter(trx => {
    let passPromo = true
    if (filterPromo === 'Promo') {
      const adaTeksBonus = trx.bonus_diberikan && trx.bonus_diberikan !== '-'
      let adaBarangDiskon = false
      if (trx.items && Array.isArray(trx.items)) {
        adaBarangDiskon = trx.items.some(item => Boolean(item.isBonus))
      }
      passPromo = adaTeksBonus || adaBarangDiskon
    } else if (filterPromo === 'Grosir') {
      passPromo = Boolean(trx.jenis_penjualan && trx.jenis_penjualan !== 'Eceran')
    }

    let passKasir = true
    if (filterKasir !== 'Semua') passKasir = (trx.petugas || 'Umum') === filterKasir

    let passProduk = true
    if (filterProdukToko.trim() !== '') {
      if (trx.items && Array.isArray(trx.items)) {
        passProduk = trx.items.some(item => (item.nama || '').toLowerCase().includes(filterProdukToko.toLowerCase()))
      } else {
        passProduk = false
      }
    }

    return passPromo && passKasir && passProduk
  })

  const dataPeringkatToko = (() => {
    const mapProduk = {}

    produkList
      .filter(p => p.kategori === 'Bibit' || p.kategori === 'Botol' || p.kategori === 'Campuran')
      .forEach(p => {
        mapProduk[p.id] = {
          id: p.id,
          nama: p.nama || 'Tanpa Nama',
          kategori: p.kategori || 'Bibit',
          jenis: p.jenis || '',
          stok_toko: Number(p.stok_toko) || 0,
          qtyTerjual: 0,
          omset: 0,
          jumlahTrx: 0,
          terhapus: false
        }
      })

    dataToko.forEach(trx => {
      (trx.items || []).forEach(item => {
        if (item.isBonus || item.kategori === 'Bonus') return
        const rawQty = Number(String(item.qty).replace(',', '.')) || 0
        if (rawQty <= 0) return

        const qty = item.isSegel ? ((Number(item.berat_ml) || 0) * rawQty) : rawQty
        const omsetItem = rawQty * (Number(item.jual) || 0)
        const namaLower = (item.nama || '').trim().toLowerCase()

        const lookupId = item.isSegel ? item.real_id : item.id
        let targetKey = lookupId && mapProduk[lookupId] ? lookupId : null
        if (!targetKey) {
          const cocokNama = Object.values(mapProduk).find(p => p.nama.trim().toLowerCase() === namaLower)
          if (cocokNama) targetKey = cocokNama.id
        }

        if (targetKey) {
          mapProduk[targetKey].qtyTerjual += qty
          mapProduk[targetKey].omset += omsetItem
          mapProduk[targetKey].jumlahTrx += 1
        } else {
          const keyLama = `deleted-${namaLower}`
          if (!mapProduk[keyLama]) {
            mapProduk[keyLama] = {
              id: keyLama,
              nama: item.nama || 'Produk Lama',
              kategori: item.kategori || 'Bibit',
              jenis: '',
              stok_toko: 0,
              qtyTerjual: 0,
              omset: 0,
              jumlahTrx: 0,
              terhapus: true
            }
          }
          mapProduk[keyLama].qtyTerjual += qty
          mapProduk[keyLama].omset += omsetItem
          mapProduk[keyLama].jumlahTrx += 1
        }
      })
    })

    const listKategori = Object.values(mapProduk).filter(p =>
      kategoriPeringkat === 'Semua' ? true : p.kategori === kategoriPeringkat
    )

    const totalProduk = listKategori.filter(p => !p.terhapus).length
    const jumlahLaku = listKategori.filter(p => p.qtyTerjual > 0).length
    const jumlahStokKosong = listKategori.filter(p => !p.terhapus && p.stok_toko <= 0).length

    let hasil = listKategori.filter(p => {
      if (!cariPeringkat.trim()) return true
      const q = cariPeringkat.toLowerCase()
      return p.nama.toLowerCase().includes(q) || p.jenis.toLowerCase().includes(q)
    })

    if (urutanPeringkat === 'stok_kosong') {
      hasil = hasil.filter(p => !p.terhapus && p.stok_toko <= 0).sort((a, b) => a.qtyTerjual - b.qtyTerjual || a.nama.localeCompare(b.nama))
    } else if (urutanPeringkat === 'terendah') {
      hasil = hasil.filter(p => p.stok_toko > 0 && p.qtyTerjual > 0).sort((a, b) => a.qtyTerjual - b.qtyTerjual || a.omset - b.omset || a.nama.localeCompare(b.nama))
    } else {
      hasil = hasil.filter(p => p.qtyTerjual > 0).sort((a, b) => b.qtyTerjual - a.qtyTerjual || b.omset - a.omset || a.nama.localeCompare(b.nama))
    }

    return { hasil, totalProduk, jumlahLaku, jumlahStokKosong }
  })()

  const shiftTampilFiltered = shiftTampil.filter(shift => {
    if (filterKasir !== 'Semua') return (shift.petugas || shift.kasir || 'Umum') === filterKasir
    return true
  })

  const prosesSimpanPengeluaranOpr = async () => {
    const nom = parseRibuan(formOpr.nominal)
    if (nom <= 0) return Swal.fire('Error', 'Nominal tidak valid.', 'error')
    if (!formOpr.keterangan.trim()) return Swal.fire('Error', 'Keterangan wajib diisi.', 'error')

    Swal.showLoading()
    try {
      await addDoc(collection(db, 'pengeluaran'), {
        tanggal: new Date().toISOString(),
        petugas: userNama,
        nominal: nom,
        keterangan: formOpr.keterangan,
        sumber: 'Operasional Toko',
        kategori_pengeluaran: 'Operasional Umum',
        is_rekapan_shift: true
      })
      rekamAktivitas('Pengeluaran Operasional', `Owner mencatat pengeluaran operasional Rp ${nom.toLocaleString('id-ID')} (${formOpr.keterangan})`)
      Swal.fire('Tersimpan', `Pengeluaran operasional Rp ${nom.toLocaleString('id-ID')} berhasil dicatat.`, 'success')
      setFormOpr({ nominal: '', keterangan: '' })
    } catch (error) {
      Swal.fire('Gagal', error.message, 'error')
    }
  }

  const prosesTarikLaba = async () => {
    const nom = parseRibuan(formLaba.nominal)
    if (nom <= 0) return Swal.fire('Error', 'Nominal penarikan tidak valid.', 'error')
    if (!formLaba.keterangan.trim()) return Swal.fire('Error', 'Keterangan/Keperluan wajib diisi.', 'error')

    if (nom > maxBisaDitarik) {
      return Swal.fire('Peringatan', 'Nominal melebihi batas maksimal Laba Bersih Owner yang tersedia.', 'warning')
    }

    Swal.showLoading()
    try {
      await addDoc(collection(db, 'tarikan_laba'), {
        tanggal: new Date().toISOString(),
        nominal: nom,
        keterangan: formLaba.keterangan,
        sumber_laba: 'Toko',
        user: userNama
      })
      rekamAktivitas('Tarik Laba', `Owner menarik Laba Bersih sebesar Rp ${nom.toLocaleString('id-ID')} (${formLaba.keterangan})`)
      Swal.fire('Tersimpan', `Laba sebesar Rp ${nom.toLocaleString('id-ID')} berhasil ditarik.`, 'success')
      setFormLaba({ nominal: '', keterangan: '' })
    } catch (error) {
      Swal.fire('Gagal', error.message, 'error')
    }
  }

  const handleRowClick = (trx) => {
    setSelectedTrx(trx)
    setShowModalTrx(true)
  }

  const hapusTransaksiSederhana = (trx) => {
    if (!isOwner) return
    Swal.fire({
      title: 'Hapus & Pulihkan Nota?',
      html: '<div style="text-align:left; font-size:13px; line-height:1.5;"><b>Sistem Auto-Reversal Aktif:</b><br/>✔️ Stok barang akan dikembalikan ke Toko / Gudang.<br/>✔️ Poin yang didapat member akan ditarik kembali.<br/>✔️ Poin yang dipakai member akan dipulihkan utuh.</div>',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Ya, Hapus & Pulihkan!'
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          Swal.fire({ title: 'Memulihkan Data...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })

          const batch = writeBatch(db)
          const stokTokoUpdates = {}
          const stokGudangUpdates = {}

          ;(trx.items || []).forEach(item => {
            if (item.isSegel) {
              const targetId = item.real_id
              const qtyMlGudang = (Number(item.berat_ml) || 0) * (Number(String(item.qty).replace(',', '.')) || 0)
              stokGudangUpdates[targetId] = (stokGudangUpdates[targetId] || 0) + qtyMlGudang
            } else {
              const targetId = item.isBonus ? (item.real_id || item.id) : item.id
              const targetQty = item.isBonus ? (item.qty_bibit || 10) : (Number(String(item.qty).replace(',', '.')) || 0)
              stokTokoUpdates[targetId] = (stokTokoUpdates[targetId] || 0) + targetQty

              if (item.isBonus && item.botol_id) {
                stokTokoUpdates[item.botol_id] = (stokTokoUpdates[item.botol_id] || 0) + (item.qty_botol || 1)
              }
            }
          })

          for (const [id, qtyAdd] of Object.entries(stokTokoUpdates)) {
            if (id) batch.update(doc(db, 'produk', id), { stok_toko: increment(qtyAdd) })
          }

          for (const [id, qtyAddGudang] of Object.entries(stokGudangUpdates)) {
            if (id) batch.update(doc(db, 'produk', id), { stok_gudang: increment(qtyAddGudang) })
          }

          if (trx.pelanggan && trx.pelanggan !== 'Umum') {
            let poinDidapat = 0
            if (trx.poin_didapat !== undefined) {
              poinDidapat = Number(trx.poin_didapat) || 0
            } else if (!trx.jenis_penjualan || trx.jenis_penjualan === 'Eceran') {
              const totalNominalBibit = (trx.items || [])
                .filter(i => i.kategori === 'Bibit' && !i.isBonus)
                .reduce((sum, i) => sum + ((Number(i.jual) || 0) * (Number(String(i.qty).replace(',', '.')) || 0)), 0)
              const nominalSetelahDiskon = Math.round(totalNominalBibit * (1 - ((Number(trx.diskon_persen) || 0) / 100)))
              poinDidapat = Math.floor(nominalSetelahDiskon / (pengaturanPoin.kelipatan_poin_rp || 10000))
            }
            const poinDipakai = trx.poin_dipakai || 0

            const qPelanggan = query(collection(db, 'pelanggan'), where('nama', '==', trx.pelanggan))
            const pelSnap = await getDocs(qPelanggan)

            if (!pelSnap.empty) {
              const pelRef = doc(db, 'pelanggan', pelSnap.docs[0].id)
              batch.update(pelRef, {
                poin: increment(-poinDidapat + poinDipakai),
                total_belanja: increment(-(trx.omset || 0))
              })
            }
          }

          batch.delete(doc(db, 'transaksi', trx.id))
          await batch.commit()

          rekamAktivitas('Hapus Transaksi (Auto-Reversal)', `Menghapus nota ${trx.pelanggan || 'Umum'} (Rp ${(trx.omset || 0).toLocaleString('id-ID')}) dan memulihkan stok.`)

          setShowModalTrx(false)
          Swal.fire('Selesai!', 'Nota dihapus! Stok & Poin Pelanggan telah dikembalikan otomatis.', 'success')
        } catch (error) {
          console.error(error)
          Swal.fire('Gagal', 'Terjadi kesalahan sistem saat pemulihan: ' + error.message, 'error')
        }
      }
    })
  }

  const cetakLaporanPDF = () => {
    if (!isOwner) return
    const printWindow = window.open('', 'PRINT', 'height=800,width=1200')
    if (!printWindow) {
      Swal.fire({
        icon: 'warning',
        title: 'Pop-up Diblokir Browser',
        text: 'Izinkan pop-up untuk mencetak laporan PDF.'
      })
      return
    }
    const judulReport = 'Laporan Rincian Transaksi Toko'
    const subJudulPeriode = filterWaktu === 'Pilih Tanggal' ? `${startDate} s/d ${endDate}` : filterWaktu

    const htmlContent = `
      <html>
        <head>
          <title>${judulReport} - ${escapeHtml(pengaturanToko.nama_toko)}</title>
          <style>
            @page { size: A4 landscape; margin: 10mm 15mm 10mm 15mm; }
            body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 11px; color: #333; margin: 0; padding: 0; }
            .header-print { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #cbd5e1; padding-bottom: 10px; }
            h1 { margin: 0 0 5px 0; font-size: 24px; color: #0f172a; text-transform: uppercase; letter-spacing: 1px; }
            .subtitle { font-size: 14px; color: #64748b; font-weight: bold; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 20px; table-layout: fixed; }
            th, td { border: 1px solid #cbd5e1; padding: 10px 8px; text-align: left; word-wrap: break-word; }
            th { background-color: #f8fafc; color: #475569; font-size: 10px; text-transform: uppercase; font-weight: bold; }
            tr:nth-child(even) { background-color: #f8fafc; }
            .text-right { text-align: right; }
            .text-center { text-align: center; }
            .total-row { background-color: #e2e8f0 !important; font-weight: bold; font-size: 12px; }
            .item-list { margin: 0; padding-left: 15px; font-size: 9px; color: #64748b; }
            .footer-info { font-size: 9px; color: #94a3b8; text-align: center; margin-top: 30px; }
          </style>
        </head>
        <body>
          <div class="header-print">
            <h1>${escapeHtml(pengaturanToko.nama_toko)}</h1>
            <div class="subtitle">${judulReport} | Periode: ${escapeHtml(subJudulPeriode)}</div>
          </div>
          <table>
            <thead>
              <tr>
                <th width="4%" class="text-center">No</th>
                <th width="14%">Waktu & Kasir</th>
                <th width="14%">Pelanggan & Jenis</th>
                <th width="24%">Rincian Items</th>
                <th width="8%">Metode</th>
                <th width="9%" class="text-right">Omset</th>
                <th width="9%" class="text-right">Modal</th>
                <th width="9%" class="text-right">Dana Opr</th>
                <th width="9%" class="text-right">Laba Bersih</th>
              </tr>
            </thead>
            <tbody>
              ${dataTabelTampil.map((trx, index) => {
                const modalAsli = getModalAkurat(trx)
                const opr = Number(trx.dana_operasional) || 0
                const labaBersih = (Number(trx.omset) || 0) - modalAsli - opr
                return `
                  <tr>
                    <td class="text-center">${index + 1}</td>
                    <td><b>${new Date(trx.tanggal).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</b><br/><span>${escapeHtml(trx.petugas || 'Kasir')}</span></td>
                    <td><b>${escapeHtml(trx.pelanggan || 'Umum')}</b><br/><span>${escapeHtml(trx.jenis_penjualan || 'Eceran')}</span></td>
                    <td><ul class="item-list">${trx.items?.map(i => `<li>${String(i.qty).replace('.', ',')}x ${escapeHtml(i.nama)}</li>`).join('') || ''}</ul></td>
                    <td><b>${escapeHtml(trx.metode || 'Tunai')}</b></td>
                    <td class="text-right">${(Number(trx.omset) || 0).toLocaleString('id-ID')}</td>
                    <td class="text-right">${modalAsli.toLocaleString('id-ID')}</td>
                    <td class="text-right">${opr.toLocaleString('id-ID')}</td>
                    <td class="text-right"><b>${labaBersih.toLocaleString('id-ID')}</b></td>
                  </tr>
                `
              }).join('')}
            </tbody>
            <tfoot>
              <tr class="total-row">
                <td colspan="5" class="text-right">TOTAL:</td>
                <td class="text-right">${dataTabelTampil.reduce((s, t) => s + (Number(t.omset) || 0), 0).toLocaleString('id-ID')}</td>
                <td class="text-right">${dataTabelTampil.reduce((s, t) => s + getModalAkurat(t), 0).toLocaleString('id-ID')}</td>
                <td class="text-right">${dataTabelTampil.reduce((s, t) => s + (Number(t.dana_operasional) || 0), 0).toLocaleString('id-ID')}</td>
                <td class="text-right">${dataTabelTampil.reduce((s, t) => s + ((Number(t.omset) || 0) - getModalAkurat(t) - (Number(t.dana_operasional) || 0)), 0).toLocaleString('id-ID')}</td>
              </tr>
            </tfoot>
          </table>
          <div class="footer-info">Dicetak oleh sistem ${escapeHtml(pengaturanToko.nama_toko)} pada: ${new Date().toLocaleString('id-ID')}</div>
        </body>
      </html>
    `
    printWindow.document.write(htmlContent)
    printWindow.document.close()
    printWindow.focus()
    setTimeout(() => { printWindow.print(); printWindow.close() }, 500)
  }

  const cetakStrukUlang = async (trx) => {
    if (isPrinterNativeAvailable()) {
    const saved = getSavedPrinter()
    if (!saved) {
      Swal.fire('Printer Belum Dipilih', 'Pilih & sambungkan printer thermal Bluetooth dulu di menu Pengaturan.', 'warning')
      return false
    }
    try {
      Swal.fire({ title: 'Mencetak ke Bluetooth...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })
      await printStrukBluetooth(trx, pengaturanToko, { isCetakUlang: true })
      Swal.fire('Berhasil', `Struk terkirim ke ${saved.name}.`, 'success')
      return true
    } catch (err) {
      Swal.fire('Gagal Cetak', err?.message || 'Pastikan printer menyala dan sudah di-pair di Bluetooth HP.', 'error')
      return false
    }
  }
    const is80mm = pengaturanToko.ukuran_kertas === '80mm'
    const maxWidth = is80mm ? '76mm' : '48mm'
    const fontSize = is80mm ? '14px' : '11px'
    const logoMaxWidth = is80mm ? '45mm' : '32mm'
    const logoRaw = String(pengaturanToko.logo_url || '').trim()
    const logoLower = logoRaw.toLowerCase()
    const logoValid = pengaturanToko.tampilkan_logo_struk !== false &&
      (logoLower.startsWith('data:image/') || logoLower.startsWith('https://') || logoLower.startsWith('http://'))
    const infoStruk = String(pengaturanToko.info_struk || '').trim()
    const printWindow = window.open('', 'PRINT', 'height=600,width=400')

    if (!printWindow) {
      Swal.fire({
        icon: 'warning',
        title: 'Pop-up Diblokir Browser',
        text: 'Izinkan pop-up untuk mencetak ulang struk dari Laporan.'
      })
      return false
    }

    const subTotal = (Number(trx.omset) || 0) + (Number(trx.diskon) || 0)
    const tanggalFormat = new Date(trx.tanggal).toLocaleString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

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
            .info-struk { white-space: pre-line; font-size: ${is80mm ? '12px' : '10px'}; margin: 2px 0; }
            p { margin: 2px 0; } .center { text-align: center; } .divider { border-bottom: 1px dashed #000; margin: 5px 0; }
            .flex { display: flex; justify-content: space-between; } .bold { font-weight: bold; } .item-name { margin-bottom: 2px; }
          </style>
        </head>
        <body>
          ${logoValid ? `<div class="logo-wrap"><img id="struk-logo" src="${escapeHtml(logoRaw)}" alt="Logo" class="logo" /></div>` : ''}
          <h2>${escapeHtml(pengaturanToko.nama_toko)}</h2>
          ${infoStruk ? `<p class="center info-struk">${escapeHtml(infoStruk)}</p>` : ''}
          ${pengaturanToko.no_wa ? `<p class="center">WA: ${escapeHtml(pengaturanToko.no_wa)}</p>` : ''}
          <div class="divider"></div>
          <p>Tgl : ${escapeHtml(tanggalFormat)}</p>
          <p>Kasir: ${escapeHtml(trx.petugas || 'Kasir')}</p>
          <p>Plg  : ${escapeHtml(trx.pelanggan || 'Umum')}</p>
          ${trx.jenis_penjualan && trx.jenis_penjualan !== 'Eceran' ? `<p class="bold">Jenis: ${escapeHtml(trx.jenis_penjualan.toUpperCase())}</p>` : ''}
          <div class="divider"></div>
          ${(trx.items || []).map(item => {
            const qtyNum = Number(String(item.qty ?? 0).replace(',', '.')) || 0
            const jualNum = Number(item.jual) || 0
            return `
              <div>
                <p class="item-name">${escapeHtml(item.nama)}</p>
                <div class="flex">
                  <span>${String(item.qty ?? 0).replace('.', ',')} x${jualNum.toLocaleString('id-ID')}</span>
                  <span>${Math.round(qtyNum * jualNum).toLocaleString('id-ID')}</span>
                </div>
              </div>
            `
          }).join('')}
          <div class="divider"></div>
          <div class="flex"><span>Subtotal:</span><span>${Math.round(subTotal).toLocaleString('id-ID')}</span></div>
          ${(Number(trx.diskon) || 0) > 0 ? `<div class="flex"><span>Diskon (${Number(trx.diskon_persen) || 0}%):</span><span>-${Math.round(Number(trx.diskon) || 0).toLocaleString('id-ID')}</span></div>` : ''}
          <div class="divider"></div>
          <div class="flex bold"><span>TOTAL:</span><span>${Math.round(Number(trx.omset) || 0).toLocaleString('id-ID')}</span></div>
          ${trx.metode === 'Campuran' ? `
            <div class="flex"><span>Tunai:</span><span>${Math.round(Number(trx.omset_tunai) || 0).toLocaleString('id-ID')}</span></div>
            <div class="flex"><span>${escapeHtml(trx.metode_non_tunai || 'Non-Tunai')}:</span><span>${Math.round(Number(trx.omset_non_tunai || trx.omset_qris || trx.omset_transfer) || 0).toLocaleString('id-ID')}</span></div>
          ` : `
            <div class="flex"><span>Metode:</span><span>${escapeHtml(trx.metode || 'Tunai')}</span></div>
          `}
          <p class="center" style="margin-top:8px; font-size: 9px; font-style: italic;">*Cetak Ulang Arsip Laporan</p>
          <div class="divider"></div>
          <p class="center" style="margin-top:8px;">Terima Kasih</p>
          <br/><br/><br/><br/><br/>
        </body>
      </html>
    `
    printWindow.document.write(htmlContent)
    printWindow.document.close()
    printWindow.focus()

    let sudahCetak = false
    let sudahPemicuPrint = false

    const pemicuPrint = () => {
      if (sudahPemicuPrint || printWindow.closed) return
      sudahPemicuPrint = true
      const imgCheck = printWindow.document.getElementById('struk-logo')
      if (imgCheck && imgCheck.complete && imgCheck.naturalWidth === 0) {
        imgCheck.style.display = 'none'
      }
      setTimeout(() => {
        try { printWindow.print() } catch { /* ignore */ }
      }, 200)
    }

    const jalankanCetak = () => {
      if (sudahCetak || printWindow.closed) return
      sudahCetak = true
      printWindow.addEventListener('afterprint', () => {
        try { printWindow.close() } catch { /* ignore */ }
      })

      const imgEl = printWindow.document.getElementById('struk-logo')
      if (imgEl && imgEl.style.display !== 'none' && typeof imgEl.decode === 'function') {
        imgEl.decode().catch(() => {}).finally(pemicuPrint)
        setTimeout(pemicuPrint, 800)
      } else {
        pemicuPrint()
      }
    }

    if (logoValid) {
      const imgEl = printWindow.document.getElementById('struk-logo')
      if (imgEl) {
        if (imgEl.complete && imgEl.naturalWidth > 0) {
          jalankanCetak()
        } else {
          imgEl.addEventListener('load', jalankanCetak, { once: true })
          imgEl.addEventListener('error', () => {
            imgEl.style.display = 'none'
            jalankanCetak()
          }, { once: true })
          setTimeout(jalankanCetak, 2500)
        }
      } else {
        jalankanCetak()
      }
    } else {
      jalankanCetak()
    }

    return true
  }

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans overflow-hidden">
      <div className="bg-slate-900 text-white shadow-lg p-3 sm:p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 z-10 shrink-0">
        <div className="flex items-center justify-between w-full sm:w-auto gap-2">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 p-2 rounded-full transition-colors shrink-0">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
            </button>
            <h1 className="text-lg md:text-xl font-bold truncate">
              {isOwner ? 'Laporan & Kas Operasional' : 'Laporan Transaksi Toko'}
            </h1>
          </div>

          {isOwner && (
            <div className="flex gap-1.5 sm:hidden">
              <button onClick={() => setShowModalOpr(true)} className="bg-rose-500 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold shadow-md">💸 Opr</button>
              <button onClick={() => setShowModalLaba(true)} className="bg-amber-500 text-white px-2.5 py-1.5 rounded-lg text-xs font-bold shadow-md">💰 Tarik</button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {isOwner && (
            <>
              <button onClick={() => setShowModalOpr(true)} className="hidden sm:flex bg-rose-500 hover:bg-rose-600 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold shadow-md transition-all items-center gap-1 shrink-0">
                <span>💸</span> Keluar Opr
              </button>
              <button onClick={() => setShowModalLaba(true)} className="hidden sm:flex bg-amber-500 hover:bg-amber-600 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold shadow-md transition-all items-center gap-1 shrink-0">
                <span>💰</span> Tarik Laba
              </button>
            </>
          )}

          <div className="w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0 hide-scrollbar">
            <div className="flex bg-white/10 rounded-xl p-1 shadow-inner gap-1 min-w-max">
              {['Hari Ini', 'Bulan Ini', 'Semua Waktu', 'Pilih Tanggal'].map(w => (
                <button
                  key={w}
                  onClick={() => setFilterWaktu(w)}
                  className={`px-3 sm:px-4 py-1.5 rounded-lg text-[11px] sm:text-xs md:text-sm font-bold transition-all whitespace-nowrap ${filterWaktu === w ? 'bg-indigo-500 text-white shadow-md' : 'text-slate-300 hover:bg-white/20'}`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white border-b border-slate-200 px-3 sm:px-4 py-2 shrink-0 z-10 flex flex-col sm:flex-row justify-between items-center gap-2">
        {filterWaktu === 'Pilih Tanggal' ? (
          <div className="flex flex-row justify-center items-center gap-2 sm:gap-4 flex-1">
            <div className="flex items-center gap-1.5 sm:gap-2 bg-slate-50 px-2 sm:px-3 py-1.5 rounded-lg border border-slate-200 w-full sm:w-auto">
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 shrink-0">Dari:</span>
              <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="w-full sm:w-auto text-[10px] sm:text-xs font-bold bg-white border border-slate-200 rounded px-1.5 sm:px-2 py-1 outline-none focus:border-indigo-500 text-slate-700 cursor-pointer" />
            </div>
            <span className="text-slate-400 font-bold hidden sm:block">Sampai</span>
            <div className="flex items-center gap-1.5 sm:gap-2 bg-slate-50 px-2 sm:px-3 py-1.5 rounded-lg border border-slate-200 w-full sm:w-auto">
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 shrink-0 sm:hidden">S/d:</span>
              <span className="text-[10px] sm:text-xs font-bold text-slate-500 shrink-0 hidden sm:block">Sampai:</span>
              <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="w-full sm:w-auto text-[10px] sm:text-xs font-bold bg-white border border-slate-200 rounded px-1.5 sm:px-2 py-1 outline-none focus:border-indigo-500 text-slate-700 cursor-pointer" />
            </div>
          </div>
        ) : <div className="flex-1"></div>}

        <div className="flex items-center gap-2 w-full sm:w-auto mt-2 sm:mt-0">
          <button
            onClick={() => setShowModalPeringkat(true)}
            className="flex-1 sm:flex-none bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 px-4 py-1.5 rounded-lg font-bold text-xs shadow-sm transition-colors flex items-center gap-1.5 justify-center"
          >
            🏆 Peringkat Produk
          </button>
          {isOwner && (
            <button onClick={cetakLaporanPDF} className="flex-1 sm:flex-none bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-4 py-1.5 rounded-lg font-bold text-xs shadow-sm transition-colors flex items-center gap-1.5 justify-center">
              🖨️ Cetak PDF (Tabel)
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-6 bg-slate-50/50">
        <div className="max-w-7xl mx-auto space-y-4 sm:space-y-6">
          {isOwner ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 animate-in fade-in slide-in-from-bottom-2">
              <div className="bg-white p-3 rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Total Omset</p>
                <h2 className="text-[15px] sm:text-lg font-black text-slate-800 truncate">Rp {formatRibuanHTML(totalOmsetToko)}</h2>
              </div>
              <div className="bg-white p-3 rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Modal Asli</p>
                <h2 className="text-[15px] sm:text-lg font-black text-red-500 truncate">Rp {formatRibuanHTML(totalModalAsliToko)}</h2>
              </div>
              <div className="bg-amber-50/70 p-3 rounded-2xl shadow-sm border border-amber-200 overflow-hidden">
                <p className="text-[9px] font-bold text-amber-700 uppercase tracking-widest mb-1">Dana Opr Masuk</p>
                <h2 className="text-[15px] sm:text-lg font-black text-amber-700 truncate">Rp {formatRibuanHTML(totalDanaOperasionalMasuk)}</h2>
              </div>
              <div className="bg-rose-50/70 p-3 rounded-2xl shadow-sm border border-rose-200 overflow-hidden">
                <p className="text-[9px] font-bold text-rose-600 uppercase tracking-widest mb-1">Pengeluaran Opr</p>
                <h2 className="text-[15px] sm:text-lg font-black text-rose-600 truncate">-Rp {formatRibuanHTML(totalPengeluaranOperasional)}</h2>
              </div>
              <div className="bg-blue-50/70 p-3 rounded-2xl shadow-sm border border-blue-200 overflow-hidden">
                <p className="text-[9px] font-bold text-blue-700 uppercase tracking-widest mb-1">Saldo Kas Opr</p>
                <h2 className={`text-[15px] sm:text-lg font-black truncate ${saldoKasOperasional < 0 ? 'text-red-600' : 'text-blue-700'}`}>
                  Rp {formatRibuanHTML(saldoKasOperasional)}
                </h2>
              </div>
              <div className="bg-indigo-600 text-white p-3 rounded-2xl shadow-md border border-indigo-700 flex flex-col justify-between overflow-hidden">
                <div>
                  <p className="text-[9px] font-bold text-indigo-200 uppercase tracking-widest mb-1">Laba Bersih (100%)</p>
                  <h2 className="text-[15px] sm:text-lg font-black text-white truncate">Rp {formatRibuanHTML(totalLabaBersihOwner)}</h2>
                </div>
                <div className="mt-1 pt-1 border-t border-indigo-500/50 flex justify-between items-center text-[9px]">
                  <span className="text-indigo-200">Ditarik:</span>
                  <span className="font-bold text-white truncate">Rp {formatRibuanHTML(totalLabaDitarikOwner)}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3 animate-in fade-in slide-in-from-bottom-2">
              <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Total Omset Toko</p>
                <h2 className="text-lg sm:text-2xl font-black text-indigo-700 truncate">Rp {formatRibuanHTML(totalOmsetToko)}</h2>
              </div>
              <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Jumlah Transaksi</p>
                <h2 className="text-lg sm:text-2xl font-black text-slate-800">{dataToko.length} <span className="text-xs font-bold text-slate-400">Struk</span></h2>
              </div>
              <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Total Item Terjual</p>
                <h2 className="text-lg sm:text-2xl font-black text-emerald-600">{Number(totalItemTerjual.toFixed(2)).toLocaleString('id-ID')} <span className="text-xs font-bold text-emerald-500">Unit</span></h2>
              </div>
            </div>
          )}

          <div className="flex flex-col xl:flex-row gap-6 animate-in slide-in-from-bottom-4">
            <div className="flex-[2] bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-[500px]">
              <div className="p-3 sm:p-4 border-b border-slate-100 bg-slate-50 flex flex-col md:flex-row md:justify-between md:items-center gap-3 shrink-0">
                <h3 className="font-bold text-slate-800 flex items-center gap-2 whitespace-nowrap"><span>🧾</span> Rincian Transaksi ({dataTabelTampil.length})</h3>

                <div className="flex items-center gap-2 w-full md:w-auto flex-wrap sm:flex-nowrap">
                  <input
                    type="text"
                    placeholder="🔍 Cari Produk..."
                    value={filterProdukToko}
                    onChange={(e) => setFilterProdukToko(e.target.value)}
                    className="flex-1 min-w-[120px] text-xs font-bold bg-white border border-slate-200 text-slate-700 rounded-lg px-2 py-1.5 outline-none focus:border-indigo-500 shadow-sm"
                  />

                  <select
                    value={filterPromo}
                    onChange={(e) => setFilterPromo(e.target.value)}
                    className="w-full sm:flex-1 min-w-[120px] text-xs font-bold bg-white border border-slate-200 text-slate-600 rounded-lg px-2 py-1.5 outline-none focus:border-indigo-500 shadow-sm cursor-pointer"
                  >
                    <option value="Semua">Semua TRX</option>
                    <option value="Grosir">📦 Grosir</option>
                    <option value="Promo">🎁 Promo/Bonus</option>
                  </select>

                  <select
                    value={filterKasir}
                    onChange={(e) => setFilterKasir(e.target.value)}
                    className="w-full sm:flex-1 min-w-[120px] text-xs font-bold bg-white border border-slate-200 text-slate-600 rounded-lg px-2 py-1.5 outline-none focus:border-indigo-500 shadow-sm cursor-pointer"
                  >
                    <option value="Semua">Semua Kasir</option>
                    {listKasirToko.map(kasir => (
                      <option key={kasir} value={kasir}>👤 {kasir}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto overflow-y-auto flex-1">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-white border-b border-slate-200 text-slate-500 uppercase text-[10px] font-bold tracking-wider sticky top-0 z-10">
                    {isOwner ? (
                      <tr>
                        <th className="p-3 bg-white">Waktu</th>
                        <th className="p-3 bg-white">Kasir</th>
                        <th className="p-3 bg-white text-right">Omset</th>
                        <th className="p-3 bg-white text-right text-red-500">Modal</th>
                        <th className="p-3 bg-white text-right text-amber-600">Dana Opr</th>
                        <th className="p-3 bg-white text-right text-emerald-600">Laba Bersih</th>
                      </tr>
                    ) : (
                      <tr>
                        <th className="p-3 bg-white">Waktu</th>
                        <th className="p-3 bg-white">Kasir</th>
                        <th className="p-3 bg-white">Pelanggan</th>
                        <th className="p-3 bg-white text-center">Metode</th>
                        <th className="p-3 bg-white text-right">Total Omset</th>
                      </tr>
                    )}
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading ? (
                      <tr><td colSpan="6" className="p-8 text-center text-slate-400 font-bold">Memuat...</td></tr>
                    ) : dataTabelTampil.length === 0 ? (
                      <tr><td colSpan="6" className="p-8 text-center text-slate-400 font-bold">Tidak ada transaksi.</td></tr>
                    ) : (
                      dataTabelTampil.map(trx => {
                        const trxModalAsli = getModalAkurat(trx)
                        const trxOpr = Number(trx.dana_operasional) || 0
                        const trxLabaBersih = (Number(trx.omset) || 0) - trxModalAsli - trxOpr

                        return (
                          <tr key={trx.id} onClick={() => handleRowClick(trx)} className={`transition-colors text-xs cursor-pointer group ${trx.is_rekapan_shift ? 'bg-slate-50 opacity-80' : 'hover:bg-indigo-50 bg-white'}`}>
                            {isOwner ? (
                              <>
                                <td className="p-3">
                                  <p className="font-bold text-slate-700 group-hover:text-indigo-700 flex items-center gap-1">
                                    {new Date(trx.tanggal).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })}
                                    {trx.is_rekapan_shift && <span className="bg-emerald-100 text-emerald-700 px-1 py-0.5 rounded text-[8px] border border-emerald-300">Direkap</span>}
                                    {trx.jenis_penjualan && trx.jenis_penjualan !== 'Eceran' && (
                                      <span className="bg-purple-100 text-purple-700 px-1 py-0.5 rounded text-[8px] border border-purple-300 font-black">{trx.jenis_penjualan}</span>
                                    )}
                                  </p>
                                  <p className="text-[9px] text-slate-400">{new Date(trx.tanggal).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</p>
                                </td>
                                <td className="p-3 font-medium text-slate-600">{trx.petugas || 'Kasir'}</td>
                                <td className="p-3 text-right font-black text-slate-800">Rp {formatRibuanHTML(trx.omset)}</td>
                                <td className="p-3 text-right font-medium text-red-500">Rp {formatRibuanHTML(trxModalAsli)}</td>
                                <td className="p-3 text-right font-bold text-amber-600">Rp {formatRibuanHTML(trxOpr)}</td>
                                <td className="p-3 text-right font-black text-emerald-600">Rp {formatRibuanHTML(trxLabaBersih)}</td>
                              </>
                            ) : (
                              <>
                                <td className="p-3">
                                  <p className="font-bold text-slate-700 group-hover:text-indigo-700">
                                    {new Date(trx.tanggal).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })}
                                  </p>
                                  <p className="text-[9px] text-slate-400">{new Date(trx.tanggal).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</p>
                                </td>
                                <td className="p-3 font-medium text-slate-600">{trx.petugas || 'Kasir'}</td>
                                <td className="p-3 font-bold text-slate-700">
                                  {trx.pelanggan || 'Umum'}
                                  {trx.jenis_penjualan && trx.jenis_penjualan !== 'Eceran' && (
                                    <span className="ml-1.5 bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded text-[9px] font-black">{trx.jenis_penjualan}</span>
                                  )}
                                </td>
                                <td className="p-3 text-center">
                                  <span className="bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-[10px] font-bold">{trx.metode || 'Tunai'}</span>
                                </td>
                                <td className="p-3 text-right font-black text-indigo-700">Rp {formatRibuanHTML(trx.omset)}</td>
                              </>
                            )}
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex-1 bg-white rounded-2xl shadow-sm border border-slate-200 flex flex-col h-[500px]">
              <div className="p-4 border-b border-slate-100 bg-emerald-50 shrink-0">
                <h3 className="font-black text-emerald-800 flex items-center gap-2"><span>💵</span> Arsip Tutup Shift Kasir ({shiftTampilFiltered.length})</h3>
              </div>
              <div className="p-3 overflow-y-auto flex-1 space-y-3 bg-slate-50/50">
                {shiftTampilFiltered.length === 0 ? (
                  <div className="text-center p-6 text-slate-400 font-bold border-2 border-dashed rounded-xl">Tidak ada arsip untuk kasir ini.</div>
                ) : (
                  shiftTampilFiltered.map(shift => (
                    <div key={shift.id} className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow">
                      <div className="flex justify-between items-start mb-2 border-b border-slate-100 pb-2">
                        <div>
                          <p className="font-bold text-slate-800 text-sm">{shift.petugas || shift.kasir || 'Kasir'}</p>
                          <p className="text-[10px] font-bold text-slate-400">{new Date(shift.waktu_tutup || shift.waktu || shift.tanggal).toLocaleString('id-ID')}</p>
                        </div>
                        <span className="bg-indigo-100 text-indigo-700 text-[10px] font-bold px-2 py-1 rounded-md">{shift.total_struk} Transaksi</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs mb-2">
                        <div className="bg-slate-50 p-1.5 rounded border border-slate-100">
                          <span className="block text-[9px] text-slate-400">Modal Awal</span>
                          <span className="font-bold text-slate-600">Rp {formatRibuanHTML(shift.modal_awal)}</span>
                        </div>
                        <div className="bg-emerald-50 p-1.5 rounded border border-emerald-100">
                          <span className="block text-[9px] text-emerald-600">Sisa Laci</span>
                          <span className="font-black text-emerald-700">Rp {formatRibuanHTML(shift.sisa_di_laci)}</span>
                        </div>
                      </div>
                      <div className="flex justify-between text-xs mb-1 pt-1 border-t border-slate-100">
                        <span className="text-slate-500">Setoran Tunai:</span>
                        <span className="font-black text-slate-800">Rp {formatRibuanHTML(shift.setoran_tunai)}</span>
                      </div>
                      {(shift.pengeluaran_laci || 0) > 0 && (
                        <div className="flex justify-between text-[10px] bg-rose-50 p-1 rounded mt-1 border border-rose-100">
                          <span className="text-rose-600 font-bold">Pengeluaran Laci:</span>
                          <span className="font-black text-rose-700">-Rp {formatRibuanHTML(shift.pengeluaran_laci)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-[10px] mt-1">
                        <span className="text-slate-400">Total QRIS & TF:</span>
                        <span className="font-bold text-indigo-600">Rp {formatRibuanHTML((shift.total_qris || 0) + (shift.total_transfer || 0))}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {isOwner && showModalOpr && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in duration-200 flex flex-col max-h-[90vh]">
            <div className="bg-rose-500 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg flex items-center gap-2"><span>💸</span> Kas & Pengeluaran Operasional</h3>
              <button onClick={() => setShowModalOpr(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold text-sm">X</button>
            </div>

            <div className="flex flex-col md:flex-row flex-1 overflow-hidden">
              <div className="p-5 md:p-6 border-b md:border-b-0 md:border-r border-slate-200 w-full md:w-1/2 flex flex-col gap-3 overflow-y-auto">
                <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl">
                  <p className="text-[10px] font-bold text-blue-700 uppercase mb-1">Saldo Kas Operasional Periode Ini</p>
                  <h3 className={`text-2xl font-black ${saldoKasOperasional < 0 ? 'text-red-600' : 'text-blue-700'}`}>
                    Rp {formatRibuanHTML(saldoKasOperasional)}
                  </h3>
                  <p className="text-[10px] text-slate-500 mt-1">
                    Masuk: Rp {formatRibuanHTML(totalDanaOperasionalMasuk)} • Keluar: Rp {formatRibuanHTML(totalPengeluaranOperasional)}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Nominal Pengeluaran (Rp)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formOpr.nominal}
                    onChange={e => setFormOpr({ ...formOpr, nominal: formatRibuanInput(e.target.value) })}
                    placeholder="Contoh: 100.000"
                    className="w-full bg-slate-50 border border-slate-300 p-3 rounded-xl font-black text-xl text-slate-800 outline-none focus:border-rose-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Keterangan / Keperluan</label>
                  <input
                    type="text"
                    value={formOpr.keterangan}
                    onChange={e => setFormOpr({ ...formOpr, keterangan: e.target.value })}
                    placeholder="Misal: Token Listrik, WiFi, Sewa Toko..."
                    className="w-full bg-slate-50 border border-slate-300 p-3 rounded-xl font-bold text-sm outline-none focus:border-rose-500"
                  />
                </div>
                <button
                  onClick={prosesSimpanPengeluaranOpr}
                  className="w-full bg-rose-500 hover:bg-rose-600 text-white font-bold py-3.5 rounded-xl shadow-md transition-colors text-sm mt-auto"
                >
                  Catat Pengeluaran Operasional ✅
                </button>
              </div>

              <div className="p-0 bg-slate-50 w-full md:w-1/2 flex flex-col min-h-[250px] md:min-h-0">
                <div className="p-3 sm:p-4 border-b border-slate-200 bg-white shrink-0">
                  <h4 className="font-bold text-slate-700 text-sm">Riwayat Pengeluaran ({pengeluaranTokoTampil.length})</h4>
                </div>
                <div className="p-3 sm:p-4 flex-1 overflow-y-auto space-y-2.5">
                  {pengeluaranTokoTampil.length === 0 ? (
                    <p className="text-center text-slate-400 font-bold py-10 text-xs">Belum ada pengeluaran.</p>
                  ) : (
                    pengeluaranTokoTampil.map(p => (
                      <div key={p.id} className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex justify-between items-start gap-2">
                        <div>
                          <div className="flex items-center gap-1.5 mb-0.5">
                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${p.sumber === 'Toko Fisik' ? 'bg-indigo-100 text-indigo-700' : 'bg-rose-100 text-rose-700'}`}>
                              {p.sumber === 'Toko Fisik' ? 'Laci Kasir' : 'Owner'}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {new Date(p.tanggal).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <p className="font-bold text-slate-800 text-xs">{p.keterangan}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-black text-rose-600 text-xs">-Rp {formatRibuanHTML(p.nominal)}</span>
                          <button
                            onClick={() => {
                              Swal.fire({ title: 'Hapus Pengeluaran?', text: 'Saldo kas operasional akan bertambah kembali.', icon: 'warning', showCancelButton: true, confirmButtonColor: '#ef4444' })
                                .then(async r => {
                                  if (r.isConfirmed) {
                                    await deleteDoc(doc(db, 'pengeluaran', p.id))
                                    rekamAktivitas('Hapus Pengeluaran', `Menghapus catatan pengeluaran: ${p.keterangan}`)
                                  }
                                })
                            }}
                            className="text-slate-300 hover:text-red-500 text-xs px-1"
                            title="Hapus"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {isOwner && showModalLaba && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in duration-200 flex flex-col max-h-[90vh]">
            <div className="bg-amber-500 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg flex items-center gap-2"><span>💰</span> Tarik Laba Bersih Owner (100%)</h3>
              <button onClick={() => setShowModalLaba(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold text-sm">X</button>
            </div>

            <div className="flex flex-col md:flex-row flex-1 overflow-hidden">
              <div className="p-5 md:p-6 border-b md:border-b-0 md:border-r border-slate-200 w-full md:w-1/2 flex flex-col gap-3 overflow-y-auto">
                <div className="bg-indigo-50 border border-indigo-200 p-4 rounded-xl">
                  <p className="text-[10px] font-bold text-indigo-700 uppercase mb-1">Sisa Laba Bersih Dapat Ditarik</p>
                  <h3 className={`text-2xl font-black ${maxBisaDitarik < 0 ? 'text-red-600' : 'text-indigo-700'}`}>
                    Rp {formatRibuanHTML(maxBisaDitarik)}
                  </h3>
                  <p className="text-[10px] text-slate-500 mt-1">
                    Total Laba Bersih: Rp {formatRibuanHTML(totalLabaBersihOwner)} • Sudah Ditarik: Rp {formatRibuanHTML(totalLabaDitarikOwner)}
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Nominal Penarikan (Rp)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formLaba.nominal}
                    onChange={e => setFormLaba({ ...formLaba, nominal: formatRibuanInput(e.target.value) })}
                    placeholder="Contoh: 500.000"
                    className="w-full bg-slate-50 border border-slate-300 p-3 rounded-xl font-black text-xl text-slate-800 outline-none focus:border-amber-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Keterangan / Rekening Tujuan</label>
                  <input
                    type="text"
                    value={formLaba.keterangan}
                    onChange={e => setFormLaba({ ...formLaba, keterangan: e.target.value })}
                    placeholder="Misal: Profit Bulanan / Transfer BCA..."
                    className="w-full bg-slate-50 border border-slate-300 p-3 rounded-xl font-bold text-sm outline-none focus:border-amber-500"
                  />
                </div>
                <button
                  onClick={prosesTarikLaba}
                  className="w-full bg-amber-500 hover:bg-amber-600 text-white font-bold py-3.5 rounded-xl shadow-md transition-colors text-sm mt-auto"
                >
                  Proses Penarikan Laba ✅
                </button>
              </div>

              <div className="p-0 bg-slate-50 w-full md:w-1/2 flex flex-col min-h-[250px] md:min-h-0">
                <div className="p-3 sm:p-4 border-b border-slate-200 bg-white shrink-0">
                  <h4 className="font-bold text-slate-700 text-sm">Riwayat Penarikan ({tarikanLabaTampil.length})</h4>
                </div>
                <div className="p-3 sm:p-4 flex-1 overflow-y-auto space-y-2.5">
                  {tarikanLabaTampil.length === 0 ? (
                    <p className="text-center text-slate-400 font-bold py-10 text-xs">Belum ada riwayat penarikan laba.</p>
                  ) : (
                    tarikanLabaTampil.map(item => (
                      <div key={item.id} className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm flex justify-between items-start gap-2">
                        <div>
                          <span className="text-[10px] text-slate-400 block mb-0.5">
                            {new Date(item.tanggal).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                          </span>
                          <p className="font-bold text-slate-800 text-xs">{item.keterangan}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-black text-amber-600 text-xs">Rp {formatRibuanHTML(item.nominal)}</span>
                          <button
                            onClick={() => {
                              Swal.fire({ title: 'Batalkan Penarikan?', text: 'Sisa laba tersedia akan bertambah kembali.', icon: 'warning', showCancelButton: true, confirmButtonColor: '#ef4444' })
                                .then(async r => {
                                  if (r.isConfirmed) {
                                    await deleteDoc(doc(db, 'tarikan_laba', item.id))
                                    rekamAktivitas('Batal Tarik Laba', `Membatalkan penarikan laba Rp ${(item.nominal || 0).toLocaleString('id-ID')}`)
                                  }
                                })
                            }}
                            className="text-slate-300 hover:text-red-500 text-xs px-1"
                            title="Hapus"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {showModalTrx && selectedTrx && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in duration-200 flex flex-col max-h-[85vh]">
            <div className="bg-slate-900 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg flex items-center gap-2"><span>📋</span> Detail Transaksi</h3>
              <button onClick={() => setShowModalTrx(false)} className="bg-white/20 hover:bg-white/40 rounded-full w-8 h-8 font-bold text-sm">X</button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4">
              <div className="flex justify-between items-start border-b border-slate-100 pb-4">
                <div>
                  <p className="text-[10px] font-bold text-slate-400">Waktu Transaksi</p>
                  <p className="font-bold text-slate-800 text-sm">{new Date(selectedTrx.tanggal).toLocaleString('id-ID')}</p>
                  <p className="text-xs font-bold text-indigo-600 mt-1">Kasir: {selectedTrx.petugas || 'Kasir'}</p>
                  {selectedTrx.jenis_penjualan && selectedTrx.jenis_penjualan !== 'Eceran' && (
                    <span className="inline-block mt-1 bg-purple-100 text-purple-800 px-2 py-0.5 rounded text-[10px] font-black">
                      📦 {selectedTrx.jenis_penjualan}
                    </span>
                  )}
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold text-slate-400">Pelanggan</span>
                  <p className="font-black text-slate-800 text-sm">{selectedTrx.pelanggan || 'Umum'}</p>
                </div>
              </div>

              <div>
                <h4 className="font-bold text-xs text-slate-400 uppercase tracking-widest mb-2">Rincian Barang</h4>
                <div className="space-y-2 bg-slate-50 p-3 rounded-xl border border-slate-100">
                  {selectedTrx.items?.map((item, idx) => (
                    <div key={idx} className="flex justify-between items-center text-xs pb-2 border-b border-slate-200/50 last:border-0 last:pb-0">
                      <div>
                        <p className="font-bold text-slate-800">
                          {item.nama}{' '}
                          {item.isBonus && <span className="text-[10px] bg-amber-100 text-amber-700 px-1 rounded font-black">BONUS</span>}
                          {item.tier_label && item.tier_label !== 'Eceran' && item.tier_label !== 'Normal' && !item.isBonus && (
                            <span className="text-[9px] bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded font-black">{item.tier_label}</span>
                          )}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {String(item.qty).replace('.', ',')} x Rp {(item.jual || 0).toLocaleString('id-ID')}
                          {item.isSegel && ` (Potong Gudang ${(Number(item.berat_ml) || 0) * (Number(item.qty) || 0)} ml)`}
                        </p>
                      </div>
                      <span className="font-extrabold text-slate-700">Rp {((item.jual || 0) * (item.qty || 0)).toLocaleString('id-ID')}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-indigo-50/50 p-4 rounded-xl border border-indigo-100 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-bold">Metode Pembayaran:</span>
                  <span className="font-bold text-indigo-700">{selectedTrx.metode || 'Tunai'}</span>
                </div>

                {selectedTrx.metode === 'Campuran' && (
                  <div className="bg-white p-2.5 rounded-lg border border-indigo-200 space-y-1 my-1">
                    <div className="flex justify-between text-[11px] font-bold">
                      <span className="text-emerald-700">💵 Tunai:</span>
                      <span className="text-emerald-700">Rp {formatRibuanHTML(selectedTrx.omset_tunai)}</span>
                    </div>
                    <div className="flex justify-between text-[11px] font-bold">
                      <span className="text-indigo-700">📱 {selectedTrx.metode_non_tunai || 'Non-Tunai'}:</span>
                      <span className="text-indigo-700">Rp {formatRibuanHTML(selectedTrx.omset_non_tunai || selectedTrx.omset_qris || selectedTrx.omset_transfer)}</span>
                    </div>
                  </div>
                )}

                {selectedTrx.diskon > 0 && (
                  <div className="flex justify-between text-red-500 font-bold">
                    <span>Diskon ({selectedTrx.diskon_persen || 0}%):</span>
                    <span>-Rp {formatRibuanHTML(selectedTrx.diskon)}</span>
                  </div>
                )}

                <div className="flex justify-between pt-2 border-t border-indigo-100 text-sm font-black text-slate-800">
                  <span>TOTAL PEMBAYARAN:</span>
                  <span className="text-indigo-700">Rp {formatRibuanHTML(selectedTrx.omset)}</span>
                </div>

                {isOwner && (
                  <div className="pt-2 mt-2 border-t border-indigo-100 space-y-1 text-[11px]">
                    <div className="flex justify-between text-red-500 font-bold">
                      <span>Modal Asli Barang:</span>
                      <span>Rp {formatRibuanHTML(getModalAkurat(selectedTrx))}</span>
                    </div>
                    <div className="flex justify-between text-amber-600 font-bold">
                      <span>Dana Operasional ({selectedTrx.total_ml_bibit || 0} ml):</span>
                      <span>Rp {formatRibuanHTML(selectedTrx.dana_operasional)}</span>
                    </div>
                    <div className="flex justify-between text-emerald-600 font-black text-xs pt-1 border-t border-indigo-100">
                      <span>Laba Bersih Owner:</span>
                      <span>Rp {formatRibuanHTML((Number(selectedTrx.omset) || 0) - getModalAkurat(selectedTrx) - (Number(selectedTrx.dana_operasional) || 0))}</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex gap-2">
                <button onClick={() => cetakStrukUlang(selectedTrx)} className={`${isOwner ? 'w-1/2' : 'w-full'} bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl shadow-md transition-colors text-xs flex items-center justify-center gap-1`}>
                  🖨️ Cetak Ulang Struk
                </button>
                {isOwner && (
                  <button onClick={() => hapusTransaksiSederhana(selectedTrx)} className="w-1/2 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 font-bold py-3 rounded-xl transition-colors text-xs">
                    🗑️ Hapus & Pulihkan
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {showModalPeringkat && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-3 sm:p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-3xl overflow-hidden animate-in zoom-in duration-200 flex flex-col max-h-[90vh]">
            <div className="bg-gradient-to-r from-amber-500 to-orange-500 p-4 flex justify-between items-center text-white shrink-0">
              <div>
                <h3 className="font-black text-base sm:text-lg flex items-center gap-2">
                  <span>🏆</span> Peringkat Produk Toko
                </h3>
                <p className="text-[10px] font-bold text-amber-100">
                  Periode: {filterWaktu === 'Pilih Tanggal' ? `${startDate || '...'} s/d ${endDate || '...'}` : filterWaktu}
                </p>
              </div>
              <button onClick={() => setShowModalPeringkat(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold text-sm">X</button>
            </div>

            <div className="p-3 sm:p-4 bg-slate-50 border-b border-slate-200 space-y-2.5 shrink-0">
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="flex bg-white p-1 rounded-xl border border-slate-200 shadow-sm shrink-0 overflow-x-auto">
                  {['Bibit', 'Botol', 'Campuran', 'Semua'].map(kat => (
                    <button
                      key={kat}
                      onClick={() => setKategoriPeringkat(kat)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${kategoriPeringkat === kat ? 'bg-indigo-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                    >
                      {kat === 'Bibit' ? '💧 Bibit' : kat === 'Botol' ? '🧪 Botol' : kat === 'Campuran' ? '⚗️ Campuran' : '📦 Semua'}
                    </button>
                  ))}
                </div>

                <div className="flex bg-white p-1 rounded-xl border border-slate-200 shadow-sm flex-1 overflow-x-auto">
                  <button
                    onClick={() => setUrutanPeringkat('terlaris')}
                    className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${urutanPeringkat === 'terlaris' ? 'bg-emerald-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    🔥 Terlaris
                  </button>
                  <button
                    onClick={() => setUrutanPeringkat('terendah')}
                    className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${urutanPeringkat === 'terendah' ? 'bg-amber-500 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    📉 Kurang Laku
                  </button>
                  <button
                    onClick={() => setUrutanPeringkat('stok_kosong')}
                    className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${urutanPeringkat === 'stok_kosong' ? 'bg-rose-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'}`}
                  >
                    ⚠️ Stok Kosong ({dataPeringkatToko.jumlahStokKosong})
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2 items-center justify-between">
                <input
                  type="text"
                  placeholder="🔍 Cari nama bibit / botol / campuran..."
                  value={cariPeringkat}
                  onChange={e => setCariPeringkat(e.target.value)}
                  className="w-full sm:flex-1 bg-white border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-indigo-500"
                />
                <div className="flex gap-2 w-full sm:w-auto justify-end text-[10px] font-bold">
                  <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1 rounded-lg">
                    Terjual: {dataPeringkatToko.jumlahLaku}/{dataPeringkatToko.totalProduk} item
                  </span>
                  <span className="bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-1 rounded-lg">
                    Stok Kosong: {dataPeringkatToko.jumlahStokKosong} item
                  </span>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2 bg-slate-50/50">
              {dataPeringkatToko.hasil.length === 0 ? (
                <div className="text-center py-12 bg-white rounded-2xl border border-dashed border-slate-300 text-slate-400 font-bold text-xs">
                  {urutanPeringkat === 'stok_kosong' ? '🎉 Semua stok produk di etalase toko aman (tidak ada yang kosong)!' : 'Tidak ada data produk untuk filter ini.'}
                </div>
              ) : (
                dataPeringkatToko.hasil.map((item, idx) => {
                  const satuan = item.kategori === 'Botol' ? 'pcs' : 'ml'
                  const medali = urutanPeringkat === 'terlaris' && item.qtyTerjual > 0
                    ? (idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`)
                    : `#${idx + 1}`

                  return (
                    <div
                      key={item.id}
                      className={`bg-white p-3 rounded-xl border flex items-center justify-between gap-3 shadow-sm ${
                        !item.terhapus && item.stok_toko <= 0 ? 'border-rose-200 bg-rose-50/30' : 'border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0 ${
                          urutanPeringkat === 'terlaris' && idx < 3 && item.qtyTerjual > 0
                            ? 'bg-amber-100 text-amber-800 text-base border border-amber-300'
                            : 'bg-slate-100 text-slate-600'
                        }`}>
                          {medali}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <h4 className="font-extrabold text-slate-800 text-xs sm:text-sm truncate">{item.nama}</h4>
                            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded uppercase ${
                              item.kategori === 'Botol' ? 'bg-blue-100 text-blue-700' : item.kategori === 'Campuran' ? 'bg-teal-100 text-teal-700' : 'bg-amber-100 text-amber-700'
                            }`}>
                              {item.kategori}
                            </span>
                            {item.jenis && (
                              <span className="text-[9px] font-bold bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded">{item.jenis}</span>
                            )}
                            {item.terhapus && (
                              <span className="text-[9px] font-bold bg-red-100 text-red-600 px-1.5 py-0.5 rounded">Item Lama</span>
                            )}
                          </div>

                          <div className="flex items-center gap-3 mt-1 text-[10px] sm:text-xs font-bold text-slate-500">
                            <span>
                              Sisa Stok Toko:{' '}
                              <b className={item.stok_toko <= 0 ? 'text-rose-600' : 'text-indigo-600'}>
                                {Number(item.stok_toko.toFixed(2)).toLocaleString('id-ID')} {satuan}
                              </b>
                            </span>
                            {item.jumlahTrx > 0 && <span>• {item.jumlahTrx}x transaksi</span>}
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className={`font-black text-xs sm:text-sm ${item.qtyTerjual > 0 ? 'text-emerald-600' : 'text-slate-400'}`}>
                          {Number(item.qtyTerjual.toFixed(2)).toLocaleString('id-ID')} {satuan}
                        </p>
                        {isOwner && (
                          <p className="text-[10px] font-bold text-slate-500">
                            Rp {formatRibuanHTML(item.omset)}
                          </p>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Laporan
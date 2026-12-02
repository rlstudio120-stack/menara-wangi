import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy, doc, getDoc, addDoc, deleteDoc, writeBatch, increment, getDocs, where } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function Laporan() {
  const navigate = useNavigate()
  const userRole = localStorage.getItem('userRole') || 'Kasir'
  const userNama = localStorage.getItem('userNama') || 'Owner'

  const isInvestor = userRole === 'Investor'
  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'

  const [transaksiList, setTransaksiList] = useState([])
  const [logShift, setLogShift] = useState([])
  const [pengeluaranTokoList, setPengeluaranTokoList] = useState([])
  const [produkList, setProdukList] = useState([])

  const [tarikanLabaList, setTarikanLabaList] = useState([])
  const [showModalLaba, setShowModalLaba] = useState(false)
  const [formLaba, setFormLaba] = useState({ nominal: '', keterangan: '' })

  const [pengaturanToko, setPengaturanToko] = useState({ nama_toko: 'Menara Wangi', no_wa: '', ukuran_kertas: '58mm' })
  const [pengaturanKasir, setPengaturanKasir] = useState({ target_omset_bulanan: 15000000, bonus_omset_bulanan: 100000 })
  const [pengaturanPoin, setPengaturanPoin] = useState({ kelipatan_poin_ml: 10 })

  const [filterWaktu, setFilterWaktu] = useState('Bulan Ini (15-14)')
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
    const fetchToko = async () => {
      const docToko = await getDoc(doc(db, 'pengaturan', 'toko'))
      if (docToko.exists()) {
        setPengaturanToko({
          nama_toko: docToko.data().nama_toko || 'Menara Wangi',
          no_wa: docToko.data().no_wa || '',
          ukuran_kertas: docToko.data().ukuran_kertas || '58mm'
        })
      }
      const docKasir = await getDoc(doc(db, 'pengaturan', 'kasir'))
      if (docKasir.exists()) {
        setPengaturanKasir({
          target_omset_bulanan: docKasir.data().target_omset_bulanan || 15000000,
          bonus_omset_bulanan: docKasir.data().bonus_omset_bulanan || 100000
        })
      }
      const docPoin = await getDoc(doc(db, 'pengaturan', 'poin'))
      if (docPoin.exists()) {
        setPengaturanPoin({ kelipatan_poin_ml: docPoin.data().kelipatan_poin_ml || 10 })
      }
    }
    fetchToko()

    const qTrx = query(collection(db, 'transaksi'), orderBy('tanggal', 'desc'))
    const unsubTrx = onSnapshot(qTrx, (snapshot) => {
      setTransaksiList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
      setLoading(false)
    })

    const qShift = query(collection(db, 'laporan_shift'), orderBy('waktu_tutup', 'desc'))
    const unsubShift = onSnapshot(qShift, (snapshot) => {
      setLogShift(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
    })

    const unsubPengToko = onSnapshot(collection(db, 'pengeluaran'), (snapshot) => {
      setPengeluaranTokoList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
    })

    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      setProdukList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
    })

    const unsubLaba = onSnapshot(query(collection(db, 'tarikan_laba'), orderBy('tanggal', 'desc')), (snapshot) => {
      setTarikanLabaList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
    })

    return () => {
      unsubTrx()
      unsubShift()
      unsubPengToko()
      unsubProduk()
      unsubLaba()
    }
  }, [])

  if (!isOwner && !isInvestor) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-slate-100 p-4">
        <div className="bg-white p-8 rounded-3xl shadow-xl text-center max-w-sm w-full border border-red-100">
          <div className="text-5xl mb-4">⛔</div>
          <h1 className="text-xl font-bold mb-2">Akses Terlarang</h1>
          <p className="text-sm text-slate-500 mb-6">Hanya Owner dan Investor yang dapat melihat rincian Laporan Keuangan.</p>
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

  const getFilterSiklus = () => {
    const today = new Date()
    let currentMonth = today.getMonth()
    let currentYear = today.getFullYear()
    if (today.getDate() < 15) currentMonth -= 1
    const start = new Date(currentYear, currentMonth, 15, 0, 0, 0)
    const end = new Date(currentYear, currentMonth + 1, 14, 23, 59, 59, 999)
    return { startDate: start, endDate: end }
  }

  const getFilteredData = (dataArray, dateKey = 'tanggal', fallbackKey = 'waktu') => {
    const hariIni = new Date()
    return dataArray.filter(item => {
      const tglString = item[dateKey] || item[fallbackKey] || item.tanggal
      if (!tglString) return true
      const tglItem = new Date(tglString)

      if (filterWaktu === 'Hari Ini') return tglItem.toDateString() === hariIni.toDateString()
      if (filterWaktu === 'Bulan Ini (15-14)') {
        const { startDate: s, endDate: e } = getFilterSiklus()
        return tglItem >= s && tglItem <= e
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

  const totalOmsetToko = dataToko.reduce((sum, item) => sum + (Number(item.omset) || 0), 0)
  const totalModalAsliToko = dataToko.reduce((sum, item) => sum + getModalAkurat(item), 0)
  const totalLabaUpToko = dataToko.reduce((sum, item) => sum + (Number(item.dana_operasional) || 0), 0)

  const totalModalInvestor = totalModalAsliToko + totalLabaUpToko
  const totalLabaBersihInvestor = totalOmsetToko - totalModalInvestor
  const totalHakInvestor = totalLabaBersihInvestor > 0 ? totalLabaBersihInvestor * 0.4 : 0
  const hakOwner60Toko = totalLabaBersihInvestor > 0 ? totalLabaBersihInvestor * 0.6 : 0

  const totalPengeluaranToko = pengeluaranTokoTampil.reduce((sum, item) => sum + (Number(item.nominal) || 0), 0)
  const totalLabaDitarikToko = tarikanLabaTampil.reduce((sum, item) => sum + (Number(item.nominal) || 0), 0)
  const maxBisaDitarik = hakOwner60Toko - totalPengeluaranToko - totalLabaDitarikToko

  const dataTabelTampil = dataToko.filter(trx => {
    let passPromo = true
    if (filterPromo === 'Promo') {
      const adaTeksBonus = trx.bonus_diberikan && trx.bonus_diberikan !== '-'
      let adaBarangDiskon = false
      if (trx.items && Array.isArray(trx.items)) {
        adaBarangDiskon = trx.items.some(item => {
          const hJual = Number(item.jual) || 0
          let hModal = Number(item.modal) || 0
          if (hModal === 0) {
            const prodMatched = produkList.find(p => p.nama === item.nama)
            if (prodMatched) hModal = Number(prodMatched.modal) || 0
          }
          return hJual < hModal
        })
      }
      passPromo = adaTeksBonus || adaBarangDiskon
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
      .filter(p => p.kategori === 'Bibit' || p.kategori === 'Botol')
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

        const qty = Number(String(item.qty).replace(',', '.')) || 0
        if (qty <= 0) return

        const omsetItem = qty * (Number(item.jual) || 0)
        const namaLower = (item.nama || '').trim().toLowerCase()

        let targetKey = item.id && mapProduk[item.id] ? item.id : null
        if (!targetKey) {
          const cocokNama = Object.values(mapProduk).find(
            p => p.nama.trim().toLowerCase() === namaLower
          )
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
      hasil = hasil
        .filter(p => !p.terhapus && p.stok_toko <= 0)
        .sort((a, b) => a.qtyTerjual - b.qtyTerjual || a.nama.localeCompare(b.nama))
    } else if (urutanPeringkat === 'terendah') {
      hasil = hasil
        .filter(p => p.stok_toko > 0 && p.qtyTerjual > 0)
        .sort((a, b) => a.qtyTerjual - b.qtyTerjual || a.omset - b.omset || a.nama.localeCompare(b.nama))
    } else {
      hasil = hasil
        .filter(p => p.qtyTerjual > 0)
        .sort((a, b) => b.qtyTerjual - a.qtyTerjual || b.omset - a.omset || a.nama.localeCompare(b.nama))
    }

    return { hasil, totalProduk, jumlahLaku, jumlahStokKosong }
  })()

  const shiftTampilFiltered = shiftTampil.filter(shift => {
    if (filterKasir !== 'Semua') return (shift.petugas || shift.kasir || 'Umum') === filterKasir
    return true
  })

  const apakahTembusTargetToko = totalOmsetToko >= pengaturanKasir.target_omset_bulanan

  const prosesTarikLaba = async () => {
    const nom = parseRibuan(formLaba.nominal)
    if (nom <= 0) return Swal.fire('Error', 'Nominal penarikan tidak valid.', 'error')
    if (!formLaba.keterangan.trim()) return Swal.fire('Error', 'Keterangan/Keperluan wajib diisi.', 'error')

    if (nom > maxBisaDitarik) {
      return Swal.fire('Peringatan', 'Nominal melebihi batas maksimal yang bisa ditarik dari Laba Toko.', 'warning')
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

      rekamAktivitas('Tarik Laba', `Owner menarik Laba Toko sebesar Rp ${nom.toLocaleString('id-ID')} (${formLaba.keterangan})`)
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
    Swal.fire({
      title: 'Hapus & Pulihkan Nota?',
      html: '<div style="text-align:left; font-size:13px; line-height:1.5;"><b>Sistem Auto-Reversal Aktif:</b><br/>✔️ Stok barang akan dikembalikan ke Etalase Toko.<br/>✔️ Poin yang didapat member akan ditarik kembali.<br/>✔️ Poin yang dipakai member akan dipulihkan utuh.</div>',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Ya, Hapus & Pulihkan!'
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          Swal.fire({ title: 'Memulihkan Data...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })

          const batch = writeBatch(db)
          const stokUpdates = {}

          ;(trx.items || []).forEach(item => {
            const targetId = item.isBonus ? (item.real_id || item.id) : item.id
            const targetQty = item.isBonus ? (item.qty_bibit || 10) : (Number(String(item.qty).replace(',', '.')) || 0)
            stokUpdates[targetId] = (stokUpdates[targetId] || 0) + targetQty

            if (item.isBonus && item.botol_id) {
              stokUpdates[item.botol_id] = (stokUpdates[item.botol_id] || 0) + (item.qty_botol || 1)
            }
          })

          for (const [id, qtyAdd] of Object.entries(stokUpdates)) {
            if (id) {
              const produkRef = doc(db, 'produk', id)
              batch.update(produkRef, { stok_toko: increment(qtyAdd) })
            }
          }

          if (trx.pelanggan && trx.pelanggan !== 'Umum') {
            const totalCairanBibit = (trx.items || [])
              .filter(i => i.kategori === 'Bibit' && !i.isBonus)
              .reduce((sum, i) => sum + (Number(String(i.qty).replace(',', '.')) || 0), 0)
            const poinDidapat = Math.floor(totalCairanBibit / (pengaturanPoin.kelipatan_poin_ml || 10))
            const poinDipakai = trx.poin_dipakai || 0

            const qPelanggan = query(collection(db, 'pelanggan'), where('nama', '==', trx.pelanggan))
            const pelSnap = await getDocs(qPelanggan)

            if (!pelSnap.empty) {
              const pelId = pelSnap.docs[0].id
              const pelRef = doc(db, 'pelanggan', pelId)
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
          Swal.fire('Selesai!', 'Nota dihapus! Stok toko & Poin Pelanggan telah dikembalikan otomatis.', 'success')
        } catch (error) {
          console.error(error)
          Swal.fire('Gagal', 'Terjadi kesalahan sistem saat pemulihan: ' + error.message, 'error')
        }
      }
    })
  }

  const cetakLaporanPDF = () => {
    const printWindow = window.open('', 'PRINT', 'height=800,width=1200')
    const judulReport = 'Laporan Rincian Transaksi Toko'
    const subJudulPeriode = filterWaktu === 'Pilih Tanggal' ? `${startDate} s/d ${endDate}` : filterWaktu

    const htmlContent = `
      <html>
        <head>
          <title>${judulReport} - ${pengaturanToko.nama_toko}</title>
          <style>
            @page { size: A4 landscape; margin: 10mm 15mm 10mm 15mm; }
            body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 11px; color: #333; margin: 0; padding: 0; }
            .container { width: 100%; max-width: 100%; overflow: hidden; }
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
            .laba-minus { color: #dc2626; }
            .laba-plus { color: #16a34a; }
            .item-list { margin: 0; padding-left: 15px; font-size: 9px; color: #64748b; }
            .footer-info { font-size: 9px; color: #94a3b8; text-align: center; margin-top: 30px; }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header-print">
              <h1>${pengaturanToko.nama_toko}</h1>
              <div class="subtitle">${judulReport} | Periode: ${subJudulPeriode}</div>
            </div>
            <table>
              <thead>
                <tr>
                  <th width="4%" class="text-center">No</th>
                  <th width="14%">Waktu & Kasir</th>
                  <th width="17%">Pelanggan</th>
                  <th width="26%">Rincian Items</th>
                  <th width="9%">Metode</th>
                  <th width="10%" class="text-right">Omset (Rp)</th>
                  <th width="10%" class="text-right">Modal (Rp)</th>
                  <th width="10%" class="text-right">Laba (Rp)</th>
                </tr>
              </thead>
              <tbody>
                ${dataTabelTampil.map((trx, index) => {
                  const modalAsli = getModalAkurat(trx)
                  const labaKotor = (Number(trx.omset) || 0) - modalAsli
                  const isMinus = labaKotor < 0
                  return `
                    <tr>
                      <td class="text-center">${index + 1}</td>
                      <td>
                        <b>${new Date(trx.tanggal).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</b><br/>
                        <span style="color:#64748b; font-size:10px;">👤 ${trx.petugas || 'Kasir'}</span>
                      </td>
                      <td><b>${trx.pelanggan || 'Umum'}</b></td>
                      <td>
                        <ul class="item-list">
                          ${trx.items?.map(i => `<li>${String(i.qty).replace('.', ',')}x ${i.nama}</li>`).join('') || '<i>Tidak ada rincian</i>'}
                        </ul>
                      </td>
                      <td><b>${trx.metode || 'Tunai'}</b></td>
                      <td class="text-right font-bold">${(Number(trx.omset) || 0).toLocaleString('id-ID')}</td>
                      <td class="text-right">${modalAsli.toLocaleString('id-ID')}</td>
                      <td class="text-right font-bold ${isMinus ? 'laba-minus' : 'laba-plus'}">${labaKotor.toLocaleString('id-ID')}</td>
                    </tr>
                  `
                }).join('')}
              </tbody>
              <tfoot>
                <tr class="total-row">
                  <td colspan="5" class="text-right">TOTAL AKUMULASI:</td>
                  <td class="text-right">Rp ${dataTabelTampil.reduce((s, t) => s + (Number(t.omset) || 0), 0).toLocaleString('id-ID')}</td>
                  <td class="text-right">Rp ${dataTabelTampil.reduce((s, t) => s + getModalAkurat(t), 0).toLocaleString('id-ID')}</td>
                  <td class="text-right">Rp ${dataTabelTampil.reduce((s, t) => s + ((Number(t.omset) || 0) - getModalAkurat(t)), 0).toLocaleString('id-ID')}</td>
                </tr>
              </tfoot>
            </table>
            <div class="footer-info">
              Dicetak oleh sistem ${pengaturanToko.nama_toko} pada: ${new Date().toLocaleString('id-ID')}
            </div>
          </div>
        </body>
      </html>
    `
    printWindow.document.write(htmlContent)
    printWindow.document.close()
    printWindow.focus()
    setTimeout(() => {
      printWindow.print()
      printWindow.close()
    }, 500)
  }

  const cetakStrukUlang = (trx) => {
    const maxWidth = pengaturanToko.ukuran_kertas === '80mm' ? '76mm' : '48mm'
    const fontSize = pengaturanToko.ukuran_kertas === '80mm' ? '14px' : '11px'
    const printWindow = window.open('', 'PRINT', 'height=600,width=400')

    const subTotal = (Number(trx.omset) || 0) + (Number(trx.diskon) || 0)
    const tanggalFormat = new Date(trx.tanggal).toLocaleString('id-ID', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })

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
          <p>Tgl : ${tanggalFormat}</p>
          <p>Kasir: ${trx.petugas || 'Kasir'}</p>
          <p>Plg  : ${trx.pelanggan || 'Umum'}</p>
          <div class="divider"></div>

          ${(trx.items || []).map(item => `
            <div>
              <p class="item-name">${item.nama}</p>
              <div class="flex">
                <span>${String(item.qty).replace('.', ',')} x${(item.jual || 0).toLocaleString('id-ID')}</span>
                <span>${((item.qty || 0) * (item.jual || 0)).toLocaleString('id-ID')}</span>
              </div>
            </div>
          `).join('')}

          <div class="divider"></div>
          <div class="flex"><span>Subtotal:</span><span>${subTotal.toLocaleString('id-ID')}</span></div>
          ${trx.diskon > 0 ? `<div class="flex"><span>Diskon (${trx.diskon_persen || 0}%):</span><span>-${trx.diskon.toLocaleString('id-ID')}</span></div>` : ''}

          <div class="divider"></div>
          <div class="flex bold"><span>TOTAL:</span><span>${(trx.omset || 0).toLocaleString('id-ID')}</span></div>

          ${trx.metode === 'Campuran' ? `
            <div class="flex"><span>Tunai:</span><span>${(trx.omset_tunai || 0).toLocaleString('id-ID')}</span></div>
            <div class="flex"><span>${trx.metode_non_tunai || 'Non-Tunai'}:</span><span>${(trx.omset_non_tunai || trx.omset_qris || trx.omset_transfer || 0).toLocaleString('id-ID')}</span></div>
          ` : `
            <div class="flex"><span>Metode:</span><span>${trx.metode || 'Tunai'}</span></div>
          `}

          <p class="center mt-2" style="font-size: 9px; font-style: italic;">*Cetak Ulang Arsip Laporan</p>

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

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans overflow-hidden">
      <div className="bg-slate-900 text-white shadow-lg p-3 sm:p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 z-10 shrink-0">
        <div className="flex items-center justify-between w-full sm:w-auto gap-2">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 p-2 rounded-full transition-colors shrink-0">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
            </button>
            <h1 className="text-lg md:text-xl font-bold truncate">Laporan Keuangan</h1>
          </div>

          {isOwner && (
            <button onClick={() => setShowModalLaba(true)} className="bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold shadow-md shrink-0 flex items-center gap-1 sm:hidden">
              <span>💰</span> Tarik
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          {isOwner && (
            <button onClick={() => setShowModalLaba(true)} className="hidden sm:flex bg-amber-500 hover:bg-amber-600 text-white px-4 py-1.5 rounded-lg text-sm font-bold shadow-md transition-all items-center gap-1 shrink-0">
              <span>💰</span> Tarik Laba
            </button>
          )}

          <div className="w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0 hide-scrollbar">
            <div className="flex bg-white/10 rounded-xl p-1 shadow-inner gap-1 min-w-max">
              {['Hari Ini', 'Bulan Ini (15-14)', 'Semua Waktu', 'Pilih Tanggal'].map(w => (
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

        {isOwner && (
          <div className="flex items-center gap-2 w-full sm:w-auto mt-2 sm:mt-0">
            <button
              onClick={() => setShowModalPeringkat(true)}
              className="flex-1 sm:flex-none bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 px-4 py-1.5 rounded-lg font-bold text-xs shadow-sm transition-colors flex items-center gap-1.5 justify-center"
            >
              🏆 Peringkat Produk
            </button>
            <button onClick={cetakLaporanPDF} className="flex-1 sm:flex-none bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-4 py-1.5 rounded-lg font-bold text-xs shadow-sm transition-colors flex items-center gap-1.5 justify-center">
              🖨️ Cetak PDF (Tabel)
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 sm:p-4 md:p-6 bg-slate-50/50">
        <div className="max-w-7xl mx-auto space-y-4 sm:space-y-6">
          {!isInvestor && filterWaktu === 'Bulan Ini (15-14)' && (
            <div className={`p-4 md:p-5 rounded-2xl border-2 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3 md:gap-0 transition-all ${apakahTembusTargetToko ? 'bg-emerald-50 border-emerald-400' : 'bg-white border-indigo-100'}`}>
              <div className="w-full">
                <h3 className={`font-black text-sm md:text-lg flex flex-wrap items-center gap-1.5 ${apakahTembusTargetToko ? 'text-emerald-700' : 'text-indigo-900'}`}>
                  {apakahTembusTargetToko ? '🎉 YAY! TARGET TOKO TERCAPAI!' : '🚀 PROGRESS TARGET TOKO (GOTONG ROYONG)'}
                </h3>
                <p className={`text-[10px] md:text-xs font-bold mt-1 ${apakahTembusTargetToko ? 'text-emerald-600' : 'text-slate-500'}`}>
                  {apakahTembusTargetToko
                    ? `Semua Kasir mendapat Bonus Rp ${formatRibuanHTML(pengaturanKasir.bonus_omset_bulanan)}.`
                    : `Kumpulkan Omset Rp ${formatRibuanHTML(pengaturanKasir.target_omset_bulanan)} agar semua kasir mendapat bonus Rp ${formatRibuanHTML(pengaturanKasir.bonus_omset_bulanan)}.`}
                </p>
              </div>
              <div className="text-left md:text-right border-t md:border-0 border-indigo-100 pt-2 md:pt-0 w-full md:w-auto">
                <p className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase">Omset Berjalan</p>
                <p className={`text-xl md:text-2xl font-black ${apakahTembusTargetToko ? 'text-emerald-600' : 'text-indigo-600'}`}>Rp {formatRibuanHTML(totalOmsetToko)}</p>
              </div>
            </div>
          )}

          {isInvestor ? (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 animate-in fade-in slide-in-from-bottom-2">
              <div className="bg-white p-3 md:p-4 rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <p className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Omset Toko</p>
                <h2 className="text-[15px] sm:text-lg md:text-xl font-black text-slate-800 truncate" title={`Rp ${formatRibuanHTML(totalOmsetToko)}`}>Rp {formatRibuanHTML(totalOmsetToko)}</h2>
              </div>
              <div className="bg-white p-3 md:p-4 rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <p className="text-[9px] md:text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Modal Penjualan</p>
                <h2 className="text-[15px] sm:text-lg md:text-xl font-black text-red-500 truncate" title={`Rp ${formatRibuanHTML(totalModalInvestor)}`}>Rp {formatRibuanHTML(totalModalInvestor)}</h2>
              </div>
              <div className="bg-blue-50/50 p-3 md:p-4 rounded-2xl shadow-sm border border-blue-200 overflow-hidden">
                <p className="text-[9px] md:text-[10px] font-bold text-blue-600 uppercase tracking-widest mb-1">Laba Bersih</p>
                <h2 className="text-[15px] sm:text-lg md:text-xl font-black text-blue-700 truncate" title={`Rp ${formatRibuanHTML(totalLabaBersihInvestor)}`}>Rp {formatRibuanHTML(totalLabaBersihInvestor)}</h2>
              </div>
              <div className="bg-emerald-50/80 p-3 md:p-4 rounded-2xl shadow-sm border-2 border-emerald-300 transform md:scale-105 overflow-hidden">
                <p className="text-[9px] md:text-[10px] font-bold text-emerald-700 uppercase tracking-widest mb-1">Hak Investor (40%)</p>
                <h2 className="text-[15px] sm:text-lg md:text-xl font-black text-emerald-700 truncate" title={`Rp ${formatRibuanHTML(totalHakInvestor)}`}>Rp {formatRibuanHTML(totalHakInvestor)}</h2>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3 animate-in fade-in slide-in-from-bottom-2">
              <div className="bg-white p-3 rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Omset</p>
                <h2 className="text-[15px] sm:text-lg font-black text-slate-800 truncate" title={`Rp ${formatRibuanHTML(totalOmsetToko)}`}>Rp {formatRibuanHTML(totalOmsetToko)}</h2>
              </div>
              <div className="bg-white p-3 rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">Modal Asli</p>
                <h2 className="text-[15px] sm:text-lg font-black text-red-500 truncate">Rp {formatRibuanHTML(totalModalAsliToko)}</h2>
              </div>
              <div className="bg-amber-50/50 p-3 rounded-2xl shadow-sm border border-amber-200 overflow-hidden">
                <p className="text-[9px] font-bold text-amber-600 uppercase tracking-widest mb-1">Laba Up</p>
                <h2 className="text-[15px] sm:text-lg font-black text-amber-600 truncate">Rp {formatRibuanHTML(totalLabaUpToko)}</h2>
              </div>
              <div className="bg-red-50/50 p-3 rounded-2xl shadow-sm border border-red-200 overflow-hidden">
                <p className="text-[9px] font-bold text-red-600 uppercase tracking-widest mb-1">Pengeluaran Toko</p>
                <h2 className="text-[15px] sm:text-lg font-black text-red-600 truncate">-Rp {formatRibuanHTML(totalPengeluaranToko)}</h2>
              </div>
              <div className="bg-blue-50/50 p-3 rounded-2xl shadow-sm border border-blue-200 overflow-hidden">
                <p className="text-[9px] font-bold text-blue-600 uppercase tracking-widest mb-1">Sisa Kas Toko</p>
                <h2 className="text-[15px] sm:text-lg font-black text-blue-700 truncate">Rp {formatRibuanHTML(totalLabaUpToko - totalPengeluaranToko)}</h2>
              </div>
              <div className="bg-emerald-50/50 p-3 rounded-2xl shadow-sm border border-emerald-200 overflow-hidden">
                <p className="text-[9px] font-bold text-emerald-600 uppercase tracking-widest mb-1">Hak Inv. (40%)</p>
                <h2 className="text-[15px] sm:text-lg font-black text-emerald-600 truncate">Rp {formatRibuanHTML(totalHakInvestor)}</h2>
              </div>
              <div className="bg-indigo-50/80 p-3 rounded-2xl shadow-sm border-2 border-indigo-300 transform lg:scale-105 flex flex-col justify-between overflow-hidden">
                <div>
                  <p className="text-[9px] font-bold text-indigo-700 uppercase tracking-widest mb-1">Hak Owner (60%)</p>
                  <h2 className="text-[15px] sm:text-lg font-black text-indigo-700 truncate">Rp {formatRibuanHTML(hakOwner60Toko)}</h2>
                </div>
                <div className="mt-1 pt-1 border-t border-indigo-200/50 flex justify-between items-center text-[9px]">
                  <span className="text-indigo-600">Ditarik:</span>
                  <span className="font-bold text-indigo-800 truncate w-14 text-right">Rp {formatRibuanHTML(totalLabaDitarikToko)}</span>
                </div>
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
                    {isInvestor ? (
                      <tr>
                        <th className="p-3 bg-white">Waktu & Kasir</th>
                        <th className="p-3 bg-white">Pelanggan</th>
                        <th className="p-3 bg-white text-right">Omset</th>
                        <th className="p-3 bg-white text-right text-red-500">Modal</th>
                        <th className="p-3 bg-white text-right text-blue-600">Laba Bersih</th>
                        <th className="p-3 bg-white text-right text-emerald-600">Hak Anda (40%)</th>
                      </tr>
                    ) : (
                      <tr>
                        <th className="p-3 bg-white">Waktu</th>
                        <th className="p-3 bg-white">Kasir</th>
                        <th className="p-3 bg-white text-right">Omset</th>
                        <th className="p-3 bg-white text-right text-red-500">Modal</th>
                        <th className="p-3 bg-white text-right text-blue-600">L. Kotor</th>
                        <th className="p-3 bg-white text-right text-amber-600">L. Up</th>
                        <th className="p-3 bg-white text-right text-emerald-600">Dsr Bagi Hasil</th>
                      </tr>
                    )}
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {loading ? (
                      <tr><td colSpan="7" className="p-8 text-center text-slate-400 font-bold">Memuat...</td></tr>
                    ) : dataTabelTampil.length === 0 ? (
                      <tr><td colSpan="7" className="p-8 text-center text-slate-400 font-bold">Tidak ada transaksi.</td></tr>
                    ) : (
                      dataTabelTampil.map(trx => {
                        const trxModalAsli = getModalAkurat(trx)
                        const trxUp = Number(trx.dana_operasional) || 0
                        const trxModalInvestor = trxModalAsli + trxUp
                        const trxLabaBersihInvestor = (Number(trx.omset) || 0) - trxModalInvestor
                        const trxHakInvestor = trxLabaBersihInvestor > 0 ? trxLabaBersihInvestor * 0.4 : 0
                        const trxLabaKotor = (Number(trx.omset) || 0) - trxModalAsli

                        return (
                          <tr key={trx.id} onClick={() => handleRowClick(trx)} className={`transition-colors text-xs cursor-pointer group ${trx.is_rekapan_shift ? 'bg-slate-50 opacity-80' : 'hover:bg-indigo-50 bg-white'}`}>
                            {isInvestor ? (
                              <>
                                <td className="p-3">
                                  <p className="font-bold text-slate-700">{new Date(trx.tanggal).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })} <span className="font-normal text-slate-400">| {new Date(trx.tanggal).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span></p>
                                  <p className="text-[9px] text-indigo-500 mt-0.5">{trx.petugas || 'Kasir'}</p>
                                </td>
                                <td className="p-3 font-medium text-slate-600">{trx.pelanggan || 'Umum'}</td>
                                <td className="p-3 text-right font-black text-slate-800">Rp {formatRibuanHTML(trx.omset)}</td>
                                <td className="p-3 text-right font-medium text-red-500">Rp {formatRibuanHTML(trxModalInvestor)}</td>
                                <td className="p-3 text-right font-bold text-blue-600">Rp {formatRibuanHTML(trxLabaBersihInvestor)}</td>
                                <td className="p-3 text-right font-black text-emerald-600">Rp {formatRibuanHTML(trxHakInvestor)}</td>
                              </>
                            ) : (
                              <>
                                <td className="p-3">
                                  <p className="font-bold text-slate-700 group-hover:text-indigo-700 flex items-center gap-1">
                                    {new Date(trx.tanggal).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })}
                                    {trx.is_rekapan_shift && <span className="bg-emerald-100 text-emerald-700 px-1 py-0.5 rounded text-[8px] border border-emerald-300">Direkap</span>}
                                  </p>
                                  <p className="text-[9px] text-slate-400">{new Date(trx.tanggal).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</p>
                                </td>
                                <td className="p-3 font-medium text-slate-600">{trx.petugas || 'Kasir'}</td>
                                <td className="p-3 text-right font-black text-slate-800">Rp {formatRibuanHTML(trx.omset)}</td>
                                <td className="p-3 text-right font-medium text-red-500">Rp {formatRibuanHTML(trxModalAsli)}</td>
                                <td className="p-3 text-right font-bold text-blue-600">Rp {formatRibuanHTML(trxLabaKotor)}</td>
                                <td className="p-3 text-right font-bold text-amber-600">Rp {formatRibuanHTML(trx.dana_operasional)}</td>
                                <td className="p-3 text-right font-black text-emerald-600">Rp {formatRibuanHTML(trx.laba_bersih)}</td>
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
                          <span className="block text-[9px] text-emerald-600">Sisa Laci (Ditinggal)</span>
                          <span className="font-black text-emerald-700">Rp {formatRibuanHTML(shift.sisa_di_laci)}</span>
                        </div>
                      </div>
                      <div className="flex justify-between text-xs mb-1 pt-1 border-t border-slate-100">
                        <span className="text-slate-500">Uang Disetor (Tunai):</span>
                        <span className="font-black text-slate-800">Rp {formatRibuanHTML(shift.setoran_tunai)}</span>
                      </div>

                      {(shift.pengeluaran_laci || 0) > 0 && (
                        <div className="flex justify-between text-[10px] bg-rose-50 p-1 rounded mt-1 border border-rose-100">
                          <span className="text-rose-600 font-bold">Total Pengeluaran Toko:</span>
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

      {/* MODAL TARIK LABA OWNER */}
      {showModalLaba && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in duration-200 flex flex-col max-h-[90vh]">
            <div className="bg-amber-500 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg flex items-center gap-2"><span>💰</span> Penarikan Laba Owner</h3>
              <button onClick={() => setShowModalLaba(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold text-sm">X</button>
            </div>

            <div className="flex flex-col md:flex-row flex-1 overflow-hidden">
              <div className="p-5 md:p-6 border-b md:border-b-0 md:border-r border-slate-200 w-full md:w-1/2 flex flex-col gap-3 md:gap-4 overflow-y-auto">
                <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl">
                  <p className="text-[10px] font-bold text-amber-700 uppercase mb-1">Maksimal Bisa Ditarik (Hak Owner 60%)</p>
                  <h3 className="text-xl sm:text-2xl font-black text-amber-600 truncate" title={`Rp ${formatRibuanHTML(maxBisaDitarik)}`}>
                    Rp {formatRibuanHTML(maxBisaDitarik)}
                  </h3>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Nominal Ditarik (Rp)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={formLaba.nominal}
                    onChange={e => setFormLaba({ ...formLaba, nominal: formatRibuanInput(e.target.value) })}
                    placeholder="Contoh: 1.000.000"
                    className="w-full bg-slate-50 border border-slate-300 p-3 rounded-xl font-black text-xl sm:text-2xl text-slate-800 outline-none focus:border-amber-500 shadow-inner"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Keterangan / Keperluan</label>
                  <input
                    type="text"
                    value={formLaba.keterangan}
                    onChange={e => setFormLaba({ ...formLaba, keterangan: e.target.value })}
                    placeholder="Misal: Prive, Tabungan, dll..."
                    className="w-full bg-slate-50 border border-slate-300 p-3 rounded-xl font-bold text-sm outline-none focus:border-amber-500"
                  />
                </div>
                <button
                  onClick={prosesTarikLaba}
                  className="w-full bg-amber-500 hover:bg-amber-600 text-white font-bold py-3.5 rounded-xl shadow-md transition-colors text-sm sm:text-base mt-auto shrink-0"
                >
                  Simpan Penarikan ✅
                </button>
              </div>

              <div className="p-0 bg-slate-50 w-full md:w-1/2 flex flex-col min-h-[250px] md:min-h-0">
                <div className="p-3 sm:p-4 border-b border-slate-200 bg-white shrink-0">
                  <h4 className="font-bold text-slate-700 text-sm">Riwayat Penarikan</h4>
                </div>
                <div className="p-3 sm:p-4 flex-1 overflow-y-auto space-y-3">
                  {tarikanLabaTampil.length === 0 ? (
                    <p className="text-center text-slate-400 font-bold py-10 text-xs">Belum ada riwayat penarikan laba pada periode ini.</p>
                  ) : (
                    tarikanLabaTampil.map(item => (
                      <div key={item.id} className="bg-white p-3 rounded-xl border border-slate-200 shadow-sm hover:border-amber-300 transition-colors">
                        <div className="flex justify-between items-start mb-1 gap-2">
                          <div className="flex-1">
                            <h5 className="font-bold text-slate-800 text-sm leading-snug">{item.keterangan}</h5>
                          </div>
                          <span className="font-black text-rose-600 text-sm whitespace-nowrap">-Rp {formatRibuanHTML(item.nominal)}</span>
                        </div>
                        <div className="flex justify-between items-center mt-2 border-t border-slate-50 pt-2">
                          <p className="text-[9px] font-bold text-slate-400">{new Date(item.tanggal).toLocaleString('id-ID')}</p>
                          <button
                            onClick={() => {
                              Swal.fire({
                                title: 'Batalkan Penarikan?',
                                text: 'Data riwayat ini akan dihapus dan saldo kembali utuh.',
                                icon: 'warning',
                                showCancelButton: true,
                                confirmButtonColor: '#ef4444',
                                confirmButtonText: 'Ya, Hapus!'
                              }).then(async (result) => {
                                if (result.isConfirmed) {
                                  await deleteDoc(doc(db, 'tarikan_laba', item.id))
                                  rekamAktivitas('Batal Tarik Laba', `Owner membatalkan penarikan laba Rp ${item.nominal.toLocaleString('id-ID')} (${item.keterangan})`)
                                  Swal.fire('Dihapus!', '', 'success')
                                }
                              })
                            }}
                            className="text-[10px] bg-red-50 text-red-600 font-bold px-3 py-1.5 rounded-lg hover:bg-red-100 border border-red-100"
                          >
                            Batal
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

      {/* MODAL DETAIL TRANSAKSI */}
      {showModalTrx && selectedTrx && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in duration-200 flex flex-col max-h-[90vh]">
            <div className="bg-slate-800 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg leading-none">Rincian Transaksi</h3>
              <button onClick={() => setShowModalTrx(false)} className="bg-white/10 hover:bg-white/20 rounded-full w-8 h-8 font-bold text-sm flex items-center justify-center">X</button>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto bg-slate-50 space-y-4">
              <div className="text-center border-b border-slate-200 pb-4">
                <h2 className="text-lg sm:text-xl font-black text-slate-800 mb-1">{selectedTrx.pelanggan || 'Pelanggan Umum'}</h2>
                <p className="text-[10px] font-bold text-slate-500">{new Date(selectedTrx.tanggal).toLocaleString('id-ID')}</p>
                <div className="mt-2 flex justify-center gap-2">
                  <span className="bg-slate-200 text-slate-700 text-[10px] font-bold px-2 py-1 rounded border border-slate-300">Kasir: {selectedTrx.petugas || 'Kasir'}</span>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">📦 Rincian Produk:</p>
                {selectedTrx.items?.map((item, idx) => {
                  const hJual = Number(item.jual) || 0
                  let hModalAsli = Number(item.modal) || 0
                  if (hModalAsli === 0) {
                    const prodMatched = produkList.find(p => p.nama === item.nama)
                    if (prodMatched) hModalAsli = Number(prodMatched.modal) || 0
                  }
                  const isPromoBonus = hJual < hModalAsli
                  const itemUp = Number(item.up) || 0
                  const hModalTampil = isInvestor ? (hModalAsli + itemUp) : hModalAsli

                  return (
                    <div key={idx} className={`p-3 rounded-xl border ${isPromoBonus ? 'bg-rose-50 border-rose-200' : 'bg-white border-slate-200'} shadow-sm`}>
                      <div className="flex justify-between items-start mb-2 border-b border-slate-100 pb-2">
                        <h4 className="font-bold text-slate-800 text-xs">{item.nama}</h4>
                        {isPromoBonus && <span className="bg-rose-500 text-white text-[9px] font-black px-1.5 py-0.5 rounded shadow-sm">🎁 BONUS/DISKON</span>}
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[10px] font-bold">
                        <div className="text-slate-600 bg-slate-100 px-2 py-1.5 rounded text-center">Qty: {String(item.qty).replace('.', ',')}</div>
                        <div className="text-red-600 bg-red-50 px-2 py-1.5 rounded text-center truncate">Modal: Rp {formatRibuanHTML(hModalTampil)}</div>
                        <div className="text-emerald-600 bg-emerald-50 px-2 py-1.5 rounded text-center truncate">Jual: Rp {formatRibuanHTML(hJual)}</div>
                      </div>
                    </div>
                  )
                })}
                {(!selectedTrx.items || selectedTrx.items.length === 0) && (
                  <p className="text-xs font-bold text-slate-400 text-center py-4">Rincian item tidak tersedia.</p>
                )}
              </div>

              <div className="border-t border-slate-200 pt-3 space-y-2">
                <div className="flex justify-between text-xs font-bold mb-1">
                  <span className="text-slate-500">Total Omset</span>
                  <span className="text-slate-800 text-sm">Rp {formatRibuanHTML(selectedTrx.omset)}</span>
                </div>

                <div className="bg-slate-100 p-2 rounded-lg border border-slate-200 mt-2 space-y-1">
                  {selectedTrx.metode === 'Campuran' ? (
                    <>
                      <div className="flex justify-between text-[10px] font-bold text-slate-600">
                        <span>Tunai:</span>
                        <span>Rp {(selectedTrx.omset_tunai || 0).toLocaleString('id-ID')}</span>
                      </div>
                      <div className="flex justify-between text-[10px] font-bold text-indigo-600">
                        <span>{selectedTrx.metode_non_tunai || 'Non-Tunai'}:</span>
                        <span>Rp {(selectedTrx.omset_non_tunai || selectedTrx.omset_qris || selectedTrx.omset_transfer || 0).toLocaleString('id-ID')}</span>
                      </div>
                    </>
                  ) : (
                    <div className="flex justify-between text-[10px] font-bold text-slate-600">
                      <span>Metode Pembayaran:</span>
                      <span className="text-indigo-600">{selectedTrx.metode || 'Tunai'}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="p-4 bg-white border-t border-slate-200 shrink-0 flex gap-2">
              <button
                onClick={() => cetakStrukUlang(selectedTrx)}
                className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl transition-colors text-xs shadow-md flex justify-center items-center gap-1"
              >
                🖨️ Cetak Struk
              </button>

              {isOwner ? (
                <button
                  onClick={() => hapusTransaksiSederhana(selectedTrx)}
                  className="flex-1 bg-red-50 hover:bg-red-100 text-red-600 font-bold py-3 rounded-xl transition-colors text-xs flex justify-center items-center gap-1 border border-red-200"
                >
                  🗑️ Hapus & Pulihkan
                </button>
              ) : (
                <button
                  onClick={() => setShowModalTrx(false)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold py-3 rounded-xl transition-colors text-xs"
                >
                  Tutup Rincian
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL PERINGKAT PRODUK TOKO */}
      {showModalPeringkat && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-3 sm:p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in duration-200 flex flex-col h-[88vh]">
            <div className="bg-slate-900 p-4 flex justify-between items-center text-white shrink-0">
              <div>
                <h3 className="font-black text-base sm:text-lg flex items-center gap-2">
                  <span>🏆</span> Peringkat Produk Toko
                </h3>
                <p className="text-[10px] font-bold text-slate-300 mt-0.5">
                  Periode: {filterWaktu === 'Pilih Tanggal' ? `${startDate || '...'} s/d ${endDate || '...'}` : filterWaktu}
                </p>
              </div>
              <button
                onClick={() => setShowModalPeringkat(false)}
                className="bg-white/10 hover:bg-white/20 rounded-full w-8 h-8 font-bold text-sm flex items-center justify-center"
              >
                X
              </button>
            </div>

            <div className="p-3 sm:p-4 bg-slate-50 border-b border-slate-200 space-y-3 shrink-0">
              <div className="grid grid-cols-3 gap-1.5 bg-slate-200/70 p-1 rounded-xl">
                {[
                  { id: 'Bibit', label: '💧 Bibit (ml)' },
                  { id: 'Botol', label: '🧪 Botol (pcs)' },
                  { id: 'Semua', label: '📦 Semua' }
                ].map(kat => (
                  <button
                    key={kat.id}
                    onClick={() => setKategoriPeringkat(kat.id)}
                    className={`py-2 rounded-lg text-xs font-black transition-all ${
                      kategoriPeringkat === kat.id
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-800'
                    }`}
                  >
                    {kat.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-white p-2 rounded-xl border border-slate-200">
                  <p className="text-[9px] font-bold text-slate-400 uppercase">Total Produk</p>
                  <p className="text-sm font-black text-slate-800">{dataPeringkatToko.totalProduk}</p>
                </div>
                <div className="bg-emerald-50 p-2 rounded-xl border border-emerald-200">
                  <p className="text-[9px] font-bold text-emerald-600 uppercase">Terjual</p>
                  <p className="text-sm font-black text-emerald-700">{dataPeringkatToko.jumlahLaku}</p>
                </div>
                <div className="bg-rose-50 p-2 rounded-xl border border-rose-200">
                  <p className="text-[9px] font-bold text-rose-600 uppercase">Stok Kosong</p>
                  <p className="text-sm font-black text-rose-600">{dataPeringkatToko.jumlahStokKosong}</p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={cariPeringkat}
                  onChange={e => setCariPeringkat(e.target.value)}
                  placeholder="🔍 Cari nama parfum / botol..."
                  className="flex-1 bg-white border border-slate-200 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 outline-none focus:border-indigo-500"
                />
                <div className="flex gap-1.5">
                  {[
                    { id: 'terlaris', label: '🔥 Paling Laku' },
                    { id: 'terendah', label: '📉 Sedikit' },
                    { id: 'stok_kosong', label: '📦 Stok Kosong' }
                  ].map(mode => (
                    <button
                      key={mode.id}
                      onClick={() => setUrutanPeringkat(mode.id)}
                      className={`flex-1 sm:flex-none px-2.5 py-2 rounded-xl text-[10px] sm:text-xs font-bold border transition-all whitespace-nowrap ${
                        urutanPeringkat === mode.id
                          ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2 bg-slate-50/40">
              {dataPeringkatToko.hasil.length === 0 ? (
                <div className="text-center py-12 text-slate-400 font-bold text-xs border-2 border-dashed border-slate-200 rounded-2xl bg-white">
                  {urutanPeringkat === 'stok_kosong'
                    ? 'Semua produk masih memiliki stok di toko.'
                    : 'Belum ada produk terjual yang cocok dengan filter ini.'}
                </div>
              ) : (
                dataPeringkatToko.hasil.map((item, idx) => {
                  const satuan = item.kategori === 'Botol' ? 'pcs' : 'ml'
                  const qtyRapi = Number(item.qtyTerjual.toFixed(2)).toLocaleString('id-ID')
                  const stokRapi = Number(item.stok_toko.toFixed(2)).toLocaleString('id-ID')
                  const isModeStokKosong = urutanPeringkat === 'stok_kosong'
                  const isTop3 = urutanPeringkat === 'terlaris' && idx < 3

                  let badgeRank = `#${idx + 1}`
                  let badgeStyle = 'bg-slate-100 text-slate-600 border-slate-200'
                  if (isModeStokKosong) {
                    badgeRank = '0'
                    badgeStyle = 'bg-rose-100 text-rose-600 border-rose-200'
                  } else if (isTop3) {
                    badgeRank = idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'
                    badgeStyle = 'bg-amber-50 text-amber-700 border-amber-200 text-base'
                  } else if (urutanPeringkat === 'terendah') {
                    badgeStyle = 'bg-amber-50 text-amber-700 border-amber-200'
                  }

                  return (
                    <div
                      key={item.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-3 shadow-sm ${
                        isModeStokKosong ? 'bg-rose-50/40 border-rose-100' : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className={`w-9 h-9 rounded-xl border font-black text-xs flex items-center justify-center shrink-0 ${badgeStyle}`}>
                          {badgeRank}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <h4 className="font-extrabold text-slate-800 text-xs sm:text-sm truncate">
                              {item.nama}
                            </h4>
                            {item.terhapus && (
                              <span className="text-[8px] font-bold bg-slate-200 text-slate-500 px-1.5 py-0.5 rounded shrink-0">
                                Arsip
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-bold text-slate-500 mt-0.5">
                            <span className={item.kategori === 'Botol' ? 'text-blue-600' : 'text-amber-600'}>
                              {item.kategori}
                            </span>
                            {item.jenis && <span>• {item.jenis}</span>}
                            <span>
                              • Stok Toko:{' '}
                              <b className={item.stok_toko <= 10 ? 'text-red-500' : 'text-slate-700'}>
                                {stokRapi} {satuan}
                              </b>
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        {isModeStokKosong ? (
                          <>
                            <p className="text-xs sm:text-sm font-black text-rose-600">Stok Habis</p>
                            <p className="text-[10px] font-bold text-slate-500">
                              {item.qtyTerjual > 0
                                ? `Terjual ${qtyRapi} ${satuan} (${item.jumlahTrx}x)`
                                : 'Belum terjual'}
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="text-sm sm:text-base font-black text-indigo-700">
                              {qtyRapi} <span className="text-[10px] font-bold">{satuan}</span>
                            </p>
                            <p className="text-[10px] font-bold text-slate-500">
                              Rp {formatRibuanHTML(item.omset)} • {item.jumlahTrx}x
                            </p>
                          </>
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
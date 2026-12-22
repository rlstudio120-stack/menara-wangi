import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'
import * as XLSX from 'xlsx'

function Gudang() {
  const navigate = useNavigate()
  const [produkGudang, setProdukGudang] = useState([])

  const userRole = localStorage.getItem('userRole') || 'Kasir'
  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'
  const isAdmin = userRole === 'Admin'

  const [kategoriAktif, setKategoriAktif] = useState('Semua')
  const [pencarian, setPencarian] = useState('')
  const [viewMode, setViewMode] = useState('list')

  const fileInputRef = useRef(null)

  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState('')
  const [activeItem, setActiveItem] = useState(null)
  const [inputAngka, setInputAngka] = useState('')

  const [formBaru, setFormBaru] = useState({
    nama: '',
    kategori: 'Bibit',
    jenis: '',
    pabrik: '',
    modal: '',
    jual: '',
    harga_lusinan: '',
    harga_grosir_50: '',
    harga_grosir_250: '',
    harga_segel_500: '',
    harga_botol_lusin: '',
    harga_botol_dus: '',
    isi_per_dus: '',
    stok_gudang: '',
    stok_toko: '',
    gambar: ''
  })

  const [selectedProductId, setSelectedProductId] = useState('')
  const [pencarianRestock, setPencarianRestock] = useState('')
  const [showDropdownRestock, setShowDropdownRestock] = useState(false)

  const rekamAktivitas = async (aksi, detail) => {
    try {
      await addDoc(collection(db, 'log_aktivitas'), {
        waktu: new Date().toISOString(),
        user: localStorage.getItem('userNama') || 'Admin',
        aksi,
        detail
      })
    } catch (error) {
      console.error('Gagal merekam CCTV:', error)
    }
  }

  useEffect(() => {
    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      const dataDariAwan = snapshot.docs.map(docSnap => {
        const data = docSnap.data()
        return {
          id: docSnap.id,
          ...data,
          stok_gudang: data.stok_gudang ?? data.stok ?? 0,
          stok_toko: data.stok_toko ?? 0
        }
      })
      setProdukGudang(dataDariAwan)
    })

    return () => unsubProduk()
  }, [])

  if (!isOwner && !isAdmin) {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-slate-100 font-sans p-4">
        <div className="bg-white p-8 rounded-[32px] shadow-2xl text-center max-w-sm w-full border border-red-100">
          <div className="text-5xl mb-5 mx-auto">⛔</div>
          <h1 className="text-xl font-black text-slate-800 mb-2">Akses Terlarang!</h1>
          <p className="text-xs font-bold text-slate-500 mb-8">Maaf, halaman ini khusus Owner & Admin.</p>
          <button onClick={() => navigate('/dashboard')} className="bg-slate-900 text-white font-bold py-3.5 px-6 rounded-xl w-full">Kembali</button>
        </div>
      </div>
    )
  }

  const formatRibuan = (angka) => {
    if (angka === null || angka === undefined || angka === '') return ''
    let str = angka.toString()
    if (typeof angka === 'number') str = str.replace('.', ',')
    str = str.replace(/\./g, '').replace(/[^\d,]/g, '')

    const parts = str.split(',')
    let bulat = parts[0]
    const desimal = parts[1]

    if (bulat) {
      bulat = parseInt(bulat, 10).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')
    } else if (str.startsWith(',')) {
      bulat = '0'
    }

    if (parts.length > 1) return `${bulat},${desimal}`
    return bulat
  }

  const parseRibuan = (angkaString) => {
    if (!angkaString) return 0
    const raw = angkaString.toString().replace(/\./g, '').replace(',', '.')
    return parseFloat(raw) || 0
  }

  const formatRupiah = (angka) => Math.round(angka || 0).toLocaleString('id-ID')

  const handleImageUpload = (e) => {
    const file = e.target.files[0]
    if (!file) return
    const reader = new FileReader()
    reader.readAsDataURL(file)
    reader.onload = (event) => {
      const img = new Image()
      img.src = event.target.result
      img.onload = () => {
        const canvas = document.createElement('canvas')
        const MAX_WIDTH = 600
        const MAX_HEIGHT = 600
        let width = img.width
        let height = img.height

        if (width > height) {
          if (width > MAX_WIDTH) { height *= MAX_WIDTH / width; width = MAX_WIDTH }
        } else {
          if (height > MAX_HEIGHT) { width *= MAX_HEIGHT / height; height = MAX_HEIGHT }
        }

        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        ctx.drawImage(img, 0, 0, width, height)

        const compressedBase64 = canvas.toDataURL('image/jpeg', 0.6)
        setFormBaru(prev => ({ ...prev, gambar: compressedBase64 }))
      }
    }
  }

  const bukaModalTransfer = (item) => {
    setActiveItem(item)
    setModalType('transfer')
    setInputAngka('')
    setShowModal(true)
  }

  const bukaModalRestock = (jenis) => {
    if (!isOwner) return
    setActiveItem(null)
    setModalType(jenis)
    setFormBaru({
      nama: '',
      kategori: 'Bibit',
      jenis: '',
      pabrik: '',
      modal: '',
      jual: '',
      harga_lusinan: '',
      harga_grosir_50: '',
      harga_grosir_250: '',
      harga_segel_500: '',
      harga_botol_lusin: '',
      harga_botol_dus: '',
      isi_per_dus: '',
      stok_gudang: '',
      stok_toko: '',
      gambar: ''
    })
    setSelectedProductId('')
    setPencarianRestock('')
    setShowDropdownRestock(false)
    setInputAngka('')
    setShowModal(true)
  }

  const bukaModalEdit = (item) => {
    if (!isOwner) return
    setActiveItem(item)
    setModalType('edit')
    setFormBaru({
      nama: item.nama,
      kategori: ['Bibit', 'Botol', 'Campuran'].includes(item.kategori) ? item.kategori : 'Bibit',
      jenis: item.jenis || '',
      pabrik: item.pabrik || '',
      modal: formatRibuan(item.modal),
      jual: formatRibuan(item.jual),
      harga_lusinan: item.harga_lusinan ? formatRibuan(item.harga_lusinan) : '',
      harga_grosir_50: item.harga_grosir_50 ? formatRibuan(item.harga_grosir_50) : '',
      harga_grosir_250: item.harga_grosir_250 ? formatRibuan(item.harga_grosir_250) : '',
      harga_segel_500: item.harga_segel_500 ? formatRibuan(item.harga_segel_500) : '',
      harga_botol_lusin: item.harga_botol_lusin ? formatRibuan(item.harga_botol_lusin) : '',
      harga_botol_dus: item.harga_botol_dus ? formatRibuan(item.harga_botol_dus) : '',
      isi_per_dus: item.isi_per_dus ? formatRibuan(item.isi_per_dus) : '',
      stok_gudang: formatRibuan(item.stok_gudang),
      stok_toko: formatRibuan(item.stok_toko),
      gambar: item.gambar || ''
    })
    setShowModal(true)
  }

  const buildPayloadHargaGrosir = () => {
    if (formBaru.kategori === 'Bibit') {
      return {
        pabrik: formBaru.pabrik.trim(),
        harga_lusinan: parseRibuan(formBaru.harga_lusinan),
        harga_grosir_50: parseRibuan(formBaru.harga_grosir_50),
        harga_grosir_250: parseRibuan(formBaru.harga_grosir_250),
        harga_segel_500: parseRibuan(formBaru.harga_segel_500),
        harga_botol_lusin: 0,
        harga_botol_dus: 0,
        isi_per_dus: 0
      }
    }
    if (formBaru.kategori === 'Botol') {
      return {
        pabrik: '',
        harga_lusinan: 0,
        harga_grosir_50: 0,
        harga_grosir_250: 0,
        harga_segel_500: 0,
        harga_botol_lusin: parseRibuan(formBaru.harga_botol_lusin),
        harga_botol_dus: parseRibuan(formBaru.harga_botol_dus),
        isi_per_dus: parseRibuan(formBaru.isi_per_dus)
      }
    }
    return {
      pabrik: '',
      harga_lusinan: 0,
      harga_grosir_50: 0,
      harga_grosir_250: 0,
      harga_segel_500: 0,
      harga_botol_lusin: 0,
      harga_botol_dus: 0,
      isi_per_dus: 0
    }
  }

  const handleProsesRestockBaru = async () => {
    if (!isOwner) return
    if (!formBaru.nama || formBaru.modal === '' || formBaru.jual === '' || formBaru.stok_gudang === '') {
      return Swal.fire('Error', 'Nama, Modal, Jual, dan Stok wajib diisi! (Isi 0 jika gratis)', 'error')
    }
    if (formBaru.kategori === 'Botol' && parseRibuan(formBaru.harga_botol_dus) > 0 && parseRibuan(formBaru.isi_per_dus) <= 0) {
      return Swal.fire('Error', 'Isi per Dus (pcs) wajib diisi jika Harga per Dus diisi!', 'error')
    }
    try {
      await addDoc(collection(db, 'produk'), {
        nama: formBaru.nama,
        kategori: formBaru.kategori,
        jenis: formBaru.jenis,
        modal: parseRibuan(formBaru.modal),
        jual: parseRibuan(formBaru.jual),
        ...buildPayloadHargaGrosir(),
        stok_gudang: parseRibuan(formBaru.stok_gudang),
        stok_toko: 0,
        gambar: formBaru.gambar
      })
      rekamAktivitas('Input Gudang', `Menambahkan barang baru: ${formBaru.nama}`)
      Swal.fire('Berhasil!', 'Barang ditambahkan.', 'success')
      setShowModal(false)
    } catch (error) {
      Swal.fire('Gagal', error.message, 'error')
    }
  }

  const handleProsesRestockLama = async () => {
    if (!isOwner) return
    const qtyTambah = parseRibuan(inputAngka)
    if (!selectedProductId || qtyTambah <= 0) {
      return Swal.fire('Error', 'Pilih barang dan masukkan jumlah!', 'error')
    }
    try {
      const barangLama = produkGudang.find(p => p.id === selectedProductId)
      await updateDoc(doc(db, 'produk', selectedProductId), {
        stok_gudang: barangLama.stok_gudang + qtyTambah
      })
      rekamAktivitas('Restock Gudang', `Menambah stok ${barangLama.nama} sebanyak ${qtyTambah}`)
      Swal.fire('Berhasil', `Stok gudang bertambah ${qtyTambah}.`, 'success')
      setShowModal(false)
    } catch (error) {
      Swal.fire('Gagal', error.message, 'error')
    }
  }

  const handleProsesTransfer = async () => {
    const qty = parseRibuan(inputAngka)
    if (!qty || qty <= 0) return Swal.fire('Error', 'Masukkan jumlah yang benar!', 'error')
    if (qty > activeItem.stok_gudang) return Swal.fire('Error', 'Stok Gudang tidak mencukupi!', 'error')

    try {
      const produkRef = doc(db, 'produk', activeItem.id)
      await updateDoc(produkRef, {
        stok_gudang: activeItem.stok_gudang - qty,
        stok_toko: activeItem.stok_toko + qty
      })
      rekamAktivitas('Transfer Stok', `Mengirim ${qty} ${activeItem.nama} dari Gudang ke Etalase Toko`)
      Swal.fire('Berhasil', `Terkirim ${qty} item ke Toko.`, 'success')
      setShowModal(false)
    } catch (error) {
      Swal.fire('Gagal', error.message, 'error')
    }
  }

  const handleProsesEdit = async () => {
    if (!isOwner) return
    if (!formBaru.nama || formBaru.modal === '' || formBaru.jual === '') {
      return Swal.fire('Error', 'Nama, Modal, dan Jual tidak boleh kosong! (Isi 0 jika gratis)', 'error')
    }
    if (formBaru.kategori === 'Botol' && parseRibuan(formBaru.harga_botol_dus) > 0 && parseRibuan(formBaru.isi_per_dus) <= 0) {
      return Swal.fire('Error', 'Isi per Dus (pcs) wajib diisi jika Harga per Dus diisi!', 'error')
    }
    try {
      await updateDoc(doc(db, 'produk', activeItem.id), {
        nama: formBaru.nama,
        kategori: formBaru.kategori,
        jenis: formBaru.jenis,
        modal: parseRibuan(formBaru.modal),
        jual: parseRibuan(formBaru.jual),
        ...buildPayloadHargaGrosir(),
        stok_gudang: parseRibuan(formBaru.stok_gudang),
        stok_toko: parseRibuan(formBaru.stok_toko),
        gambar: formBaru.gambar
      })
      rekamAktivitas('Edit Gudang', `Mengubah profil/stok untuk barang: ${formBaru.nama}`)
      Swal.fire('Berhasil', 'Profil & Stok Barang diperbarui!', 'success')
      setShowModal(false)
    } catch (error) {
      Swal.fire('Gagal', error.message, 'error')
    }
  }

  const handleHapusBarang = () => {
    if (!isOwner) return
    Swal.fire({
      title: 'Hapus Permanen?',
      text: `Yakin menghapus ${activeItem.nama}?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      confirmButtonText: 'Ya, Hapus!'
    }).then(async (result) => {
      if (result.isConfirmed) {
        rekamAktivitas('Hapus Gudang', `Menghapus produk permanen: ${activeItem.nama}`)
        await deleteDoc(doc(db, 'produk', activeItem.id))
        setShowModal(false)
        Swal.fire('Terhapus', '', 'success')
      }
    })
  }

  const downloadTemplateExcel = () => {
    const dataTemplate = [
      {
        'Nama Barang': 'Parfum A',
        'Kategori (Bibit/Botol/Campuran)': 'Bibit',
        'Jenis / Varian': 'Unisex',
        'Pabrik / Perusahaan': 'Mane / Luzi',
        'Harga Modal': 1000,
        'Harga Jual': 2500,
        'Harga Lusinan (/ml)': 2200,
        'Harga 50ml-100ml (/ml)': 2000,
        'Harga 250ml Up (/ml)': 1800,
        'Harga Segel 500ml (/btl)': 800000,
        'Harga Lusin Botol (/12 pcs)': 0,
        'Harga Dus Botol (/dus)': 0,
        'Isi Botol per Dus (pcs)': 0,
        'Stok Gudang': 1000
      },
      {
        'Nama Barang': 'Botol 30ml',
        'Kategori (Bibit/Botol/Campuran)': 'Botol',
        'Jenis / Varian': 'Spray',
        'Pabrik / Perusahaan': '',
        'Harga Modal': 2000,
        'Harga Jual': 5000,
        'Harga Lusinan (/ml)': 0,
        'Harga 50ml-100ml (/ml)': 0,
        'Harga 250ml Up (/ml)': 0,
        'Harga Segel 500ml (/btl)': 0,
        'Harga Lusin Botol (/12 pcs)': 42000,
        'Harga Dus Botol (/dus)': 400000,
        'Isi Botol per Dus (pcs)': 120,
        'Stok Gudang': 200
      },
      {
        'Nama Barang': 'Absolute',
        'Kategori (Bibit/Botol/Campuran)': 'Campuran',
        'Jenis / Varian': 'Gratis',
        'Pabrik / Perusahaan': '',
        'Harga Modal': 100,
        'Harga Jual': 0,
        'Harga Lusinan (/ml)': 0,
        'Harga 50ml-100ml (/ml)': 0,
        'Harga 250ml Up (/ml)': 0,
        'Harga Segel 500ml (/btl)': 0,
        'Harga Lusin Botol (/12 pcs)': 0,
        'Harga Dus Botol (/dus)': 0,
        'Isi Botol per Dus (pcs)': 0,
        'Stok Gudang': 1000
      }
    ]
    const ws = XLSX.utils.json_to_sheet(dataTemplate)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Template Gudang')
    XLSX.writeFile(wb, 'Template_Gudang_Menara_Wangi.xlsx')
  }

  const handleUploadExcel = (e) => {
    if (!isOwner) return
    const file = e.target.files[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = async (event) => {
      try {
        const data = new Uint8Array(event.target.result)
        const workbook = XLSX.read(data, { type: 'array' })
        const sheetName = workbook.SheetNames[0]
        const worksheet = workbook.Sheets[sheetName]
        const json = XLSX.utils.sheet_to_json(worksheet)

        if (json.length === 0) return Swal.fire('Error', 'File Excel kosong!', 'error')

        Swal.fire({ title: 'Mengupload Data...', text: 'Mohon tunggu sebentar', allowOutsideClick: false, didOpen: () => Swal.showLoading() })

        const batch = writeBatch(db)
        let totalUpload = 0

        const parseExcelNum = (val) => parseFloat(String(val ?? 0).replace(',', '.')) || 0

        json.forEach(row => {
          const nama = row['Nama Barang'] || row['Nama']
          const kategoriRaw = row['Kategori (Bibit/Botol/Campuran)'] || row['Kategori (Bibit/Botol)'] || row['Kategori']
          const jenisRaw = row['Jenis / Varian'] || row['Jenis'] || ''
          const pabrikRaw = row['Pabrik / Perusahaan'] || row['Pabrik'] || row['Perusahaan'] || ''

          const modal = parseExcelNum(row['Harga Modal'])
          const jual = parseExcelNum(row['Harga Jual'])
          const isBibit = kategoriRaw === 'Bibit'

          const harga_lusinan = isBibit ? parseExcelNum(row['Harga Lusinan (/ml)']) : 0
          const harga_grosir_50 = isBibit ? parseExcelNum(row['Harga 50ml-100ml (/ml)'] ?? row['Harga 50g-100g (/ml)']) : 0
          const harga_grosir_250 = isBibit ? parseExcelNum(row['Harga 250ml Up (/ml)'] ?? row['Harga 250g Up (/ml)']) : 0
          const harga_segel_500 = isBibit ? parseExcelNum(row['Harga Segel 500ml (/btl)'] ?? row['Harga Segel 500g (/btl)']) : 0
          const isBotol = kategoriRaw === 'Botol'
          const harga_botol_lusin = isBotol ? parseExcelNum(row['Harga Lusin Botol (/12 pcs)']) : 0
          const harga_botol_dus = isBotol ? parseExcelNum(row['Harga Dus Botol (/dus)']) : 0
          const isi_per_dus = isBotol ? parseExcelNum(row['Isi Botol per Dus (pcs)']) : 0

          const stokRaw = row['Stok Gudang'] !== undefined ? row['Stok Gudang'] : (row['Stok'] !== undefined ? row['Stok'] : 0)
          const stok = parseExcelNum(stokRaw)

          if (nama && (kategoriRaw === 'Bibit' || kategoriRaw === 'Botol' || kategoriRaw === 'Campuran')) {
            const docRef = doc(collection(db, 'produk'))
            batch.set(docRef, {
              nama: String(nama),
              kategori: String(kategoriRaw),
              jenis: String(jenisRaw),
              pabrik: isBibit ? String(pabrikRaw).trim() : '',
              modal,
              jual,
              harga_lusinan,
              harga_grosir_50,
              harga_grosir_250,
              harga_segel_500,
              harga_botol_lusin,
              harga_botol_dus,
              isi_per_dus,
              stok_gudang: stok,
              stok_toko: 0,
              gambar: ''
            })
            totalUpload++
          }
        })

        if (totalUpload > 0) {
          await batch.commit()
          rekamAktivitas('Upload Excel', `Mengunggah ${totalUpload} barang baru secara massal`)
          Swal.fire('Berhasil!', `${totalUpload} Barang berhasil ditambahkan dari Excel.`, 'success')
        } else {
          Swal.fire('Error', 'Format tabel Excel tidak sesuai template, atau tidak ada data Bibit/Botol/Campuran yang valid.', 'error')
        }
      } catch (error) {
        console.error(error)
        Swal.fire('Gagal', 'Terjadi kesalahan saat membaca file Excel.', 'error')
      }

      if (fileInputRef.current) fileInputRef.current.value = ''
    }
    reader.readAsArrayBuffer(file)
  }

  const produkTokoOnly = produkGudang.filter(
    p => p.kategori === 'Bibit' || p.kategori === 'Botol' || p.kategori === 'Campuran'
  )

  const produkTampil = produkTokoOnly.filter(p => {
    const cocokKategori = kategoriAktif === 'Semua' ? true : p.kategori === kategoriAktif
    const kata = pencarian.toLowerCase()
    const cocokPencarian =
      p.nama.toLowerCase().includes(kata) ||
      (p.jenis && p.jenis.toLowerCase().includes(kata)) ||
      (p.pabrik && p.pabrik.toLowerCase().includes(kata))
    return cocokKategori && cocokPencarian
  })

  const listKategori = ['Semua', 'Bibit', 'Botol', 'Campuran']

  const asetToko = produkTokoOnly.reduce(
    (acc, item) => {
      const stok = Number(item.stok_toko) || 0
      if (stok <= 0) return acc
      const modalAsli = Number(item.modal) || 0

      if (item.kategori === 'Bibit') {
        acc.qtyBibit += stok
        acc.bibitAsli += stok * modalAsli
      } else if (item.kategori === 'Botol') {
        acc.qtyBotol += stok
        acc.botolAsli += stok * modalAsli
      } else if (item.kategori === 'Campuran') {
        acc.qtyCampuran += stok
        acc.campuranAsli += stok * modalAsli
      }
      return acc
    },
    { qtyBibit: 0, bibitAsli: 0, qtyBotol: 0, botolAsli: 0, qtyCampuran: 0, campuranAsli: 0 }
  )

  const totalAsetAsli = asetToko.bibitAsli + asetToko.botolAsli + asetToko.campuranAsli

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative">
      <div className="bg-slate-900 text-white shadow-lg p-4 flex flex-col md:flex-row gap-3 justify-between md:items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 p-2 rounded-full transition-colors border border-slate-700 shadow-sm shrink-0">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg>
          </button>
          <div>
            <h1 className="text-xl font-bold tracking-wide leading-tight">
              {isOwner ? 'Stok Gudang Master' : 'Transfer Stok Gudang'}
            </h1>
            {isAdmin && (
              <p className="text-[10px] font-bold text-indigo-300">Mode Admin: Hanya pindahkan stok Gudang ke Toko</p>
            )}
          </div>
        </div>

        {isOwner && (
          <div className="flex flex-wrap gap-2">
            <button onClick={downloadTemplateExcel} className="bg-slate-700 hover:bg-slate-600 text-slate-100 px-3 py-1.5 md:px-4 md:py-2 rounded-xl font-bold text-[10px] md:text-sm shadow-sm transition-all flex items-center gap-1.5">
              <span>📥</span> <span className="hidden sm:inline">Template</span> Excel
            </button>

            <input type="file" accept=".xlsx, .xls" ref={fileInputRef} onChange={handleUploadExcel} className="hidden" />
            <button onClick={() => fileInputRef.current.click()} className="bg-emerald-700 hover:bg-emerald-600 text-emerald-100 px-3 py-1.5 md:px-4 md:py-2 rounded-xl font-bold text-[10px] md:text-sm shadow-sm transition-all flex items-center gap-1.5">
              <span>📤</span> Upload <span className="hidden sm:inline">Massal</span>
            </button>

            <button onClick={() => bukaModalRestock('restock_lama')} className="bg-indigo-900/50 text-indigo-200 border border-indigo-800 hover:bg-indigo-800 px-3 py-1.5 md:px-4 md:py-2 rounded-xl font-bold text-[10px] md:text-sm shadow-sm transition-all ml-auto sm:ml-0">
              + Tambah Stok
            </button>
            <button onClick={() => bukaModalRestock('restock_baru')} className="bg-gradient-to-r from-indigo-500 to-blue-600 hover:from-indigo-600 hover:to-blue-700 text-white px-3 py-1.5 md:px-4 md:py-2 rounded-xl font-bold text-[10px] md:text-sm shadow-md transition-all">
              + Barang Baru
            </button>
          </div>
        )}
      </div>

      <div className="bg-white border-b border-slate-200 p-3 z-10 flex flex-col lg:flex-row gap-3 shadow-sm flex-shrink-0">
        <div className="flex bg-slate-100 rounded-xl p-1 overflow-x-auto gap-1">
          {listKategori.map(kat => (
            <button key={kat} onClick={() => setKategoriAktif(kat)} className={`px-4 py-2 text-xs font-bold rounded-lg whitespace-nowrap transition-all ${kategoriAktif === kat ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-200'}`}>{kat}</button>
          ))}
        </div>

        <div className="flex flex-1 gap-2">
          <input type="text" placeholder="🔍 Cari barang / pabrik / jenis..." value={pencarian} onChange={e => setPencarian(e.target.value)} className="flex-1 bg-slate-50 border border-slate-200 px-4 py-2 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium text-sm w-full min-w-0" />
          <div className="flex bg-slate-100 p-1 rounded-xl shrink-0">
            <button onClick={() => setViewMode('card')} className={`p-2 rounded-lg text-sm transition-all ${viewMode === 'card' ? 'bg-white shadow text-indigo-600' : 'text-slate-500 hover:bg-slate-200'}`}>
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path d="M5 3a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2V5a2 2 0 00-2-2H5zM5 11a2 2 0 00-2 2v2a2 2 0 002 2h2a2 2 0 002-2v-2a2 2 0 00-2-2H5zM11 5a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V5zM11 13a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></svg>
            </button>
            <button onClick={() => setViewMode('list')} className={`p-2 rounded-lg text-sm transition-all ${viewMode === 'list' ? 'bg-white shadow text-indigo-600' : 'text-slate-500 hover:bg-slate-200'}`}>
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 10a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM3 15a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z" clipRule="evenodd" /></svg>
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 md:p-6 bg-slate-50/50">
        <div className="max-w-6xl mx-auto">
          {isOwner && (
            <div className="mb-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 animate-in fade-in">
              <div className="bg-gradient-to-br from-slate-900 to-indigo-950 text-white p-4 rounded-2xl shadow-md border border-indigo-800/50 flex flex-col justify-between">
                <p className="text-[10px] font-bold text-indigo-300 uppercase tracking-wider">
                  💰 Total Aset Etalase Toko
                </p>
                <div className="mt-2">
                  <p className="text-2xl font-black tracking-tight">Rp {formatRupiah(totalAsetAsli)}</p>
                  <p className="text-[10px] text-slate-300 mt-1 font-medium">Akumulasi nilai modal stok Bibit, Botol & Campuran</p>
                </div>
              </div>

              <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
                <div className="flex justify-between items-center">
                  <p className="text-[10px] font-bold text-amber-600 uppercase tracking-wider">💧 Aset Bibit Toko</p>
                  <span className="text-[10px] font-black bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full border border-amber-200">
                    {Number(asetToko.qtyBibit.toFixed(2)).toLocaleString('id-ID')} ml
                  </span>
                </div>
                <p className="text-xl font-black text-slate-800 mt-2">Rp {formatRupiah(asetToko.bibitAsli)}</p>
              </div>

              <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
                <div className="flex justify-between items-center">
                  <p className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">🧪 Aset Botol Toko</p>
                  <span className="text-[10px] font-black bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full border border-blue-200">
                    {Number(asetToko.qtyBotol.toFixed(2)).toLocaleString('id-ID')} pcs
                  </span>
                </div>
                <p className="text-xl font-black text-slate-800 mt-2">Rp {formatRupiah(asetToko.botolAsli)}</p>
              </div>

              <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 flex flex-col justify-between">
                <div className="flex justify-between items-center">
                  <p className="text-[10px] font-bold text-teal-600 uppercase tracking-wider">⚗️ Aset Campuran Toko</p>
                  <span className="text-[10px] font-black bg-teal-50 text-teal-700 px-2 py-0.5 rounded-full border border-teal-200">
                    {Number(asetToko.qtyCampuran.toFixed(2)).toLocaleString('id-ID')} ml
                  </span>
                </div>
                <p className="text-xl font-black text-slate-800 mt-2">Rp {formatRupiah(asetToko.campuranAsli)}</p>
              </div>
            </div>
          )}

          {produkTampil.length === 0 ? (
            <div className="text-center py-10 bg-white rounded-2xl border-dashed shadow-sm">Barang tidak ditemukan.</div>
          ) : (
            <>
              {viewMode === 'card' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-in fade-in">
                  {produkTampil.map(item => (
                    <div key={item.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 flex flex-col justify-between hover:shadow-lg transition-all group overflow-hidden">
                      <div className="w-full h-32 bg-slate-100 rounded-xl mb-3 flex items-center justify-center overflow-hidden border border-slate-100 shrink-0">
                        {item.gambar ? (
                          <img src={item.gambar} alt={item.nama} className="w-full h-full object-cover transform group-hover:scale-110 transition-transform duration-500" />
                        ) : (
                          <span className="text-3xl opacity-20">📸</span>
                        )}
                      </div>

                      <div>
                        <div className="flex justify-between items-start mb-1">
                          <h3 className="font-bold text-slate-800 text-lg leading-tight line-clamp-2 pr-1">{item.nama}</h3>
                          <span className="text-[9px] px-2 py-1 rounded-md font-bold uppercase shrink-0 bg-blue-100 text-blue-700">{item.kategori}</span>
                        </div>

                        <div className="flex flex-wrap gap-1 mb-2 min-h-[20px]">
                          {item.pabrik && (
                            <span className="inline-block bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-md">
                              🏭 {item.pabrik}
                            </span>
                          )}
                          {item.jenis && (
                            <span className="inline-block bg-slate-100 border border-slate-200 text-slate-500 text-[10px] font-bold px-2 py-0.5 rounded-md">
                              {item.jenis}
                            </span>
                          )}
                        </div>

                        <div className="flex gap-2 mb-3 mt-2 border-b border-slate-100 pb-3">
                          {isOwner && (
                            <div className="flex-1">
                              <p className="text-[9px] font-bold text-slate-400 mb-0.5 uppercase">Modal</p>
                              <p className="text-xs font-extrabold text-red-500">Rp {item.modal?.toLocaleString('id-ID')}</p>
                            </div>
                          )}
                          <div className={`flex-1 ${isOwner ? 'border-l border-slate-100 pl-2' : ''}`}>
                            <p className="text-[9px] font-bold text-slate-400 mb-0.5 uppercase">Eceran</p>
                            <p className="text-xs font-extrabold text-emerald-600">Rp {item.jual?.toLocaleString('id-ID')}</p>
                          </div>
                        </div>

                        {item.kategori === 'Botol' && (item.harga_botol_lusin > 0 || (item.harga_botol_dus > 0 && item.isi_per_dus > 0)) && (
                          <div className="mb-3 bg-blue-50/70 border border-blue-100 rounded-lg p-2 text-[9px] space-y-0.5 text-slate-600">
                            <p className="font-black text-blue-800 uppercase">📦 Harga Lusin & Dus Botol:</p>
                            <div className="flex flex-wrap gap-x-2 gap-y-0.5 font-bold">
                              {item.harga_botol_lusin > 0 && <span>Lusin: Rp {item.harga_botol_lusin.toLocaleString('id-ID')}</span>}
                              {item.harga_botol_dus > 0 && item.isi_per_dus > 0 && <span>Dus ({item.isi_per_dus}): Rp {item.harga_botol_dus.toLocaleString('id-ID')}</span>}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="mt-auto">
                        <div className="grid grid-cols-2 gap-2 mb-4 bg-slate-50 p-2 rounded-xl border border-slate-100">
                          <div className="text-center border-r border-slate-200">
                            <p className="text-[9px] font-bold text-slate-500 mb-0.5">GUDANG</p>
                            <p className="font-black text-sm text-slate-800">{item.stok_gudang?.toLocaleString('id-ID')}</p>
                          </div>
                          <div className="text-center">
                            <p className="text-[9px] font-bold text-slate-500 mb-0.5">TOKO</p>
                            <p className="font-black text-sm text-indigo-700">{item.stok_toko?.toLocaleString('id-ID')}</p>
                          </div>
                        </div>

                        <div className="flex gap-1.5">
                          {isOwner && (
                            <button onClick={() => bukaModalEdit(item)} className="flex-1 bg-slate-100 font-bold py-2 rounded-lg text-xs hover:bg-slate-200 transition-colors">✏️ Edit</button>
                          )}
                          <button onClick={() => bukaModalTransfer(item)} className="flex-[1.5] bg-indigo-50 text-indigo-700 font-bold py-2 rounded-lg text-xs border border-indigo-200 hover:bg-indigo-100">🏪 Kirim Toko</button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {viewMode === 'list' && (
                <div className="flex flex-col gap-2 animate-in fade-in">
                  {produkTampil.map(item => (
                    <div key={item.id} className="bg-white rounded-xl shadow-sm border border-slate-200 p-2 md:p-3 flex items-center justify-between gap-1.5 md:gap-4 hover:shadow-md transition-all">
                      <div className="flex-1 min-w-0 pr-1 flex items-center gap-3">
                        <div className="w-10 h-10 bg-slate-100 rounded-lg border border-slate-200 shrink-0 overflow-hidden flex justify-center items-center">
                          {item.gambar ? <img src={item.gambar} alt={item.nama} className="w-full h-full object-cover" /> : <span className="text-[10px]">📷</span>}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                            <span className="text-[8px] md:text-[9px] px-1.5 py-0.5 rounded font-bold uppercase shrink-0 bg-blue-100 text-blue-700">
                              <span className="sm:hidden">{item.kategori.substring(0, 3)}</span>
                              <span className="hidden sm:inline">{item.kategori}</span>
                            </span>
                            <h3 className="font-bold text-slate-800 text-xs md:text-sm truncate">{item.nama}</h3>

                            {item.pabrik && (
                              <span className="text-[9px] bg-amber-50 text-amber-800 border border-amber-200 px-1.5 py-0.5 rounded font-bold">
                                🏭 {item.pabrik}
                              </span>
                            )}

                            {item.jenis && (
                              <span className="text-[9px] text-slate-400 font-bold hidden sm:inline ml-1 border-l border-slate-300 pl-2">
                                {item.jenis}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[9px] md:text-xs text-slate-500 mt-0.5">
                            {isOwner && (
                              <span>M: <b className="text-red-500">{item.modal?.toLocaleString('id-ID')}</b></span>
                            )}
                            <span>Ecer: <b className="text-emerald-600">{item.jual?.toLocaleString('id-ID')}</b></span>
                            {item.kategori === 'Bibit' && item.harga_lusinan > 0 && (
                              <span className="hidden md:inline text-indigo-600 font-bold">• Lsn: {item.harga_lusinan.toLocaleString('id-ID')}</span>
                            )}
                            {item.kategori === 'Bibit' && item.harga_grosir_50 > 0 && (
                              <span className="hidden lg:inline text-indigo-600 font-bold">• 50-100ml: {item.harga_grosir_50.toLocaleString('id-ID')}</span>
                            )}
                            {item.kategori === 'Bibit' && item.harga_grosir_250 > 0 && (
                              <span className="hidden lg:inline text-indigo-600 font-bold">• 250ml+: {item.harga_grosir_250.toLocaleString('id-ID')}</span>
                            )}
                            {item.kategori === 'Bibit' && item.harga_segel_500 > 0 && (
                              <span className="hidden xl:inline text-purple-600 font-bold">• Sgl 500ml: {item.harga_segel_500.toLocaleString('id-ID')}</span>
                            )}
                            {item.kategori === 'Botol' && item.harga_botol_lusin > 0 && (
                              <span className="hidden md:inline text-indigo-600 font-bold">• Lsn: {item.harga_botol_lusin.toLocaleString('id-ID')}</span>
                            )}
                            {item.kategori === 'Botol' && item.harga_botol_dus > 0 && item.isi_per_dus > 0 && (
                              <span className="hidden lg:inline text-sky-700 font-bold">• Dus({item.isi_per_dus}): {item.harga_botol_dus.toLocaleString('id-ID')}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex gap-1 md:gap-3 bg-slate-50 p-1 md:px-3 md:py-1.5 rounded-lg border border-slate-100 shrink-0">
                        <div className="text-center w-6 md:w-auto" title="Stok Gudang">
                          <p className="text-[7px] md:text-[8px] font-bold text-slate-400">G</p>
                          <p className="font-black text-[10px] md:text-sm text-slate-700">{item.stok_gudang?.toLocaleString('id-ID')}</p>
                        </div>
                        <div className="w-px bg-slate-200"></div>
                        <div className="text-center w-6 md:w-auto" title="Stok Toko">
                          <p className="text-[7px] md:text-[8px] font-bold text-slate-400">T</p>
                          <p className="font-black text-[10px] md:text-sm text-indigo-600">{item.stok_toko?.toLocaleString('id-ID')}</p>
                        </div>
                      </div>

                      <div className="flex gap-1 shrink-0">
                        {isOwner && (
                          <button onClick={() => bukaModalEdit(item)} className="p-1.5 md:px-3 md:py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg transition-colors flex items-center justify-center" title="Edit Data">
                            <span className="text-xs">✏️ <span className="hidden lg:inline ml-1">Edit</span></span>
                          </button>
                        )}
                        <button onClick={() => bukaModalTransfer(item)} className="p-1.5 md:px-3 md:py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold rounded-lg transition-colors flex items-center justify-center" title="Kirim ke Toko">
                          <span className="text-xs">🏪 <span className="hidden lg:inline ml-1">Toko</span></span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {showModal && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4 overflow-y-auto">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-lg my-auto overflow-hidden animate-in zoom-in duration-200">
            <div className={`p-4 flex justify-between items-center text-white ${modalType === 'transfer' ? 'bg-indigo-600' : modalType === 'edit' ? 'bg-slate-800' : 'bg-emerald-600'}`}>
              <h3 className="font-bold text-lg">
                {modalType === 'transfer' ? 'Kirim ke Etalase Toko' :
                  modalType === 'edit' ? 'Ubah Profil & Stok' :
                    modalType === 'restock_lama' ? 'Tambah Stok Gudang' : 'Barang Baru'}
              </h3>
              <button onClick={() => setShowModal(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>

            <div className="p-6">
              {modalType === 'transfer' && (
                <>
                  <div className="text-center mb-6">
                    <h4 className="font-bold text-xl text-slate-800">{activeItem?.nama}</h4>
                    <p className="text-sm text-slate-500 mt-1">Sisa Gudang Utama: <span className="font-bold text-indigo-600">{activeItem?.stok_gudang?.toLocaleString('id-ID')}</span></p>
                  </div>

                  <label className="block text-sm font-bold text-slate-600 mb-2 mt-4">Jumlah Dikirim ke Etalase Toko</label>
                  <input type="text" inputMode="numeric" value={inputAngka} onChange={(e) => setInputAngka(formatRibuan(e.target.value))} placeholder="Ketik angka..." className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl font-black text-2xl text-center text-slate-800 mb-6 focus:border-indigo-500 outline-none shadow-inner" />

                  <button onClick={handleProsesTransfer} className="w-full text-white py-4 rounded-xl font-bold text-lg shadow-md bg-indigo-600 hover:bg-indigo-700">Proses Pengiriman</button>
                </>
              )}

              {isOwner && modalType === 'restock_lama' && (
                <div className="space-y-4">
                  <div className="flex flex-col">
                    <label className="block text-xs font-bold text-slate-600 mb-1">Cari & Pilih Barang yang Masuk</label>
                    <input
                      type="text"
                      value={pencarianRestock}
                      onChange={(e) => {
                        setPencarianRestock(e.target.value)
                        setShowDropdownRestock(true)
                        setSelectedProductId('')
                      }}
                      onFocus={() => setShowDropdownRestock(true)}
                      placeholder="🔍 Ketik nama barang..."
                      className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-slate-800 outline-none focus:ring-2 focus:ring-emerald-500"
                    />

                    {showDropdownRestock && (
                      <div className="w-full mt-2 bg-white border border-slate-200 rounded-xl shadow-inner max-h-48 overflow-y-auto">
                        {produkTokoOnly
                          .filter(p => p.nama.toLowerCase().includes(pencarianRestock.toLowerCase()))
                          .map(p => (
                            <div
                              key={p.id}
                              onClick={() => {
                                setSelectedProductId(p.id)
                                setPencarianRestock(p.nama)
                                setShowDropdownRestock(false)
                              }}
                              className="p-3 hover:bg-emerald-50 cursor-pointer border-b border-slate-100 last:border-0"
                            >
                              <div className="font-bold text-slate-800 text-sm">{p.nama}</div>
                              <div className="text-[10px] font-bold text-slate-500 mt-1">
                                Sisa Gudang: <span className="text-indigo-600">{p.stok_gudang}</span> • Kategori: {p.kategori}
                                {p.pabrik ? ` • Pabrik: ${p.pabrik}` : ''}
                              </div>
                            </div>
                          ))}
                        {produkTokoOnly.filter(p => p.nama.toLowerCase().includes(pencarianRestock.toLowerCase())).length === 0 && (
                          <div className="p-3 text-center text-xs text-slate-400 font-bold">Barang tidak ditemukan</div>
                        )}
                      </div>
                    )}
                  </div>

                  {selectedProductId && (
                    <div className="animate-in fade-in">
                      <label className="block text-xs font-bold text-slate-600 mb-1">Jumlah Tambahan Stok Masuk (Pcs/ml)</label>
                      <input type="text" inputMode="numeric" value={inputAngka} onChange={e => setInputAngka(formatRibuan(e.target.value))} placeholder="Contoh: 150" className="w-full bg-slate-50 border border-slate-200 p-4 rounded-xl font-black text-2xl text-center text-emerald-700 outline-none focus:border-emerald-500 shadow-inner" />

                      <button onClick={handleProsesRestockLama} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-4 rounded-xl font-bold shadow-md mt-6 transition-colors">
                        Simpan Tambahan Stok
                      </button>
                    </div>
                  )}
                </div>
              )}

              {isOwner && (modalType === 'edit' || modalType === 'restock_baru') && (
                <div className="space-y-4 max-h-[68vh] overflow-y-auto p-1">
                  <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl text-center">
                    <label className="block text-xs font-bold text-slate-600 mb-3 uppercase tracking-wider">Foto Produk</label>
                    <div className="flex items-center justify-center gap-4">
                      <div className="w-20 h-20 bg-white border-2 border-dashed border-slate-300 rounded-lg overflow-hidden flex justify-center items-center relative group">
                        {formBaru.gambar ? (
                          <>
                            <img src={formBaru.gambar} alt="Preview" className="w-full h-full object-cover" />
                            <div onClick={() => setFormBaru({ ...formBaru, gambar: '' })} className="absolute inset-0 bg-black/50 flex justify-center items-center opacity-0 group-hover:opacity-100 cursor-pointer text-white text-xs font-bold transition-opacity">Hapus</div>
                          </>
                        ) : <span className="text-2xl opacity-20">📷</span>}
                      </div>
                      <input type="file" accept="image/*" capture="environment" onChange={handleImageUpload} className="text-xs font-bold text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-indigo-50 file:text-indigo-700 cursor-pointer hover:file:bg-indigo-100" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Nama Barang</label>
                    <input type="text" value={formBaru.nama} onChange={e => setFormBaru({ ...formBaru, nama: e.target.value })} placeholder="Ketik nama produk..." className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none" />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Kategori Induk</label>
                      <select value={formBaru.kategori} onChange={e => setFormBaru({ ...formBaru, kategori: e.target.value })} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-slate-800 outline-none">
                        <option value="Bibit">Bibit Parfum</option>
                        <option value="Botol">Botol</option>
                        <option value="Campuran">Campuran (Pelarut)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Jenis / Varian (Opsional)</label>
                      <input
                        type="text"
                        value={formBaru.jenis}
                        onChange={e => setFormBaru({ ...formBaru, jenis: e.target.value })}
                        placeholder="Misal: Unisex, Botol 30ml..."
                        className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                    </div>
                  </div>

                  {/* NAMA PABRIK / PERUSAHAAN PEMBUAT BIBIT */}
                  {formBaru.kategori === 'Bibit' && (
                    <div className="bg-amber-50/80 border border-amber-200 p-3 rounded-xl">
                      <label className="block text-xs font-bold text-amber-900 mb-1">
                        🏭 Pabrik / Perusahaan Pembuat Bibit (Opsional)
                      </label>
                      <input
                        type="text"
                        value={formBaru.pabrik}
                        onChange={e => setFormBaru({ ...formBaru, pabrik: e.target.value })}
                        placeholder="Misal: Mane, Luzi, Iberchem, Parfex..."
                        className="w-full bg-white border border-amber-200 p-2.5 rounded-lg font-bold text-sm text-amber-950 outline-none focus:ring-2 focus:ring-amber-400"
                      />
                    </div>
                  )}

                  {/* HARGA LUSIN & DUS KHUSUS BOTOL */}
                  {formBaru.kategori === 'Botol' && (
                    <div className="bg-blue-50/80 border border-blue-200 p-3.5 rounded-2xl space-y-2.5">
                      <div className="flex justify-between items-center border-b border-blue-200 pb-1.5">
                        <span className="text-[11px] font-black text-blue-900 uppercase">📦 Harga Lusin & Dus Botol</span>
                        <span className="text-[9px] font-bold text-blue-600">Kosongkan jika tidak ada</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="col-span-2">
                          <label className="block text-[10px] font-bold text-blue-800 mb-1">1. Harga Lusinan (/12 pcs)</label>
                          <input type="text" inputMode="numeric" value={formBaru.harga_botol_lusin} onChange={e => setFormBaru({ ...formBaru, harga_botol_lusin: formatRibuan(e.target.value) })} placeholder="0" className="w-full bg-white border border-blue-200 p-2.5 rounded-lg font-black text-xs text-blue-800 outline-none focus:border-blue-500" />
                          {parseRibuan(formBaru.harga_botol_lusin) > 0 && (
                            <p className="text-[9px] font-bold text-blue-600 mt-0.5">≈ Rp {formatRupiah(parseRibuan(formBaru.harga_botol_lusin) / 12)} /pcs</p>
                          )}
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-sky-800 mb-1">2. Harga per Dus (/dus)</label>
                          <input type="text" inputMode="numeric" value={formBaru.harga_botol_dus} onChange={e => setFormBaru({ ...formBaru, harga_botol_dus: formatRibuan(e.target.value) })} placeholder="0" className="w-full bg-white border border-sky-200 p-2.5 rounded-lg font-black text-xs text-sky-800 outline-none focus:border-sky-500" />
                          {parseRibuan(formBaru.harga_botol_dus) > 0 && parseRibuan(formBaru.isi_per_dus) > 0 && (
                            <p className="text-[9px] font-bold text-sky-700 mt-0.5">≈ Rp {formatRupiah(parseRibuan(formBaru.harga_botol_dus) / parseRibuan(formBaru.isi_per_dus))} /pcs</p>
                          )}
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-sky-800 mb-1">3. Isi per Dus (pcs)</label>
                          <input type="text" inputMode="numeric" value={formBaru.isi_per_dus} onChange={e => setFormBaru({ ...formBaru, isi_per_dus: formatRibuan(e.target.value) })} placeholder="Misal: 120" className="w-full bg-white border border-sky-200 p-2.5 rounded-lg font-black text-xs text-sky-800 outline-none focus:border-sky-500" />
                          {parseRibuan(formBaru.harga_botol_dus) > 0 && parseRibuan(formBaru.isi_per_dus) <= 0 && (
                            <p className="text-[9px] font-bold text-red-500 mt-0.5">Wajib diisi untuk hitung stok!</p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Harga Modal (/ml atau /pcs)</label>
                      <input type="text" inputMode="numeric" value={formBaru.modal} onChange={e => setFormBaru({ ...formBaru, modal: formatRibuan(e.target.value) })} placeholder="1.000" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-red-500 outline-none focus:border-red-400" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Harga Jual Eceran</label>
                      <input type="text" inputMode="numeric" value={formBaru.jual} onChange={e => setFormBaru({ ...formBaru, jual: formatRibuan(e.target.value) })} placeholder="2.500" className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-emerald-600 outline-none focus:border-emerald-400" />
                    </div>
                  </div>

                  {/* 4 HARGA GROSIR KHUSUS BIBIT */}
                  {formBaru.kategori === 'Bibit' && (
                    <div className="bg-indigo-50/80 border border-indigo-200 p-3.5 rounded-2xl space-y-2.5">
                      <div className="flex justify-between items-center border-b border-indigo-200 pb-1.5">
                        <span className="text-[11px] font-black text-indigo-900 uppercase">📦 Harga Grosir Bibit</span>
                        <span className="text-[9px] font-bold text-indigo-600">Kosongkan jika tidak ada</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-bold text-indigo-800 mb-1">1. Lusinan (/ml)</label>
                          <input type="text" inputMode="numeric" value={formBaru.harga_lusinan} onChange={e => setFormBaru({ ...formBaru, harga_lusinan: formatRibuan(e.target.value) })} placeholder="0" className="w-full bg-white border border-indigo-200 p-2.5 rounded-lg font-black text-xs text-indigo-800 outline-none focus:border-indigo-500" />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-indigo-800 mb-1">2. 50ml–100ml (/ml)</label>
                          <input type="text" inputMode="numeric" value={formBaru.harga_grosir_50} onChange={e => setFormBaru({ ...formBaru, harga_grosir_50: formatRibuan(e.target.value) })} placeholder="0" className="w-full bg-white border border-indigo-200 p-2.5 rounded-lg font-black text-xs text-indigo-800 outline-none focus:border-indigo-500" />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-indigo-800 mb-1">3. 250ml Up (/ml)</label>
                          <input type="text" inputMode="numeric" value={formBaru.harga_grosir_250} onChange={e => setFormBaru({ ...formBaru, harga_grosir_250: formatRibuan(e.target.value) })} placeholder="0" className="w-full bg-white border border-indigo-200 p-2.5 rounded-lg font-black text-xs text-indigo-800 outline-none focus:border-indigo-500" />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-purple-800 mb-1">4. 500ml Segel (/btl)</label>
                          <input type="text" inputMode="numeric" value={formBaru.harga_segel_500} onChange={e => setFormBaru({ ...formBaru, harga_segel_500: formatRibuan(e.target.value) })} placeholder="0" className="w-full bg-white border border-purple-200 p-2.5 rounded-lg font-black text-xs text-purple-800 outline-none focus:border-purple-500" />
                        </div>
                      </div>
                    </div>
                  )}

                  {modalType === 'restock_baru' && (
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Stok Awal Masuk Gudang</label>
                      <input type="text" inputMode="numeric" value={formBaru.stok_gudang} onChange={e => setFormBaru({ ...formBaru, stok_gudang: formatRibuan(e.target.value) })} placeholder="Jumlah masuk pertama..." className="w-full bg-indigo-50 border border-indigo-200 p-3 rounded-xl font-black text-indigo-700 outline-none focus:ring-2 focus:ring-indigo-400" />
                    </div>
                  )}

                  {modalType === 'edit' && (
                    <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 mt-3">
                      <div>
                        <label className="block text-[9px] font-bold text-slate-600 mb-1 uppercase">Stok Gudang</label>
                        <input type="text" inputMode="numeric" value={formBaru.stok_gudang} onChange={e => setFormBaru({ ...formBaru, stok_gudang: formatRibuan(e.target.value) })} className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-slate-800 outline-none focus:border-indigo-400" />
                      </div>
                      <div>
                        <label className="block text-[9px] font-bold text-slate-600 mb-1 uppercase">Stok Toko</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formBaru.stok_toko}
                          onChange={e => setFormBaru({ ...formBaru, stok_toko: formatRibuan(e.target.value) })}
                          className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-indigo-700 outline-none focus:border-indigo-400"
                        />
                      </div>
                    </div>
                  )}

                  {modalType === 'edit' ? (
                    <div className="flex gap-2 mt-6 pt-4 border-t border-slate-100">
                      <button onClick={handleHapusBarang} className="w-1/3 text-red-500 bg-red-50 hover:bg-red-100 border border-red-200 py-3.5 rounded-xl font-bold transition-colors">Hapus</button>
                      <button onClick={handleProsesEdit} className="w-2/3 bg-slate-800 hover:bg-slate-900 text-white py-3.5 rounded-xl font-bold shadow-md transition-colors">Simpan Perubahan</button>
                    </div>
                  ) : (
                    <button onClick={handleProsesRestockBaru} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3.5 rounded-xl font-bold mt-4 shadow-md transition-colors">Simpan Barang Baru</button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Gudang
import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  collection,
  onSnapshot,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  writeBatch,
  getDocs,
  query,
  where
} from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

const escapeHtml = (teks) => String(teks ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;')

const normalisasiNoWa = (rawHp) => {
  const digits = String(rawHp || '').replace(/\D/g, '')
  if (!digits || digits.length < 8) return ''
  if (digits.startsWith('62')) return digits
  if (digits.startsWith('0')) return `62${digits.slice(1)}`
  if (digits.startsWith('8')) return `62${digits}`
  return digits
}

const kunciHp = (rawHp) => {
  const digits = String(rawHp || '').replace(/\D/g, '')
  if (!digits) return ''
  if (digits.startsWith('62')) return `0${digits.slice(2)}`
  if (digits.startsWith('8')) return `0${digits}`
  return digits
}

const formatRupiah = (angka) => `Rp ${(Number(angka) || 0).toLocaleString('id-ID')}`

const formatTanggalJam = (iso) => {
  if (!iso) return '-'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '-'
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

const getLabelSatuanItem = (item) => {
  if (item.isSegel) return 'btl'
  if (item.kategori === 'Botol') return item.satuan_label || 'pcs'
  if (item.kategori === 'Parfum Jadi') return 'btl'
  return item.satuan || 'ml'
}

const getQtyTampilItem = (item) => {
  const qty = Number(item.qty) || 0
  return Number.isInteger(qty) ? qty : Number(qty.toFixed(2))
}

const getSubtotalItem = (item) => {
  if (item.subtotal_final !== undefined && item.subtotal_final !== null) {
    return Number(item.subtotal_final) || 0
  }
  if (item.subtotal !== undefined && item.subtotal !== null) {
    return Number(item.subtotal) || 0
  }
  return (Number(item.qty) || 0) * (Number(item.jual) || 0)
}

function Pelanggan() {
  const navigate = useNavigate()

  const userRole = localStorage.getItem('userRole') || 'Kasir'
  const userNama = localStorage.getItem('userNama') || userRole
  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'
  const isAdminOrOwner = isOwner || userRole === 'Admin'

  const [pelangganList, setPelangganList] = useState([])
  const [namaToko, setNamaToko] = useState('Menara Wangi')
  const [pencarian, setPencarian] = useState('')
  const [filterAktif, setFilterAktif] = useState('semua') // semua | siap_tukar | punya_poin | ada_wa | tanpa_nomor
  const [urutan, setUrutan] = useState('nomor') // nomor | poin_desc | belanja_desc | nama_asc | terbaru

  const [showModal, setShowModal] = useState(false)
  const [modalType, setModalType] = useState('tambah')
  const [activeId, setActiveId] = useState(null)
  const [menyimpan, setMenyimpan] = useState(false)

  const [form, setForm] = useState({
    nomor_pelanggan: '',
    nama: '',
    no_hp: '',
    alamat: '',
    total_belanja: 0,
    poin: 0
  })

  // State modal riwayat belanja
  const [riwayatPelanggan, setRiwayatPelanggan] = useState(null)
  const [riwayatList, setRiwayatList] = useState([])
  const [loadingRiwayat, setLoadingRiwayat] = useState(false)
  const [errorRiwayat, setErrorRiwayat] = useState('')

  useEffect(() => {
    const unsubPelanggan = onSnapshot(
      collection(db, 'pelanggan'),
      (snapshot) => {
        setPelangganList(snapshot.docs.map(docSnap => ({ id: docSnap.id, ...docSnap.data() })))
      },
      (err) => console.error('Gagal memantau data pelanggan:', err)
    )

    const unsubToko = onSnapshot(
      doc(db, 'pengaturan', 'toko'),
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data()
          if (data?.nama_toko) setNamaToko(data.nama_toko)
        }
      },
      (err) => console.error('Gagal memantau pengaturan toko:', err)
    )

    return () => {
      unsubPelanggan()
      unsubToko()
    }
  }, [])

  const rekamAktivitas = async (aksi, detail) => {
    try {
      await addDoc(collection(db, 'log_aktivitas'), {
        waktu: new Date().toISOString(),
        user: userNama,
        aksi,
        detail
      })
    } catch (error) {
      console.error('Gagal merekam aktivitas:', error)
    }
  }

  const getMaxNomorUrut = () => {
    let maxUrut = 0
    pelangganList.forEach(p => {
      const match = String(p.nomor_pelanggan || '').match(/(\d+)/)
      if (match) {
        const angka = parseInt(match[1], 10)
        if (angka > maxUrut) maxUrut = angka
      }
    })
    return maxUrut
  }

  const generateNomorPelanggan = () => {
    const maxUrut = getMaxNomorUrut()
    const urutanBerikutnya = Math.max(maxUrut + 1, pelangganList.length + 1)
    return `PLG-${String(urutanBerikutnya).padStart(4, '0')}`
  }

  const pelangganTanpaNomor = useMemo(
    () => pelangganList.filter(p => !(p.nomor_pelanggan || '').trim()),
    [pelangganList]
  )

  const statistik = useMemo(() => {
    let totalPoin = 0
    let punyaPoin = 0
    let siapTukar = 0
    let adaWa = 0
    pelangganList.forEach(p => {
      const pt = Number(p.poin) || 0
      totalPoin += pt
      if (pt > 0) punyaPoin += 1
      if (pt >= 10) siapTukar += 1
      if (normalisasiNoWa(p.no_hp)) adaWa += 1
    })
    return {
      totalMember: pelangganList.length,
      totalPoin,
      punyaPoin,
      siapTukar,
      adaWa,
      tanpaNomor: pelangganTanpaNomor.length
    }
  }, [pelangganList, pelangganTanpaNomor.length])

  const buatLinkWa = (pelanggan, ringkasan = null) => {
    const noWa = normalisasiNoWa(pelanggan?.no_hp)
    if (!noWa) return ''
    const kode = pelanggan?.nomor_pelanggan ? ` (${pelanggan.nomor_pelanggan})` : ''
    const poinSaatIni = Number(pelanggan?.poin) || 0
    const barisInfoPoin = poinSaatIni >= 10
      ? `Poin member Anda saat ini: ${poinSaatIni} poin (bisa ditukar potongan ${formatRupiah(Math.floor(poinSaatIni / 10) * 10000)}).`
      : `Poin member Anda saat ini: ${poinSaatIni} poin.`

    const bagian = [
      `Halo Kak ${pelanggan?.nama || ''}${kode},`,
      `Salam hangat dari ${namaToko}.`,
      barisInfoPoin
    ]
    if (ringkasan && ringkasan.jumlah > 0) {
      bagian.push(`Tercatat ${ringkasan.jumlah} transaksi (${formatRupiah(ringkasan.totalOmset)}).`)
    }
    bagian.push('Terima kasih sudah menjadi pelanggan setia kami.')
    return `https://wa.me/${noWa}?text=${encodeURIComponent(bagian.join('\n'))}`
  }

  const handleGenerateNomorMassal = async () => {
    if (pelangganTanpaNomor.length === 0) return

    const konfirmasi = await Swal.fire({
      icon: 'question',
      title: 'Beri Nomor Pelanggan Otomatis?',
      html: `Ditemukan <b>${pelangganTanpaNomor.length} pelanggan lama</b> yang belum memiliki nomor.<br/>Sistem akan mengisi nomor urut otomatis (PLG-0001, dst.). Lanjutkan?`,
      showCancelButton: true,
      confirmButtonText: 'Ya, Generate Semua',
      cancelButtonText: 'Batal',
      confirmButtonColor: '#4f46e5'
    })

    if (!konfirmasi.isConfirmed) return

    try {
      Swal.fire({ title: 'Membuat Nomor...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })
      const urutLama = [...pelangganTanpaNomor].sort((a, b) =>
        (a.nama || '').localeCompare(b.nama || '', 'id')
      )

      let nomorBerikutnya = Math.max(getMaxNomorUrut() + 1, 1)
      const kodeAwal = `PLG-${String(nomorBerikutnya).padStart(4, '0')}`
      const CHUNK_SIZE = 450

      for (let i = 0; i < urutLama.length; i += CHUNK_SIZE) {
        const batch = writeBatch(db)
        const potongan = urutLama.slice(i, i + CHUNK_SIZE)
        potongan.forEach(p => {
          const kodeBaru = `PLG-${String(nomorBerikutnya).padStart(4, '0')}`
          batch.update(doc(db, 'pelanggan', p.id), { nomor_pelanggan: kodeBaru })
          nomorBerikutnya++
        })
        await batch.commit()
      }

      const kodeAkhir = `PLG-${String(nomorBerikutnya - 1).padStart(4, '0')}`
      await rekamAktivitas(
        'Generate Nomor Pelanggan',
        `Mengisi nomor otomatis untuk ${urutLama.length} pelanggan lama (${kodeAwal} s/d ${kodeAkhir})`
      )

      if (filterAktif === 'tanpa_nomor') setFilterAktif('semua')
      Swal.fire('Berhasil!', `${urutLama.length} pelanggan lama kini sudah memiliki nomor pelanggan.`, 'success')
    } catch (error) {
      Swal.fire('Gagal', error.message, 'error')
    }
  }

  const bukaModalTambah = () => {
    setModalType('tambah')
    setActiveId(null)
    setForm({
      nomor_pelanggan: generateNomorPelanggan(),
      nama: '',
      no_hp: '',
      alamat: '',
      total_belanja: 0,
      poin: 0
    })
    setShowModal(true)
  }

  const bukaModalEdit = (pelanggan) => {
    setModalType('edit')
    setActiveId(pelanggan.id)
    setForm({
      nomor_pelanggan: pelanggan.nomor_pelanggan || generateNomorPelanggan(),
      nama: pelanggan.nama || '',
      no_hp: pelanggan.no_hp || '',
      alamat: pelanggan.alamat || '',
      total_belanja: Number(pelanggan.total_belanja) || 0,
      poin: Number(pelanggan.poin) || 0
    })
    setShowModal(true)
  }

  const handleSimpan = async () => {
    if (menyimpan) return

    const nomorBersih = (form.nomor_pelanggan || '').trim().toUpperCase()
    const namaBersih = (form.nama || '').trim()
    const hpBersih = (form.no_hp || '').trim()
    const alamatBersih = (form.alamat || '').trim()

    if (!nomorBersih) return Swal.fire('Oops...', 'Nomor Pelanggan wajib diisi!', 'error')
    if (!namaBersih) return Swal.fire('Oops...', 'Nama Pelanggan wajib diisi!', 'error')

    const selainDiriSendiri = (p) => modalType === 'tambah' || p.id !== activeId

    const duplikatNomor = pelangganList.find(
      p => (p.nomor_pelanggan || '').trim().toUpperCase() === nomorBersih && selainDiriSendiri(p)
    )
    if (duplikatNomor) {
      return Swal.fire({
        icon: 'warning',
        title: 'Nomor Sudah Dipakai!',
        html: `Nomor <b>${escapeHtml(nomorBersih)}</b> sudah digunakan oleh pelanggan <b>${escapeHtml(duplikatNomor.nama)}</b>.`
      })
    }

    const hpKey = kunciHp(hpBersih)
    if (hpKey) {
      const duplikatHp = pelangganList.find(
        p => kunciHp(p.no_hp) !== '' && kunciHp(p.no_hp) === hpKey && selainDiriSendiri(p)
      )
      if (duplikatHp) {
        return Swal.fire({
          icon: 'warning',
          title: 'No. HP Sudah Terdaftar!',
          html: `Nomor <b>${escapeHtml(hpBersih)}</b> sudah dipakai oleh member <b>${escapeHtml(duplikatHp.nama)}</b> (${escapeHtml(duplikatHp.nomor_pelanggan || 'Tanpa Nomor')}).`
        })
      }
    }

    const duplikatNama = pelangganList.find(
      p => (p.nama || '').trim().toLowerCase() === namaBersih.toLowerCase() && selainDiriSendiri(p)
    )
    if (duplikatNama) {
      return Swal.fire({
        icon: 'warning',
        title: 'Nama Sudah Ada!',
        html: `Member bernama <b>${escapeHtml(duplikatNama.nama)}</b> sudah terdaftar (${escapeHtml(duplikatNama.alamat || duplikatNama.no_hp || 'tanpa info tambahan')}).<br/><br/>Tambahkan pembeda di belakang nama (misal: <i>${escapeHtml(namaBersih)} - Alamat</i>) agar poin tidak tertukar.`
      })
    }

    const totalBelanjaValid = Math.max(0, Math.round(Number(form.total_belanja) || 0))
    const poinValid = Math.max(0, Math.round(Number(form.poin) || 0))

    setMenyimpan(true)
    try {
      if (modalType === 'tambah') {
        const payloadTambah = {
          nomor_pelanggan: nomorBersih,
          nama: namaBersih,
          no_hp: hpBersih,
          alamat: alamatBersih,
          total_belanja: isAdminOrOwner ? totalBelanjaValid : 0,
          poin: isAdminOrOwner ? poinValid : 0,
          tanggal_daftar: new Date().toISOString()
        }
        await addDoc(collection(db, 'pelanggan'), payloadTambah)
        await rekamAktivitas(
          'Tambah Pelanggan',
          `Menambah pelanggan [${nomorBersih}] ${namaBersih} (${hpBersih || 'Tanpa HP'})` +
            (isAdminOrOwner && (poinValid > 0 || totalBelanjaValid > 0)
              ? ` | Poin awal: ${poinValid}, Total belanja awal: ${formatRupiah(totalBelanjaValid)}`
              : '')
        )
        Swal.fire('Berhasil!', `Pelanggan [${nomorBersih}] ${namaBersih} ditambahkan.`, 'success')
      } else {
        const dataLama = pelangganList.find(p => p.id === activeId)
        const payloadEdit = {
          nomor_pelanggan: nomorBersih,
          nama: namaBersih,
          no_hp: hpBersih,
          alamat: alamatBersih
        }
        const perubahan = []
        if (dataLama) {
          if ((dataLama.nomor_pelanggan || '') !== nomorBersih) {
            perubahan.push(`No: ${dataLama.nomor_pelanggan || '-'} → ${nomorBersih}`)
          }
          if ((dataLama.nama || '') !== namaBersih) {
            perubahan.push(`Nama: ${dataLama.nama || '-'} → ${namaBersih}`)
          }
          if ((dataLama.no_hp || '') !== hpBersih) {
            perubahan.push(`HP: ${dataLama.no_hp || '-'} → ${hpBersih || '-'}`)
          }
          if ((dataLama.alamat || '') !== alamatBersih) {
            perubahan.push('Alamat diperbarui')
          }
        }
        if (isAdminOrOwner) {
          payloadEdit.total_belanja = totalBelanjaValid
          payloadEdit.poin = poinValid
          if (dataLama) {
            const belanjaLama = Number(dataLama.total_belanja) || 0
            const poinLama = Number(dataLama.poin) || 0
            if (belanjaLama !== totalBelanjaValid) {
              perubahan.push(`Belanja: ${formatRupiah(belanjaLama)} → ${formatRupiah(totalBelanjaValid)}`)
            }
            if (poinLama !== poinValid) {
              perubahan.push(`Poin: ${poinLama} → ${poinValid}`)
            }
          }
        }

        await updateDoc(doc(db, 'pelanggan', activeId), payloadEdit)
        await rekamAktivitas(
          'Edit Pelanggan',
          `Memperbarui [${nomorBersih}] ${namaBersih}` +
            (perubahan.length > 0 ? ` | ${perubahan.join(', ')}` : ' | Tidak ada perubahan field')
        )
        Swal.fire('Diperbarui!', 'Data pelanggan berhasil diubah.', 'success')
      }
      setShowModal(false)
    } catch (error) {
      Swal.fire('Gagal', error.message, 'error')
    } finally {
      setMenyimpan(false)
    }
  }

  const handleHapus = (pelanggan) => {
    if (!isOwner) {
      return Swal.fire('Akses Ditolak', 'Hanya Owner / Super Admin yang dapat menghapus data pelanggan.', 'warning')
    }
    Swal.fire({
      title: 'Hapus Pelanggan?',
      html: `Yakin menghapus data <b>${escapeHtml(pelanggan.nama)}</b> (${escapeHtml(pelanggan.nomor_pelanggan || 'Tanpa Nomor')})?<br/><span style="font-size:12px;color:#64748b;">Sisa poin: ${Number(pelanggan.poin) || 0} pt • Total belanja: ${formatRupiah(pelanggan.total_belanja)}</span>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Ya, Hapus!',
      cancelButtonText: 'Batal'
    }).then(async (result) => {
      if (!result.isConfirmed) return
      try {
        await deleteDoc(doc(db, 'pelanggan', pelanggan.id))
        await rekamAktivitas(
          'Hapus Pelanggan',
          `Menghapus [${pelanggan.nomor_pelanggan || 'TANPA NOMOR'}] ${pelanggan.nama} | Sisa poin: ${Number(pelanggan.poin) || 0}, Total belanja: ${formatRupiah(pelanggan.total_belanja)}`
        )
        Swal.fire('Terhapus!', `Data ${pelanggan.nama} telah dihapus.`, 'success')
      } catch (error) {
        Swal.fire('Gagal Menghapus', error.message, 'error')
      }
    })
  }

  const bukaRiwayatBelanja = async (pelanggan) => {
    setRiwayatPelanggan(pelanggan)
    setRiwayatList([])
    setErrorRiwayat('')
    setLoadingRiwayat(true)

    try {
      const trxCol = collection(db, 'transaksi')
      const queries = [query(trxCol, where('pelanggan_id', '==', pelanggan.id))]

      const kode = (pelanggan.nomor_pelanggan || '').trim()
      const nama = (pelanggan.nama || '').trim()

      if (kode) {
        queries.push(query(trxCol, where('nomor_pelanggan', '==', kode)))
      }
      if (nama) {
        queries.push(query(trxCol, where('pelanggan', '==', nama)))
        if (kode) {
          queries.push(query(trxCol, where('pelanggan', '==', `[${kode}] ${nama}`)))
        }
      }

      const snapshots = await Promise.allSettled(queries.map(q => getDocs(q)))
      const hasilMap = new Map()

      snapshots.forEach(res => {
        if (res.status === 'fulfilled') {
          res.value.docs.forEach(docSnap => {
            if (!hasilMap.has(docSnap.id)) {
              hasilMap.set(docSnap.id, { id: docSnap.id, ...docSnap.data() })
            }
          })
        }
      })

      const semuaGagal = snapshots.every(res => res.status === 'rejected')
      if (semuaGagal) {
        throw new Error('Tidak dapat mengambil riwayat transaksi dari server.')
      }

      const urutTerbaru = Array.from(hasilMap.values()).sort(
        (a, b) => new Date(b.tanggal || 0).getTime() - new Date(a.tanggal || 0).getTime()
      )
      setRiwayatList(urutTerbaru)
    } catch (error) {
      setErrorRiwayat(error.message || 'Gagal memuat riwayat belanja.')
    } finally {
      setLoadingRiwayat(false)
    }
  }

  const tutupRiwayatBelanja = () => {
    setRiwayatPelanggan(null)
    setRiwayatList([])
    setErrorRiwayat('')
  }

  const pelangganAktifRiwayat = useMemo(() => {
    if (!riwayatPelanggan) return null
    return pelangganList.find(p => p.id === riwayatPelanggan.id) || riwayatPelanggan
  }, [pelangganList, riwayatPelanggan])

  const ringkasanRiwayat = useMemo(() => {
    const jumlah = riwayatList.length
    const totalOmset = riwayatList.reduce((acc, t) => acc + (Number(t.omset) || 0), 0)
    const totalPoinDidapat = riwayatList.reduce((acc, t) => acc + (Number(t.poin_didapat) || 0), 0)
    const totalPoinDipakai = riwayatList.reduce((acc, t) => acc + (Number(t.poin_dipakai) || 0), 0)
    return { jumlah, totalOmset, totalPoinDidapat, totalPoinDipakai }
  }, [riwayatList])

  const dataTampil = useMemo(() => {
    const kata = pencarian.trim().toLowerCase()
    const kataDigit = pencarian.replace(/\D/g, '')

    const filtered = pelangganList.filter(p => {
      if (filterAktif === 'punya_poin' && (Number(p.poin) || 0) <= 0) return false
      if (filterAktif === 'siap_tukar' && (Number(p.poin) || 0) < 10) return false
      if (filterAktif === 'ada_wa' && !normalisasiNoWa(p.no_hp)) return false
      if (filterAktif === 'tanpa_nomor' && (p.nomor_pelanggan || '').trim() !== '') return false

      if (!kata) return true
      const hpDigit = String(p.no_hp || '').replace(/\D/g, '')
      return (
        (p.nomor_pelanggan || '').toLowerCase().includes(kata) ||
        (p.nama || '').toLowerCase().includes(kata) ||
        (p.no_hp || '').toLowerCase().includes(kata) ||
        (kataDigit.length >= 3 && hpDigit.includes(kataDigit)) ||
        (p.alamat || '').toLowerCase().includes(kata)
      )
    })

    return filtered.sort((a, b) => {
      if (urutan === 'poin_desc') {
        const diff = (Number(b.poin) || 0) - (Number(a.poin) || 0)
        if (diff !== 0) return diff
        return (Number(b.total_belanja) || 0) - (Number(a.total_belanja) || 0)
      }
      if (urutan === 'belanja_desc') {
        const diff = (Number(b.total_belanja) || 0) - (Number(a.total_belanja) || 0)
        if (diff !== 0) return diff
        return (Number(b.poin) || 0) - (Number(a.poin) || 0)
      }
      if (urutan === 'nama_asc') {
        return (a.nama || '').localeCompare(b.nama || '', 'id')
      }
      if (urutan === 'terbaru') {
        return new Date(b.tanggal_daftar || 0).getTime() - new Date(a.tanggal_daftar || 0).getTime()
      }
      return (a.nomor_pelanggan || 'ZZZ').localeCompare(b.nomor_pelanggan || 'ZZZ', 'id', { numeric: true })
    })
  }, [pelangganList, pencarian, filterAktif, urutan])

  const daftarFilter = [
    { key: 'semua', label: 'Semua', count: statistik.totalMember },
    { key: 'siap_tukar', label: 'Siap Tukar (≥10 pt)', count: statistik.siapTukar },
    { key: 'punya_poin', label: 'Punya Poin', count: statistik.punyaPoin },
    { key: 'ada_wa', label: 'Ada WA', count: statistik.adaWa },
    ...(statistik.tanpaNomor > 0
      ? [{ key: 'tanpa_nomor', label: 'Tanpa Nomor', count: statistik.tanpaNomor }]
      : [])
  ]

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans">
      {/* HEADER */}
      <div className="bg-slate-900 text-white shadow-lg p-4 flex justify-between items-center gap-2 z-10 flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => navigate('/dashboard')}
            className="bg-slate-800 hover:bg-slate-700 p-2 rounded-full transition-colors border border-slate-700 shadow-sm shrink-0"
            title="Kembali ke Dashboard"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
          </button>
          <h1 className="text-lg sm:text-xl font-bold tracking-wide truncate">Database Pelanggan</h1>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {pelangganTanpaNomor.length > 0 && (
            <button
              onClick={handleGenerateNomorMassal}
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-2 rounded-xl font-bold text-xs sm:text-sm shadow-md transition-all flex items-center gap-1.5"
              title="Isi nomor otomatis untuk semua pelanggan lama yang belum bernomor"
            >
              <span>🔢</span>
              <span className="hidden sm:inline">Beri Nomor</span> ({pelangganTanpaNomor.length})
            </button>
          )}
          <button
            onClick={bukaModalTambah}
            className="bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white px-3.5 sm:px-4 py-2 rounded-xl font-bold text-xs sm:text-sm shadow-md transition-all hover:scale-[1.02]"
          >
            + Pelanggan Baru
          </button>
        </div>
      </div>

      {/* RINGKASAN, PENCARIAN, FILTER & URUT */}
      <div className="p-4 pb-2 z-10 flex-shrink-0">
        <div className="max-w-5xl mx-auto space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 shadow-sm">
              <p className="text-[10px] font-bold text-slate-400 uppercase">Total Member</p>
              <p className="text-base sm:text-lg font-black text-slate-800">{statistik.totalMember.toLocaleString('id-ID')}</p>
            </div>
            <div className="bg-white rounded-xl border border-amber-200 px-3 py-2 shadow-sm">
              <p className="text-[10px] font-bold text-amber-600 uppercase">Total Poin Beredar</p>
              <p className="text-base sm:text-lg font-black text-amber-700">{statistik.totalPoin.toLocaleString('id-ID')} pt</p>
            </div>
            <div className="bg-white rounded-xl border border-emerald-200 px-3 py-2 shadow-sm">
              <p className="text-[10px] font-bold text-emerald-600 uppercase">Siap Tukar (≥10 pt)</p>
              <p className="text-base sm:text-lg font-black text-emerald-700">{statistik.siapTukar.toLocaleString('id-ID')} org</p>
            </div>
            <div className="bg-white rounded-xl border border-indigo-200 px-3 py-2 shadow-sm">
              <p className="text-[10px] font-bold text-indigo-600 uppercase">Memiliki WhatsApp</p>
              <p className="text-base sm:text-lg font-black text-indigo-700">{statistik.adaWa.toLocaleString('id-ID')} org</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={pencarian}
                onChange={(e) => setPencarian(e.target.value)}
                placeholder="🔍 Cari nomor (PLG-...), nama, HP, atau alamat..."
                className="w-full bg-white border border-slate-200 p-3 pr-10 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium shadow-sm outline-none text-sm"
              />
              {pencarian && (
                <button
                  onClick={() => setPencarian('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 font-black text-sm px-1"
                  title="Hapus pencarian"
                >
                  ✕
                </button>
              )}
            </div>
            <select
              value={urutan}
              onChange={(e) => setUrutan(e.target.value)}
              className="bg-white border border-slate-200 px-3 py-3 rounded-xl focus:ring-2 focus:ring-indigo-500 font-bold text-slate-700 shadow-sm outline-none text-xs sm:text-sm sm:w-52"
              aria-label="Urutkan pelanggan"
            >
              <option value="nomor">Urut: Nomor Pelanggan</option>
              <option value="poin_desc">Urut: Poin Tertinggi</option>
              <option value="belanja_desc">Urut: Belanja Tertinggi</option>
              <option value="nama_asc">Urut: Nama A–Z</option>
              <option value="terbaru">Urut: Pendaftar Terbaru</option>
            </select>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {daftarFilter.map(item => {
              const aktif = filterAktif === item.key
              return (
                <button
                  key={item.key}
                  onClick={() => setFilterAktif(item.key)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border ${
                    aktif
                      ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {item.label}{' '}
                  <span className={aktif ? 'text-amber-300' : 'text-slate-400'}>({item.count})</span>
                </button>
              )
            })}
            {(pencarian || filterAktif !== 'semua' || urutan !== 'nomor') && (
              <button
                onClick={() => {
                  setPencarian('')
                  setFilterAktif('semua')
                  setUrutan('nomor')
                }}
                className="px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap bg-red-50 text-red-600 border border-red-200 hover:bg-red-100"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* DAFTAR PELANGGAN */}
      <div className="flex-1 overflow-y-auto p-4 pt-2">
        <div className="max-w-5xl mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {dataTampil.length === 0 ? (
              <div className="col-span-full text-center py-12 text-slate-400 font-bold bg-white rounded-2xl border border-dashed border-slate-300">
                {pelangganList.length === 0
                  ? 'Belum ada data pelanggan.'
                  : 'Tidak ada pelanggan yang cocok dengan pencarian/filter.'}
              </div>
            ) : (
              dataTampil.map(p => {
                const poin = Number(p.poin) || 0
                const linkWa = buatLinkWa(p)
                const siapTukar = poin >= 10
                return (
                  <div
                    key={p.id}
                    className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex justify-between items-start gap-2 mb-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 mb-1">
                            <span className="inline-block bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-black px-2 py-0.5 rounded-md">
                              {p.nomor_pelanggan || 'TANPA NOMOR'}
                            </span>
                            {siapTukar && (
                              <span className="inline-block bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-black px-2 py-0.5 rounded-md">
                                Siap Tukar {formatRupiah(Math.floor(poin / 10) * 10000)}
                              </span>
                            )}
                          </div>
                          <h3 className="font-extrabold text-slate-800 text-lg uppercase tracking-tight leading-tight break-words">
                            {p.nama}
                          </h3>
                        </div>
                        <div
                          className={`px-3 py-1 rounded-lg text-center flex-shrink-0 border ${
                            siapTukar
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : 'bg-amber-100 text-amber-700 border-amber-200'
                          }`}
                        >
                          <p className="text-[9px] font-bold">POIN</p>
                          <p className="font-black text-lg leading-none">{poin}</p>
                        </div>
                      </div>

                      <div className="space-y-2 mt-3 border-t border-slate-100 pt-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-slate-600 flex items-center gap-2 min-w-0">
                            <span className="text-base shrink-0">📱</span>
                            <span className="truncate">{p.no_hp || 'Belum ada nomor'}</span>
                          </p>
                          {linkWa ? (
                            <a
                              href={linkWa}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 bg-green-500 hover:bg-green-600 text-white text-[11px] font-bold px-2.5 py-1 rounded-lg shadow-sm shrink-0 transition-colors"
                              title={`Chat WhatsApp ${p.nama}`}
                            >
                              <span>💬</span> WA
                            </a>
                          ) : (
                            p.no_hp ? (
                              <span className="text-[10px] font-bold text-red-500 shrink-0">No. tidak valid</span>
                            ) : null
                          )}
                        </div>
                        <p className="text-xs font-bold text-slate-600 flex items-start gap-2">
                          <span className="text-base leading-none shrink-0">📍</span>
                          <span className="line-clamp-2">{p.alamat || 'Belum ada alamat'}</span>
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] text-slate-400 font-bold">Total Belanja</p>
                        <p className="font-black text-emerald-600">{formatRupiah(p.total_belanja)}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          onClick={() => bukaRiwayatBelanja(p)}
                          className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold px-3 py-2 rounded-xl text-xs border border-indigo-200 transition-colors"
                        >
                          Riwayat
                        </button>
                        <button
                          onClick={() => bukaModalEdit(p)}
                          className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-3 py-2 rounded-xl text-xs transition-colors"
                        >
                          Edit
                        </button>
                        {isOwner && (
                          <button
                            onClick={() => handleHapus(p)}
                            className="bg-red-50 hover:bg-red-100 text-red-600 font-bold px-3 py-2 rounded-xl text-xs border border-red-100 transition-colors"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>

      {/* MODAL TAMBAH / EDIT PELANGGAN */}
      {showModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden max-h-[92vh] flex flex-col">
            <div className="bg-emerald-600 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg">{modalType === 'tambah' ? 'Tambah Pelanggan' : 'Edit Pelanggan'}</h3>
              <button
                onClick={() => !menyimpan && setShowModal(false)}
                className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold"
              >
                X
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Nomor Pelanggan <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.nomor_pelanggan}
                  onChange={e => setForm({ ...form, nomor_pelanggan: e.target.value.toUpperCase() })}
                  placeholder="Contoh: PLG-0001"
                  className="w-full bg-indigo-50/70 border border-indigo-200 p-3 rounded-xl focus:ring-2 focus:ring-indigo-500 font-black text-indigo-800 text-sm outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Nama Lengkap <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.nama}
                  onChange={e => setForm({ ...form, nama: e.target.value })}
                  placeholder="Nama pelanggan..."
                  className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:ring-2 focus:ring-emerald-500 font-bold text-slate-800 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nomor HP / WhatsApp</label>
                <input
                  type="tel"
                  value={form.no_hp}
                  onChange={e => setForm({ ...form, no_hp: e.target.value })}
                  placeholder="Contoh: 081234567890"
                  className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:ring-2 focus:ring-emerald-500 font-bold text-sm outline-none"
                />
                {form.no_hp && (
                  <p className={`text-[10px] font-bold mt-1 ${normalisasiNoWa(form.no_hp) ? 'text-green-600' : 'text-red-500'}`}>
                    {normalisasiNoWa(form.no_hp)
                      ? `Format WA: +${normalisasiNoWa(form.no_hp)}`
                      : 'Nomor terlalu pendek untuk tautan WhatsApp.'}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Alamat Pengiriman (Online)</label>
                <textarea
                  value={form.alamat}
                  onChange={e => setForm({ ...form, alamat: e.target.value })}
                  rows="2"
                  placeholder="Jalan, Desa, Kecamatan..."
                  className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl focus:ring-2 focus:ring-emerald-500 font-bold text-sm resize-none outline-none"
                />
              </div>

              {/* POIN & NOMINAL BELANJA: HANYA BISA DIUBAH ADMIN & OWNER, KASIR HANYA MELIHAT */}
              {isAdminOrOwner ? (
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200">
                    <label className="block text-[10px] font-bold text-emerald-800 mb-1 uppercase">Total Belanja (Rp)</label>
                    <input
                      type="number"
                      min="0"
                      value={form.total_belanja}
                      onChange={e => setForm({ ...form, total_belanja: e.target.value })}
                      className="w-full bg-white border border-emerald-300 p-2 rounded-lg font-black text-emerald-700 outline-none"
                    />
                  </div>
                  <div className="bg-amber-50 p-3 rounded-xl border border-amber-200">
                    <label className="block text-[10px] font-bold text-amber-800 mb-1 uppercase">Poin Member</label>
                    <input
                      type="number"
                      min="0"
                      value={form.poin}
                      onChange={e => setForm({ ...form, poin: e.target.value })}
                      className="w-full bg-white border border-amber-300 p-2 rounded-lg font-black text-amber-700 outline-none"
                    />
                  </div>
                </div>
              ) : (
                modalType === 'edit' && (
                  <div className="space-y-1.5 pt-2">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="bg-slate-100 p-3 rounded-xl border border-slate-200">
                        <span className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">Total Belanja</span>
                        <span className="font-black text-emerald-700 text-base">
                          {formatRupiah(form.total_belanja)}
                        </span>
                      </div>
                      <div className="bg-slate-100 p-3 rounded-xl border border-slate-200">
                        <span className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">Poin Member</span>
                        <span className="font-black text-amber-700 text-base">
                          {Number(form.poin) || 0} Poin
                        </span>
                      </div>
                    </div>
                    <p className="text-[10px] font-bold text-slate-400 text-center">
                      🔒 Perubahan poin &amp; nominal belanja hanya dapat dilakukan oleh Admin / Owner.
                    </p>
                  </div>
                )
              )}

              <button
                onClick={handleSimpan}
                disabled={menyimpan}
                className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-400 text-white py-3.5 rounded-xl font-bold shadow-md mt-2 transition-colors"
              >
                {menyimpan ? 'Menyimpan...' : 'Simpan Data Pelanggan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL RIWAYAT BELANJA */}
      {pelangganAktifRiwayat && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-[999] p-3 sm:p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-2xl overflow-hidden max-h-[92vh] flex flex-col">
            <div className="bg-indigo-700 p-4 flex justify-between items-start gap-3 text-white shrink-0">
              <div className="min-w-0">
                <p className="text-[10px] font-bold text-indigo-200 uppercase tracking-wider">
                  Riwayat Belanja • {pelangganAktifRiwayat.nomor_pelanggan || 'TANPA NOMOR'}
                </p>
                <h3 className="font-black text-lg uppercase truncate">{pelangganAktifRiwayat.nama}</h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {buatLinkWa(pelangganAktifRiwayat, ringkasanRiwayat) && (
                  <a
                    href={buatLinkWa(pelangganAktifRiwayat, ringkasanRiwayat)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-green-500 hover:bg-green-600 text-white px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 shadow-sm"
                  >
                    <span>💬</span> Chat WA
                  </a>
                )}
                <button
                  onClick={tutupRiwayatBelanja}
                  className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold"
                >
                  X
                </button>
              </div>
            </div>

            <div className="p-4 border-b border-slate-200 bg-slate-50 grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0">
              <div className="bg-white rounded-xl border border-slate-200 p-2.5">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Poin Saat Ini</p>
                <p className="font-black text-amber-600 text-base">{Number(pelangganAktifRiwayat.poin) || 0} pt</p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-2.5">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Total di Profil</p>
                <p className="font-black text-emerald-700 text-sm">{formatRupiah(pelangganAktifRiwayat.total_belanja)}</p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-2.5">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Nota Ditemukan</p>
                <p className="font-black text-indigo-700 text-base">{ringkasanRiwayat.jumlah} nota</p>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 p-2.5">
                <p className="text-[10px] font-bold text-slate-400 uppercase">Total Riwayat</p>
                <p className="font-black text-slate-800 text-sm">{formatRupiah(ringkasanRiwayat.totalOmset)}</p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-100">
              {loadingRiwayat ? (
                <div className="text-center py-12 text-slate-500 font-bold text-sm">
                  Memuat riwayat transaksi...
                </div>
              ) : errorRiwayat ? (
                <div className="text-center py-10 bg-red-50 border border-red-200 rounded-2xl text-red-600 font-bold text-sm px-4">
                  {errorRiwayat}
                </div>
              ) : riwayatList.length === 0 ? (
                <div className="text-center py-12 bg-white border border-dashed border-slate-300 rounded-2xl text-slate-400 font-bold text-sm px-4">
                  Belum ada transaksi yang tercatat untuk pelanggan ini.
                </div>
              ) : (
                riwayatList.map(trx => {
                  const items = Array.isArray(trx.items) ? trx.items : []
                  const isCampuran = trx.metode === 'Campuran'
                  return (
                    <div key={trx.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
                      <div className="flex flex-wrap justify-between items-start gap-2 border-b border-slate-100 pb-2">
                        <div>
                          <p className="text-xs font-black text-slate-800">{formatTanggalJam(trx.tanggal)}</p>
                          <p className="text-[11px] font-semibold text-slate-500">
                            Petugas: {trx.petugas || trx.kasir || '-'} • {trx.jenis_penjualan || 'Eceran'}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="inline-block bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-black px-2 py-0.5 rounded-md">
                            {trx.metode || 'Tunai'}
                          </span>
                          {isCampuran && (
                            <p className="text-[10px] font-semibold text-slate-500 mt-0.5">
                              Tunai {formatRupiah(trx.omset_tunai)} + {trx.metode_non_tunai || 'Non-Tunai'} {formatRupiah(trx.omset_non_tunai)}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1">
                        {items.length === 0 ? (
                          <p className="text-xs text-slate-400 italic">Tidak ada rincian item.</p>
                        ) : (
                          items.map((item, idx) => (
                            <div key={idx} className="flex justify-between items-start gap-2 text-xs">
                              <div className="min-w-0 text-slate-700">
                                <span className="font-bold">{item.nama || 'Item'}</span>{' '}
                                <span className="text-slate-500">
                                  ({getQtyTampilItem(item)} {getLabelSatuanItem(item)})
                                </span>
                                {item.is_bonus && (
                                  <span className="ml-1 inline-block bg-amber-100 text-amber-700 text-[9px] font-black px-1.5 py-0.5 rounded">
                                    BONUS
                                  </span>
                                )}
                              </div>
                              <span className="font-bold text-slate-700 shrink-0">
                                {item.is_bonus ? 'Gratis' : formatRupiah(getSubtotalItem(item))}
                              </span>
                            </div>
                          ))
                        )}
                      </div>

                      <div className="border-t border-slate-100 pt-2 flex flex-wrap justify-between items-end gap-2">
                        <div className="space-y-0.5 text-[11px] font-semibold text-slate-500">
                          {(Number(trx.diskon) || 0) > 0 && (
                            <p>
                              Diskon{Number(trx.diskon_persen) > 0 ? ` (${trx.diskon_persen}%)` : ''}: -{formatRupiah(trx.diskon)}
                            </p>
                          )}
                          {(Number(trx.potongan_poin) || 0) > 0 && (
                            <p className="text-amber-700">Potongan Poin: -{formatRupiah(trx.potongan_poin)}</p>
                          )}
                          {(Number(trx.selisih_pembulatan) || 0) !== 0 && (
                            <p>
                              Pembulatan: {Number(trx.selisih_pembulatan) > 0 ? '+' : ''}
                              {formatRupiah(trx.selisih_pembulatan)}
                            </p>
                          )}
                          {(Number(trx.poin_didapat) > 0 || Number(trx.poin_dipakai) > 0) && (
                            <p className="text-indigo-700 font-bold">
                              Poin: +{Number(trx.poin_didapat) || 0} / -{Number(trx.poin_dipakai) || 0}
                              {trx.sisa_poin !== undefined && trx.sisa_poin !== null ? ` (Sisa: ${trx.sisa_poin})` : ''}
                            </p>
                          )}
                        </div>
                        <div className="text-right">
                          <p className="text-[10px] font-bold text-slate-400 uppercase">Total Nota</p>
                          <p className="text-base font-black text-emerald-700">{formatRupiah(trx.omset)}</p>
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            <div className="p-3 bg-white border-t border-slate-200 flex justify-between items-center text-[11px] text-slate-500 shrink-0">
              <span>
                Riwayat poin: +{ringkasanRiwayat.totalPoinDidapat} / -{ringkasanRiwayat.totalPoinDipakai} pt
              </span>
              <button
                onClick={tutupRiwayatBelanja}
                className="bg-slate-800 hover:bg-slate-900 text-white font-bold px-4 py-2 rounded-xl text-xs"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default Pelanggan
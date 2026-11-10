import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, addDoc, doc, updateDoc } from 'firebase/firestore'
import { onAuthStateChanged } from 'firebase/auth'
import { db, auth } from '../firebase'
import Swal from 'sweetalert2'

function Kanvas() {
  const navigate = useNavigate()
  
  const [outletList, setOutletList] = useState([])
  const [produkJadiList, setProdukJadiList] = useState([])
  
  const [userAktif, setUserAktif] = useState(localStorage.getItem('userNama') || 'Owner')
  const userRole = localStorage.getItem('userRole') || 'Sales'

  const [pengaturanBonus, setPengaturanBonus] = useState({
    mode: 'Global',
    targetGlobal: 100,
    targetRoll: 10,
    targetSpray: 10
  })

  const [filterKabupaten, setFilterKabupaten] = useState('')
  const [filterKecamatan, setFilterKecamatan] = useState('')
  const [outletTerpilih, setOutletTerpilih] = useState('')
  
  const [keranjangLaku, setKeranjangLaku] = useState([])
  const [produkPilih, setProdukPilih] = useState('')
  const [qtyLaku, setQtyLaku] = useState('')
  const [qtyTitipBaru, setQtyTitipBaru] = useState('')
  const [qtyRetur, setQtyRetur] = useState('')

  const [mobileView, setMobileView] = useState('input') 

  const [fiturPengeluaran, setFiturPengeluaran] = useState(false)
  const [showModalPengeluaran, setShowModalPengeluaran] = useState(false)
  const [formPengeluaran, setFormPengeluaran] = useState({ nominal: '', keterangan: 'Bensin / Solar' })

  // FITUR BARU: Loading state untuk Tas Sales
  const [isMencariIsiTas, setIsMencariIsiTas] = useState(true)

  const amanUserAktif = userAktif.replace(/[\/~*\[\]]/g, '_')

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      const namaDariMemory = localStorage.getItem('userNama')
      if (namaDariMemory) {
        setUserAktif(namaDariMemory)
      } else if (user) {
        setUserAktif(user.displayName || user.email.split('@')[0])
      }
    })

    const unsubPengaturan = onSnapshot(doc(db, 'pengaturan', 'bonus'), (docSnap) => {
      if (docSnap.exists()) {
        const d = docSnap.data()
        setPengaturanBonus({
          mode: d.mode_bonus_outlet || 'Global',
          targetGlobal: d.target_bonus_global || d.target || 100, 
          targetRoll: d.target_bonus_roll || 10,
          targetSpray: d.target_bonus_spray || 10
        })
      }
    })

    const unsubFitur = onSnapshot(doc(db, 'pengaturan', 'fitur_sales'), (docSnap) => {
      if (docSnap.exists()) setFiturPengeluaran(docSnap.data().izin_pengeluaran || false)
    })

    const unsubOutlet = onSnapshot(collection(db, 'outlets'), (snapshot) => {
      setOutletList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })
    
    const unsubProduk = onSnapshot(collection(db, 'produk'), (snapshot) => {
      const semua = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
      setProdukJadiList(semua.filter(p => (p.kategori || '').trim() === 'Produk Jadi'))
      // Matikan loading saat data produk sudah tiba dari server
      setIsMencariIsiTas(false)
    })
    
    return () => { unsubOutlet(); unsubProduk(); unsubPengaturan(); unsubFitur(); unsubAuth() }
  }, [])

  const listKabupatenUnik = [...new Set(outletList.map(o => o.kabupaten).filter(Boolean))]
  const listKecamatanSesuaiKab = [...new Set(outletList.filter(o => o.kabupaten === filterKabupaten).map(o => o.kecamatan).filter(Boolean))]
  const listOutletSesuaiKec = outletList.filter(o => o.kabupaten === filterKabupaten && o.kecamatan === filterKecamatan)

  const outletData = outletList.find(o => o.id === outletTerpilih)
  
  let teksTargetTitle = ""
  let teksSisaLagi = ""
  
  if (outletData) {
    if (pengaturanBonus.mode === 'Global') {
      const terjualTotal = outletData.total_terjual || 0
      const sisa = pengaturanBonus.targetGlobal - (terjualTotal % pengaturanBonus.targetGlobal)
      teksTargetTitle = `Target: ${pengaturanBonus.targetGlobal} Pcs`
      teksSisaLagi = `${sisa} pcs lagi`
    } else {
      const terjualRoll = outletData.total_terjual_roll || 0
      const terjualSpray = outletData.total_terjual_spray || 0
      const sisaRoll = pengaturanBonus.targetRoll - (terjualRoll % pengaturanBonus.targetRoll)
      const sisaSpray = pengaturanBonus.targetSpray - (terjualSpray % pengaturanBonus.targetSpray)
      
      teksTargetTitle = `Tgt Roll: ${pengaturanBonus.targetRoll} | Spray: ${pengaturanBonus.targetSpray}`
      teksSisaLagi = `Roll: -${sisaRoll} | Spray: -${sisaSpray}`
    }
  }

  const produkYangDipilih = produkJadiList.find(p => p.id === produkPilih)
  
  const dataTitipanOutlet = outletData?.titipan_aktif?.find(t => {
    if (t.id === produkPilih) return true;
    if (t.nama && produkYangDipilih) {
      const tNama = t.nama.toLowerCase();
      const pNama = produkYangDipilih.nama.toLowerCase();
      return tNama === pNama || (tNama.includes('roll') && pNama.includes('roll')) || (tNama.includes('spray') && pNama.includes('spray'));
    }
    return false;
  });
  
  const maksimalSisaTitipan = dataTitipanOutlet ? dataTitipanOutlet.qty : 0
  const isInputTerkunci = !produkPilih || maksimalSisaTitipan === 0

  // PERBAIKAN LOGIKA: Memastikan parsing angka stabil
  const getStokPribadi = (produk) => {
    if (!produk || !produk.stok_sales_detail) return 0
    const keyYangCocok = Object.keys(produk.stok_sales_detail).find(k => k.trim().toLowerCase() === amanUserAktif.trim().toLowerCase())
    return keyYangCocok ? parseInt(produk.stok_sales_detail[keyYangCocok], 10) || 0 : 0
  }

  const barangBawaanSales = produkJadiList
    .filter(p => getStokPribadi(p) > 0)
    .sort((a, b) => a.nama.localeCompare(b.nama)) // Urutkan abjad agar rapi

  const tambahCatatan = () => {
    if (!produkPilih || (!qtyLaku && !qtyTitipBaru && !qtyRetur)) {
      return Swal.fire({ icon: 'warning', text: 'Pilih produk dan isi minimal salah satu (laku / titip / retur).' })
    }
    
    const produk = produkYangDipilih
    const lakuInt = parseInt(qtyLaku) || 0
    const titipInt = parseInt(qtyTitipBaru) || 0
    const returInt = parseInt(qtyRetur) || 0 

    const stokPribadi = getStokPribadi(produk)
    const barangDiKeranjang = keranjangLaku.find(i => i.id === produk.id && !i.isBonusCustom)
    const sudahDititipDiKeranjang = barangDiKeranjang ? barangDiKeranjang.titip_baru : 0

    if ((titipInt + sudahDititipDiKeranjang) > stokPribadi) {
      return Swal.fire({ icon: 'error', title: 'Stok Tas/Box Kurang!', text: `Stok bawaan di tas Anda hanya tersisa ${stokPribadi} pcs.` })
    }

    if ((lakuInt + returInt) > maksimalSisaTitipan) {
      return Swal.fire({ 
        icon: 'error', 
        title: 'Input Tidak Valid!', 
        html: `Laku (${lakuInt}) + Retur (${returInt}) = <b>${lakuInt + returInt} pcs</b>.<br/>Sisa titipan di outlet ini hanya <b>${maksimalSisaTitipan} pcs</b>.` 
      })
    }

    const keranjangBaru = keranjangLaku.filter(i => i.id !== produk.id || i.isBonusCustom)
    keranjangBaru.push({
      ...produk, laku: lakuInt, titip_baru: titipInt, retur: returInt, subtotal: lakuInt * produk.jual
    })
    setKeranjangLaku(keranjangBaru)

    setProdukPilih(''); setQtyLaku(''); setQtyTitipBaru(''); setQtyRetur('')
    const Toast = Swal.mixin({ toast: true, position: 'top-end', showConfirmButton: false, timer: 1000 })
    Toast.fire({ icon: 'success', title: 'Ditambahkan ke nota' })
  }

  const beriBonusCustom = async () => {
    const sisaStokDiTas = {}
    produkJadiList.forEach(p => { sisaStokDiTas[p.id] = getStokPribadi(p) })
    
    keranjangLaku.forEach(item => {
      if (item.isBonusCustom) sisaStokDiTas[item.id] -= item.laku
      else sisaStokDiTas[item.id] -= item.titip_baru
    })

    const opsiBonus = {}
    produkJadiList.forEach(p => {
      if (sisaStokDiTas[p.id] > 0) opsiBonus[p.id] = `${p.nama} (Sisa di Tas: ${sisaStokDiTas[p.id]})`
    })

    if (Object.keys(opsiBonus).length === 0) {
      return Swal.fire({ icon: 'error', title: 'Tas Kosong', text: 'Tidak ada barang di tas Anda yang bisa dijadikan bonus.' })
    }

    const { value: selectedId } = await Swal.fire({
      title: '🎁 Beri Bonus Bebas',
      text: 'Pilih parfum dari tas Anda untuk diberikan gratis ke pelanggan/outlet ini:',
      input: 'select',
      inputOptions: opsiBonus,
      inputPlaceholder: '-- Pilih Parfum --',
      showCancelButton: true,
      confirmButtonText: 'Berikan Gratis',
      inputValidator: (val) => { if (!val) return 'Pilih parfum terlebih dahulu!' }
    })

    if (selectedId) {
      const prodBonus = produkJadiList.find(p => p.id === selectedId)
      
      const keranjangBaru = [...keranjangLaku]
      keranjangBaru.push({
        ...prodBonus, 
        nama: `🎁 BONUS: ${prodBonus.nama}`, 
        laku: 1, 
        titip_baru: 0, 
        retur: 0, 
        jual: 0, 
        subtotal: 0,
        isBonusCustom: true 
      })
      setKeranjangLaku(keranjangBaru)
      Swal.fire({ toast: true, position: 'top-end', icon: 'success', title: 'Bonus berhasil dimasukkan tagihan', showConfirmButton: false, timer: 1500 })
    }
  }

  const tarikSemuaTitipan = () => {
    if (!outletData || !outletData.titipan_aktif || outletData.titipan_aktif.length === 0) {
      return Swal.fire('Kosong', 'Tidak ada barang titipan yang bisa ditarik di outlet ini.', 'info')
    }

    Swal.fire({
      title: 'Tarik Semua Barang?',
      text: 'Fitur ini akan menarik seluruh barang titipan ke dalam tas Anda (sebagai Retur) karena outlet ini akan ditutup atau berhenti berlangganan.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#94a3b8',
      confirmButtonText: 'Ya, Tarik Semua'
    }).then((result) => {
      if (result.isConfirmed) {
        const keranjangBaru = [...keranjangLaku]

        outletData.titipan_aktif.forEach(titipan => {
          if (titipan.qty > 0) {
            const prodDb = produkJadiList.find(p => {
              if (p.id === titipan.id) return true;
              const pNama = p.nama.toLowerCase();
              const tNama = titipan.nama.toLowerCase();
              return pNama === tNama || (pNama.includes('roll') && tNama.includes('roll')) || (pNama.includes('spray') && tNama.includes('spray'));
            });
            
            if (prodDb) {
              const idxAda = keranjangBaru.findIndex(k => k.id === prodDb.id && !k.isBonusCustom)
              if (idxAda >= 0) keranjangBaru.splice(idxAda, 1)

              keranjangBaru.push({
                ...prodDb,
                laku: 0,
                titip_baru: 0,
                retur: titipan.qty,
                subtotal: 0
              })
            }
          }
        })
        setKeranjangLaku(keranjangBaru)
        Swal.fire('Berhasil ditarik!', 'Seluruh sisa barang telah masuk ke tagihan sebagai Retur. Silakan simpan tagihan untuk mereset stok outlet.', 'success')
      }
    })
  }

  const hapusCatatan = (index) => {
    const baru = [...keranjangLaku]
    baru.splice(index, 1)
    setKeranjangLaku(baru)
  }

  const totalTagihan = keranjangLaku.reduce((sum, item) => sum + item.subtotal, 0)
  
  const totalLakuPcs = keranjangLaku.filter(i => !i.isBonusCustom).reduce((sum, item) => sum + item.laku, 0)
  const totalReturPcs = keranjangLaku.reduce((sum, item) => sum + item.retur, 0)
  const totalLaba = keranjangLaku.reduce((sum, item) => sum + (item.laku * ((item.jual || 0) - (item.modal || 0))), 0)

  const formatRibuan = (angka) => {
    const raw = angka.toString().replace(/\D/g, '')
    return raw ? parseInt(raw, 10).toLocaleString('id-ID') : ''
  }

  const simpanPengeluaran = async () => {
    const nom = parseInt(formPengeluaran.nominal.replace(/\D/g, '')) || 0
    if (nom <= 0) return Swal.fire('Error', 'Nominal pengeluaran tidak valid!', 'error')
    if (!formPengeluaran.keterangan) return Swal.fire('Error', 'Keterangan wajib diisi!', 'error')

    Swal.showLoading()
    try {
      await addDoc(collection(db, 'pengeluaran_sales'), {
        tanggal: new Date().toISOString(),
        petugas: userAktif,
        nominal: nom,
        keterangan: formPengeluaran.keterangan,
        status_setoran: false 
      })
      Swal.fire('Tersimpan', `${formPengeluaran.keterangan} Rp ${nom.toLocaleString('id-ID')} berhasil dicatat. Uang setoran Anda otomatis berkurang di rekap.`, 'success')
      setShowModalPengeluaran(false)
      setFormPengeluaran({ nominal: '', keterangan: 'Bensin / Solar' })
    } catch (err) {
      Swal.fire('Gagal', err.message, 'error')
    }
  }

  const prosesPenagihan = async () => {
    if (keranjangLaku.length === 0) return
    
    const hanyaBonusCustom = keranjangLaku.every(i => i.isBonusCustom)
    if (!outletData && !hanyaBonusCustom) {
      return Swal.fire('Error', 'Silakan pilih outlet terlebih dahulu (kecuali jika hanya memberikan Bonus Custom).', 'error')
    }

    let listBonusTargetTerpilih = [] 
    let namaSemuaBonus = []
    let dataUpdateOutlet = {} 
    
    let totalLakuRoll = 0
    let totalLakuSpray = 0
    
    keranjangLaku.forEach(item => {
      if (!item.isBonusCustom) {
        const nama = item.nama.toLowerCase()
        if (nama.includes('roll')) totalLakuRoll += item.laku
        else if (nama.includes('spray')) totalLakuSpray += item.laku
      } else {
        namaSemuaBonus.push(item.nama)
      }
    })

    if (outletData) {
      if (pengaturanBonus.mode === 'Global') {
        const totalTerjualLama = outletData.total_terjual || 0
        const hutangBonusLama = outletData.bonus_terhutang || 0
        const totalBaru = totalTerjualLama + totalLakuPcs
        
        const bonusBaruTercipta = Math.floor(totalBaru / pengaturanBonus.targetGlobal) - Math.floor(totalTerjualLama / pengaturanBonus.targetGlobal)
        
        let totalPerluBonus = hutangBonusLama + bonusBaruTercipta
        let sisaHutangBonus = totalPerluBonus

        if (totalPerluBonus > 0) {
          for (let i = 0; i < totalPerluBonus; i++) {
            const sisaStokDiTas = {}
            produkJadiList.forEach(p => { sisaStokDiTas[p.id] = getStokPribadi(p) })
            keranjangLaku.forEach(item => { 
              if (item.isBonusCustom) sisaStokDiTas[item.id] -= item.laku
              else sisaStokDiTas[item.id] -= item.titip_baru 
            })
            listBonusTargetTerpilih.forEach(b => { sisaStokDiTas[b.id] -= 1 })

            const opsiBonus = {}
            produkJadiList.forEach(p => {
              if (sisaStokDiTas[p.id] > 0) opsiBonus[p.id] = `${p.nama} (Sisa: ${sisaStokDiTas[p.id]})`
            })

            if (Object.keys(opsiBonus).length === 0) {
              await Swal.fire({ icon: 'info', title: 'Stok Tas Habis!', text: `Tidak ada sisa barang di tas Anda. Sisa ${sisaHutangBonus} bonus dicatat sebagai HUTANG BONUS.` })
              break; 
            }

            const konfirmasi = await Swal.fire({
              title: '🎁 PEMBERIAN BONUS TARGET!',
              html: `Pilih produk untuk <b>Bonus ke-${i+1}</b> dari total pencapaian ${totalPerluBonus} bonus yang berhak dipilih Outlet:`,
              icon: 'warning', input: 'select', inputOptions: opsiBonus, inputPlaceholder: '-- Pilih Produk Bonus --',
              showCancelButton: true, confirmButtonText: 'Berikan Bonus', cancelButtonText: 'Nanti Saja (Hutang)',
              inputValidator: (value) => { if (!value) return 'Pilih produk atau klik Nanti Saja' },
              allowOutsideClick: false
            })
            
            if (konfirmasi.isConfirmed && konfirmasi.value) {
              const pId = konfirmasi.value
              const pData = produkJadiList.find(p => p.id === pId)
              listBonusTargetTerpilih.push(pData)
              namaSemuaBonus.push(`🎁 BONUS: ${pData.nama}`)
              sisaHutangBonus-- 
            } else {
              await Swal.fire('Dicatat!', `Sisa ${sisaHutangBonus} bonus dicatat sebagai Hutang untuk kunjungan berikutnya.`, 'info')
              break; 
            }
          }
        }
        dataUpdateOutlet = { total_terjual: totalBaru, bonus_terhutang: sisaHutangBonus }

      } else {
        const terjualRollLama = outletData.total_terjual_roll || 0
        const hutangRollLama = outletData.bonus_terhutang_roll || 0
        const totalBaruRoll = terjualRollLama + totalLakuRoll
        
        const terjualSprayLama = outletData.total_terjual_spray || 0
        const hutangSprayLama = outletData.bonus_terhutang_spray || 0
        const totalBaruSpray = terjualSprayLama + totalLakuSpray

        const bonusBaruRoll = Math.floor(totalBaruRoll / pengaturanBonus.targetRoll) - Math.floor(terjualRollLama / pengaturanBonus.targetRoll)
        const bonusBaruSpray = Math.floor(totalBaruSpray / pengaturanBonus.targetSpray) - Math.floor(terjualSprayLama / pengaturanBonus.targetSpray)
        
        let totalPerluBonusRoll = hutangRollLama + bonusBaruRoll
        let totalPerluBonusSpray = hutangSprayLama + bonusBaruSpray
        
        let sisaHutangRoll = totalPerluBonusRoll
        let sisaHutangSpray = totalPerluBonusSpray

        const prosesBonusSpesifik = async (jenis, jumlahPerluBonus, sisaHutang, setterHutang) => {
          for (let i = 0; i < jumlahPerluBonus; i++) {
            const sisaStokDiTas = {}
            produkJadiList.forEach(p => { sisaStokDiTas[p.id] = getStokPribadi(p) })
            keranjangLaku.forEach(item => { 
              if (item.isBonusCustom) sisaStokDiTas[item.id] -= item.laku
              else sisaStokDiTas[item.id] -= item.titip_baru 
            })
            listBonusTargetTerpilih.forEach(b => { sisaStokDiTas[b.id] -= 1 })

            const opsiBonus = {}
            produkJadiList.forEach(p => {
              if (sisaStokDiTas[p.id] > 0 && p.nama.toLowerCase().includes(jenis)) {
                opsiBonus[p.id] = `${p.nama} (Sisa: ${sisaStokDiTas[p.id]})`
              }
            })

            if (Object.keys(opsiBonus).length === 0) {
              await Swal.fire({ icon: 'info', title: `Stok ${jenis.toUpperCase()} di Tas Habis!`, text: `Sisa ${sisaHutang} bonus dicatat sebagai HUTANG BONUS ${jenis.toUpperCase()}.` })
              break; 
            }

            const konfirmasi = await Swal.fire({
              title: `🎁 BONUS ${jenis.toUpperCase()} TARGET!`,
              html: `Pilih produk untuk <b>Bonus ke-${i+1}</b> dari total pencapaian ${jumlahPerluBonus} bonus ${jenis.toUpperCase()} yang didapat Outlet:`,
              icon: 'warning', input: 'select', inputOptions: opsiBonus, inputPlaceholder: '-- Pilih Produk Bonus --',
              showCancelButton: true, confirmButtonText: 'Berikan Bonus', cancelButtonText: 'Nanti Saja (Hutang)',
              inputValidator: (value) => { if (!value) return 'Pilih produk atau klik Nanti Saja' },
              allowOutsideClick: false
            })
            
            if (konfirmasi.isConfirmed && konfirmasi.value) {
              const pId = konfirmasi.value
              const pData = produkJadiList.find(p => p.id === pId)
              listBonusTargetTerpilih.push(pData)
              namaSemuaBonus.push(`🎁 BONUS: ${pData.nama}`)
              sisaHutang-- 
            } else {
              await Swal.fire('Dicatat!', `Sisa ${sisaHutang} bonus dicatat sebagai Hutang ${jenis.toUpperCase()}.`, 'info')
              break; 
            }
          }
          setterHutang(sisaHutang)
        }

        if (totalPerluBonusRoll > 0) {
          await prosesBonusSpesifik('roll', totalPerluBonusRoll, sisaHutangRoll, (sisa) => sisaHutangRoll = sisa)
        }
        if (totalPerluBonusSpray > 0) {
          await prosesBonusSpesifik('spray', totalPerluBonusSpray, sisaHutangSpray, (sisa) => sisaHutangSpray = sisa)
        }

        dataUpdateOutlet = {
          total_terjual_roll: totalBaruRoll, bonus_terhutang_roll: sisaHutangRoll,
          total_terjual_spray: totalBaruSpray, bonus_terhutang_spray: sisaHutangSpray,
          total_terjual: (outletData.total_terjual || 0) + totalLakuPcs 
        }
      }
    }

    try {
      Swal.fire({ title: 'Memproses Transaksi...', allowOutsideClick: false, didOpen: () => Swal.showLoading() })
      
      let finalItemsLaporan = keranjangLaku.map(i => ({ 
        nama: i.nama, qty: i.laku, retur: i.retur, titip_baru: i.titip_baru, 
        kategori: 'Produk Jadi', jual: i.jual, modal: i.modal 
      }))

      let totalModalBonusTarget = 0
      listBonusTargetTerpilih.forEach(b => {
        totalModalBonusTarget += (b.modal || 0)
        finalItemsLaporan.push({
          nama: `🎁 BONUS: ${b.nama}`, qty: 1, retur: 0, titip_baru: 0, 
          kategori: 'Produk Jadi', jual: 0, modal: b.modal
        })
      })

      const finalLaba = totalLaba - totalModalBonusTarget

      await addDoc(collection(db, 'transaksi'), {
        tanggal: new Date().toISOString(), sumber: 'Kanvas (Lapangan)', petugas: userAktif, metode: 'Tunai',
        omset: totalTagihan, laba: finalLaba, 
        pelanggan: outletData ? outletData.nama_toko : 'Pelanggan Free (Bonus Custom)', 
        total_retur: totalReturPcs,
        items: finalItemsLaporan,
        bonus_diberikan: namaSemuaBonus.length > 0 ? namaSemuaBonus.join(', ') : '-'
      })

      if (outletData) {
        let titipanBaru = [...(outletData.titipan_aktif || [])]
        keranjangLaku.forEach(item => {
          if (!item.isBonusCustom) {
            let idx = titipanBaru.findIndex(t => {
              if (t.id === item.id) return true;
              const tNama = (t.nama || '').toLowerCase();
              const iNama = (item.nama || '').toLowerCase();
              return tNama === iNama || (tNama.includes('roll') && iNama.includes('roll')) || (tNama.includes('spray') && iNama.includes('spray'));
            });

            if (idx >= 0) {
              titipanBaru[idx].qty = titipanBaru[idx].qty - item.laku - item.retur + item.titip_baru
              titipanBaru[idx].id = item.id 
              titipanBaru[idx].nama = item.nama 
            } else {
              if (item.titip_baru > 0) titipanBaru.push({ id: item.id, nama: item.nama, qty: item.titip_baru })
            }
          }
        })
        titipanBaru = titipanBaru.filter(t => t.qty > 0) 
        dataUpdateOutlet.titipan_aktif = titipanBaru
        
        await updateDoc(doc(db, 'outlets', outletData.id), dataUpdateOutlet)
      }

      const perubahanProduk = {}
      keranjangLaku.forEach(item => {
        if (!perubahanProduk[item.id]) perubahanProduk[item.id] = { titip_baru: 0, retur: 0, bonus: 0 }
        
        if (item.isBonusCustom) {
          perubahanProduk[item.id].bonus += item.laku
        } else {
          perubahanProduk[item.id].titip_baru += item.titip_baru
          perubahanProduk[item.id].retur += item.retur
        }
      })
      
      listBonusTargetTerpilih.forEach(b => {
        if (!perubahanProduk[b.id]) perubahanProduk[b.id] = { titip_baru: 0, retur: 0, bonus: 0 }
        perubahanProduk[b.id].bonus += 1
      })

      for (const productId of Object.keys(perubahanProduk)) {
        const rekapan = perubahanProduk[productId]
        const dataAsli = produkJadiList.find(p => p.id === productId)
        
        const amanNamaUserAktif = userAktif.replace(/[\/~*\[\]]/g, '_')
        const keySalesDb = Object.keys(dataAsli.stok_sales_detail || {}).find(k => k.trim().toLowerCase() === amanNamaUserAktif.trim().toLowerCase())
        const stokPribadiLama = keySalesDb ? dataAsli.stok_sales_detail[keySalesDb] : 0
        const totalKeluarTas = rekapan.titip_baru + rekapan.bonus

        const keyUntukUpdate = keySalesDb || amanNamaUserAktif

        let dataUpdate = { 
          stok_sales: dataAsli.stok_sales - totalKeluarTas, 
          [`stok_sales_detail.${keyUntukUpdate}`]: stokPribadiLama - totalKeluarTas 
        }
        
        if (rekapan.retur > 0) dataUpdate.stok_gudang = dataAsli.stok_gudang + rekapan.retur
        await updateDoc(doc(db, 'produk', productId), dataUpdate)
      }

      Swal.fire({ icon: 'success', title: 'Berhasil!', text: 'Tagihan tersimpan dengan aman.' })
      
      setOutletTerpilih('')
      setKeranjangLaku([])
      setMobileView('input')
    } catch (error) { Swal.fire({ icon: 'error', title: 'Gagal', text: error.message }) }
  }

  return (
    <div className="h-screen flex flex-col bg-slate-100 font-sans relative overflow-hidden">
      
      <div className="bg-white shadow-sm p-4 flex justify-between items-center z-10 flex-shrink-0">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg></button>
          <h1 className="text-xl font-bold text-indigo-900 tracking-wide hidden sm:block">Kunjungan Kanvas</h1>
        </div>
        <div className="flex gap-2">
          <button onClick={beriBonusCustom} className="bg-gradient-to-r from-amber-500 to-orange-500 text-white px-3 py-1 rounded-full font-bold text-xs shadow-sm flex items-center gap-1 hover:shadow-md transition-all active:scale-95">
            <span>🎁</span> Bonus
          </button>
          <div className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full font-bold text-xs border border-blue-200 shadow-sm flex items-center">Mode Lapangan</div>
        </div>
      </div>

      <div className="md:hidden flex bg-white p-2 border-b border-slate-200 gap-2 flex-shrink-0 z-10 shadow-sm">
        <button onClick={() => setMobileView('input')} className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition-all shadow-sm ${mobileView === 'input' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-500'}`}>🏪 Info & Kunjungan</button>
        <button onClick={() => setMobileView('nota')} className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition-all relative shadow-sm ${mobileView === 'nota' ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500'}`}>
          🧾 Nota Tagihan {keranjangLaku.length > 0 && <span className="absolute -top-2 -right-2 bg-red-500 text-white text-[10px] px-2 py-1 rounded-full shadow-md animate-bounce">{keranjangLaku.length}</span>}
        </button>
      </div>

      <div className="flex-1 overflow-hidden flex flex-col md:flex-row p-2 md:p-3 gap-2 md:gap-4">
        
        <div className={`w-full md:w-7/12 h-full flex-col gap-3 overflow-y-auto ${mobileView === 'input' ? 'flex' : 'hidden md:flex'}`}>
          
          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 shrink-0">
            <div className="flex justify-between items-start mb-2">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-0.5">Bertugas Sebagai:</label>
                <h3 className="font-black text-blue-800 text-lg leading-none">{userAktif}</h3>
              </div>
              <span className="bg-slate-100 text-slate-400 px-2 py-1 rounded-md text-[10px] font-bold border border-slate-200">🔒 TERKUNCI</span>
            </div>
            
            <div className="mt-3 pt-3 border-t border-slate-100">
              <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase">📦 Rincian Isi Tas/Box:</label>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {/* TAMPILAN LOADING ANIMASI ISI TAS */}
                {isMencariIsiTas ? (
                  <span className="text-xs font-bold text-slate-400 bg-slate-50 px-3 py-1 rounded border border-slate-200 flex items-center gap-2">
                    <span className="animate-spin text-lg leading-none">⏳</span> Mengecek isi tas...
                  </span>
                ) : barangBawaanSales.length === 0 ? (
                  <span className="text-xs font-bold text-red-400 bg-red-50 px-2 py-1 rounded border border-red-100">Tas Kosong</span>
                ) : (
                  barangBawaanSales.map(b => (
                    <div key={b.id} className="bg-purple-50 border border-purple-200 px-2.5 py-1.5 rounded-lg text-xs font-bold text-purple-700 whitespace-nowrap flex gap-1.5 items-center shadow-sm">
                      <span className="text-purple-900">{b.nama}</span>
                      <span className="bg-purple-200 text-purple-900 px-1.5 py-0.5 rounded text-[10px]">{getStokPribadi(b)}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {fiturPengeluaran && (
              <button 
                onClick={() => setShowModalPengeluaran(true)} 
                className="mt-4 w-full bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <span>⛽</span> Catat Pengeluaran Lapangan
              </button>
            )}
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4 flex flex-col gap-3 shrink-0">
            <label className="block text-sm font-bold text-slate-800">2. Cari Outlet Tujuan</label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select value={filterKabupaten} onChange={e => {setFilterKabupaten(e.target.value); setFilterKecamatan(''); setOutletTerpilih('')}} className="w-full bg-slate-50 border p-2.5 rounded-lg text-sm font-bold">
                <option value="">-- Kabupaten --</option>
                {listKabupatenUnik.map(kab => <option key={kab} value={kab}>{kab}</option>)}
              </select>
              <select value={filterKecamatan} onChange={e => {setFilterKecamatan(e.target.value); setOutletTerpilih('')}} disabled={!filterKabupaten} className="w-full bg-slate-50 border p-2.5 rounded-lg text-sm font-bold disabled:opacity-50">
                <option value="">-- Kecamatan --</option>
                {listKecamatanSesuaiKab.map(kec => <option key={kec} value={kec}>{kec}</option>)}
              </select>
              <select value={outletTerpilih} onChange={e => setOutletTerpilih(e.target.value)} disabled={!filterKecamatan} className="w-full bg-indigo-50 border border-indigo-200 p-2.5 rounded-lg text-sm font-bold text-indigo-800 disabled:opacity-50">
                <option value="">-- Outlet --</option>
                {listOutletSesuaiKec.map(o => <option key={o.id} value={o.id}>{o.nama_toko}</option>)}
              </select>
            </div>
            
            {outletData && (
              <div className="mt-2 bg-slate-50 border border-slate-200 rounded-xl p-3 animate-in fade-in">
                <div className="flex justify-between items-center border-b border-slate-200 pb-2 mb-2">
                  <span className="font-bold text-slate-600 text-xs uppercase tracking-wider flex items-center gap-1">
                    Laporan Outlet <span className="bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded text-[8px] border border-amber-300">Mode: {pengaturanBonus.mode}</span>
                  </span>
                  
                  <button 
                    onClick={tarikSemuaTitipan} 
                    className="bg-red-50 hover:bg-red-100 text-red-600 px-3 py-1 rounded text-[10px] font-black transition-colors border border-red-200 shadow-sm"
                  >
                    Tarik Semua (Tutup Outlet)
                  </button>
                </div>
                
                {pengaturanBonus.mode === 'Global' ? (
                  outletData.bonus_terhutang > 0 && (
                    <div className="bg-red-50 border border-red-200 p-2.5 rounded-lg mb-3 flex items-center justify-between animate-pulse">
                      <span className="text-[10px] font-black text-red-600 uppercase">🚨 Hutang Bonus (Bebas)!</span>
                      <span className="font-black text-red-700 bg-red-200 px-2 py-0.5 rounded text-xs">{outletData.bonus_terhutang} pcs</span>
                    </div>
                  )
                ) : (
                  ((outletData.bonus_terhutang_roll || 0) > 0 || (outletData.bonus_terhutang_spray || 0) > 0) && (
                    <div className="bg-red-50 border border-red-200 p-2.5 rounded-lg mb-3 flex items-center justify-between animate-pulse">
                      <span className="text-[10px] font-black text-red-600 uppercase">🚨 Hutang Bonus!</span>
                      <div className="flex gap-1">
                        {(outletData.bonus_terhutang_roll || 0) > 0 && <span className="font-black text-red-700 bg-red-200 px-1.5 py-0.5 rounded text-[10px]">Roll: {outletData.bonus_terhutang_roll}</span>}
                        {(outletData.bonus_terhutang_spray || 0) > 0 && <span className="font-black text-red-700 bg-red-200 px-1.5 py-0.5 rounded text-[10px]">Spray: {outletData.bonus_terhutang_spray}</span>}
                      </div>
                    </div>
                  )
                )}

                <div className="flex justify-between items-center mb-3">
                  <div>
                    <p className="text-[10px] text-slate-500 font-bold">Total Laku (Akumulasi)</p>
                    <p className="text-xl font-black text-indigo-600">{outletData.total_terjual || 0} <span className="text-xs">pcs</span></p>
                  </div>
                  
                  <div className="text-right">
                    <p className="text-[10px] text-slate-500 font-bold mb-0.5">{teksTargetTitle}</p>
                    <p className="text-xl font-black text-emerald-500 leading-tight">
                      {teksSisaLagi}
                    </p>
                  </div>
                </div>

                <div className="bg-white p-2 rounded border border-slate-200">
                  <p className="text-[10px] font-bold text-slate-400 mb-1.5 uppercase">📦 Barang Tersisa di Outlet Ini (Minggu Lalu):</p>
                  {(!outletData.titipan_aktif || outletData.titipan_aktif.length === 0) ? (
                    <p className="text-xs font-bold text-slate-400">Tidak ada stok titipan.</p>
                  ) : (
                    <ul className="space-y-1 max-h-24 overflow-y-auto">
                      {outletData.titipan_aktif.map((t, idx) => (
                        <li key={idx} className="flex justify-between text-xs font-bold text-slate-700 bg-slate-50 p-1.5 rounded">
                          <span>{t.nama}</span>
                          <span className="text-indigo-600">{t.qty} pcs</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className={`bg-white rounded-xl shadow-sm border border-slate-200 p-4 transition-opacity mb-4 shrink-0 ${outletTerpilih ? 'opacity-100' : 'opacity-50 pointer-events-none'}`}>
            <label className="block text-sm font-bold text-slate-800 mb-3">3. Tagih & Titip Barang Baru</label>
            <div className="space-y-3">
              <select value={produkPilih} onChange={e => {setProdukPilih(e.target.value); setQtyLaku(''); setQtyRetur('')}} className="w-full bg-slate-50 border border-slate-300 p-3 rounded-xl font-bold text-sm">
                <option value="" disabled>-- Pilih Produk (Dari Tas/Box) --</option>
                {produkJadiList.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.nama} (Sisa di Tas: {getStokPribadi(p)})
                  </option>
                ))}
              </select>
              
              {produkPilih && isInputTerkunci && (
                 <p className="text-[10px] text-red-500 font-bold px-1">*Barang ini belum pernah dititipkan. Kolom Laku & Retur dikunci.</p>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div className={`p-2 rounded-xl border transition-colors ${isInputTerkunci ? 'bg-slate-100 border-slate-200' : 'bg-blue-50 border-blue-200'}`}>
                  <label className={`block text-[9px] font-bold mb-1 uppercase text-center ${isInputTerkunci ? 'text-slate-400' : 'text-blue-800'}`}>Terjual</label>
                  <input type="text" inputMode="numeric" disabled={isInputTerkunci} value={qtyLaku} onChange={e => setQtyLaku(e.target.value)} placeholder="0" className={`w-full bg-white border p-2 rounded-lg font-black outline-none text-center ${isInputTerkunci ? 'text-slate-400 cursor-not-allowed' : 'border-blue-300 text-blue-700'}`} />
                </div>
                
                <div className="bg-amber-50 p-2 rounded-xl border border-amber-200">
                  <label className="block text-[9px] font-bold text-amber-800 mb-1 uppercase text-center">Titip Baru</label>
                  <input type="text" inputMode="numeric" value={qtyTitipBaru} onChange={e => setQtyTitipBaru(e.target.value)} placeholder="0" className="w-full bg-white border border-amber-300 p-2 rounded-lg font-black text-amber-700 outline-none text-center" />
                </div>

                <div className={`p-2 rounded-xl border transition-colors ${isInputTerkunci ? 'bg-slate-100 border-slate-200' : 'bg-red-50 border-red-200'}`}>
                  <label className={`block text-[9px] font-bold mb-1 uppercase text-center ${isInputTerkunci ? 'text-slate-400' : 'text-red-800'}`}>Retur/Tarik</label>
                  <input type="text" inputMode="numeric" disabled={isInputTerkunci} value={qtyRetur} onChange={e => setQtyRetur(e.target.value)} placeholder="0" className={`w-full bg-white border p-2 rounded-lg font-black outline-none text-center ${isInputTerkunci ? 'text-slate-400 cursor-not-allowed' : 'border-red-300 text-red-700'}`} />
                </div>
              </div>
              <button onClick={tambahCatatan} className="w-full bg-slate-800 hover:bg-slate-900 text-white py-3 rounded-xl font-bold text-sm shadow-md transition-all">
                + Tambah ke Tagihan
              </button>
            </div>
          </div>
        </div>

        <div className={`w-full md:w-5/12 bg-white rounded-2xl shadow-sm border border-slate-200 flex-col h-full overflow-hidden ${mobileView === 'nota' ? 'flex' : 'hidden md:flex'}`}>
          <div className="bg-blue-600 p-3 text-white flex justify-between items-center flex-shrink-0">
            <h2 className="font-bold text-sm">Nota Tagihan Lapangan</h2>
            <span className="bg-blue-800 px-2 py-0.5 rounded text-[10px] font-bold">{keranjangLaku.length} Item</span>
          </div>

          <div className="flex-1 overflow-y-auto p-2 bg-slate-50 space-y-2">
            {keranjangLaku.length === 0 ? (
              <p className="text-center text-slate-400 font-bold py-10 text-xs">Belum ada rincian tagihan.</p>
            ) : (
              keranjangLaku.map((item, index) => (
                <div key={index} className={`bg-white border p-2.5 rounded-xl shadow-sm relative animate-in slide-in-from-right-2 ${item.isBonusCustom ? 'border-amber-300 bg-amber-50' : 'border-slate-200'}`}>
                  <button onClick={() => hapusCatatan(index)} className="absolute top-2 right-2 text-red-400 hover:text-red-600 font-black text-[10px] bg-red-50 px-1.5 py-0.5 rounded">X</button>
                  <h4 className={`font-bold text-xs w-[85%] truncate mb-1.5 ${item.isBonusCustom ? 'text-amber-800' : 'text-slate-800'}`}>{item.nama}</h4>
                  
                  {!item.isBonusCustom ? (
                    <div className="grid grid-cols-3 gap-1.5 text-[9px]">
                      <div className="bg-blue-50 p-1 rounded text-blue-800 font-bold border border-blue-100 flex justify-between">
                        <span>Laku:</span> <span>{item.laku}</span>
                      </div>
                      <div className="bg-amber-50 p-1 rounded text-amber-800 font-bold border border-amber-100 flex justify-between">
                        <span>Titip:</span> <span>{item.titip_baru}</span>
                      </div>
                      <div className="bg-red-50 p-1 rounded text-red-800 font-bold border border-red-100 flex justify-between">
                        <span>Retur:</span> <span>{item.retur}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[10px] font-bold text-amber-600 bg-amber-100/50 p-1 rounded text-center border border-amber-200">
                      Free Item Dikeluarkan: {item.laku} pcs
                    </div>
                  )}

                  <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex justify-between items-center">
                    <span className="text-[10px] text-slate-500 font-bold">Subtotal</span>
                    <span className="font-black text-indigo-700 text-xs">Rp {item.subtotal.toLocaleString('id-ID')}</span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="bg-white p-3 border-t border-slate-200 shadow-[0_-10px_15px_-3px_rgba(0,0,0,0.05)] flex-shrink-0">
            <div className="flex justify-between items-center mb-1 text-[11px] font-bold text-slate-500">
              <span>Total Laku Hari Ini</span>
              <span className="bg-slate-100 px-2 py-0.5 rounded">{totalLakuPcs} pcs</span>
            </div>
            <div className="flex justify-between items-end mb-3 pt-1 border-t border-slate-100">
              <span className="font-extrabold text-slate-800 text-sm">TOTAL TAGIHAN</span>
              <span className="font-black text-xl text-indigo-700 tracking-tight">Rp {totalTagihan.toLocaleString('id-ID')}</span>
            </div>
            <button 
              onClick={prosesPenagihan} 
              disabled={keranjangLaku.length === 0}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white py-3 rounded-xl font-bold text-sm shadow-md transition-transform hover:-translate-y-0.5"
            >
              SIMPAN TAGIHAN & REKAP
            </button>
          </div>
        </div>

      </div>

      {showModalPengeluaran && (
        <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white rounded-[24px] shadow-2xl w-full max-w-sm animate-in fade-in zoom-in duration-200 overflow-hidden flex flex-col">
            <div className="bg-orange-500 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg flex items-center gap-2"><span>⛽</span> Catat Pengeluaran</h3>
              <button onClick={() => setShowModalPengeluaran(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>
            
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Keperluan</label>
                <select 
                  value={formPengeluaran.keterangan} 
                  onChange={e => setFormPengeluaran({...formPengeluaran, keterangan: e.target.value})} 
                  className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-bold text-sm outline-none focus:border-orange-500"
                >
                  <option value="Bensin / Solar">Bensin / Solar</option>
                  <option value="Uang Parkir">Uang Parkir</option>
                  <option value="Tambal Ban / Servis">Tambal Ban / Servis</option>
                  <option value="Beli Air / Konsumsi">Beli Air / Konsumsi</option>
                </select>
              </div>
              
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Nominal Terpakai (Rp)</label>
                <input 
                  type="text" 
                  inputMode="numeric" 
                  value={formPengeluaran.nominal} 
                  onChange={e => setFormPengeluaran({...formPengeluaran, nominal: formatRibuan(e.target.value)})} 
                  placeholder="Contoh: 20.000" 
                  className="w-full bg-slate-50 border border-slate-200 p-3 rounded-xl font-black text-2xl text-slate-800 outline-none focus:border-orange-500" 
                />
              </div>

              <button 
                onClick={simpanPengeluaran} 
                className="w-full bg-orange-500 hover:bg-orange-600 text-white py-3.5 rounded-xl font-bold shadow-md mt-4 transition-colors"
              >
                Simpan Pengeluaran
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  )
}

export default Kanvas
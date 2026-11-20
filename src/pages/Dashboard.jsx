import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy, doc, getDoc, addDoc, updateDoc } from 'firebase/firestore'
import { auth, db } from '../firebase'
import { signOut, updatePassword } from 'firebase/auth'
import Swal from 'sweetalert2'

function Dashboard() {
  const navigate = useNavigate()
  
  const userRole = localStorage.getItem('userRole') || 'Sales'
  const userNama = localStorage.getItem('userNama') || 'Pegawai'

  const isInvestor = userRole === 'Investor'
  const isOwner = userRole === 'Owner' || userRole === 'Super Admin'
  const isKasir = userRole === 'Kasir'

  const [transaksiHariIni, setTransaksiHariIni] = useState([])
  const [pengeluaranHariIni, setPengeluaranHariIni] = useState([])
  const [logoToko, setLogoToko] = useState('')

  const [pengaturanKasir, setPengaturanKasir] = useState({
    gaji_pokok_kasir: 500000,
    uang_makan_harian: 15000,
    bonus_omset_bulanan: 100000,
    target_omset_bulanan: 15000000,
    min_jam_kerja_kasir: 8 
  })
  
  const [pengaturanSalesHRD, setPengaturanSalesHRD] = useState({
    siklus_gaji_sales: 'Bulanan', 
    gaji_pokok_sales: 2500000,
    uang_makan_sales: 15000,
    syarat_um_sales_harian: 1500000,
    target_sales_t1: 50000000, bonus_sales_t1: 1500000,
    target_sales_t2: 40000000, bonus_sales_t2: 1000000,
    target_sales_t3: 35000000, bonus_sales_t3: 700000,
  })

  const [targetBonus, setTargetBonus] = useState({ mode: 'Pcs', target: 50, hadiahPcs: 1 })
  const [transaksiSalesAllTime, setTransaksiSalesAllTime] = useState([])

  const [absensiBulanIni, setAbsensiBulanIni] = useState([])
  const [statusAbsenHariIni, setStatusAbsenHariIni] = useState(null)
  
  const [omsetSalesBulanIni, setOmsetSalesBulanIni] = useState(0)
  const [omsetTokoSiklusIni, setOmsetTokoSiklusIni] = useState(0)
  const [tampilModePegawai, setTampilModePegawai] = useState(false)
  
  const [viewLaba, setViewLaba] = useState(false)

  const hour = new Date().getHours()
  const sapaan = hour < 11 ? 'Selamat Pagi' : hour < 15 ? 'Selamat Siang' : hour < 18 ? 'Selamat Sore' : 'Selamat Malam'
  
  const tanggalHariIni = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  const tanggalTampil = new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
  
  const dLocal = new Date()
  const yearStr = dLocal.getFullYear()
  const monthStr = String(dLocal.getMonth() + 1).padStart(2, '0')
  const dateStr = String(dLocal.getDate()).padStart(2, '0')
  const todayStr = `${yearStr}-${monthStr}-${dateStr}` 

  const getFilterSiklusSekarang = () => {
    const today = new Date()
    let currentMonth = today.getMonth()
    let currentYear = today.getFullYear()
    if (today.getDate() < 15) currentMonth -= 1
    const startDate = new Date(currentYear, currentMonth, 15, 0, 0, 0)
    const endDate = new Date(currentYear, currentMonth + 1, 14, 23, 59, 59, 999)
    return { startDate, endDate }
  }

  const getFilterBulanKalender = () => {
    const today = new Date()
    const startDate = new Date(today.getFullYear(), today.getMonth(), 1, 0, 0, 0)
    const endDate = new Date(today.getFullYear(), today.getMonth() + 1, 0, 23, 59, 59, 999)
    return { startDate, endDate }
  }

  const hitungHariKerja = (startDate, endDate) => {
    let workingDays = 0
    let currentDate = new Date(startDate)
    while (currentDate <= endDate) {
      if (currentDate.getDay() !== 0) workingDays++
      currentDate.setDate(currentDate.getDate() + 1)
    }
    return workingDays
  }

  useEffect(() => {
    const fetchPengaturan = async () => {
      const docToko = await getDoc(doc(db, 'pengaturan', 'toko'))
      if (docToko.exists()) setLogoToko(docToko.data().logo_url || '')

      if (isInvestor) return 

      const docBonus = await getDoc(doc(db, 'pengaturan', 'bonus'))
      if (docBonus.exists()) {
        setTargetBonus({
          mode: docBonus.data().mode_target_sales || 'Pcs',
          target: docBonus.data().target_sales || 50,
          hadiahPcs: docBonus.data().bonus_sales_pcs || 1
        })
      }

      const docKasir = await getDoc(doc(db, 'pengaturan', 'kasir'))
      if (docKasir.exists()) {
        setPengaturanKasir({
          gaji_pokok_kasir: docKasir.data().gaji_pokok_kasir || 500000,
          uang_makan_harian: docKasir.data().uang_makan_harian || 15000,
          bonus_omset_bulanan: docKasir.data().bonus_omset_bulanan || 100000,
          target_omset_bulanan: docKasir.data().target_omset_bulanan || 15000000,
          min_jam_kerja_kasir: docKasir.data().min_jam_kerja_kasir || 8
        })
      }

      let settingHRDSales = { siklus_gaji_sales: 'Bulanan' } 
      const docSalesHrd = await getDoc(doc(db, 'pengaturan', 'sales_hrd'))
      if (docSalesHrd.exists()) {
        const d = docSalesHrd.data()
        settingHRDSales = d
        setPengaturanSalesHRD({
          siklus_gaji_sales: d.siklus_gaji_sales || 'Bulanan',
          gaji_pokok_sales: d.gaji_pokok_sales || 2500000,
          uang_makan_sales: d.uang_makan_sales || 15000,
          syarat_um_sales_harian: d.syarat_um_sales_harian || 1500000,
          target_sales_t1: d.target_sales_t1 || 50000000, bonus_sales_t1: d.bonus_sales_t1 || 1500000,
          target_sales_t2: d.target_sales_t2 || 40000000, bonus_sales_t2: d.bonus_sales_t2 || 1000000,
          target_sales_t3: d.target_sales_t3 || 35000000, bonus_sales_t3: d.bonus_sales_t3 || 700000
        })
      }

      const rangeKasir = getFilterSiklusSekarang()
      const rangeSales = (settingHRDSales.siklus_gaji_sales === '15-14') ? getFilterSiklusSekarang() : getFilterBulanKalender()
      const targetRange = isKasir ? rangeKasir : rangeSales

      const unsubTrx = onSnapshot(query(collection(db, 'transaksi'), orderBy('tanggal', 'desc')), (snapshot) => {
        const semua = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
        
        if (isInvestor) {
          setTransaksiHariIni(semua.filter(t => t.tanggal.startsWith(todayStr) && t.sumber && t.sumber.includes('Toko')))
        } else {
          setTransaksiHariIni(semua.filter(t => t.tanggal.startsWith(todayStr)))
          
          const trxSalesSaya = semua.filter(t => t.sumber === 'Kanvas (Lapangan)' && (t.petugas || '').trim().toLowerCase() === userNama.trim().toLowerCase())
          setTransaksiSalesAllTime(trxSalesSaya)

          const trxSayaSiklusIni = semua.filter(t => {
            if ((t.petugas || '').trim().toLowerCase() !== userNama.trim().toLowerCase()) return false;
            if (!t.tanggal) return false;
            const tglTrx = new Date(t.tanggal)
            return tglTrx >= targetRange.startDate && tglTrx <= targetRange.endDate
          })
          setOmsetSalesBulanIni(trxSayaSiklusIni.reduce((sum, t) => sum + (t.omset || 0), 0))
          // Total omzet gabungan seluruh kasir (Toko) pada siklus 15-14
          const trxTokoSiklusIni = semua.filter(t => {
            if (!t.sumber || !t.sumber.includes('Toko')) return false;
            if (!t.tanggal) return false;
            const tglTrx = new Date(t.tanggal)
            return tglTrx >= rangeKasir.startDate && tglTrx <= rangeKasir.endDate
          })
          setOmsetTokoSiklusIni(trxTokoSiklusIni.reduce((sum, t) => sum + (Number(t.omset) || 0), 0))
        }
      })

      let unsubPeng = () => {}; let unsubAbsen = () => {};

      if (!isInvestor) {
        unsubPeng = onSnapshot(collection(db, 'pengeluaran_sales'), (snapshot) => {
          const semua = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
          setPengeluaranHariIni(semua.filter(p => p.tanggal.startsWith(todayStr)))
        })

        unsubAbsen = onSnapshot(collection(db, 'absensi'), (snapshot) => {
          const semua = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))
          
          const absenSayaSiklusIni = semua.filter(a => {
            if (a.user !== userNama) return false;
            if (!a.tanggal) return false;
            const tglAbsenDb = new Date(a.tanggal) 
            return tglAbsenDb >= targetRange.startDate && tglAbsenDb <= targetRange.endDate
          })
          
          setAbsensiBulanIni(absenSayaSiklusIni)
          
          const absenHariIni = absenSayaSiklusIni.find(a => a.tanggal === todayStr)
          setStatusAbsenHariIni(absenHariIni || null)
        })
      }
      return () => { unsubTrx(); unsubPeng(); unsubAbsen() }
    }
    
    fetchPengaturan()
  }, [userNama, todayStr, isInvestor, isKasir])

  let totalHariKerja = 0
  if (isKasir) {
    const range = getFilterSiklusSekarang()
    totalHariKerja = hitungHariKerja(range.startDate, range.endDate)
  } else {
    const range = (pengaturanSalesHRD.siklus_gaji_sales === '15-14') ? getFilterSiklusSekarang() : getFilterBulanKalender()
    totalHariKerja = hitungHariKerja(range.startDate, range.endDate)
  }

  const trxSaleskuHariIni = transaksiHariIni.filter(t => (t.petugas || '').trim().toLowerCase() === userNama.trim().toLowerCase())
  const omsetSaleskuHariIni = trxSaleskuHariIni.reduce((sum, t) => sum + (t.omset || 0), 0)
  
  const isUangMakanCairHariIni = omsetSaleskuHariIni >= pengaturanSalesHRD.syarat_um_sales_harian
  const hariMasuk = absensiBulanIni.length
  const hariUangMakanCair = absensiBulanIni.filter(a => a.uang_makan_cair === true).length
  
  const uangMakanTerkumpulSales = hariMasuk * pengaturanSalesHRD.uang_makan_sales
  const porsiGajiPokokSales = (hariMasuk / totalHariKerja) * pengaturanSalesHRD.gaji_pokok_sales

  let bonusSalesNominal = 0
  let tierDicapai = 0
  if (omsetSalesBulanIni >= pengaturanSalesHRD.target_sales_t1) {
    bonusSalesNominal = pengaturanSalesHRD.bonus_sales_t1; tierDicapai = 1;
  } else if (omsetSalesBulanIni >= pengaturanSalesHRD.target_sales_t2) {
    bonusSalesNominal = pengaturanSalesHRD.bonus_sales_t2; tierDicapai = 2;
  } else if (omsetSalesBulanIni >= pengaturanSalesHRD.target_sales_t3) {
    bonusSalesNominal = pengaturanSalesHRD.bonus_sales_t3; tierDicapai = 3;
  }
  const estimasiTotalGajiSales = porsiGajiPokokSales + uangMakanTerkumpulSales + bonusSalesNominal

  const porsiGajiPokokKasir = (hariMasuk / totalHariKerja) * pengaturanKasir.gaji_pokok_kasir
  const uangMakanTerkumpulKasir = hariUangMakanCair * pengaturanKasir.uang_makan_harian
  const dptBonusOmsetKasir = omsetTokoSiklusIni >= pengaturanKasir.target_omset_bulanan
  const bonusOmsetNominalKasir = dptBonusOmsetKasir ? pengaturanKasir.bonus_omset_bulanan : 0
  const estimasiTotalGajiKasir = porsiGajiPokokKasir + uangMakanTerkumpulKasir + bonusOmsetNominalKasir

  const handleAbsen = () => {
    if (!statusAbsenHariIni) {
      Swal.fire({
        title: 'Konfirmasi Absen Masuk',
        text: 'Apakah Anda yakin ingin melakukan Absen Masuk (Clock In) sekarang?',
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#10b981',
        cancelButtonColor: '#94a3b8',
        confirmButtonText: 'Ya, Absen Sekarang',
        cancelButtonText: 'Batal'
      }).then((res) => {
        if (res.isConfirmed) {
          Swal.fire({ title: 'Mencari Sinyal GPS...', text: 'Mohon izinkan akses lokasi.', allowOutsideClick: false, didOpen: () => Swal.showLoading() })
          if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(async (position) => {
              try {
                await addDoc(collection(db, 'absensi'), { user: userNama, tanggal: todayStr, waktu_masuk: new Date().toLocaleTimeString('id-ID'), lokasi_masuk: `${position.coords.latitude}, ${position.coords.longitude}`, waktu_pulang: null, uang_makan_cair: false })
                Swal.fire('Hadir!', 'Absen masuk berhasil dikunci dengan koordinat GPS Anda.', 'success')
              } catch (error) { Swal.fire('Error', error.message, 'error') }
            }, () => Swal.fire('GPS Ditolak!', 'Izinkan akses lokasi (Location/GPS) di perangkat untuk Absen Masuk!', 'error'))
          } else { Swal.fire('Tidak Mendukung', 'Browser Anda tidak memiliki fitur GPS.', 'error') }
        }
      })
    } else if (!statusAbsenHariIni.waktu_pulang) {
      const isPegawaiLapangan = userRole === 'Sales' || isOwner;
      let dapatUangMakan = false;
      let judulPopup = 'Konfirmasi Absen Pulang';
      let ikonPopup = 'question';
      let warnaTombol = '#10b981';
      let teksTombolYa = 'Ya, Absen Pulang';
      let teksTombolBatal = 'Batal';
      let isiHtml = '';

      if (isPegawaiLapangan) {
        dapatUangMakan = isUangMakanCairHariIni;
        ikonPopup = dapatUangMakan ? 'question' : 'warning';
        warnaTombol = dapatUangMakan ? '#10b981' : '#f59e0b';
        isiHtml = `
          <div style="text-align:left; font-size:13px; line-height:1.6;">
            <p style="margin-bottom:10px;">Jam kerja lapangan hari ini telah selesai.</p>
            ${
              dapatUangMakan
                ? `<div style="background:#ecfdf5; border:1px solid #a7f3d0; color:#065f46; padding:12px; border-radius:12px; font-weight:bold;">
                     ✅ Target omzet harian tercapai.<br/>Uang Makan Rp ${formatRupiah(pengaturanSalesHRD.uang_makan_sales)} CAIR.
                   </div>`
                : `<div style="background:#fef2f2; border:1px solid #fecaca; color:#991b1b; padding:12px; border-radius:12px; font-weight:bold;">
                     ❌ Target omzet harian (Rp ${formatRupiah(pengaturanSalesHRD.syarat_um_sales_harian)}) tidak terpenuhi.<br/>
                     Uang Makan TIDAK cair. Apakah Anda yakin ingin absen pulang sekarang?
                   </div>`
            }
          </div>
        `;
      } else {
        // Hitung durasi kerja kasir (jam & menit) agar sinkron dengan Absensi.jsx
        const rawMasuk = (statusAbsenHariIni.waktu_masuk || '00:00').replace(/\./g, ':').split(':');
        const jamMasuk = parseInt(rawMasuk[0], 10) || 0;
        const menitMasuk = parseInt(rawMasuk[1], 10) || 0;

        const timeSekarang = new Date();
        const jamPulangPreview = timeSekarang.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });

        let totalMenitKerja = ((timeSekarang.getHours() * 60) + timeSekarang.getMinutes()) - ((jamMasuk * 60) + menitMasuk);
        if (totalMenitKerja < 0) totalMenitKerja += 24 * 60;

        const jamKerja = Math.floor(totalMenitKerja / 60);
        const menitKerja = totalMenitKerja % 60;
        const labelDurasi = `${jamKerja} jam ${menitKerja} menit`;

        const batasMinimalJam = Number(pengaturanKasir.min_jam_kerja_kasir) || 8;
        const batasMinimalMenit = batasMinimalJam * 60;

        dapatUangMakan = totalMenitKerja >= batasMinimalMenit;

        if (dapatUangMakan) {
          judulPopup = 'Konfirmasi Absen Pulang';
          ikonPopup = 'question';
          warnaTombol = '#10b981';
          teksTombolYa = 'Ya, Absen Pulang';
          isiHtml = `
            <div style="text-align:left; font-size:13px; line-height:1.6;">
              <div style="background:#f8fafc; border:1px solid #e2e8f0; padding:12px; border-radius:12px; margin-bottom:12px;">
                <div style="display:flex; justify-content:space-between;"><span>Jam Masuk:</span><b>${statusAbsenHariIni.waktu_masuk}</b></div>
                <div style="display:flex; justify-content:space-between;"><span>Jam Pulang:</span><b>${jamPulangPreview}</b></div>
                <div style="display:flex; justify-content:space-between; border-top:1px dashed #cbd5e1; margin-top:6px; padding-top:6px;">
                  <span>Durasi Kerja:</span><b style="color:#4f46e5;">⏱️ ${labelDurasi}</b>
                </div>
              </div>
              <div style="background:#ecfdf5; border:1px solid #a7f3d0; color:#065f46; padding:12px; border-radius:12px; font-weight:bold;">
                ✅ Target minimal (${batasMinimalJam} jam) terpenuhi!<br/>
                Anda MENDAPATKAN Uang Makan Rp ${formatRupiah(pengaturanKasir.uang_makan_harian)}.
              </div>
            </div>
          `;
        } else {
          const kurangMenit = Math.max(0, batasMinimalMenit - totalMenitKerja);
          const kurangJam = Math.floor(kurangMenit / 60);
          const sisaKurangMenit = kurangMenit % 60;
          const labelKurang = `${kurangJam > 0 ? `${kurangJam} jam ` : ''}${sisaKurangMenit} menit`;

          judulPopup = 'Perhatian! Jam Kerja Kurang';
          ikonPopup = 'warning';
          warnaTombol = '#ef4444';
          teksTombolYa = 'Ya, Tetap Pulang';
          teksTombolBatal = 'Batal, Lanjut Kerja';
          isiHtml = `
            <div style="text-align:left; font-size:13px; line-height:1.6;">
              <div style="background:#f8fafc; border:1px solid #e2e8f0; padding:12px; border-radius:12px; margin-bottom:12px;">
                <div style="display:flex; justify-content:space-between;"><span>Jam Masuk:</span><b>${statusAbsenHariIni.waktu_masuk}</b></div>
                <div style="display:flex; justify-content:space-between;"><span>Jam Pulang:</span><b>${jamPulangPreview}</b></div>
                <div style="display:flex; justify-content:space-between; border-top:1px dashed #cbd5e1; margin-top:6px; padding-top:6px;">
                  <span>Durasi Kerja:</span><b style="color:#d97706;">⏱️ ${labelDurasi}</b>
                </div>
                <div style="display:flex; justify-content:space-between; font-size:11px; color:#64748b; margin-top:2px;">
                  <span>Syarat Minimal:</span><b>${batasMinimalJam} jam (kurang ${labelKurang})</b>
                </div>
              </div>
              <div style="background:#fef2f2; border:1px solid #fecaca; color:#991b1b; padding:12px; border-radius:12px; font-weight:bold;">
                ❌ Target mendapatkan uang makan tidak terpenuhi.<br/>
                Jika Anda pulang sekarang, Uang Makan TIDAK cair. Apakah Anda yakin?
              </div>
            </div>
          `;
        }
      }

      Swal.fire({
        title: judulPopup,
        html: isiHtml,
        icon: ikonPopup,
        showCancelButton: true,
        confirmButtonColor: warnaTombol,
        cancelButtonColor: '#94a3b8',
        confirmButtonText: teksTombolYa,
        cancelButtonText: teksTombolBatal
      }).then(async (result) => {
        if (result.isConfirmed) {
          await updateDoc(doc(db, 'absensi', statusAbsenHariIni.id), {
            waktu_pulang: new Date().toLocaleTimeString('id-ID'),
            uang_makan_cair: dapatUangMakan
          })
          Swal.fire('Selamat Istirahat!', 'Absen pulang berhasil direkam.', 'success')
        }
      })
    }
  }

  const formatRupiah = (angka) => Math.round(angka).toLocaleString('id-ID')
  
  const handleLogout = () => {
    Swal.fire({ title: 'Keluar Aplikasi?', icon: 'warning', showCancelButton: true, confirmButtonColor: '#ef4444', confirmButtonText: 'Ya' })
    .then(async (res) => { if (res.isConfirmed) { await signOut(auth); localStorage.clear(); navigate('/') } })
  }
  const handleGantiPassword = async () => { 
    const { value: newPassword } = await Swal.fire({ title: 'Ganti Password', input: 'password', inputLabel: 'Masukkan password baru Anda', inputPlaceholder: 'Minimal 6 karakter', showCancelButton: true, confirmButtonText: 'Simpan Password', inputValidator: (value) => { if (!value || value.length < 6) return 'Password minimal 6 karakter!' } })
    if (newPassword) {
      try {
        const user = auth.currentUser;
        if (user) { await updatePassword(user, newPassword); Swal.fire('Berhasil!', 'Password telah diperbarui.', 'success') }
      } catch (error) { Swal.fire('Gagal', 'Pastikan Anda baru saja login sebelum mengganti password.', 'error') }
    }
  }

  const trxTokoHariIni = transaksiHariIni.filter(t => t.sumber && t.sumber.includes('Toko'))
  const trxLapanganHariIni = transaksiHariIni.filter(t => t.sumber === 'Kanvas (Lapangan)')

  const omsetTokoHariIni = trxTokoHariIni.reduce((sum, t) => sum + (t.omset || 0), 0)
  const omsetLapanganHariIni = trxLapanganHariIni.reduce((sum, t) => sum + (t.omset || 0), 0)
  
  const labaTokoHariIni = trxTokoHariIni.reduce((sum, t) => sum + (t.laba_bersih || 0), 0)
  const hakOwnerToko = labaTokoHariIni * 0.6
  
  const labaLapangan = trxLapanganHariIni.reduce((sum, t) => sum + ((t.omset || 0) - (t.modal || 0)), 0)
  const totalPengeluaran = pengeluaranHariIni.reduce((sum, p) => sum + (p.nominal || 0), 0)

  const trxItemsTerjualInvestor = trxTokoHariIni.reduce((sum, trx) => {
    return sum + (trx.items ? trx.items.reduce((s, i) => s + (Number(i.qty) || 0), 0) : 0)
  }, 0)

  const kategoriMenuOwner = [
    { judul: 'Manajemen Stok & Gudang', icon: '📦', menu: [ { title: 'Stok Gudang', desc: 'Produk & Bahan', icon: '📦', path: '/gudang', color: 'from-blue-400 to-indigo-500' } ] },
    { judul: 'Bagian Kasir', icon: '🛒', menu: [ { title: 'Mesin Kasir', desc: 'Transaksi Toko', icon: '💻', path: '/pos', color: 'from-sky-400 to-blue-500' }, { title: 'Pelanggan', desc: 'Data Member', icon: '👥', path: '/pelanggan', color: 'from-teal-400 to-emerald-500' }, { title: 'Absensi Kasir', desc: 'Pantau Kehadiran', icon: '⏰', path: '/absensi', color: 'from-amber-400 to-orange-500' } ] },
    { judul: 'Bagian Lapangan', icon: '🛵', menu: [ { title: 'Kanvas Lapangan', desc: 'Tagih & Titip', icon: '🚗', path: '/kanvas', color: 'from-indigo-400 to-purple-500' }, { title: 'Data Outlet', desc: 'Radar Outlet', icon: '🏪', path: '/outlet', color: 'from-blue-400 to-blue-600' }, { title: 'Rekap Setoran', desc: 'Cek Tagihan', icon: '📝', path: '/rekap-sales', color: 'from-emerald-400 to-teal-500' }, { title: 'Absensi Lapangan', desc: 'GPS & Kehadiran', icon: '📍', path: '/absensi', color: 'from-rose-400 to-red-500' } ] },
    { judul: 'Bagian Sales', icon: '👔', menu: [ { title: 'Kinerja Sales', desc: 'Leaderboard', icon: '🏆', path: '/sales', color: 'from-yellow-400 to-orange-500' }, { title: 'Pantau Tas Sales', desc: 'Tarik Sisa & Uang', icon: '🎒', path: '/setoran-sales', color: 'from-orange-400 to-red-500' } ] },
    { judul: 'Bagian Laporan', icon: '📈', menu: [ { title: 'Laporan Umum', desc: 'Omset & Laba', icon: '📊', path: '/laporan', color: 'from-rose-400 to-red-500' } ] },
    { judul: 'Akun Owner', icon: '👑', menu: [ { title: 'Bagi Hasil', desc: 'Sistem Investor', icon: '💸', path: '/bagihasil', color: 'from-amber-400 to-amber-600' }, { title: 'Akun Pegawai', desc: 'Manajemen Tim', icon: '👨‍💼', path: '/akun', color: 'from-slate-500 to-slate-700' }, { title: 'Pengaturan', desc: 'Sistem & Toko', icon: '⚙️', path: '/pengaturan', color: 'from-slate-600 to-slate-800' }, { title: 'Log CCTV', desc: 'Riwayat Aktivitas', icon: '📹', path: '/log', color: 'from-gray-500 to-gray-800' } ] }
  ]

  const menuKasir = [
    { title: 'Mesin Kasir', desc: 'Transaksi Toko', icon: '💻', path: '/pos', color: 'from-sky-400 to-blue-500' },
    { title: 'Pelanggan', desc: 'Daftar Member', icon: '👥', path: '/pelanggan', color: 'from-teal-400 to-emerald-500' },
  ]

  const menuSalesBiasa = [
    { title: 'Kanvas Lapangan', desc: 'Tagih & Titip', icon: '🚗', path: '/kanvas', color: 'from-indigo-500 to-purple-600' },
    { title: 'Database Outlet', desc: 'Cari Alamat Toko', icon: '🏪', path: '/outlet', color: 'from-blue-400 to-sky-500' },
    { title: 'Rekap Setoran', desc: 'Cek Uang & Sisa Tas', icon: '📝', path: '/rekap-sales', color: 'from-emerald-400 to-emerald-600' },
    { title: 'Kinerja & Bonus', desc: 'Pantau Target', icon: '🎯', path: '/sales', color: 'from-yellow-400 to-orange-500' },
  ]

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-12">
      <div className="bg-slate-900 text-white pt-12 pb-24 px-6 rounded-b-[40px] relative overflow-hidden shadow-2xl">
        <div className="absolute top-0 right-0 w-72 h-72 bg-indigo-500 opacity-20 rounded-full blur-3xl transform translate-x-1/2 -translate-y-1/2"></div>
        <div className="absolute bottom-0 left-0 w-48 h-48 bg-blue-500 opacity-20 rounded-full blur-3xl transform -translate-x-1/2 translate-y-1/2"></div>
        {logoToko ? <img src={logoToko} alt="Logo" className="absolute -right-4 top-4 w-48 h-48 opacity-10 object-contain grayscale mix-blend-overlay pointer-events-none" /> : <div className="absolute -right-4 -top-4 text-9xl font-black opacity-5 pointer-events-none tracking-tighter">ERP</div>}
        
        <div className="max-w-5xl mx-auto relative z-10 flex justify-between items-start">
          <div>
            <p className="text-indigo-200 font-bold text-sm tracking-widest uppercase mb-1">{sapaan},</p>
            <h1 className="text-3xl md:text-4xl font-black tracking-tight">{userNama}</h1>
            <p className="text-xs text-slate-300 mt-2 font-bold bg-white/10 inline-block px-3 py-1 rounded-full border border-white/10 backdrop-blur-sm shadow-sm">{tanggalHariIni} | Mode: {userRole}</p>
          </div>
          <div className="flex gap-2">
            <button onClick={handleGantiPassword} title="Ganti Password" className="bg-white/10 hover:bg-white/20 text-white p-3 rounded-2xl transition-all border border-white/10 backdrop-blur-sm shadow-lg group"><span className="text-xl inline-block group-hover:scale-110 transition-transform">🔑</span></button>
            <button onClick={handleLogout} title="Keluar Aplikasi" className="bg-red-500/20 text-red-300 hover:bg-red-500/40 p-3 rounded-2xl transition-all border border-red-500/30 backdrop-blur-sm shadow-lg group"><svg className="w-6 h-6 group-hover:scale-110 transition-transform" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"></path></svg></button>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 -mt-14 relative z-20 space-y-8">
        {isOwner ? (
          <>
            <div 
              onClick={() => setViewLaba(!viewLaba)}
              className="bg-white rounded-[32px] p-6 md:p-8 shadow-xl shadow-indigo-100/50 border border-slate-100 relative overflow-hidden flex flex-col items-center text-center cursor-pointer hover:scale-[1.02] transition-transform select-none group"
            >
              <div className="absolute -right-10 -bottom-10 text-9xl opacity-5 transition-transform group-hover:scale-110 duration-500">💰</div>
              
              <div className={`text-[10px] font-black uppercase tracking-widest px-4 py-1.5 rounded-full mb-4 flex items-center gap-1.5 transition-colors ${viewLaba ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
                 <span className={viewLaba ? "text-emerald-500" : "text-indigo-500"}>🔄</span> Klik untuk ubah mode
              </div>

              <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">
                {viewLaba ? 'Total Hak Owner Hari Ini' : 'Total Omset Keseluruhan Hari Ini'}
              </p>
              
              <h2 className={`text-5xl md:text-6xl font-black text-transparent bg-clip-text tracking-tighter drop-shadow-sm mb-5 ${viewLaba ? 'bg-gradient-to-br from-emerald-500 to-teal-600' : 'bg-gradient-to-br from-indigo-700 to-blue-500'}`}>
                Rp {viewLaba ? formatRupiah(hakOwnerToko + labaLapangan - totalPengeluaran) : formatRupiah(omsetTokoHariIni + omsetLapanganHariIni)}
              </h2>
              
              <div className="w-full h-px bg-gradient-to-r from-transparent via-slate-200 to-transparent my-3"></div>
              
              <div className="grid grid-cols-2 w-full gap-3 mt-1 relative z-10">
                <div className={`p-4 rounded-2xl border transition-colors ${viewLaba ? 'bg-emerald-50/50 border-emerald-200' : 'bg-blue-50/50 border-blue-200'}`}>
                  <p className={`text-[10px] font-bold uppercase mb-1 tracking-wider ${viewLaba ? 'text-emerald-600' : 'text-blue-600'}`}>
                    {viewLaba ? 'Laba Bersih Toko (60%)' : 'Omset Toko'}
                  </p>
                  <p className={`text-xl font-black ${viewLaba ? 'text-emerald-800' : 'text-blue-800'}`}>
                    Rp {viewLaba ? formatRupiah(hakOwnerToko) : formatRupiah(omsetTokoHariIni)}
                  </p>
                </div>
                <div className={`p-4 rounded-2xl border transition-colors ${viewLaba ? 'bg-teal-50/50 border-teal-200' : 'bg-indigo-50/50 border-indigo-200'}`}>
                  <p className={`text-[10px] font-bold uppercase mb-1 tracking-wider ${viewLaba ? 'text-teal-600' : 'text-indigo-600'}`}>
                    {viewLaba ? 'Laba Lapangan (100%)' : 'Omset Lapangan'}
                  </p>
                  <p className={`text-xl font-black ${viewLaba ? 'text-teal-800' : 'text-indigo-800'}`}>
                    Rp {viewLaba ? formatRupiah(labaLapangan) : formatRupiah(omsetLapanganHariIni)}
                  </p>
                </div>
              </div>
              
              {viewLaba && totalPengeluaran > 0 && (
                 <p className="text-[10px] font-bold text-red-500 mt-4 bg-red-50 px-3 py-1.5 rounded-lg border border-red-100">
                    📉 Total Hak Owner telah dipotong pengeluaran (Bensin dll): Rp {formatRupiah(totalPengeluaran)}
                 </p>
              )}
            </div>

            <div className="flex justify-center mt-2">
              <button 
                onClick={() => setTampilModePegawai(!tampilModePegawai)}
                className={`font-bold py-3 px-6 rounded-full border transition-colors flex items-center gap-2 shadow-sm text-sm ${tampilModePegawai ? 'bg-slate-800 text-white border-slate-900 hover:bg-slate-900' : 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'}`}
              >
                {tampilModePegawai ? 'Tutup Panel Gaji Pribadi ❌' : '👔 Buka Panel Gaji & Absen Saya'}
              </button>
            </div>

            {tampilModePegawai && (
              <div className="animate-in fade-in slide-in-from-top-4 space-y-6">
                <div className="bg-white rounded-[32px] shadow-xl shadow-blue-100/50 border border-indigo-200 relative overflow-hidden flex flex-col md:flex-row">
                  
                  <div className="p-6 md:p-8 flex-1 border-b md:border-b-0 md:border-r border-slate-100 relative text-center flex flex-col justify-center items-center">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-blue-400 opacity-10 rounded-full blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
                    <h2 className="text-sm font-black text-slate-500 uppercase tracking-widest mb-2">Absensi GPS & Uang Makan</h2>
                    <p className="text-[10px] font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full mb-4">Hari ini: {tanggalTampil}</p>
                    
                    <div className="flex gap-4 items-center justify-center mb-6 w-full">
                      <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 flex-1">
                        <p className="text-[10px] font-bold text-slate-400">Jam Masuk</p>
                        <p className="text-xl font-black text-slate-800">{statusAbsenHariIni?.waktu_masuk || '--:--'}</p>
                      </div>
                      <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 flex-1">
                        <p className="text-[10px] font-bold text-slate-400">Jam Pulang</p>
                        <p className="text-xl font-black text-slate-800">{statusAbsenHariIni?.waktu_pulang || '--:--'}</p>
                      </div>
                    </div>

                    <div className="w-full text-left mb-6 bg-slate-50 p-3 rounded-xl border border-slate-200">
                      <p className="text-[10px] font-bold text-slate-500 uppercase">Omzet Lapangan Hari Ini</p>
                      <p className="text-xl font-black text-blue-600">Rp {formatRupiah(omsetSaleskuHariIni)} <span className="text-[10px] font-medium text-slate-400">/ Rp {formatRupiah(pengaturanSalesHRD.syarat_um_sales_harian)}</span></p>
                      
                      {isUangMakanCairHariIni ? (
                        <p className="text-[10px] font-bold text-emerald-600 mt-1 flex items-center gap-1"><span>✅</span> Syarat Uang Makan Rp {formatRupiah(pengaturanSalesHRD.uang_makan_sales)} Terpenuhi!</p>
                      ) : (
                        <div className="mt-1">
                          <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden"><div className="bg-blue-500 h-full" style={{ width: `${Math.min((omsetSaleskuHariIni / pengaturanSalesHRD.syarat_um_sales_harian) * 100, 100)}%` }}></div></div>
                          <p className="text-[10px] font-bold text-red-500 mt-1 flex items-center gap-1"><span>❌</span> Kurang Rp {formatRupiah(pengaturanSalesHRD.syarat_um_sales_harian - omsetSaleskuHariIni)} lagi untuk Uang Makan</p>
                        </div>
                      )}
                    </div>

                    <button onClick={handleAbsen} disabled={statusAbsenHariIni?.waktu_pulang} className={`w-full py-4 rounded-2xl font-black shadow-lg transition-transform hover:scale-105 active:scale-95 disabled:scale-100 disabled:opacity-50 disabled:cursor-not-allowed ${!statusAbsenHariIni ? 'bg-blue-600 text-white' : statusAbsenHariIni && !statusAbsenHariIni.waktu_pulang ? 'bg-amber-500 text-white' : 'bg-slate-300 text-slate-500'}`}>
                      {!statusAbsenHariIni ? '📸 ABSEN MASUK SEKARANG' : statusAbsenHariIni && !statusAbsenHariIni.waktu_pulang ? '👋 ABSEN PULANG' : 'SELESAI BEKERJA HARI INI'}
                    </button>
                  </div>

                  <div className="p-6 md:p-8 flex-[1.5] bg-slate-50 relative overflow-hidden flex flex-col justify-center">
                    <h2 className="text-sm font-black text-slate-500 uppercase tracking-widest mb-4">
                      Estimasi Gaji Pribadi {pengaturanSalesHRD.siklus_gaji_sales === '15-14' ? 'Siklus Ini' : 'Bulan Ini'}
                    </h2>
                    
                    <div className="space-y-3 mb-4 relative z-10">
                      <div className="flex justify-between items-center text-xs border-b border-slate-200 pb-2">
                        <span className="font-bold text-slate-600">Gaji Pokok ({hariMasuk}/{totalHariKerja} hr)</span>
                        <span className="font-black text-slate-800">Rp {formatRupiah(porsiGajiPokokSales)}</span>
                      </div>
                      <div className="flex justify-between items-center text-xs border-b border-slate-200 pb-2">
                        <span className="font-bold text-slate-600 flex flex-col">Uang Makan <span className="text-[9px] text-slate-400 font-medium">Berdasarkan syarat omset harian</span></span>
                        <span className="font-black text-amber-600">Rp {formatRupiah(uangMakanTerkumpulSales)}</span>
                      </div>
                      
                      <div className="pt-2">
                        <div className="flex justify-between items-end mb-2">
                          <span className="font-bold text-slate-600 text-xs">Pencapaian Omset: <span className="text-blue-700 font-black">Rp {formatRupiah(omsetSalesBulanIni)}</span></span>
                          {tierDicapai > 0 && <span className="bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded text-[10px] font-black border border-emerald-300">✅ TIER {tierDicapai} TERCAPAI</span>}
                        </div>
                        
                        <div className="space-y-2">
                          <div className={`p-2 rounded-lg border text-xs flex justify-between items-center ${tierDicapai >= 3 ? 'bg-indigo-50 border-indigo-200' : 'bg-white border-slate-200 opacity-50'}`}>
                            <span className="font-bold text-slate-500">Tier 3 (Rp {formatRupiah(pengaturanSalesHRD.target_sales_t3)})</span>
                            <span className={`font-black ${tierDicapai >= 3 ? 'text-indigo-600' : 'text-slate-400'}`}>+ Rp {formatRupiah(pengaturanSalesHRD.bonus_sales_t3)}</span>
                          </div>
                          <div className={`p-2 rounded-lg border text-xs flex justify-between items-center ${tierDicapai >= 2 ? 'bg-indigo-50 border-indigo-200' : 'bg-white border-slate-200 opacity-50'}`}>
                            <span className="font-bold text-slate-500">Tier 2 (Rp {formatRupiah(pengaturanSalesHRD.target_sales_t2)})</span>
                            <span className={`font-black ${tierDicapai >= 2 ? 'text-indigo-600' : 'text-slate-400'}`}>+ Rp {formatRupiah(pengaturanSalesHRD.bonus_sales_t2)}</span>
                          </div>
                          <div className={`p-2 rounded-lg border text-xs flex justify-between items-center ${tierDicapai >= 1 ? 'bg-indigo-100 border-indigo-300 shadow-sm' : 'bg-white border-slate-200 opacity-50'}`}>
                            <span className="font-bold text-indigo-800">Tier 1 (Rp {formatRupiah(pengaturanSalesHRD.target_sales_t1)})</span>
                            <span className={`font-black ${tierDicapai >= 1 ? 'text-indigo-700' : 'text-slate-400'}`}>+ Rp {formatRupiah(pengaturanSalesHRD.bonus_sales_t1)}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-between items-end relative z-10 pt-3 border-t border-slate-300 mt-2">
                      <span className="font-black text-slate-800">TOTAL DITERIMA</span>
                      <span className="font-black text-3xl text-indigo-700">Rp {formatRupiah(estimasiTotalGajiSales)}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="space-y-6 pt-2">
              {kategoriMenuOwner.map((kategori, kIdx) => (
                <div key={kIdx} className="bg-white p-6 rounded-[32px] shadow-sm border border-slate-100">
                  <h3 className="font-black text-slate-800 text-lg mb-4 flex items-center gap-2"><span className="text-2xl">{kategori.icon}</span> {kategori.judul}</h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                    {kategori.menu.map((menu, mIdx) => (
                      <button key={mIdx} onClick={() => navigate(menu.path)} className="bg-slate-50 hover:bg-white rounded-[24px] p-4 shadow-sm border border-slate-100 hover:shadow-lg hover:border-indigo-100 transition-all hover:-translate-y-1 flex flex-col items-start group relative overflow-hidden text-left">
                        <div className="absolute top-0 right-0 w-12 h-12 bg-white rounded-bl-full -z-10 group-hover:scale-150 transition-transform duration-500"></div>
                        <div className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${menu.color} shadow-md flex items-center justify-center text-lg mb-3 text-white transform group-hover:rotate-6 transition-transform`}>{menu.icon}</div>
                        <h4 className="font-extrabold text-slate-800 text-xs md:text-sm leading-tight mb-1">{menu.title}</h4>
                        <p className="text-[9px] md:text-[10px] font-bold text-slate-400 line-clamp-1">{menu.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>

        ) : userRole === 'Kasir' ? (
          <>
            <div className="bg-white rounded-[32px] shadow-xl shadow-teal-100/50 border border-slate-100 relative overflow-hidden flex flex-col md:flex-row mb-6">
              <div className="p-6 md:p-8 flex-1 border-b md:border-b-0 md:border-r border-slate-100 relative text-center flex flex-col justify-center items-center">
                <div className="absolute top-0 right-0 w-32 h-32 bg-teal-400 opacity-10 rounded-full blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
                <h2 className="text-sm font-black text-slate-500 uppercase tracking-widest mb-2">Absensi Kehadiran GPS</h2>
                <p className="text-[10px] font-bold text-teal-600 bg-teal-50 px-3 py-1 rounded-full mb-4">Hari ini: {tanggalTampil}</p>
                
                <div className="flex gap-4 items-center justify-center mb-6 w-full">
                  <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 flex-1"><p className="text-[10px] font-bold text-slate-400">Jam Masuk</p><p className="text-xl font-black text-slate-800">{statusAbsenHariIni?.waktu_masuk || '--:--'}</p></div>
                  <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 flex-1"><p className="text-[10px] font-bold text-slate-400">Jam Pulang</p><p className="text-xl font-black text-slate-800">{statusAbsenHariIni?.waktu_pulang || '--:--'}</p></div>
                </div>
                <button onClick={handleAbsen} disabled={statusAbsenHariIni?.waktu_pulang} className={`w-full py-4 rounded-2xl font-black shadow-lg transition-transform hover:scale-105 active:scale-95 disabled:scale-100 disabled:opacity-50 disabled:cursor-not-allowed ${!statusAbsenHariIni ? 'bg-emerald-500 text-white' : statusAbsenHariIni && !statusAbsenHariIni.waktu_pulang ? 'bg-amber-500 text-white' : 'bg-slate-300 text-slate-500'}`}>
                  {!statusAbsenHariIni ? '📸 ABSEN MASUK SEKARANG' : statusAbsenHariIni && !statusAbsenHariIni.waktu_pulang ? '👋 ABSEN PULANG' : 'SELESAI BEKERJA HARI INI'}
                </button>
              </div>

              <div className="p-6 md:p-8 flex-1 bg-slate-50 relative overflow-hidden flex flex-col justify-center">
                <h2 className="text-sm font-black text-slate-500 uppercase tracking-widest mb-4">Estimasi Gaji Siklus Ini</h2>
                <div className="space-y-3 mb-4 relative z-10">
                  <div className="flex justify-between items-center text-xs"><span className="font-bold text-slate-600">Gaji Pokok ({hariMasuk}/{totalHariKerja} hr)</span><span className="font-black text-slate-800">Rp {formatRupiah(porsiGajiPokokKasir)}</span></div>
                  <div className="flex justify-between items-center text-xs"><span className="font-bold text-slate-600">Uang Makan ({hariUangMakanCair}/{hariMasuk} hr cair)</span><span className="font-black text-slate-800">Rp {formatRupiah(uangMakanTerkumpulKasir)}</span></div>
                  <div className="flex justify-between items-center text-xs border-b border-slate-200 pb-3">
                    <span className="font-bold text-slate-600 flex flex-col">Bonus Omzet Toko <span className="text-[9px] text-slate-400 font-medium">Target Gabungan Kasir: Rp {formatRupiah(pengaturanKasir.target_omset_bulanan)}</span></span>
                    <span className={`font-black ${dptBonusOmsetKasir ? 'text-emerald-600' : 'text-slate-400'}`}>{dptBonusOmsetKasir ? `+Rp ${formatRupiah(bonusOmsetNominalKasir)}` : 'Rp 0'}</span>
                  </div>
                </div>
                <div className="flex justify-between items-end relative z-10">
                  <span className="font-black text-slate-800">TOTAL DITERIMA</span>
                  <span className="font-black text-3xl text-indigo-700">Rp {formatRupiah(estimasiTotalGajiKasir)}</span>
                </div>
                {dptBonusOmsetKasir ? (
                  <div className="mt-3 bg-emerald-100 text-emerald-700 text-[10px] p-2 rounded-lg font-bold border border-emerald-200">
                    🎉 Target Toko Tercapai! Total Omzet Semua Kasir: Rp {formatRupiah(omsetTokoSiklusIni)}.
                  </div>
                ) : (
                  <div className="mt-3 bg-blue-100 text-blue-700 text-[10px] p-2 rounded-lg font-bold border border-blue-200">
                    Total Omzet Toko (Semua Kasir): Rp {formatRupiah(omsetTokoSiklusIni)}. Kurang Rp {formatRupiah(pengaturanKasir.target_omset_bulanan - omsetTokoSiklusIni)} lagi untuk cairkan Bonus!
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white rounded-[32px] p-6 shadow-sm border border-slate-100 text-center flex justify-between items-center px-8">
              <div className="text-left"><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Pemasukan Hari Ini</p><h2 className="text-3xl font-black text-teal-600">Rp {omsetSaleskuHariIni.toLocaleString('id-ID')}</h2></div>
              <div className="w-16 h-16 bg-teal-50 rounded-full flex items-center justify-center text-3xl">💻</div>
            </div>

            <div className="bg-white p-6 rounded-[32px] shadow-sm border border-slate-100 mt-6">
              <h3 className="font-black text-slate-800 text-lg mb-4 flex items-center gap-2"><span>🛒</span> Jalan Pintas Kasir</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {menuKasir.map((menu, mIdx) => (
                  <button key={mIdx} onClick={() => navigate(menu.path)} className="bg-slate-50 hover:bg-white rounded-[24px] p-4 shadow-sm border border-slate-100 hover:shadow-lg transition-all hover:-translate-y-1 flex flex-col items-start group relative overflow-hidden text-left">
                    <div className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${menu.color} shadow-md flex items-center justify-center text-lg mb-3 text-white transform group-hover:rotate-6 transition-transform`}>{menu.icon}</div>
                    <h4 className="font-extrabold text-slate-800 text-xs md:text-sm leading-tight mb-1">{menu.title}</h4>
                    <p className="text-[9px] md:text-[10px] font-bold text-slate-400">{menu.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </>

        ) : isInvestor ? (
          <>
            <div className="bg-white rounded-[32px] p-6 md:p-10 shadow-xl shadow-yellow-100/50 border border-slate-100 relative overflow-hidden flex flex-col items-center text-center">
              <div className="absolute -right-10 -bottom-10 text-9xl opacity-5">📈</div>
              <div className="bg-yellow-100 text-yellow-700 text-[10px] font-black uppercase tracking-widest px-4 py-1.5 rounded-full mb-4 border border-yellow-200">
                 Data Operasional Hari Ini
              </div>
              <p className="text-xs font-black text-slate-400 uppercase tracking-widest mb-2">Total Omset Toko Fisik</p>
              <h2 className="text-5xl md:text-6xl font-black text-transparent bg-clip-text tracking-tighter drop-shadow-sm mb-6 bg-gradient-to-br from-yellow-500 to-amber-600">
                Rp {formatRupiah(omsetTokoHariIni)}
              </h2>
              
              <div className="grid grid-cols-2 w-full gap-4 relative z-10 border-t border-slate-100 pt-6">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-[10px] font-bold uppercase mb-1 text-slate-500">Jumlah Transaksi</p>
                  <p className="text-2xl font-black text-slate-800">{trxTokoHariIni.length} <span className="text-sm font-bold text-slate-500">Struk</span></p>
                </div>
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-[10px] font-bold uppercase mb-1 text-slate-500">Barang Terjual</p>
                  <p className="text-2xl font-black text-slate-800">{trxItemsTerjualInvestor} <span className="text-sm font-bold text-slate-500">Pcs</span></p>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-[32px] shadow-sm border border-slate-100 mt-6">
              <h3 className="font-black text-slate-800 text-lg mb-4 flex items-center gap-2"><span>📂</span> Jalan Pintas Audit</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <button onClick={() => navigate('/laporan')} className="bg-slate-50 hover:bg-white rounded-[24px] p-4 shadow-sm border border-slate-100 hover:shadow-lg hover:border-yellow-200 transition-all hover:-translate-y-1 flex flex-col items-start group relative overflow-hidden text-left">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-yellow-400 to-amber-500 shadow-md flex items-center justify-center text-lg mb-3 text-white transform group-hover:rotate-6 transition-transform">📊</div>
                  <h4 className="font-extrabold text-slate-800 text-sm leading-tight mb-1">Buka Laporan</h4>
                  <p className="text-[10px] font-bold text-slate-400">Rincian Transaksi Toko.</p>
                </button>
                <button onClick={() => navigate('/bagihasil')} className="bg-slate-50 hover:bg-white rounded-[24px] p-4 shadow-sm border border-slate-100 hover:shadow-lg hover:border-emerald-200 transition-all hover:-translate-y-1 flex flex-col items-start group relative overflow-hidden text-left">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 shadow-md flex items-center justify-center text-lg mb-3 text-white transform group-hover:rotate-6 transition-transform">💸</div>
                  <h4 className="font-extrabold text-slate-800 text-sm leading-tight mb-1">Bagi Hasil</h4>
                  <p className="text-[10px] font-bold text-slate-400">Pantau Hak & Distribusi.</p>
                </button>
                <button onClick={() => navigate('/gudang')} className="bg-slate-50 hover:bg-white rounded-[24px] p-4 shadow-sm border border-slate-100 hover:shadow-lg hover:border-blue-200 transition-all hover:-translate-y-1 flex flex-col items-start group relative overflow-hidden text-left">
                  <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-blue-400 to-indigo-500 shadow-md flex items-center justify-center text-lg mb-3 text-white transform group-hover:rotate-6 transition-transform">📦</div>
                  <h4 className="font-extrabold text-slate-800 text-sm leading-tight mb-1">Cek Stok</h4>
                  <p className="text-[10px] font-bold text-slate-400">Stok Barang Toko Fisik.</p>
                </button>
              </div>
            </div>
          </>

        ) : (
          <>
            <div className="bg-white rounded-[32px] shadow-xl shadow-blue-100/50 border border-slate-100 relative overflow-hidden flex flex-col md:flex-row mb-6">
              <div className="p-6 md:p-8 flex-1 border-b md:border-b-0 md:border-r border-slate-100 relative text-center flex flex-col justify-center items-center">
                <div className="absolute top-0 right-0 w-32 h-32 bg-blue-400 opacity-10 rounded-full blur-2xl transform translate-x-1/3 -translate-y-1/3"></div>
                <h2 className="text-sm font-black text-slate-500 uppercase tracking-widest mb-2">Absensi GPS & Uang Makan</h2>
                <p className="text-[10px] font-bold text-blue-600 bg-blue-50 px-3 py-1 rounded-full mb-4">Hari ini: {tanggalTampil}</p>

                <div className="flex gap-4 items-center justify-center mb-6 w-full">
                  <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 flex-1"><p className="text-[10px] font-bold text-slate-400">Jam Masuk</p><p className="text-xl font-black text-slate-800">{statusAbsenHariIni?.waktu_masuk || '--:--'}</p></div>
                  <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 flex-1"><p className="text-[10px] font-bold text-slate-400">Jam Pulang</p><p className="text-xl font-black text-slate-800">{statusAbsenHariIni?.waktu_pulang || '--:--'}</p></div>
                </div>
                <div className="w-full text-left mb-6 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <p className="text-[10px] font-bold text-slate-500 uppercase">Omzet Lapangan Hari Ini</p>
                  <p className="text-xl font-black text-blue-600">Rp {formatRupiah(omsetSaleskuHariIni)} <span className="text-[10px] font-medium text-slate-400">/ Rp {formatRupiah(pengaturanSalesHRD.syarat_um_sales_harian)}</span></p>
                  {isUangMakanCairHariIni ? (
                    <p className="text-[10px] font-bold text-emerald-600 mt-1 flex items-center gap-1"><span>✅</span> Syarat Uang Makan Terpenuhi!</p>
                  ) : (
                    <div className="mt-1">
                      <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden"><div className="bg-blue-500 h-full" style={{ width: `${Math.min((omsetSaleskuHariIni / pengaturanSalesHRD.syarat_um_sales_harian) * 100, 100)}%` }}></div></div>
                      <p className="text-[10px] font-bold text-red-500 mt-1 flex items-center gap-1"><span>❌</span> Kurang Rp {formatRupiah(pengaturanSalesHRD.syarat_um_sales_harian - omsetSaleskuHariIni)} lagi</p>
                    </div>
                  )}
                </div>
                <button onClick={handleAbsen} disabled={statusAbsenHariIni?.waktu_pulang} className={`w-full py-4 rounded-2xl font-black shadow-lg transition-transform hover:scale-105 active:scale-95 disabled:scale-100 disabled:opacity-50 disabled:cursor-not-allowed ${!statusAbsenHariIni ? 'bg-blue-600 text-white' : statusAbsenHariIni && !statusAbsenHariIni.waktu_pulang ? 'bg-amber-500 text-white' : 'bg-slate-300 text-slate-500'}`}>
                  {!statusAbsenHariIni ? '📸 ABSEN MASUK SEKARANG' : statusAbsenHariIni && !statusAbsenHariIni.waktu_pulang ? '👋 ABSEN PULANG' : 'SELESAI BEKERJA HARI INI'}
                </button>
              </div>

              <div className="p-6 md:p-8 flex-[1.5] bg-slate-50 relative overflow-hidden flex flex-col justify-center">
                <h2 className="text-sm font-black text-slate-500 uppercase tracking-widest mb-4">
                  Estimasi Gaji Lapangan {pengaturanSalesHRD.siklus_gaji_sales === '15-14' ? 'Siklus Ini' : 'Bulan Ini'}
                </h2>
                <div className="space-y-3 mb-4 relative z-10">
                  <div className="flex justify-between items-center text-xs border-b border-slate-200 pb-2"><span className="font-bold text-slate-600">Gaji Pokok Lapangan ({hariMasuk}/{totalHariKerja} hr)</span><span className="font-black text-slate-800">Rp {formatRupiah(porsiGajiPokokSales)}</span></div>
                  <div className="flex justify-between items-center text-xs border-b border-slate-200 pb-2"><span className="font-bold text-slate-600 flex flex-col">Uang Makan <span className="text-[9px] text-slate-400 font-medium">Sesuai absen harian</span></span><span className="font-black text-amber-600">Rp {formatRupiah(uangMakanTerkumpulSales)}</span></div>
                  <div className="pt-2">
                    <div className="flex justify-between items-end mb-2">
                      <span className="font-bold text-slate-600 text-xs">Pencapaian Omset: <span className="text-blue-700 font-black">Rp {formatRupiah(omsetSalesBulanIni)}</span></span>
                      {tierDicapai > 0 && <span className="bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded text-[10px] font-black border border-emerald-300">✅ TIER {tierDicapai} TERCAPAI</span>}
                    </div>
                    <div className="space-y-2">
                      <div className={`p-2 rounded-lg border text-xs flex justify-between items-center ${tierDicapai >= 3 ? 'bg-indigo-50 border-indigo-200' : 'bg-white border-slate-200 opacity-50'}`}><span className="font-bold text-slate-500">Tier 3 (Rp {formatRupiah(pengaturanSalesHRD.target_sales_t3)})</span><span className={`font-black ${tierDicapai >= 3 ? 'text-indigo-600' : 'text-slate-400'}`}>+ Rp {formatRupiah(pengaturanSalesHRD.bonus_sales_t3)}</span></div>
                      <div className={`p-2 rounded-lg border text-xs flex justify-between items-center ${tierDicapai >= 2 ? 'bg-indigo-50 border-indigo-200' : 'bg-white border-slate-200 opacity-50'}`}><span className="font-bold text-slate-500">Tier 2 (Rp {formatRupiah(pengaturanSalesHRD.target_sales_t2)})</span><span className={`font-black ${tierDicapai >= 2 ? 'text-indigo-600' : 'text-slate-400'}`}>+ Rp {formatRupiah(pengaturanSalesHRD.bonus_sales_t2)}</span></div>
                      <div className={`p-2 rounded-lg border text-xs flex justify-between items-center ${tierDicapai >= 1 ? 'bg-indigo-100 border-indigo-300 shadow-sm' : 'bg-white border-slate-200 opacity-50'}`}><span className="font-bold text-indigo-800">Tier 1 (Rp {formatRupiah(pengaturanSalesHRD.target_sales_t1)})</span><span className={`font-black ${tierDicapai >= 1 ? 'text-indigo-700' : 'text-slate-400'}`}>+ Rp {formatRupiah(pengaturanSalesHRD.bonus_sales_t1)}</span></div>
                    </div>
                  </div>
                </div>
                <div className="flex justify-between items-end relative z-10 pt-3 border-t border-slate-300 mt-2">
                  <span className="font-black text-slate-800">TOTAL DITERIMA</span>
                  <span className="font-black text-3xl text-indigo-700">Rp {formatRupiah(estimasiTotalGajiSales)}</span>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-[32px] shadow-sm border border-slate-100 mt-6">
              <h3 className="font-black text-slate-800 text-lg mb-4 flex items-center gap-2"><span>🛵</span> Jalan Pintas Lapangan</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                {menuSalesBiasa.map((menu, mIdx) => (
                  <button key={mIdx} onClick={() => navigate(menu.path)} className="bg-slate-50 hover:bg-white rounded-[24px] p-4 shadow-sm border border-slate-100 hover:shadow-lg transition-all hover:-translate-y-1 flex flex-col items-start group relative overflow-hidden text-left">
                    <div className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${menu.color} shadow-md flex items-center justify-center text-lg mb-3 text-white transform group-hover:rotate-6 transition-transform`}>{menu.icon}</div>
                    <h4 className="font-extrabold text-slate-800 text-xs md:text-sm leading-tight mb-1">{menu.title}</h4>
                    <p className="text-[9px] md:text-[10px] font-bold text-slate-400">{menu.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export default Dashboard
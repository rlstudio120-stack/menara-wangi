import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy, doc, getDoc } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'
import ExcelJS from 'exceljs'
import { saveAs } from 'file-saver'

function Laporan() {
  const navigate = useNavigate()
  
  const [transaksiList, setTransaksiList] = useState([])
  const [pengeluaranList, setPengeluaranList] = useState([])
  
  // STATE PENGATURAN TOKO (Untuk Struk)
  const [pengaturanToko, setPengaturanToko] = useState({
    nama_toko: 'Hisyam Parfum',
    no_wa: '',
    ukuran_kertas: '58mm'
  })
  
  const [tabAktif, setTabAktif] = useState('Toko') 
  const today = new Date().toISOString().split('T')[0]
  const [tglMulai, setTglMulai] = useState(today)
  const [tglAkhir, setTglAkhir] = useState(today)
  const [filterSales, setFilterSales] = useState('Semua')

  const [trxDetail, setTrxDetail] = useState(null)
  const [showModal, setShowModal] = useState(false)
  const [modeCetak, setModeCetak] = useState(false) 

  useEffect(() => {
    // AMBIL PENGATURAN TOKO UNTUK UKURAN KERTAS
    const fetchToko = async () => {
      const docToko = await getDoc(doc(db, 'pengaturan', 'toko'))
      if (docToko.exists()) {
        setPengaturanToko({
          nama_toko: docToko.data().nama_toko || 'Hisyam Parfum',
          no_wa: docToko.data().no_wa || '',
          ukuran_kertas: docToko.data().ukuran_kertas || '58mm'
        })
      }
    }
    fetchToko()

    const unsubTrx = onSnapshot(query(collection(db, 'transaksi'), orderBy('tanggal', 'desc')), (snapshot) => {
      setTransaksiList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })
    const unsubKeluar = onSnapshot(collection(db, 'pengeluaran_sales'), (snapshot) => { // PERBAIKAN
      setPengeluaranList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })
    return () => { unsubTrx(); unsubKeluar() }
  }, [])

  const dataTampil = transaksiList.filter(t => {
    if (!t.tanggal) return false
    const tgl = t.tanggal.split('T')[0]
    const masukTanggal = tgl >= tglMulai && tgl <= tglAkhir
    
    if (tabAktif === 'Toko') return masukTanggal && t.sumber !== 'Kanvas (Lapangan)'
    if (tabAktif === 'Lapangan') {
      const masukSumber = t.sumber === 'Kanvas (Lapangan)'
      const masukSales = filterSales === 'Semua' ? true : t.petugas === filterSales
      return masukTanggal && masukSumber && masukSales
    }
    return masukTanggal 
  })

  const pengeluaranTampil = pengeluaranList.filter(p => {
    if (!p.tanggal) return false
    const tgl = p.tanggal.split('T')[0]
    return tgl >= tglMulai && tgl <= tglAkhir
  })

  // ================= 1. HELPER FUNGSI: MEMISAHKAN ROLL DAN SPRAY =================
  const formatRincian = (items, isRetur = false) => {
    if (!items) return '0'
    let roll = 0, spray = 0, lain = 0
    items.forEach(i => {
      const nama = (i.nama || '').toLowerCase()
      const val = isRetur ? (Number(i.retur) || 0) : (Number(i.qty) || 0)
      if (val > 0) {
        if (nama.includes('roll')) roll += val
        else if (nama.includes('spray')) spray += val
        else lain += val
      }
    })
    const parts = []
    if (roll > 0) parts.push(`${roll} Roll`)
    if (spray > 0) parts.push(`${spray} Spray`)
    if (lain > 0) parts.push(`${lain} Lain`)
    return parts.length > 0 ? parts.join(', ') : '0'
  }

  // ================= 2. KALKULASI KARTU STATISTIK (DENGAN PEMISAHAN ROLL/SPRAY) =================
  const hitungStatistik = () => {
    let omset = 0, laba = 0, pengeluaran = 0
    let lakuRoll = 0, lakuSpray = 0, lakuLain = 0
    let returRoll = 0, returSpray = 0, returLain = 0

    if (tabAktif === 'Toko' || tabAktif === 'Gabungan' || tabAktif === 'Lapangan') {
      pengeluaran = pengeluaranTampil.reduce((sum, p) => sum + (p.nominal || 0), 0)
    }

    dataTampil.forEach(t => {
      omset += (t.omset || 0)
      laba += (t.laba || 0)
      if (t.items) {
        t.items.forEach(i => {
          const nama = (i.nama || '').toLowerCase()
          const qty = Number(i.qty) || 0
          const ret = Number(i.retur) || 0
          
          if (nama.includes('roll')) { lakuRoll += qty; returRoll += ret; }
          else if (nama.includes('spray')) { lakuSpray += qty; returSpray += ret; }
          else { lakuLain += qty; returLain += ret; }
        })
      }
    })

    return { omset, laba, pengeluaran, lakuRoll, lakuSpray, lakuLain, returRoll, returSpray, returLain }
  }
  const stat = hitungStatistik()

  const listSalesUnik = [...new Set(transaksiList.filter(t => t.sumber === 'Kanvas (Lapangan)').map(t => t.petugas))]

  // ================= 3. FUNGSI EXPORT & CETAK =================
  const exportToExcel = async () => {
    if (dataTampil.length === 0) return Swal.fire('Kosong', 'Tidak ada data untuk diexport', 'warning')
    
    const workbook = new ExcelJS.Workbook()
    const worksheet = workbook.addWorksheet(`Laporan ${tabAktif}`)

    worksheet.columns = [
      { header: 'No', key: 'no', width: 5 },
      { header: 'Tanggal', key: 'tanggal', width: 20 },
      { header: 'Sumber', key: 'sumber', width: 18 },
      { header: 'Petugas', key: 'petugas', width: 15 },
      { header: 'Pelanggan / Outlet', key: 'pelanggan', width: 22 },
      { header: 'Nama Barang', key: 'nama_barang', width: 25 },
      { header: 'Kategori', key: 'kategori', width: 12 },
      { header: 'Laku (Pcs/ml)', key: 'laku', width: 12 },
      { header: 'Retur', key: 'retur', width: 8 },
      { header: 'Harga Satuan', key: 'harga', width: 15 },
      { header: 'Subtotal', key: 'subtotal', width: 15 },
      { header: 'Bonus Outlet', key: 'bonus', width: 20 },
      { header: 'Total Nota', key: 'total_nota', width: 18 }
    ]

    worksheet.getRow(1).eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } } 
      cell.alignment = { vertical: 'middle', horizontal: 'center' }
      cell.border = { top: { style: 'medium' }, left: { style: 'thin' }, bottom: { style: 'medium' }, right: { style: 'thin' } }
    })

    let nomorBaris = 1
    dataTampil.forEach(t => {
      const tglFormat = new Date(t.tanggal).toLocaleString('id-ID')
      if (t.items && t.items.length > 0) {
        t.items.forEach(i => {
          worksheet.addRow({
            no: nomorBaris++, tanggal: tglFormat, sumber: t.sumber, petugas: t.petugas,
            pelanggan: t.pelanggan || 'Umum', nama_barang: i.nama, kategori: i.kategori,
            laku: i.qty, retur: i.retur || 0, harga: i.jual || 0, subtotal: (i.qty * (i.jual || 0)),
            bonus: t.bonus_diberikan || '-', total_nota: t.omset
          })
        })
      } else {
        worksheet.addRow({
          no: nomorBaris++, tanggal: tglFormat, sumber: t.sumber, petugas: t.petugas, pelanggan: t.pelanggan || 'Umum',
          nama_barang: '-', kategori: '-', laku: 0, retur: 0, harga: 0, subtotal: 0, bonus: '-', total_nota: t.omset
        })
      }
    })

    worksheet.eachRow((row, rowNumber) => {
      if (rowNumber > 1) { 
        row.eachCell((cell, colNumber) => {
          cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } }
          if ([1, 7, 8, 9].includes(colNumber)) cell.alignment = { horizontal: 'center' }
        })
        row.getCell('harga').numFmt = '#,##0'
        row.getCell('subtotal').numFmt = '#,##0'
        row.getCell('total_nota').numFmt = '#,##0'
      }
    })

    const buffer = await workbook.xlsx.writeBuffer()
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    saveAs(blob, `Laporan_${tabAktif}_${tglMulai}_sd_${tglAkhir}.xlsx`)
  }

  // ================= 4. FUNGSI CETAK STRUK THERMAL (BARU) =================
  const cetakStrukThermal = (dataTrx) => {
    const maxWidth = pengaturanToko.ukuran_kertas === '80mm' ? '76mm' : '48mm'
    const fontSize = pengaturanToko.ukuran_kertas === '80mm' ? '14px' : '11px'
    
    const printWindow = window.open('', 'PRINT', 'height=600,width=400')
    
    // Hitung ulang subtotal agar akurat
    const subTotalHitung = dataTrx.items?.reduce((sum, item) => sum + (item.jual * (item.qty || 0)), 0) || 0
    const diskonHitung = dataTrx.diskon || 0
    const poinHitung = dataTrx.poin_dipakai || 0
    
    const htmlContent = `
      <html>
        <head>
          <title>Struk - ${pengaturanToko.nama_toko}</title>
          <style>
            @page { margin: 0; size: auto; }
            body { 
              font-family: 'Courier New', Courier, monospace; 
              width: ${maxWidth}; 
              margin: 0; 
              padding: 0 5px; 
              font-size: ${fontSize};
              color: #000;
              line-height: 1.2;
            }
            h2 { text-align: center; margin: 5px 0; font-size: ${pengaturanToko.ukuran_kertas === '80mm' ? '18px' : '14px'}; text-transform: uppercase;}
            p { margin: 2px 0; }
            .center { text-align: center; }
            .divider { border-bottom: 1px dashed #000; margin: 5px 0; }
            .flex { display: flex; justify-content: space-between; }
            .bold { font-weight: bold; }
            .item-name { margin-bottom: 2px; }
          </style>
        </head>
        <body>
          <h2>${pengaturanToko.nama_toko}</h2>
          ${pengaturanToko.no_wa ? `<p class="center">WA: ${pengaturanToko.no_wa}</p>` : ''}
          <div class="divider"></div>
          <p>Tgl : ${new Date(dataTrx.tanggal).toLocaleString('id-ID')}</p>
          <p>Kasir: ${dataTrx.petugas}</p>
          <p>Plg  : ${dataTrx.pelanggan || 'Umum'}</p>
          <div class="divider"></div>
          
          ${dataTrx.items?.map(item => `
            <div>
              <p class="item-name">${item.nama}</p>
              <div class="flex">
                <span>${item.qty} x${item.jual?.toLocaleString('id-ID')}</span>
                <span>${(item.qty * (item.jual || 0)).toLocaleString('id-ID')}</span>
              </div>
              ${item.retur > 0 ? `<div class="flex"><span>Retur (-):</span><span>${item.retur} pcs</span></div>` : ''}
            </div>
          `).join('') || ''}
          
          <div class="divider"></div>
          <div class="flex"><span>Subtotal:</span><span>${subTotalHitung.toLocaleString('id-ID')}</span></div>
          ${diskonHitung > 0 ? `<div class="flex"><span>Diskon:</span><span>-${diskonHitung.toLocaleString('id-ID')}</span></div>` : ''}
          ${poinHitung > 0 ? `<div class="flex"><span>Poin Pakai:</span><span>-${poinHitung.toLocaleString('id-ID')}</span></div>` : ''}
          
          <div class="divider"></div>
          <div class="flex bold"><span>TOTAL:</span><span>${(dataTrx.omset || 0).toLocaleString('id-ID')}</span></div>
          <div class="flex"><span>Metode:</span><span>${dataTrx.metode || 'Tunai'}</span></div>
          ${dataTrx.sumber === 'Kanvas (Lapangan)' && dataTrx.bonus_diberikan !== '-' ? `
            <div class="divider"></div>
            <p class="center bold">Bonus: ${dataTrx.bonus_diberikan}</p>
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
    
    setTimeout(() => {
      printWindow.print()
      printWindow.close()
    }, 250)
  }

  const bukaDetail = (trx) => {
    setTrxDetail(trx)
    setModeCetak(false)
    setShowModal(true)
  }

  const cetakStrukDariModal = () => {
    if (!trxDetail) return
    cetakStrukThermal(trxDetail)
  }

  const cetakLaporanPDF = () => {
    setModeCetak(false) 
    setTimeout(() => { window.print() }, 500)
  }

  return (
    <div className="h-screen flex flex-col bg-slate-50 font-sans overflow-hidden">
      
      {/* HEADER & NAVIGASI TAB */}
      <div className="bg-white shadow-sm z-10 flex-shrink-0 hide-on-print">
        <div className="p-4 flex justify-between items-center border-b border-slate-100">
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/dashboard')} className="bg-slate-800 hover:bg-slate-700 text-white p-2 rounded-full shadow-sm"><svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M10 19l-7-7m0 0l7-7m-7 7h18"></path></svg></button>
            <h1 className="text-xl font-bold text-indigo-900 tracking-wide">Laporan Analitik</h1>
          </div>
          <div className="flex gap-2">
            <button onClick={exportToExcel} className="bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1 shadow-sm transition-all">
              <span>📊</span> Export Excel
            </button>
            <button onClick={cetakLaporanPDF} className="bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1 shadow-sm transition-all">
              <span>📄</span> Cetak PDF
            </button>
          </div>
        </div>
        
        {/* TABS & FILTER */}
        <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-col md:flex-row justify-between items-center gap-3">
          <div className="flex bg-white p-1 rounded-xl shadow-sm border border-slate-200 w-full md:w-auto">
            {['Toko', 'Lapangan', 'Gabungan'].map(tab => (
              <button key={tab} onClick={() => setTabAktif(tab)} className={`flex-1 md:px-6 py-2 text-xs font-bold rounded-lg transition-all ${tabAktif === tab ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-100'}`}>
                {tab}
              </button>
            ))}
          </div>
          
          <div className="flex gap-2 w-full md:w-auto">
            <input type="date" value={tglMulai} onChange={e => setTglMulai(e.target.value)} className="flex-1 bg-white border border-slate-200 p-2 rounded-lg text-xs font-bold text-slate-700" />
            <span className="self-center text-slate-400 font-bold">-</span>
            <input type="date" value={tglAkhir} onChange={e => setTglAkhir(e.target.value)} className="flex-1 bg-white border border-slate-200 p-2 rounded-lg text-xs font-bold text-slate-700" />
            
            {tabAktif === 'Lapangan' && (
              <select value={filterSales} onChange={e => setFilterSales(e.target.value)} className="bg-white border border-slate-200 p-2 rounded-lg text-xs font-bold text-indigo-700">
                <option value="Semua">Semua Sales</option>
                {listSalesUnik.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            )}
          </div>
        </div>
      </div>

      {/* ================= AREA KONTEN UTAMA & AREA CETAK PDF ================= */}
      <div id="area-laporan" className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50">
        <div className="max-w-6xl mx-auto space-y-6">

          {/* KOP SURAT PRINT */}
          <div className="show-on-print-only mb-6 border-b-2 border-black pb-4">
            <h1 className="text-2xl font-black uppercase text-center mb-1">HISYAM PARFUM V2</h1>
            <h2 className="text-xl font-bold uppercase text-center">LAPORAN TRANSAKSI - {tabAktif}</h2>
            <div className="flex justify-between mt-4 text-sm font-bold">
              <p>Periode: {new Date(tglMulai).toLocaleDateString('id-ID')} s/d {new Date(tglAkhir).toLocaleDateString('id-ID')}</p>
              {tabAktif === 'Lapangan' && <p>Sales: {filterSales}</p>}
            </div>
          </div>

          {/* ================= KARTU STATISTIK ================= */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 print-grid-stats">
            
            <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 print-stat-card">
              <p className="text-[10px] md:text-xs font-bold text-slate-500 uppercase print-stat-title">Omset Kotor</p>
              <h3 className="text-xl md:text-2xl font-black text-indigo-700 print-stat-value">Rp {stat.omset.toLocaleString('id-ID')}</h3>
            </div>
            
            {(tabAktif === 'Toko' || tabAktif === 'Gabungan' || tabAktif === 'Lapangan') && (
              <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 print-stat-card">
                <p className="text-[10px] md:text-xs font-bold text-slate-500 uppercase print-stat-title">Pengeluaran Laci/Bensin</p>
                <h3 className="text-xl md:text-2xl font-black text-red-600 print-stat-value">Rp {stat.pengeluaran.toLocaleString('id-ID')}</h3>
              </div>
            )}
            
            <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 print-stat-card">
              <p className="text-[10px] md:text-xs font-bold text-slate-500 uppercase print-stat-title">Laba Bersih (Estimasi)</p>
              <h3 className="text-xl md:text-2xl font-black text-emerald-600 print-stat-value">Rp {stat.laba.toLocaleString('id-ID')}</h3>
            </div>

            <div className="bg-white p-3 md:p-4 rounded-2xl shadow-sm border border-slate-200 print-stat-card">
              <p className="text-[10px] md:text-xs font-bold text-slate-500 uppercase print-stat-title mb-1.5">Pergerakan Barang</p>
              <div className="flex flex-col gap-1.5">
                
                {/* LAKU */}
                <div className="text-[9px] md:text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-1 rounded print-badge w-full">
                  <span className="text-blue-900 font-black mr-1">LAKU:</span>
                  {stat.lakuRoll > 0 && <span className="mr-1">{stat.lakuRoll} Roll</span>}
                  {stat.lakuSpray > 0 && <span className="mr-1">{stat.lakuSpray} Spray</span>}
                  {stat.lakuLain > 0 && <span>{stat.lakuLain} Lain</span>}
                  {stat.lakuRoll === 0 && stat.lakuSpray === 0 && stat.lakuLain === 0 && '0'}
                </div>
                
                {/* RETUR */}
                {tabAktif !== 'Toko' && (
                  <div className="text-[9px] md:text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-1 rounded print-badge w-full">
                    <span className="text-amber-900 font-black mr-1">RETUR:</span>
                    {stat.returRoll > 0 && <span className="mr-1">{stat.returRoll} Roll</span>}
                    {stat.returSpray > 0 && <span className="mr-1">{stat.returSpray} Spray</span>}
                    {stat.returLain > 0 && <span>{stat.returLain} Lain</span>}
                    {stat.returRoll === 0 && stat.returSpray === 0 && stat.returLain === 0 && '0'}
                  </div>
                )}

              </div>
            </div>

          </div>

          {/* ================= DAFTAR TRANSAKSI ================= */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden hide-on-print">
            <div className="bg-slate-800 text-white p-3 md:p-4 flex justify-between items-center">
              <h3 className="font-bold text-sm">Rincian Transaksi ({dataTampil.length} Data)</h3>
            </div>
            
            {dataTampil.length === 0 ? (
              <p className="text-center py-10 text-slate-400 font-bold">Tidak ada transaksi di periode ini.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {dataTampil.map(trx => {
                  const rincianLaku = formatRincian(trx.items, false)
                  const rincianRetur = formatRincian(trx.items, true)

                  return (
                    <div key={trx.id} className="p-3 md:p-4 hover:bg-slate-50 transition-colors flex flex-col md:flex-row justify-between md:items-center gap-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <h4 className="font-bold text-slate-800 text-sm">{trx.pelanggan || 'Tamu Umum'}</h4>
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${trx.sumber === 'Toko (Kasir)' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'}`}>{trx.sumber}</span>
                        </div>
                        <p className="text-[10px] text-slate-500 font-bold mb-2">
                          {new Date(trx.tanggal).toLocaleString('id-ID')} • Oleh: {trx.petugas} • {trx.metode}
                        </p>
                        
                        <p className="text-[10px] text-slate-600 font-bold bg-slate-100 p-1.5 rounded-lg inline-flex flex-wrap items-center gap-2">
                          <span>📦 Laku: <span className="text-indigo-600 font-black">{rincianLaku}</span></span>
                          {trx.sumber === 'Kanvas (Lapangan)' && rincianRetur !== '0' && (
                            <span className="border-l border-slate-300 pl-2">
                              🔄 Retur: <span className="text-amber-600 font-black">{rincianRetur}</span>
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center justify-between md:justify-end gap-4">
                        <div className="text-left md:text-right">
                          <p className="text-[10px] text-slate-400 font-bold uppercase mb-0.5">Total Nota</p>
                          <p className="font-black text-indigo-700">Rp {trx.omset.toLocaleString('id-ID')}</p>
                        </div>
                        
                        <div className="flex gap-1.5">
                          <button onClick={() => bukaDetail(trx)} className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-3 py-1.5 rounded-lg text-xs transition-colors">
                            Detail
                          </button>
                          <button onClick={() => cetakStrukThermal(trx)} className="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 font-bold px-3 py-1.5 rounded-lg text-xs transition-colors">
                            🖨️ Cetak Struk
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* ================= TABEL RESMI (PDF) ================= */}
          <div className="show-on-print-only mt-6">
            <h3 className="font-bold text-sm mb-2 uppercase">Daftar Transaksi:</h3>
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr>
                  <th className="border border-black px-2 py-1 bg-gray-200 w-8 text-center">No</th>
                  <th className="border border-black px-2 py-1 bg-gray-200 w-32">Waktu</th>
                  <th className="border border-black px-2 py-1 bg-gray-200">Petugas</th>
                  <th className="border border-black px-2 py-1 bg-gray-200">Pelanggan/Outlet</th>
                  <th className="border border-black px-2 py-1 bg-gray-200 text-center">Item Laku</th>
                  <th className="border border-black px-2 py-1 bg-gray-200 text-center">Bonus & Retur</th>
                  <th className="border border-black px-2 py-1 bg-gray-200 text-right w-24">Total Nota (Rp)</th>
                </tr>
              </thead>
              <tbody>
                {dataTampil.map((trx, index) => {
                  const lakuStr = formatRincian(trx.items, false)
                  const returStr = formatRincian(trx.items, true)
                  
                  let infoLainArr = []
                  if (trx.sumber === 'Kanvas (Lapangan)' && trx.bonus_diberikan && trx.bonus_diberikan !== '-') {
                    infoLainArr.push(`Bonus: ${trx.bonus_diberikan}`)
                  }
                  if (returStr !== '0') {
                    infoLainArr.push(`Retur: ${returStr}`)
                  }
                  const infoFinal = infoLainArr.length > 0 ? infoLainArr.join(' | ') : '-'

                  return (
                    <tr key={trx.id}>
                      <td className="border border-black px-2 py-1 text-center">{index + 1}</td>
                      <td className="border border-black px-2 py-1">{new Date(trx.tanggal).toLocaleString('id-ID', {day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit'})}</td>
                      <td className="border border-black px-2 py-1">{trx.petugas}</td>
                      <td className="border border-black px-2 py-1 font-bold">{trx.pelanggan || 'Umum'}</td>
                      
                      <td className="border border-black px-2 py-1 text-center">{lakuStr}</td>
                      <td className="border border-black px-2 py-1 text-[10px] text-center">{infoFinal}</td>
                      
                      <td className="border border-black px-2 py-1 text-right font-black">{trx.omset.toLocaleString('id-ID')}</td>
                    </tr>
                  )
                })}
                <tr className="bg-gray-100">
                  <td colSpan="6" className="border border-black px-2 py-2 text-right font-black uppercase">Grand Total Pemasukan:</td>
                  <td className="border border-black px-2 py-2 text-right font-black text-sm">Rp {stat.omset.toLocaleString('id-ID')}</td>
                </tr>
              </tbody>
            </table>

            <div className="mt-12 flex justify-end">
              <div className="text-center">
                <p className="mb-16 text-sm">Pamekasan, {new Date().toLocaleDateString('id-ID')}</p>
                <p className="font-bold border-b border-black inline-block w-40 text-sm">Pemilik / Owner</p>
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* ================= MODAL DETAIL TRANSAKSI ================= */}
      {showModal && trxDetail && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4">
          <div className="bg-white shadow-2xl overflow-hidden flex flex-col w-full max-w-md rounded-[24px] max-h-[85vh] animate-in zoom-in">
            
            <div className="bg-indigo-600 p-4 flex justify-between items-center text-white shrink-0">
              <h3 className="font-bold text-lg">Detail Transaksi</h3>
              <button onClick={() => setShowModal(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
            </div>

            <div className="overflow-y-auto p-5">
              <div className="text-center mb-4 border-b border-dashed border-slate-300 pb-3">
                <h2 className="font-black uppercase text-xl text-slate-800">Hisyam Parfum</h2>
                <p className="text-[10px] text-slate-500">{new Date(trxDetail.tanggal).toLocaleString('id-ID')}</p>
                <div className="flex justify-between text-[10px] mt-2 font-bold text-slate-600">
                  <span>Kasir: {trxDetail.petugas}</span>
                  <span>{trxDetail.sumber.split(' ')[0]}</span>
                </div>
                <div className="text-left text-[10px] font-bold mt-1 text-indigo-600">
                  Pelanggan: {trxDetail.pelanggan || 'Umum'}
                </div>
              </div>

              <div className="space-y-2 mb-4">
                {trxDetail.items?.map((item, idx) => (
                  <div key={idx} className="text-xs">
                    <div className="font-bold text-slate-800">{item.nama}</div>
                    <div className="flex justify-between mt-0.5">
                      <span className="text-slate-600">{item.qty} x {item.jual?.toLocaleString('id-ID')}</span>
                      <span className="font-bold text-slate-800">{(item.qty * (item.jual || 0)).toLocaleString('id-ID')}</span>
                    </div>
                    {item.retur > 0 && (
                      <div className="text-[9px] text-red-500 italic mt-0.5">Retur/Tarik: {item.retur} pcs</div>
                    )}
                  </div>
                ))}
              </div>

              <div className="border-t border-dashed border-slate-300 pt-2 space-y-1 text-xs">
                {(trxDetail.diskon > 0 || trxDetail.poin_dipakai > 0) && (
                  <>
                    <div className="flex justify-between text-red-500"><span>Diskon Manual</span><span>- {trxDetail.diskon?.toLocaleString('id-ID')}</span></div>
                    <div className="flex justify-between text-amber-500"><span>Poin Member</span><span>- {trxDetail.poin_dipakai?.toLocaleString('id-ID')}</span></div>
                  </>
                )}
                <div className="flex justify-between items-end mt-2 pt-2 border-t border-solid border-slate-200 text-slate-800">
                  <span className="font-bold text-sm">TOTAL</span>
                  <span className="font-black text-lg">Rp {trxDetail.omset.toLocaleString('id-ID')}</span>
                </div>
                <div className="flex justify-between text-[10px] font-bold pt-1 text-slate-500">
                  <span>Metode: {trxDetail.metode}</span>
                  <span>LUNAS</span>
                </div>
              </div>

              {trxDetail.sumber === 'Kanvas (Lapangan)' && trxDetail.bonus_diberikan !== '-' && (
                <div className="mt-4 bg-purple-50 border border-purple-200 p-2 rounded-lg text-center">
                  <p className="text-[9px] font-bold text-purple-800 uppercase">🎁 Bonus Diberikan:</p>
                  <p className="text-xs font-black text-purple-900">{trxDetail.bonus_diberikan}</p>
                </div>
              )}

              <div className="text-center mt-6 text-[9px] text-slate-500 italic font-medium">
                Terima kasih atas kunjungannya.<br/>Barang yang sudah dibeli tidak dapat ditukar/dikembalikan.
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 shrink-0 flex gap-2">
              <button onClick={() => setShowModal(false)} className="w-1/2 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold py-3 rounded-xl shadow-sm transition-colors">Tutup</button>
              <button onClick={cetakStrukDariModal} className="w-1/2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3 rounded-xl shadow-md transition-colors flex items-center justify-center gap-2">
                <span className="text-lg">🖨️</span> Cetak Struk
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= GLOBAL CSS UNTUK CETAK LAPORAN PDF A4 ================= */}
      <style dangerouslySetInnerHTML={{__html: `
        .show-on-print-only { display: none; }
        
        @media print {
          body { background: white !important; margin: 0; padding: 0; }
          body * { visibility: hidden; }
          
          #area-laporan { 
            visibility: visible; 
            position: absolute; left: 0; top: 0; width: 100%; 
            background: white !important; padding: 0 !important; margin: 0 !important; overflow: visible !important;
          }
          #area-laporan * { visibility: visible; }
          
          .hide-on-print { display: none !important; }
          .show-on-print-only { display: block !important; }

          .print-grid-stats { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 20px; }
          .print-stat-card { border: 1px solid black !important; padding: 10px !important; box-shadow: none !important; background: transparent !important; }
          .print-stat-title { color: black !important; font-size: 10px !important; }
          .print-stat-value { color: black !important; font-size: 14px !important; }
          .print-badge { border: none !important; background: transparent !important; color: black !important; padding: 0; width: auto; font-size: 11px !important;}

          @page { size: A4 portrait; margin: 15mm; }
        }
      `}} />
      
    </div>
  )
}

export default Laporan
import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { collection, onSnapshot, query, orderBy } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'
import ExcelJS from 'exceljs'
import { saveAs } from 'file-saver'

function Laporan() {
  const navigate = useNavigate()
  
  const [transaksiList, setTransaksiList] = useState([])
  const [pengeluaranList, setPengeluaranList] = useState([])
  
  const [tabAktif, setTabAktif] = useState('Toko') 
  const today = new Date().toISOString().split('T')[0]
  const [tglMulai, setTglMulai] = useState(today)
  const [tglAkhir, setTglAkhir] = useState(today)
  const [filterSales, setFilterSales] = useState('Semua')

  const [trxDetail, setTrxDetail] = useState(null)
  const [showModal, setShowModal] = useState(false)
  const [modeCetak, setModeCetak] = useState(false) 

  useEffect(() => {
    const unsubTrx = onSnapshot(query(collection(db, 'transaksi'), orderBy('tanggal', 'desc')), (snapshot) => {
      setTransaksiList(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })))
    })
    const unsubKeluar = onSnapshot(collection(db, 'pengeluaran'), (snapshot) => {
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
    return tgl >= tglMulai && tgl <= tglAkhir && p.sumber === 'Toko Fisik'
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

    if (tabAktif === 'Toko' || tabAktif === 'Gabungan') {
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

  const bukaDetail = (trx, cetakStruk = false) => {
    setTrxDetail(trx)
    setModeCetak(cetakStruk)
    setShowModal(true)
    if (cetakStruk) {
      setTimeout(() => { window.print() }, 500)
    }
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

          {/* ================= KARTU STATISTIK DENGAN PEMISAHAN ROLL & SPRAY ================= */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 print-grid-stats">
            
            <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 print-stat-card">
              <p className="text-[10px] md:text-xs font-bold text-slate-500 uppercase print-stat-title">Omset Kotor</p>
              <h3 className="text-xl md:text-2xl font-black text-indigo-700 print-stat-value">Rp {stat.omset.toLocaleString('id-ID')}</h3>
            </div>
            
            {(tabAktif === 'Toko' || tabAktif === 'Gabungan') && (
              <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-200 print-stat-card">
                <p className="text-[10px] md:text-xs font-bold text-slate-500 uppercase print-stat-title">Pengeluaran Laci (Toko)</p>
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

          {/* ================= DAFTAR TRANSAKSI (GAYA DASHBOARD) ================= */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden hide-on-print">
            <div className="bg-slate-800 text-white p-3 md:p-4 flex justify-between items-center">
              <h3 className="font-bold text-sm">Rincian Transaksi ({dataTampil.length} Data)</h3>
            </div>
            
            {dataTampil.length === 0 ? (
              <p className="text-center py-10 text-slate-400 font-bold">Tidak ada transaksi di periode ini.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {dataTampil.map(trx => {
                  // Memanggil Helper Rincian Laku dan Retur untuk list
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
                        
                        {/* Rincian Laku & Retur di Tiap List */}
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
                          <button onClick={() => bukaDetail(trx, false)} className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-3 py-1.5 rounded-lg text-xs transition-colors">
                            Detail
                          </button>
                          {trx.sumber === 'Toko (Kasir)' && (
                            <button onClick={() => bukaDetail(trx, true)} className="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border border-indigo-200 font-bold px-3 py-1.5 rounded-lg text-xs transition-colors">
                              Cetak Struk
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* ================= TABEL RESMI (HANYA TAMPIL SAAT DI-PRINT PDF) ================= */}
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
                      
                      {/* Pemisahan Roll & Spray Otomatis di Cetakan Kertas */}
                      <td className="border border-black px-2 py-1 text-center">{lakuStr}</td>
                      <td className="border border-black px-2 py-1 text-[10px] text-center">{infoFinal}</td>
                      
                      <td className="border border-black px-2 py-1 text-right font-black">{trx.omset.toLocaleString('id-ID')}</td>
                    </tr>
                  )
                })}
                {/* Baris Total Keseluruhan */}
                <tr className="bg-gray-100">
                  <td colSpan="6" className="border border-black px-2 py-2 text-right font-black uppercase">Grand Total Pemasukan:</td>
                  <td className="border border-black px-2 py-2 text-right font-black text-sm">Rp {stat.omset.toLocaleString('id-ID')}</td>
                </tr>
              </tbody>
            </table>

            {/* Kolom Tanda Tangan */}
            <div className="mt-12 flex justify-end">
              <div className="text-center">
                <p className="mb-16 text-sm">Pamekasan, {new Date().toLocaleDateString('id-ID')}</p>
                <p className="font-bold border-b border-black inline-block w-40 text-sm">Pemilik / Owner</p>
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* ================= MODAL DETAIL & CETAK STRUK ================= */}
      {showModal && trxDetail && (
        <div className={`fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex justify-center items-center z-50 p-4 ${modeCetak ? 'print:bg-white print:p-0' : ''}`}>
          
          <div className={`bg-white shadow-2xl overflow-hidden flex flex-col ${modeCetak ? 'w-[80mm] rounded-none print:shadow-none' : 'w-full max-w-md rounded-[24px] max-h-[85vh] animate-in zoom-in print:hidden'}`}>
            
            {!modeCetak && (
              <div className="bg-indigo-600 p-4 flex justify-between items-center text-white shrink-0">
                <h3 className="font-bold text-lg">Detail Transaksi</h3>
                <button onClick={() => setShowModal(false)} className="bg-black/20 hover:bg-black/40 rounded-full w-8 h-8 font-bold">X</button>
              </div>
            )}

            <div className={`overflow-y-auto ${modeCetak ? 'p-2 text-black' : 'p-5'}`}>
              <div className="text-center mb-4 border-b border-dashed border-slate-300 pb-3">
                <h2 className={`font-black uppercase ${modeCetak ? 'text-lg' : 'text-xl text-slate-800'}`}>Hisyam Parfum</h2>
                <p className={`text-[10px] ${modeCetak ? 'text-black' : 'text-slate-500'}`}>{new Date(trxDetail.tanggal).toLocaleString('id-ID')}</p>
                <div className={`flex justify-between text-[10px] mt-2 font-bold ${modeCetak ? 'text-black' : 'text-slate-600'}`}>
                  <span>Kasir: {trxDetail.petugas}</span>
                  <span>{trxDetail.sumber.split(' ')[0]}</span>
                </div>
                <div className={`text-left text-[10px] font-bold mt-1 ${modeCetak ? 'text-black' : 'text-indigo-600'}`}>
                  Pelanggan: {trxDetail.pelanggan || 'Umum'}
                </div>
              </div>

              <div className="space-y-2 mb-4">
                {trxDetail.items?.map((item, idx) => (
                  <div key={idx} className="text-xs">
                    <div className={`font-bold ${modeCetak ? 'text-black' : 'text-slate-800'}`}>{item.nama}</div>
                    <div className="flex justify-between mt-0.5">
                      <span className={modeCetak ? 'text-black' : 'text-slate-600'}>{item.qty} x {item.jual?.toLocaleString('id-ID')}</span>
                      <span className={`font-bold ${modeCetak ? 'text-black' : 'text-slate-800'}`}>{(item.qty * (item.jual || 0)).toLocaleString('id-ID')}</span>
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
                <div className={`flex justify-between items-end mt-2 pt-2 border-t border-solid border-slate-200 ${modeCetak ? 'text-black' : 'text-slate-800'}`}>
                  <span className="font-bold text-sm">TOTAL</span>
                  <span className="font-black text-lg">Rp {trxDetail.omset.toLocaleString('id-ID')}</span>
                </div>
                <div className={`flex justify-between text-[10px] font-bold pt-1 ${modeCetak ? 'text-black' : 'text-slate-500'}`}>
                  <span>Metode: {trxDetail.metode}</span>
                  <span>LUNAS</span>
                </div>
              </div>

              {trxDetail.sumber === 'Kanvas (Lapangan)' && trxDetail.bonus_diberikan !== '-' && (
                <div className="mt-4 bg-purple-50 border border-purple-200 p-2 rounded-lg text-center print:border-black print:bg-transparent">
                  <p className="text-[9px] font-bold text-purple-800 uppercase print:text-black">🎁 Bonus Diberikan:</p>
                  <p className="text-xs font-black text-purple-900 print:text-black">{trxDetail.bonus_diberikan}</p>
                </div>
              )}

              <div className="text-center mt-6 text-[9px] text-slate-500 italic font-medium print:text-black">
                Terima kasih atas kunjungannya.<br/>Barang yang sudah dibeli tidak dapat ditukar/dikembalikan.
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 shrink-0 print:hidden">
              <button onClick={() => setShowModal(false)} className="w-full bg-slate-800 hover:bg-slate-900 text-white font-bold py-3 rounded-xl shadow-md">Tutup Detail</button>
            </div>
          </div>

          {/* CSS UNTUK CETAK STRUK KASIR (Termal 58mm) */}
          {modeCetak && (
            <style dangerouslySetInnerHTML={{__html: `
              @media print {
                body * { visibility: hidden; }
                .fixed.inset-0 { position: absolute; left: 0; top: 0; padding: 0; background: white; visibility: visible; }
                .fixed.inset-0 * { visibility: visible; }
                .w-\\[80mm\\] { width: 58mm; margin: 0; padding: 0; box-shadow: none; border: none; }
                @page { size: 58mm auto; margin: 0mm; }
              }
            `}} />
          )}
        </div>
      )}

      {/* ================= GLOBAL CSS UNTUK CETAK LAPORAN PDF A4 ================= */}
      {!modeCetak && (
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
      )}
      
    </div>
  )
}

export default Laporan
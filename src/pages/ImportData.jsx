import { useState } from 'react'
import { collection, doc, writeBatch, getDocs } from 'firebase/firestore'
import { db } from '../firebase'
import Swal from 'sweetalert2'

function ImportData() {
  const [rawData, setRawData] = useState('')

  const handleHapusSemua = async () => {
    Swal.fire({
      title: 'Hapus Semua Outlet Lama?',
      text: 'Data tidak bisa dikembalikan!',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      confirmButtonText: 'Ya, Hapus Semua!'
    }).then(async (res) => {
      if (res.isConfirmed) {
        Swal.showLoading()
        try {
          const snapshot = await getDocs(collection(db, 'outlets'))
          const batchArray = [writeBatch(db)]
          let opCount = 0
          let batchIdx = 0

          snapshot.docs.forEach(document => {
            batchArray[batchIdx].delete(document.ref)
            opCount++
            if (opCount === 450) {
              batchArray.push(writeBatch(db))
              batchIdx++
              opCount = 0
            }
          })

          for (const b of batchArray) {
            await b.commit()
          }
          Swal.fire('Bersih!', `${snapshot.docs.length} Outlet terhapus.`, 'success')
        } catch (err) {
          Swal.fire('Gagal', err.message, 'error')
        }
      }
    })
  }

  const handleImport = async () => {
    if (!rawData.trim()) return Swal.fire('Kosong', 'Paste data Excel di kotak teks dulu!', 'error')
    
    const baris = rawData.split('\n').filter(b => b.trim() !== '')
    if (baris.length < 2) return Swal.fire('Error', 'Data tidak valid. Pastikan ada baris judul (header) dan isi datanya.', 'error')

    const headers = baris[0].split('\t').map(h => h.trim().toLowerCase())
    
    const parsedData = []
    for (let i = 1; i < baris.length; i++) {
      const kolom = baris[i].split('\t')
      const item = {}
      headers.forEach((head, index) => {
        item[head] = kolom[index] ? kolom[index].trim() : ''
      })
      
      const rollOn = parseInt(item['roll_on'] || item['roll on']) || 0
      const spray = parseInt(item['spray']) || 0
      const namaToko = item['nama_toko'] || item['nama toko'] || item['toko'] || 'Toko Baru'
      const titipanAktifArray = []
        if (rollOn > 0) titipanAktifArray.push({ nama: 'Roll On', qty: rollOn })
        if (spray > 0) titipanAktifArray.push({ nama: 'Spray', qty: spray })

    parsedData.push({
      nama_toko: namaToko,
      kabupaten: item['kabupaten'] || '',
      kecamatan: item['kecamatan'] || '',
      alamat: item['alamat'] || '',
      pemilik: item['pemilik'] || '',
      no_hp: item['no_hp'] || item['no hp'] || '',
      titipan_aktif: titipanAktifArray, // <-- INI YANG MENYAMBUNGKAN KE Outlet.jsx
      bonus_terhutang: 0,
      terakhir_dikunjungi: ''
    })
    }

    Swal.fire({
      title: `Siap Import ${parsedData.length} Outlet?`,
      icon: 'info',
      showCancelButton: true,
      confirmButtonText: 'Mulai Import!'
    }).then(async (res) => {
      if (res.isConfirmed) {
        Swal.showLoading()
        try {
          const batchArray = [writeBatch(db)]
          let opCount = 0
          let batchIdx = 0
          
          parsedData.forEach(data => {
            const refBaru = doc(collection(db, 'outlets'))
            batchArray[batchIdx].set(refBaru, data)
            opCount++
            if (opCount === 450) {
              batchArray.push(writeBatch(db))
              batchIdx++
              opCount = 0
            }
          })
          
          for (const b of batchArray) {
            await b.commit()
          }
          
          Swal.fire('Berhasil', `${parsedData.length} Outlet & Stok Titipan berhasil di-import!`, 'success')
          setRawData('') // Kosongkan form setelah sukses
        } catch (error) {
          Swal.fire('Gagal', error.message, 'error')
        }
      }
    })
  }

  return (
    <div className="p-4 md:p-8 bg-slate-50 min-h-screen">
      <div className="max-w-4xl mx-auto bg-white p-6 rounded-2xl shadow-lg border border-slate-200">
        <h1 className="text-2xl font-black text-slate-800 mb-6 flex items-center gap-2">📥 Pusat Import Data Outlet</h1>
        
        <div className="bg-red-50 border border-red-200 p-4 rounded-xl mb-6">
          <h2 className="font-bold text-red-800 mb-2">Langkah 1: Hapus Data Lama</h2>
          <p className="text-sm text-red-600 mb-3">Kosongkan database outlet sebelum memasukkan data Excel yang baru agar tidak terjadi penumpukan/ganda.</p>
          <button onClick={handleHapusSemua} className="bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-6 rounded-lg shadow-sm">🗑️ Hapus Semua Data Outlet Lama</button>
        </div>

        <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl">
          <h2 className="font-bold text-blue-800 mb-2">Langkah 2: Copy-Paste Data Excel</h2>
          <ul className="text-sm text-blue-700 mb-3 list-decimal ml-4 space-y-1">
            <li>Buka file Excel <b>Data Outlet dan Stok.xlsx</b>.</li>
            <li>Pilih satu Sheet (misal: Pamekasan), tekan <b>Ctrl + A</b> (Block semua termasuk judul kolom).</li>
            <li>Tekan <b>Ctrl + C</b> (Copy).</li>
            <li>Klik di dalam kotak di bawah ini, lalu tekan <b>Ctrl + V</b> (Paste).</li>
          </ul>
          
          <textarea 
            value={rawData} 
            onChange={(e) => setRawData(e.target.value)}
            placeholder="Paste (Ctrl+V) data Excel di sini..."
            className="w-full h-64 p-4 border border-blue-300 rounded-lg text-xs font-mono bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 whitespace-pre overflow-x-auto"
          ></textarea>
          
          <button onClick={handleImport} className="w-full mt-4 bg-blue-600 hover:bg-blue-700 text-white font-black py-4 rounded-xl shadow-md text-lg">🚀 PROSES IMPORT DATA</button>
        </div>
      </div>
    </div>
  )
}

export default ImportData
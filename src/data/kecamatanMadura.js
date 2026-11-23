export const KECAMATAN_MADURA = {
  Pamekasan: [
    'Batumarmar',
    'Galis',
    'Kadur',
    'Larangan',
    'Pademawu',
    'Pakong',
    'Palengaan',
    'Pamekasan',
    'Pasean',
    'Pegantenan',
    'Proppo',
    'Tlanakan',
    'Waru'
  ],
  Sampang: [
    'Banyuates',
    'Camplong',
    'Jrengik',
    'Karangpenang',
    'Kedungdung',
    'Ketapang',
    'Omben',
    'Pangarengan',
    'Robatal',
    'Sampang',
    'Sokobanah',
    'Sreseh',
    'Tambelangan',
    'Torjun'
  ],
  Sumenep: [
    'Ambunten',
    'Arjasa',
    'Batang-Batang',
    'Batuan',
    'Batuputih',
    'Bluto',
    'Dasuk',
    'Dungkek',
    'Ganding',
    'Gapura',
    'Gayam',
    'Gili Genting',
    'Guluk-Guluk',
    'Kalianget',
    'Kangayan',
    'Kota Sumenep',
    'Lenteng',
    'Manding',
    'Masalembu',
    'Nonggunong',
    'Pasongsongan',
    'Pragaan',
    'Raas',
    'Rubaru',
    'Sapeken',
    'Saronggi',
    'Talango'
  ],
  Bangkalan: [
    'Arosbaya',
    'Bangkalan',
    'Blega',
    'Burneh',
    'Galis',
    'Geger',
    'Kamal',
    'Klampis',
    'Kokop',
    'Konang',
    'Kwanyar',
    'Labang',
    'Modung',
    'Sepulu',
    'Socah',
    'Tanah Merah',
    'Tanjung Bumi',
    'Tragah'
  ]
}

// Opsional: jika butuh daftar rata (flat array) untuk pencarian/filter
export const SEMUA_KECAMATAN_MADURA = Object.entries(KECAMATAN_MADURA).flatMap(
  ([kabupaten, daftarKecamatan]) =>
    daftarKecamatan.map((kecamatan) => ({
      kabupaten,
      kecamatan,
      label: `${kecamatan} (${kabupaten})`
    }))
)
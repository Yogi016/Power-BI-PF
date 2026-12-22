/**
 * Daftar provinsi, kabupaten, dan kota di Indonesia untuk pilihan tempat tujuan SPD.
 * 38 provinsi, 416 kabupaten, dan 98 kota (termasuk wilayah administrasi di Jakarta).
 */

/** [provinsi, kabupaten, kota], nama dipisah koma. */
const DATA: ReadonlyArray<readonly [string, string, string]> = [
  ['Aceh', 'Aceh Barat,Aceh Barat Daya,Aceh Besar,Aceh Jaya,Aceh Selatan,Aceh Singkil,Aceh Tamiang,Aceh Tengah,Aceh Tenggara,Aceh Timur,Aceh Utara,Bener Meriah,Bireuen,Gayo Lues,Nagan Raya,Pidie,Pidie Jaya,Simeulue', 'Banda Aceh,Langsa,Lhokseumawe,Sabang,Subulussalam'],
  ['Sumatera Utara', 'Asahan,Batu Bara,Dairi,Deli Serdang,Humbang Hasundutan,Karo,Labuhanbatu,Labuhanbatu Selatan,Labuhanbatu Utara,Langkat,Mandailing Natal,Nias,Nias Barat,Nias Selatan,Nias Utara,Padang Lawas,Padang Lawas Utara,Pakpak Bharat,Samosir,Serdang Bedagai,Simalungun,Tapanuli Selatan,Tapanuli Tengah,Tapanuli Utara,Toba', 'Binjai,Gunungsitoli,Medan,Padangsidimpuan,Pematangsiantar,Sibolga,Tanjungbalai,Tebing Tinggi'],
  ['Sumatera Barat', 'Agam,Dharmasraya,Kepulauan Mentawai,Lima Puluh Kota,Padang Pariaman,Pasaman,Pasaman Barat,Pesisir Selatan,Sijunjung,Solok,Solok Selatan,Tanah Datar', 'Bukittinggi,Padang,Padang Panjang,Pariaman,Payakumbuh,Sawahlunto,Solok'],
  ['Riau', 'Bengkalis,Indragiri Hilir,Indragiri Hulu,Kampar,Kepulauan Meranti,Kuantan Singingi,Pelalawan,Rokan Hilir,Rokan Hulu,Siak', 'Dumai,Pekanbaru'],
  ['Jambi', 'Batanghari,Bungo,Kerinci,Merangin,Muaro Jambi,Sarolangun,Tanjung Jabung Barat,Tanjung Jabung Timur,Tebo', 'Jambi,Sungai Penuh'],
  ['Sumatera Selatan', 'Banyuasin,Empat Lawang,Lahat,Muara Enim,Musi Banyuasin,Musi Rawas,Musi Rawas Utara,Ogan Ilir,Ogan Komering Ilir,Ogan Komering Ulu,Ogan Komering Ulu Selatan,Ogan Komering Ulu Timur,Penukal Abab Lematang Ilir', 'Lubuk Linggau,Pagar Alam,Palembang,Prabumulih'],
  ['Bengkulu', 'Bengkulu Selatan,Bengkulu Tengah,Bengkulu Utara,Kaur,Kepahiang,Lebong,Mukomuko,Rejang Lebong,Seluma', 'Bengkulu'],
  ['Lampung', 'Lampung Barat,Lampung Selatan,Lampung Tengah,Lampung Timur,Lampung Utara,Mesuji,Pesawaran,Pesisir Barat,Pringsewu,Tanggamus,Tulang Bawang,Tulang Bawang Barat,Way Kanan', 'Bandar Lampung,Metro'],
  ['Kepulauan Bangka Belitung', 'Bangka,Bangka Barat,Bangka Selatan,Bangka Tengah,Belitung,Belitung Timur', 'Pangkalpinang'],
  ['Kepulauan Riau', 'Bintan,Karimun,Kepulauan Anambas,Lingga,Natuna', 'Batam,Tanjungpinang'],
  ['DKI Jakarta', 'Kepulauan Seribu', 'Jakarta Barat,Jakarta Pusat,Jakarta Selatan,Jakarta Timur,Jakarta Utara'],
  ['Jawa Barat', 'Bandung,Bandung Barat,Bekasi,Bogor,Ciamis,Cianjur,Cirebon,Garut,Indramayu,Karawang,Kuningan,Majalengka,Pangandaran,Purwakarta,Subang,Sukabumi,Sumedang,Tasikmalaya', 'Bandung,Banjar,Bekasi,Bogor,Cimahi,Cirebon,Depok,Sukabumi,Tasikmalaya'],
  ['Jawa Tengah', 'Banjarnegara,Banyumas,Batang,Blora,Boyolali,Brebes,Cilacap,Demak,Grobogan,Jepara,Karanganyar,Kebumen,Kendal,Klaten,Kudus,Magelang,Pati,Pekalongan,Pemalang,Purbalingga,Purworejo,Rembang,Semarang,Sragen,Sukoharjo,Tegal,Temanggung,Wonogiri,Wonosobo', 'Magelang,Pekalongan,Salatiga,Semarang,Surakarta,Tegal'],
  ['DI Yogyakarta', 'Bantul,Gunungkidul,Kulon Progo,Sleman', 'Yogyakarta'],
  ['Jawa Timur', 'Bangkalan,Banyuwangi,Blitar,Bojonegoro,Bondowoso,Gresik,Jember,Jombang,Kediri,Lamongan,Lumajang,Madiun,Magetan,Malang,Mojokerto,Nganjuk,Ngawi,Pacitan,Pamekasan,Pasuruan,Ponorogo,Probolinggo,Sampang,Sidoarjo,Situbondo,Sumenep,Trenggalek,Tuban,Tulungagung', 'Batu,Blitar,Kediri,Madiun,Malang,Mojokerto,Pasuruan,Probolinggo,Surabaya'],
  ['Banten', 'Lebak,Pandeglang,Serang,Tangerang', 'Cilegon,Serang,Tangerang,Tangerang Selatan'],
  ['Bali', 'Badung,Bangli,Buleleng,Gianyar,Jembrana,Karangasem,Klungkung,Tabanan', 'Denpasar'],
  ['Nusa Tenggara Barat', 'Bima,Dompu,Lombok Barat,Lombok Tengah,Lombok Timur,Lombok Utara,Sumbawa,Sumbawa Barat', 'Bima,Mataram'],
  ['Nusa Tenggara Timur', 'Alor,Belu,Ende,Flores Timur,Kupang,Lembata,Malaka,Manggarai,Manggarai Barat,Manggarai Timur,Nagekeo,Ngada,Rote Ndao,Sabu Raijua,Sikka,Sumba Barat,Sumba Barat Daya,Sumba Tengah,Sumba Timur,Timor Tengah Selatan,Timor Tengah Utara', 'Kupang'],
  ['Kalimantan Barat', 'Bengkayang,Kapuas Hulu,Kayong Utara,Ketapang,Kubu Raya,Landak,Melawi,Mempawah,Sambas,Sanggau,Sekadau,Sintang', 'Pontianak,Singkawang'],
  ['Kalimantan Tengah', 'Barito Selatan,Barito Timur,Barito Utara,Gunung Mas,Kapuas,Katingan,Kotawaringin Barat,Kotawaringin Timur,Lamandau,Murung Raya,Pulang Pisau,Seruyan,Sukamara', 'Palangka Raya'],
  ['Kalimantan Selatan', 'Balangan,Banjar,Barito Kuala,Hulu Sungai Selatan,Hulu Sungai Tengah,Hulu Sungai Utara,Kotabaru,Tabalong,Tanah Bumbu,Tanah Laut,Tapin', 'Banjarbaru,Banjarmasin'],
  ['Kalimantan Timur', 'Berau,Kutai Barat,Kutai Kartanegara,Kutai Timur,Mahakam Ulu,Paser,Penajam Paser Utara', 'Balikpapan,Bontang,Samarinda'],
  ['Kalimantan Utara', 'Bulungan,Malinau,Nunukan,Tana Tidung', 'Tarakan'],
  ['Sulawesi Utara', 'Bolaang Mongondow,Bolaang Mongondow Selatan,Bolaang Mongondow Timur,Bolaang Mongondow Utara,Kepulauan Sangihe,Kepulauan Siau Tagulandang Biaro,Kepulauan Talaud,Minahasa,Minahasa Selatan,Minahasa Tenggara,Minahasa Utara', 'Bitung,Kotamobagu,Manado,Tomohon'],
  ['Sulawesi Tengah', 'Banggai,Banggai Kepulauan,Banggai Laut,Buol,Donggala,Morowali,Morowali Utara,Parigi Moutong,Poso,Sigi,Tojo Una-Una,Tolitoli', 'Palu'],
  ['Sulawesi Selatan', 'Bantaeng,Barru,Bone,Bulukumba,Enrekang,Gowa,Jeneponto,Kepulauan Selayar,Luwu,Luwu Timur,Luwu Utara,Maros,Pangkajene dan Kepulauan,Pinrang,Sidenreng Rappang,Sinjai,Soppeng,Takalar,Tana Toraja,Toraja Utara,Wajo', 'Makassar,Palopo,Parepare'],
  ['Sulawesi Tenggara', 'Bombana,Buton,Buton Selatan,Buton Tengah,Buton Utara,Kolaka,Kolaka Timur,Kolaka Utara,Konawe,Konawe Kepulauan,Konawe Selatan,Konawe Utara,Muna,Muna Barat,Wakatobi', 'Baubau,Kendari'],
  ['Gorontalo', 'Boalemo,Bone Bolango,Gorontalo,Gorontalo Utara,Pohuwato', 'Gorontalo'],
  ['Sulawesi Barat', 'Majene,Mamasa,Mamuju,Mamuju Tengah,Pasangkayu,Polewali Mandar', ''],
  ['Maluku', 'Buru,Buru Selatan,Kepulauan Aru,Kepulauan Tanimbar,Maluku Barat Daya,Maluku Tengah,Maluku Tenggara,Seram Bagian Barat,Seram Bagian Timur', 'Ambon,Tual'],
  ['Maluku Utara', 'Halmahera Barat,Halmahera Selatan,Halmahera Tengah,Halmahera Timur,Halmahera Utara,Kepulauan Sula,Pulau Morotai,Pulau Taliabu', 'Ternate,Tidore Kepulauan'],
  ['Papua', 'Biak Numfor,Jayapura,Keerom,Kepulauan Yapen,Mamberamo Raya,Sarmi,Supiori,Waropen', 'Jayapura'],
  ['Papua Barat', 'Fakfak,Kaimana,Manokwari,Manokwari Selatan,Pegunungan Arfak,Teluk Bintuni,Teluk Wondama', ''],
  ['Papua Barat Daya', 'Maybrat,Raja Ampat,Sorong,Sorong Selatan,Tambrauw', 'Sorong'],
  ['Papua Selatan', 'Asmat,Boven Digoel,Mappi,Merauke', ''],
  ['Papua Tengah', 'Deiyai,Dogiyai,Intan Jaya,Mimika,Nabire,Paniai,Puncak,Puncak Jaya', ''],
  ['Papua Pegunungan', 'Jayawijaya,Lanny Jaya,Mamberamo Tengah,Nduga,Pegunungan Bintang,Tolikara,Yahukimo,Yalimo', ''],
];

/** Satu pilihan pada kolom Tempat tujuan. */
export interface PilihanTujuan {
  /** Nama tanpa kata Kabupaten/Kota, sama seperti yang biasa ditulis di SPD. */
  nama: string;
  /** Pembeda untuk nama yang sama, misalnya "Kabupaten dan Kota · Jawa Barat". */
  keterangan: string;
}

const pisah = (nama: string) => (nama ? nama.split(',') : []);

export const PROVINSI: readonly string[] = DATA.map(([provinsi]) => provinsi);

/** Setiap kabupaten dan kota apa adanya, tanpa digabung. */
export const KABUPATEN_KOTA = DATA.flatMap(([provinsi, kabupaten, kota]) => [
  ...pisah(kabupaten).map((nama) => ({ nama, jenis: 'Kabupaten' as const, provinsi })),
  ...pisah(kota).map((nama) => ({ nama, jenis: 'Kota' as const, provinsi })),
]);

/** Pilihan tujuan urut abjad. Kabupaten dan kota senama di satu provinsi jadi satu pilihan. */
export const DAFTAR_WILAYAH: readonly PilihanTujuan[] = (() => {
  const gabungan = new Map<string, { nama: string; jenis: string[]; provinsi: string }>();
  for (const { nama, jenis, provinsi } of KABUPATEN_KOTA) {
    const kunci = `${nama}|${provinsi}`;
    const ada = gabungan.get(kunci);
    if (ada) ada.jenis.push(jenis);
    else gabungan.set(kunci, { nama, jenis: [jenis], provinsi });
  }
  return [
    ...PROVINSI.map((nama) => ({ nama, keterangan: 'Provinsi' })),
    ...[...gabungan.values()].map(({ nama, jenis, provinsi }) => ({ nama, keterangan: `${jenis.join(' dan ')} · ${provinsi}` })),
  ].sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
})();

/** Spasi dan tanda baca diabaikan, jadi "palangkaraya" tetap menemukan "Palangka Raya". */
const rapat = (teks: string) => teks.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Tujuan yang pernah dipakai, lalu semua wilayah lain. */
export function gabungTujuan(riwayat: readonly string[]): PilihanTujuan[] {
  const dariRiwayat = new Set<PilihanTujuan>();
  const pernah = riwayat.map((nama) => {
    const cocok = DAFTAR_WILAYAH.filter((w) => w.nama.toLowerCase() === nama.toLowerCase());
    // Nama yang ada di beberapa provinsi tidak bisa dipastikan wilayahnya, jadi semuanya tetap tampil.
    if (cocok.length !== 1) return { nama, keterangan: 'Pernah dituju' };
    dariRiwayat.add(cocok[0]);
    return { nama, keterangan: `Pernah dituju · ${cocok[0].keterangan}` };
  });
  return [...pernah, ...DAFTAR_WILAYAH.filter((w) => !dariRiwayat.has(w))];
}

/**
 * Setiap kata harus ada di nama, jenis, atau provinsi. Nama yang diawali teks
 * pencarian tampil lebih dulu, lalu nama yang memuatnya, lalu sisanya.
 */
export function cariTujuan(pilihan: readonly PilihanTujuan[], teks: string): PilihanTujuan[] {
  const cari = rapat(teks);
  if (!cari) return [...pilihan];
  const kata = teks.split(/\s+/).map(rapat).filter(Boolean);
  const peringkat = (nama: string) => (nama.startsWith(cari) ? 0 : nama.includes(cari) ? 1 : 2);
  return pilihan
    .map((item) => ({ item, nama: rapat(item.nama), semua: rapat(`${item.nama}${item.keterangan}`) }))
    .filter(({ semua }) => semua.includes(cari) || kata.every((k) => semua.includes(k)))
    .sort((a, b) => peringkat(a.nama) - peringkat(b.nama))
    .map(({ item }) => item);
}

/**
 * Logika murni untuk SPD (Surat Perjalanan Dinas): nomor surat, saran isian
 * dari SPD terdahulu, dan validasi. Tanpa React, Supabase, atau DOM.
 *
 * Jangan menaruh nama atau nomor pegawai di sini. Data itu hanya berasal dari
 * tabel `spd_records`.
 */

export type SpdJenis = 'PD-DN' | 'PD-LN';

export interface SpdPengikut {
  nama: string;
  golongan: string;
  jabatan: string;
  keterangan: string;
}

export interface SpdPenandatangan {
  jabatan: string;
  nama: string;
}

/** Isian cuti di sisi kanan surat. Selalu diketik sendiri; tidak pernah disarankan. */
export interface SpdCuti {
  hakTahun: string;
  lalu: string;
  panjar: string;
  masukKembali: string;
  berikutnya: string;
}

/** Urutan dan tulisan sama dengan surat aslinya. */
export const CUTI_FIELDS: readonly (readonly [keyof SpdCuti, string])[] = [
  ['hakTahun', 'Hak cuti tahun ke'],
  ['lalu', 'Cuti yang lalu'],
  ['panjar', 'Panjar Cuti yang telah dijalankan'],
  ['masukKembali', 'Harus masuk bekerja kembali'],
  ['berikutnya', 'Cuti y.a.d jatuh pada'],
];

export const emptyCuti = (): SpdCuti => ({ hakTahun: '', lalu: '', panjar: '', masukKembali: '', berikutnya: '' });

/** Isi satu surat. Tanggal selalu 'YYYY-MM-DD'; string kosong berarti belum ada data. */
export interface SpdData {
  nomorUrut: string;
  nomorKode: string;
  nomorAkhiran: string;
  nama: string;
  noPekerja: string;
  pangkat: string;
  jabatan: string;
  eselon: string;
  jenis: SpdJenis;
  asal: string;
  tujuan: string;
  tanggalMulai: string;
  tanggalKembali: string;
  kendaraan: string;
  biaya: string;
  keperluan: string[];
  pengikut: SpdPengikut[];
  kotaSurat: string;
  tanggalSurat: string;
  /** Satu atau dua orang. Yang terakhir selalu di kolom kanan surat. */
  penandatangan: SpdPenandatangan[];
  cuti: SpdCuti;
}

export interface SpdRecord extends SpdData {
  id: string;
  sumber: 'app' | 'impor';
  /** Kunci impor (file + tab). Null untuk SPD buatan aplikasi. */
  sumberKunci: string | null;
  createdAt: string;
  /** Orangnya tidak ditawarkan di pilihan nama. Undefined bila kolomnya belum ada di database. */
  diLuarTim?: boolean;
}

export const MAX_PENGIKUT = 3;
export const NOMOR_AKHIRAN_DEFAULT = 'S2';

const BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export const emptySpd = (): SpdData => ({
  nomorUrut: '',
  nomorKode: '',
  nomorAkhiran: NOMOR_AKHIRAN_DEFAULT,
  nama: '',
  noPekerja: '',
  pangkat: '',
  jabatan: '',
  eselon: '',
  jenis: 'PD-DN',
  asal: '',
  tujuan: '',
  tanggalMulai: '',
  tanggalKembali: '',
  kendaraan: '',
  biaya: '',
  keperluan: [''],
  pengikut: [],
  kotaSurat: 'Jakarta',
  tanggalSurat: '',
  penandatangan: [{ jabatan: '', nama: '' }],
  cuti: emptyCuti(),
});

// ── Teks dan tanggal ────────────────────────────────────────────────

export const cleanText = (value: unknown): string =>
  String(value ?? '').replace(/\s+/g, ' ').trim();

/** '2026-12-15' → '15 Desember 2026'. Tidak lewat Date agar bebas zona waktu. */
export function formatTanggal(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return '';
  const bulan = BULAN[Number(m[2]) - 1];
  return bulan ? `${Number(m[3])} ${bulan} ${m[1]}` : '';
}

/** 'Jakarta, 07 Desember 2026' → '2026-12-07'. String kosong bila tidak terbaca. */
export function parseTanggal(text: string): string {
  const m = /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/.exec(text);
  if (!m) return '';
  const bulan = BULAN.findIndex((b) => b.toLowerCase() === m[2].toLowerCase());
  if (bulan < 0) return '';
  return `${m[3]}-${String(bulan + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

// ── Nomor surat ─────────────────────────────────────────────────────

/** Bagian yang belum diketahui dibiarkan kosong, seperti pada surat yang sudah ada. */
export function formatNomor(spd: SpdData): string {
  const [tahun = '', bulan = ''] = spd.tanggalMulai.split('-');
  const urut = spd.nomorUrut.trim() || '      ';
  return `SPD-${urut}/${bulan || '  '}A${spd.nomorKode.trim() || '    '}/${tahun || '    '}-${spd.nomorAkhiran.trim()}`;
}

export function parseNomor(text: string): { urut: string; kode: string; akhiran: string } | null {
  const m = /SPD-\s*([\d.]*)\s*\/\s*\d{2}A(\d+)\s*\/\s*\d{4}-(\w+)/.exec(text);
  return m ? { urut: m[1], kode: m[2], akhiran: m[3] } : null;
}

const urutKey = (urut: string) => urut.trim().replace(/^0+(?=\d)/, '');

/**
 * SPD lain pada tahun yang sama dengan nomor urut yang sama. SPD milik orang
 * yang sama pada tanggal yang sama dianggap surat yang sama (misalnya sudah
 * disalin ke spreadsheet lalu diimpor), jadi tidak dihitung bentrok.
 */
export function findNomorBentrok(spd: SpdData, records: SpdRecord[], ownId: string | null): SpdRecord[] {
  const urut = urutKey(spd.nomorUrut);
  if (!urut) return [];
  const tahun = spd.tanggalMulai.slice(0, 4);
  return records.filter((r) =>
    r.id !== ownId &&
    urutKey(r.nomorUrut) === urut &&
    r.tanggalMulai.slice(0, 4) === tahun &&
    !(isSamePerson(r.nama, spd.nama) && r.tanggalMulai === spd.tanggalMulai));
}

// ── Pencocokan nama ─────────────────────────────────────────────────

const nameTokens = (nama: string) =>
  cleanText(nama).toLowerCase().replace(/[.,]/g, '').split(' ').filter(Boolean);

function editDistanceAtMostOne(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const restA = a.slice(i);
  const restB = b.slice(i);
  return restA.slice(1) === restB.slice(1) || restA.slice(1) === restB || restA === restB.slice(1);
}

/**
 * Satu orang kerap ditulis berbeda di surat: beda kapital, salah satu huruf,
 * nama belakang disingkat, atau nama tengah dihilangkan.
 */
export function isSamePerson(a: string, b: string): boolean {
  const ta = nameTokens(a);
  const tb = nameTokens(b);
  if (!ta.length || !tb.length) return false;
  if (ta.join(' ') === tb.join(' ')) return true;
  if (ta.length === 1 || tb.length === 1) return false;

  if (ta.length === tb.length) {
    const abbreviated = ta.every((t, i) =>
      t === tb[i] || (i > 0 && (t.length === 1 || tb[i].length === 1) && t[0] === tb[i][0]));
    if (abbreviated) return true;
    const joinedA = ta.join(' ');
    return joinedA.length >= 10 && editDistanceAtMostOne(joinedA, tb.join(' '));
  }

  const [short, long] = ta.length < tb.length ? [ta, tb] : [tb, ta];
  return short[0] === long[0] &&
    short[short.length - 1] === long[long.length - 1] &&
    short.every((t) => long.includes(t));
}

// ── Saran isian dari riwayat ────────────────────────────────────────

export interface SpdPegawai {
  /** Ejaan yang paling sering dipakai. */
  nama: string;
  /** Dari SPD terbaru yang memuatnya; kosong bila tidak ada satu pun. */
  noPekerja: string;
  jabatan: string;
  /** Cukup satu surat yang bertanda, supaya surat baru orang itu tidak memunculkannya lagi. */
  diLuarTim: boolean;
  /** Terbaru lebih dulu. */
  riwayat: SpdRecord[];
}

export const sortTerbaru = (records: SpdRecord[]): SpdRecord[] =>
  [...records].sort((a, b) =>
    b.tanggalMulai.localeCompare(a.tanggalMulai) || b.createdAt.localeCompare(a.createdAt));

export function groupPegawai(records: SpdRecord[]): SpdPegawai[] {
  const groups: SpdRecord[][] = [];
  for (const record of sortTerbaru(records)) {
    if (!cleanText(record.nama)) continue;
    const group = groups.find((g) => g.some((r) => isSamePerson(r.nama, record.nama)));
    if (group) group.push(record);
    else groups.push([record]);
  }
  return groups
    .map((riwayat) => ({
      nama: mostCommon(riwayat.map((r) => cleanText(r.nama))),
      noPekerja: riwayat.find((r) => r.noPekerja)?.noPekerja ?? '',
      jabatan: riwayat.find((r) => r.jabatan)?.jabatan ?? '',
      diLuarTim: riwayat.some((r) => r.diLuarTim),
      riwayat,
    }))
    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
}

function mostCommon(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best = '';
  for (const [v, n] of counts) if (n > (counts.get(best) ?? 0)) best = v;
  return best;
}

export type SpdAutoField =
  | 'noPekerja' | 'pangkat' | 'jabatan' | 'eselon' | 'asal' | 'biaya'
  | 'nomorKode' | 'penandatangan' | 'kendaraan' | 'tanggalSurat' | 'cuti';

export interface SpdSaran {
  values: Partial<Pick<SpdData, SpdAutoField>>;
  /** Asal setiap nilai, untuk ditampilkan di bawah isian. */
  asalNilai: Partial<Record<SpdAutoField, string>>;
}

/** Pangkat, eselon, dan cuti sengaja tidak disarankan: kosong kecuali diisi pengguna. */
const PERSON_FIELDS = ['noPekerja', 'jabatan', 'asal', 'biaya', 'nomorKode'] as const;

const sumberLabel = (r: SpdRecord) => `Dari SPD ${formatTanggal(r.tanggalMulai) || 'terdahulu'}`;
const hasSigner = (r: SpdRecord) => r.penandatangan.some((p) => p.nama);

export function buildSaran(
  spd: Pick<SpdData, 'nama' | 'tujuan' | 'tanggalMulai'>,
  records: SpdRecord[],
): SpdSaran {
  const saran: SpdSaran = { values: {}, asalNilai: {} };
  const terbaru = sortTerbaru(records);
  const milikOrang = spd.nama ? terbaru.filter((r) => isSamePerson(r.nama, spd.nama)) : [];

  for (const field of PERSON_FIELDS) {
    const source = milikOrang.find((r) => r[field]);
    if (source) {
      saran.values[field] = source[field];
      saran.asalNilai[field] = sumberLabel(source);
    }
  }

  const signerSource = milikOrang.find(hasSigner);
  if (signerSource) {
    saran.values.penandatangan = signerSource.penandatangan.map((p) => ({ ...p }));
    saran.asalNilai.penandatangan = sumberLabel(signerSource);
  }

  // Kendaraan bergantung pada tujuan, bukan pada orangnya.
  const tujuan = cleanText(spd.tujuan).toLowerCase();
  const kendaraanSource = tujuan
    ? terbaru.find((r) => r.kendaraan && cleanText(r.tujuan).toLowerCase() === tujuan)
    : undefined;
  if (kendaraanSource) {
    saran.values.kendaraan = kendaraanSource.kendaraan;
    saran.asalNilai.kendaraan = `${sumberLabel(kendaraanSource)} ke tujuan yang sama`;
  }

  if (spd.tanggalMulai) {
    saran.values.tanggalSurat = spd.tanggalMulai;
    saran.asalNilai.tanggalSurat = 'Mengikuti tanggal berangkat';
  }
  return saran;
}

/**
 * Nomor pekerja yang dilengkapi di aplikasi tidak boleh hilang saat Excel yang
 * sama dimuat ulang, karena di spreadsheet kolomnya bisa masih kosong.
 */
export function pertahankanNoPekerja<T extends { sumberKunci: string; data: SpdData }>(rows: T[], records: SpdRecord[]): T[] {
  const tersimpan = new Map(records.map((r) => [r.sumberKunci, r]));
  return rows.map((row) => {
    const lama = tersimpan.get(row.sumberKunci);
    return !row.data.noPekerja && lama?.noPekerja && isSamePerson(lama.nama, row.data.nama)
      ? { ...row, data: { ...row.data, noPekerja: lama.noPekerja } }
      : row;
  });
}

// ── Validasi dan nama file ──────────────────────────────────────────

export type SpdErrors = Partial<Record<'nama' | 'keperluan' | 'tujuan' | 'tanggalMulai' | 'tanggalKembali', string>>;

export function validateSpd(spd: SpdData): SpdErrors {
  const errors: SpdErrors = {};
  if (!cleanText(spd.nama)) errors.nama = 'Isi nama pegawai.';
  if (!spd.keperluan.some((k) => cleanText(k))) errors.keperluan = 'Isi keperluan dinas.';
  if (!cleanText(spd.tujuan)) errors.tujuan = 'Isi tempat tujuan.';
  if (!spd.tanggalMulai) errors.tanggalMulai = 'Isi tanggal berangkat.';
  if (!spd.tanggalKembali) errors.tanggalKembali = 'Isi tanggal kembali.';
  else if (spd.tanggalMulai && spd.tanggalKembali < spd.tanggalMulai) {
    errors.tanggalKembali = 'Tanggal kembali tidak boleh sebelum tanggal berangkat.';
  }
  return errors;
}

/** Merapikan spasi dan membuang baris kosong sebelum disimpan atau dicetak. */
export function normalizeSpd(spd: SpdData): SpdData {
  const pengikut = spd.pengikut
    .map((p) => ({
      nama: cleanText(p.nama),
      golongan: cleanText(p.golongan),
      jabatan: cleanText(p.jabatan),
      keterangan: cleanText(p.keterangan),
    }))
    .filter((p) => p.nama);
  return {
    nomorUrut: cleanText(spd.nomorUrut),
    nomorKode: cleanText(spd.nomorKode),
    nomorAkhiran: cleanText(spd.nomorAkhiran),
    nama: cleanText(spd.nama),
    noPekerja: cleanText(spd.noPekerja),
    pangkat: cleanText(spd.pangkat),
    jabatan: cleanText(spd.jabatan),
    eselon: cleanText(spd.eselon),
    jenis: spd.jenis,
    asal: cleanText(spd.asal),
    tujuan: cleanText(spd.tujuan),
    tanggalMulai: spd.tanggalMulai,
    tanggalKembali: spd.tanggalKembali,
    kendaraan: cleanText(spd.kendaraan),
    biaya: cleanText(spd.biaya),
    keperluan: spd.keperluan.map(cleanText).filter(Boolean),
    pengikut,
    kotaSurat: cleanText(spd.kotaSurat),
    tanggalSurat: spd.tanggalSurat,
    penandatangan: spd.penandatangan
      .map((p) => ({ jabatan: cleanText(p.jabatan), nama: cleanText(p.nama) }))
      .filter((p) => p.jabatan || p.nama),
    cuti: Object.fromEntries(CUTI_FIELDS.map(([key]) => [key, cleanText(spd.cuti[key])])) as unknown as SpdCuti,
  };
}

export function spdFileName(spd: SpdData): string {
  const slug = (s: string) => cleanText(s).replace(/[^\p{L}\p{N}.]+/gu, '-').replace(/^[-.]+|[-.]+$/g, '');
  return `SPD_${slug(spd.nomorUrut) || 'tanpa-nomor'}_${slug(spd.nama)}_${spd.tanggalMulai}.pdf`;
}

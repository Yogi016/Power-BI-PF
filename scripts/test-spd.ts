/**
 * SPD: nomor surat, saran isian, pencocokan nama, validasi, dan impor Excel.
 * Semua nama di sini fiktif.
 *
 * Run: npx tsx scripts/test-spd.ts
 */
import assert from 'node:assert';
import * as XLSX from 'xlsx';
import {
  buildSaran, emptySpd, findNomorBentrok, formatNomor, formatTanggal, groupPegawai, isSamePerson, kendaraanBaku,
  normalizeSpd, parseNomor, parseTanggal, pertahankanNoPekerja, spdFileName, validateSpd, type SpdData, type SpdRecord,
} from '../lib/spd/spd';
import { parseSpdWorkbook } from '../lib/spd/spdImport';
import { cariTujuan, gabungTujuan, KABUPATEN_KOTA, PROVINSI } from '../lib/spd/wilayah';

let seq = 0;
const rec = (over: Partial<SpdRecord>): SpdRecord => ({
  ...emptySpd(), id: `r${++seq}`, sumber: 'impor', sumberKunci: null, createdAt: '2026-01-01', ...over,
});

// ── tanggal ─────────────────────────────────────────────────────────
assert.strictEqual(formatTanggal('2026-12-05'), '5 Desember 2026');
assert.strictEqual(formatTanggal(''), '');
assert.strictEqual(parseTanggal('Jakarta, 07 Desember 2026'), '2026-12-07');
assert.strictEqual(parseTanggal('Jakarta,12 Februari 2026'), '2026-02-12');
assert.strictEqual(parseTanggal('Jakarta,'), '');

// ── nomor ───────────────────────────────────────────────────────────
const base: SpdData = {
  ...emptySpd(), nomorUrut: '293', nomorKode: '0120', nama: 'Rani Kusuma', tujuan: 'Bandung',
  tanggalMulai: '2026-12-15', tanggalKembali: '2026-12-17', keperluan: ['Rapat'],
};
assert.strictEqual(formatNomor(base), 'SPD-293/12A0120/2026-S2');
assert.strictEqual(formatNomor({ ...base, nomorUrut: '' }), 'SPD-      /12A0120/2026-S2');
assert.deepStrictEqual(parseNomor('Nomor: SPD-183.2/08A0000/2026-S2'), { urut: '183.2', kode: '0000', akhiran: 'S2' });
assert.deepStrictEqual(parseNomor('Nomor: SPD-   /01A0120/2026-S2'), { urut: '', kode: '0120', akhiran: 'S2' });
assert.strictEqual(parseNomor('Catatan'), null);

const others = [
  rec({ id: 'x', nama: 'Bayu Pratama', nomorUrut: '293', tanggalMulai: '2026-11-01' }),
  rec({ id: 'y', nama: 'Bayu Pratama', nomorUrut: '293', tanggalMulai: '2025-11-01' }),
  rec({ id: 'z', nama: 'Rani Kusuma', nomorUrut: '293', tanggalMulai: '2026-12-15' }),
];
assert.deepStrictEqual(findNomorBentrok(base, others, null).map((r) => r.id), ['x'], 'tahun lain dan surat yang sama diabaikan');
assert.deepStrictEqual(findNomorBentrok(base, others, 'x'), []);
assert.deepStrictEqual(findNomorBentrok({ ...base, nomorUrut: '' }, others, null), []);
assert.strictEqual(findNomorBentrok({ ...base, nomorUrut: '96' }, [rec({ nomorUrut: '096', tanggalMulai: '2026-05-01', nama: 'Bayu Pratama' })], null).length, 1);

// ── nama ────────────────────────────────────────────────────────────
assert.ok(isSamePerson('Rani Kusuma', ' rani  kusuma '));
assert.ok(isSamePerson('Rani Dewi Kusumawardani', 'Rani Dewi K.'));
assert.ok(isSamePerson('Annisa Puspita', 'Anisa Puspita'));
assert.ok(isSamePerson('Bayu Adi Pratama', 'Bayu Pratama'));
assert.ok(!isSamePerson('Bayu Pratama', 'Rani Pratama'));
assert.ok(!isSamePerson('Muhammad Bayu Pratama', 'Bayu Rahman'));
assert.ok(!isSamePerson('Bayu', 'Bayu Pratama'), 'satu kata terlalu umum untuk digabung');
assert.ok(!isSamePerson('', ''));

// ── saran ───────────────────────────────────────────────────────────
const history = [
  rec({
    nama: 'Rani Kusuma', noPekerja: '111', pangkat: 'P5', eselon: 'II', jabatan: 'Officer Lama', asal: 'Jakarta', biaya: 'Fungsi A', nomorKode: '0120',
    tujuan: 'Bogor', kendaraan: 'Darat', tanggalMulai: '2026-03-01', penandatangan: [{ jabatan: 'Manajer', nama: 'Tono' }],
  }),
  rec({
    nama: 'Rani Kusuma', jabatan: 'Officer Baru', asal: 'Jakarta', nomorKode: '0120', tujuan: 'Bali', kendaraan: 'Udara',
    tanggalMulai: '2026-10-01', penandatangan: [{ jabatan: 'Direktur', nama: 'Sari' }, { jabatan: 'Presiden', nama: 'Budi' }],
  }),
  rec({ nama: 'Bayu Pratama', tujuan: 'Bogor', kendaraan: 'Darat & Udara', tanggalMulai: '2026-09-01' }),
];
const saran = buildSaran({ nama: 'rani kusuma', tujuan: 'bogor ', tanggalMulai: '2026-12-15' }, history);
assert.strictEqual(saran.values.jabatan, 'Officer Baru', 'jabatan dari SPD terbaru');
assert.strictEqual(saran.values.noPekerja, '111', 'mundur ke SPD terakhir yang memuatnya');
assert.strictEqual(saran.values.penandatangan?.length, 2);
assert.strictEqual(saran.values.kendaraan, 'Darat dan Udara', 'mengikuti tujuan, bukan orang, dan ditulis sesuai pilihan');
assert.strictEqual(buildSaran({ nama: '', tujuan: 'Bali', tanggalMulai: '' }, history).values.kendaraan, undefined, 'di luar pilihan tidak disarankan');
assert.deepStrictEqual(['darat', 'Darat/Udara', 'Udara dan Darat', 'Darat, Laut dan Udara', 'Udara', ''].map(kendaraanBaku),
  ['Darat', 'Darat dan Udara', 'Darat dan Udara', '', '', '']);
assert.strictEqual(saran.values.tanggalSurat, '2026-12-15');
assert.strictEqual(saran.values.pangkat, undefined, 'pangkat, eselon, dan cuti tidak pernah disarankan');
assert.strictEqual(saran.values.eselon, undefined);
assert.strictEqual(saran.values.cuti, undefined);
assert.deepStrictEqual(buildSaran({ nama: 'Orang Baru', tujuan: '', tanggalMulai: '' }, history).values, {});

const pegawai = groupPegawai([...history, rec({ nama: 'Rani  kusuma', tanggalMulai: '2026-01-01' })]);
assert.deepStrictEqual(pegawai.map((p) => [p.nama, p.riwayat.length]), [['Bayu Pratama', 1], ['Rani Kusuma', 3]]);
assert.deepStrictEqual(pegawai.map((p) => [p.noPekerja, p.jabatan]), [['', ''], ['111', 'Officer Baru']]);
assert.deepStrictEqual(
  groupPegawai([...history, rec({ nama: 'Bayu Pratama', tanggalMulai: '2026-01-01', diLuarTim: true })]).map((p) => p.diLuarTim),
  [true, false], 'satu surat bertanda cukup, dan tidak memengaruhi orang lain');

// ── validasi dan nama file ──────────────────────────────────────────
assert.deepStrictEqual(validateSpd(base), {});
assert.deepStrictEqual(Object.keys(validateSpd(emptySpd())), ['nama', 'keperluan', 'tujuan', 'tanggalMulai', 'tanggalKembali']);
assert.ok(validateSpd({ ...base, tanggalKembali: '2026-12-14' }).tanggalKembali);
assert.deepStrictEqual(validateSpd({ ...base, tanggalKembali: base.tanggalMulai }), {}, 'perjalanan sehari sah');
assert.deepStrictEqual(normalizeSpd({ ...base, keperluan: [' a  b ', ''] }).keperluan, ['a b']);
assert.strictEqual(normalizeSpd({ ...base, cuti: { ...base.cuti, lalu: ' 3  hari ' } }).cuti.lalu, '3 hari');
assert.strictEqual(spdFileName(base), 'SPD_293_Rani-Kusuma_2026-12-15.pdf');
assert.strictEqual(spdFileName({ ...base, nomorUrut: '', nama: 'Rani K.' }), 'SPD_tanpa-nomor_Rani-K_2026-12-15.pdf');

// ── impor ───────────────────────────────────────────────────────────
function sheet(cells: Record<string, string | number>): XLSX.WorkSheet {
  const ws: XLSX.WorkSheet = { '!ref': 'A1:S64' };
  for (const [ref, v] of Object.entries(cells)) ws[ref] = { t: typeof v === 'number' ? 'n' : 's', v };
  return ws;
}
const letter = (shift: number, extra: Record<string, string | number>) => {
  const r = (n: number) => n + shift;
  return sheet({
    A6: 'Nomor: SPD-293/12A0120/2026-S2', A10: '  Nama', F10: 'Rani Kusuma ', A11: '  No. Pekerja', F11: 41000001,
    A12: '  Pangkat / Golongan', A13: '  J a b a t a n ', F13: 'Officer', A14: '  Eselon', F14: '-',
    A19: '  Dari / asal', F19: 'Jakarta', A20: '  Tempat tujuan', F20: 'Bandung',
    A21: '  Terhitung mulai tgl.', F21: 46371, A22: '  Berangkat/kembali tgl.', F22: 46373,
    A23: '  Berkendaraan', F23: 'Darat', A24: '  Biaya ditanggung oleh', F24: 'Fungsi A',
    A25: '  Keterangan / Keperluan', A26: 1, [`A${r(27)}`]: 'No.', [`B${r(27)}`]: 'Nama Pengikut & No. Pekerja',
    [`Q${r(47)}`]: 'Jakarta, 15 Desember 2026', [`B${r(48)}`]: 'Yang Bersangkutan,',
    [`Q${r(49)}`]: 'Presiden', [`Q${r(54)}`]: 'Budi', ...extra,
  });
};
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, letter(0, { B26: '1. Rapat\n2. Survei', B29: 'Joko', J29: 'Driver' }), 'A');
XLSX.utils.book_append_sheet(wb, letter(2, { B26: 'Rapat', B27: 'Survei', I51: 'Direktur', I56: 'Sari' }), 'B');
XLSX.utils.book_append_sheet(wb, sheet({ A1: 'Catatan' }), 'Sheet2');
const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

const imported = parseSpdWorkbook(buffer, 'SPD Contoh (2).xlsx');
assert.deepStrictEqual(imported.dilewati, ['Sheet2']);
assert.deepStrictEqual(imported.rows.map((r) => r.sumberKunci), ['spd contoh|A', 'spd contoh|B']);
const [a, b] = imported.rows.map((r) => r.data);
assert.strictEqual(a.nama, 'Rani Kusuma');
assert.strictEqual(a.noPekerja, '41000001');
assert.strictEqual(a.eselon, '', 'tanda "-" bukan data');
assert.strictEqual(a.tanggalMulai, '2026-12-15');
assert.strictEqual(a.tanggalKembali, '2026-12-17');
assert.strictEqual(a.tanggalSurat, '2026-12-15');
assert.strictEqual(a.kotaSurat, 'Jakarta');
assert.deepStrictEqual(a.keperluan, ['Rapat', 'Survei']);
assert.deepStrictEqual(a.pengikut, [{ nama: 'Joko', golongan: '', jabatan: 'Driver', keterangan: '' }]);
assert.deepStrictEqual(a.penandatangan, [{ jabatan: 'Presiden', nama: 'Budi' }]);
assert.deepStrictEqual(b.keperluan, ['Rapat', 'Survei'], 'baris yang bergeser tetap terbaca');
assert.deepStrictEqual(b.penandatangan, [{ jabatan: 'Direktur', nama: 'Sari' }, { jabatan: 'Presiden', nama: 'Budi' }]);

const lengkap = [rec({ sumberKunci: 'f|A', nama: 'Rani Kusuma', noPekerja: '222' }), rec({ sumberKunci: 'f|C', nama: 'Bayu Pratama', noPekerja: '333' })];
const baris = (sumberKunci: string, noPekerja: string) => ({ sumberKunci, data: { ...base, noPekerja } });
assert.deepStrictEqual(
  pertahankanNoPekerja([baris('f|A', ''), baris('f|A', '999'), baris('f|B', ''), baris('f|C', '')], lengkap).map((r) => r.data.noPekerja),
  ['222', '999', '', ''], 'hanya mengisi yang kosong, untuk surat dan orang yang sama');

// ── tempat tujuan ───────────────────────────────────────────────────
assert.strictEqual(PROVINSI.length, 38);
assert.strictEqual(KABUPATEN_KOTA.filter((w) => w.jenis === 'Kabupaten').length, 416);
assert.strictEqual(KABUPATEN_KOTA.filter((w) => w.jenis === 'Kota').length, 98);
assert.strictEqual(new Set(KABUPATEN_KOTA.map((w) => `${w.jenis} ${w.nama}`)).size, 514, 'tidak ada yang tercatat dua kali');

const tujuan = gabungTujuan(['Gresik', 'Gresik - Samarinda']);
const namaTujuan = (teks: string) => cariTujuan(tujuan, teks).map((w) => w.nama);
assert.deepStrictEqual(tujuan.slice(0, 2).map((w) => w.keterangan), ['Pernah dituju · Kabupaten · Jawa Timur', 'Pernah dituju']);
assert.strictEqual(tujuan.filter((w) => w.nama === 'Gresik').length, 1, 'tidak dobel dengan riwayat');
assert.strictEqual(cariTujuan(tujuan, '').length, tujuan.length);
assert.deepStrictEqual(namaTujuan('palangkaraya'), ['Palangka Raya'], 'spasi diabaikan');
assert.deepStrictEqual(cariTujuan(tujuan, 'bandung')[0], { nama: 'Bandung', keterangan: 'Kabupaten dan Kota · Jawa Barat' });
assert.ok(namaTujuan('jawa timur').includes('Gresik'), 'cari lewat provinsi, termasuk yang dari riwayat');
assert.strictEqual(namaTujuan('malang')[0], 'Malang', 'yang diawali teks pencarian tampil dulu');
assert.deepStrictEqual(namaTujuan('luar negeri'), []);

console.log('✅ SPD: nomor, saran, tujuan, validasi, dan impor OK');

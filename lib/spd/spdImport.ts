/**
 * Membaca file Excel hasil unduhan spreadsheet SPD (satu tab = satu surat).
 * Berjalan di browser; file tidak dikirim ke mana pun dan tidak diubah.
 *
 * Posisi baris bergeser antar tab, jadi isian dicari lewat labelnya.
 */
import * as XLSX from 'xlsx';
import {
  cleanText, emptySpd, parseNomor, parseTanggal,
  type SpdData, type SpdPenandatangan, type SpdPengikut,
} from './spd';

export interface SpdImportRow {
  sumberKunci: string;
  data: SpdData;
}

export interface SpdImportResult {
  rows: SpdImportRow[];
  /** Nama tab yang bukan surat SPD atau tidak terbaca. */
  dilewati: string[];
}

const COL = { A: 0, B: 1, F: 5, G: 6, J: 9, Q: 16 } as const;

/** Unduhan berulang diberi akhiran " (1)" oleh browser; kuncinya harus tetap sama. */
const fileKey = (fileName: string) =>
  cleanText(fileName.replace(/\.xlsx?$/i, '').replace(/\s*\(\d+\)$/, '')).toLowerCase();

function parseSheet(ws: XLSX.WorkSheet): SpdData | null {
  if (!ws['!ref']) return null;
  const lastRow = Math.min(XLSX.utils.decode_range(ws['!ref']).e.r, 90);
  const raw = (r: number, c: number): unknown => ws[XLSX.utils.encode_cell({ r, c })]?.v;
  const text = (r: number, c: number) => cleanText(raw(r, c));
  const value = (r: number, c: number) => (text(r, c) === '-' ? '' : text(r, c));
  const date = (r: number, c: number): string => {
    const v = raw(r, c);
    if (typeof v !== 'number') return parseTanggal(cleanText(v));
    // Nomor seri Excel: 25569 = 1 Januari 1970. Dihitung dalam UTC agar bebas zona waktu.
    return new Date((Math.floor(v) - 25569) * 86_400_000).toISOString().slice(0, 10);
  };
  const findRow = (prefix: string, col: number = COL.A, from = 0): number => {
    const target = prefix.toLowerCase();
    for (let r = from; r <= lastRow; r++) if (text(r, col).toLowerCase().startsWith(target)) return r;
    return -1;
  };
  const field = (label: string) => {
    const r = findRow(label);
    return r < 0 ? '' : value(r, COL.F);
  };

  const nomor = parseNomor(text(findRow('Nomor:'), COL.A));
  const nama = field('Nama');
  if (!nomor || !nama) return null;

  const spd = emptySpd();
  spd.nomorUrut = nomor.urut;
  spd.nomorKode = nomor.kode;
  spd.nomorAkhiran = nomor.akhiran;
  spd.nama = nama;
  spd.noPekerja = field('No. Pekerja');
  spd.pangkat = field('Pangkat');
  spd.jabatan = field('J a b a t a n');
  spd.eselon = field('Eselon');
  spd.asal = field('Dari / asal');
  spd.tujuan = field('Tempat tujuan');
  spd.tanggalMulai = date(findRow('Terhitung mulai'), COL.F);
  spd.tanggalKembali = date(findRow('Berangkat/kembali'), COL.F);
  spd.kendaraan = field('Berkendaraan');
  spd.biaya = field('Biaya ditanggung');
  if (!spd.tanggalMulai) return null;

  const keperluanRow = findRow('Keterangan / Keperluan');
  const tableRow = findRow('No.', COL.A, keperluanRow + 1);
  spd.keperluan = [];
  for (let r = keperluanRow + 1; r < tableRow; r++) {
    for (const line of String(raw(r, COL.B) ?? '').split(/\r?\n/)) {
      const item = cleanText(line).replace(/^\d+\.\s*/, '');
      if (item) spd.keperluan.push(item);
    }
  }

  const pengikut: SpdPengikut[] = [];
  for (let r = tableRow + 2; r <= tableRow + 4; r++) {
    if (text(r, COL.B)) {
      pengikut.push({
        nama: value(r, COL.B),
        golongan: value(r, COL.G),
        jabatan: value(r, COL.J),
        keterangan: value(r, COL.Q),
      });
    }
  }
  spd.pengikut = pengikut;

  const ttdRow = findRow('Yang Bersangkutan', COL.B);
  if (ttdRow > 0) {
    spd.kotaSurat = text(ttdRow - 1, COL.Q).split(',')[0].replace(/[\d.]+/g, '').trim() || 'Jakarta';
    spd.tanggalSurat = date(ttdRow - 1, COL.Q);
    // Penanda tangan kedua (kiri) diketik di kolom I atau J, yang kanan selalu di Q.
    const signerAt = (col: number): SpdPenandatangan => ({
      jabatan: text(ttdRow + 1, col),
      nama: text(ttdRow + 6, col),
    });
    spd.penandatangan = [signerAt(COL.J - 1), signerAt(COL.J), signerAt(COL.Q)].filter((p) => p.nama);
  }
  return spd;
}

export function parseSpdWorkbook(file: ArrayBuffer, fileName: string): SpdImportResult {
  const workbook = XLSX.read(file);
  const result: SpdImportResult = { rows: [], dilewati: [] };
  for (const tab of workbook.SheetNames) {
    const data = parseSheet(workbook.Sheets[tab]);
    if (data) result.rows.push({ sumberKunci: `${fileKey(fileName)}|${tab}`, data });
    else result.dilewati.push(tab);
  }
  return result;
}

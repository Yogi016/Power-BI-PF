/** Akses tabel `spd_records`. Hanya bisa dibaca dan ditulis oleh pengguna yang login. */
import { supabase } from '../supabaseClient';
import { emptyCuti, type SpdCuti, type SpdData, type SpdJenis, type SpdPenandatangan, type SpdPengikut, type SpdRecord } from './spd';
import type { SpdImportRow } from './spdImport';

const TABLE = 'spd_records';
const PAGE_SIZE = 1000;
const TIMEOUT_MS = 5_000;

/** Tabel belum ada (migration belum dijalankan) atau Supabase belum terhubung. */
export class SpdTableUnavailableError extends Error {
  constructor() {
    super('Tabel SPD belum tersedia.');
    this.name = 'SpdTableUnavailableError';
  }
}

interface SpdRow {
  id: string;
  sumber: 'app' | 'impor';
  sumber_kunci: string | null;
  nomor_urut: string;
  nomor_kode: string;
  nomor_akhiran: string;
  nama: string;
  no_pekerja: string;
  pangkat: string;
  jabatan: string;
  eselon: string;
  jenis: SpdJenis;
  asal: string;
  tujuan: string;
  tanggal_mulai: string;
  tanggal_kembali: string | null;
  kendaraan: string;
  biaya: string;
  keperluan: string[];
  pengikut: SpdPengikut[];
  kota_surat: string;
  tanggal_surat: string | null;
  penandatangan: SpdPenandatangan[];
  /** Tidak ada sebelum migration 20261222010000 dijalankan. */
  cuti?: Partial<SpdCuti>;
  /** Tidak ada sebelum migration 20261222020000 dijalankan. */
  di_luar_tim?: boolean;
  created_at: string;
}

const fromRow = (row: SpdRow): SpdRecord => ({
  id: row.id,
  sumber: row.sumber,
  sumberKunci: row.sumber_kunci,
  createdAt: row.created_at,
  diLuarTim: row.di_luar_tim,
  nomorUrut: row.nomor_urut,
  nomorKode: row.nomor_kode,
  nomorAkhiran: row.nomor_akhiran,
  nama: row.nama,
  noPekerja: row.no_pekerja,
  pangkat: row.pangkat,
  jabatan: row.jabatan,
  eselon: row.eselon,
  jenis: row.jenis,
  asal: row.asal,
  tujuan: row.tujuan,
  tanggalMulai: row.tanggal_mulai,
  tanggalKembali: row.tanggal_kembali ?? '',
  kendaraan: row.kendaraan,
  biaya: row.biaya,
  keperluan: row.keperluan,
  pengikut: row.pengikut,
  kotaSurat: row.kota_surat,
  tanggalSurat: row.tanggal_surat ?? '',
  penandatangan: row.penandatangan,
  cuti: { ...emptyCuti(), ...row.cuti },
});

const toRow = (spd: SpdData): Omit<SpdRow, 'id' | 'sumber' | 'sumber_kunci' | 'cuti' | 'di_luar_tim' | 'created_at'> => ({
  nomor_urut: spd.nomorUrut,
  nomor_kode: spd.nomorKode,
  nomor_akhiran: spd.nomorAkhiran,
  nama: spd.nama,
  no_pekerja: spd.noPekerja,
  pangkat: spd.pangkat,
  jabatan: spd.jabatan,
  eselon: spd.eselon,
  jenis: spd.jenis,
  asal: spd.asal,
  tujuan: spd.tujuan,
  tanggal_mulai: spd.tanggalMulai,
  tanggal_kembali: spd.tanggalKembali || null,
  kendaraan: spd.kendaraan,
  biaya: spd.biaya,
  keperluan: spd.keperluan,
  pengikut: spd.pengikut,
  kota_surat: spd.kotaSurat,
  tanggal_surat: spd.tanggalSurat || null,
  penandatangan: spd.penandatangan,
});

function client() {
  if (!supabase) throw new SpdTableUnavailableError();
  return supabase;
}

function fail(error: { code?: string; message: string }): never {
  // PGRST205: tabel tidak ada di cache PostgREST. 42P01: tabel tidak ada di Postgres.
  if (error.code === 'PGRST205' || error.code === '42P01') throw new SpdTableUnavailableError();
  throw new Error(error.message);
}

export async function fetchSpdRecords(): Promise<SpdRecord[]> {
  const records: SpdRecord[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await client()
      .from(TABLE)
      .select('*')
      .order('tanggal_mulai', { ascending: false })
      .order('id')
      .range(from, from + PAGE_SIZE - 1)
      .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
    if (error) fail(error);
    records.push(...(data as SpdRow[]).map(fromRow));
    if (data.length < PAGE_SIZE) return records;
  }
}

/**
 * `id` null membuat baris baru; selain itu memperbarui SPD buatan aplikasi yang sama.
 * Bila kolom `cuti` belum ada di database, sisanya tetap disimpan dan `cutiTersimpan` false.
 */
export async function saveSpdRecord(id: string | null, spd: SpdData): Promise<{ record: SpdRecord; cutiTersimpan: boolean }> {
  const write = (row: Partial<SpdRow>) => (id
    ? client().from(TABLE).update(row).eq('id', id).eq('sumber', 'app')
    : client().from(TABLE).insert(row)).select().single();
  const adaCuti = Object.values(spd.cuti).some(Boolean);
  let cutiTersimpan = true;
  // Saat memperbarui, cuti ikut dikirim walau kosong supaya isian yang dihapus ikut terhapus.
  let result = await write(adaCuti || id ? { ...toRow(spd), cuti: spd.cuti } : toRow(spd));
  // PGRST204: kolom tidak dikenal.
  if (result.error?.code === 'PGRST204') {
    cutiTersimpan = !adaCuti;
    result = await write(toRow(spd));
  }
  if (result.error) fail(result.error);
  return { record: fromRow(result.data as SpdRow), cutiTersimpan };
}

/** Menandai semua surat milik satu orang. Suratnya tidak dihapus. */
export async function setDiLuarTim(ids: string[], diLuarTim: boolean): Promise<void> {
  const { error } = await client().from(TABLE).update({ di_luar_tim: diLuarTim }).in('id', ids);
  if (error) fail(error);
}

export async function importSpdRows(rows: SpdImportRow[]): Promise<void> {
  const { error } = await client()
    .from(TABLE)
    .upsert(
      rows.map(({ sumberKunci, data }) => ({ ...toRow(data), sumber: 'impor', sumber_kunci: sumberKunci })),
      { onConflict: 'sumber_kunci' },
    );
  if (error) fail(error);
}

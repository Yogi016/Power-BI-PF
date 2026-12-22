-- =====================================================
-- SPD (Surat Perjalanan Dinas)
-- Satu baris = satu surat, baik hasil impor Excel maupun buatan aplikasi.
-- Berisi data pribadi pegawai: hanya untuk pengguna yang login.
-- Jangan menambahkan data awal di file ini; data masuk lewat halaman SPD.
-- =====================================================

CREATE TABLE IF NOT EXISTS spd_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sumber TEXT NOT NULL DEFAULT 'app' CHECK (sumber IN ('app', 'impor')),
    -- Nama file + nama tab, supaya impor ulang memperbarui baris yang sama.
    sumber_kunci TEXT UNIQUE,
    nomor_urut TEXT NOT NULL DEFAULT '',
    nomor_kode TEXT NOT NULL DEFAULT '',
    nomor_akhiran TEXT NOT NULL DEFAULT '',
    nama TEXT NOT NULL CHECK (nama <> ''),
    no_pekerja TEXT NOT NULL DEFAULT '',
    pangkat TEXT NOT NULL DEFAULT '',
    jabatan TEXT NOT NULL DEFAULT '',
    eselon TEXT NOT NULL DEFAULT '',
    jenis TEXT NOT NULL DEFAULT 'PD-DN' CHECK (jenis IN ('PD-DN', 'PD-LN')),
    asal TEXT NOT NULL DEFAULT '',
    tujuan TEXT NOT NULL DEFAULT '',
    tanggal_mulai DATE NOT NULL,
    tanggal_kembali DATE,
    kendaraan TEXT NOT NULL DEFAULT '',
    biaya TEXT NOT NULL DEFAULT '',
    keperluan JSONB NOT NULL DEFAULT '[]'::jsonb,
    pengikut JSONB NOT NULL DEFAULT '[]'::jsonb,
    kota_surat TEXT NOT NULL DEFAULT '',
    tanggal_surat DATE,
    penandatangan JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_by UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((sumber = 'impor') = (sumber_kunci IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_spd_records_tanggal_mulai ON spd_records (tanggal_mulai DESC);

-- Fungsi trigger sudah ada di schema.sql.
DROP TRIGGER IF EXISTS update_spd_records_updated_at ON spd_records;
CREATE TRIGGER update_spd_records_updated_at
    BEFORE UPDATE ON spd_records
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE spd_records ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS spd_records_select ON spd_records;
CREATE POLICY spd_records_select ON spd_records FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS spd_records_insert ON spd_records;
CREATE POLICY spd_records_insert ON spd_records FOR INSERT TO authenticated
    WITH CHECK (created_by = auth.uid());

-- Anggota tim lain boleh melengkapi nomor atau memuat ulang Excel.
DROP POLICY IF EXISTS spd_records_update ON spd_records;
CREATE POLICY spd_records_update ON spd_records FOR UPDATE TO authenticated
    USING (true) WITH CHECK (true);

-- Tidak ada policy DELETE: aplikasi tidak menghapus surat.
REVOKE ALL ON TABLE spd_records FROM anon;
REVOKE ALL ON TABLE spd_records FROM authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE spd_records TO authenticated;

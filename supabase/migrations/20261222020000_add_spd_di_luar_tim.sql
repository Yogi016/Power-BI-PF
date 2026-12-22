-- Orang yang tidak perlu muncul di pilihan nama halaman SPD. Suratnya tetap ada di riwayat.
-- Diatur lewat halaman SPD; jangan menulis nama pegawai di file ini.
ALTER TABLE spd_records ADD COLUMN IF NOT EXISTS di_luar_tim BOOLEAN NOT NULL DEFAULT false;

-- Supaya API langsung mengenali kolom baru.
NOTIFY pgrst, 'reload schema';

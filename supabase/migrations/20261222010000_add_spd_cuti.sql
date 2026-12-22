-- Isian cuti opsional pada SPD. Objek kosong berarti tidak diisi.
ALTER TABLE spd_records ADD COLUMN IF NOT EXISTS cuti JSONB NOT NULL DEFAULT '{}'::jsonb;

-- Supaya API langsung mengenali kolom baru.
NOTIFY pgrst, 'reload schema';

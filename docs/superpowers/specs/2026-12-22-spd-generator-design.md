# Generator SPD: Rancangan

Disetujui pengguna pada 2026-12-22.

## Tujuan

Pengguna mengisi nama, keperluan dinas, tanggal, dan tujuan, lalu mengunduh PDF Surat Perjalanan Dinas dengan format yang sudah dipakai. Isian lain diambil dari SPD terdahulu dan tetap bisa diubah.

## Batasan

- Spreadsheet SPD di Google Drive hanya dibaca dan diunduh oleh pengguna. Aplikasi tidak terhubung ke sana dan tidak menulis ke sana.
- Data pegawai tidak boleh ada di kode, tes, migration, atau bundle. Data masuk lewat file Excel yang dimuat pengguna.
- Data yang tidak tersedia ditandai "Belum ada data" dan dikosongkan di PDF. Tidak ada nilai yang dikarang.

## Pendekatan

1. **Tabel Supabase khusus pengguna login (dipilih).** Riwayat dipakai bersama satu tim. Perlu migration.
2. Hanya di browser: tidak perlu migration, tetapi setiap orang memuat file sendiri.
3. Membaca Google Sheets langsung: perlu kredensial Google dan fungsi server, sedangkan spreadsheet tidak publik.

## Keputusan

- Satu tabel, `spd_records`, menyimpan SPD hasil impor dan SPD buatan aplikasi. Data pegawai diturunkan dari SPD terakhir orang tersebut, sehingga nomor pekerja yang diisi sekali akan muncul lagi.
- Nama dipilih dari daftar pegawai yang muncul di riwayat SPD, atau diketik bila belum ada. Jabatan, nomor pekerja, dan isian lain mengikuti.
- Orang di luar tim disembunyikan dari daftar lewat "Atur daftar nama" (kolom `di_luar_tim`). SPD mereka tidak dihapus.
- Pangkat, eselon, dan lima isian cuti selalu kosong kecuali diisi di bagian opsional. Isian cuti disimpan di kolom `cuti`.
- Nomor urut diketik manual. Nomor di spreadsheet ada yang ganda dan urutannya mundur, jadi aplikasi tidak menebak nomor berikutnya. Nomor yang sudah dipakai memunculkan peringatan.
- Bulan dan tahun pada nomor mengikuti tanggal berangkat. Kode surat mengikuti SPD terakhir orang tersebut.
- SPD hasil impor hanya bisa dilihat PDF-nya. Riwayat bisa disaring per tahun berangkat. SPD buatan aplikasi bisa dibuka lagi, misalnya untuk melengkapi nomor.
- Memuat ulang Excel memperbarui baris impor yang sama, berdasarkan nama file dan nama tab.
- Tanda tangan dikosongkan.
- Jika tabel belum dibuat, PDF tetap bisa dibuat dan Excel tetap bisa dimuat untuk sesi itu saja.

## Bukan bagian fitur ini

Laporan perjalanan (LPD), panjar, pengajuan cuti, mutasi, tanda tangan digital, serta penomoran otomatis.

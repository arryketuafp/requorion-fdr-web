# Panduan Admin Requorion

Situs ini statis: semua isi ada di folder `assets/data/`. Setelah mengubah file, unggah ulang ke Netlify (atau GitHub).

## 1. Menambah / mengubah berita (termasuk berita kilat)
1. Buka `Template_Berita_Requorion.xlsx`, sheet **Berita**. Satu baris = satu berita; berita terbaru di baris paling bawah.
2. Kolom **Hot** diisi `Ya` agar berita juga tampil di pita berita kilat (maks 10 terbaru).
3. Taruh PDF berita (jika ada) di `assets/docs/`, tulis nama filenya di kolom File PDF.
4. Jalankan: `python tools/xlsx_to_news.py Template_Berita_Requorion.xlsx` → memperbarui `assets/data/data.json`.

## 2. Menambah / mengubah negara anggota
1. Perbarui `Registrasi_Requorion.xlsx` (tab per divisi; kolom Nama, Pemimpin, Populasi, Ras; data mulai baris 3).
2. Jalankan: `python tools/xlsx_to_states.py Registrasi_Requorion.xlsx`.
3. Populasi naik otomatis +100.000.000 per tahun Requorion (diatur di `data.json` → `growth`).
4. Setelah menambah negara, jalankan lagi perintah berita agar kolom Negara di berita ikut dicocokkan.

## 3. Menambah dokumen arsip (PDF)
1. Taruh PDF di `assets/docs/`.
2. Tambahkan satu entri di `assets/data/data.json` → `archive` (contoh: salin entri yang sudah ada: `cat`, `file`, judul dan ringkasan `id`/`en`).
3. Jalankan: `python tools/build_docs.py` agar bot Heraldis bisa membaca isi PDF-nya.

## 4. Galeri Requorion
Taruh gambar di `assets/images/`, lalu tambahkan satu baris `{"src":"assets/images/nama.jpg","alt":"Requorion Footage VII"}` di `data.json` → `gallery`.

## 5. Kalender Huangdi
Titik awal ada di `assets/data/calendar-config.json` (`epoch`, `startYear`). Epoch HARUS hari Kamis pukul 00:00 WIB (+07:00). Saat ini: Tahun 2302 dimulai Kamis, 5 Nov 2026.

## 6. Teks cerita game Vahalaningrad
Semua teks ada di `assets/data/scorius.json` (id dan en).

## 7. Perlu diganti sebelum/sesudah domain final
Tag pratinjau tautan (`og:image`) di `index.html` sebaiknya memakai alamat lengkap, misalnya `https://requorion-fdr-web.netlify.app/assets/images/og-image.jpg` (sudah diisi).

## 8. Dashboard admin RFAS (Cloudflare Pages + D1)
Alamat: `/admin/` (menu "Dashboard Admin" di navbar, setelah Join Us). Masuk hanya dengan **ID Admin** (tanpa kata sandi). Hanya ID yang terdaftar di tabel `rfas_admins` yang bisa masuk; 8 ID salah dalam 15 menit dari satu perangkat = diblokir sementara.
Dashboard hanya berisi dua bagian:
- **Ekonomi:** inflasi global (ON/OFF, tarif, riwayat) dan faktor pendapatan tiap negara (enam indikator Baik/Normal/Buruk). Pendapatan rata-rata negara 30.000 Tael Emas; faktor pendapatan menggeser angka itu, inflasi membaginya menjadi pendapatan riil.
- **Berita:** input berita (langsung terbit), hapus, dan tentukan Hotline (pita berita kilat).
Indeks Kepuasan Federasi dikelola warga lewat formulir suara di beranda: 1 negara = 1 suara per minggu (Kamis 00.00 WIB sampai Kamis berikutnya, sama dengan satu tahun Requorion); nilai = persen suara "Puas".

Bagian **Country** di dashboard: tambah negara (nama negara, nama pemimpin, populasi, ras, ID; divisi otomatis dari angka pertama ID: 1 = Alnitak, 2 = Alnilam, 3 = Mintaka), **Renew** (ubah nama, pemimpin, populasi, ras), **Hapus** (negara hilang dari situs dan tidak bisa memberi suara; datanya tetap tersimpan), dan **Pulihkan**. Populasi diisi dengan angka yang tampil sekarang; pertumbuhan per tahun dihitung otomatis. Perubahan langsung terlihat di beranda, halaman divisi, halaman negara, Ekonomi, dan kuis.

Bagian **Foto** di dashboard: unggah banyak foto sekaligus (tarik-lepas atau pilih berkas; JPG, PNG, WebP). Pilih kategori **Footage** (masuk ke karusel Footage di beranda) atau **Wall of Fame** (poster; pilih Poster Federasi, atau Poster Negara Anggota lalu pilih negaranya), isi tahun dan keterangan bila perlu. Foto dikecilkan otomatis di browser (maks. 2000 px, di bawah 1,6 MB) dan langsung tampil di situs. Di Pustaka foto kamu bisa mengubah judul, keterangan, kategori, atau menghapus foto. Foto disimpan di database D1 (bisa dipindah ke R2 bila jumlah/ukuran foto jadi besar). Foto yang dihapus bisa masih tampil di browser yang sudah menyimpannya hingga 1 hari.

Pemasangan satu kali (Cloudflare Workers):
1. Workers & Pages -> **D1 SQL database** -> Create (proyek ini memakai database `requorion-db`). Salin **Database ID**-nya.
2. Di repo, buka `wrangler.jsonc`, ganti `GANTI-DENGAN-DATABASE-ID-D1` dengan Database ID itu, lalu commit. (Binding D1 diatur di file ini; jangan diatur di dashboard karena akan tertimpa saat deploy.) Nama Worker di file itu (`name`) harus sama dengan nama Worker di dashboard.
3. Di D1 -> tab **Console**, tempel isi `d1/schema.sql`, jalankan.
4. Daftarkan admin di D1 Console: `INSERT OR REPLACE INTO rfas_admins (admin_key, admin_id, display_name, active) VALUES ('RQ-XXX-0000(A)', 'RQ-XXX-0000 (A)', 'Nama', 1);` (admin_key = ID tanpa spasi, huruf besar).
5. Mencabut admin: `UPDATE rfas_admins SET active = 0 WHERE admin_key = 'RQ-XXX-0000(A)';`
File `.assetsignore` menjaga `src/`, `d1/`, `tools/`, dan `wrangler.jsonc` tidak ikut disajikan sebagai file publik; jangan dihapus.

`assets/data/economy.json` hanya cadangan bila server tidak terjangkau.

## 9. Mengimpor data dari CSV
- Registrasi negara (tiga file CSV divisi): `python tools/registrasi_to_states.py Registrasi_Requorion1.csv Registrasi_Requorion2.csv Registrasi_Requorion.csv` → memperbarui daftar negara di `data.json` lengkap dengan ID. Populasi di CSV dianggap angka yang tampil sekarang; skrip mengurangi pertumbuhan tahun berjalan agar tampilan situs sama dengan CSV (pakai `--sebagai-dasar` bila CSV berisi populasi dasar).
- Arsip Kekaisaran: `python tools/csv_to_archive.py Grand_Archive.csv` → entri arsip teks (tombol BACA) dan indeks pencarian Heraldis. Arsip PDF yang ada dipertahankan; aman dijalankan ulang.
- Penilaian ekonomi lewat Excel (opsional): `python tools/xlsx_to_economy.py --template`, isi, lalu `python tools/xlsx_to_economy.py Ekonomi_Requorion.xlsx --sql` dan jalankan `d1/seed_ekonomi.sql` di D1 Console.

## 10. Wall of Fame, Kamus Requorion, dan Peta
- **Wall of Fame** (`pages/wall-of-fame.html`): taruh gambar poster di `assets/posters/` dengan nama `federasi-<judul>.jpg` (poster Federasi) atau `RQ-XXX-0000_<judul>.jpg` (poster negara anggota), lalu jalankan `python tools/posters_to_json.py`. Judul/tahun/keterangan rapi: buat `assets/posters/poster.csv` (lihat komentar di `tools/posters_to_json.py`).
- **Kamus Requorion** (`pages/kamus.html`): edit `Kamus_Requorion.csv` di Excel (pemisah titik koma; kolom: Istilah, Kategori, Pelafalan, Jenis, Arti (ID), Meaning (EN), Contoh (ID), Contoh (EN), Catatan), lalu jalankan `python tools/csv_to_kamus.py Kamus_Requorion.csv`.
- **Peta**: gambar dan posisi titik divisi ada di `assets/data/map.json` (`image`, `alt`, `edition`, `pins` = [label, kiri %, atas %]). Ganti `image` dengan berkas peta baru, atur posisi titik bila perlu. Klik peta di beranda untuk memperbesar.

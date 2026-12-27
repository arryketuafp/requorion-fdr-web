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

## 8. Dashboard admin RFAS (Cloudflare Workers + D1)
Alamat: `/admin/` (menu "Dashboard Admin" di navbar, setelah Join Us). Masuk hanya dengan **ID Admin** (tanpa kata sandi). Hanya ID yang terdaftar di tabel `rfas_admins` yang bisa masuk; 8 ID salah dalam 15 menit dari satu perangkat = diblokir sementara.

Dashboard berisi empat bagian: **Ekonomi**, **Berita**, **Country**, dan **Foto**.

- **Ekonomi:** pendapatan rata-rata negara 30.000 Tael Emas. Setiap negara punya **enam indikator** (Industri, Perdagangan, Infrastruktur, SDM, Stabilitas, Eksternal) dengan lima tingkat: *Sangat baik, Baik, Normal, Buruk, Sangat buruk*. Semua "Sangat baik" memberi total **+90%**; total faktor dibatasi antara **−90% dan +90%**.
- **Inflasi / deflasi:** mode harga bisa **OFF**, **INFLASI**, atau **DEFLASI**. Pada mode inflasi, harga naik dan pendapatan riil turun. Pada mode deflasi, harga turun dan pendapatan riil naik. Bila **inflasi** mencapai **75%**, dashboard menampilkan peringatan untuk mempertimbangkan beralih ke mode DEFLASI; peringatan ini tidak mengubah mode secara otomatis, keputusan tetap di tangan admin.
- **Kas negara:** admin mengisi kas awal tiap negara. Setiap pergantian tahun Requorion (Kamis 00.00 WIB / Rabu 17.00 UTC via Cron Trigger), server otomatis menambah kas sebesar **pendapatan riil** negara; setiap tahun hanya dikreditkan sekali (juga otomatis menyusul saat data ekonomi dibuka). Admin dapat mengurangi kas dengan mencatat alasannya. Kas tidak bisa minus. Setiap perubahan tercatat di riwayat kas negara.
- **Berita:** input berita (langsung terbit), hapus, dan tentukan Hotline (pita berita kilat). Kategori **Dekret, Titah, Peraturan Kekaisaran**, dan **Peraturan Menteri** tidak tampil di berita; kategori ini masuk ke **Arsip Kekaisaran** (dan isi teksnya ikut dicari oleh Heraldis). Berita lama yang terbit sebelum dashboard dapat **disembunyikan** (bisa dipulihkan) atau **Hotline-nya dilepas**.
- **Komentar berita:** tersedia pada setiap berita di beranda maupun halaman negara. Pengunjung dapat berkomentar tanpa login dengan memilih nama negara. Batasannya: maks. **100 karakter** per komentar, maks. **10 komentar per negara per hari** (hari nyata, WIB), dan komentar yang sama tidak bisa dikirim dua kali dalam 10 menit (ditambah batas per perangkat). Admin dapat menghapus komentar yang tidak pantas.

Indeks Kepuasan Federasi dikelola warga lewat formulir suara di beranda: 1 negara = 1 suara per minggu (Kamis 00.00 WIB sampai Kamis berikutnya, sama dengan satu tahun Requorion); nilai = persen suara "Puas".

Bagian **Country** di dashboard: tambah negara dengan mengisi **nama negara, nama pemimpin, populasi, ras, kode 3 huruf, dan divisi** (1 = Alnitak, 2 = Alnilam, 3 = Mintaka). **ID dibuat otomatis**, misalnya `RQ-ABC-1001`: kode 3 huruf dan angka pertama (divisi) diisi sistem dari pilihan admin, lalu tiga digit nomor urut melanjutkan nomor terakhir di divisi itu. Kode dan nomor yang pernah dipakai **tidak pernah dipakai ulang**, termasuk negara yang sudah dihapus, dan kode harus unik. Selain itu tersedia **Renew** (ubah nama, pemimpin, populasi, ras), **Hapus** (negara hilang dari situs dan tidak bisa memberi suara; datanya tetap tersimpan), dan **Pulihkan**. Populasi diisi dengan angka yang tampil sekarang; pertumbuhan per tahun dihitung otomatis. Perubahan langsung terlihat di beranda, halaman divisi, halaman negara, Ekonomi, dan kuis.

Bagian **Foto** di dashboard: unggah banyak foto sekaligus (tarik-lepas atau pilih berkas; JPG, PNG, WebP). Pilih kategori **Footage** (masuk ke karusel Footage di beranda) atau **Wall of Fame** (poster; pilih Poster Federasi, atau Poster Negara Anggota lalu pilih negaranya), isi tahun dan keterangan bila perlu. Foto dikecilkan otomatis di browser (maks. 2000 px, di bawah 1,6 MB) dan langsung tampil di situs. Di Pustaka foto kamu bisa mengubah judul, keterangan, kategori, atau menghapus foto. Foto disimpan di database D1 (bisa dipindah ke R2 bila jumlah/ukuran foto jadi besar). Foto yang dihapus bisa masih tampil di browser yang sudah menyimpannya hingga 1 hari.

Pemasangan satu kali (Cloudflare Workers):
1. Workers & Pages -> **D1 SQL database** -> Create (proyek ini memakai database `requorion-db`). Salin **Database ID**-nya.
2. Di repo, buka `wrangler.jsonc`, pastikan `database_id` sesuai Database ID `requorion-db` (sudah diisi untuk proyek ini). Binding D1 dan jadwal kas negara (`triggers.crons`: `0 17 * * 3` UTC = Kamis 00.00 WIB) diatur di file ini; jangan diatur manual di dashboard karena akan tertimpa saat deploy. Nama Worker di file itu (`name`) harus sama dengan nama Worker di dashboard.
3. Untuk database **baru/kosong**: di D1 -> tab **Console**, tempel isi `d1/schema.sql`, jalankan. Untuk database **v7 yang sudah ada**: Worker memigrasikan otomatis lewat `src/migrate.js` saat pertama kali diakses setelah rilis v8 (tetap disarankan cadangkan DB terlebih dulu; `d1/migrate_v8.sql` tersedia sebagai acuan/opsi manual — bagian `ALTER` hanya boleh dijalankan sekali).
4. Daftarkan admin di D1 Console: `INSERT OR REPLACE INTO rfas_admins (admin_key, admin_id, display_name, active) VALUES ('RQ-XXX-0000(A)', 'RQ-XXX-0000 (A)', 'Nama', 1);` (admin_key = ID tanpa spasi, huruf besar).
5. Mencabut admin: `UPDATE rfas_admins SET active = 0 WHERE admin_key = 'RQ-XXX-0000(A)';`

File `.assetsignore` menjaga `src/`, `d1/`, `tools/`, `functions/`, `supabase/`, `wrangler.jsonc`, `panduan_admin.md`, `Ekonomi_Requorion.xlsx`, `STATUS_PROYEK_REQUORION.md`, dan berkas `.zip` tidak ikut disajikan sebagai file publik; jangan dihapus (dan pastikan namanya diawali titik: `.assetsignore`, bukan `download`).

`assets/data/economy.json` hanya cadangan bila server tidak terjangkau.

## 9. Mengimpor data dari CSV
- Registrasi negara (tiga file CSV divisi): `python tools/registrasi_to_states.py Registrasi_Requorion1.csv Registrasi_Requorion2.csv Registrasi_Requorion.csv` → memperbarui daftar negara di `data.json` lengkap dengan ID. Populasi di CSV dianggap angka yang tampil sekarang; skrip mengurangi pertumbuhan tahun berjalan agar tampilan situs sama dengan CSV (pakai `--sebagai-dasar` bila CSV berisi populasi dasar).
- Arsip Kekaisaran: `python tools/csv_to_archive.py Grand_Archive.csv` → entri arsip teks (tombol BACA) dan indeks pencarian Heraldis. Arsip PDF yang ada dipertahankan; aman dijalankan ulang.
- Penilaian ekonomi lewat Excel (opsional): `python tools/xlsx_to_economy.py --template`, isi, lalu `python tools/xlsx_to_economy.py Ekonomi_Requorion.xlsx --sql` dan jalankan `d1/seed_ekonomi.sql` di D1 Console.

## 10. Wall of Fame, Kamus Requorion, dan Peta
- **Wall of Fame** (`pages/wall-of-fame.html`): taruh gambar poster di `assets/posters/` dengan nama `federasi-<judul>.jpg` (poster Federasi) atau `RQ-XXX-0000_<judul>.jpg` (poster negara anggota), lalu jalankan `python tools/posters_to_json.py`. Judul/tahun/keterangan rapi: buat `assets/posters/poster.csv` (lihat komentar di `tools/posters_to_json.py`).
- **Kamus Requorion** (`pages/kamus.html`): edit `Kamus_Requorion.csv` di Excel (pemisah titik koma; kolom: Istilah, Kategori, Pelafalan, Jenis, Arti (ID), Meaning (EN), Contoh (ID), Contoh (EN), Catatan), lalu jalankan `python tools/csv_to_kamus.py Kamus_Requorion.csv`.
- **Peta**: gambar dan posisi titik divisi ada di `assets/data/map.json` (`image`, `alt`, `edition`, `pins` = [label, kiri %, atas %]). Ganti `image` dengan berkas peta baru, atur posisi titik bila perlu. Klik peta di beranda untuk memperbesar.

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

## 8. Dashboard admin RFAS (ekonomi, kepuasan, berita)
Alamat: `/admin/` (tidak ada di menu publik). Login: ID Admin + kata sandi. Hanya enam ID admin yang terdaftar di database yang bisa masuk.
- **Ekonomi → Inflasi & pendapatan:** ON/OFF dan tarif inflasi global (OFF memakai 0% tanpa menghapus tarif), pendapatan dasar nasional (kosong = situs memakai nilai sementara dengan peringatan).
- **Ekonomi → Penilaian negara:** enam indikator Baik/Normal/Buruk per negara, pratinjau langsung penyesuaian dan indeks.
- **Ekonomi → Kepuasan Federasi:** skor 0–100 per negara; indeks Federasi = rata-rata negara yang sudah dinilai.
- **Ekonomi → Rumus:** poin indikator, bobot indeks, batas status. **Riwayat:** riwayat inflasi dan log aktivitas.
- **Berita:** buat, ubah, hapus, draf, terbitkan/tarik, unggulan (pita berita kilat), isi Indonesia dan English. Berita terbit langsung tampil di Newsroom dan halaman negara.
- **Keamanan:** ganti kata sandi. 5 kali salah → akun terkunci 15 menit. Setiap perubahan tercatat di log aktivitas.
Data dashboard disimpan di Supabase (`supabase/rfas.sql`). `assets/data/economy.json` hanya cadangan bila server tidak terjangkau.
Menambah/mencabut admin: jalankan `select rfas_admin_upsert('RQ-XXX-0000 (A)', 'Nama', 'kata-sandi-baru-min-10');` di SQL Editor (sandi dibuat ulang bila ID sudah ada); cabut: `update rfas_admins set active = false where admin_key = 'RQ-XXX-0000(A)';`

## 9. Mengimpor data dari CSV
- Registrasi negara (tiga file CSV divisi): `python tools/registrasi_to_states.py Registrasi_Requorion1.csv Registrasi_Requorion2.csv Registrasi_Requorion.csv` → memperbarui daftar negara di `data.json` lengkap dengan ID. Populasi di CSV dianggap angka yang tampil sekarang; skrip mengurangi pertumbuhan tahun berjalan agar tampilan situs sama dengan CSV (pakai `--sebagai-dasar` bila CSV berisi populasi dasar).
- Arsip Kekaisaran: `python tools/csv_to_archive.py Grand_Archive.csv` → entri arsip teks (tombol BACA) dan indeks pencarian Heraldis. Arsip PDF yang ada dipertahankan; aman dijalankan ulang.
- Penilaian ekonomi lewat Excel (opsional): `python tools/xlsx_to_economy.py --template`, isi, lalu `python tools/xlsx_to_economy.py Ekonomi_Requorion.xlsx --sql` dan jalankan `supabase/seed_ekonomi.sql` di SQL Editor.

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

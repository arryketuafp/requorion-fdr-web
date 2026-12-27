# Status Proyek Requorion & Panduan Melanjutkan

Disusun untuk Tebuuu. Terakhir diperbarui: 24 Des 2026.
Tujuan dokumen: siapa pun (termasuk percakapan Claude yang baru) bisa melanjutkan proyek ini tanpa kehilangan konteks.

---

## 1. Ringkasan

Situs resmi fiksi **Federasi Requorion** (3 divisi: Alnitak, Alnilam, Mintaka; 57 negara anggota). Situs statis + backend ringan di Cloudflare. Repo GitHub **publik**: `arryketuafp/requorion-fdr-web` (cabang `main`). Bahasa utama Indonesia, ada versi Inggris.

**Posisi sekarang:**
- **v7 sudah tayang** (dashboard Ekonomi/Berita/Country/Foto, suara kepuasan, Wall of Fame, Kamus, navbar kiri, efek animasi).
- **v8 selesai ditulis dan lulus semua uji, tetapi BELUM dirilis** (belum ada migrasi database, belum diupload). Isi v8: faktor 5 tingkat + deflasi, kas negara, arsip dari dashboard, hapus berita lama, komentar berita, ID negara otomatis.

## 2. Teknologi dan infrastruktur

| Bagian | Detail |
|---|---|
| Hosting | Cloudflare **Workers + Static Assets** (bukan Pages), build otomatis dari GitHub (`npx wrangler deploy`) |
| Worker | `requorion-fdr-web`, kode `src/worker.js`, konfigurasi `wrangler.jsonc` |
| Database | Cloudflare **D1** bernama `requorion-db` (ID ada di `wrangler.jsonc`) |
| Frontend | HTML/CSS/JS biasa, tanpa framework. Efek: Lenis, Motion, Lottie (di-host sendiri di `assets/vendor`) |
| Tampilan | "Glassboard Cyber-UI" (navy, emas, panel kaca) — `assets/css/cyber.css`, `pages2.css`, `nav.css`, `rfas.css` |
| Rumus ekonomi | **Satu sumber**: `assets/js/economy.js` dipakai situs dan di-*import* oleh Worker |
| Login admin | Hanya **ID Admin** (tanpa kata sandi), 6 ID terdaftar di tabel `rfas_admins`; 8 ID salah / 15 menit / perangkat = diblokir |

Peta berkas penting: `index.html`, `pages/*.html`, `assets/js/` (app, rfas, rfas-data, economy, ekonomi, satindex, comments, wof, kamus, viewer, fx, navdrawer…), `assets/data/` (data.json, economy.json, i18n.json, kamus.json, posters.json, map.json, calendar-config.json), `d1/` (schema.sql, migrate_v8.sql), `tools/` (skrip CSV/Excel ke JSON), `.assetsignore` (menyembunyikan file internal dari publik), `panduan_admin.md`.

## 3. Fitur yang sudah ada (v7, tayang)

Data negara dari CSV registrasi (57 negara, ID `RQ-XXX-0000`), Arsip Kekaisaran dari CSV, Kalender Huangdi (1 tahun Requorion = 7 hari nyata, ganti tiap **Kamis 00.00 WIB**, tahun 2302 mulai 5 Nov 2026), Indeks Kepuasan Federasi (suara 1 negara = 1 suara/minggu), Ekonomi (pendapatan rata-rata **30.000 Tael Emas**, inflasi global, faktor, indeks kesehatan), Dashboard Admin (Ekonomi, Berita, Country, Foto), Wall of Fame, Kamus Requorion, foto Footage dan poster dari dashboard (disimpan di D1, dikompres di browser), navbar kiri dengan micro-animation.

## 4. Update v8 (siap, belum dirilis)

Keputusan Tebuuu:
1. **Faktor 5 tingkat** (Sangat baik, Baik, Normal, Buruk, Sangat buruk); semua "Sangat baik" = **+90%**; total dibatasi **−90%…+90%**. Poin: Industri +22/+15/0/−10/−18, Perdagangan +18/+12/0/−10/−18, Infrastruktur +15/+10/0/−8/−14, SDM +12/+8/0/−7/−12, Stabilitas +8/+5/0/−10/−18, Eksternal +15/+10/0/−15/−25.
2. **Deflasi**: mode harga OFF / INFLASI / DEFLASI. Deflasi = harga turun, pendapatan riil naik. Ambang 75% = peringatan di dashboard (lihat §8).
3. **Kas negara**: kas awal diisi admin; tiap pergantian tahun Requorion server menambah **pendapatan riil**; pengurangan oleh admin (wajib alasan); **tidak boleh minus**. Penyelesaian lewat Cron Trigger (`0 17 * * 3` UTC) + otomatis menyusul saat data dibuka; satu tahun hanya dikreditkan sekali. (Sistem hutang: update berikutnya.)
4. **Berita lama**: berita/Hotline sebelum dashboard bisa disembunyikan (dapat dipulihkan) atau Hotline-nya dilepas.
5. **Arsip dari dashboard**: kategori Dekret, Titah, Peraturan Kekaisaran, Peraturan Menteri masuk ke **Arsip Kekaisaran** (tidak tampil di berita).
6. **Komentar berita** (tanpa login, pilih nama negara): maks. **100 karakter**, maks. **10/negara/hari (WIB)**, anti-duplikat, batas per perangkat, admin bisa menghapus.
7. **ID negara otomatis**: admin isi kode 3 huruf + divisi (1/2/3); nomor 3 digit melanjutkan yang terakhir di divisi itu. Nomor dan kode **tidak pernah dipakai ulang** (termasuk negara yang dihapus). Kode unik.

## 5. Hasil pengujian v8 (emulator Cloudflare asli + browser tiruan)

- **Tahap 1 (API) — 41/41 lulus**: faktor 5 tingkat, deflasi, kas (termasuk penyelesaian pakai pendapatan **riil** dan Cron Trigger), berita lama, arsip, komentar (batas, duplikat, 100 karakter), ID otomatis.
- **Tahap 2 (dashboard UI + situs publik + regresi) — 34/34 lulus**.
- Rangkaian uji v7 sebelumnya (56 + 48 + 41) juga lulus saat v7 dirilis.
- **Belum teruji di perangkat nyata**: tampilan visual dan kompres foto di browser asli (jsdom tidak punya kanvas).

## 6. Yang MASIH harus dikerjakan untuk merilis v8 (urut)

1. **Migrasi database sungguhan** `requorion-db`: jalankan `d1/migrate_v8.sql` (D1 → Console, atau lewat konektor Cloudflare). **Wajib sebelum deploy.** Cek dulu kondisi database; skrip menambah kolom `infl_mode`, `mode`, `seq`, membangun ulang tabel penilaian, membuat tabel kas/arsip/komentar/override. Bagian `ALTER` hanya boleh sekali.
2. Perbarui `panduan_admin.md` (kas, komentar, arsip, ID otomatis, deflasi).
3. Bungkus zip rilis (file yang berbeda dari repo GitHub) dan upload isinya ke GitHub (drag semua folder; `wrangler.jsonc` ikut berubah karena ada `triggers.crons`).
4. Setelah build sukses: cek **Worker → Triggers → Cron** terpasang; buka `/admin/`; coba tiap menu.
5. Rilis dengan urutan aman: **migrasi → upload → build → uji**. Bila Worker baru terpasang sebelum migrasi, dashboard error; situs publik jatuh ke data statis (tetap hidup).

## 7. Cara melanjutkan di percakapan Claude baru

Berkas kerja di sandbox lama bisa hilang. Bahan yang disimpan:
- Repo publik GitHub (dasar v7).
- `v8_KODE_siap-diuji_JANGAN-DIUPLOAD-DULU.zip` — semua file v8 (timpa di atas salinan repo).
- `v8_SKRIP-UJI.zip` — skrip uji `t.js`, `t1.js`, `t2.js`, `reset.sh`.
- Dokumen ini.

Pesan pembuka yang disarankan:
> Lanjutkan proyek Requorion. Baca `STATUS_PROYEK_REQUORION.md`. Clone repo `arryketuafp/requorion-fdr-web`, ekstrak `v8_KODE...zip` di atasnya. Selesaikan §6: migrasi database D1 `requorion-db` (cek kondisi dulu), perbarui panduan, bungkus zip rilis, beri petunjuk upload.

Memulihkan lingkungan uji:
```
git clone https://github.com/arryketuafp/requorion-fdr-web.git /home/claude/site
cd /home/claude/site && unzip -o <v8_KODE...zip>
mkdir -p /tmp/cf4 /tmp/cf && cd /tmp/cf4 && npm init -y && npm i wrangler@4.173.1 jsdom@24
# letakkan uji/t.js t1.js t2.js di /tmp/cf, reset.sh di /tmp/cf4
timeout 100 /tmp/cf4/reset.sh && cd /tmp/cf && timeout 170 node t1.js && timeout 190 node t2.js
```
**Jalankan server dan uji dalam SATU perintah** (proses latar belakang bisa mati di antara perintah).

## 8. Asumsi yang masih menunggu konfirmasi Tebuuu

- **Ambang deflasi 75%** diperlakukan sebagai *peringatan* (admin yang memilih mode DEFLASI). Belum otomatis; bila ingin otomatis, tentukan aturannya.
- **Kas negara tampil publik** di kartu ekonomi tiap negara. Bisa disembunyikan.
- **"Hapus" berita lama = disembunyikan** (bisa dipulihkan), bukan dihapus permanen.
- **Arsip dari dashboard** belum masuk pencarian Heraldis.
- Noctic Nova-Prix muncul lagi di CSV registrasi (sebelumnya diminta dihapus) — perlu dicek apakah disengaja.

## 9. Daftar tunggu dari Tebuuu (belum dikerjakan)

- **Peta terbaru**: kirim gambarnya; titik tiga divisi diatur di `assets/data/map.json`.
- **Poster** untuk Wall of Fame (sekarang bisa diunggah lewat menu Foto).
- **Istilah Kamus** tambahan (`Kamus_Requorion.csv` + `tools/csv_to_kamus.py`).
- **Game Monopoli** (rancangan sedang dibuat Tebuuu).
- **Game 3D simulator multiplayer** (dunia bersama): baru tahap konsultasi. Rekomendasi: Cloudflare Durable Objects + WebSocket, Three.js low-poly, mulai dari gerak + chat + nama negara.
- **Sistem hutang** negara (setelah kas).
- Kemungkinan pindah penyimpanan foto ke **R2** bila foto banyak/besar.

## 10. Pelajaran teknis (agar tidak mengulang kesalahan)

- Proyek **Workers**, bukan Pages: jangan buat folder `functions/` (membuat wrangler error). Nama Worker di `wrangler.jsonc` harus sama dengan dashboard.
- `database_id` D1 harus ID asli; `.assetsignore` menjaga `src/`, `d1/`, `tools/`, `wrangler.jsonc` tidak publik.
- D1 menolak pola `GLOB`/`LIKE` > ±50 byte; gunakan `length()` + pola pendek.
- `const X` di skrip klasik **tidak** menempel ke `window`; gunakan `typeof X !== 'undefined'`.
- Perubahan batasan `CHECK` di SQLite butuh membangun ulang tabel (lihat `migrate_v8.sql`).
- Cache foto 1 hari; foto yang dihapus bisa masih terlihat di browser yang sudah menyimpannya.
- Jangan simpan 6 ID admin di repo (publik); daftar admin hanya di tabel `rfas_admins`.

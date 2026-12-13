#!/usr/bin/env python3
"""Kamus_Requorion.csv -> assets/data/kamus.json (halaman Kamus Requorion).
Usage: python tools/csv_to_kamus.py Kamus_Requorion.csv
Kolom (pemisah titik koma, baris pertama = judul kolom):
  Istilah ; Kategori ; Pelafalan ; Jenis ; Arti (ID) ; Meaning (EN) ; Contoh (ID) ; Contoh (EN) ; Catatan
- Istilah dan Arti (ID) wajib. Meaning (EN) kosong = pembaca Inggris melihat arti Indonesia.
- Kategori bebas (mis. kalender, pemerintahan, divisi, ekonomi, umum); huruf kecil otomatis.
- CSV adalah sumber utama: menjalankan skrip mengganti seluruh isi kamus.json."""
import csv, io, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'data', 'kamus.json')
KEYS = ['term', 'cat', 'pron', 'type', 'id', 'en', 'ex_id', 'ex_en', 'note']


def main(path):
    rows = list(csv.reader(io.StringIO(open(path, encoding='utf-8-sig').read()), delimiter=';'))
    out, seen = [], set()
    for n, r in enumerate(rows[1:], start=2):
        r = [c.strip() for c in r] + [''] * 9
        if not any(r[:9]):
            continue
        e = dict(zip(KEYS, r[:9]))
        if not e['term'] or not e['id']:
            sys.exit(f'Baris {n}: "Istilah" dan "Arti (ID)" wajib diisi.')
        e['cat'] = e['cat'].lower() or 'umum'
        k = e['term'].lower()
        if k in seen:
            print(f'PERINGATAN baris {n}: istilah "{e["term"]}" ganda.')
        seen.add(k)
        out.append(e)
    json.dump({'entries': out}, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    open(OUT, 'a').write('\n')
    print(f'{len(out)} istilah ditulis ke assets/data/kamus.json')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1])

#!/usr/bin/env python3
"""Bangun assets/data/posters.json (Wall of Fame) dari folder assets/posters/ + berkas opsional assets/posters/poster.csv.
Usage: python tools/posters_to_json.py
Cara pakai tercepat: taruh gambar poster di assets/posters/ dengan nama:
  federasi-<judul>.jpg                  poster Federasi, mis. federasi-hari-jadi.jpg
  RQ-SNC-2001_<judul>.jpg               poster negara anggota (ID negara di depan), mis. RQ-SNC-2001_festival-perak.jpg
Judul diambil dari nama file (tanda - dan _ menjadi spasi). Untuk judul/tahun/keterangan yang rapi, buat poster.csv
(pemisah titik koma): File ; Judul (ID) ; Title (EN) ; Tahun ; Keterangan (ID) ; Caption (EN)
Poster bawaan di luar folder (mis. assets/images/join-flyer.jpg) dipertahankan."""
import csv, io, json, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.path.join(ROOT, 'assets', 'posters')
OUT = os.path.join(ROOT, 'assets', 'data', 'posters.json')
EXT = ('.jpg', '.jpeg', '.png', '.webp')
ID = re.compile(r'^(RQ-[A-Z0-9]{3}-\d{4})[_-](.+)$', re.I)


def nice(s):
    return re.sub(r'[-_]+', ' ', s).strip().title()


def main():
    meta = {}
    cp = os.path.join(DIR, 'poster.csv')
    if os.path.exists(cp):
        for r in list(csv.reader(io.StringIO(open(cp, encoding='utf-8-sig').read()), delimiter=';'))[1:]:
            r = [c.strip() for c in r] + [''] * 6
            if r[0]:
                meta[r[0].lower()] = r
    old = json.load(open(OUT, encoding='utf-8')).get('posters', []) if os.path.exists(OUT) else []
    keep = [p for p in old if not p['src'].startswith('assets/posters/')]
    new = []
    for f in sorted(os.listdir(DIR) if os.path.isdir(DIR) else []):
        if not f.lower().endswith(EXT):
            continue
        stem = os.path.splitext(f)[0]
        m = ID.match(stem)
        if m:
            typ, cid, name = 'member', m.group(1).upper(), m.group(2)
        elif stem.lower().startswith('federasi'):
            typ, cid, name = 'federation', '', re.sub(r'^federasi[-_]*', '', stem, flags=re.I) or 'Federasi'
        else:
            print('DILEWATI (nama tidak sesuai pola):', f)
            continue
        r = meta.get(f.lower(), [''] * 6)
        title_id = r[1] or nice(name)
        new.append({'src': 'assets/posters/' + f, 'title': {'id': title_id, 'en': r[2] or title_id}, 'type': typ, 'country': cid, 'countryName': '', 'year': r[3],
                    'caption': {'id': r[4], 'en': r[5] or r[4]}})
    json.dump({'posters': keep + new}, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    open(OUT, 'a').write('\n')
    print(f'{len(new)} poster dari assets/posters/ + {len(keep)} poster bawaan = {len(keep) + len(new)} poster.')


if __name__ == '__main__':
    main()

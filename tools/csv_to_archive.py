#!/usr/bin/env python3
"""Grand_Archive.csv (Arsip Kekaisaran) -> 'archive' di assets/data/data.json + indeks pencarian Heraldis di assets/data/docs.json.
Usage: python tools/csv_to_archive.py Grand_Archive.csv
Kolom: Tanggal ; Jenis ; Tentang ; Isi (ID) ; Isi (EN). Teks penuh ditampilkan lewat tombol BACA di bagian Arsip.
- Arsip PDF yang sudah ada (13 Hukum Dasar, SK RDAP, Pembagian Kekuasaan, dst.) dipertahankan.
- Entri CSV yang judulnya sama dengan arsip PDF yang sudah ada (CFG, Ekonomi II) dilewati agar tidak dobel.
- Aman dijalankan ulang: entri hasil impor sebelumnya (file 'arsip:...') diganti seluruhnya dengan isi CSV terbaru.
- Isi (EN) kosong -> versi Inggris memakai teks Indonesia dan diberi catatan."""
import csv, io, json, os, re, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'assets', 'data', 'data.json')
DOCS = os.path.join(ROOT, 'assets', 'data', 'docs.json')
CAT = {'dekret': 'decree', 'titah': 'decree', 'peraturan menteri': 'ministerial',
       'surat ketetapan wazir agung': 'regulation', 'ruu': 'legislative'}
FIX = {'Eonomi II': 'Ekonomi II'}                       # salah ketik pada CSV
SKIP = {'pembentukan cfg', 'ekonomi ii'}                # sudah ada sebagai PDF
JENIS_EN = {'dekret': 'Decree', 'titah': 'Edict', 'peraturan menteri': 'Ministerial Regulation',
            'surat ketetapan wazir agung': 'Grand Vizier Determination', 'ruu': 'Draft Bill'}
NOTE_EN = ' (Text in Indonesian.)'


def slug(s):
    s = unicodedata.normalize('NFKD', s)
    s = ''.join(c for c in s if not unicodedata.combining(c)).lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def excerpt(t, n=170):
    t = re.sub(r'\s+', ' ', t).strip()
    t = re.sub(r'^(Dekrit|Dekret|Titah)[^:]{0,40}:\s*', '', t)
    return t if len(t) <= n else t[:n].rsplit(' ', 1)[0] + '…'


def chunks(t, size=700):
    out, cur = [], ''
    for para in re.split(r'\n\s*\n', t):
        para = re.sub(r'\s+', ' ', para).strip()
        if not para:
            continue
        if cur and len(cur) + len(para) > size:
            out.append(cur)
            cur = ''
        cur = (cur + ' ' + para).strip()
    if cur:
        out.append(cur)
    return out


def main(path):
    rows = list(csv.reader(io.StringIO(open(path, encoding='utf-8-sig').read()), delimiter=';'))
    d = json.load(open(DATA, encoding='utf-8'))
    docs = json.load(open(DOCS, encoding='utf-8'))
    keep = [a for a in d['archive'] if not str(a.get('file', '')).startswith('arsip:')]
    docs = [x for x in docs if not str(x.get('file', '')).startswith('arsip:')]
    new, seen = [], set()
    for r in rows[2:]:
        r = [c.strip() for c in r] + [''] * 5
        date, jenis, title, idt, ent = r[0], r[1], r[2], r[3], r[4]
        if not (jenis or title or idt):
            continue
        title = FIX.get(title, title)
        if title.lower() in SKIP:
            print('dilewati (sudah ada PDF):', title)
            continue
        cat = CAT.get(jenis.lower())
        if not cat:
            sys.exit(f'Jenis tidak dikenal: {jenis!r} ({title})')
        if not idt:
            sys.exit(f'Isi (ID) kosong: {title}')
        key = 'arsip:' + (re.sub(r'\D', '', date) or 'nodate') + '-' + slug(title)[:40]
        n = 2
        while key in seen:
            key, n = f'{key}-{n}', n + 1
        seen.add(key)
        en_text = ent or idt + ''
        new.append({'cat': cat, 'num': '', 'date': date, 'file': key,
                    'text': [idt, en_text],
                    'id': [title, f'{jenis}. ' + excerpt(idt)],
                    'en': [title, f'{JENIS_EN[jenis.lower()]}. ' + excerpt(en_text) + ('' if ent else NOTE_EN)]})
        docs.append({'file': key, 'chunks': chunks(idt + '\n\n' + ent) or [idt]})
    d['archive'] = keep + new
    json.dump(d, open(DATA, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    json.dump(docs, open(DOCS, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'{len(new)} entri arsip teks ditambahkan; total arsip {len(d["archive"])} (PDF dipertahankan: {len(keep)}).')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1])

#!/usr/bin/env python3
"""Registrasi CSV (3 file: Alnitak, Alnilam, Mintaka) -> daftar 'states' di assets/data/data.json (lengkap dengan ID negara).
Usage:  python tools/registrasi_to_states.py Registrasi_Requorion1.csv Registrasi_Requorion2.csv Registrasi_Requorion.csv
        [--tahun-csv 2307]   tahun Requorion saat angka populasi di CSV berlaku (bawaan: tahun Requorion hari ini)
        [--sebagai-dasar]    anggap populasi di CSV adalah populasi DASAR (tanpa pengurangan pertumbuhan)
Urutan file bebas; divisi dikenali dari judul di baris pertama ("DIVISI ALNITAK (I)", dst.).

Mengapa ada pengurangan: situs menampilkan populasi = dasar + 100 juta x (tahun sekarang - 2302).
Angka di CSV adalah angka yang tampil saat ini, jadi dasar = CSV - pertumbuhan sampai tahun CSV.
Setelah diimpor, angka yang tampil di situs sama dengan CSV dan terus bertambah tiap tahun Requorion.
Kolom: Nama Negara ; Pemimpin ; Populasi ; Ras ; ID. Baris kosong dilewati."""
import csv, io, json, os, re, sys, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'assets', 'data', 'data.json')
CAL = os.path.join(ROOT, 'assets', 'data', 'calendar-config.json')
DIVS = {'ALNITAK': 'alnitak', 'ALNILAM': 'alnilam', 'MINTAKA': 'mintaka'}
PREFIX = {'1': 'alnitak', '2': 'alnilam', '3': 'mintaka'}


def huangdi_year():
    c = json.load(open(CAL, encoding='utf-8'))
    ep = datetime.datetime.fromisoformat(c['epoch'])
    d = (datetime.datetime.now(datetime.timezone.utc) - ep).total_seconds() / 86400 / 7
    return c['startYear'] + int(d // 1)


def num(s):
    t = re.sub(r'\D', '', s)
    return int(t) if t and re.fullmatch(r'[\d.\s,]+', s.strip()) else s.strip()


def read(path):
    rows = list(csv.reader(io.StringIO(open(path, encoding='utf-8-sig').read()), delimiter=';'))
    title = (rows[0][0] if rows and rows[0] else '').upper()
    div = next((v for k, v in DIVS.items() if k in title), None)
    if not div:
        sys.exit(f'{path}: judul divisi tidak dikenali di baris pertama ({title!r})')
    out = []
    for r in rows[2:]:
        r = [c.strip() for c in r] + [''] * 5
        if not r[0]:
            continue
        out.append({'name': r[0], 'leader': r[1], 'pop': num(r[2]), 'race': r[3], 'div': div, 'id': r[4]})
    return out


def main(argv):
    year = None
    as_base = '--sebagai-dasar' in argv
    if '--tahun-csv' in argv:
        year = int(argv[argv.index('--tahun-csv') + 1])
    files = [a for i, a in enumerate(argv) if not a.startswith('--') and (i == 0 or argv[i - 1] != '--tahun-csv')]
    if len(files) != 3:
        sys.exit(__doc__)
    d = json.load(open(DATA, encoding='utf-8'))
    per, base_year = d['growth']['perYear'], d['growth']['baseYear']
    year = year or huangdi_year()
    shift = 0 if as_base else per * max(0, year - base_year)

    states, ids = [], set()
    for f in files:
        for s in read(f):
            if not re.fullmatch(r'RQ-[A-Z0-9]{3}-\d{4}', s['id']):
                sys.exit(f'ID tidak valid untuk "{s["name"]}": {s["id"]!r}')
            if s['id'] in ids:
                sys.exit(f'ID ganda: {s["id"]}')
            if PREFIX.get(s['id'][-4]) != s['div']:
                print(f'PERINGATAN: {s["name"]} ({s["id"]}) ada di divisi {s["div"]} tetapi nomor ID menunjukkan divisi lain')
            ids.add(s['id'])
            if isinstance(s['pop'], int):
                s['pop'] = s['pop'] - shift
                if s['pop'] <= 0:
                    sys.exit(f'Populasi dasar {s["name"]} menjadi <= 0 setelah dikurangi pertumbuhan; periksa angka CSV atau pakai --sebagai-dasar')
            states.append(s)
    order = {'alnitak': 0, 'alnilam': 1, 'mintaka': 2}
    states.sort(key=lambda s: (order[s['div']], s['id']))

    old = {(s['name'].lower(), s['div']) for s in d['states']}
    new = {(s['name'].lower(), s['div']) for s in states}
    added = [s['name'] for s in states if (s['name'].lower(), s['div']) not in old]
    removed = [n for n, v in sorted(old - new)]
    d['states'] = [{k: s[k] for k in ('name', 'leader', 'pop', 'race', 'div', 'id')} for s in states]
    json.dump(d, open(DATA, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'{len(states)} negara ditulis: ' + str({k: sum(s['div'] == k for s in states) for k in order}))
    print(f'Tahun CSV: {year}' + (' (CSV dianggap populasi dasar)' if as_base else f' → dasar = CSV − {shift:,}'.replace(',', '.')))
    print('Ditambahkan:', ', '.join(added) or '-')
    print('Dihapus dari daftar:', ', '.join(n for n in removed) or '-')
    gone = {n for n in removed}
    used = sorted({n['country'] for n in d.get('news', []) if n.get('country', '').lower() in gone})
    if used:
        print('PERINGATAN: berita masih menyebut negara yang dihapus:', ', '.join(used))


if __name__ == '__main__':
    main(sys.argv[1:])

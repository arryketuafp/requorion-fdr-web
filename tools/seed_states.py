#!/usr/bin/env python3
"""Buat supabase/seed_member_states.sql dari daftar 'states' di assets/data/data.json.
Usage: python tools/seed_states.py
Lalu jalankan isi file SQL itu di Supabase -> SQL Editor. Aman dijalankan ulang (negara yang ada diperbarui).
Kunci negara = slug halaman negara (sama dengan Slug.of di assets/js/util.js). data.json tidak diubah."""
import json, os, re, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'assets', 'data', 'data.json')
OUT = os.path.join(ROOT, 'supabase', 'seed_member_states.sql')
DIVS = {'alnitak', 'alnilam', 'mintaka'}
q = lambda s: "'" + str(s).replace("'", "''") + "'"


def slug_base(n):
    s = unicodedata.normalize('NFKD', n)
    s = ''.join(c for c in s if not unicodedata.combining(c)).replace('ß', 'ss').lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-') or 'negara'


def main():
    states = json.load(open(DATA, encoding='utf-8'))['states']
    cnt = {}
    for s in states:
        cnt[slug_base(s['name'])] = cnt.get(slug_base(s['name']), 0) + 1
    rows, seen = [], set()
    for s in states:
        name, b = s['name'].strip(), slug_base(s['name'])
        key = b + ('-' + s['div'] if cnt[b] > 1 else '')
        if s['div'] not in DIVS:
            sys.exit(f'Divisi tidak dikenal untuk "{name}": {s["div"]!r}')
        if key in seen:
            sys.exit(f'Kunci ganda "{key}": nama yang sama dua kali di divisi yang sama. Perbaiki di Excel dulu.')
        seen.add(key)
        p = s.get('pop')
        is_num = isinstance(p, (int, float)) and not isinstance(p, bool)
        pop = str(int(p)) if is_num else 'null'
        note = 'null' if is_num or p in (None, '') else q(p)
        rows.append(f"  ({q(key)},{q(name)},{q(s['div'])},{q(s.get('leader', ''))},{q(s.get('race', ''))},{pop},{note})")
    sql = (
        '-- Dibuat oleh tools/seed_states.py dari assets/data/data.json. Jangan diedit manual.\n'
        '-- Log audit dimatikan sementara agar impor awal tidak memenuhi riwayat aktivitas.\n'
        'alter table public.member_states disable trigger rfas_audit_member_states;\n\n'
        'insert into public.member_states (key, name, division, leader, race, population, population_note) values\n'
        + ',\n'.join(rows)
        + '\non conflict (key) do update set\n'
        '  name = excluded.name, division = excluded.division, leader = excluded.leader,\n'
        '  race = excluded.race, population = excluded.population, population_note = excluded.population_note;\n\n'
        'alter table public.member_states enable trigger rfas_audit_member_states;\n'
    )
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    open(OUT, 'w', encoding='utf-8').write(sql)
    print(f'{len(rows)} negara ditulis ke supabase/seed_member_states.sql')


if __name__ == '__main__':
    main()

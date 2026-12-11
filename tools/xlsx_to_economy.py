#!/usr/bin/env python3
"""Ekonomi Requorion: Excel <-> assets/data/economy.json
  python tools/xlsx_to_economy.py --template              buat Ekonomi_Requorion.xlsx (semua negara, isi awal NORMAL)
  python tools/xlsx_to_economy.py Ekonomi_Requorion.xlsx  baca Excel, perbarui economy.json
  python tools/xlsx_to_economy.py Ekonomi_Requorion.xlsx --sql   ... dan buat supabase/seed_ekonomi.sql (impor awal ke database dashboard)
Catatan: bila dashboard admin sudah dipakai, DATA UTAMA ada di database; economy.json hanya cadangan (dipakai situs bila server tidak terjangkau).
Kunci negara = ID negara (RQ-XXX-0000) dari data.json.
Sheet 'Pengaturan': inflasi aktif (YA/TIDAK), tarif inflasi (%), pendapatan dasar (Tael Emas/tahun), tanggal & catatan perubahan.
Sheet 'Penilaian' : satu baris per negara, enam indikator BAIK / NORMAL / BURUK (kosong = NORMAL).
Riwayat inflasi dicatat otomatis di economy.json setiap kali ON/OFF atau tarif berubah. Jangan hapus economy.json.
data.json tidak disentuh."""
import sys, json, os, re, unicodedata, datetime, warnings
import openpyxl
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.styles import Font, PatternFill, Alignment
warnings.filterwarnings('ignore')

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'assets', 'data', 'data.json')
ECO = os.path.join(ROOT, 'assets', 'data', 'economy.json')
TEMPLATE = os.path.join(ROOT, 'Ekonomi_Requorion.xlsx')
IND = ['industry', 'trade', 'infra', 'hr', 'stability', 'external']
IND_HEAD = ['Industri & Produksi', 'Perdagangan & Investasi', 'Infrastruktur & Teknologi', 'SDM & Produktivitas', 'Stabilitas Nasional', 'Kondisi Eksternal']
MON = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']
COND = {'baik': 'good', 'good': 'good', '+': 'good', 'buruk': 'bad', 'bad': 'bad', '-': 'bad', 'normal': 'normal', '': 'normal'}


def slug_base(n):  # sama dengan Slug.base di assets/js/util.js
    s = unicodedata.normalize('NFKD', n)
    s = ''.join(c for c in s if not unicodedata.combining(c)).replace('ß', 'ss').lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-') or 'negara'


def slugs(states):  # sama dengan Slug.of: nama ganda diberi akhiran divisi
    cnt = {}
    for s in states:
        cnt[slug_base(s['name'])] = cnt.get(slug_base(s['name']), 0) + 1
    return [slug_base(s['name']) + ('-' + s['div'] if cnt[slug_base(s['name'])] > 1 else '') for s in states]


def txt(v):
    if v is None:
        return ''
    if isinstance(v, (datetime.datetime, datetime.date)):
        return f'{v.day} {MON[v.month - 1]} {v.year}'
    return str(v).strip()


def number(v):
    if v is None or str(v).strip() == '':
        return None
    if isinstance(v, (int, float)):
        return v
    t = re.sub(r'[^0-9,.\-]', '', str(v))
    if re.fullmatch(r'-?\d{1,3}([.,]\d{3})+', t):  # 25.000 / 25,000 = ribuan, bukan desimal
        return float(re.sub(r'[.,]', '', t))
    if ',' in t and '.' in t:
        t = t.replace('.', '').replace(',', '.')
    elif ',' in t:
        t = t.replace(',', '.')
    elif t.count('.') > 1:
        t = t.replace('.', '')
    return float(t)


def load_states():
    return json.load(open(DATA, encoding='utf-8'))['states']


def make_template():
    states = load_states()
    wb = openpyxl.Workbook()
    head = Font(bold=True, color='FFFFFF')
    fill = PatternFill('solid', fgColor='101D32')
    ws = wb.active
    ws.title = 'Pengaturan'
    rows = [('Pengaturan', 'Nilai', 'Keterangan'),
            ('Inflasi aktif', 'TIDAK', 'YA atau TIDAK. Bila TIDAK, hitungan memakai 0% tetapi tarif di bawah tetap tersimpan.'),
            ('Tarif inflasi (%)', 0, 'Berlaku sama untuk semua negara anggota. Contoh: 75'),
            ('Pendapatan dasar (Tael Emas per tahun)', None, 'Kosongkan sampai polling federasi selesai (usulan 20.000–30.000). Kosong = pakai nilai sementara 25.000 dengan peringatan di situs.'),
            ('Tanggal perubahan', None, 'Diisi saat ON/OFF atau tarif inflasi diubah; tampil di riwayat inflasi (tulis bebas, mis. 12 Feb 2302).'),
            ('Catatan perubahan', None, 'Alasan perubahan, tampil di riwayat inflasi.')]
    for r in rows:
        ws.append(r)
    for c in ws[1]:
        c.font, c.fill = head, fill
    dv = DataValidation(type='list', formula1='"YA,TIDAK"', allow_blank=False)
    ws.add_data_validation(dv)
    dv.add('B2')
    ws.column_dimensions['A'].width = 42
    ws.column_dimensions['B'].width = 16
    ws.column_dimensions['C'].width = 110

    wp = wb.create_sheet('Penilaian')
    wp.append(['Negara', 'Divisi'] + IND_HEAD + ['Catatan', 'Kepuasan (0-100)'])
    for c in wp[1]:
        c.font, c.fill, c.alignment = head, fill, Alignment(wrap_text=True, vertical='center')
    order = {'alnitak': 0, 'alnilam': 1, 'mintaka': 2}
    for s in sorted(states, key=lambda s: (order.get(s['div'], 9), s['name'].lower())):
        wp.append([s['name'], s['div']] + ['NORMAL'] * 6 + [None, None])
    dv2 = DataValidation(type='list', formula1='"BAIK,NORMAL,BURUK"', allow_blank=True)
    wp.add_data_validation(dv2)
    dv2.add(f'C2:H{wp.max_row}')
    wp.freeze_panes = 'C2'
    wp.column_dimensions['A'].width = 30
    wp.column_dimensions['B'].width = 11
    for col in 'CDEFGH':
        wp.column_dimensions[col].width = 18
    wp.column_dimensions['I'].width = 50
    wp.column_dimensions['J'].width = 18
    dv3 = DataValidation(type='whole', operator='between', formula1='0', formula2='100', allow_blank=True)
    wp.add_data_validation(dv3)
    dv3.add(f'J2:J{wp.max_row}')
    wp.row_dimensions[1].height = 34
    wb.save(TEMPLATE)
    print(f'Template dibuat: {TEMPLATE} ({len(states)} negara).')


def convert(path):
    states = load_states()
    sl = slugs(states)
    by_key = {}
    for s, sg in zip(states, sl):
        by_key.setdefault(re.sub(r'[^a-z0-9]', '', s['name'].lower()), []).append((s['div'], s.get('id') or sg))
    eco = json.load(open(ECO, encoding='utf-8')) if os.path.exists(ECO) else {}
    prev = eco.get('inflation', {'on': False, 'rate': 0})
    wb = openpyxl.load_workbook(path, data_only=True)
    warn = []

    # --- Pengaturan
    cfg = {}
    for r in wb['Pengaturan'].iter_rows(min_row=2, values_only=True):
        if r and r[0]:
            cfg[str(r[0]).strip().lower()] = r[1]
    get = lambda p: next((v for k, v in cfg.items() if k.startswith(p)), None)
    on = txt(get('inflasi aktif')).upper() in ('YA', 'Y', 'YES', 'ON', 'TRUE', '1')
    rate = number(get('tarif')) or 0
    if rate < 0:
        sys.exit('Tarif inflasi tidak boleh negatif.')
    base = number(get('pendapatan dasar'))
    if base is not None and base <= 0:
        sys.exit('Pendapatan dasar harus lebih dari 0 (atau kosongkan).')
    rate = int(rate) if float(rate).is_integer() else rate
    base = int(base) if base is not None and float(base).is_integer() else base
    date, note = txt(get('tanggal')), txt(get('catatan'))
    hist = eco.get('inflationHistory', [])
    if bool(prev.get('on')) != on or float(prev.get('rate', 0)) != float(rate):
        if not date:
            warn.append('Inflasi berubah tetapi "Tanggal perubahan" kosong; riwayat dicatat tanpa tanggal.')
        hist.append({'date': date or '(tanpa tanggal)', 'on': on, 'rate': rate, 'note': note})

    # --- Penilaian
    assess = {}
    for i, r in enumerate(wb['Penilaian'].iter_rows(min_row=2, values_only=True), start=2):
        r = list(r) + [None] * 10
        name, div = txt(r[0]), txt(r[1]).lower()
        if not name:
            continue
        cands = by_key.get(re.sub(r'[^a-z0-9]', '', name.lower()), [])
        if div:
            cands = [c for c in cands if c[0] == div]
        if len(cands) != 1:
            warn.append(f'baris {i}: "{name}" ' + ('tidak ditemukan di data.json' if not cands else 'ambigu — isi kolom Divisi') + ' (dilewati)')
            continue
        vals = []
        for k, v in zip(IND, r[2:8]):
            c = COND.get(txt(v).lower())
            if c is None:
                warn.append(f'baris {i}: nilai "{txt(v)}" tidak dikenal untuk {k}, dianggap NORMAL')
                c = 'normal'
            vals.append(c)
        n = txt(r[8])
        sat = None
        if txt(r[9]) != '':
            try:
                sat = number(r[9])
                if sat is None or not 0 <= sat <= 100:
                    raise ValueError
                sat = int(round(sat))
            except ValueError:
                warn.append(f'baris {i}: kepuasan "{txt(r[9])}" harus 0–100, diabaikan')
                sat = None
        if any(v != 'normal' for v in vals) or n or sat is not None:
            e = dict(zip(IND, vals))
            if n:
                e['note'] = n
            if sat is not None:
                e['sat'] = sat
            assess[cands[0][1]] = e

    model = eco.get('model')
    if not model:
        sys.exit('assets/data/economy.json tidak ditemukan atau tidak punya bagian "model". Pulihkan file itu dulu.')
    out = {'currency': eco.get('currency', 'Tael Emas'), 'updated': date or eco.get('updated', ''), 'baseIncome': base,
           'provisionalBaseIncome': eco.get('provisionalBaseIncome', 25000), 'inflation': {'on': on, 'rate': rate},
           'inflationHistory': hist, 'model': model, 'assessments': assess}
    with open(ECO, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f'economy.json diperbarui: inflasi {"AKTIF" if on else "nonaktif"} {rate}%, '
          f'pendapatan dasar {"belum ditetapkan" if base is None else base}, {len(assess)} negara dinilai di luar NORMAL, {len(hist)} entri riwayat.')
    for w in warn:
        print('PERINGATAN', w)
    if '--sql' in sys.argv:
        write_sql(out)


def write_sql(out):
    q = lambda v: "'" + str(v).replace("'", "''") + "'"
    lines = ['-- Dibuat oleh tools/xlsx_to_economy.py --sql. Jalankan di Supabase SQL Editor (impor awal data ekonomi).',
             'update public.rfas_settings set base_income = %s, infl_on = %s, infl_rate = %s, updated_label = %s, updated_at = now() where id = 1;' % (
                 'null' if out['baseIncome'] is None else out['baseIncome'], 'true' if out['inflation']['on'] else 'false', out['inflation']['rate'], q(out['updated']))]
    rows = []
    for cid, a in sorted(out['assessments'].items()):
        if not re.fullmatch(r'RQ-[A-Z0-9]{3}-\d{4}', cid):
            print('PERINGATAN: dilewati dari SQL (bukan ID negara):', cid)
            continue
        sat = a.get('sat')
        rows.append('  (%s,%s,%s,%s,%s,%s,%s,%s,%s)' % (q(cid), *[q(a[k]) for k in IND], q(a.get('note', '')), 'null' if sat is None else sat))
    if rows:
        lines.append('insert into public.rfas_assessments (country_id, industry, trade, infra, hr, stability, ext, note, satisfaction) values\n' + ',\n'.join(rows)
                     + '\non conflict (country_id) do update set industry = excluded.industry, trade = excluded.trade, infra = excluded.infra, hr = excluded.hr,\n'
                     '  stability = excluded.stability, ext = excluded.ext, note = excluded.note, satisfaction = excluded.satisfaction, updated_at = now();')
    path = os.path.join(ROOT, 'supabase', 'seed_ekonomi.sql')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    print('SQL ditulis ke supabase/seed_ekonomi.sql')


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    make_template() if sys.argv[1] == '--template' else convert(sys.argv[1])

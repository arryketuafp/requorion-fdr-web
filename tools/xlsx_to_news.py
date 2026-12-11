#!/usr/bin/env python3
"""Convert Template_Berita_Requorion.xlsx (sheet 'Berita') into the 'news' list of assets/data/data.json.
Usage: python tools/xlsx_to_news.py Template_Berita_Requorion.xlsx
One row = one news item. Newest news = LAST row (it is shown first on the site)."""
import sys,json,os,re,datetime,openpyxl,warnings
warnings.filterwarnings('ignore')
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));DATA=os.path.join(ROOT,'assets','data','data.json')
CAT={'pengumuman kekaisaran':'announcement','keputusan pemerintah':'government','penemuan ilmiah':'science','berita ilmiah':'science','perkembangan diplomatik':'diplomacy','kemajuan peradaban':'civilization',
'berita ekonomi':'economy','economy':'economy','berita negara':'statenews','arsip negara':'statearchive','doktrin negara':'doctrine',
'announcement':'announcement','government':'government','science':'science','diplomacy':'diplomacy','civilization':'civilization','statenews':'statenews','statearchive':'statearchive','doctrine':'doctrine'}
MON=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des']
norm=lambda x:re.sub(r'[^a-z0-9]','',x.lower())
ALIAS={'neworder':'Galactic Empire'}  # old names -> current names
def s(v):
    if v is None:return ''
    if isinstance(v,(datetime.datetime,datetime.date)):return f'{v.day} {MON[v.month-1]} {v.year}'
    return str(v).strip()
def main(path):
    d=json.load(open(DATA,encoding='utf-8'));canon={}
    for x in d['states']:canon.setdefault(norm(x['name']),x['name'])
    ws=openpyxl.load_workbook(path,data_only=True)['Berita'];items=[];warn=[]
    for i,r in enumerate(ws.iter_rows(min_row=2,values_only=True),start=2):
        date,country,cat,ti,bi,te,be,fl,hot=[s(x) for x in (list(r)+['']*9)[:9]]
        if not ti or ti.upper().startswith('CONTOH'):continue
        cats=[]
        for c in re.split(r'[/;,]',cat):
            c=c.strip().lower()
            if not c:continue
            if c in CAT:cats.append(CAT[c])
            else:warn.append(f'baris {i}: kategori tidak dikenal "{c}"')
        if country:
            country=ALIAS.get(norm(country),country)
            if norm(country) in canon:country=canon[norm(country)]
            else:warn.append(f'baris {i}: "{country}" tidak cocok dengan nama negara mana pun di data (disimpan apa adanya)')
        it={'cats':cats,'country':country,'date':date,'id':[ti,bi],'en':[te or ti,be or bi]}
        if hot.strip().lower() in ('ya','y','yes','1','true','hot','x'):it['hot']=True
        if fl:it['file']=fl if '/' in fl else 'assets/docs/'+fl
        items.append(it)
    d['news']=items[::-1]
    json.dump(d,open(DATA,'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
    print(f'{len(items)} berita ditulis ke data.json (baris terakhir tampil paling atas); {sum(1 for i in items if i.get("hot"))} berita kilat (Hot).')
    for w in warn:print('PERINGATAN',w)
if __name__=='__main__':
    if len(sys.argv)<2:sys.exit(__doc__)
    main(sys.argv[1])

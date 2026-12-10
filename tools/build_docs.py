#!/usr/bin/env python3
"""Extract the text of every PDF in assets/docs/ into assets/data/docs.json so the Heraldis bot can answer from PDF contents.
Usage: python tools/build_docs.py     (needs 'pdftotext' (poppler) or the 'pypdf' package)"""
import subprocess,re,json,glob,os,shutil
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def text(f):
    if shutil.which('pdftotext'):return subprocess.run(['pdftotext','-layout',f,'-'],capture_output=True,text=True).stdout
    from pypdf import PdfReader
    return '\n\n'.join((pg.extract_text() or '') for pg in PdfReader(f).pages)
out=[]
for f in sorted(glob.glob(os.path.join(ROOT,'assets','docs','*.pdf'))):
    paras=[re.sub(r'\s+',' ',p).strip() for p in re.split(r'\n\s*\n',text(f))];paras=[p for p in paras if len(p)>2 and not re.fullmatch(r'[—\-_ ]+',p)]
    units=[];carry=''
    for p in paras:
        if len(p)<=70 and not re.search(r'[.:;]$',p):carry+=p+' ';continue
        p=carry+p;carry=''
        if len(p)<=340:units.append(p);continue
        cur=''
        for s in re.split(r'(?<=[.;:])\s+',p):
            if len(cur)+len(s)>320 and cur:units.append(cur);cur=''
            cur+=(' ' if cur else '')+s
        if cur:units.append(cur)
    if carry.strip():units.append(carry.strip())
    chunks=[];cur=''
    for u in units:
        if cur and len(cur)>=120 and len(cur)+len(u)>340:chunks.append(cur);cur=''
        cur+=(' ' if cur else '')+u
    if cur:chunks.append(cur)
    out.append({'file':'assets/docs/'+os.path.basename(f),'chunks':chunks});print(os.path.basename(f),len(chunks),'potongan')
json.dump(out,open(os.path.join(ROOT,'assets','data','docs.json'),'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))

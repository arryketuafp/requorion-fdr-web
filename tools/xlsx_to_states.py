#!/usr/bin/env python3
"""Convert Registrasi_Requorion*.xlsx (3 sheets: Alnitak, Alnilam, Mintaka) into the 'states' list of assets/data/data.json.
Usage: python tools/xlsx_to_states.py Registrasi_Requorion.xlsx
Columns per sheet: Nama negara | Pemimpin | Populasi | Ras (data starts on row 3)."""
import sys,json,os,openpyxl,warnings
warnings.filterwarnings('ignore')
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));DATA=os.path.join(ROOT,'assets','data','data.json')
DIVS=['alnitak','alnilam','mintaka']
RENAME={'New Order':'Galactic Empire'}  # old names -> current names
BILLION_FIX={'Aurelia','Octara Imperium','Holy Ourlestn Land'}  # these must be in billions; if the Excel still holds millions, x1000
def main(path):
    d=json.load(open(DATA,encoding='utf-8'));wb=openpyxl.load_workbook(path,data_only=True);st=[]
    for ws,k in zip(wb.worksheets,DIVS):
        for r in list(ws.iter_rows(values_only=True))[2:]:
            if r[0] and str(r[0]).strip():
                n=RENAME.get(str(r[0]).strip(),str(r[0]).strip());p=r[2];p=int(p) if isinstance(p,(int,float)) else p
                if n in BILLION_FIX and isinstance(p,int) and p<10**8:p*=1000
                st.append({'name':n,'leader':str(r[1]).strip(),'pop':p,'race':str(r[3] or '').strip(),'div':k,**({'id':str(r[4]).strip()} if len(r)>4 and r[4] else {})})
    d['states']=st;json.dump(d,open(DATA,'w',encoding='utf-8'),ensure_ascii=False,separators=(',',':'))
    print(len(st),'negara ditulis:',{k:sum(s['div']==k for s in st) for k in DIVS})
if __name__=='__main__':
    if len(sys.argv)<2:sys.exit(__doc__)
    main(sys.argv[1])

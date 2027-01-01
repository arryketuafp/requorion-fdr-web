const L=localStorage.getItem('lang')||'id',id=L==='id',$=s=>document.querySelector(s),p=(a,b)=>id?a:b;
const sh=a=>[...a].sort(()=>Math.random()-.5),one=a=>a[Math.floor(Math.random()*a.length)];
function mk(q,a,w,n=4){const o=sh([a,...sh([...new Set(w)].filter(x=>x!==a)).slice(0,n-1)]);return{q,a,o}}
const CH={alnitak:['Pembangunan dan Peradaban','Development and Civilization'],alnilam:['Teknologi dan Eksplorasi','Technology and Exploration'],mintaka:['Militer dan Ideologi','Military and Ideology']};
function build(D,T,H){const st=D.states,i=id?0:1,mins=T[L].govx.c[2][2].map(m=>m.replace(/\s*\(.*\)/,'')),mo=H.cfg.months,days=id?['Senin','Selasa','Rabu','Kamis','Jumat','Sabtu','Minggu']:['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const n=x=>x.toLocaleString(id?'id-ID':'en-US'),yr=H.now().year,pop=s=>typeof s.pop==='number'?s.pop+D.growth.perYear*Math.max(0,yr-D.growth.baseYear):0;
const num=(q,a,w)=>mk(q,String(a),w.map(String));
const G=[
()=>{const s=one(st);return mk(p(`Negara ${s.name} berada di divisi mana?`,`Which division is ${s.name} in?`),s.div.toUpperCase(),['ALNITAK','ALNILAM','MINTAKA'])},
()=>{const s=one(st);return mk(p(`Siapa pemimpin ${s.name}?`,`Who leads ${s.name}?`),s.leader,st.map(x=>x.leader))},
()=>{const s=one(st);return mk(p(`Apa ras ${s.name}?`,`What is the race of ${s.name}?`),s.race,st.map(x=>x.race))},
()=>{const a=one(st),b=one(st);if(pop(a)===pop(b))return null;return mk(p('Mana yang populasinya lebih besar saat ini?','Which has the larger population right now?'),pop(a)>pop(b)?a.name:b.name,[a.name,b.name],2)},
()=>{const k=one(Object.keys(CH));return mk(p(`Divisi ${k.toUpperCase()} berorientasi pada…`,`The ${k.toUpperCase()} division is oriented toward…`),CH[k][i],Object.values(CH).map(v=>v[i]),3)},
()=>num(p('Berapa jumlah kementerian Requorion?','How many ministries does Requorion have?'),5,[3,4,6,7]),
()=>{const j=one([0,1,4]),ab=T[L].govx.c[2][2][j].match(/\((\w+)\)/)[1];return mk(p(`${ab} adalah singkatan dari kementerian apa?`,`${ab} stands for which ministry?`),mins[j],mins)},
()=>mk(p('Siapa pemegang kedaulatan tertinggi Requorion?','Who holds the highest sovereignty in Requorion?'),'Huangdi Requor I',p(['Perdana Menteri / Wazir Agung','Pemimpin Divisi','Legislatif'],['Prime Minister / Grand Vizier','Division Leader','Legislative'])),
()=>mk(p('Siapa kepala pemerintahan Requorion?','Who is the head of government?'),p('Perdana Menteri / Wazir Agung','Prime Minister / Grand Vizier'),p(['Huangdi Requor I','Pemimpin Divisi','Legislatif'],['Huangdi Requor I','Division Leader','Legislative'])),
()=>num(p('1 tahun Requorion sama dengan berapa hari nyata?','1 Requorion year equals how many real days?'),7,[4,5,6,8,30]),
()=>num(p('1 hari Requorion sama dengan berapa jam nyata?','1 Requorion day equals how many real hours?'),4,[2,3,6,8,12]),
()=>num(p('Berapa hari dalam satu bulan Requorion?','How many days are in a Requorion month?'),6,[4,5,7,24,30]),
()=>num(p('Berapa bulan dalam satu tahun Requorion?','How many months are in a Requorion year?'),7,[5,6,8,10,12]),
()=>mk(p('Tahun baru Requorion dimulai pada hari apa (WIB)?','On which weekday (WIB) does a new Requorion year begin?'),days[3],days),
()=>{const k=Math.floor(Math.random()*7);return mk(p(`Bulan ke-${k+1} dalam kalender Requorion adalah…`,`Month ${k+1} of the Requorion calendar is…`),mo[k],mo)},
()=>mk(p('1 Tael Emas bernilai berapa gram emas murni?','1 Gold Tael is worth how many grams of pure gold?'),p('37,5 gram','37.5 grams'),p(['30 gram','37 gram','50 gram','75 gram'],['30 grams','37 grams','50 grams','75 grams'])),
()=>mk(p('Minimal berapa persen kekuatan militer aktif dikirim tiap divisi untuk seleksi CFG?','At least what percentage of active military strength must each division send for CFG selection?'),'4%',['2%','5%','10%','25%']),
()=>num(p('RDAP diberikan maksimal berapa tahun?','The RDAP is granted for a maximum of how many years?'),4,[2,3,5,10]),
()=>num(p('Berapa jumlah sumpah dalam Tri Satya Requorion?','How many oaths are in the Tri Satya Requorion?'),3,[2,4,5,10]),
()=>num(p('Dasa Pranata Federasi terdiri dari berapa pranata?','How many precepts are in the Dasa Pranata Federasi?'),10,[3,5,8,13,20]),
()=>num(p('Berapa jumlah Hukum Fundamental di Legislatif?','How many Fundamental Laws does the Legislative have?'),13,[3,7,10,12,20])];
const out=[],seen=new Set();for(const g of sh(G)){const q=g();if(q&&!seen.has(q.q)){seen.add(q.q);out.push(q)}if(out.length>=10)break}return out}
let Q,idx,score;
function show(){const q=Q[idx];$('#qn').textContent=`${idx+1} / ${Q.length}`;$('#qt').textContent=q.q;$('#fb').textContent='';$('#nx').hidden=true;const o=$('#qo');o.innerHTML='';
q.o.forEach(x=>{const b=document.createElement('button');b.textContent=x;b.onclick=()=>{[...o.children].forEach(c=>{c.disabled=true;if(c.textContent===q.a)c.className='ok'});if(x===q.a){score++;$('#fb').textContent=p('Benar!','Correct!')}else{b.className='no';$('#fb').textContent=p('Kurang tepat.','Not quite.')}$('#sc').textContent=score;$('#nx').hidden=false;$('#nx').textContent=idx+1<Q.length?p('LANJUT','NEXT'):p('LIHAT HASIL','SEE RESULT')};o.appendChild(b)})}
function end(){Reward.finish(score);let best=+localStorage.getItem('quiz-best')||0;if(score>best){best=score;localStorage.setItem('quiz-best',best)}$('#game').hidden=true;$('#res').hidden=false;$('#rs').textContent=`${score} / ${Q.length}`;$('#rb').textContent=p(`Skor terbaik di perangkat ini: ${best}`,`Best score on this device: ${best}`)}
function start(){Reward.start('quiz');Q=build(window.DD,window.TT,Huangdi);idx=0;score=0;$('#sc').textContent=0;$('#game').hidden=false;$('#res').hidden=true;show()}
$('#nx').onclick=()=>{idx++;idx<Q.length?show():end()};$('#again').onclick=start;
document.querySelectorAll('[data-t]').forEach(e=>e.textContent=p(e.dataset.t.split('|')[0],e.dataset.t.split('|')[1]));
Promise.all([Rfas.siteData('../assets/data/data.json'),fetch('../assets/data/i18n.json').then(r=>r.json()),Huangdi.load('../')]).then(([D,T])=>{window.DD=D;window.TT=T;start()}).catch(()=>$('#qt').textContent='Serve via a web server / GitHub Pages');

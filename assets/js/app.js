const $=s=>document.querySelector(s),COL={alnitak:'#C6A45C',alnilam:'#4A83C5',mintaka:'#B3283A'},IDS=['home','satisfaction','calendar','overview','government','divisions','states','news','archive','pages/wall-of-fame.html','pages/kamus.html','games','join','admin/'];
const popOf=s=>typeof s.pop==='number'&&Huangdi.cfg&&D.growth?s.pop+D.growth.perYear*Math.max(0,Huangdi.now().year-D.growth.baseYear):s.pop;let YR=null,T,D,L=localStorage.getItem('lang')||(navigator.language.startsWith('id')?'id':'en');
Promise.all([fetch('assets/data/i18n.json').then(r=>r.json()),Rfas.siteData('assets/data/data.json'),Huangdi.load('')]).then(([t,d])=>{T=t;D=d;render();setTimeout(()=>$('#loader').classList.add('off'),700)}).catch(()=>$('#loader').textContent='Serve via a web server / GitHub Pages');
function render(){const t=T[L];document.documentElement.lang=L;localStorage.setItem('lang',L);
document.querySelectorAll('[data-i]').forEach(e=>e.textContent=t[e.dataset.i]);document.querySelectorAll('[data-p]').forEach(e=>e.placeholder=t[e.dataset.p]);
document.querySelectorAll('.lang button').forEach(b=>b.classList.toggle('on',b.dataset.l===L));
$('#menu').innerHTML=t.nav.map((n,i)=>`<a href="${IDS[i].includes('/')?IDS[i]:'#'+IDS[i]}" style="--i:${i}"${IDS[i]==='admin/'?' class="adm"':''}><i class="n">${String(i+1).padStart(2,'0')}</i><span class="lbl">${n}</span></a>`).join('');
$('#gov').innerHTML=gov(t.govx);
$('#divs').innerHTML=Object.keys(COL).map(k=>`<div class="div" style="--c:${COL[k]}"><h4>${k.toUpperCase()}</h4><p>${t.divs[k]}</p><a class="btn" href="pages/${k}.html">${t.explore}</a></div>`).join('');
$('#mapinfo').textContent=t.mapinfo;$('#gamelist').innerHTML=t.games.map(x=>`<a class="gc" href="${x[2]}"><h4>${x[0]}</h4><p>${x[1]}</p></a>`).join('');drawMap();states();news();arch();cal();flash();gallery()}
let F='all';
function flash(){const el=$('#ticker'),nav=$('#nav');if(nav)document.documentElement.style.setProperty('--nh',nav.offsetHeight+'px');
const l=(D&&D.news||[]).filter(n=>n.hot).slice(0,10);let closed=false;try{closed=sessionStorage.getItem('tk-x')==='1'}catch(e){}
if(!l.length||closed){el.hidden=true;return}$('#tkl').textContent=T[L].tk;
const h=l.map(n=>{const c=n.country?Slug.of(D.states.find(s=>s.name===n.country)||{name:n.country,div:''},D.states):'';return`<a href="${c?'pages/negara.html?n='+c:'#news'}">${esc(n.country?n.country+': ':'')}${esc(n[L][0])}</a>`}).join('<i>◆</i>');
$('#tk').innerHTML=`<span>${h}</span><span aria-hidden="true">${h}</span>`;$('#tk').style.setProperty('--d',Math.max(20,l.reduce((a,n)=>a+n[L][0].length,0)*.22)+'s');el.hidden=false}
$('#tkx').onclick=()=>{$('#ticker').hidden=true;try{sessionStorage.setItem('tk-x','1')}catch(e){}};addEventListener('resize',()=>{if(typeof D!=='undefined'&&D)flash()});
function gallery(){const g=$('#gal'),it=(D&&D.gallery)||[];g.innerHTML=it.map(x=>`<figure><img src="${esc(x.src)}" alt="${esc(x.alt||'')}" loading="lazy"></figure>`).join('');$('#gc').textContent=it.length?`1 / ${it.length}`:'';g.onclick=e=>{const im=e.target.closest('img');if(!im||typeof Viewer==='undefined')return;const f=[...g.querySelectorAll('img')];Viewer.open(f.map(x=>({src:x.getAttribute('src'),title:x.alt,sub:''})),f.indexOf(im))}}
(function(){const g=$('#gal');if(!g)return;const mv=k=>g.scrollBy({left:k*g.clientWidth*.8,behavior:'smooth'});$('#gp').onclick=()=>mv(-1);$('#gn').onclick=()=>mv(1);
g.addEventListener('scroll',()=>{const c=g.scrollLeft+g.clientWidth/2,f=[...g.children];if(!f.length)return;let b=0,m=1e9;f.forEach((e,i)=>{const d=Math.abs(e.offsetLeft+e.offsetWidth/2-c);if(d<m){m=d;b=i}});$('#gc').textContent=`${b+1} / ${f.length}`});
g.addEventListener('keydown',e=>{if(e.key==='ArrowRight')mv(1);if(e.key==='ArrowLeft')mv(-1)})})();
const seenId=k=>{try{return !!k&&localStorage.getItem('rqid:'+k)==='1'}catch(e){return false}};
addEventListener('pageshow',e=>{if(e.persisted)states()});
function states(){const q=$('#qs').value.toLowerCase(),t=T[L],id=L==='id',nf=n=>typeof n==='number'?n.toLocaleString(id?'id-ID':'en-US'):n;
const nb=s=>{const c=D.news.filter(n=>n.country===s.name).length;return c?`<button class="nbtn" data-ci="${D.states.indexOf(s)}">${t.newsb} (${c})</button>`:''};
const list=D.states.filter(s=>(F==='all'||s.div===F)&&JSON.stringify(s).toLowerCase().includes(q));$('#cnt').textContent=`${list.length} / ${D.states.length} ${id?'negara':'states'} · ${id?'populasi +':'population +'}${nf(D.growth.perYear)} ${id?'per tahun Requorion':'per Requorion year'}`;
$('#fl').innerHTML=['all',...Object.keys(COL)].map(k=>`<button data-f="${k}" class="${k===F?'on':''}">${k==='all'?(id?'SEMUA':'ALL'):k.toUpperCase()}</button>`).join('');
$('#cards').innerHTML=list.map(s=>`<div class="card" style="--c:${COL[s.div]}"><h4>${s.name}</h4><dl>${seenId(s.id)?`<dt>${id?'ID Negara':'Country ID'}</dt><dd>${s.id}</dd>`:''}<dt>${t.leader}</dt><dd>${s.leader}</dd><dt>${s.popType?t.mil:t.pop}</dt><dd>${nf(popOf(s))}</dd><dt>${t.race}</dt><dd>${s.race}</dd><dt>${t.div}</dt><dd>${s.div.toUpperCase()}</dd></dl>${nb(s)}<a class="nbtn" href="pages/tulis.html?c=${encodeURIComponent(s.name)}">${id?'Tulis berita':'Write news'}</a><a class="nbtn" href="pages/negara.html?n=${Slug.of(s,D.states)}">${t.page}</a></div>`).join('')}
document.addEventListener('click',e=>{if(e.target.dataset.f){F=e.target.dataset.f;states()}});
let NF='all',NC='all',NP=6;
function news(){const t=T[L],id=L==='id',q=$('#nq').value.toLowerCase(),nc=$('#nc');
nc.innerHTML='';[['all',t.nall],...[...new Set(D.news.map(n=>n.country).filter(Boolean))].sort().map(c=>[c,c])].forEach(([v,x])=>{const o=document.createElement('option');o.value=v;o.textContent=x;nc.appendChild(o)});nc.value=NC;
$('#nf').innerHTML=['all',...Object.keys(t.ncats)].map(k=>`<button data-n="${k}" class="${k===NF?'on':''}">${k==='all'?(id?'SEMUA':'ALL'):t.ncats[k]}</button>`).join('');
const l=D.news.filter(n=>(NF==='all'||n.cats.includes(NF))&&(NC==='all'||n.country===NC)&&JSON.stringify(n).toLowerCase().includes(q));
$('#newslist').innerHTML=l.length?l.slice(0,NP).map(n=>{const body=n[L][1]||'',long=body.length>320||(body.match(/\n/g)||[]).length>5;return`<article class="news"><small>${esc([n.country,...n.cats.map(c=>t.ncats[c])].filter(Boolean).join(' · '))}${n.date?'<br>'+esc(n.date):''}</small><div><h4>${esc(n[L][0])}</h4><div class="nbody${long?' clamp':''}">${fmt(body)}</div>${long?`<button class="nmore" data-tg="1">${t.readmore}</button>`:''}${n.file?`<a class="btn" href="${esc(n.file)}" target="_blank" rel="noopener">${t.open}</a>`:''}${n.key?`<div class="cm" data-nk="${esc(n.key)}"><button class="nmore" data-cm="1">${L==='id'?'Komentar':'Comments'} (${n.cc||0})</button></div>`:''}</div></article>`}).join(''):`<p class="muted">${t.nnone}</p>`;
const m=$('#nm');m.hidden=l.length<=NP;m.textContent=`${t.more} (${l.length-NP})`}
document.addEventListener('click',e=>{const d=e.target.dataset;if(d.tg){const b=e.target,bd=b.previousElementSibling,o=bd.classList.toggle('clamp');b.textContent=o?T[L].readmore:T[L].readless}
if(e.target.matches&&e.target.matches('.car img,.garden img')){const z=document.createElement('div');z.className='lbx';z.innerHTML='<img src="'+e.target.src+'" alt="">';z.onclick=()=>z.remove();document.body.appendChild(z)}
if(d.n){NF=d.n;NP=6;news()}if(d.ci){NC=D.states[+d.ci].name;NF='all';NP=6;$('#nq').value='';news();$('#news').scrollIntoView({behavior:'smooth'})}});
$('#nc').onchange=e=>{NC=e.target.value;NP=6;news()};$('#nq').oninput=()=>{NP=6;news()};$('#nm').onclick=()=>{NP+=6;news()};
let AF='all';
function arch(){const q=$('#qa').value.toLowerCase(),t=T[L],id=L==='id';
$('#af').innerHTML=['all',...Object.keys(t.cats)].map(k=>`<button data-a="${k}" class="${k===AF?'on':''}">${k==='all'?(id?'SEMUA':'ALL'):t.cats[k]}</button>`).join('');
$('#arch').innerHTML=D.archive.filter(a=>(AF==='all'||a.cat===AF)&&JSON.stringify(a).toLowerCase().includes(q)).map(a=>`<li><small>${t.cats[a.cat]}${a.num?' · '+a.num:''}${a.date?' · '+a.date:''}</small><b>${a[L][0]}</b><p>${a[L][1]}</p>${a.text?`<button class="btn" data-read="${esc(a.file)}">${L==='id'?'BACA':'READ'}</button>`:`<a class="btn" href="${a.file}" target="_blank" rel="noopener">${t.open}</a>`}</li>`).join('')}
document.addEventListener('click',e=>{if(e.target.dataset.a){AF=e.target.dataset.a;arch()}if(e.target.dataset.read)readDoc(e.target.dataset.read)});
function readDoc(f){const a=D.archive.find(x=>x.file===f);if(!a||!a.text)return;const o=document.createElement('div');o.className='rd';o.setAttribute('role','dialog');o.setAttribute('aria-modal','true');o.setAttribute('data-lenis-prevent','');
o.innerHTML=`<div class="rd-box"><button class="rd-x" aria-label="${L==='id'?'TUTUP':'CLOSE'}">×</button><small>${esc(T[L].cats[a.cat])}${a.date?' · '+esc(a.date):''}</small><h3>${esc(a[L][0])}</h3><div class="rd-t">${esc(a.text[L==='id'?0:1])}</div></div>`;
const close=()=>{o.remove();document.removeEventListener('keydown',k)};const k=e=>{if(e.key==='Escape')close()};o.addEventListener('click',e=>{if(e.target===o||e.target.className==='rd-x')close()});document.addEventListener('keydown',k);document.body.appendChild(o);o.querySelector('.rd-x').focus()}
function cal(){const el=$('#cal');if(!(Huangdi.cfg)){Huangdi.load('').then(cal).catch(()=>{});return}
const n=Huangdi.now(),id=L==='id';el.style.display='block';el.innerHTML=`<div style="text-align:center"><div style="font:400 5rem/1 Cinzel;color:var(--gold)">${n.day}</div><div style="font:1.1rem Cinzel;letter-spacing:.15em">${Huangdi.cfg.months[n.month]} · ${id?'Tahun':'Year'} ${n.year.toLocaleString(id?'id-ID':'en-US')}</div><p class="muted">${String(n.h).padStart(2,'0')}:${String(n.mi).padStart(2,'0')}</p><a class="btn" href="pages/calendar.html">${id?'BUKA KALENDER HUANGDI':'OPEN HUANGDI CALENDAR'}</a></div>`}
setInterval(()=>{if(Huangdi.cfg&&T){cal();const y=Huangdi.now().year;if(y!==YR){YR=y;states()}}},20000);
let MAPCFG=null;
function drawMap(){if(!MAPCFG){fetch('assets/data/map.json').then(r=>r.json()).catch(()=>({image:'assets/images/federation-map.jpg',alt:'Federation map',edition:'',pins:{alnitak:['I',37.8,62.8],alnilam:['II',49.2,38],mintaka:['III',65.5,54.9]}})).then(m=>{MAPCFG=m;drawMap()});return}
const m=MAPCFG;
$('#galmap').innerHTML='<div class="mapw"><img src="'+esc(m.image)+'" alt="'+esc(m.alt)+'" loading="lazy">'+Object.entries(m.pins).map(([k,[n,x,y]])=>`<a class="pin" href="pages/${k}.html" style="left:${x}%;top:${y}%;--c:${COL[k]}"><b>${n}</b><span>${k.toUpperCase()}</span></a>`).join('')+'</div>'+(m.edition?'<p class="mapedition">'+esc(m.edition)+'</p>':'');
const im=$('#galmap img');if(im&&typeof Viewer!=='undefined')im.onclick=()=>Viewer.open([{src:m.image,title:m.alt,sub:m.edition||''}],0)}
document.querySelectorAll('.lang button').forEach(b=>b.onclick=()=>{L=b.dataset.l;render()});
$('#qs').oninput=states;$('#qa').oninput=arch;/* menu kiri: assets/js/navdrawer.js */
addEventListener('scroll',()=>$('#nav').classList.toggle('solid',scrollY>60));
const c=$('#stars'),x=c.getContext('2d');let S=[];function rs(){c.width=innerWidth;c.height=innerHeight;S=Array.from({length:180},()=>({x:Math.random()*c.width,y:Math.random()*c.height,r:Math.random()*1.3+.2,a:Math.random()}))}
rs();addEventListener('resize',rs);const rm=matchMedia('(prefers-reduced-motion:reduce)').matches;
(function f(t){x.clearRect(0,0,c.width,c.height);S.forEach(s=>{x.globalAlpha=.4+.6*Math.abs(Math.sin(rm?s.a*6:s.a*6+t/2000));x.fillStyle='#E5E9F0';x.beginPath();x.arc(s.x,s.y,s.r,0,7);x.fill()});if(!rm)requestAnimationFrame(f)})(0);

function gov(g){const b=(x,c='')=>`<div class="gb ${c}"><b>${x[0]}</b>${x[1]?`<small>${x[1]}</small>`:''}${x[2]?'<ul>'+x[2].map(i=>`<li>${i}</li>`).join('')+'</ul>':''}</div>`;
return `<div class="gx"><div class="gl">${g.l.map(x=>b(x)).join('')}</div><div class="gc">${g.c.map((x,i)=>b(x,i?'':'top')).join('')}</div><div class="gr">${g.r.map(x=>b(x)).join('')}</div></div>`}
const hv=document.querySelector('.hero video');if(hv&&(matchMedia('(max-width:800px)').matches||(navigator.connection&&navigator.connection.saveData))){hv.pause();hv.remove()}

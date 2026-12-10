const $=s=>document.querySelector(s),H=Huangdi,KEY='huangdi-events',pad=n=>String(n).padStart(2,'0');
const TX={en:{title:'Huangdi Calendar',sub:'Official calendar of the Requorion Imperial Federation',day:'Imperial Day',rc:'Requorion Time',real:'Real time (WIB)',mp:'Month',yp:'Year',dp:'Day',week:'Weekly',month:'Monthly',year:'Yearly',ev:'Imperial Events',up:'Upcoming events',none:'No events yet.',add:'Add event',t:'Title',n:'Note',types:['Celebration','Declaration','State agenda','Milestone'],y:'Year',m:'Month',d:'Day',del:'Delete',note:'In this system one Requorion month equals one Requorion week (6 days). Events are saved in this browser only; official events go in assets/data/events.json.',dd:'Day',home:'Home',yr:'Year'},
id:{title:'Kalender Huangdi',sub:'Kalender resmi Federasi Kekaisaran Requorion',day:'Hari Kekaisaran',rc:'Waktu Requorion',real:'Waktu nyata (WIB)',mp:'Bulan',yp:'Tahun',dp:'Hari',week:'Mingguan',month:'Bulanan',year:'Tahunan',ev:'Peristiwa Kekaisaran',up:'Peristiwa mendatang',none:'Belum ada peristiwa.',add:'Tambah peristiwa',t:'Judul',n:'Catatan',types:['Perayaan','Deklarasi','Agenda kenegaraan','Tonggak'],y:'Tahun',m:'Bulan',d:'Hari',del:'Hapus',note:'Dalam sistem ini satu bulan Requorion sama dengan satu minggu Requorion (6 hari). Peristiwa tersimpan di peramban ini saja; peristiwa resmi diisi di assets/data/events.json.',dd:'Hari',home:'Beranda',yr:'Tahun'}};
let L=localStorage.getItem('lang')||'id',V='week',last=-1,mine=[],off=[];
const fy=y=>y.toLocaleString(L==='id'?'id-ID':'en-US'),t=()=>TX[L],load=()=>{try{mine=JSON.parse(localStorage.getItem(KEY))||[]}catch(e){mine=[]}},all=()=>[...off,...mine];
const abs=e=>H.absOf(e.year,e.month,e.day);
async function init(){await H.load('../');try{off=(await(await fetch('../assets/data/events.json')).json()).events||[]}catch(e){}load();text();tick();setInterval(tick,150)}
function text(){const x=t();document.documentElement.lang=L;document.querySelectorAll('[data-i]').forEach(e=>e.textContent=x[e.dataset.i]);document.querySelectorAll('.lang button').forEach(b=>b.classList.toggle('on',b.dataset.l===L));
document.querySelectorAll('.tabs button').forEach(b=>{b.textContent=x[b.dataset.v];b.classList.toggle('on',b.dataset.v===V)});
$('#ty').innerHTML=x.types.map((n,i)=>`<option value="${i}">${n}</option>`).join('');$('#ft').placeholder=x.t;$('#fn').placeholder=x.n;$('#mo').innerHTML=H.cfg.months.map((n,i)=>`<option value="${i}">${n}</option>`).join('');
const n=H.now();$('#fy').value=n.year;$('#mo').value=n.month;$('#fd').value=n.day;last=-1;tick()}
function tick(){const n=H.now(),x=t();
$('#big').textContent=n.day;$('#mname').textContent=`${H.cfg.months[n.month]} · ${x.yr} ${fy(n.year)}`;
$('#rc').textContent=`${pad(n.h)}:${pad(n.mi)}:${pad(n.s)}`;$('#wib').textContent=H.fmt(new Date(),{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
[['dp',n.dayP],['mp',n.monthP],['yp',n.yearP]].forEach(([k,v])=>{$('#p_'+k).style.width=(v*100).toFixed(2)+'%';$('#l_'+k).textContent=`${x[k]} ${(v*100).toFixed(1)}%`});
if(n.abs!==last){last=n.abs;draw(n)}}
function evs(a){return all().filter(e=>abs(e)===a)}
function span(a){const s=H.startOf(a),e=H.startOf(a+1),f=d=>H.fmt(d,{hour:'2-digit',minute:'2-digit',hour12:false});return`${f(s)}–${f(e)}`}
function draw(n){const x=t(),base=n.abs-(n.abs%6),mb=n.abs-(n.abs%42);let h='';
if(V==='week'||V==='month')h=`<div class="g6">`+[...Array(6)].map((_,i)=>{const a=base+i,e=evs(a);return`<div class="cell ${a===n.abs?'now':''}"><b>${i+1}</b><small>${V==='week'?span(a)+' WIB':H.fmt(H.startOf(a),{day:'numeric',month:'short'})}</small>${V==='week'?e.map(v=>`<em>${v.title}</em>`).join(''):e.length?`<i>●${e.length}</i>`:''}</div>`}).join('')+'</div>';
else h=`<div class="g7">`+H.cfg.months.map((m,i)=>{const a=mb+i*6,c=a<=n.abs&&n.abs<a+6,cnt=[0,1,2,3,4,5].reduce((s,j)=>s+evs(a+j).length,0);return`<div class="cell ${c?'now':''}"><b>${m}</b><small>${H.fmt(H.startOf(a),{day:'numeric',month:'short',year:'numeric'})}</small>${cnt?`<i>●${cnt}</i>`:''}<div class="bar"><span style="width:${c?n.monthP*100:a<n.abs?100:0}%"></span></div></div>`}).join('')+'</div>';
$('#view').innerHTML=h;list(n)}
function list(n){const x=t(),u=all().filter(e=>abs(e)>=n.abs).sort((a,b)=>abs(a)-abs(b));
$('#evs').innerHTML=u.length?u.map(e=>`<li><small>${e.day} ${H.cfg.months[e.month]} ${fy(e.year)} · ${x.types[e.type]}</small><b>${e.title}</b>${e.note?`<p>${e.note}</p>`:''}${e.id?`<button data-d="${e.id}">${x.del}</button>`:''}</li>`).join(''):`<li class="muted">${x.none}</li>`}
document.addEventListener('click',e=>{const b=e.target;if(b.dataset.v){V=b.dataset.v;text()}if(b.dataset.l){L=b.dataset.l;localStorage.setItem('lang',L);text()}
if(b.dataset.d){mine=mine.filter(v=>v.id!==b.dataset.d);localStorage.setItem(KEY,JSON.stringify(mine));last=-1;tick()}});
$('#form').addEventListener('submit',e=>{e.preventDefault();const v=$('#ft').value.trim();if(!v)return;mine.push({id:'u'+Date.now(),title:v,note:$('#fn').value.trim(),type:+$('#ty').value,year:+$('#fy').value,month:+$('#mo').value,day:Math.min(6,Math.max(1,+$('#fd').value||1))});localStorage.setItem(KEY,JSON.stringify(mine));$('#ft').value=$('#fn').value='';last=-1;tick()});
const c=$('#stars'),g=c.getContext('2d');let S=[];function rs(){c.width=innerWidth;c.height=innerHeight;S=Array.from({length:150},()=>({x:Math.random()*c.width,y:Math.random()*c.height,r:Math.random()*1.2+.2,a:Math.random()}))}rs();addEventListener('resize',rs);
(function f(q){g.clearRect(0,0,c.width,c.height);S.forEach(s=>{g.globalAlpha=.4+.6*Math.abs(Math.sin(s.a*6+q/2500));g.fillStyle='#E5E9F0';g.beginPath();g.arc(s.x,s.y,s.r,0,7);g.fill()});requestAnimationFrame(f)})(0);
init();

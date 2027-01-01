(()=>{
const id=(localStorage.getItem('lang')||'id')==='id',p=(a,b)=>id?a:b,$=s=>document.querySelector(s),R=Math.random;
const cv=$('#cv'),g=cv.getContext('2d'),W=360,H=460,CX=180,CY=210,PR=26,RR=84;cv.width=W;cv.height=H;
const LC=50,SC=40,UP=[60,90],LD=[1.2,2,3],LR=[.6,.45,.32];
let S,best=+localStorage.getItem('orbit-best')||0,last=0,sel=-1,pz=false;
const pos=k=>{const a=-Math.PI/2+k*Math.PI/4;return[CX+RR*Math.cos(a),CY+RR*Math.sin(a)]};
function init(){S={hp:20,tael:150,wave:0,done:0,state:'idle',spawn:0,left:0,gap:1,m:[],bm:[],sl:Array(8).fill(null),over:false};sel=-1;ui()}
function startWave(){if(S.over||S.state==='run')return;if(S.wave===0)Reward.start('orbit');S.wave++;S.state='run';S.left=5+S.wave*3;S.spawn=0;S.gap=Math.max(.35,1-S.wave*.04);ui()}
function spawn(){const hv=S.wave>=3&&R()<.2;S.m.push({a:R()*6.283,d:300,hp:(2+S.wave*1.2)*(hv?3:1),mx:(2+S.wave*1.2)*(hv?3:1),r:hv?12:7,spd:Math.min(60,22+S.wave*1.6)*(hv?.7:1),dmg:hv?3:1,hv})}
const mp=m=>[CX+m.d*Math.cos(m.a),CY+m.d*Math.sin(m.a)];
function upd(dt){if(S.over||pz)return;
if(S.state==='run'){S.spawn-=dt;if(S.left>0&&S.spawn<=0){S.spawn=S.gap;S.left--;spawn()}}
const sh=[];S.sl.forEach((t,k)=>{if(t&&t.ty==='s')sh.push(pos(k))});
for(const m of S.m){const[x,y]=mp(m);let sl=1;for(const q of sh)if(Math.hypot(x-q[0],y-q[1])<70)sl=.45;m.d-=m.spd*sl*dt;if(m.d<=PR+m.r){S.hp-=m.dmg;m.dead=1}}
S.sl.forEach((t,k)=>{if(!t||t.ty!=='l')return;t.cd-=dt;if(t.cd>0)return;const[sx,sy]=pos(k);let b=null;for(const m of S.m){if(m.dead)continue;const[x,y]=mp(m);if(Math.hypot(x-sx,y-sy)<95&&(!b||m.d<b.d))b=m}
 if(b){const[x,y]=mp(b);b.hp-=LD[t.lv-1];S.bm.push({x1:sx,y1:sy,x2:x,y2:y,t:.1});t.cd=LR[t.lv-1];if(b.hp<=0){b.dead=1;S.tael+=b.hv?16:8}}});
S.m=S.m.filter(m=>!m.dead);S.bm.forEach(b=>b.t-=dt);S.bm=S.bm.filter(b=>b.t>0);
if(S.hp<=0){S.hp=0;S.over=true;if(S.done>best){best=S.done;localStorage.setItem('orbit-best',best)}$('#ovt').textContent=p(`Planet jatuh. Gelombang bertahan: ${S.done}. Terbaik: ${best}.`,`The planet has fallen. Waves survived: ${S.done}. Best: ${best}.`);$('#go').textContent=p('MAIN LAGI','PLAY AGAIN');$('#ov').hidden=false;ui();return}
if(S.state==='run'&&S.left===0&&!S.m.length){S.state='idle';S.done=S.wave;Reward.finish(S.done);S.tael+=20+S.wave*5;if(S.done>best){best=S.done;localStorage.setItem('orbit-best',best)}ui()}
$('#hp').textContent=Math.ceil(S.hp);$('#tl').textContent=Math.floor(S.tael)}
function drw(){g.fillStyle='#07111F';g.fillRect(0,0,W,H);
g.strokeStyle='rgba(198,164,92,.25)';g.lineWidth=1;g.beginPath();g.arc(CX,CY,RR,0,6.283);g.stroke();
const gr=g.createRadialGradient(CX-8,CY-8,4,CX,CY,PR);gr.addColorStop(0,'#6fa3de');gr.addColorStop(1,'#1d3b66');g.fillStyle=gr;g.beginPath();g.arc(CX,CY,PR,0,6.283);g.fill();g.strokeStyle='#C6A45C';g.stroke();
S.m.forEach(m=>{const[x,y]=mp(m);g.fillStyle=m.hv?'#6b4a3a':'#4b5368';g.strokeStyle='#8a93a6';g.beginPath();g.arc(x,y,m.r,0,6.283);g.fill();g.stroke();if(m.hv){g.fillStyle='#B3283A';g.fillRect(x-10,y-m.r-6,20*m.hp/m.mx,3)}});
S.bm.forEach(b=>{g.strokeStyle='#C6A45C';g.lineWidth=2;g.beginPath();g.moveTo(b.x1,b.y1);g.lineTo(b.x2,b.y2);g.stroke()});
S.sl.forEach((t,k)=>{const[x,y]=pos(k);if(k===sel){g.strokeStyle='rgba(229,233,240,.3)';g.beginPath();g.arc(x,y,t&&t.ty==='s'?70:95,0,6.283);g.stroke()}
 g.lineWidth=2;if(!t){g.strokeStyle=k===sel?'#E5E9F0':'rgba(198,164,92,.6)';g.setLineDash([3,3]);g.beginPath();g.arc(x,y,11,0,6.283);g.stroke();g.setLineDash([])}
 else if(t.ty==='l'){g.fillStyle='#101D32';g.strokeStyle='#C6A45C';g.beginPath();g.arc(x,y,11,0,6.283);g.fill();g.stroke();g.fillStyle='#C6A45C';g.font='700 11px Inter,sans-serif';g.textAlign='center';g.fillText(t.lv,x,y+4)}
 else{g.fillStyle='rgba(74,131,197,.35)';g.strokeStyle='#4A83C5';g.beginPath();g.arc(x,y,11,0,6.283);g.fill();g.stroke()}});
if(pz){g.fillStyle='rgba(7,17,31,.6)';g.fillRect(0,0,W,H);g.fillStyle='#C6A45C';g.font='600 20px Cinzel,serif';g.textAlign='center';g.fillText('PAUSE',CX,CY)}}
function loop(t){const dt=Math.min(.05,(t-last)/1000||0);last=t;if(!document.hidden)upd(dt);drw();requestAnimationFrame(loop)}
function btn(txt,cost,fn){const b=document.createElement('button');b.textContent=txt+(cost?` (${cost})`:'');b.disabled=S.over||(cost&&S.tael<cost);b.onclick=fn;$('#pn').appendChild(b)}
function ui(){const pn=$('#pn');pn.innerHTML='';$('#wv').textContent=S.wave;
const w=$('#wave');w.textContent=S.state==='run'?p('GELOMBANG BERJALAN…','WAVE IN PROGRESS…'):p(`MULAI GELOMBANG ${S.wave+1}`,`START WAVE ${S.wave+1}`);w.disabled=S.state==='run'||S.over;
if(sel<0){pn.textContent=p('Ketuk lingkaran putus-putus di orbit planet, lalu pilih menara di sini.','Tap a dashed circle on the planet’s orbit, then pick a turret here.');return}
const t=S.sl[sel];
if(!t){btn(p('Meriam Laser','Laser Cannon'),LC,()=>{if(S.tael>=LC){S.tael-=LC;S.sl[sel]={ty:'l',lv:1,cd:0,inv:LC};ui()}});btn(p('Pemancar Perisai','Shield Emitter'),SC,()=>{if(S.tael>=SC){S.tael-=SC;S.sl[sel]={ty:'s',lv:1,cd:0,inv:SC};ui()}})}
else{if(t.ty==='l'&&t.lv<3)btn(p('Tingkatkan','Upgrade'),UP[t.lv-1],()=>{const c=UP[t.lv-1];if(S.tael>=c){S.tael-=c;t.lv++;t.inv+=c;ui()}});btn(p('Jual','Sell')+` +${Math.floor(t.inv/2)}`,0,()=>{S.tael+=Math.floor(t.inv/2);S.sl[sel]=null;ui()})}}
cv.addEventListener('pointerdown',e=>{const r=cv.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*W,y=(e.clientY-r.top)/r.height*H;let k=-1;for(let i=0;i<8;i++){const[sx,sy]=pos(i);if(Math.hypot(x-sx,y-sy)<26)k=i}sel=k;ui()});
$('#wave').onclick=startWave;$('#pz').onclick=()=>{pz=!pz;$('#pz').textContent=pz?p('LANJUT','RESUME'):p('JEDA','PAUSE')};
$('#go').onclick=()=>{init();$('#ov').hidden=true};
document.querySelectorAll('[data-t]').forEach(e=>e.textContent=p(e.dataset.t.split('|')[0],e.dataset.t.split('|')[1]));
init();$('#ovt').textContent=p(`Cara main:\n1) Ketuk lingkaran putus-putus di sekitar planet.\n2) Pilih Meriam Laser atau Pemancar Perisai (tombol ada di atas layar).\n3) Tekan MULAI GELOMBANG.\nJangan biarkan meteor menabrak planet. Gelombang terbaik: ${best}.`,`How to play:\n1) Tap a dashed circle around the planet.\n2) Pick a Laser Cannon or Shield Emitter (buttons are above the screen).\n3) Press START WAVE.\nDon’t let meteors hit the planet. Best wave: ${best}.`);$('#go').textContent=p('MULAI','START');requestAnimationFrame(loop);
})();

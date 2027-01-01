(()=>{
const id=(localStorage.getItem('lang')||'id')==='id',p=(a,b)=>id?a:b,$=s=>document.querySelector(s),R=Math.random,cl=(v,a,b)=>Math.min(b,Math.max(a,v));
const cv=$('#cv'),g=cv.getContext('2d'),W=360,H=560;cv.width=W;cv.height=H;
const COL=['#C6A45C','#4A83C5','#B3283A'],NAME=['ALNITAK','ALNILAM','MINTAKA'];
let S,best=+localStorage.getItem('patrol-best')||0,over=true,last=0,K={},T=false;
function init(){S={x:W/2,y:H-80,tx:W/2,ty:H-80,life:3,score:0,kills:0,inv:0,las:0,sh:false,fire:0,sp:0,b:[],a:[],u:[],q:[],st:Array.from({length:70},()=>({x:R()*W,y:R()*H,s:R()*1.6+.3}))}}
function ast(){const k=R(),r=k<.5?12:k<.82?20:28;return{x:20+R()*(W-40),y:-30,r,hp:r===28?4:r===20?2:1,vx:(R()-.5)*40,vy:65+R()*55+Math.min(110,S.kills*1.4),rot:0,sp:(R()-.5)*3,sh:Array.from({length:9},()=>.78+R()*.3)}}
function boom(x,y,c){for(let i=0;i<10;i++)S.q.push({x,y,vx:(R()-.5)*180,vy:(R()-.5)*180,t:.5,c})}
function hit(){const s=S;if(s.inv>0)return;if(s.sh){s.sh=false;s.inv=1}else{s.life--;s.inv=1.6;boom(s.x,s.y,'#E5E9F0');if(s.life<=0)end()}}
function end(){over=true;Reward.finish(S.score);if(S.score>best){best=S.score;localStorage.setItem('patrol-best',best)}$('#ovt').textContent=p(`Misi selesai. Skor ${S.score}. Terbaik ${best}.`,`Mission over. Score ${S.score}. Best ${best}.`);$('#go').textContent=p('MAIN LAGI','PLAY AGAIN');$('#ov').hidden=false}
function upd(dt){const s=S,sp=260;
if(K.arrowleft||K.a)s.tx-=sp*dt;if(K.arrowright||K.d)s.tx+=sp*dt;if(K.arrowup||K.w)s.ty-=sp*dt;if(K.arrowdown||K.s)s.ty+=sp*dt;
s.tx=cl(s.tx,16,W-16);s.ty=cl(s.ty,H*.35,H-30);s.x+=(s.tx-s.x)*Math.min(1,dt*14);s.y+=(s.ty-s.y)*Math.min(1,dt*14);
s.inv=Math.max(0,s.inv-dt);s.las=Math.max(0,s.las-dt);
s.fire-=dt;if(s.fire<=0){s.fire=s.las>0?.2:.26;if(s.las>0)[-.18,0,.18].forEach(a=>s.b.push({x:s.x,y:s.y-14,vx:Math.sin(a)*520,vy:-Math.cos(a)*520}));else s.b.push({x:s.x,y:s.y-14,vx:0,vy:-540})}
s.sp-=dt;if(s.sp<=0){s.sp=Math.max(.32,1.05-s.kills*.012);s.a.push(ast())}
s.b.forEach(b=>{b.x+=b.vx*dt;b.y+=b.vy*dt});s.b=s.b.filter(b=>b.y>-20&&b.x>-20&&b.x<W+20);
for(const a of s.a){a.x+=a.vx*dt;a.y+=a.vy*dt;a.rot+=a.sp*dt;if(a.x<a.r||a.x>W-a.r)a.vx*=-1;
 for(const b of s.b){if(!b.d&&Math.hypot(a.x-b.x,a.y-b.y)<a.r+3){b.d=1;a.hp--;if(a.hp<=0){a.dead=1;s.kills++;s.score+=a.r===28?30:a.r===20?20:10;boom(a.x,a.y,COL[Math.floor(s.kills/25)%3]);if(R()<.14)s.u.push({x:a.x,y:a.y,t:R()<.5?'L':'S'})}}}
 if(!a.dead&&Math.hypot(a.x-s.x,a.y-s.y)<a.r+10){a.dead=1;boom(a.x,a.y,'#E5E9F0');hit();if(over)return}}
s.b=s.b.filter(b=>!b.d);s.a=s.a.filter(a=>!a.dead&&a.y<H+40);
s.u.forEach(u=>{u.y+=80*dt;if(Math.hypot(u.x-s.x,u.y-s.y)<24){u.d=1;if(u.t==='L')s.las+=7;else s.sh=true}});s.u=s.u.filter(u=>!u.d&&u.y<H+20);
s.q.forEach(q=>{q.x+=q.vx*dt;q.y+=q.vy*dt;q.t-=dt});s.q=s.q.filter(q=>q.t>0);
s.st.forEach(t=>{t.y+=t.s*40*dt;if(t.y>H){t.y=0;t.x=R()*W}})}
function drw(){const s=S,c=COL[Math.floor(s.kills/25)%3];g.fillStyle='#07111F';g.fillRect(0,0,W,H);
g.fillStyle='#E5E9F0';s.st.forEach(t=>{g.globalAlpha=.25+t.s/2.5;g.fillRect(t.x,t.y,t.s,t.s)});g.globalAlpha=1;
g.strokeStyle='#8a93a6';g.fillStyle='#1b2740';g.lineWidth=1.5;s.a.forEach(a=>{g.beginPath();a.sh.forEach((m,i)=>{const t=a.rot+i/9*6.283,x=a.x+Math.cos(t)*a.r*m,y=a.y+Math.sin(t)*a.r*m;i?g.lineTo(x,y):g.moveTo(x,y)});g.closePath();g.fill();g.stroke()});
g.strokeStyle=c;g.lineWidth=2.5;s.b.forEach(b=>{g.beginPath();g.moveTo(b.x,b.y);g.lineTo(b.x-b.vx*.02,b.y-b.vy*.02);g.stroke()});
s.u.forEach(u=>{g.strokeStyle=u.t==='L'?'#C6A45C':'#4A83C5';g.lineWidth=2;g.beginPath();g.arc(u.x,u.y,12,0,6.283);g.stroke();g.fillStyle=g.strokeStyle;g.font='700 12px Inter,sans-serif';g.textAlign='center';g.fillText(u.t,u.x,u.y+4)});
s.q.forEach(q=>{g.globalAlpha=q.t*2;g.fillStyle=q.c;g.fillRect(q.x,q.y,3,3)});g.globalAlpha=1;
if(!(s.inv>0&&Math.floor(s.inv*10)%2)){g.save();g.translate(s.x,s.y);g.beginPath();g.moveTo(0,-18);g.lineTo(11,12);g.lineTo(0,6);g.lineTo(-11,12);g.closePath();g.fillStyle='#101D32';g.fill();g.strokeStyle=c;g.lineWidth=2;g.stroke();g.restore()}
if(s.sh){g.strokeStyle='#4A83C5';g.lineWidth=2;g.beginPath();g.arc(s.x,s.y,24,0,6.283);g.stroke()}
g.textAlign='left';g.fillStyle='#E5E9F0';g.font='600 13px Cinzel,serif';g.fillText(`${p('SKOR','SCORE')} ${s.score}`,10,20);g.fillStyle=c;g.fillText(NAME[Math.floor(s.kills/25)%3],10,38);
g.textAlign='right';g.fillStyle='#E5E9F0';g.fillText('♥'.repeat(Math.max(0,s.life)),W-10,20);g.font='600 11px Inter,sans-serif';g.fillStyle='#C6A45C';g.fillText((s.las>0?`LASER ${s.las.toFixed(0)}s  `:'')+(s.sh?'SHIELD':''),W-10,38)}
function loop(t){const dt=Math.min(.05,(t-last)/1000||0);last=t;if(!over&&!document.hidden){upd(dt)}if(S)drw();requestAnimationFrame(loop)}
function mv(e){const r=cv.getBoundingClientRect();S.tx=(e.clientX-r.left)/r.width*W;S.ty=(e.clientY-r.top)/r.height*H-48}
cv.addEventListener('pointerdown',e=>{T=true;try{cv.setPointerCapture(e.pointerId)}catch(x){}if(S&&!over)mv(e)});cv.addEventListener('pointermove',e=>{if(T&&S&&!over)mv(e)});['pointerup','pointercancel'].forEach(v=>cv.addEventListener(v,()=>T=false));
addEventListener('keydown',e=>{K[e.key.length===1?e.key.toLowerCase():e.key.toLowerCase()]=1;if(e.key.startsWith('Arrow'))e.preventDefault()});addEventListener('keyup',e=>{K[e.key.toLowerCase()]=0});
$('#go').onclick=()=>{Reward.start('patrol');init();over=false;$('#ov').hidden=true};
document.querySelectorAll('[data-t]').forEach(e=>e.textContent=p(e.dataset.t.split('|')[0],e.dataset.t.split('|')[1]));
init();$('#ovt').textContent=p(`Geser jari untuk menggerakkan pesawat. Tembakan otomatis. Ambil L (laser) dan S (perisai). Terbaik ${best}.`,`Drag to move your ship. It fires automatically. Pick up L (laser) and S (shield). Best ${best}.`);$('#go').textContent=p('MULAI','START');requestAnimationFrame(loop);
})();

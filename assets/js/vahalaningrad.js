(()=>{
const L=localStorage.getItem('lang')||'id',id=L==='id',$=s=>document.querySelector(s),R=Math.random,cl=(v,a,b)=>Math.min(b,Math.max(a,v)),p=(a,b)=>id?a:b;
const cv=$('#cv'),g=cv.getContext('2d'),W=360,H=560;cv.width=W;cv.height=H;
let TX,S=null,best=+localStorage.getItem('vahala-best')||0,state='story',last=0,K={},T=false,pg=0,tm=null;
fetch('../assets/data/scorius.json').then(r=>r.json()).then(j=>{TX=j[L];show()}).catch(()=>{$('#ovt').textContent='Serve via a web server / GitHub Pages'});
function typeIn(t){const el=$('#ovt');clearInterval(tm);el._f=t;let i=0;el.textContent='';tm=setInterval(()=>{el.textContent=t.slice(0,++i);if(i>=t.length){clearInterval(tm);tm=null}},22)}
function show(){state='story';const q=TX.intro[pg];$('#ov').hidden=false;$('#ovi').hidden=!q.flag;$('#ovw').textContent=q.who||'';typeIn(q.text);$('#go').textContent=pg<TX.intro.length-1?TX.next:TX.start;$('#sk').hidden=false;$('#sk').textContent=TX.skip}
$('#ovt').onclick=()=>{if(tm){clearInterval(tm);tm=null;$('#ovt').textContent=$('#ovt')._f}};
$('#go').onclick=()=>{if(!TX)return;if(state==='story'&&pg<TX.intro.length-1){pg++;show()}else start()};$('#sk').onclick=()=>{if(TX)start()};
const star=()=>Array.from({length:70},()=>({x:R()*W,y:R()*H,s:R()*1.6+.3}));
function start(){Reward.start('vahala');clearInterval(tm);state='play';$('#ov').hidden=true;S={x:W/2,y:H-90,tx:W/2,ty:H-90,ships:1,w:1,lives:3,sh:false,inv:0,fire:0,score:0,pf:0,pl:0,wave:0,wk:0,sp:0,sp2:0,msg:'',mt:0,sats:false,b:[],e:[],eb:[],u:[],q:[],boss:null,endT:0,st:star(),moons:Array.from({length:7},(_,i)=>({x:R()*W,y:H-30-R()*70,r:i?2+R()*3:7,v:6+R()*10}))};nextWave()}
function nextWave(){S.wave++;S.wk=0;S.sp=0;S.sp2=0;S.fg=0;S.msg=TX.waves[S.wave-1];S.mt=2.6;
 if(S.wave===2){S.sp=4;S.fm={x:W/2,y:-70,t:0,shot:1.6,dive:4};S.fmSp=true;for(let r=0;r<3;r++)for(let c=0;c<6;c++)S.e.push(E({k:'s',fm:true,row:r,col:c,ox:(c-2.5)*28,oy:r*22,x:W/2,y:-70,r:10,hp:2,pts:25,sh:false}))}
 if(S.wave===3){S.sats=true;for(let i=0;i<5;i++)S.e.push(E({k:'t',x:42+i*69,y:-20,ty:60+(i%2)*34,vy:70,r:18,hp:16,pts:60,cd:1+R()*1.5}))}
 if(S.wave===4)S.boss={x:W/2,y:-80,hp:600,max:600,r:44,cd:1.5,rc:3,mc:3,sp:0,sc:5,sup:10,a:0,dir:1,t:0}}
const E=o=>Object.assign({x:0,y:-30,vx:0,vy:60,r:10,hp:1,t:0,cd:2,k:'a',pts:10,ph:R()*6},o);
function ast(){const k=R(),r=k<.5?12:k<.82?20:28;return E({k:'a',x:20+R()*(W-40),r,hp:r===28?4:r===20?2:1,vx:(R()-.5)*40,vy:60+R()*50,pts:r===28?30:r===20?20:10,rot:0,spin:(R()-.5)*3,sh:Array.from({length:9},()=>.78+R()*.3)})}
const mine=(x,y)=>E({k:'m',x,y,r:10,hp:2,vy:42,vx:(R()-.5)*20,pts:15});
const wing=(x,y,sh)=>E({k:'s',x,x0:x,y,r:11,hp:2,vy:70,amp:20+R()*20,pts:25,sh,cd:1+R()*2});
const frig=()=>E({k:'f',x:60+R()*(W-120),y:-30,r:18,hp:8,vy:38,vx:(R()<.5?-1:1)*40,pts:60,cd:1.5});
function boom(x,y,c,n=10){for(let i=0;i<n;i++)S.q.push({x,y,vx:(R()-.5)*190,vy:(R()-.5)*190,t:.5,c})}
const ships=()=>{const s=S,o=s.ships===1?[[0,0]]:s.ships===2?[[-15,6],[15,6]]:[[-28,10],[0,-4],[28,10]];return o.map(([dx,dy])=>({x:s.x+dx,y:s.y+dy}))};
function hit(){const s=S;if(s.inv>0||state!=='play')return;if(s.sh){s.sh=false;s.inv=1;return}
 if(s.ships>1){s.ships--;s.inv=1.2;boom(s.x,s.y,'#E5E9F0')}else{s.lives--;s.w=Math.max(1,s.w-1);s.inv=1.6;boom(s.x,s.y,'#E5E9F0',16);if(s.lives<=0)end(false)}}
function drop(x,y){const s=S;s.pf++;s.pl++;const r=R();let t=null;
 if(s.ships<3&&(s.pf>=10||r<.05)){t='F';s.pf=0}else if(s.w<3&&(s.pl>=14||r<.12)){t='L';s.pl=0}else if(r<.16)t='S';if(t)s.u.push({x,y,t})}
function kill(e){S.score+=e.pts;boom(e.x,e.y,e.k==='m'?'#ff9a3c':'#5ad7ff');if(e.k!=='m')S.wk++;if(e.k==='t')S.sats=true;drop(e.x,e.y)}
function ebul(x,y,tx,ty,v){const a=Math.atan2(ty-y,tx-x);S.eb.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v})}
function spread(x,y,v,n,sp){const s=S,a0=Math.atan2(ship0().y-y,ship0().x-x);for(let i=0;i<n;i++){const a=a0+(i-(n-1)/2)*sp;s.eb.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v})}}
const ship0=()=>({x:S.x,y:S.y});
function end(win){if(win)Reward.finish(1);state='end';if(S.score>best){best=S.score;localStorage.setItem('vahala-best',best)}$('#ovi').hidden=true;$('#ovw').textContent='';$('#sk').hidden=true;$('#ov').hidden=false;
 $('#ovt').textContent=`${win?TX.win:TX.lose}\n\n${TX.score}: ${S.score} · ${TX.best}: ${best}\n\n${TX.disc}`;$('#ovt')._f=$('#ovt').textContent;$('#go').textContent=TX.again}
function upd(dt){const s=S;
 if(K.arrowleft||K.a)s.tx-=260*dt;if(K.arrowright||K.d)s.tx+=260*dt;if(K.arrowup||K.w)s.ty-=260*dt;if(K.arrowdown||K.s)s.ty+=260*dt;
 s.tx=cl(s.tx,40,W-40);s.ty=cl(s.ty,H*.4,H-30);s.x+=(s.tx-s.x)*Math.min(1,dt*14);s.y+=(s.ty-s.y)*Math.min(1,dt*14);
 s.inv=Math.max(0,s.inv-dt);s.mt=Math.max(0,s.mt-dt);
 s.fire-=dt;if(s.fire<=0){s.fire=[.26,.22,.18][s.w-1];ships().forEach(sh=>{if(s.w===1)s.b.push({x:sh.x,y:sh.y-14,vx:0,vy:-540,pi:0,h:[]});else[-.14,0,.14].forEach(a=>s.b.push({x:sh.x,y:sh.y-14,vx:Math.sin(a)*540,vy:-Math.cos(a)*540,pi:s.w>=3?2:0,h:[]}))})}
 // spawns
 if(!s.boss){s.sp-=dt;if(s.sp<=0){if(s.wave===1){s.sp=.9;const r=R();s.e.push(r<.6?ast():r<.8?mine(20+R()*(W-40),-20):wing(40+R()*(W-80),-20,false))}
  else if(s.wave===2){s.sp=6;if(s.fg<2){s.fg++;s.e.push(frig())}}
  else if(s.wave===3){s.sp=4.5;s.e.push(wing(40+R()*(W-80),-20,true))}}}
 // wave progress
 if(s.mt<=0&&!s.boss){if(s.wave===1&&s.wk>=20||s.wave===2&&s.fg>=2&&!s.e.some(e=>e.k==='s'||e.k==='f')||s.wave===3&&s.sats&&!s.e.some(e=>e.k==='t')&&s.wk>=5)nextWave()}
 // bolts
 s.b.forEach(b=>{b.x+=b.vx*dt;b.y+=b.vy*dt});
 for(const e of s.e){e.t+=dt;
  if(e.k==='a'){e.x+=e.vx*dt;e.y+=e.vy*dt;e.rot+=e.spin*dt;if(e.x<e.r||e.x>W-e.r)e.vx*=-1}
  else if(e.k==='m'){e.x+=e.vx*dt;e.y+=e.vy*dt}
  else if(e.k==='s'&&e.fm){e.x=s.fm.x+e.ox;e.y=s.fm.y+e.oy}
  else if(e.k==='s'&&e.dive){e.x+=e.vx*dt;e.y+=e.vy*dt}
  else if(e.k==='s'){e.y+=e.vy*dt;e.x=e.x0+Math.sin(e.t*2+e.ph)*e.amp;if(e.sh&&e.y>20&&e.y<H-120){e.cd-=dt;if(e.cd<=0){e.cd=2.6+R()*1.5;s.eb.push({x:e.x,y:e.y+8,vx:0,vy:150})}}}
  else if(e.k==='f'){if(e.y<110)e.y+=e.vy*dt;else{e.x+=e.vx*dt;if(e.x<40||e.x>W-40)e.vx*=-1;e.cd-=dt;if(e.cd<=0){e.cd=2.2;spread(e.x,e.y+10,130,3,.25)}}}
  else if(e.k==='t'){if(e.y<e.ty)e.y+=e.vy*dt;else{e.cd-=dt;if(e.cd<=0){e.cd=1.6;ebul(e.x,e.y,s.x+(R()-.5)*30,s.y,140)}}}
  for(const b of s.b){if(e.hp>0&&!b.d&&!b.h.includes(e)&&Math.hypot(e.x-b.x,e.y-b.y)<e.r+3){e.hp--;b.h.push(e);if(b.pi>0)b.pi--;else b.d=1;if(e.hp<=0){e.dead=1;kill(e)}}}
  if(!e.dead&&state==='play')for(const sh of ships())if(Math.hypot(e.x-sh.x,e.y-sh.y)<e.r+8){if(e.k!=='t'){e.dead=1;boom(e.x,e.y,'#E5E9F0')}hit();break}}
 // formation (3 tight rows) launches attacks at the ship
 if(s.fm){const f=s.fm;f.t+=dt;if(f.y<125)f.y+=45*dt;f.x=W/2+Math.sin(f.t*.7)*70;const al=s.e.filter(e=>e.fm&&!e.dead);
  if(!al.length)s.fm=null;else{f.shot-=dt;if(f.shot<=0){f.shot=1;const cols={};al.forEach(u=>{if(!cols[u.col]||u.row>cols[u.col].row)cols[u.col]=u});const fr=Object.values(cols),u=fr[Math.floor(R()*fr.length)];ebul(u.x,u.y+8,s.x,s.y,165)}
   f.dive-=dt;if(f.dive<=0){f.dive=3.4;const u=al[Math.floor(R()*al.length)],a=Math.atan2(s.y-u.y,s.x-u.x);u.fm=false;u.dive=true;u.vx=Math.cos(a)*220;u.vy=Math.sin(a)*220}}}
 // boss
 const B=s.boss;if(B&&!B.dead){B.t+=dt;if(B.y<90)B.y+=60*dt;else{const r=B.hp/B.max,ph=r>.75?1:r>.5?2:r>.25?3:4;B.x+=B.dir*[0,45,60,75,100][ph]*dt;if(B.x<64||B.x>W-64)B.dir*=-1;
  B.cd-=dt;if(B.cd<=0){B.cd=[0,1.4,1.3,1.1,.8][ph];spread(B.x,B.y+30,[0,150,155,165,180][ph],[0,5,5,7,7][ph],.24)}
  if(ph>=2){B.rc-=dt;if(B.rc<=0){B.rc=ph===4?2.4:3.4;for(let i=0;i<14;i++){const a=i/14*6.283+B.t;s.eb.push({x:B.x,y:B.y+10,vx:Math.cos(a)*110,vy:Math.sin(a)*110})}}
   B.mc-=dt;if(B.mc<=0){B.mc=4;s.e.push(mine(B.x,B.y+34))}}
  if(ph>=3){B.sp-=dt;if(B.sp<=0){B.sp=.16;B.a+=.55;s.eb.push({x:B.x,y:B.y+20,vx:Math.cos(B.a)*120,vy:Math.abs(Math.sin(B.a))*120+40})}
   B.sc-=dt;if(B.sc<=0){B.sc=6;s.e.push(wing(B.x-30,B.y+30,true),wing(B.x+30,B.y+30,true))}}
  B.sup-=dt;if(B.sup<=0){B.sup=14;s.u.push({x:30+R()*(W-60),y:-10,t:s.ships<3?'F':s.w<3?'L':'S'})}}
  if(B.y>=80)for(const b of s.b){if(!b.d&&Math.abs(b.x-B.x)<B.r&&Math.abs(b.y-B.y)<B.r*.7){B.hp--;s.score+=2;if(b.pi>0&&!b.h.includes(B)){b.pi--;b.h.push(B)}else b.d=1;if(B.hp<=0){B.dead=1;s.score+=500;s.endT=1.6;boom(B.x,B.y,'#5ad7ff',50);boom(B.x,B.y,'#ffd66b',30);break}}}}
 if(s.endT>0){s.endT-=dt;if(s.endT<=0)end(true)}
 // enemy bullets
 s.eb.forEach(b=>{b.x+=b.vx*dt;b.y+=b.vy*dt});
 if(state==='play')for(const b of s.eb)for(const sh of ships())if(Math.hypot(b.x-sh.x,b.y-sh.y)<10){b.d=1;hit();break}
 s.b=s.b.filter(b=>!b.d&&b.y>-20&&b.x>-20&&b.x<W+20);s.e=s.e.filter(e=>!e.dead&&e.y<H+40);s.eb=s.eb.filter(b=>!b.d&&b.y<H+10&&b.y>-10&&b.x>-10&&b.x<W+10);
 // items
 s.u.forEach(u=>{u.y+=80*dt;for(const sh of ships())if(Math.hypot(u.x-sh.x,u.y-sh.y)<22){u.d=1;if(u.t==='F')s.ships=Math.min(3,s.ships+1);else if(u.t==='L')s.w=Math.min(3,s.w+1);else s.sh=true;s.score+=10;break}});s.u=s.u.filter(u=>!u.d&&u.y<H+20);
 s.q.forEach(q=>{q.x+=q.vx*dt;q.y+=q.vy*dt;q.t-=dt});s.q=s.q.filter(q=>q.t>0);s.st.forEach(t=>{t.y+=t.s*40*dt;if(t.y>H){t.y=0;t.x=R()*W}});s.moons.forEach(m=>{m.x-=m.v*dt;if(m.x<-10)m.x=W+10})}
function poly(pts){g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath()}
function drw(){const s=S;g.fillStyle='#050b15';g.fillRect(0,0,W,H);g.fillStyle='#E5E9F0';s.st.forEach(t=>{g.globalAlpha=.25+t.s/2.5;g.fillRect(t.x,t.y,t.s,t.s)});g.globalAlpha=1;
 const gr=g.createRadialGradient(110,H+120,40,110,H+260,340);gr.addColorStop(0,'#27456e');gr.addColorStop(1,'#0a1526');g.fillStyle=gr;g.beginPath();g.arc(110,H+260,330,0,6.283);g.fill();
 s.moons.forEach((m,i)=>{g.fillStyle=i?'#8aa4c4':'#ffcf8a';g.beginPath();g.arc(m.x,m.y,m.r,0,6.283);g.fill()});
 s.e.forEach(e=>{g.save();g.translate(e.x,e.y);g.lineWidth=1.6;
  if(e.k==='a'){g.strokeStyle='#8a93a6';g.fillStyle='#1b2740';g.beginPath();e.sh.forEach((m,i)=>{const t=e.rot+i/9*6.283,x=Math.cos(t)*e.r*m,y=Math.sin(t)*e.r*m;i?g.lineTo(x,y):g.moveTo(x,y)});g.closePath();g.fill();g.stroke()}
  else if(e.k==='m'){const pu=1+Math.sin(e.t*6)*.15;g.strokeStyle='#ff9a3c';g.fillStyle='#1a0f08';g.beginPath();g.arc(0,0,7*pu,0,6.283);g.fill();g.stroke();for(let i=0;i<8;i++){const a=i*.785;g.beginPath();g.moveTo(Math.cos(a)*7*pu,Math.sin(a)*7*pu);g.lineTo(Math.cos(a)*12*pu,Math.sin(a)*12*pu);g.stroke()}}
  else if(e.k==='s'){g.strokeStyle='#5ad7ff';g.fillStyle='#0b1626';poly([[0,11],[8,-7],[0,-3],[-8,-7]]);g.fill();g.stroke();g.beginPath();g.moveTo(8,-7);g.quadraticCurveTo(14,0,9,8);g.moveTo(-8,-7);g.quadraticCurveTo(-14,0,-9,8);g.moveTo(0,-3);g.quadraticCurveTo(5,-13,0,-16);g.stroke()}
  else if(e.k==='f'){g.strokeStyle='#4a8fd0';g.fillStyle='#0b1626';poly([[0,20],[14,8],[18,-10],[0,-16],[-18,-10],[-14,8]]);g.fill();g.stroke();g.beginPath();g.moveTo(0,-16);g.quadraticCurveTo(12,-30,0,-30);g.stroke()}
  else if(e.k==='t'){g.strokeStyle='#5ad7ff';g.fillStyle='#0b1626';g.beginPath();g.arc(0,0,e.r-4,0,6.283);g.fill();g.stroke();g.beginPath();g.arc(0,0,e.r,0,6.283);g.stroke();g.fillStyle='#5ad7ff';g.beginPath();g.arc(0,0,4,0,6.283);g.fill();g.fillStyle='#B3283A';g.fillRect(-12,e.r+3,24*Math.max(0,e.hp)/16,3)}
  g.restore()});
 const B=s.boss;if(B&&!B.dead){g.save();g.translate(B.x,B.y);g.lineWidth=2;g.strokeStyle='#5ad7ff';g.fillStyle='#0d1a2e';poly([[-46,-8],[-30,-26],[30,-26],[46,-8],[32,26],[0,36],[-32,26]]);g.fill();g.stroke();
  g.beginPath();g.moveTo(-46,-8);g.quadraticCurveTo(-60,-34,-48,-44);g.moveTo(46,-8);g.quadraticCurveTo(60,-34,48,-44);g.stroke();g.beginPath();g.ellipse(0,0,24,11,0,0,6.283);g.stroke();g.fillStyle='#5ad7ff';g.beginPath();g.arc(0,0,5,0,6.283);g.fill();g.restore();
  g.fillStyle='#2a0f14';g.fillRect(38,43,W-76,10);g.fillStyle='#B3283A';g.fillRect(40,45,(W-80)*Math.max(0,B.hp)/B.max,6);g.strokeStyle='#E5E9F0';g.lineWidth=1;g.strokeRect(38.5,43.5,W-77,9);g.fillStyle='#E5E9F0';g.font='600 10px Cinzel,serif';g.textAlign='center';g.fillText(TX.boss,W/2,40)}
 g.fillStyle='#ffd66b';g.strokeStyle='#ffd66b';g.lineWidth=2.5;s.b.forEach(b=>{g.beginPath();g.moveTo(b.x,b.y);g.lineTo(b.x-b.vx*.02,b.y-b.vy*.02);g.stroke()});
 g.fillStyle='#5ad7ff';s.eb.forEach(b=>{g.beginPath();g.arc(b.x,b.y,3.5,0,6.283);g.fill()});
 s.u.forEach(u=>{const c=u.t==='F'?'#C6A45C':u.t==='L'?'#ffd66b':'#4A83C5';g.strokeStyle=c;g.fillStyle=c;g.lineWidth=2;g.beginPath();g.arc(u.x,u.y,12,0,6.283);g.stroke();g.font='700 12px Inter,sans-serif';g.textAlign='center';g.fillText(u.t,u.x,u.y+4)});
 s.q.forEach(q=>{g.globalAlpha=q.t*2;g.fillStyle=q.c;g.fillRect(q.x,q.y,3,3)});g.globalAlpha=1;
 if(!(s.inv>0&&Math.floor(s.inv*10)%2))ships().forEach((sh,i)=>{g.save();g.translate(sh.x,sh.y);const k=s.ships>1&&i!==(s.ships===3?1:-1)?.8:1;g.scale(k,k);g.beginPath();g.moveTo(0,-18);g.lineTo(11,12);g.lineTo(0,6);g.lineTo(-11,12);g.closePath();g.fillStyle='#101D32';g.fill();g.strokeStyle='#C6A45C';g.lineWidth=2;g.stroke();g.restore()});
 if(s.sh){g.strokeStyle='#4A83C5';g.lineWidth=2;g.beginPath();g.arc(s.x,s.y,s.ships>1?38:24,0,6.283);g.stroke()}
 g.textAlign='left';g.fillStyle='#E5E9F0';g.font='600 12px Cinzel,serif';g.fillText(`${TX.score} ${s.score}`,10,18);g.fillStyle='#C6A45C';g.font='600 10px Inter,sans-serif';g.fillText(`${TX.fleet} ${s.ships}/3 · ${TX.laser} Lv${s.w}${s.wave===3?` · ${TX.sat} ${s.e.filter(e=>e.k==='t').length}`:''}`,10,32);
 g.textAlign='right';g.fillStyle='#E5E9F0';g.font='600 12px Inter,sans-serif';g.fillText('♥'.repeat(Math.max(0,s.lives)),W-10,18);
 if(s.mt>0){g.globalAlpha=Math.min(1,s.mt);g.textAlign='center';g.fillStyle='#E5E9F0';g.font='600 15px Cinzel,serif';g.fillText(s.msg,W/2,H*.3);g.globalAlpha=1}}
function loop(t){const dt=Math.min(.05,(t-last)/1000||0);last=t;if(S&&state==='play'&&!document.hidden)upd(dt);if(S)drw();requestAnimationFrame(loop)}
function mv(e){const r=cv.getBoundingClientRect();S.tx=(e.clientX-r.left)/r.width*W;S.ty=(e.clientY-r.top)/r.height*H-48}
cv.addEventListener('pointerdown',e=>{T=true;try{cv.setPointerCapture(e.pointerId)}catch(x){}if(S&&state==='play')mv(e)});cv.addEventListener('pointermove',e=>{if(T&&S&&state==='play')mv(e)});['pointerup','pointercancel'].forEach(v=>cv.addEventListener(v,()=>T=false));
addEventListener('keydown',e=>{K[e.key.toLowerCase()]=1;if(e.key.startsWith('Arrow'))e.preventDefault()});addEventListener('keyup',e=>{K[e.key.toLowerCase()]=0});
document.querySelectorAll('[data-t]').forEach(e=>e.textContent=p(e.dataset.t.split('|')[0],e.dataset.t.split('|')[1]));
requestAnimationFrame(loop);
if(typeof __TEST!=='undefined')__TEST({get S(){return S},get state(){return state},start,upd,nextWave,drw});
})();

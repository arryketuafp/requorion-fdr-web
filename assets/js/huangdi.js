/* Huangdi Calendar core. 1 day=4h, 1 month=6 days=24h, 1 year=7 months=42 days=7 real days. */
const Huangdi={cfg:null,DAY:4*36e5,MONTH:24*36e5,YEAR:168*36e5,
async load(base=''){const r=await fetch(base+'assets/data/calendar-config.json');this.cfg=await r.json();this.epoch=new Date(this.cfg.epoch).getTime();const w=new Intl.DateTimeFormat('en-US',{timeZone:this.cfg.timezone,weekday:'long',hour:'numeric',hour12:false}).formatToParts(new Date(this.epoch));const wd=w.find(p=>p.type==='weekday').value,hr=+w.find(p=>p.type==='hour').value%24;if(wd!==(this.cfg.yearStartsOn||'Thursday')||hr!==0)console.warn('Huangdi epoch must be '+(this.cfg.yearStartsOn||'Thursday')+' 00:00 WIB; got '+wd+' '+hr+':00');return this},
mod(a,n){return((a%n)+n)%n},
now(date=new Date()){const ms=date.getTime()-this.epoch,d=Math.floor(ms/this.DAY),m=this.mod,sec=m(ms,this.DAY)/this.DAY*86400;
return{abs:d,year:this.cfg.startYear+Math.floor(d/42),month:Math.floor(m(d,42)/6),day:m(d,6)+1,dayP:m(ms,this.DAY)/this.DAY,monthP:m(ms,this.MONTH)/this.MONTH,yearP:m(ms,this.YEAR)/this.YEAR,
h:Math.floor(sec/3600),mi:Math.floor(sec%3600/60),s:Math.floor(sec%60)}},
absOf(y,mo,d){return(y-this.cfg.startYear)*42+mo*6+(d-1)},
startOf(abs){return new Date(this.epoch+abs*this.DAY)},
fmt(date,o){return new Intl.DateTimeFormat('id-ID',{timeZone:this.cfg.timezone,...o}).format(date)}};

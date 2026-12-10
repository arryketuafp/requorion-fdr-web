/* Shared helpers: country slugs (stable page links) and safe text formatting. */
const Slug={base:n=>n.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/ß/g,'ss').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'negara',
of(s,list){const b=this.base(s.name);return list.filter(x=>this.base(x.name)===b).length>1?b+'-'+s.div:b},
find(slug,list){return list.find(s=>this.of(s,list)===slug)}};
const esc=x=>String(x??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fmt=x=>esc(x).replace(/\*([^*\n]+)\*/g,'<strong>$1</strong>').replace(/`([^`\n]+)`/g,'<code>$1</code>').replace(/\n/g,'<br>');

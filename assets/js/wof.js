/* Wall of Fame: poster Federasi dan poster negara anggota. Data: assets/data/posters.json (dibuat oleh tools/posters_to_json.py). */
const L = localStorage.getItem('lang') === 'en' ? 'en' : 'id', $ = s => document.querySelector(s);
const X = L === 'id' ? { t: 'WALL OF FAME', s: 'Poster Federasi dan poster negara anggota Kekaisaran.', all: 'Semua', fed: 'Federasi', mem: 'Negara Anggota', q: 'Cari judul atau negara…', none: 'Belum ada poster yang cocok.', cnt: n => n + ' poster', back: 'KEMBALI', go: 'Halaman negara' }
  : { t: 'WALL OF FAME', s: 'Federation posters and member state posters of the Empire.', all: 'All', fed: 'Federation', mem: 'Member States', q: 'Search title or country…', none: 'No matching posters yet.', cnt: n => n + ' posters', back: 'BACK', go: 'Country page' };
$('#ttl').textContent = X.t; $('#sub').textContent = X.s; $('#back').textContent = X.back; document.title = X.t + ' — Requorion';
Promise.all([fetch('../assets/data/posters.json').then(r => r.json()), Rfas.siteData('../assets/data/data.json')]).then(([P, D]) => {
  const byId = new Map(D.states.map(s => [s.id, s]));
  const url = s => (s.charAt(0) === '/' ? s : '../' + s);
  const posters = (P.posters || []).concat(D.media || []).map(p => {
    const st = p.country ? byId.get(p.country) : null;
    return { ...p, st, cname: st ? st.name : (p.countryName || ''), title_: (p.title && (p.title[L] || p.title.id)) || '', cap_: (p.caption && (p.caption[L] || p.caption.id)) || '' };
  });
  let f = { type: '', q: '' };
  $('#wof').innerHTML = `<div class="wf-bar"><div class="chips">${[['', X.all], ['federation', X.fed], ['member', X.mem]].map(([k, l]) => `<button data-t="${k}" class="${k === '' ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>
    <input id="wq" type="search" placeholder="${esc(X.q)}" aria-label="${esc(X.q)}"><span id="wc" class="muted"></span></div><div id="wg" class="wg"></div>`;
  function draw() {
    const q = f.q.toLowerCase();
    const l = posters.filter(p => (!f.type || p.type === f.type) && (!q || (p.title_ + ' ' + p.cname).toLowerCase().includes(q)));
    $('#wc').textContent = X.cnt(l.length);
    $('#wg').innerHTML = l.length ? l.map((p, i) => `<figure class="pst"><button data-i="${i}" aria-label="${esc(p.title_)}"><img src="${esc(url(p.thumb || p.src))}" alt="${esc(p.title_)}" loading="lazy"></button>
      <figcaption><b>${esc(p.title_)}</b><small>${esc([p.cname, p.year].filter(Boolean).join(' · ') || (p.type === 'federation' ? X.fed : ''))}</small></figcaption></figure>`).join('') : `<p class="muted">${esc(X.none)}</p>`;
    $('#wg').onclick = e => {
      const b = e.target.closest('button[data-i]'); if (!b) return;
      Viewer.open(l.map(p => ({ src: url(p.src), title: p.title_, sub: [p.cname, p.year, p.cap_].filter(Boolean).join(' · ') })), Number(b.dataset.i));
    };
  }
  document.querySelector('.chips').onclick = e => { const b = e.target.closest('button'); if (!b) return; f.type = b.dataset.t; document.querySelectorAll('.chips button').forEach(x => x.classList.toggle('on', x === b)); draw(); };
  $('#wq').oninput = e => { f.q = e.target.value.trim(); draw(); };
  draw();
}).catch(() => { $('#wof').textContent = 'Serve via a web server / GitHub Pages'; });

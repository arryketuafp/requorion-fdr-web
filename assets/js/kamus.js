/* Kamus Requorion: cari, saring per huruf dan kategori. Data: assets/data/kamus.json (dibuat oleh tools/csv_to_kamus.py dari Kamus_Requorion.csv). */
const L = localStorage.getItem('lang') === 'en' ? 'en' : 'id', $ = s => document.querySelector(s);
const X = L === 'id' ? { t: 'KAMUS REQUORION', s: 'Istilah, gelar, kalender, dan ekonomi Kekaisaran.', q: 'Cari istilah atau arti…', all: 'Semua', cnt: n => n + ' istilah', none: 'Tidak ada istilah yang cocok.', ex: 'Contoh', note: 'Catatan', back: 'KEMBALI',
    cats: { pemerintahan: 'Pemerintahan', divisi: 'Divisi', kalender: 'Kalender', ekonomi: 'Ekonomi', umum: 'Umum' } }
  : { t: 'REQUORION DICTIONARY', s: 'Terms, titles, calendar and economy of the Empire.', q: 'Search a term or meaning…', all: 'All', cnt: n => n + ' terms', none: 'No matching terms.', ex: 'Example', note: 'Note', back: 'BACK',
    cats: { pemerintahan: 'Government', divisi: 'Divisions', kalender: 'Calendar', ekonomi: 'Economy', umum: 'General' } };
$('#ttl').textContent = X.t; $('#sub').textContent = X.s; $('#back').textContent = X.back; document.title = X.t;
const letter = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').charAt(0).toUpperCase();
const slug = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
fetch('../assets/data/kamus.json').then(r => r.json()).then(K => {
  const E = (K.entries || []).slice().sort((a, b) => a.term.localeCompare(b.term, 'id'));
  const cats = [...new Set(E.map(e => e.cat))], letters = [...new Set(E.map(e => letter(e.term)))].sort();
  let f = { q: '', c: '', l: '' };
  $('#kms').innerHTML = `<div class="wf-bar"><div class="chips" id="kc"><button data-c="" class="on">${esc(X.all)}</button>${cats.map(c => `<button data-c="${esc(c)}">${esc(X.cats[c] || c)}</button>`).join('')}</div></div>
    <input id="kq" type="search" class="kq" placeholder="${esc(X.q)}" aria-label="${esc(X.q)}"><div class="az" id="kz"><button data-l="" class="on">A–Z</button>${letters.map(l => `<button data-l="${esc(l)}">${esc(l)}</button>`).join('')}</div>
    <p id="kn" class="muted"></p><div id="kl" class="kl"></div>`;
  function draw() {
    const q = f.q.toLowerCase();
    const l = E.filter(e => (!f.c || e.cat === f.c) && (!f.l || letter(e.term) === f.l) && (!q || (e.term + ' ' + e.id + ' ' + e.en).toLowerCase().includes(q)));
    $('#kn').textContent = X.cnt(l.length);
    $('#kl').innerHTML = l.length ? l.map(e => {
      const mean = (L === 'en' && e.en) ? e.en : e.id, ex = (L === 'en' && e.ex_en) ? e.ex_en : e.ex_id;
      return `<article class="kd" id="${esc(slug(e.term))}"><header><h4>${esc(e.term)}</h4>${e.pron ? `<span class="pron">/${esc(e.pron)}/</span>` : ''}${e.type ? `<span class="tag">${esc(e.type)}</span>` : ''}<span class="tag c">${esc(X.cats[e.cat] || e.cat)}</span></header>
        <p>${esc(mean)}</p>${ex ? `<p class="ex"><b>${esc(X.ex)}:</b> ${esc(ex)}</p>` : ''}${e.note ? `<p class="muted"><b>${esc(X.note)}:</b> ${esc(e.note)}</p>` : ''}</article>`;
    }).join('') : `<p class="muted">${esc(X.none)}</p>`;
  }
  $('#kc').onclick = e => { const b = e.target.closest('button'); if (!b) return; f.c = b.dataset.c; document.querySelectorAll('#kc button').forEach(x => x.classList.toggle('on', x === b)); draw(); };
  $('#kz').onclick = e => { const b = e.target.closest('button'); if (!b) return; f.l = b.dataset.l; document.querySelectorAll('#kz button').forEach(x => x.classList.toggle('on', x === b)); draw(); };
  $('#kq').oninput = e => { f.q = e.target.value.trim(); draw(); };
  draw();
  const h = decodeURIComponent(location.hash.slice(1));
  if (h) { const el = document.getElementById(h); if (el) { el.classList.add('hit'); el.scrollIntoView({ block: 'center' }); } }
}).catch(() => { $('#kms').textContent = 'Serve via a web server / GitHub Pages'; });

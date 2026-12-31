/* peta galaktik: tiap negara satu bintang (posisi tetap dari ID), warna per divisi */
Rfas.siteData('../assets/data/data.json').then(D => {
  const C = { alnitak: '#f2d27a', alnilam: '#8cc4ff', mintaka: '#ff8a8a' }, W = 1000, H = 500;
  const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
  const hash = s => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  const P = D.states.map(s => { const h = hash(s.id || s.name); return { s, x: 40 + h % 920, y: 40 + (h >>> 12) % 420 }; });
  let g = '';
  for (let x = 100; x < W; x += 100) g += `<path d="M${x} 0V${H}"/>`;
  for (let y = 100; y < H; y += 100) g += `<path d="M0 ${y}H${W}"/>`;
  const lines = Object.keys(C).map(d => `<polyline stroke="${C[d]}" points="${P.filter(p => p.s.div === d).sort((a, b) => a.x - b.x).map(p => p.x + ',' + p.y).join(' ')}"/>`).join('');
  const stars = P.map(p => `<g tabindex="0" data-n="${esc(p.s.name)}"><circle cx="${p.x}" cy="${p.y}" r="14" fill="transparent"/><circle cx="${p.x}" cy="${p.y}" r="5" fill="${C[p.s.div] || '#fff'}"/><title>${esc(p.s.name)}</title></g>`).join('');
  const box = document.createElement('figure'); box.className = 'galaxy';
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Peta galaktik Federasi"><g class="grid">${g}</g><g class="links">${lines}</g>${stars}</svg><figcaption>Ketuk bintang untuk melihat nama negara.</figcaption>`;
  const show = e => { const t = e.target.closest('[data-n]'); if (t) box.querySelector('figcaption').textContent = t.dataset.n; };
  box.addEventListener('click', show); box.addEventListener('focusin', show);
  document.getElementById('eco').before(box);
});

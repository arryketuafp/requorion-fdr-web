/* Grafik live: gerak tampilan di sekitar nilai resmi. Dihitung dari jam, jadi sama di semua perangkat. */
const Live = (() => {
  const h = n => { const x = Math.sin(n * 127.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
  const noise = (x, s) => { const i = Math.floor(x), f = x - i, a = h(i + s), b = h(i + 1 + s); return a + (b - a) * f * f * (3 - 2 * f); };
  const val = (key, base, t) => { const s = [...key].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 99991, 7);
    return base * Math.exp(.008 * (.6 * noise(t / 3600000, s) + .3 * noise(t / 300000, s + 1) + .1 * noise(t / 10000, s + 2))); };
  const f = n => n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  /* get() -> { key, at(t): nilai resmi pada waktu t } */
  function mount(el, get, tick) {
    let tf = 60000;
    el.innerHTML = '<div style="display:flex;gap:6px;margin:8px 0">' + [['1m', 60000], ['5m', 300000], ['1j', 3600000]].map(([n, v]) => `<button type="button" data-tf="${v}" style="flex:1;padding:6px;border-radius:8px;border:1px solid #26375a;background:#101b30;color:#eef2fb;cursor:pointer">${n}</button>`).join('') + '</div><canvas style="width:100%;height:280px;display:block"></canvas><small style="opacity:.6"><b style="color:#4fd6a0">● LIVE</b> · gerak tampilan; transaksi memakai harga resmi</small>';
    const cv = el.querySelector('canvas');
    const draw = () => {
      const s = get(), now = Date.now(), N = 45, w = cv.clientWidth, H = 280, r = devicePixelRatio || 1, g = cv.getContext && cv.getContext('2d');
      const p = t => val(s.key, s.at(t), t), start = Math.floor(now / tf) * tf - (N - 1) * tf;
      const d = Array.from({ length: N }, (_, i) => { const a = start + i * tf, v = Array.from({ length: 9 }, (_, j) => p(Math.min(now, a + j * tf / 8))); return { o: v[0], c: v[8], h: Math.max(...v), l: Math.min(...v) }; });
      if (tick) tick(p(now), s.at(now));
      if (!g) return;
      cv.width = w * r; cv.height = H * r; g.scale(r, r); g.font = '11px sans-serif';
      const lo = Math.min(...d.map(x => x.l)), span = Math.max(...d.map(x => x.h)) - lo || 1, y = v => H - 10 - (v - lo) / span * (H - 20), W = w - 60, bw = W / N;
      for (let i = 0; i <= 4; i++) { const v = lo + span * i / 4; g.fillStyle = '#26375a'; g.fillRect(0, y(v), W, 1); g.fillStyle = '#8d9bb8'; g.fillText(f(v), W + 4, y(v) + 4); }
      d.forEach((x, i) => { g.fillStyle = x.c >= x.o ? '#4fd6a0' : '#ff6b7d'; g.fillRect(i * bw + bw / 2, y(x.h), 1, y(x.l) - y(x.h)); g.fillRect(i * bw + bw * .15, y(Math.max(x.o, x.c)), bw * .7, Math.max(1, Math.abs(y(x.o) - y(x.c)))); });
      const c = d[N - 1].c; g.fillStyle = '#e5c16c'; for (let i = 0; i < W; i += 7) g.fillRect(i, y(c), 3, 1); g.fillRect(W, y(c) - 8, 60, 16); g.fillStyle = '#101010'; g.fillText(f(c), W + 4, y(c) + 4);
    };
    el.onclick = e => { const b = e.target.closest('[data-tf]'); if (b) { tf = +b.dataset.tf; draw(); } };
    draw(); clearInterval(el._t); el._t = setInterval(draw, 1000);
  }
  return { mount, val };
})();

/* Penampil gambar layar penuh (poster, peta): zoom 100–300%, geser, panah kiri/kanan, Esc. */
const Viewer = (() => {
  let ov, img, cap, zl, items = [], i = 0, z = 1, last = null;
  const Z = [1, 1.5, 2, 3];
  function build() {
    ov = document.createElement('div'); ov.className = 'vw'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('data-lenis-prevent', ''); ov.hidden = true;
    ov.innerHTML = '<button class="vw-x" aria-label="Close">×</button><button class="vw-n prev" aria-label="Previous">‹</button><button class="vw-n next" aria-label="Next">›</button>' +
      '<div class="vw-stage"><img alt=""></div><div class="vw-bar"><div class="vw-cap"></div><div class="vw-z"><button data-z="-" aria-label="Zoom out">−</button><span>100%</span><button data-z="+" aria-label="Zoom in">+</button></div></div>';
    document.body.appendChild(ov);
    img = ov.querySelector('img'); cap = ov.querySelector('.vw-cap'); zl = ov.querySelector('.vw-z span');
    ov.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (e.target === ov || e.target.classList.contains('vw-stage')) return close();
      if (!b) return;
      if (b.classList.contains('vw-x')) close();
      else if (b.classList.contains('prev')) go(-1);
      else if (b.classList.contains('next')) go(1);
      else if (b.dataset.z) zoom(b.dataset.z === '+' ? 1 : -1);
    });
    document.addEventListener('keydown', e => {
      if (ov.hidden) return;
      if (e.key === 'Escape') close(); else if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1);
      else if (e.key === '+' || e.key === '=') zoom(1); else if (e.key === '-') zoom(-1);
    });
  }
  function show() {
    const it = items[i]; z = 1; apply();
    img.src = it.src; img.alt = it.title || '';
    cap.innerHTML = '<b></b><small></small>'; cap.firstChild.textContent = it.title || ''; cap.lastChild.textContent = it.sub || '';
    ov.querySelector('.prev').hidden = ov.querySelector('.next').hidden = items.length < 2;
    ov.querySelector('.vw-stage').scrollTo(0, 0);
  }
  function apply() { img.style.width = z > 1 ? z * 100 + '%' : ''; img.classList.toggle('zoomed', z > 1); zl.textContent = Math.round(z * 100) + '%'; }
  function zoom(d) { z = Z[Math.min(Z.length - 1, Math.max(0, Z.indexOf(z) + d))]; apply(); }
  function go(d) { i = (i + d + items.length) % items.length; show(); }
  function open(list, index) {
    if (!ov) build();
    items = list; i = index || 0; last = document.activeElement; ov.hidden = false; document.documentElement.classList.add('vw-open');
    if (window.__lenis) window.__lenis.stop();
    show(); ov.querySelector('.vw-x').focus();
  }
  function close() {
    ov.hidden = true; document.documentElement.classList.remove('vw-open');
    if (window.__lenis) window.__lenis.start();
    if (last && last.focus) last.focus({ preventScroll: true });
  }
  return { open, close };
})();

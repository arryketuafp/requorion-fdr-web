/* Efek situs Requorion: Lenis (scroll halus) · Motion (animasi masuk + hover kartu) · Lottie (loop pelan di section).
   Semua pustaka di-host sendiri di assets/vendor. Bila gagal dimuat atau pengguna memilih "kurangi gerakan",
   situs tetap tampil normal tanpa efek. */
(function () {
  'use strict';
  var SRC = document.currentScript && document.currentScript.src;
  if (!SRC) return;
  var ASSETS = new URL('../', SRC).href;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;

  function load(file) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = ASSETS + 'vendor/' + file; s.async = true; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }

  /* ---------- Lenis: scroll halus ---------- */
  function initLenis() {
    if (typeof Lenis === 'undefined') return;
    var lenis = new Lenis({
      duration: 1.1, smoothWheel: true, allowNestedScroll: true,
      easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
      anchors: { offset: -64 }
    });
    function raf(t) { lenis.raf(t); requestAnimationFrame(raf); }
    requestAnimationFrame(raf);
    window.__lenis = lenis;
    // wadah yang punya scroll sendiri (chat Heraldis, pembaca arsip) tidak ikut dihaluskan
    var keep = '#hx-m, #hx-s, .rd-box, textarea, select';
    function mark(root) { (root.querySelectorAll ? root.querySelectorAll(keep) : []).forEach(function (n) { n.setAttribute('data-lenis-prevent', ''); }); }
    mark(document);
    new MutationObserver(function (ml) { ml.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) { if (n.matches && n.matches(keep)) n.setAttribute('data-lenis-prevent', ''); mark(n); } }); }); })
      .observe(document.body, { childList: true, subtree: true });
  }

  /* ---------- Motion: animasi masuk + hover ---------- */
  var CARDS = '.card, .news, .div, .eco-sum > div, .eco-row, .eco-card, #arch li, .eco-hist li, .adm-stat, .adm-panel, .sat-box, #calendar #cal, .pst, .kd';
  var HOVER = '.card, .div, .eco-row, .eco-sum > div, .adm-stat, #arch li';
  function initMotion() {
    var M = window.Motion;
    if (!M || !M.animate || !M.inView) return;
    var pending = [], raf = 0;
    function flush() {
      raf = 0;
      pending.splice(0).forEach(function (el, i) {
        var done = function () { el.style.opacity = ''; el.style.transform = ''; };
        try {
          M.animate(el, { opacity: [0, 1], transform: ['translateY(22px)', 'translateY(0px)'] },
            { duration: .65, delay: Math.min(i, 8) * .05, ease: [.22, 1, .36, 1] }).finished.then(done, done);
        } catch (e) { done(); }
      });
    }
    function reveal(el) {
      if (el.__fx) return;
      el.__fx = 1;
      el.style.opacity = '0';
      var stop;
      try {
        stop = M.inView(el, function () { if (stop) stop(); pending.push(el); if (!raf) raf = requestAnimationFrame(flush); }, { amount: 'some' });
      } catch (err) { el.style.opacity = ''; return; }   // tanpa IntersectionObserver: tampilkan saja tanpa animasi
      if (M.hover && el.matches(HOVER)) {
        M.hover(el, function () {
          M.animate(el, { y: -5, scale: 1.012 }, { duration: .25, ease: 'easeOut' });
          return function () { M.animate(el, { y: 0, scale: 1 }, { duration: .35, ease: 'easeOut' }); };
        });
      }
    }
    function scan(root) {
      if (root.nodeType !== 1) return;
      if (root.matches && root.matches(CARDS)) reveal(root);
      if (root.querySelectorAll) root.querySelectorAll(CARDS).forEach(reveal);
    }
    scan(document.body);
    new MutationObserver(function (ml) { ml.forEach(function (m) { m.addedNodes.forEach(scan); }); })
      .observe(document.body, { childList: true, subtree: true });

    // sorotan kaca yang mengikuti kursor
    var glow = null;
    document.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'touch') return;
      var el = e.target.closest && e.target.closest('.card, .eco-sum > div, .eco-figs, .eco-health, .eco-ind, #eco-list, .rd-box, .adm-stat, .adm-panel, .adm-login, .sat-box, #arch li');
      if (!el) return;
      glow = { el: el, x: e.clientX, y: e.clientY };
      if (glow.raf) return; glow.raf = requestAnimationFrame(function () {
        var r = glow.el.getBoundingClientRect();
        glow.el.style.setProperty('--mx', (glow.x - r.left) + 'px'); glow.el.style.setProperty('--my', (glow.y - r.top) + 'px'); glow = null;
      });
    }, { passive: true });
  }

  /* ---------- Lottie: loop pelan di section ---------- */
  var LOT = { satisfaction: ['pulse', 'l'], calendar: ['orbit', 'r'], overview: ['orbit', 'r'], government: ['pulse', 'l'], map: ['orbit', 'l'], states: ['pulse', 'r'],
              news: ['orbit', 'r'], games: ['pulse', 'l'], archive: ['orbit', 'l'], join: ['pulse', 'r'] };
  var cache = {};
  function lotData(n) { return cache[n] || (cache[n] = fetch(ASSETS + 'lottie/' + n + '.json').then(function (r) { return r.json(); })); }
  function initLottie() {
    if (typeof lottie === 'undefined' || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var box = e.target;
        if (e.isIntersecting && !box.__anim) {
          box.__anim = 'loading';
          lotData(box.dataset.lottie).then(function (data) {
            box.__anim = lottie.loadAnimation({ container: box, renderer: 'svg', loop: true, autoplay: true, animationData: data,
              rendererSettings: { preserveAspectRatio: 'xMidYMid meet', progressiveLoad: true } });
            box.__anim.setSpeed(.4);
            if (box.__off) box.__anim.pause();
          }).catch(function () { box.remove(); });
        }
        box.__off = !e.isIntersecting;
        if (box.__anim && box.__anim !== 'loading') (e.isIntersecting ? box.__anim.play() : box.__anim.pause());
      });
    }, { rootMargin: '200px' });
    function scan() {
      Object.keys(LOT).forEach(function (id) {
        var sec = document.getElementById(id);
        if (!sec || sec.querySelector(':scope > .lot')) return;
        var d = document.createElement('div');
        d.className = 'lot ' + LOT[id][1]; d.dataset.lottie = LOT[id][0]; d.setAttribute('aria-hidden', 'true');
        sec.classList.add('has-lot'); sec.appendChild(d); d.__w = 1; io.observe(d);
      });
      document.querySelectorAll('.lot[data-lottie]').forEach(function (d) { if (!d.__w) { d.__w = 1; io.observe(d); } });  // .lot yang sudah ada di halaman (mis. login admin)
    }
    window.fxScan = scan; scan();
  }

  load('lenis.min.js').then(initLenis, function () {});
  load('motion.js').then(initMotion, function () {});
  load('lottie_light.min.js').then(initLottie, function () {});
})();

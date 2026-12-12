/* Navbar kiri: tombol tiga garis membuka panel menu dari kiri. Esc / klik latar / pilih menu = menutup. */
(function () {
  'use strict';
  var b = document.getElementById('burger'), dr = document.getElementById('drawer'), bg = document.getElementById('dr-bg'), menu = document.getElementById('menu');
  if (!b || !dr || !bg || !menu) return;
  function isOpen() { return dr.classList.contains('open'); }
  function set(open) {
    dr.classList.toggle('open', open); bg.classList.toggle('open', open);
    b.setAttribute('aria-expanded', open ? 'true' : 'false'); dr.setAttribute('aria-hidden', open ? 'false' : 'true');
    document.documentElement.classList.toggle('dr-open', open);
    if (window.__lenis) { if (open) window.__lenis.stop(); else window.__lenis.start(); }
    if (open) { var a = menu.querySelector('a.on') || menu.querySelector('a'); if (a) setTimeout(function () { a.focus({ preventScroll: true }); }, 380); }
    else if (dr.contains(document.activeElement)) b.focus({ preventScroll: true });
  }
  b.addEventListener('click', function () { set(!isOpen()); });
  bg.addEventListener('click', function () { set(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpen()) set(false); });
  menu.addEventListener('click', function (e) { if (e.target.closest('a')) set(false); });

  // tandai bagian yang sedang dibaca (menu dirender ulang saat ganti bahasa, jadi dicari tiap kali)
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (en) {
        if (!en.isIntersecting) return;
        var id = '#' + en.target.id;
        menu.querySelectorAll('a').forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === id); });
      });
    }, { rootMargin: '-40% 0px -55% 0px' });
    document.querySelectorAll('main > section[id]').forEach(function (s) { io.observe(s); });
  }
})();

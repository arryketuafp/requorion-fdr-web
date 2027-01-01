/* Ruang redaksi anggota: tambah berita dan baca riwayat. Tidak ada tombol hapus. */
(() => {
  const $ = s => document.querySelector(s), say = t => { $('#msg').textContent = t; };
  const ERR = { CODE_INVALID: 'Kode salah atau sudah dicabut.', TOO_MANY_REQUESTS: 'Terlalu banyak percobaan. Tunggu 15 menit.', DAILY_LIMIT: 'Batas 10 berita per hari sudah tercapai.', DUPLICATE: 'Berita ini sudah pernah diterbitkan.', TITLE_REQUIRED: 'Judul wajib diisi.', BODY_REQUIRED: 'Isi berita wajib diisi.' };
  const rpc = async (fn, body) => {
    const r = await fetch('/api/rpc/' + fn, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error((j && j.message) || 'SERVER_ERROR');
    return j;
  };
  let code = sessionStorage.getItem('rqn') || '';
  async function load() {
    const d = await rpc('rfas_member_news', { code });
    sessionStorage.setItem('rqn', code);
    $('#login').hidden = true; $('#desk').hidden = false; $('#who').textContent = 'Menulis sebagai ' + d.name;
    const keep = $('#country').value || new URLSearchParams(location.search).get('c') || '';
    $('#country').innerHTML = '<option value="">Tanpa negara</option>' + d.countries.map(c => `<option>${esc(c)}</option>`).join('');
    $('#country').value = keep;
    $('#list').innerHTML = d.news.map(n => `<article><small>${esc([n.country, n.date_label, n.author].filter(Boolean).join(' · '))}</small><h4>${esc(n.title_id)}</h4><details><summary>Baca</summary><p class="body">${esc(n.body_id)}</p></details></article>`).join('') || '<p class="muted">Belum ada berita.</p>';
  }
  const fail = e => say(ERR[e.message] || 'Gagal. Coba lagi.');
  $('#login').onsubmit = ev => { ev.preventDefault(); code = $('#code').value.trim(); say('Memeriksa…'); load().then(() => say(''), fail); };
  $('#add').onsubmit = async ev => {
    ev.preventDefault();
    const btn = ev.target.querySelector('button'); btn.disabled = true;
    try {
      await rpc('rfas_member_news_add', { code, title: $('#title').value, cat: $('#cat').value, country: $('#country').value, body: $('#body').value });
      $('#title').value = ''; $('#body').value = ''; say('Berita sudah terbit.'); await load();
    } catch (e) { fail(e); }
    btn.disabled = false;
  };
  $('#out').onclick = () => { sessionStorage.removeItem('rqn'); location.reload(); };
  if (code) load().catch(fail);
})();

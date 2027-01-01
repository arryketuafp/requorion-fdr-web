/* Hadiah mini game. Jumlah dan batas ditentukan server; halaman ini hanya melapor mulai dan selesai. */
const Reward = (() => {
  const en = localStorage.getItem('lang') === 'en', p = (a, b) => en ? b : a;
  const MSG = {
    INVALID_COUNTRY: p('ID Negara tidak terdaftar.', 'Unknown Country ID.'),
    TREASURY_NOT_INIT: p('Kas negara belum diatur admin.', 'Your treasury has not been set up by an admin.'),
    REWARD_LIMIT: p('Batas hadiah game ini untuk tahun RP sekarang sudah habis.', 'Reward limit for this game is used up this RP year.'),
    TOO_FAST: p('Selesai terlalu cepat, hadiah tidak diberikan.', 'Finished too fast, no reward.'),
    REWARD_OFF: p('Hadiah game ini sedang dimatikan.', 'Rewards are off for this game.')
  };
  const rpc = async (fn, body) => {
    const r = await fetch('/api/rpc/' + fn, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => null);
    if (!r.ok) throw new Error((j && j.message) || 'SERVER_ERROR');
    return j;
  };
  const box = document.createElement('div');
  box.style.cssText = 'margin:.5rem auto;max-width:360px;text-align:center;font-size:.85rem';
  box.innerHTML = `<label>${p('ID Negara untuk hadiah', 'Country ID for rewards')} <input id="rw-id" placeholder="RQ-XXX-0000" maxlength="11" style="width:9.5rem;padding:.35rem;text-transform:uppercase"></label><p id="rw-msg" role="status" style="margin:.4rem 0"></p>`;
  const main = document.querySelector('main'), h = main.querySelector('h3');
  if (h) h.after(box); else main.prepend(box);
  const input = box.querySelector('#rw-id'), say = t => { box.querySelector('#rw-msg').textContent = t; };
  input.value = localStorage.getItem('rw-country') || '';
  input.addEventListener('keydown', ev => ev.stopPropagation()); // agar huruf WASD tidak menggerakkan pesawat
  let run = null;
  return {
    start(game) {
      const country = input.value.trim().toUpperCase();
      input.blur();
      if (!country) { run = null; say(p('Tanpa ID, permainan tetap bisa dimainkan tanpa hadiah.', 'Without an ID you can still play, with no reward.')); return; }
      localStorage.setItem('rw-country', country);
      run = rpc('rfas_game_start', { country, game }).then(r => {
        say(p(`Hadiah ${r.config.reward} Tael Emas`, `Reward ${r.config.reward} Gold Tael`) + (game === 'vahala' ? p(' bila menang.', ' if you win.') : p(` bila mencapai ${r.config.target}.`, ` at ${r.config.target}.`)));
        return r;
      }).catch(e => { say(MSG[e.message] || p('Hadiah tidak tersedia saat ini.', 'Rewards are unavailable right now.')); return null; });
    },
    async finish(score) {
      const cur = run; if (!cur) return;
      const r = await cur; if (!r || run !== cur || score < r.config.target) return;
      run = null;
      try {
        const d = await rpc('rfas_game_finish', { run: r.run, score });
        say(p(`+${d.reward} Tael Emas masuk kas. Saldo: ${d.balance.toLocaleString('id-ID')}.`, `+${d.reward} Gold Tael added. Balance: ${d.balance.toLocaleString('en-US')}.`));
      } catch (e) { say(MSG[e.message] || p('Hadiah gagal dikirim.', 'Reward could not be sent.')); }
    }
  };
})();

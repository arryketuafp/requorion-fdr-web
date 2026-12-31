/* Federal Economic Engine v1.0 (GUIDE.md). Persen dalam percentage points; uang dibulatkan ke 0,01 TE. */
(function (root) {
  const num = v => { if (typeof v !== 'number' || !isFinite(v)) throw new Error('INPUT_INVALID'); return v; };
  const sum = (w, v) => Object.keys(w).reduce((t, k) => t + w[k] * num(v[k]), 0);
  const money = v => Math.round((v + Number.EPSILON) * 100) / 100;
  const out = (value, lo, hi) => ({ value, review: value < lo - 1e-9 || value > hi + 1e-9 }); // di luar batas: ditandai, tidak dipotong
  const stock = f => out(sum({ F: .35, I: .25, S: .15, T: .15, P: .10 }, f), -15, 15);
  function index(prev, list) {
    if (Math.abs(list.reduce((t, c) => t + num(c.w), 0) - 100) > .001) throw new Error('WEIGHT_NOT_100');
    const r = list.reduce((t, c) => t + c.w * num(c.r), 0) / 100;
    return { ...out(r, -10, 10), index: money(num(prev) * (1 + r / 100)) };
  }
  const base = (R, E, Q, kQ = 1) => .35 * num(R) + .25 * num(E) - .40 * num(kQ) * num(Q);
  function tael(M, aGold = 0, aSilver = 0) {
    const gold = num(M) + num(aGold), silver = M + num(aSilver);
    return { gold, silver, ...out(.7 * gold + .3 * silver, -5, 5) };
  }
  function fx(prev, T, K) {
    const L = -num(K) * num(T), v = num(prev) * (1 + T / 100) / (1 + L / 100);
    if (!(prev > 0 && v > 0 && isFinite(v))) throw new Error('FX_INVALID');
    return { local: L, fx: v };
  }
  const RATINGS = [[90, 'AAA', 2], [80, 'AA', 3], [70, 'A', 4], [60, 'BBB', 5], [50, 'BB', 7], [40, 'B', 9]];
  function credit(c) {
    const score = sum({ income: .35, stability: .25, history: .20, industry: .10, fiscal: .10 }, c);
    const r = RATINGS.find(x => score + 1e-9 >= x[0]);
    return { score, rating: r ? r[1] : null, rate: r ? r[2] : null };
  }
  function loan(P, rate, n, income) {
    if (!(num(P) > 0 && num(rate) >= 0 && Number.isInteger(n) && n > 0)) throw new Error('LOAN_INVALID');
    const annual = money(P / n + P * rate / 100), total = money(P + P * rate / 100 * n);
    return { annual, total, max: money(.4 * num(income) / (1 / n + rate / 100)), allowed: annual <= .4 * income + .005 };
  }
  /* bayar satu tahun RP; tahun yang sama tidak diproses dua kali, kas tidak minus */
  function pay(l, year, cash) {
    if (l.paidYears.includes(year) || l.outstanding <= 0) return { loan: l, cash, paid: 0 };
    const due = Math.min(l.outstanding, money(l.annual + l.arrears)), paid = money(Math.min(due, Math.max(0, cash)));
    const arrears = money(due - paid), outstanding = money(l.outstanding - paid);
    return { paid, cash: money(cash - paid), loan: { ...l, arrears, outstanding, paidYears: [...l.paidYears, year], status: outstanding <= 0 ? 'Repaid' : arrears > 0 ? 'Overdue' : 'Active' } };
  }
  const api = { stock, index, base, tael, fx, credit, loan, pay };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Engine = api;
})(this);

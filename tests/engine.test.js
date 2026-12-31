const a = require('assert'), E = require('../assets/js/engine.js'), near = (x, y) => a.ok(Math.abs(x - y) < 1e-4, x + ' != ' + y);
const i = E.index(1000, [{ w: 40, r: 5 }, { w: 35, r: 2 }, { w: 25, r: -1 }]); near(i.value, 2.45); near(i.index, 1024.5);
near(E.base(4, 3, 2), 1.35); near(E.tael(0, 3, 2).value, 2.7); near(E.fx(100, 4, .5).fx, 106.1224);
const l = E.loan(30000, 5, 3, 40000); near(l.annual, 11500); near(l.total, 34500); near(l.max, 41739.13);
const s = { annual: 11500, arrears: 0, outstanding: 34500, paidYears: [], status: 'Active' };
const p = E.pay(s, 2310, 5000); near(p.cash, 0); a.strictEqual(p.loan.status, 'Overdue'); near(E.pay(p.loan, 2310, 9999).paid, 0);
a.throws(() => E.index(1000, [{ w: 90, r: 1 }]));
console.log('OK');

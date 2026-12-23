/* Route coverage: with COV=<file>, every API call made by a test runner is appended as "route<TAB>ok|err". */
const fs = require('fs');
module.exports = X => {
  if (!process.env.COV) return;
  const orig = X.api;
  X.api = (t, m, a) => { const out = orig(t, m, a); let ok = 'err'; try { ok = JSON.parse(out).ok ? 'ok' : 'err'; } catch (e) { /* not JSON */ } fs.appendFileSync(process.env.COV, m + '\t' + ok + '\n'); return out; };
};

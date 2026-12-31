// community/random-lorebook: weighted encounter pools that load lorebook entries by hidden codes. MIT License.
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash(s) { let h = 2166136261; for (const c of String(s)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function create(def) {
  def = def || {}; const salt = def.salt != null ? String(def.salt) : Math.random().toString(36).slice(2);
  const pools = {}; (def.pools || []).forEach(p => { if (p && p.name) pools[p.name] = p; });
  return { pools, salt, codeOf: e => e == null ? null : "〔遇·" + hash(salt + "·" + e).toString(36).slice(0, 6) + "〕" };
}
function reached(prog, want) { return Object.keys(want || {}).every(k => { const w = want[k] || {}, p = (prog || {})[k]; return !!p && (w.act == null || (+p.act || 0) >= w.act); }); }
function statOf(stat, path) { let v = stat; for (const k of String(path).split(".")) { if (v == null) return undefined; v = v[k]; } return typeof v === "number" ? v : undefined; }
function okWhen(when, ctx) {
  if (!when) return true;
  if (when.stat != null) { const v = statOf(ctx.stat, when.stat); if (v === undefined) return false; if (when.gte != null && !(v >= when.gte)) return false; if (when.lte != null && !(v <= when.lte)) return false; if (when.eq != null && v !== when.eq) return false; return true; }
  if (when.prog != null) return reached(ctx.prog, when.prog);
  if (when.turn != null) { const t = +ctx.turn || 0, w = when.turn; if (w.gte != null && !(t >= w.gte)) return false; if (w.lte != null && !(t <= w.lte)) return false; return true; }
  return false;
}
function weightOf(item, ctx, pity) {
  let w = +item.base || 0;
  (item.mods || []).forEach(m => { if (!m || !okWhen(m.when, ctx || {})) return; if (m.mul != null) w *= m.mul; if (m.add != null) w += m.add; });
  if (w <= 0) return 0;
  return w + Math.max(0, +pity || 0);
}
function actOf(prog, line) { const p = (prog || {})[line || "主線"]; return p ? (+p.act || 0) : 0; }
function draw(P, S, q) {
  q = q || {}; const pool = P.pools[q.pool]; if (!pool) return { hit: null, code: null, S: S || {}, held: false };
  const act = actOf(q.prog, pool.line), old = ((S || {}).drawn || {})[q.pool];
  if (old) {
    if (pool.mode === "once") return { hit: old.entry, code: P.codeOf(old.entry), S, held: true };
    if (pool.mode === "lock" && old.act === act) return { hit: old.entry, code: P.codeOf(old.entry), S, held: true };
  }
  const ctx = { stat: q.stat, prog: q.prog, turn: q.turn }, items = pool.items || [], py = pool.pity, miss = ((S || {}).miss || {})[q.pool] || 0;
  const ws = items.map(it => weightOf(it, ctx, py && miss >= py.after && (py.to || []).includes(it.entry) ? (miss - py.after + 1) * (+py.add || 0) : 0));
  const W = ws.reduce((a, b) => a + b, 0);
  const S2 = JSON.parse(JSON.stringify(S || {})); S2.drawn = S2.drawn || {}; S2.miss = S2.miss || {};
  if (!(W > 0)) return { hit: null, code: null, S: S2, held: false };
  const rnd = q.seed != null ? mulberry32(hash(q.seed)) : Math.random;
  let r = rnd() * W, pick = items[items.length - 1];
  for (let i = 0; i < items.length; i++) { if ((r -= ws[i]) < 0) { pick = items[i]; break; } }
  if (pick.entry == null) S2.miss[q.pool] = miss + 1; else S2.miss[q.pool] = 0;
  if (pool.mode === "once" || pool.mode === "lock") S2.drawn[q.pool] = { entry: pick.entry, act };
  return { hit: pick.entry, code: P.codeOf(pick.entry), S: S2, held: false };
}
function attach(P, S, q) {
  q = q || {}; const said = String(q.said || ""), codes = [];
  Object.keys((S || {}).drawn || {}).forEach(n => { const d = S.drawn[n], pool = P.pools[n]; if (!pool || !d || d.entry == null) return; if (pool.mode === "lock" && d.act === actOf(q.prog, pool.line)) codes.push(P.codeOf(d.entry)); });
  return codes.length ? said + "\n" + codes.join("") : said;
}
function strip(t) { return String(t || "").replace(/\n?〔遇·[a-z0-9]+〕/g, ""); }
function bind(LB, P) {
  const out = JSON.parse(JSON.stringify(LB || {})), E = Array.isArray(out.entries) ? out.entries : [];
  const names = new Set(); Object.values(P.pools).forEach(p => (p.items || []).forEach(it => it && it.entry != null && names.add(it.entry)));
  const done = [], bad = [];
  E.forEach((e, i) => {
    if (!e || !names.has(e.name)) return;
    if (e.constant) { bad.push(i); return; }
    e.keywords = [P.codeOf(e.name)]; e.secondaryKeywords = []; e.semanticRecall = false;
    e.matchOptions = Object.assign({ order: 100 }, e.matchOptions, { selective: false, scanDepth: 1, caseSensitive: false, matchWholeWords: false });
    done.push(i);
  });
  const missing = [...names].filter(n => !E.some(e => e && e.name === n));
  return { lorebook: out, done, bad, missing };
}
export { create, draw, attach, strip, bind, weightOf, reached };

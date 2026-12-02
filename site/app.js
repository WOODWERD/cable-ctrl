// Cable Ctrl page. Rules live in core.js; this file draws them and handles input.
import * as c from './core.js';
import { client, repoError } from './github.js';
import { syncOnce, readRemote, waiting } from './sync.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const KEY = 'cablectrl.v1';
const X_ICON = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
const PLUS_ICON = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
const POINTER = '<svg class="ic solid" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l10 7-10 7Z"/></svg>';

const S = { style: 'flag', inputs: { ...c.DEFAULTS }, wrap: { ...c.WRAP_DEFAULTS }, types: c.startTypes(), labels: c.exampleLabels(), sel: 0, examples: true, panel: null, plan: null, fileNote: '', stored: true, saving: false };
const bad = {}; // input id → message
const rowBad = new WeakMap(); // label → { d, w } messages for its own sizes
// Each field: which size it sets, and its range (CC-R02, CC-R122). Wrap ids start with w.
const FIELDS = {
  ...Object.fromEntries(Object.keys(c.RANGES).map((k) => [k, { obj: 'inputs', key: k, ranges: c.RANGES, style: 'flag' }])),
  ...Object.fromEntries(Object.keys(c.WRAP_RANGES).map((k) => [`w${k}`, { obj: 'wrap', key: k, ranges: c.WRAP_RANGES, style: 'wrap' }])),
};
const isWrap = () => S.style === 'wrap';
let lastField = null;

// ---------- storage (CC-R50) ----------
function save(sync = true) {
  c.withKeys(S.labels); // CC-R108
  try { localStorage.setItem(KEY, JSON.stringify({ ...c.writeList(S), examples: S.examples })); S.stored = true; } catch { S.stored = false; }
  if (sync) later();
}
function restore() {
  try {
    const t = localStorage.getItem(KEY);
    if (!t) { localStorage.setItem(KEY + '.probe', '1'); localStorage.removeItem(KEY + '.probe'); return; }
    const o = JSON.parse(t), r = c.readList(o);
    Object.assign(S, r, { examples: !!o.examples });
    if (!S.labels.length) S.labels = [blank()];
    c.withKeys(S.labels);
  } catch { S.stored = false; }
}
const typeOf = (id) => S.types.find((t) => t.id === id) || S.types.find((t) => t.id === 'other');
const blank = (typeId = 'other') => ({ l1: '', l2: '', typeId, qty: 2 });
function changed() { S.examples = false; S.fileNote = ''; S.undoTab = null; save(); refresh(); }

// ---------- text measuring ----------
const mctx = document.createElement('canvas').getContext('2d');
const measure = (t, w) => { mctx.font = `${w} 100px Inter`; return mctx.measureText(t).width / 100; };

// ---------- artwork (CC-R10 to CC-R17) ----------
function drawLabel(ctx, g, lab, ox, oy, k, outline) {
  const B = Math.min(S.inputs.B, g.N / 2 - 0.5), color = typeOf(lab.typeId).color, h = g.H / 2;
  ctx.save(); ctx.beginPath(); c.trace(ctx, g, ox, oy, k, B); ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.clip();
  ctx.fillStyle = color;
  ctx.fillRect(ox + B * k, oy - h * k, g.band * k, g.H * k);
  ctx.fillRect(ox + (g.L - B - g.band) * k, oy - h * k, g.band * k, g.H * k);
  const tk = 0.14 * g.H, hi = h - B;
  ctx.strokeStyle = '#9a9a96'; ctx.lineWidth = 0.2 * k;
  [g.P, g.P + g.W].forEach((x) => {
    const X = ox + x * k; ctx.beginPath();
    ctx.moveTo(X, oy - hi * k); ctx.lineTo(X, oy - (hi - tk) * k); ctx.moveTo(X, oy + hi * k); ctx.lineTo(X, oy + (hi - tk) * k); ctx.stroke();
  });
  const X = ox + (g.P + g.W / 2) * k, r = S.inputs.d / 2 * k;
  ctx.fillStyle = '#e2e0da'; ctx.fillRect(X - r, oy - h * k, 2 * r, g.H * k);
  ctx.strokeStyle = '#7d7c76'; ctx.beginPath();
  ctx.moveTo(X - r, oy - h * k); ctx.lineTo(X - r, oy + h * k); ctx.moveTo(X + r, oy - h * k); ctx.lineTo(X + r, oy + h * k); ctx.stroke();
  ctx.strokeStyle = '#1f2124'; ctx.lineWidth = 0.3 * k; ctx.beginPath(); ctx.moveTo(X, oy - h * k); ctx.lineTo(X, oy + h * k); ctx.stroke();
  const t = c.textLayout(lab.l1, lab.l2, g, B, measure);
  ctx.fillStyle = '#1f2124'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  c.faces(g, B).forEach(([x0, x1]) => {
    const cx = ox + (x0 + x1) / 2 * k;
    if (t.l1) { ctx.font = `700 ${t.s1 * k}px Inter`; ctx.fillText(t.l1, cx, oy + t.y1 * k); }
    if (t.l2) { ctx.font = `600 ${t.s2 * k}px Inter`; ctx.fillText(t.l2, cx, oy + t.y2 * k); }
  });
  ctx.restore();
  if (outline) {
    ctx.save(); ctx.beginPath(); c.trace(ctx, g, ox, oy, k); ctx.setLineDash([0.8 * k, 0.6 * k]);
    ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--soft'); ctx.lineWidth = Math.max(1, 0.15 * k); ctx.stroke(); ctx.restore();
  }
}

// ---------- wrap artwork (CC-R124 to CC-R131) ----------
function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
// ox, oy: the label's top left
function drawWrap(ctx, g, lab, ox, oy, k, outline) {
  const B = g.B, X = (x) => ox + x * k, Y = (y) => oy + y * k;
  ctx.save(); ctx.beginPath(); roundRect(ctx, X(B), Y(B), (g.W - 2 * B) * k, (g.H - 2 * B) * k, Math.max(0.2, 1 - B) * k);
  ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.clip();
  ctx.fillStyle = typeOf(lab.typeId).color; ctx.fillRect(X(B), Y(B), g.bar * k, (g.H - 2 * B) * k);
  const t = c.wrapText(lab.l1, lab.l2, g, measure), cx = X((g.tx0 + g.tx1) / 2);
  ctx.fillStyle = '#1f2124'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  t.copies.forEach((cp) => {
    if (t.l1) { ctx.font = `700 ${t.s1 * k}px Inter`; ctx.fillText(t.l1, cx, Y(cp.y1)); }
    if (t.l2) { ctx.font = `600 ${t.s2 * k}px Inter`; ctx.fillText(t.l2, cx, Y(t.l1 ? cp.y2 : cp.y1)); }
  });
  ctx.restore();
  if (outline) {
    ctx.save(); ctx.beginPath(); roundRect(ctx, X(0), Y(0), g.W * k, g.H * k, k); ctx.setLineDash([0.8 * k, 0.6 * k]);
    ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--soft'); ctx.lineWidth = Math.max(1, 0.15 * k); ctx.stroke(); ctx.restore();
  }
}

// A wrap page: each tab placed by core.wrapLayout (CC-R147)
function drawWrapPage(canvas, page, k) {
  const ctx = canvas.getContext('2d');
  canvas.width = Math.round(c.SHEET.W * k); canvas.height = Math.round(c.SHEET.H * k);
  page.forEach((t) => {
    ctx.save(); ctx.translate(t.cx * k, t.cy * k); if (t.rot) ctx.rotate(-Math.PI / 2);
    drawWrap(ctx, t.g, t.lab, -t.g.W / 2 * k, -t.g.H / 2 * k, k, false); ctx.restore();
  });
}

function drawSheet(canvas, tabs, g, cap, k) {
  const wrap = !!g.bar, { G } = wrap ? S.wrap : S.inputs, ctx = canvas.getContext('2d');
  canvas.width = Math.round(c.SHEET.W * k); canvas.height = Math.round(c.SHEET.H * k);
  const bw = cap.cols * cap.w + (cap.cols - 1) * G, bh = cap.rows * cap.h + (cap.rows - 1) * G, x0 = (c.SHEET.W - bw) / 2, y0 = (c.SHEET.H - bh) / 2;
  tabs.forEach((lab, i) => {
    const r = Math.floor(i / cap.cols), q = i % cap.cols;
    ctx.save(); ctx.translate((x0 + q * (cap.w + G) + cap.w / 2) * k, (y0 + r * (cap.h + G) + cap.h / 2) * k);
    if (cap.rot) ctx.rotate(-Math.PI / 2);
    if (wrap) drawWrap(ctx, g, lab, -g.W / 2 * k, -g.H / 2 * k, k, false); else drawLabel(ctx, g, lab, -g.L / 2 * k, 0, k, false);
    ctx.restore();
  });
}

function renderDim(g) {
  const fs = Math.max(1.3, g.L / 42), f = (n) => n.toFixed(1), L = g.L, h = g.H / 2, top = -h - fs * 2.2, bot = h + fs * 1.8, rx = L + fs * 1.4;
  const tick = (x, y) => `M${x - .5} ${y + .5}L${x + .5} ${y - .5}`;
  const a = g.P, b = g.P + g.W, mid = (a + b) / 2;
  const svg = $('dim');
  svg.setAttribute('viewBox', `${-fs} ${top - fs * 2} ${L + fs * 7} ${bot - top + fs * 4.4}`);
  svg.setAttribute('aria-label', `Unfolded tab, ${f(L)} by ${f(g.H)} mm, faces ${f(g.P)}, wrap ${f(g.W)}, for cables up to ${f(g.d)} mm`);
  const label = (x, y, t, fill = 'var(--ink)', font = 'JetBrains Mono', anchor = 'middle') => `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${fs}" fill="${fill}" font-family="${font}">${t}</text>`;
  svg.innerHTML = `<rect x="${mid - g.d / 2}" y="${-g.N / 2}" width="${g.d}" height="${g.N}" fill="var(--strong)"/>
    <path d="${c.svgPath(g, 0, 0, 1)}" fill="none" stroke="var(--ink)" stroke-width=".18"/>
    <path d="M${a} ${-h}V${h}M${b} ${-h}V${h}" fill="none" stroke="var(--soft)" stroke-width=".12" stroke-dasharray=".7 .5"/>
    <path d="M0 ${top}H${L}${tick(0, top)}${tick(L, top)}M0 ${bot}H${L}${tick(0, bot)}${tick(a, bot)}${tick(b, bot)}${tick(L, bot)}M${rx} ${-h}V${h}${tick(rx, -h)}${tick(rx, h)}" fill="none" stroke="var(--soft)" stroke-width=".12"/>
    ${label(a / 2, fs * .36, 'Face A', 'var(--soft)', 'Inter')}${label((b + L) / 2, fs * .36, 'Face B', 'var(--soft)', 'Inter')}
    ${label(mid, fs * .36, `Cable ⌀${f(g.d)}`, 'var(--soft)', 'Inter')}${label(L / 2, top - fs * .5, f(L))}${label(a / 2, bot + fs * 1.3, f(g.P))}
    ${label(mid, bot + fs * 1.3, f(g.W))}${label((b + L) / 2, bot + fs * 1.3, f(g.P))}${label(rx + fs * .6, fs * .36, f(g.H), 'var(--ink)', 'JetBrains Mono', 'start')}`;
}

const nW = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
// CC-U37: flat label, end view and side view
function renderWrapDim(g) {
  const f = (n) => n.toFixed(2), s = (n) => n.toFixed(1), fs = Math.max(1.4, Math.max(g.W, g.H) / 18), sm = fs * 0.86, W = g.W, H = g.H;
  const n2 = c.wrapCopies(g, true), bh = g.th / n2, mid = (g.tx0 + g.tx1) / 2, svg = $('dim');
  svg.setAttribute('viewBox', `${-fs * 1.4} ${-fs * 3.2} ${W + fs * 7.2} ${H + fs * 5}`);
  svg.setAttribute('aria-label', `Wrap label, ${s(W)} by ${s(H)} mm, for a ${s(g.d)} mm cable, colour bar ${s(g.bar)} mm, overlap ${g.o} mm at the top`);
  const text = (x, y, t, fill, font, size, anchor = 'middle') => `<text x="${f(x)}" y="${f(y)}" text-anchor="${anchor}" font-size="${f(size)}" fill="${fill}" font-family="${font}">${t}</text>`;
  const bands = Array.from({ length: n2 - 1 }, (_, q) => `M${f(g.tx0)} ${f(g.ty0 + (q + 1) * bh)}H${f(g.tx1)}`).join('');
  const lbls = Array.from({ length: n2 }, (_, q) => text(mid, g.ty0 + (q + 0.5) * bh + sm * 0.36, `Copy ${q + 1}`, 'var(--soft)', 'Inter', sm)).join('');
  const t = fs * 0.4, top = -fs * 1.6, rx = W + fs;
  svg.innerHTML = `<rect x="0" y="0" width="${f(W)}" height="${f(H)}" rx="1" fill="none" stroke="var(--ink)" stroke-width=".18"/>
    <rect x="0" y="0" width="${f(W)}" height="${f(g.o)}" fill="var(--line)"/>
    <rect x="${f(g.B)}" y="${f(g.B)}" width="${f(g.bar)}" height="${f(H - 2 * g.B)}" fill="var(--strong)"/>
    <path d="${bands}" fill="none" stroke="var(--soft)" stroke-width=".12" stroke-dasharray=".7 .5"/>
    <path d="M0 ${f(top)}H${f(W)}M0 ${f(top - t)}V${f(top + t)}M${f(W)} ${f(top - t)}V${f(top + t)}M${f(rx)} 0V${f(H)}M${f(rx - t)} 0H${f(rx + t)}M${f(rx - t)} ${f(H)}H${f(rx + t)}" fill="none" stroke="var(--soft)" stroke-width=".12"/>
    ${g.o >= sm * 1.1 ? text(mid, g.o / 2 + sm * 0.36, 'Overlap · no text', 'var(--soft)', 'Inter', sm) : ''}${lbls}
    ${text(W / 2, top - fs * 0.5, s(W), 'var(--ink)', 'JetBrains Mono', fs)}${text(rx + fs * 0.5, H / 2 + fs * 0.36, s(H), 'var(--ink)', 'JetBrains Mono', fs, 'start')}
    ${g.bar >= sm * 2.4 ? text(g.B + g.bar / 2, H / 2 + sm * 0.36, 'Bar', 'var(--soft)', 'Inter', sm) : ''}`;
}
function renderWrapSide(g, lab, color) {
  const f = (n) => n.toFixed(2), t = c.wrapText(lab.l1, lab.l2, g, measure), n = t.n || c.wrapCopies(g, !!(t.l1 && t.l2)), cut = c.heatShrink(c.sizeOf(S.wrap, lab)).cut;
  const ticks = Array.from({ length: n }, (_, q) => { const a = (-90 + 360 * (q + 0.5) / n) * Math.PI / 180; return `M${f(11 + 8.4 * Math.cos(a))} ${f(11 + 8.4 * Math.sin(a))}L${f(11 + 9.8 * Math.cos(a))} ${f(11 + 9.8 * Math.sin(a))}`; }).join('');
  const sk = 36 / (g.W + 6), sl = (g.W + 6) * sk, sx = 26 + (36 - sl) / 2;
  const side = $('side');
  side.setAttribute('viewBox', '0 0 64 22');
  side.setAttribute('aria-label', `End view: the label rings the cable with the seam at the top and a copy of the text every ${Math.round(360 / n)} degrees. Side view: clear heat shrink 3 mm past each end.`);
  side.innerHTML = `<circle cx="11" cy="11" r="7" fill="var(--strong)"/><circle cx="11" cy="11" r="7.8" fill="none" stroke="${color}" stroke-width="1"/>
    <path d="M11 2.2V4.2" stroke="var(--ink)" stroke-width=".3"/><path d="${ticks}" stroke="var(--ink)" stroke-width=".5"/>
    <text x="11" y="1.4" text-anchor="middle" font-size="1.4" fill="var(--soft)" font-family="Inter">Seam</text>
    <rect x="${f(sx)}" y="7.2" width="${f(sl)}" height="7.6" rx="1.2" fill="none" stroke="var(--soft)" stroke-width=".25" stroke-dasharray=".9 .6"/>
    <rect x="24" y="8.5" width="40" height="5" fill="var(--strong)"/>
    <rect x="${f(sx + 3 * sk)}" y="8" width="${f(g.W * sk)}" height="6" fill="#FFFFFF" stroke="var(--ink)" stroke-width=".2"/>
    <rect x="${f(sx + 3 * sk)}" y="8" width="${f(g.bar * sk)}" height="6" fill="${color}"/>
    <text x="${f(sx + sl / 2)}" y="18.6" text-anchor="middle" font-size="1.5" fill="var(--soft)" font-family="Inter">Heat shrink ${String(+cut.toFixed(1))} mm long</text>`;
}

function renderSide(color) {
  const side = $('side'); side.setAttribute('viewBox', '0 0 60 20'); side.setAttribute('aria-label', 'End view: the tab wraps the cable and both faces lie together');
  side.innerHTML = `<circle cx="9" cy="10" r="4.7" fill="var(--strong)"/>
    <path d="M16 9.6 L9 5.200 A5 5 0 1 0 9 14.800 L16 10.400 M16 9.6 H54 M16 10.400 H54" fill="none" stroke="var(--ink)" stroke-width=".5" stroke-linejoin="round"/>
    <path d="M52 10 H54" stroke="${color}" stroke-width="1.400"/>`;
}

function renderArt(g) {
  const lab = S.labels[S.sel], dpr = window.devicePixelRatio || 1, canvas = $('art'), m = 3 * dpr;
  if (g.bar) {
    g = c.wrapGeom(c.sizeOf(S.wrap, lab)); // the selected label's own size (CC-U40)
    const k = Math.max(6, 377 / g.W) * dpr;
    canvas.width = Math.round(g.W * k + 2 * m); canvas.height = Math.round(g.H * k + 2 * m);
    drawWrap(canvas.getContext('2d'), g, lab, m, m, k, true);
    const t = c.wrapText(lab.l1, lab.l2, g, measure);
    canvas.setAttribute('aria-label', `Print artwork for the selected label: colour bar, then the text ${t.n ? nW(t.n) : 'left blank to write on'}; the dashed line is where it cuts`);
    $('artName').textContent = `${t.l1 || t.l2 || 'Blank wrap'}, ${+g.d.toFixed(1)} × ${+g.W.toFixed(1)}, as printed`;
    return renderWrapSide(g, lab, typeOf(lab.typeId).color);
  }
  canvas.setAttribute('aria-label', 'Print artwork for the selected label; the dashed line is where it cuts');
  const k = Math.max(6, 560 / g.L) * dpr;
  canvas.width = Math.round(g.L * k + 2 * m); canvas.height = Math.round(g.H * k + 2 * m);
  drawLabel(canvas.getContext('2d'), g, lab, m, m + g.H / 2 * k, k, true);
  const t = c.textLayout(lab.l1, lab.l2, g, S.inputs.B, measure);
  $('artName').textContent = `${t.l1 || t.l2 || 'Blank tab'}, as printed`;
  renderSide(typeOf(lab.typeId).color);
}

// ---------- status ----------
function strip(kind, title, text, ...actions) {
  const d = el('div', `health ${kind}`); d.setAttribute('role', kind === 'bad' ? 'alert' : 'status');
  d.append(el('b', '', title), el('span', '', text));
  for (const a of actions) if (a) { const b = el('button', 'key', a.label); b.type = 'button'; b.onclick = a.run; d.append(b); }
  return d;
}
function state(id, text, tone) { const e = $(id); e.textContent = text; e.className = `tier-s ${tone}`; }
function led(id, tone, blink) { $(id).className = `led${tone ? ` on-${tone}` : ''}${blink ? ' blink' : ''}`; }

// ---------- GitHub storage (CC-R100 to CC-R116), after Box Ctrl's BX-R140 to BX-R159 ----------
const GH_KEY = 'cablectrl.github', SYNC_KEY = 'cablectrl.sync'; // the token lives here only (CC-R103)
const OTHER_TOOLS = [['Box Ctrl', 'boxctrl.github'], ['Tool Ctrl', 'toolctrl.github']]; // CC-R102: same address, so their keys are readable here
const readJson = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const writeJson = (k, v) => { try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); } catch { /* storage off: this visit only */ } };
const connOf = (k) => { const o = readJson(k); return o && o.repo && o.token ? o : null; };
Object.assign(S, { gh: connOf(GH_KEY), sync: readJson(SYNC_KEY), syncState: 'off', syncErr: null, conflict: null, ghNote: '', connecting: false });
const api = () => client(S.gh.repo, S.gh.token);
const localDoc = () => c.listDoc(S);

let syncTimer = 0, syncing = false, again = false;
function later(ms = 4000) { if (!S.gh || S.conflict) return; clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, ms); }
async function syncNow() {
  if (!S.gh || S.conflict || S.panel === 'choice') return;
  if (S.examples) { S.syncState = 'idle'; refresh(true); return; } // the examples never go up (CC-R109)
  if (syncing) { again = true; return; }
  if (!navigator.onLine) { S.syncState = 'offline'; refresh(true); return; }
  syncing = true; S.syncState = 'busy'; refresh(true);
  const snap = localDoc();
  let res;
  if (S.gh.readOnly) {
    const rem = await readRemote(api(), S.gh.repo);
    res = rem.error ? { status: 'error', error: rem.error } : rem.missing ? { status: 'synced', list: snap, base: S.sync?.base, sha: S.sync?.sha } : { status: 'synced', list: rem.doc, base: rem.doc, sha: rem.sha };
  } else res = await syncOnce({ gh: api(), repo: S.gh.repo, local: snap, base: S.sync?.base || null, sha: S.sync?.sha || null });
  syncing = false;
  applySync(res, snap);
  if (again) { again = false; later(500); }
}
function applySync(res, snap) {
  if (!S.gh) return;
  if (res.status === 'error') { S.syncState = res.error.kind === 'offline' ? 'offline' : 'error'; S.syncErr = res.error; refresh(true); return; }
  if (res.status === 'conflict') { S.conflict = { ...res, picks: res.conflicts.map(() => '') }; S.syncState = 'conflict'; openPanel('conflict'); return; }
  let next = res.list;
  const now = localDoc();
  if (snap && !c.same(snap, now)) next = c.mergeLists(snap, now, res.list).list; // edits made while it ran stay on top
  S.sync = { ...S.sync, repo: S.gh.repo, base: res.base, sha: res.sha, lastSync: new Date().toISOString() };
  writeJson(SYNC_KEY, S.sync);
  S.syncState = 'ok'; S.syncErr = null;
  if (!c.same(next, now)) fromDoc(next);
  refresh(true);
}
// Puts a list from GitHub into this browser
function fromDoc(d) {
  const r = c.readList(d);
  Object.assign(S, r, { examples: false });
  if (!S.labels.length) S.labels = [blank()];
  S.sel = Math.min(S.sel, S.labels.length - 1);
  syncInputs(); renderPanel(); buildList(); save(false);
}

async function connect(repo, token) {
  repo = repo.trim(); token = token.trim(); S.ghDraft = { repo, token }; // kept in memory only, so a failed try isn't retyped
  S.ghNote = repoError(repo) || (!token ? 'Paste the token from GitHub.' : '');
  if (S.ghNote) return renderPanel();
  S.connecting = true; renderPanel();
  const gh = client(repo, token), chk = await gh.check();
  const stop = (msg) => { S.connecting = false; S.ghNote = msg; renderPanel(); refresh(true); };
  if (chk.error) return stop(`${chk.error.title}. ${chk.error.text}`);
  if (!chk.private) return stop('This repo is public. Make it private on GitHub first, since it would hold your cable list.'); // CC-R104
  // A new token for the same repo carries on from the last sync, keeping what waits here
  if (S.sync?.repo === repo && S.sync.base) {
    S.gh = { repo, token, readOnly: !chk.canWrite }; writeJson(GH_KEY, S.gh); S.connecting = false; S.ghNote = ''; S.syncErr = null; S.ghDraft = null; closePanel(); return syncNow();
  }
  const rem = await readRemote(gh, repo);
  if (rem.error) return stop(`${rem.error.title || "That didn't work"}. ${rem.error.text}`);
  S.gh = { repo, token, readOnly: !chk.canWrite }; writeJson(GH_KEY, S.gh);
  S.sync = { repo, base: null, sha: null }; writeJson(SYNC_KEY, S.sync);
  S.connecting = false; S.ghNote = ''; S.syncErr = null; S.ghDraft = null;
  if (rem.missing) { closePanel(); return syncNow(); }
  // CC-R109: both have a list, so ask which to keep. A browser still on the examples just takes the repo's.
  if (!S.examples && !c.same(localDoc(), rem.doc)) return openPanel('choice', { remote: rem.doc, sha: rem.sha });
  closePanel();
  applySync({ status: 'synced', list: rem.doc, base: rem.doc, sha: rem.sha }, null);
}
function forget() { clearTimeout(syncTimer); Object.assign(S, { gh: null, sync: null, syncState: 'off', syncErr: null, conflict: null }); writeJson(GH_KEY, null); writeJson(SYNC_KEY, null); }
function disconnect() {
  if (!confirm(`Disconnect from GitHub in this browser? The token is deleted here. Your list stays here and in ${S.gh.repo}.`)) return;
  forget();
  if (['conflict', 'choice', 'connect'].includes(S.panel)) closePanel(); else refresh();
}
addEventListener('online', () => { if (S.gh) syncNow(); });

// CC-S17
function connectPanel(p) {
  p.setAttribute('aria-label', 'Connect to GitHub');
  const retoken = S.plan?.retoken, other = retoken ? null : OTHER_TOOLS.map(([name, k]) => ({ name, ...connOf(k) })).find((o) => o.repo);
  const repo = el('input', 'in m'); repo.value = retoken ? S.gh.repo : S.ghDraft?.repo || ''; repo.placeholder = 'your-name/ctrl-data'; repo.autocomplete = 'off'; repo.spellcheck = false;
  const token = el('input', 'in m'); token.type = 'password'; token.placeholder = 'github_pat_…'; token.autocomplete = 'off'; token.value = S.ghDraft?.token || '';
  const lab = (words, input) => { const l = el('label', 'f'); l.append(el('span', 'micro', words), input); return l; };
  const fields = el('div', 'fields two'); fields.append(lab('Data repo, as owner/name', repo), lab('Token', token));
  const guide = el('p', 'small'); guide.append('Use a private repo and a fine-grained token for that one repo, with Contents read and write and nothing else. The token stays in this browser. ');
  const a = el('a', '', 'How to make them, step by step'); a.href = 'https://woodwerd.github.io/github.html'; a.target = '_blank'; a.rel = 'noopener'; guide.append(a);
  p.append(el('h3', '', retoken ? 'Enter a new token' : 'Connect to GitHub'),
    el('p', 'small', 'Keep your list in your own private GitHub repo, so every device you connect has it. Cable Ctrl keeps working without it, and this browser stays the working copy.'));
  if (other) p.append(strip('', `${other.name} is connected here`, 'Use the same repo and token, so the tools keep their files side by side. Disconnecting one leaves the other connected.', { label: `Use ${other.name}'s repo, ${other.repo}`, run: () => connect(other.repo, other.token) }));
  p.append(fields, guide);
  if (S.ghNote) p.append(strip('bad', 'Not connected', S.ghNote));
  const tools = el('div', 'tools'), go = button('key go', S.connecting ? 'Connecting…' : 'Connect', () => connect(repo.value, token.value));
  go.disabled = S.connecting;
  tools.append(go, button('key', 'Cancel', () => { S.ghNote = ''; S.ghDraft = null; closePanel(); }));
  p.append(tools);
}
// CC-R109: the repo already has a list
function choicePanel(p) {
  const r = S.plan.remote, here = localDoc(), n = (d) => `${d.labels.length} label${d.labels.length === 1 ? '' : 's'} · ${d.types.length} type${d.types.length === 1 ? '' : 's'}`;
  p.setAttribute('role', 'alertdialog'); p.setAttribute('aria-label', 'This repo already has a list');
  const pick = el('div', 'pick2'), opt = (title, words, label, run) => { const o = el('div', 'opt'); o.append(el('b', '', title), el('span', 'small mono', words), button('key', label, run)); return o; };
  pick.append(opt("Use the repo's list", n(r), "Use the repo's list", () => { const d = S.plan; closePanel(); applySync({ status: 'synced', list: d.remote, base: d.remote, sha: d.sha }, null); }),
    opt("Replace it with this device's", n(here), "Replace with this device's", () => { S.sync = { ...S.sync, base: S.plan.remote, sha: S.plan.sha }; writeJson(SYNC_KEY, S.sync); closePanel(); syncNow(); }));
  const tools = el('div', 'tools');
  tools.append(button('key', 'Export list first', exportList), el('span', 'sp'), button('key', 'Cancel and disconnect', () => { forget(); closePanel(); }));
  const t = el('p', 'small'); t.append('Connected to ', el('span', 'mono', S.gh.repo), '. Choose which list to keep. The other is replaced, so export it first if you want a copy.');
  p.append(el('h3', '', 'This repo already has a Cable Ctrl list'), t, pick, tools);
}
// CC-S19: both sides changed the same field
function shown(cf, v, types) {
  if (v == null || v === '') return el('b', '', '(empty)');
  if (cf.field === 'typeId') { const t = types.find((x) => x.id === v); const b = el('b', 'swn'); const sw = el('span', 'sw'); sw.style.background = t?.color || '#888'; b.append(sw, t?.name || v); return b; }
  if (cf.field === 'color') { const b = el('b', 'swn'); const sw = el('span', 'sw'); sw.style.background = v; b.append(sw, el('span', 'mono', v)); return b; }
  if (cf.kind === 'inputs' || cf.kind === 'wrap') return el('b', 'mono', `${v} mm`);
  if (cf.kind === 'style') return el('b', '', v === 'wrap' ? 'Wrap' : 'Flag');
  return el('b', cf.field === 'qty' ? 'mono' : '', String(v));
}
function conflictPanel(p) {
  const cf = S.conflict, n = cf.conflicts.length, left = cf.picks.filter((x) => !x).length;
  const types = [...cf.merged.types, ...cf.remote.types.filter((t) => !cf.merged.types.some((x) => x.id === t.id))];
  p.setAttribute('aria-label', 'Sync conflict');
  p.append(el('h3', '', `${n === 1 ? 'One thing' : `${n} things`} changed on another device too`), el('p', 'small', 'Everything else synced. Choose which value to keep for each. Sync finishes once all are chosen.'));
  const list = el('div', 'cf');
  cf.conflicts.forEach((x, i) => {
    const row = el('div', 'cfr'), v = (who, val) => { const d = el('span', 'cfv'); d.append(el('span', 'micro', who), shown(x, val, types)); return d; };
    const seg = el('div', 'segc'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', `Keep for ${x.label}`);
    [['local', "This device's"], ['remote', "GitHub's"]].forEach(([k, words]) => { const b = button('', words, () => { cf.picks[i] = k; renderPanel(); }); b.setAttribute('aria-pressed', String(cf.picks[i] === k)); seg.append(b); });
    row.append(el('span', '', x.label), v('This device', x.local), v('GitHub', x.remote), seg);
    list.append(row);
  });
  const tools = el('div', 'tools'), go = button('key go', 'Finish sync', finishConflict);
  go.disabled = left > 0;
  tools.append(go); if (left) tools.append(el('span', 'small', `${left} left to choose`));
  p.append(list, tools);
}
function finishConflict() {
  const cf = S.conflict;
  cf.conflicts.forEach((x, i) => c.resolveListConflict(cf.merged, x, cf.picks[i]));
  S.conflict = null; closePanel();
  S.sync = { ...S.sync, base: cf.remote, sha: cf.remoteSha }; writeJson(SYNC_KEY, S.sync);
  fromDoc(cf.merged); refresh(); syncNow();
}

// ---------- the list (CC-U26, CC-R22 to CC-R24, CC-R33) ----------
function select(i) {
  if (S.sel === i) return;
  S.sel = i;
  [...$('labels').querySelectorAll('.rowwrap')].forEach((r, j) => { r.classList.toggle('sel', j === i); r.querySelector('.pick').setAttribute('aria-current', String(j === i)); });
  refresh();
}

function typeSelect(value, onchange, label) {
  const wrap = el('span', 'tm'), sw = el('i', 'sw'), sel = el('select');
  sel.setAttribute('aria-label', label);
  const paint = () => { sw.style.background = typeOf(sel.value).color; };
  S.types.forEach((t) => { const o = el('option', '', t.name); o.value = t.id; sel.append(o); });
  sel.value = value; paint();
  sel.onchange = () => { paint(); onchange(sel.value); };
  wrap.append(sw, sel);
  return wrap;
}

function buildList() {
  if (!S.labels.length) S.labels.push(blank());
  S.sel = Math.min(S.sel, S.labels.length - 1);
  const box = $('labels'); box.textContent = '';
  S.labels.forEach((lab, i) => {
    const div = el('div', 'div'), row = el('div', `rowwrap${i === S.sel ? ' sel' : ''}`), pick = el('button', 'pick'), rowc = el('div', 'rowc'), grid = el('div', 'row'), notes = el('div', 'strips');
    pick.type = 'button'; pick.innerHTML = POINTER; pick.setAttribute('aria-current', String(i === S.sel));
    pick.setAttribute('aria-label', `Preview label ${i + 1}`); pick.onclick = () => select(i);
    const ty = typeSelect(lab.typeId, (v) => { lab.typeId = v; changed(); }, `Label ${i + 1} type`);
    const field = (key, max, hint, cls) => {
      const f = el('input', `in ${cls}`); f.value = lab[key]; f.maxLength = max; f.placeholder = hint; f.setAttribute('aria-label', `Label ${i + 1} ${hint}`);
      f.oninput = () => {
        const pos = f.selectionStart, before = f.value.slice(0, pos), after = f.value.slice(pos), nb = c.fixSymbols(before), na = c.fixSymbols(after);
        if (nb + na !== f.value) { f.value = (nb + na).slice(0, max); f.setSelectionRange(nb.length, nb.length); }
        lab[key] = f.value; changed();
      };
      f.onfocus = () => { lastField = f; };
      return f;
    };
    const q = el('input', 'in m'); q.value = lab.qty; q.type = 'number'; q.min = 0; q.max = 99; q.setAttribute('aria-label', `How many of label ${i + 1}`);
    q.oninput = () => { lab.qty = c.clampQty(q.value); changed(); };
    const x = el('button', 'key sq'); x.type = 'button'; x.innerHTML = X_ICON; x.setAttribute('aria-label', `Remove label ${i + 1}`);
    x.onclick = () => { S.labels.splice(i, 1); if (S.sel > i) S.sel--; buildList(); changed(); };
    // CC-R144: blank uses the list's size, shown as the placeholder
    const size = (key, name) => {
      const f = el('input', 'in m sz only-wrap'); f.inputMode = 'decimal'; f.dataset.k = key; f.value = lab[key] ?? ''; f.setAttribute('aria-label', `Label ${i + 1} ${name}, mm, blank uses the list's`);
      f.oninput = () => {
        const v = f.value.trim(), e = v === '' ? '' : c.rangeError(key, v, c.WRAP_RANGES);
        rowBad.set(lab, { ...rowBad.get(lab), [key]: e }); f.classList.toggle('bad', !!e);
        if (!e) { if (v === '') delete lab[key]; else lab[key] = parseFloat(v); changed(); } else refresh();
      };
      return f;
    };
    grid.append(ty, field('l1', 24, 'Line 1', 't1'), field('l2', 36, 'Line 2', 't2'), q, size('d', 'cable diameter'), size('w', 'label width'), x);
    rowc.append(grid, notes); row.append(pick, rowc);
    row.addEventListener('focusin', () => select(i)); row.addEventListener('click', () => select(i));
    box.append(div, row);
  });
}

function refreshList(check) {
  const g = check.g, per = check.ok ? check.per : 0, m = check.wrap ? check.sheet : c.sheetMarks(S.labels, per);
  const rows = [...$('labels').querySelectorAll('.rowwrap')], divs = [...$('labels').querySelectorAll('.div')];
  let flagged = 0;
  S.labels.forEach((lab, i) => {
    const d = divs[i], mk = m.marks[i], notes = rows[i].querySelector('.strips');
    d.hidden = !mk.before; d.textContent = ''; if (mk.before) d.append(el('b', '', mk.before));
    const t = check.wrap ? c.wrapText(lab.l1, lab.l2, c.wrapGeom(c.sizeOf(S.wrap, lab)), measure) : c.textLayout(lab.l1, lab.l2, g, Math.min(S.inputs.B, g.N / 2 - 0.5), measure);
    notes.textContent = '';
    if (check.wrap) {
      rows[i].querySelectorAll('.sz').forEach((f) => { f.placeholder = String(S.wrap[f.dataset.k]); });
      const rb = rowBad.get(lab) || {};
      Object.entries(rb).forEach(([k, e]) => { if (e) notes.append(strip('bad', c.WRAP_RANGES[k].name, e)); });
      const own = check.rows[i];
      own.cant.forEach((m) => notes.append(strip('bad', "Can't print", m)));
      own.notes.forEach((m) => notes.append(strip('warn', 'Note', m)));
    }
    if (t.small) { flagged++; notes.append(strip('warn', 'Text too small', check.wrap ? `${t.small} is small. Shorten it, or raise Label width or Cable ⌀.` : `${t.small} is small. Shorten it or raise the tab height.`)); }
    if (mk.split) notes.append(el('span', 'small', mk.split));
  });
  const noun = check.wrap ? 'labels' : 'tabs';
  $('fill').textContent = check.wrap && check.listOk && check.rowsBad ? `${m.total} labels waiting on ${check.rowsBad} label${check.rowsBad === 1 ? '' : 's'} to fix`
    : !check.ok ? `${m.total || c.tabList(S.labels).length} ${noun} waiting on the ${check.wrap ? 'label' : 'tab'} size`
    : m.total && m.open == null ? `${m.total} ${noun} on ${m.sheets} sheet${m.sheets === 1 ? '' : 's'}` : m.total ? `${m.total} ${noun} on ${m.sheets} sheet${m.sheets === 1 ? '' : 's'} · ${m.open ? `${m.open} open spot${m.open === 1 ? '' : 's'} on sheet ${m.sheets}` : 'last sheet is full'}` : `No ${noun} yet`;
  return { total: c.tabList(S.labels).length, sheets: m.sheets, flagged };
}

// ---------- panels: one open at a time, and its action is the one filled action (CC-U16) ----------
function openPanel(name, data) { S.panel = name; S.plan = data || null; renderPanel(); refresh(); }
function closePanel() { S.panel = null; S.plan = null; renderPanel(); refresh(); }

function button(cls, text, run, html) {
  const b = el('button', cls, html ? null : text); b.type = 'button'; if (html) b.innerHTML = html + text; b.onclick = run; return b;
}

function renderPanel() {
  const p = $('panel'); p.textContent = ''; p.hidden = !S.panel; p.className = S.panel ? 'panel' : '';
  if (S.panel === 'types') typesPanel(p);
  if (S.panel === 'run') runPanel(p);
  if (S.panel === 'list') listPanel(p);
  if (S.panel === 'sheet') sheetPanel(p);
  if (S.panel === 'connect') connectPanel(p);
  if (S.panel === 'choice') choicePanel(p);
  if (S.panel === 'conflict') conflictPanel(p);
}

function typesPanel(p) {
  p.setAttribute('aria-label', 'Types');
  p.append(el('h3', '', 'Types'));
  const counts = (id) => S.labels.filter((l) => l.typeId === id).length, msg = el('div', 'strips');
  S.types.forEach((t) => {
    const row = el('div', 'tt'), name = el('input', 'in'), sws = el('div', 'sws'), n = counts(t.id);
    name.value = t.name; name.maxLength = 16; name.setAttribute('aria-label', 'Type name');
    name.onchange = () => {
      const e = c.typeNameError(S.types, name.value, t.id);
      msg.textContent = ''; if (e) { msg.append(strip('bad', 'Type name', e)); name.value = t.name; return; }
      t.name = name.value.trim(); buildList(); changed();
    };
    sws.setAttribute('role', 'group'); sws.setAttribute('aria-label', 'Band colour');
    c.PALETTE.forEach((k) => {
      const b = el('button', 'swb'), s = el('span'); b.type = 'button'; s.style.background = k.hex; b.append(s);
      b.title = k.name; b.setAttribute('aria-label', k.name); b.setAttribute('aria-pressed', String(k.hex.toUpperCase() === t.color.toUpperCase()));
      b.onclick = () => { t.color = k.hex; renderPanel(); buildList(); changed(); };
      sws.append(b);
    });
    const custom = !c.PALETTE.some((k) => k.hex.toUpperCase() === t.color.toUpperCase());
    const lab = el('label', `swc${custom ? ' on' : ''}`); lab.title = 'Custom colour'; lab.innerHTML = PLUS_ICON;
    const inp = el('input'); inp.type = 'color'; inp.value = t.color; inp.setAttribute('aria-label', `Custom colour for ${t.name}`);
    inp.onchange = () => { t.color = inp.value.toUpperCase(); renderPanel(); buildList(); changed(); };
    lab.append(inp); sws.append(lab);
    row.append(name, sws, el('span', 'small mono count', `${n} label${n === 1 ? '' : 's'}`));
    if (t.id !== 'other') {
      const x = el('button', 'key sq'); x.type = 'button'; x.innerHTML = X_ICON; x.setAttribute('aria-label', `Remove ${t.name}`);
      x.onclick = () => {
        const moved = c.removeType(S, t.id); renderPanel(); buildList(); changed();
        $('panel').querySelector('.strips').append(strip('ok', 'Type removed', `${moved} label${moved === 1 ? '' : 's'} moved to Other.`));
      };
      row.append(x);
    } else row.append(el('span'));
    p.append(row);
  });
  const note = el('p', 'small', 'Custom colours can shift in print. Print one tab to check.');
  const tools = el('div', 'tools'), sp = el('span', 'sp');
  tools.append(button('key', 'Add type', () => {
    let n = 1; while (S.types.some((t) => t.name === `Type ${n}`)) n++;
    S.types.splice(S.types.length - 1, 0, { id: c.slug(), name: `Type ${n}`, color: c.nextColour(S.types) });
    renderPanel(); buildList(); changed();
  }, PLUS_ICON), sp, button('key', 'Close', closePanel));
  p.append(msg, note, tools);
}

function runPanel(p) {
  p.setAttribute('aria-label', 'Numbered run');
  const sel = S.labels[S.sel], R = { prefix: 'ETH-', perNumber: 2, typeId: sel ? sel.typeId : 'other', touched: false };
  R.start = c.nextStart(S.labels, R.prefix); R.count = 24;
  p.append(el('h3', '', 'Add a numbered run'));
  const fields = el('div', 'fields');
  const field = (label, key, attrs) => {
    const f = el('label', 'f'), i = el('input', 'in m'); f.append(el('span', '', label), i); i.value = R[key]; Object.assign(i, attrs);
    i.oninput = () => {
      R[key] = key === 'prefix' ? i.value : i.value.trim() === '' ? NaN : Number(i.value);
      if (key === 'start') R.touched = true;
      if (key === 'prefix' && !R.touched) { R.start = c.nextStart(S.labels, R.prefix); fields.querySelector('#runStart').value = R.start; }
      update();
    };
    fields.append(f); return i;
  };
  field('Prefix', 'prefix', { maxLength: 12 }); field('Start at', 'start', { id: 'runStart', inputMode: 'numeric' }); field('How many', 'count', { inputMode: 'numeric' });
  const per = el('div', 'f'), seg = el('div', 'segc'); per.append(el('span', '', 'Tabs per number'), seg); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Tabs per number');
  [1, 2].forEach((n) => {
    const b = el('button', '', String(n)); b.type = 'button'; b.setAttribute('aria-pressed', String(R.perNumber === n));
    b.onclick = () => { R.perNumber = n; seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); update(); };
    seg.append(b);
  });
  const ty = el('div', 'f'); ty.append(el('span', '', 'Type'), typeSelect(R.typeId, (v) => { R.typeId = v; }, 'Run type'));
  fields.append(per, ty);
  const result = el('p', 'mono small'), notes = el('div', 'strips'), go = button('key go', 'Add', () => {
    const run = c.makeRun(R);
    S.labels = S.examples ? run : S.labels.concat(run);
    S.sel = S.examples ? 0 : S.labels.length - run.length; S.examples = false; S.panel = null; renderPanel(); buildList(); changed();
  });
  const update = () => {
    notes.textContent = '';
    const okN = Number.isInteger(R.start) && R.start >= 0 && R.start <= 9999 && Number.isInteger(R.count) && R.count >= 1 && R.count <= 200 && R.prefix.length <= 12;
    go.disabled = !okN;
    if (!okN) { result.textContent = 'Start is 0 to 9999, and How many is 1 to 200.'; go.textContent = 'Add'; return; }
    const run = c.makeRun(R), tabs = R.count * R.perNumber, cap = checkNow().per, base = S.examples ? 0 : S.labels.length;
    result.textContent = `${run[0].l1} to ${run.at(-1).l1} · ${tabs} tabs · ${cap ? Math.ceil(tabs / cap) : 0} sheets`;
    go.textContent = `Add ${R.count} label${R.count === 1 ? '' : 's'}`;
    const clash = S.examples ? [] : c.runClashes(S.labels, run);
    if (clash.length) notes.append(strip('warn', 'Already in your list', `${clash.slice(0, 3).join(', ')}${clash.length > 3 ? ` and ${clash.length - 3} more` : ''}. You can still add them.`));
    if (base + R.count > c.MAX_LABELS) { go.disabled = true; notes.append(strip('bad', 'Too many labels', `The list holds up to ${c.MAX_LABELS}. This would make ${base + R.count}.`)); }
  };
  const tools = el('div', 'tools'); tools.append(go, button('key', 'Cancel', closePanel));
  p.append(fields, result, notes, tools); update();
}

function listPanel(p) {
  const r = S.plan, n = r.labels.length;
  p.setAttribute('role', 'alertdialog'); p.setAttribute('aria-label', 'Replace your list');
  const tools = el('div', 'tools');
  tools.append(button('key go', 'Replace list', () => {
    Object.assign(S, { style: r.style, inputs: r.inputs, wrap: r.wrap, types: r.types, labels: r.labels.length ? r.labels : [blank()], sel: 0, examples: false, panel: null, plan: null });
    syncInputs(); renderPanel(); buildList(); changed();
  }), button('key', 'Cancel', closePanel));
  p.append(el('h3', '', `Replace your list with ${n} label${n === 1 ? '' : 's'}?`), el('p', 'small', `From ${r.file}. Your current labels will be gone unless you export them first.`), tools);
}

function sheetPanel(p) {
  const r = S.plan, n = r.labels.length, base = S.examples ? 0 : S.labels.length, parts = [`${n} label${n === 1 ? '' : 's'}`];
  p.setAttribute('aria-label', 'Spreadsheet import');
  if (r.added.length) parts.push(`${r.added.length} new type${r.added.length === 1 ? '' : 's'}`);
  if (r.recoloured.length) parts.push(`${r.recoloured.length} type${r.recoloured.length === 1 ? '' : 's'} recoloured`);
  if (r.skipped.length) parts.push(`${r.skipped.length} row${r.skipped.length === 1 ? '' : 's'} skipped`);
  p.append(el('h3', '', parts.join(', ')));
  // Show the colour each type will take before anything changes (CC-S12)
  const from = el('p', 'small'); from.append(`From ${r.file}.`);
  const shown = r.types.filter((t) => r.added.includes(t.name) || r.recoloured.some((x) => x.name === t.name));
  if (shown.length) {
    from.append(' Types will be: ');
    shown.forEach((t, i) => {
      const chip = el('span', 'chip'), sw = el('i', 'sw'), was = r.recoloured.find((x) => x.name === t.name);
      sw.style.background = t.color; chip.append(sw, `${t.name}, ${was ? `was ${was.from}` : 'new'}`);
      if (i) from.append(' · ');
      from.append(chip);
    });
  }
  p.append(from);
  r.notes.forEach((s) => { const [a, ...b] = s.split(': '); p.append(strip('warn', a, b.join(': '))); });
  if (r.custom) p.append(el('p', 'small', 'Custom colours can shift in print. Print one tab to check.'));
  if (r.sized && !isWrap()) p.append(strip('', 'Sizes', 'Cable ⌀ and Label width are for wrap labels. Switch to Wrap to use them.'));
  r.skipped.slice(0, 8).forEach((s) => { const [a, b] = s.split(': '); p.append(strip('warn', a, `${b} It wasn't added.`)); });
  if (r.skipped.length > 8) p.append(el('p', 'small', `And ${r.skipped.length - 8} more rows.`));
  const apply = (labels) => { Object.assign(S, { labels, types: r.types, sel: 0, examples: false, panel: null, plan: null }); renderPanel(); buildList(); changed(); };
  const tools = el('div', 'tools'), add = button('key go', 'Add to list', () => apply(S.examples ? r.labels : S.labels.concat(r.labels))), rep = button('key', 'Replace list', () => apply(r.labels));
  add.disabled = !n || base + n > c.MAX_LABELS; rep.disabled = !n || n > c.MAX_LABELS;
  tools.append(add, rep, button('key', 'Cancel', closePanel));
  if (n > c.MAX_LABELS || base + n > c.MAX_LABELS) p.append(strip('bad', 'Too many labels', `The list holds up to ${c.MAX_LABELS}. This would make ${Math.min(n, base + n) === n ? n : base + n}.`));
  p.append(tools);
}

// ---------- files ----------
function fileError(msg) { S.fileNote = msg; refresh(); }

async function openFile(file) {
  S.fileNote = '';
  if (!file) return;
  if (file.size > c.MAX_FILE) return fileError('That file is over 5 MB.');
  const name = file.name, lower = name.toLowerCase();
  try {
    if (lower.endsWith('.json')) {
      let r; try { r = c.readList(JSON.parse(await file.text())); } catch { return fileError("That file isn't a cable tab list."); }
      if (r.labels.length > c.MAX_LABELS) return fileError(`The list holds up to ${c.MAX_LABELS}. That file has ${r.labels.length}.`);
      return openPanel('list', { ...r, file: name });
    }
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.csv') && !lower.endsWith('.xls')) return fileError('Open a .json list, an .xlsx file or a .csv file.');
    const table = lower.endsWith('.csv') ? c.parseCsv(await file.text()) : await c.readXlsx(await file.arrayBuffer());
    const read = c.readTable(table);
    if (read.error) return fileError(read.error);
    openPanel('sheet', { ...c.planImport(S, read), file: name });
  } catch (e) { fileError(e.message === c.OLD_XLS ? c.OLD_XLS : "That file couldn't be read. Save it again as .xlsx or .csv."); }
}

function download(blob, name) {
  const a = el('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// ---------- saving (CC-R30, CC-R40, CC-R41) ----------
const sheetTabs = (per) => { const tabs = c.tabList(S.labels), out = []; for (let i = 0; i < tabs.length; i += per) out.push(tabs.slice(i, i + per)); return out; };
const sheetGroups = (check) => (!check.ok ? [] : check.wrap ? check.layout.pages : sheetTabs(check.per));

async function sheetBlob(tabs, check) {
  const canvas = document.createElement('canvas');
  if (check.wrap) drawWrapPage(canvas, tabs, 300 / 25.4); else drawSheet(canvas, tabs, check.g, check.cap, 300 / 25.4);
  return new Promise((r) => canvas.toBlob(r, 'image/png'));
}

async function saveSheets(which) {
  const check = checkNow(), groups = sheetGroups(check), n = groups.length, list = which ?? groups.map((_, i) => i), note = $('saveNote');
  if (!check.ok || !n || S.saving) return;
  S.saving = true; refresh();
  try {
    const files = [];
    for (const i of list) {
      note.textContent = `Saving sheet ${i + 1} of ${n}…`;
      await new Promise((r) => setTimeout(r));
      files.push({ name: c.sheetName(i, n, undefined, S.style), blob: await sheetBlob(groups[i], check) });
    }
    const phone = matchMedia('(pointer:coarse)').matches;
    if (phone && navigator.canShare && files.length) {
      const shared = files.map((f) => new File([f.blob], f.name, { type: 'image/png' }));
      if (navigator.canShare({ files: shared })) {
        try { await navigator.share({ files: shared }); note.textContent = `Saved ${files.length} sheet${files.length === 1 ? '' : 's'}.`; }
        catch (e) { note.textContent = e.name === 'AbortError' ? 'Not saved.' : "Couldn't share the sheets. Try again."; }
        return;
      }
    }
    if (files.length === 1) download(files[0].blob, files[0].name);
    else {
      const parts = await Promise.all(files.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.blob.arrayBuffer()) })));
      download(c.makeZip(parts), c.zipName(undefined, S.style));
    }
    note.textContent = `Saved ${files.length} sheet${files.length === 1 ? '' : 's'}.`;
  } finally { S.saving = false; refresh(true); }
}

// ---------- refresh ----------
const checkNow = () => (isWrap() ? c.checkWrapList(S.wrap, S.labels) : c.checkDesign(S.inputs));
let sheetTimer = 0;

function renderSheets(check) {
  const box = $('sheets'), groups = sheetGroups(check);
  box.textContent = '';
  groups.slice(0, 24).forEach((tabs, i) => {
    const fig = el('figure', 'sheet'), canvas = el('canvas');
    const noun = check.wrap ? 'labels' : 'tabs';
    canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `Sheet ${i + 1} of ${groups.length}, ${tabs.length} ${noun}`);
    if (check.wrap) drawWrapPage(canvas, tabs, 340 / 90); else drawSheet(canvas, tabs, check.g, check.cap, 340 / 90);
    fig.append(canvas, el('figcaption', 'small mono', `Sheet ${i + 1} of ${groups.length} · ${tabs.length} ${noun}`));
    if (groups.length > 1) fig.append(button('key', `Save sheet ${i + 1}`, () => saveSheets([i])));
    box.append(fig);
  });
  if (groups.length > 24) box.append(el('p', 'small', `And ${groups.length - 24} more sheets. Save includes them all.`));
}

function refresh(keepNote) {
  const check = checkNow(), g = check.g, a1 = $('a1Strips'), a2 = $('a2Strips');
  // Area 1: inputs, then what can print (CC-R80 to CC-R83)
  a1.textContent = '';
  const wrap = isWrap();
  document.body.dataset.style = S.style;
  $('styleFlag').setAttribute('aria-pressed', String(!wrap)); $('styleWrap').setAttribute('aria-pressed', String(wrap));
  const inputBad = Object.keys(bad).filter((k) => bad[k] && FIELDS[k].style === S.style);
  inputBad.forEach((k) => a1.append(strip('bad', FIELDS[k].ranges[FIELDS[k].key].name, bad[k])));
  check.cant.forEach((m) => a1.append(strip('bad', "Can't print", m)));
  if (check.wrap ? check.listOk : check.ok) check.notes.forEach((m) => a1.append(strip('warn', 'Note', m)));
  if (S.undoTab) a1.append(strip('ok', 'Done', `${S.undoTab.style === 'wrap' ? 'Wrap' : 'Tab'} size is back to the defaults.`, { label: 'Undo', run: undoReset }));
  $('resetTab').disabled = (wrap ? c.isWrapDefault(S.wrap) : c.isDefault(S.inputs)) && !inputBad.length;
  const a1ok = check.wrap ? check.listOk : check.ok;
  state('a1State', inputBad.length ? `${inputBad.length} field${inputBad.length === 1 ? '' : 's'} to fix` : check.verdict, inputBad.length || !a1ok ? 'bad' : check.notes.length ? 'warn' : 'ok');
  const rows = wrap
    ? [['Wrap height', `π·${g.d.toFixed(1)} + ${g.o} = ${g.H.toFixed(1)}`], ['Label', `${g.W.toFixed(1)} × ${g.H.toFixed(1)}`], ['Colour bar', g.bar.toFixed(1)], ['Two lines', `lettered ${nW(c.wrapCopies(g, true))}`], ['One line', `lettered ${nW(c.wrapCopies(g, false))}`]]
    : [['Wrap length', `π·${S.inputs.d.toFixed(1)} + ${S.inputs.s} = ${g.W.toFixed(1)}`], ['Overall', g.L.toFixed(1)], ['Face', `${g.P.toFixed(1)} × ${g.H.toFixed(1)}`], ['Neck height', g.N.toFixed(1)]];
  $('readout').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  if (wrap) renderWrapDim(g); else renderDim(g);
  renderArt(g);
  // Area 2
  const list = refreshList(check);
  a2.textContent = '';
  if (!S.stored) a2.append(strip('warn', 'Not saving', `This browser isn't keeping your list. Export it before you close.${S.gh ? ' Your GitHub repo has the last synced copy.' : ''}`, { label: 'Export list', run: exportList }));
  // GitHub storage (CC-S18, CC-S20)
  const gh = !!S.gh;
  $('ghConnect').hidden = gh; $('ghConnect').setAttribute('aria-expanded', String(S.panel === 'connect'));
  $('ghRow').hidden = !gh;
  if (gh) { $('ghRepo').textContent = S.gh.repo; $('ghSync').disabled = S.syncState === 'busy' || !!S.conflict; }
  if (gh && S.syncState === 'error' && S.syncErr) {
    const n = waiting(S.sync?.base, localDoc()), keep = n ? ` Your ${n === 1 ? 'change is kept in this browser and goes' : `${n} changes are kept in this browser and go`} up once it works.` : ' Your list is kept in this browser.';
    a2.append(strip('bad', S.syncErr.title || 'Sync stopped', S.syncErr.text + keep, ...(['auth', 'rights'].includes(S.syncErr.kind) ? [{ label: 'Enter a new token', run: () => openPanel('connect', { retoken: true }) }] : [{ label: 'Try again', run: () => { S.syncErr = null; syncNow(); } }]), { label: 'Disconnect', run: disconnect }));
  }
  if (gh && S.gh.readOnly) a2.append(strip('warn', 'Read only', `This token can read ${S.gh.repo} but can't save to it, so changes here don't go to the repo. Give it Contents read and write.`));
  if (S.fileNote) a2.append(strip('bad', 'File', S.fileNote));
  $('examples').hidden = !S.examples;
  const sy = gh ? { ok: ['Synced', ''], busy: ['Saving', 'busy'], offline: [`Offline · ${waiting(S.sync?.base, localDoc())} unsent`, 'warn'], error: ['Needs attention', 'bad'], conflict: ['Needs attention', 'warn'], idle: ['Nothing to sync yet', ''], off: ['Connecting', 'busy'] }[S.syncState] : null;
  const rowsBad = check.wrap ? check.rowsBad : 0;
  const a2Base = !S.stored ? 'Not saving' : rowsBad ? `${rowsBad} label${rowsBad === 1 ? '' : 's'} can't print` : list.flagged ? `${list.flagged} label${list.flagged === 1 ? '' : 's'} to check` : `${list.total} ${wrap ? 'labels' : 'tabs'}`;
  const a2Tone = sy?.[1] === 'bad' || rowsBad ? 'bad' : !S.stored || list.flagged || sy?.[1] === 'warn' ? 'warn' : sy?.[1] === 'busy' ? 'busy' : list.total ? 'ok' : 'idle';
  state('a2State', sy ? `${a2Base} · ${sy[0]}` : a2Base, a2Tone);
  // Area 3
  const none = !list.total;
  $('borderOut').textContent = (wrap ? S.wrap.B : S.inputs.B).toFixed(1);
  if (wrap) {
    const list = c.heatShrinkList(S.wrap, S.labels), one = list.length <= 1, hs = list[0] || c.heatShrink(S.wrap), mm = (n) => `${+n.toFixed(1)} mm`;
    $('shrinkOne').hidden = !one; $('shrinkTable').hidden = one; // CC-U41
    $('tubeOut').textContent = hs.text; $('cutOut').textContent = mm(hs.cut);
    $('shrinkTable').innerHTML = '<span class="micro">⌀</span><span class="micro">Tube</span><span class="micro">Cut to</span><span class="micro">Labels</span>'
      + list.map((x) => `<b>${+x.d.toFixed(1)}</b><b>${x.tube ? x.text : 'None fits'}</b><b>${mm(x.cut)}</b><b>${x.n}</b>`).join('');
    $('shrinkNote').textContent = one ? hs.advice : list.find((x) => !x.tube)?.advice || 'Clear 2:1 tube. Each cut seals 3 mm past each end of its label.';
  }
  const sn = $('sheetNote'); sn.hidden = check.ok && !none;
  sn.textContent = rowsBad && a1ok ? "A label can't print yet. See Label Information." : !check.ok ? "This design can't print yet. See Label Tab Design." : 'Set a quantity on at least one label to make a sheet.';
  const count = check.ok ? list.sheets : 0;
  state('a3State', S.saving ? 'Saving' : !check.ok ? "Can't print" : none ? 'Nothing to save yet' : `${count} sheet${count === 1 ? '' : 's'} ready`, S.saving ? 'busy' : !check.ok ? 'bad' : none ? 'idle' : 'ok');
  const go = $('save'); go.disabled = !check.ok || none || S.saving;
  go.className = S.panel === 'types' || !S.panel ? 'key go' : 'key'; // one filled action at a time (CC-U16)
  $('saveText').textContent = S.saving ? 'Saving…' : count > 1 ? `Save ${count} sheets` : count === 1 ? 'Save sheet' : 'Save sheets';
  if (!keepNote && !S.saving) $('saveNote').textContent = rowsBad && a1ok ? "Fix the label marked Can't print in Label Information first." : !check.ok ? 'Fix the size in Label Tab Design first.' : none ? 'Add a quantity in Label Information first.' : '';
  led('ledDesign', inputBad.length || !a1ok ? 'fault' : 'ok');
  led('ledLabels', rowsBad ? 'fault' : !S.stored || list.flagged ? 'busy' : list.total ? 'ok' : '');
  led('ledSheets', S.saving ? 'busy' : !check.ok ? 'fault' : none ? '' : 'ok', S.saving);
  clearTimeout(sheetTimer); sheetTimer = setTimeout(() => renderSheets(checkNow()), 120);
}

function exportList() { c.withKeys(S.labels); download(new Blob([JSON.stringify(c.writeList(S), null, 2)], { type: 'application/json' }), c.listName()); }

// CC-R87: labels and types are never touched here
// CC-R138: only the current style's sizes go back
function resetTab() {
  const style = S.style, obj = style === 'wrap' ? 'wrap' : 'inputs', prev = { ...S[obj] };
  S[obj] = { ...(style === 'wrap' ? c.WRAP_DEFAULTS : c.DEFAULTS) }; syncInputs(); S.fileNote = ''; save();
  S.undoTab = { style, prev }; refresh(); $(style === 'wrap' ? 'ww' : 'H').focus();
}
function undoReset() {
  const u = S.undoTab; S[u.style === 'wrap' ? 'wrap' : 'inputs'] = u.prev; S.undoTab = null; syncInputs(); save(); refresh(); $(u.style === 'wrap' ? 'ww' : 'H').focus();
}
// CC-R120: switching style never changes a label
function setStyle(style) { if (S.style === style) return; S.style = style; syncInputs(); changed(); }

function syncInputs() { Object.entries(FIELDS).forEach(([id, fd]) => { $(id).value = S[fd.obj][fd.key]; $(id).classList.remove('bad'); bad[id] = ''; }); }

// ---------- wiring ----------
Object.entries(FIELDS).forEach(([id, fd]) => {
  const f = $(id);
  f.oninput = () => {
    const e = c.rangeError(fd.key, f.value, fd.ranges); bad[id] = e; f.classList.toggle('bad', !!e);
    if (!e) { S[fd.obj][fd.key] = parseFloat(f.value); changed(); } else refresh();
  };
});
$('styleFlag').onclick = () => setStyle('flag');
$('styleWrap').onclick = () => setStyle('wrap');
$('add').onclick = () => {
  if (S.labels.length >= c.MAX_LABELS) return fileError(`The list holds up to ${c.MAX_LABELS} labels.`);
  S.labels.push(blank(S.labels[S.sel]?.typeId ?? 'other')); S.sel = S.labels.length - 1; buildList(); changed();
  $('labels').querySelectorAll('.t1')[S.sel].focus();
};
$('resetTab').onclick = resetTab;
$('openRun').onclick = () => (S.panel === 'run' ? closePanel() : openPanel('run'));
$('openTypes').onclick = () => (S.panel === 'types' ? closePanel() : openPanel('types'));
$('openFile').onclick = () => $('file').click();
$('file').onchange = (e) => { openFile(e.target.files[0]); e.target.value = ''; };
$('exportList').onclick = exportList;
$('ghConnect').onclick = () => (S.panel === 'connect' ? closePanel() : openPanel('connect'));
$('ghSync').onclick = () => { S.syncErr = null; syncNow(); };
$('ghOff').onclick = disconnect;
$('save').onclick = () => saveSheets();
document.querySelectorAll('[data-sym]').forEach((b) => {
  b.onmousedown = (e) => e.preventDefault();
  b.onclick = () => {
    const f = lastField && document.contains(lastField) ? lastField : $('labels').querySelectorAll('.t2')[S.sel];
    if (!f) return;
    const st = f.selectionStart ?? f.value.length, en = f.selectionEnd ?? st; let ins = b.dataset.sym;
    if (st === 0 || /\s$/.test(f.value.slice(0, st))) ins = ins.trimStart();
    if (/^\s/.test(f.value.slice(en))) ins = ins.trimEnd();
    f.value = (f.value.slice(0, st) + ins + f.value.slice(en)).slice(0, f.maxLength); f.focus(); f.setSelectionRange(st + ins.length, st + ins.length); f.dispatchEvent(new Event('input'));
  };
});
const area = $('area2');
['dragenter', 'dragover'].forEach((t) => area.addEventListener(t, (e) => { e.preventDefault(); area.classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => area.addEventListener(t, (e) => { e.preventDefault(); if (t === 'drop' || !area.contains(e.relatedTarget)) area.classList.remove('over'); }));
area.addEventListener('drop', (e) => openFile(e.dataTransfer.files[0]));
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => refresh(true));
document.querySelectorAll('[data-theme-set]').forEach((b) => b.addEventListener('click', () => refresh(true)));

restore(); syncInputs(); buildList(); refresh();
if (S.gh) syncNow(); // CC-R110: on open
Promise.all(['400 16px Inter', '600 16px Inter', '700 16px Inter'].map((f) => document.fonts.load(f, 'A→↔·'))).then(() => refresh()).catch(() => {});

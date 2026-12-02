// Cable Ctrl rules. No page code here: everything in this file is tested by CC-A ID.

export const PHI = 1.6180339887;
export const SHEET = { W: 90, H: 170 };
export const FLOOR_MM = 1.2; // provisional legibility floor (CC-R16, Q5)
export const MAX_LABELS = 500;
export const MAX_FILE = 5 * 1024 * 1024;

export const RANGES = {
  H: { min: 8, max: 24, name: 'Tab height' },
  d: { min: 2, max: 9, name: 'Max cable ⌀' },
  s: { min: 0, max: 4, name: 'Slack' },
  B: { min: 0, max: 3, name: 'Cut border' },
  G: { min: 1, max: 12, name: 'Space between cuts' },
};
export const DEFAULTS = { H: 10, d: 7, s: 1.5, B: 1.5, G: 4 };

export const PALETTE = [
  { name: 'Gold', hex: '#E3AE00' }, { name: 'Red', hex: '#D1492F' }, { name: 'Blue', hex: '#3A93C9' },
  { name: 'Green', hex: '#1F6B3F' }, { name: 'Purple', hex: '#7A4FA0' }, { name: 'Charcoal', hex: '#2B2D31' },
];
const hex = (n) => PALETTE.find((p) => p.name === n).hex;
const OTHER = 'other';

export const startTypes = () => [
  { id: 'usb', name: 'USB', color: hex('Gold') }, { id: 'ethernet', name: 'Ethernet', color: hex('Blue') },
  { id: 'hdmi', name: 'HDMI', color: hex('Purple') }, { id: 'power', name: 'Power', color: hex('Green') },
  { id: OTHER, name: 'Other', color: hex('Charcoal') },
];

// Generic on purpose: the repo is public (CC-R53)
export const exampleLabels = () => [
  { l1: 'USB · DOCK', l2: 'Dock → Laptop', typeId: 'usb', qty: 2 },
  { l1: 'ETH · DESK', l2: 'Router → Desk', typeId: 'ethernet', qty: 2 },
  { l1: 'ETH · TV', l2: 'Switch → TV', typeId: 'ethernet', qty: 2 },
  { l1: 'HDMI · TV', l2: 'Box → TV', typeId: 'hdmi', qty: 2 },
  { l1: 'PWR · DESK', l2: 'Strip → Monitor', typeId: 'power', qty: 2 },
  { l1: '', l2: '', typeId: OTHER, qty: 2 },
];

// ---------- geometry (CC-R03 to CC-R10) ----------
export function geom({ H, d, s }) {
  const P = H * PHI, N = H / PHI, W = Math.PI * d + s, L = 2 * P + W;
  return { H, d, P, N, W, L, T: Math.min(N, W * 0.4), band: 0.2 * H };
}

// Draws the outline through a canvas-like api. ins = inset in mm.
export function trace(api, g, ox, oy, k, ins = 0) {
  const h = g.H / 2 - ins, n = g.N / 2 - ins, a = g.P, b = g.P + g.W, R = Math.max(0.2, 0.15 * g.H - ins), T = g.T, t = T / 2;
  const X = (x) => ox + x * k, Y = (y) => oy + y * k;
  const M = (x, y) => api.moveTo(X(x), Y(y)), Ln = (x, y) => api.lineTo(X(x), Y(y));
  const Q = (cx, cy, x, y) => api.quadraticCurveTo(X(cx), Y(cy), X(x), Y(y));
  const C = (c1x, c1y, c2x, c2y, x, y) => api.bezierCurveTo(X(c1x), Y(c1y), X(c2x), Y(c2y), X(x), Y(y));
  const x0 = ins, L = g.L - ins;
  M(x0 + R, -h); Ln(a, -h); C(a + t, -h, a + t, -n, a + T, -n); Ln(b - T, -n); C(b - t, -n, b - t, -h, b, -h);
  Ln(L - R, -h); Q(L, -h, L, -h + R); Ln(L, h - R); Q(L, h, L - R, h);
  Ln(b, h); C(b - t, h, b - t, n, b - T, n); Ln(a + T, n); C(a + t, n, a + t, h, a, h);
  Ln(x0 + R, h); Q(x0, h, x0, h - R); Ln(x0, -h + R); Q(x0, -h, x0 + R, -h); api.closePath();
}

export function svgPath(g, ox, oy, k, ins = 0) {
  let d = ''; const f = (n) => n.toFixed(2);
  trace({
    moveTo: (x, y) => { d += `M${f(x)} ${f(y)}`; }, lineTo: (x, y) => { d += `L${f(x)} ${f(y)}`; },
    quadraticCurveTo: (a, b, x, y) => { d += `Q${f(a)} ${f(b)} ${f(x)} ${f(y)}`; },
    bezierCurveTo: (a, b, c, e, x, y) => { d += `C${f(a)} ${f(b)} ${f(c)} ${f(e)} ${f(x)} ${f(y)}`; },
    closePath: () => { d += 'Z'; },
  }, g, ox, oy, k, ins);
  return d;
}

// ---------- sheets (CC-R30 to CC-R33) ----------
export const margin = (B) => Math.max(2, B);

export function capacity(g, { B, G }) {
  const m = margin(B);
  const fit = (w, h) => {
    const cols = Math.max(0, Math.floor((SHEET.W - 2 * m + G) / (w + G)));
    const rows = Math.max(0, Math.floor((SHEET.H - 2 * m + G) / (h + G)));
    return { cols, rows, n: cols * rows, w, h };
  };
  const flat = fit(g.L, g.H), up = fit(g.H, g.L);
  return up.n > flat.n ? { ...up, rot: true } : { ...flat, rot: false };
}

export const clampQty = (q) => Math.max(0, Math.min(99, Math.round(+q || 0)));

export function tabList(labels) {
  const out = [];
  labels.forEach((l) => { for (let i = 0; i < clampQty(l.qty); i++) out.push(l); });
  return out;
}

// Sheet rows for the list: dividers, splits and the running total (CC-R33)
export function sheetMarks(labels, per) {
  const qs = labels.map((l) => clampQty(l.qty));
  const total = qs.reduce((a, b) => a + b, 0);
  const marks = labels.map(() => ({ before: '', split: '' }));
  if (!per || !total) return { marks, total, sheets: 0, open: 0 };
  let cum = 0, seen = 0;
  qs.forEach((q, i) => {
    if (!q) return;
    const start = cum, end = cum + q;
    if (start % per === 0) marks[i].before = `Sheet ${start / per + 1}`;
    const next = Math.ceil((start + 1) / per) * per;
    if (next < end) marks[i].split = `Splits onto sheet ${next / per + 1}: ${next - start} before, ${end - next} after`;
    cum = end; seen++;
  });
  const sheets = Math.ceil(total / per);
  return { marks, total, sheets, open: sheets * per - total };
}

// ---------- what can print (CC-R80 to CC-R85) ----------
const down = (n) => Math.floor(n * 10 + 1e-9) / 10;
const up = (n) => Math.ceil(n * 10 - 1e-9) / 10;

export function rangeError(key, raw, ranges = RANGES) {
  const r = ranges[key], v = parseFloat(raw);
  if (!isFinite(v) || v < r.min || v > r.max) return `${r.name} can't be ${String(raw).trim() || 'empty'}. Enter ${r.min} to ${r.max} mm.`;
  return '';
}

export const isDefault = (inputs) => Object.keys(DEFAULTS).every((k) => inputs[k] === DEFAULTS[k]);

export function checkDesign(inputs) {
  const g = geom(inputs), cap = capacity(g, inputs), { H, B, G } = inputs, limit = g.N / 2 - 0.5;
  const cant = [];
  if (cap.n === 0) cant.push('This tab is too long for the sheet. Lower Tab height or Max cable ⌀.');
  if (B > limit + 1e-9) {
    const raise = up(PHI * (2 * B + 1));
    cant.push(`With a ${B} mm border, ${[8, 11, 18].includes(Math.floor(H)) ? 'an' : 'a'} ${H} mm tab has no printed neck left. Lower Cut border to ${down(limit)}${raise <= RANGES.H.max ? `, or raise Tab height to ${raise}` : ''}.`);
  }
  const notes = [];
  if (G < 4) notes.push('Space between cuts is under the tested 4 mm. Raise it to 4, or print one sheet to check.');
  if (g.N < 6.18) notes.push('This neck is narrower than any test print. Raise Tab height to 10, or print one tab to check.');
  if (Math.abs(B - 1.5) > 1e-9) notes.push(`A ${B} mm cut border hasn't been test printed. Set it to 1.5, or print one tab to check.`);
  if (inputs.s < 1) notes.push('Slack under 1 mm makes the wrap tight. Raise it to 1.5, or print one tab to check.');
  if (H < inputs.d) notes.push(`This tab is narrower than the cable is thick. Raise Tab height to ${inputs.d}.`);
  if (g.N > g.W) notes.push(`This flag is big for a thin cable and may droop. Lower Tab height to ${down(PHI * g.W)}, or raise Max cable ⌀.`);
  const per = cap.n;
  const verdict = cant.length ? "Can't print" : notes.length ? `Prints · ${notes.length} note${notes.length === 1 ? '' : 's'}` : `Prints · ${per} per sheet`;
  return { g, cap, per, cant, notes, verdict, ok: !cant.length };
}

// ---------- wrap labels (CC-R120 to CC-R139) ----------
export const STYLES = ['flag', 'wrap'];
export const WRAP_RANGES = {
  w: { min: 12, max: 60, name: 'Label width' },
  d: { min: 2, max: 15, name: 'Cable ⌀' },
  o: { min: 1, max: 6, name: 'Overlap' },
  B: { min: 0, max: 3, name: 'Cut border' },
  G: { min: 1, max: 12, name: 'Space between cuts' },
};
export const WRAP_DEFAULTS = { w: 25, d: 6, o: 3, B: 1.5, G: 4 };
export const LABEL_T = 0.2; // label thickness, provisional (Q24)
export const SLOT = { two: 8, one: 5 }; // copy slot, provisional (Q23)
export const UNTESTED = "Wrap labels haven't been test printed yet. Print one sheet to check.";
const fmt = (n) => String(+n.toFixed(1));

// Width runs along the cable, height around it. The overlap is the top o; text sits below it (CC-R123 to CC-R127)
export function wrapGeom({ w, d, o, B }) {
  const H = Math.PI * d + o, bar = Math.max(3, 0.2 * w), tx0 = B + bar + 1.5, tx1 = w - B - 1.5;
  return { W: w, H, L: w, d, o, B, bar, tx0, tx1, tw: tx1 - tx0, ty0: o, ty1: H - B, th: Math.PI * d - B };
}

// How many times the text goes round the cable (CC-R128)
export const wrapCopies = (g, two) => Math.max(1, Math.min(3, Math.floor(g.th / (two ? SLOT.two : SLOT.one) + 1e-9)));

// One copy per equal band, each centered in its band, all reading the same way (CC-R128 to CC-R131)
export function wrapText(l1Raw, l2Raw, g, measure) {
  const l1 = String(l1Raw || '').trim().toUpperCase(), l2 = String(l2Raw || '').trim(), two = !!(l1 && l2);
  const out = { l1, l2, n: 0, s1: 0, s2: 0, copies: [], small: '' };
  if (!l1 && !l2) return out; // a write-on wrap: the bar only
  const n = wrapCopies(g, two), b = g.th / n, wide = Math.max(0.1, g.tw);
  const fit = (t, wt, max) => Math.min(max, wide / (measure(t, wt) || 1));
  if (two) { out.s1 = fit(l1, 700, 0.3 * b); out.s2 = fit(l2, 600, 0.19 * b); }
  else if (l1) out.s1 = fit(l1, 700, 0.42 * b);
  else out.s2 = fit(l2, 600, 0.42 * b);
  for (let k = 0; k < n; k++) {
    const y0 = g.ty0 + k * b;
    out.copies.push(two ? { y1: y0 + 0.45 * b, y2: y0 + 0.76 * b } : { y1: y0 + b / 2 + (out.s1 || out.s2) * 0.36, y2: y0 + b / 2 + (out.s1 || out.s2) * 0.36 });
  }
  out.n = n;
  if (l1 && out.s1 < FLOOR_MM) out.small = 'Line 1';
  else if (l2 && out.s2 < FLOOR_MM) out.small = 'Line 2';
  return out;
}

// Clear 2:1 heat shrink, supplied → shrunk inside diameter in mm (CC-R133 to CC-R135)
export const TUBES = [['1/16 in', 1.6, 0.8], ['3/32 in', 2.4, 1.2], ['1/8 in', 3.2, 1.6], ['3/16 in', 4.8, 2.4], ['1/4 in', 6.4, 3.2],
  ['3/8 in', 9.5, 4.8], ['1/2 in', 12.7, 6.4], ['3/4 in', 19.1, 9.5], ['1 in', 25.4, 12.7]].map(([name, open, shrunk]) => ({ name, open, shrunk }));
export function heatShrink({ w, d }, tubes = TUBES, t = LABEL_T) {
  const need = d + 2 * t + 0.5, tube = tubes.find((x) => x.open >= need - 1e-9 && x.shrunk <= d + 1e-9) || null;
  return { tube, cut: w + 6, need, text: tube ? `${tube.name} · ${tube.open} mm` : 'None fits',
    advice: tube ? `Clear 2:1 tube. Cut it ${fmt(w + 6)} mm long so it seals 3 mm past each end of the label.`
      : `No standard size fits. Use a 2:1 tube at least ${up(need)} mm across before shrinking and no more than ${fmt(d)} after.` };
}

export const isWrapDefault = (inputs) => Object.keys(WRAP_DEFAULTS).every((k) => inputs[k] === WRAP_DEFAULTS[k]);

// The narrowest label that leaves 6 for text (CC-R136)
const minWidth = (B) => (12 + 2 * B <= 15 ? 12 + 2 * B : (9 + 2 * B) / 0.8);

export function checkWrap(inputs) {
  const g = wrapGeom(inputs), { w, d, o, B, G } = inputs, cap = capacity({ L: g.W, H: g.H }, { B, G }), cant = [];
  if (cap.n === 0) cant.push('This label is too big for the sheet. Lower Label width or Cable ⌀.');
  if (g.tw < 6 - 1e-9) {
    const fix = up(minWidth(B));
    cant.push(`A ${fmt(w)} mm label leaves ${fmt(Math.max(0, g.tw))} mm for text after the colour bar. ${fix <= WRAP_RANGES.w.max ? `Raise Label width to ${fix}` : 'Lower Cut border'}.`);
  }
  const notes = [];
  if (g.H < 10 - 1e-9) {
    const byO = up(10 - Math.PI * d);
    notes.push(`This label is ${fmt(g.H)} mm tall, which may be too small for the PixCut to cut cleanly. Raise Cable ⌀ to ${up((10 - o) / Math.PI)}${byO <= WRAP_RANGES.o.max ? `, or Overlap to ${byO}` : ''}.`);
  }
  if (w > 3 * g.H + 1e-9) notes.push(`This label is over three times as wide as it is tall, so it may twist as it wraps. Lower Label width to ${down(3 * g.H)}.`);
  if (o < 2 * B - 1e-9) notes.push(`An overlap under twice the cut border may leave a white gap at the seam. Raise Overlap to ${fmt(2 * B)}, or lower Cut border to ${down(o / 2)}.`);
  if (G < 4) notes.push('Space between cuts is under the tested 4 mm. Raise it to 4, or print one sheet to check.');
  notes.push(UNTESTED); // until a wrap test print (CC-R137)
  const per = cap.n;
  const verdict = cant.length ? "Can't print" : `Prints · ${notes.length} note${notes.length === 1 ? '' : 's'}`;
  return { g, cap, per, cant, notes, verdict, ok: !cant.length, wrap: true };
}

// ---------- per-label wrap sizes (CC-R140 to CC-R151) ----------
const inRange = (v, k) => { const f = typeof v === 'number' ? v : NaN, r = WRAP_RANGES[k]; return isFinite(f) && f >= r.min && f <= r.max; };
// A label's own Cable ⌀ and Label width, blank meaning the list's (CC-R140)
export const sizeOf = (wrap, lab) => ({ ...wrap, d: inRange(lab?.d, 'd') ? lab.d : wrap.d, w: inRange(lab?.w, 'w') ? lab.w : wrap.w });
export const hasOwnSize = (lab) => inRange(lab?.d, 'd') || inRange(lab?.w, 'w');
const sizeKey = (z) => `${z.d}|${z.w}`;

// Row wording: the row names its own field, not Area 1's (CC-R146)
const forRow = (m) => m.replace('Raise Label width to', 'Raise its width to').replace('Lower Label width to', 'Lower its width to').replace('Raise Cable ⌀ to', 'Raise its ⌀ to');

// Places every tab: a grid when all are one size (CC-R31, CC-R132), rows in list order when mixed (CC-R147)
export function wrapLayout(labels, wrap) {
  const tabs = tabList(labels).map((lab) => ({ lab, z: sizeOf(wrap, lab) }));
  const kinds = new Set(tabs.map((t) => sizeKey(t.z))), uniform = kinds.size <= 1, { B, G } = wrap, m = margin(B), pages = [];
  if (!tabs.length) return { pages, uniform, per: 0 };
  if (uniform) {
    const g = wrapGeom(tabs[0].z), cap = capacity({ L: g.W, H: g.H }, { B, G });
    if (!cap.n) return { pages, uniform, per: 0 };
    const bw = cap.cols * cap.w + (cap.cols - 1) * G, bh = cap.rows * cap.h + (cap.rows - 1) * G, x0 = (SHEET.W - bw) / 2, y0 = (SHEET.H - bh) / 2;
    tabs.forEach((t, i) => {
      const j = i % cap.n, r = Math.floor(j / cap.cols), q = j % cap.cols;
      if (j === 0) pages.push([]);
      pages.at(-1).push({ lab: t.lab, g, cx: x0 + q * (cap.w + G) + cap.w / 2, cy: y0 + r * (cap.h + G) + cap.h / 2, rot: cap.rot });
    });
    return { pages, uniform, per: cap.n };
  }
  let page = null, x = m, y = m, rowH = 0;
  tabs.forEach((t) => {
    const g = wrapGeom(t.z);
    if (page && x > m && x + g.W > SHEET.W - m + 1e-9) { x = m; y += rowH + G; rowH = 0; }
    if (!page || y + g.H > SHEET.H - m + 1e-9) { page = []; pages.push(page); x = m; y = m; rowH = 0; }
    page.push({ lab: t.lab, g, cx: x + g.W / 2, cy: y + g.H / 2, rot: false });
    x += g.W + G; rowH = Math.max(rowH, g.H);
  });
  return { pages, uniform, per: 0 };
}

// Dividers and splits from where each tab actually landed (CC-R148)
export function marksFromPages(labels, pages) {
  const sheetOf = []; pages.forEach((p, i) => p.forEach(() => sheetOf.push(i)));
  const marks = labels.map(() => ({ before: '', split: '' })); let k = 0, total = 0;
  labels.forEach((l, i) => {
    const q = clampQty(l.qty); if (!q) return;
    const a = sheetOf[k], b = sheetOf[k + q - 1];
    if (k === 0 || sheetOf[k - 1] !== a) marks[i].before = `Sheet ${a + 1}`;
    if (b !== a) { const before = sheetOf.slice(k, k + q).filter((s) => s === a).length; marks[i].split = `Splits onto sheet ${b + 1}: ${before} before, ${q - before} after`; }
    k += q; total += q;
  });
  return { marks, total, sheets: pages.length, open: null };
}

// One heat shrink line per cable size and width in use, largest cable first (CC-R149)
export function heatShrinkList(wrap, labels) {
  const by = new Map();
  labels.forEach((l) => { const q = clampQty(l.qty); if (!q) return; const z = sizeOf(wrap, l), k = sizeKey(z); by.set(k, { z, n: (by.get(k)?.n || 0) + q }); });
  return [...by.values()].sort((a, b) => b.z.d - a.z.d || b.z.w - a.z.w).map(({ z, n }) => ({ d: z.d, w: z.w, n, ...heatShrink(z) }));
}

// The list's own check, plus each label's own size (CC-R146)
export function checkWrapList(wrap, labels) {
  const base = checkWrap(wrap), memo = new Map();
  const rows = labels.map((l) => {
    if (!hasOwnSize(l)) return { cant: [], notes: [] };
    const z = sizeOf(wrap, l), k = sizeKey(z);
    if (!memo.has(k)) { const r = checkWrap(z); memo.set(k, { cant: r.cant.map(forRow), notes: r.notes.filter((n) => n !== UNTESTED && !n.startsWith('Space between cuts')).map(forRow) }); }
    return memo.get(k);
  });
  const rowsBad = rows.filter((r) => r.cant.length).length, ok = base.ok && !rowsBad;
  const layout = ok ? wrapLayout(labels, wrap) : { pages: [], uniform: true, per: 0 };
  const sheet = !ok ? { marks: labels.map(() => ({ before: '', split: '' })), total: tabList(labels).length, sheets: 0, open: 0 }
    : layout.uniform ? sheetMarks(labels, layout.per) : marksFromPages(labels, layout.pages);
  return { ...base, ok, rows, rowsBad, layout, sheet, mixed: !layout.uniform, listOk: base.ok };
}

// ---------- text (CC-R14 to CC-R21) ----------
const SHORT = [[/<->/g, '↔'], [/->/g, '→'], [/<-/g, '←'], [/\*/g, '·']];
export const fixSymbols = (t) => SHORT.reduce((s, [re, ch]) => s.replace(re, ch), String(t));

export function faces(g, B) {
  const mg = 0.1 * g.H;
  return [[B + g.band + mg, g.P - mg], [g.P + g.W + mg, g.L - B - g.band - mg]];
}

// measure(text, weight) gives width in ems. Sizes are in mm.
export function textLayout(l1Raw, l2Raw, g, B, measure) {
  const l1 = String(l1Raw || '').trim().toUpperCase(), l2 = String(l2Raw || '').trim();
  const [[a, b]] = faces(g, B), wide = b - a, HP = g.H - 2 * B;
  const fit = (t, w, max) => Math.min(max, wide / (measure(t, w) || 1));
  const out = { l1, l2, s1: 0, s2: 0, y1: 0, y2: 0, small: '' };
  if (l1 && l2) {
    out.s1 = fit(l1, 700, 0.3 * HP); out.s2 = fit(l2, 600, 0.19 * HP);
    out.y1 = -0.02 * HP; out.y2 = 0.25 * HP;
  } else if (l1 || l2) {
    const t = l1 || l2, w = l1 ? 700 : 600, s = fit(t, w, 0.42 * HP);
    if (l1) { out.s1 = s; out.y1 = s * 0.36; } else { out.s2 = s; out.y2 = s * 0.36; }
  }
  if (l1 && out.s1 < FLOOR_MM) out.small = 'Line 1';
  else if (l2 && out.s2 < FLOOR_MM) out.small = 'Line 2';
  return out;
}

// ---------- types (CC-R24 to CC-R29) ----------
export const slug = () => 't' + Math.random().toString(36).slice(2, 9);

export function nextColour(types) {
  const used = new Set(types.map((t) => t.color.toUpperCase()));
  return (PALETTE.find((p) => !used.has(p.hex)) || PALETTE[5]).hex;
}

export function removeType(state, id) {
  if (id === OTHER) return 0;
  let moved = 0;
  state.labels.forEach((l) => { if (l.typeId === id) { l.typeId = OTHER; moved++; } });
  state.types = state.types.filter((t) => t.id !== id);
  return moved;
}

export const typeNameError = (types, name, id) => {
  const n = String(name).trim();
  if (!n) return 'A type needs a name.';
  if (n.length > 16) return 'A type name holds up to 16 characters.';
  if (types.some((t) => t.id !== id && t.name.toLowerCase() === n.toLowerCase())) return `There's already a type called ${n}.`;
  return '';
};

// ---------- numbered runs (CC-R60 to CC-R64) ----------
export function runNumbers(start, count) {
  const hi = start + count - 1, width = Math.max(2, String(hi).length);
  return Array.from({ length: count }, (_, i) => String(start + i).padStart(width, '0'));
}

export function nextStart(labels, prefix) {
  const p = prefix.toUpperCase(); let top = 0;
  labels.forEach((l) => {
    const t = (l.l1 || '').toUpperCase();
    if (t.startsWith(p)) { const m = t.slice(p.length).match(/^\d+$/); if (m) top = Math.max(top, +m[0]); }
  });
  return top + 1;
}

export function makeRun({ prefix, start, count, perNumber, typeId }) {
  return runNumbers(start, count).map((n) => ({ l1: `${prefix}${n}`, l2: '', typeId, qty: perNumber }));
}

export function runClashes(labels, run) {
  const have = new Set(labels.map((l) => (l.l1 || '').toUpperCase()));
  return run.filter((r) => have.has(r.l1.toUpperCase())).map((r) => r.l1);
}

// ---------- spreadsheets (CC-R65 to CC-R71) ----------
export function parseCsv(text) {
  const t = String(text).replace(/^﻿/, ''), rows = []; let row = [], cell = '', q = false;
  const delim = (t.split('\n')[0].match(/;/g) || []).length > (t.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export const BAD_COLUMNS = "That file has no Line 1 or Line 2 column.";

// Turns a table into candidate labels, skipping and naming rows that break a rule.
export function readTable(table) {
  const head = (table[0] || []).map((h) => String(h).trim().toLowerCase());
  const col = (n) => head.indexOf(n), c1 = col('line 1'), c2 = col('line 2'), ct = col('type'), cq = col('quantity');
  const cc = col('colour') >= 0 ? col('colour') : col('color');
  const anyCol = (names) => names.map(col).find((k) => k >= 0) ?? -1;
  const cd = anyCol(['cable ⌀', 'cable ø', 'cable dia', 'cable diameter', 'diameter', 'dia']), cw = anyCol(['label width', 'width']);
  if (c1 < 0 && c2 < 0) return { error: BAD_COLUMNS, rows: [], skipped: [] };
  const rows = [], skipped = [], notes = [];
  table.slice(1).forEach((r, i) => {
    const n = i + 2, get = (k) => (k < 0 ? '' : String(r[k] ?? '').trim());
    if (!r.some((v) => String(v ?? '').trim())) return;
    const l1 = fixSymbols(get(c1)), l2 = fixSymbols(get(c2)), type = get(ct), q = get(cq), raw = get(cc), color = parseColour(raw);
    if (l1.length > 24) return skipped.push(`Row ${n}: Line 1 is over 24 characters.`);
    if (l2.length > 36) return skipped.push(`Row ${n}: Line 2 is over 36 characters.`);
    if (type.length > 16) return skipped.push(`Row ${n}: Type is over 16 characters.`);
    const qty = q === '' ? 2 : Number(q);
    if (!Number.isInteger(qty) || qty < 0 || qty > 99) return skipped.push(`Row ${n}: Quantity must be a whole number from 0 to 99.`);
    // A wrong size would print a label that doesn't fit, so it skips the row (CC-R141, CC-R142)
    const size = {};
    for (const [k, c] of [['d', cd], ['w', cw]]) {
      const raw = get(c); if (!raw) continue;
      const m = raw.match(/^(\d+(?:[.,]\d+)?)\s*(?:mm)?$/i), v = m ? parseFloat(m[1].replace(',', '.')) : NaN, r = WRAP_RANGES[k];
      if (!(v >= r.min && v <= r.max)) return skipped.push(`Row ${n}: ${r.name} must be ${r.min} to ${r.max} mm.`);
      size[k] = v;
    }
    // A bad colour never costs the label (CC-R74)
    if (raw && !color) notes.push(`Row ${n}: Colour "${raw}" isn't a palette name or hex. The label was added with its type's colour.`);
    rows.push({ l1, l2, type, qty, color, n, ...size });
  });
  return { rows, skipped, notes };
}

// Palette name in any case, or six hex digits with or without # (CC-R72). Blank or unreadable gives ''.
export function parseColour(v) {
  const t = String(v ?? '').trim();
  const p = PALETTE.find((x) => x.name.toLowerCase() === t.toLowerCase());
  if (p) return p.hex;
  const m = t.match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/i);
  if (!m) return '';
  const h = m[1].length === 3 ? [...m[1]].map((x) => x + x).join('') : m[1];
  return `#${h.toUpperCase()}`;
}
const colourName = (h) => (PALETTE.find((p) => p.hex === h) || { name: h }).name;
export const isPaletteColour = (h) => PALETTE.some((p) => p.hex.toUpperCase() === String(h).toUpperCase());

// Type names hold 16 characters and are unique: the base gives way to the suffix (CC-R73)
function typeName(types, base, suffix = '') {
  const fit = (b, s) => (s ? `${b.slice(0, 16 - s.length - 1).trimEnd()} ${s}` : b.slice(0, 16));
  const taken = (n) => types.some((t) => t.name.toLowerCase() === n.toLowerCase());
  let name = fit(base, suffix);
  for (let i = 2; taken(name); i++) name = fit(suffix ? `${base} ${suffix}` : base, String(i));
  return name;
}

// Works out the labels, new types and type colours. Nothing changes until the result is applied.
export function planImport(state, read) {
  const types = state.types.map((t) => ({ ...t })), added = [], notes = [...(read.notes || [])], set = new Map(), variants = new Map(), used = [];
  const make = (name, color) => { const t = { id: slug(), name, color }; types.push(t); added.push(name); if (color) set.set(t.id, color); return t; };
  const labels = read.rows.map((r) => {
    let t;
    if (!r.type) {
      // A colour with no Type never recolours Other (CC-R75)
      t = !r.color ? types.find((x) => x.id === OTHER)
        : types.find((x) => x.color.toUpperCase() === r.color) || make(typeName(types, colourName(r.color)), r.color);
    } else {
      t = types.find((x) => x.name.toLowerCase() === r.type.toLowerCase()) || make(r.type, r.color || nextColour(types));
      if (r.color && !set.has(t.id)) { set.set(t.id, r.color); t.color = r.color; }
      else if (r.color && set.get(t.id) !== r.color) {
        // A second colour for the same Type starts its own type (CC-R73)
        const key = `${t.id}|${r.color}`;
        if (!variants.has(key)) variants.set(key, make(typeName(types, t.name, colourName(r.color)), r.color));
        t = variants.get(key);
      }
    }
    if (r.color) used.push(r.color);
    return { l1: r.l1, l2: r.l2, typeId: t.id, qty: r.qty, ...(r.d != null ? { d: r.d } : {}), ...(r.w != null ? { w: r.w } : {}) };
  });
  const before = new Map(state.types.map((t) => [t.id, t.color]));
  const recoloured = types.filter((t) => before.has(t.id) && before.get(t.id).toUpperCase() !== t.color.toUpperCase())
    .map((t) => ({ name: t.name, from: colourName(before.get(t.id)), color: t.color }));
  const custom = used.some((h) => !isPaletteColour(h));
  const row = (s) => +(s.match(/^Row (\d+)/) || [, 0])[1];
  notes.sort((a, b) => row(a) - row(b));
  const sized = labels.filter((l) => l.d != null || l.w != null).length;
  return { labels, types, added, recoloured, custom, notes, skipped: read.skipped, sized };
}

// ---------- .xlsx, read locally with no library ----------
const decode = (s) => s.replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unzip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf); let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not a zip');
  const count = v.getUint16(e + 10, true); let p = v.getUint32(e + 16, true);
  const files = new Map(), td = new TextDecoder();
  for (let i = 0; i < count; i++) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = td.decode(u8.subarray(p + 46, p + 46 + nl));
    const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
    files.set(name, { method, data: u8.subarray(start, start + size) });
    p += 46 + nl + xl + cl;
  }
  return async (name) => {
    const f = files.get(name); if (!f) return '';
    return td.decode(f.method ? await inflate(f.data) : f.data);
  };
}

export const OLD_XLS = "That's an older or protected Excel file. Save it as .xlsx or .csv, then open it again.";

export async function readXlsx(buf) {
  const u8 = new Uint8Array(buf);
  if (u8[0] === 0xd0 && u8[1] === 0xcf) throw new Error(OLD_XLS);
  const get = await unzip(buf);
  const shared = [...(await get('xl/sharedStrings.xml')).matchAll(/<si>([\s\S]*?)<\/si>/g)]
    .map((m) => decode([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join('')));
  const book = await get('xl/workbook.xml'), rels = await get('xl/_rels/workbook.xml.rels');
  const rid = (book.match(/<sheet\b[^>]*r:id="([^"]+)"/) || [])[1];
  const rel = [...rels.matchAll(/<Relationship\b[^>]*>/g)].map((m) => m[0]).find((r) => r.includes(`Id="${rid}"`)) || '';
  const target = (rel.match(/Target="([^"]+)"/) || [, 'worksheets/sheet1.xml'])[1].replace(/^\/?(xl\/)?/, '');
  const xml = await get('xl/' + target);
  const colIndex = (ref) => [...ref.replace(/\d/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  const table = [];
  for (const row of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
    const r = [];
    for (const c of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = (c[1].match(/r="([A-Z]+\d+)"/) || [])[1], t = (c[1].match(/t="(\w+)"/) || [])[1], body = c[2] || '';
      if (!ref) continue;
      const v = (body.match(/<v>([\s\S]*?)<\/v>/) || [])[1], is = [...body.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join('');
      r[colIndex(ref)] = t === 's' ? shared[+v] ?? '' : t === 'inlineStr' ? decode(is) : decode(v ?? '');
    }
    table.push(Array.from(r, (x) => x ?? ''));
  }
  return table;
}

// ---------- saved lists (CC-R50 to CC-R53) ----------
// A label's own wrap sizes, kept only when set and in range (CC-R151)
const ownSize = (l) => ({ ...(inRange(l.d, 'd') ? { d: l.d } : {}), ...(inRange(l.w, 'w') ? { w: l.w } : {}) });
const OLD_COLOURS = { '#d9a30b': 'Gold', '#c8462c': 'Red', '#2f6f8f': 'Blue', '#3d7a4a': 'Green', '#7a4fa0': 'Purple', '#2b2d31': 'Charcoal' };

export function readList(o) {
  if (!o || typeof o !== 'object' || !Array.isArray(o.labels)) throw new Error('not a list');
  const num = (v, k) => { const f = parseFloat(v), r = RANGES[k]; return isFinite(f) && f >= r.min && f <= r.max ? f : DEFAULTS[k]; };
  const src = o.inputs || { H: o.H, d: o.d, s: o.slack, B: o.border, G: o.gap };
  const inputs = { H: num(src.H, 'H'), d: num(src.d, 'd'), s: num(src.s, 's'), B: num(src.B, 'B'), G: num(src.G, 'G') };
  const text = (v, n) => String(v ?? '').slice(0, n);
  // Style and wrap sizes; a file from before wrap labels reads as Flag (CC-R139)
  const ws = o.wrap && typeof o.wrap === 'object' ? o.wrap : {}, wn = (k) => { const f = parseFloat(ws[k]), r = WRAP_RANGES[k]; return isFinite(f) && f >= r.min && f <= r.max ? f : WRAP_DEFAULTS[k]; };
  const style = o.style === 'wrap' ? 'wrap' : 'flag', wrap = { w: wn('w'), d: wn('d'), o: wn('o'), B: wn('B'), G: wn('G') };
  if (Array.isArray(o.types)) {
    const types = o.types.map((t) => ({ id: text(t.id, 40) || slug(), name: text(t.name, 16), color: /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : hex('Charcoal') }));
    if (!types.some((t) => t.id === OTHER)) types.push(startTypes()[4]);
    const ids = new Set(types.map((t) => t.id));
    return { style, inputs, wrap, types, labels: o.labels.map((l) => ({ l1: text(l.l1, 24), l2: text(l.l2, 36), typeId: ids.has(l.typeId) ? l.typeId : OTHER, qty: clampQty(l.qty), ...ownSize(l), ...(KEY_RE.test(l.k || '') ? { k: l.k } : {}) })) };
  }
  // The prototype had colours and no types: each colour in use becomes a type named after it (CC-R52)
  const types = [], other = startTypes()[4];
  const labels = o.labels.map((l) => {
    const name = OLD_COLOURS[String(l.color || '').toLowerCase()] || 'Charcoal', id = name.toLowerCase();
    if (!types.some((t) => t.id === id)) types.push({ id, name, color: hex(name) });
    return { l1: text(l.l1, 24), l2: text(l.l2, 36), typeId: id, qty: clampQty(l.qty) };
  });
  types.push(other);
  return { style, inputs, wrap, types, labels };
}

export const writeList = (s) => ({ version: 1, style: s.style === 'wrap' ? 'wrap' : 'flag', inputs: s.inputs, wrap: s.wrap || { ...WRAP_DEFAULTS }, types: s.types, labels: s.labels });

// ---------- GitHub storage: keys, compare and merge (CC-R107 to CC-R111) ----------
const KEY_RE = /^[a-z0-9]{8,24}$/;
// A hidden key on each label, so it matches across devices however its text changes (CC-R108)
export const labelKey = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join('') + Date.now().toString(36).slice(-4);
export function withKeys(labels) { for (const l of labels) if (!KEY_RE.test(l.k || '')) l.k = labelKey(); return labels; }
// cable-ctrl.json is Export list with every label keyed (CC-R107)
export const listDoc = (s) => writeList({ style: s.style, inputs: { ...s.inputs }, wrap: { ...(s.wrap || WRAP_DEFAULTS) }, types: s.types.map((t) => ({ ...t })), labels: withKeys(s.labels).map((l) => ({ ...l })) });
export const readDoc = (o) => { const r = readList(o); withKeys(r.labels); return writeList(r); };

const stable = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((y) => [y, x[y]])) : x));
export const same = (a, b) => stable(a) === stable(b);
const clone = (v) => JSON.parse(JSON.stringify(v));
const byKey = (list, key) => new Map((list || []).map((x) => [x[key], x]));
const LISTS = [['labels', 'k'], ['types', 'id']];
const INPUT_KEYS = ['H', 'd', 's', 'B', 'G'], WRAP_KEYS = ['w', 'd', 'o', 'B', 'G'];
const FIELD_NAMES = { l1: 'Line 1', l2: 'Line 2', typeId: 'Type', qty: 'Quantity', name: 'Name', color: 'Colour', d: 'Cable ⌀', w: 'Label width' };
const labelName = (l) => (l.l1 || l.l2 || 'A blank label');

// What changed between two copies, for the commit message and the waiting count (CC-R110, CC-R112)
export function diffLists(base, cur) {
  const d = { added: [], changed: [], removed: [], types: 0, size: 0, style: 0, wrap: 0 };
  const B = byKey(base?.labels, 'k'), C = byKey(cur?.labels, 'k');
  for (const [k, x] of C) { if (!B.has(k)) d.added.push(labelName(x)); else if (!same(B.get(k), x)) d.changed.push(labelName(x)); }
  for (const [k, x] of B) if (!C.has(k)) d.removed.push(labelName(x));
  if (!same(base?.types, cur?.types)) d.types = 1;
  d.size = INPUT_KEYS.filter((f) => !same(base?.inputs?.[f], cur?.inputs?.[f])).length;
  d.style = same(base?.style || 'flag', cur?.style || 'flag') ? 0 : 1;
  d.wrap = WRAP_KEYS.filter((f) => !same(base?.wrap?.[f], cur?.wrap?.[f])).length;
  d.total = d.added.length + d.changed.length + d.removed.length + d.types + d.size + d.style + d.wrap;
  return d;
}
export function listCommitMessage(base, cur) {
  if (!base) return 'Cable Ctrl: first list';
  const d = diffLists(base, cur), parts = [], n = (a, w) => `${a.length === 1 ? a[0] : `${a.length} labels`} ${w}`;
  if (d.added.length) parts.push(n(d.added, 'added'));
  if (d.changed.length) parts.push(n(d.changed, 'changed'));
  if (d.removed.length) parts.push(n(d.removed, 'removed'));
  if (d.types) parts.push('types changed');
  if (d.style) parts.push(`style set to ${cur.style === 'wrap' ? 'Wrap' : 'Flag'}`);
  if (d.size) parts.push('tab size changed');
  if (d.wrap) parts.push('wrap size changed');
  return `Cable Ctrl: ${parts.join(', ') || 'no changes'}`;
}

// Three-way merge, field by field. Where both changed the same field, this device's value stays
// for now and the field is listed for the person to choose (CC-R111, CC-S19).
export function mergeLists(base, local, remote) {
  base = base || { labels: [], types: [], inputs: {} };
  const out = {}, conflicts = [];
  for (const [kind, key] of LISTS) {
    const B = byKey(base[kind], key), L = byKey(local[kind], key), R = byKey(remote[kind], key), list = [];
    const order = [...(remote[kind] || []).map((x) => x[key]), ...(local[kind] || []).map((x) => x[key]).filter((k) => !R.has(k))];
    for (const k of order) {
      const b = B.get(k), l = L.get(k), r = R.get(k);
      if (l && !r) { if (!b || !same(l, b)) list.push(l); continue; } // removed there: kept only if changed here
      if (r && !l) { if (!b || !same(r, b)) list.push(r); continue; }
      if (same(l, r) || same(r, b)) { list.push(l); continue; }
      if (same(l, b)) { list.push(r); continue; }
      const m = {};
      for (const f of new Set([...Object.keys(l), ...Object.keys(r)])) {
        const lv = l[f], rv = r[f], bv = b?.[f];
        if (same(lv, rv) || same(rv, bv)) m[f] = lv;
        else if (same(lv, bv)) m[f] = rv;
        else { m[f] = lv; conflicts.push({ kind, key: k, field: f, local: lv, remote: rv, label: `${kind === 'labels' ? labelName(b || l) : `${(b || l).name} type`} · ${FIELD_NAMES[f] || f}` }); }
      }
      list.push(m);
    }
    out[kind] = clone(list);
  }
  // Sizes and style merge field by field, like labels (CC-R111, CC-R139)
  const pick = (lv, rv, bv, onBoth) => (same(lv, rv) || same(rv, bv) ? lv : same(lv, bv) ? rv : (onBoth(), lv));
  for (const [kind, keys, ranges, word] of [['inputs', INPUT_KEYS, RANGES, 'Tab size'], ['wrap', WRAP_KEYS, WRAP_RANGES, 'Wrap size']]) {
    out[kind] = {};
    for (const f of keys) {
      const lv = local[kind]?.[f], rv = remote[kind]?.[f], bv = base[kind]?.[f];
      out[kind][f] = pick(lv, rv, bv, () => conflicts.push({ kind, key: f, field: f, local: lv, remote: rv, label: `${word} · ${ranges[f].name}` }));
    }
  }
  const ls = local.style || 'flag', rs = remote.style || 'flag', bs = base.style || 'flag';
  out.style = pick(ls, rs, bs, () => conflicts.push({ kind: 'style', key: 'style', field: 'style', local: ls, remote: rs, label: 'Label style' }));
  if (!out.types.some((t) => t.id === OTHER)) out.types.push(startTypes()[4]);
  const ids = new Set(out.types.map((t) => t.id));
  for (const l of out.labels) if (!ids.has(l.typeId)) l.typeId = OTHER; // a type removed on one side
  return { list: { version: 1, style: out.style, inputs: out.inputs, wrap: out.wrap, types: out.types, labels: out.labels }, conflicts };
}
// CC-S19: apply the person's choice for one field
export function resolveListConflict(list, cf, keep) {
  const v = clone(keep === 'remote' ? cf.remote : cf.local) ?? null;
  if (cf.kind === 'style') { list.style = v; return; }
  if (cf.kind === 'inputs' || cf.kind === 'wrap') { list[cf.kind][cf.field] = v; return; }
  const key = cf.kind === 'labels' ? 'k' : 'id', x = list[cf.kind].find((y) => y[key] === cf.key);
  if (x) x[cf.field] = v;
}

// ---------- file names and zip (CC-R40, CC-R41) ----------
export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
const kindOf = (style) => (style === 'wrap' ? 'wraps' : 'tabs');
export const sheetName = (i, n, d, style) => `cable-${kindOf(style)}-90x170-${localDate(d)}-sheet-${i + 1}-of-${n}.png`;
export const listName = (d) => `cable-tabs-list-${localDate(d)}.json`;
export const zipName = (d, style) => `cable-${kindOf(style)}-90x170-${localDate(d)}.zip`;

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (u8) => { let c = 0xffffffff; for (const b of u8) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

// PNGs are already compressed, so the zip only stores them.
export function makeZip(files) {
  const te = new TextEncoder(), parts = [], central = []; let off = 0;
  const w = (n, ...vals) => { const b = new DataView(new ArrayBuffer(n)); let p = 0; for (const [v, s] of vals) { s === 2 ? b.setUint16(p, v, true) : b.setUint32(p, v, true); p += s; } return new Uint8Array(b.buffer); };
  for (const f of files) {
    const name = te.encode(f.name), crc = crc32(f.data), n = f.data.length;
    const head = w(30, [0x04034b50, 4], [20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2], [crc, 4], [n, 4], [n, 4], [name.length, 2], [0, 2]);
    parts.push(head, name, f.data);
    central.push(w(46, [0x02014b50, 4], [20, 2], [20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2], [crc, 4], [n, 4], [n, 4], [name.length, 2], [0, 2], [0, 2], [0, 2], [0, 2], [0, 4], [off, 4]), name);
    off += head.length + name.length + n;
  }
  const cdSize = central.reduce((a, b) => a + b.length, 0);
  const end = w(22, [0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [cdSize, 4], [off, 4], [0, 2]);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}

// Run: node --test test/
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as c from '../site/core.js';

const near = (a, b, e = 0.05) => assert.ok(Math.abs(a - b) <= e, `${a} is not near ${b}`);
const inputs = (o = {}) => ({ ...c.DEFAULTS, ...o });
const emWidth = (t) => t.length * 0.55; // stands in for canvas text measuring

test('CC-A01 default readout', () => {
  const g = c.geom(inputs());
  near(g.W, 23.5); near(g.L, 55.9); near(g.P, 16.2); near(g.N, 6.2);
});

test('CC-A02 default sheet holds 12 flat tabs', () => {
  const cap = c.capacity(c.geom(inputs()), inputs());
  assert.equal(cap.n, 12); assert.equal(cap.rot, false);
});

test('CC-A04 file name uses the local date', () => {
  const evening = new Date(2026, 10, 1, 21, 0);
  assert.equal(c.sheetName(0, 2, evening), 'cable-tabs-90x170-2026-11-01-sheet-1-of-2.png');
});

test('CC-A05 13 tabs at 12 per sheet', () => {
  const labels = [{ qty: 12 }, { qty: 1 }];
  const s = c.sheetMarks(labels, 12);
  assert.equal(s.marks[1].before, 'Sheet 2'); assert.equal(s.open, 11); assert.equal(s.sheets, 2);
});

test('CC-A06 CC-E01 largest tab turns, 3 per sheet', () => {
  const cap = c.capacity(c.geom(inputs({ H: 24, d: 9 })), inputs({ H: 24, d: 9 }));
  assert.equal(cap.rot, true); assert.equal(cap.n, 3);
  near(c.geom(inputs({ H: 24, d: 9 })).L, 107.4);
});

test('CC-A07 no quantities means no sheets', () => {
  assert.equal(c.sheetMarks([{ qty: 0 }, { qty: 0 }], 12).total, 0);
});

test('CC-A08 long line 2 flags Line 2', () => {
  const g = c.geom(inputs());
  assert.equal(c.textLayout('ETH', 'Router 2.5G port → Studio desk hub', g, 1.5, emWidth).small, 'Line 2');
  assert.equal(c.textLayout('ETH', 'Short', g, 1.5, emWidth).small, '');
});

test('CC-A09 typed symbols', () => {
  assert.equal(c.fixSymbols('ETH * MAC -> HUB'), 'ETH · MAC → HUB');
  assert.equal(c.fixSymbols('A <-> B <- C'), 'A ↔ B ← C');
});

test('CC-A10 a list survives export and import', () => {
  const s = { inputs: inputs({ H: 12 }), types: c.startTypes(), labels: c.exampleLabels() };
  assert.deepEqual(c.readList(JSON.parse(JSON.stringify(c.writeList(s)))), { style: 'flag', inputs: s.inputs, wrap: c.WRAP_DEFAULTS, types: s.types, labels: s.labels });
});

test('CC-A11 prototype list imports with one type per colour', () => {
  const r = c.readList({ H: 10, d: 7, slack: 1.5, border: 1.5, gap: 4, labels: [
    { l1: 'ETH · LAN', l2: 'Office', color: '#7a4fa0', qty: 2 }, { l1: 'PWR', l2: '', color: '#3d7a4a', qty: 2 }, { l1: 'ETH 2', l2: '', color: '#7a4fa0', qty: 1 }] });
  assert.deepEqual(r.types.map((t) => t.name), ['Purple', 'Green', 'Other']);
  assert.equal(r.labels[2].typeId, 'purple'); assert.equal(r.labels[0].l1, 'ETH · LAN');
});

test('CC-A12 a non-list file is refused', () => {
  assert.throws(() => c.readList({ hello: 1 })); assert.throws(() => c.readList(null));
});

test('CC-A27 recolouring is by type: labels hold no colour', () => {
  const l = c.exampleLabels();
  assert.ok(l.every((x) => !('color' in x)));
});

test('CC-A28 CC-A29 removing a type moves labels to Other; Other stays', () => {
  const s = { types: c.startTypes(), labels: [{ typeId: 'hdmi' }, { typeId: 'hdmi' }, { typeId: 'hdmi' }, { typeId: 'usb' }] };
  assert.equal(c.removeType(s, 'hdmi'), 3);
  assert.equal(s.labels[0].typeId, 'other'); assert.ok(!s.types.some((t) => t.id === 'hdmi'));
  assert.equal(c.removeType(s, 'other'), 0); assert.ok(s.types.some((t) => t.id === 'other'));
});

test('CC-A32 numbered run', () => {
  const r = c.makeRun({ prefix: 'ETH-', start: 1, count: 24, perNumber: 2, typeId: 'ethernet' });
  assert.equal(r.length, 24); assert.equal(r[0].l1, 'ETH-01'); assert.equal(r[23].l1, 'ETH-24'); assert.equal(r[0].qty, 2); assert.equal(r[0].l2, '');
});

test('CC-A33 start picks up after the last number', () => {
  const r = c.makeRun({ prefix: 'ETH-', start: 1, count: 24, perNumber: 2, typeId: 'ethernet' });
  assert.equal(c.nextStart(r, 'ETH-'), 25);
});

test('CC-A34 numbers pad to the highest', () => {
  assert.deepEqual(c.runNumbers(95, 10).slice(0, 1).concat(c.runNumbers(95, 10).slice(-1)), ['095', '104']);
});

test('CC-R64 clashes are found', () => {
  const have = [{ l1: 'ETH-03' }];
  assert.deepEqual(c.runClashes(have, c.makeRun({ prefix: 'ETH-', start: 1, count: 4, perNumber: 2, typeId: 'x' })), ['ETH-03']);
});

const state = () => ({ types: c.startTypes(), labels: [] });

test('CC-A35 the template reads correctly', async () => {
  const buf = readFileSync(new URL('../site/cable-ctrl-template.xlsx', import.meta.url));
  const table = await c.readXlsx(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
  assert.deepEqual(table[0].slice(0, 5), ['Line 1', 'Line 2', 'Type', 'Colour', 'Quantity']);
  const plan = c.planImport(state(), c.readTable(table));
  assert.equal(plan.skipped.length, 0); assert.ok(plan.labels.length >= 3);
  assert.equal(plan.labels[0].l2, 'Dock → Laptop');
});

test('CC-A36 columns in any order', () => {
  const r = c.readTable(c.parseCsv('quantity,TYPE,Line 2,Line 1\n3,USB,"Dock, left",USB · A\n'));
  assert.deepEqual(r.rows[0], { l1: 'USB · A', l2: 'Dock, left', type: 'USB', qty: 3, color: '', n: 2 });
});

test('CC-A37 a bad row is skipped and named', () => {
  const r = c.readTable([['Line 1'], ['X'.repeat(30)], ['OK']]);
  assert.deepEqual(r.skipped, ['Row 2: Line 1 is over 24 characters.']); assert.equal(r.rows.length, 1);
});

test('CC-A38 an unknown type is created with an unused colour', () => {
  const plan = c.planImport(state(), c.readTable([['Line 1', 'Type'], ['A', 'Fiber']]));
  assert.deepEqual(plan.added, ['Fiber']);
  assert.equal(plan.types.at(-1).color, '#D1492F'); // Red is the one unused start colour
});

test('CC-A39 blank quantity is 2', () => {
  assert.equal(c.readTable([['Line 1', 'Quantity'], ['A', '']]).rows[0].qty, 2);
});

test('CC-A64 a new type takes its row colour', () => {
  const plan = c.planImport(state(), c.readTable([['Line 1', 'Type', 'Colour'], ['A', 'Fiber', 'red']]));
  assert.equal(plan.types.find((t) => t.name === 'Fiber').color, '#D1492F');
  assert.deepEqual(plan.recoloured, []);
});

test('CC-A65 an existing type is recoloured, labels follow', () => {
  const plan = c.planImport(state(), c.readTable([['Line 1', 'Type', 'Colour'], ['A', 'usb', '3a93c9']]));
  assert.equal(plan.types.find((t) => t.id === 'usb').color, '#3A93C9');
  assert.deepEqual(plan.recoloured, [{ name: 'USB', from: 'Gold', color: '#3A93C9' }]);
  assert.equal(plan.labels[0].typeId, 'usb');
});

test('CC-A66 a second colour for a type starts its own type', () => {
  const plan = c.planImport(state(), c.readTable([['Line 1', 'Type', 'Colour'], ['A', 'USB', 'Red'], ['B', 'USB', 'Blue'], ['C', 'USB', 'blue']]));
  assert.equal(plan.types.find((t) => t.id === 'usb').color, '#D1492F');
  const v = plan.types.find((t) => t.name === 'USB Blue');
  assert.equal(v.color, '#3A93C9'); assert.deepEqual(plan.added, ['USB Blue']);
  assert.deepEqual(plan.labels.map((l) => l.typeId), ['usb', v.id, v.id]);
});

test('CC-A70 short hex reads as long hex', () => {
  assert.equal(c.parseColour('#F00'), '#FF0000'); assert.equal(c.parseColour('12ab34'), '#12AB34');
  assert.equal(c.parseColour('#12AB3'), ''); assert.equal(c.parseColour('navy'), '');
});

test('CC-A71 a colour with no type joins the type of that colour', () => {
  const plan = c.planImport(state(), c.readTable([['Line 1', 'Colour'], ['A', 'Blue']]));
  assert.equal(plan.labels[0].typeId, 'ethernet');
  assert.equal(plan.types.find((t) => t.id === 'other').color, '#2B2D31'); assert.deepEqual(plan.added, []);
});

test('CC-A72 a colour with no type and no match makes a colour type', () => {
  const plan = c.planImport(state(), c.readTable([['Line 1', 'Colour'], ['A', '#12AB34'], ['B', '12ab34']]));
  const t = plan.types.find((x) => x.name === '#12AB34');
  assert.ok(t); assert.equal(plan.labels[1].typeId, t.id); assert.deepEqual(plan.added, ['#12AB34']); assert.equal(plan.custom, true);
});

test('CC-A73 long type names shorten and stay unique', () => {
  const plan = c.planImport(state(), c.readTable([['Line 1', 'Type', 'Colour'], ['A', 'Ethernet cables', 'Gold'], ['B', 'Ethernet cables', 'Blue']]));
  assert.ok(plan.types.some((t) => t.name === 'Ethernet ca Blue'));
  assert.ok(plan.types.every((t) => t.name.length <= 16));
  const s2 = { types: [...c.startTypes(), { id: 'x', name: 'USB Blue', color: '#000000' }], labels: [] };
  const p2 = c.planImport(s2, c.readTable([['Line 1', 'Type', 'Colour'], ['A', 'USB', 'Red'], ['B', 'USB', 'Blue']]));
  assert.ok(p2.added[0] !== 'USB Blue' && p2.added[0].length <= 16, p2.added[0]);
});

test('CC-A67 a bad colour keeps the label', () => {
  const read = c.readTable([['Line 1', 'Type', 'Colour'], ['A', 'USB', 'Bleu']]);
  assert.equal(read.rows.length, 1);
  assert.deepEqual(read.notes, ['Row 2: Colour "Bleu" isn\'t a palette name or hex. The label was added with its type\'s colour.']);
  assert.equal(c.planImport(state(), read).types.find((t) => t.id === 'usb').color, '#E3AE00');
});

test('CC-A68 Color reads like Colour, and no column changes nothing', () => {
  const plan = c.planImport(state(), c.readTable([['Line 1', 'Type', 'Color'], ['A', 'Fiber', 'Green']]));
  assert.equal(plan.types.find((t) => t.name === 'Fiber').color, '#1F6B3F');
  const none = c.planImport(state(), c.readTable([['Line 1', 'Type'], ['A', 'USB']]));
  assert.deepEqual(none.recoloured, []); assert.deepEqual(none.notes, []);
});

test('CC-A69 a custom hex is taken and flagged', () => {
  const plan = c.planImport(state(), c.readTable([['Line 1', 'Type', 'Colour'], ['A', 'Audio', '#12ab34']]));
  assert.equal(plan.types.find((t) => t.name === 'Audio').color, '#12AB34'); assert.equal(plan.custom, true);
});

test('CC-A41 an old xls is refused with a fix', async () => {
  await assert.rejects(c.readXlsx(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]).buffer), { message: c.OLD_XLS });
});

test('bad columns are named', () => {
  assert.equal(c.readTable([['Name', 'Thing'], ['a', 'b']]).error, c.BAD_COLUMNS);
});

test('CC-A44 CC-A45 cant print names a fix that passes', () => {
  const r = c.checkDesign(inputs({ H: 8, B: 3 }));
  assert.equal(r.verdict, "Can't print");
  assert.equal(r.cant[0], 'With a 3 mm border, an 8 mm tab has no printed neck left. Lower Cut border to 1.9, or raise Tab height to 11.4.');
  assert.ok(c.checkDesign(inputs({ H: 8, B: 1.9 })).ok); assert.ok(c.checkDesign(inputs({ H: 11.4, B: 3 })).ok);
});

test('CC-A46 close spacing is a note', () => {
  const r = c.checkDesign(inputs({ G: 2 }));
  assert.equal(r.verdict, 'Prints · 1 note'); assert.ok(r.ok);
});

test('CC-A47 margin grows with the border', () => {
  const i = inputs({ B: 3, H: 12 });
  assert.equal(c.margin(i.B), 3); assert.ok(c.capacity(c.geom(i), i).n > 0); assert.ok(c.checkDesign(i).ok);
});

test('CC-A56 defaults are recognised', () => {
  assert.ok(c.isDefault(inputs())); assert.ok(!c.isDefault(inputs({ H: 12 })));
});

test('CC-A57 big flag on a thin cable', () => {
  const r = c.checkDesign(inputs({ H: 16, d: 2 }));
  assert.equal(r.verdict, 'Prints · 1 note');
  assert.equal(r.notes[0], 'This flag is big for a thin cable and may droop. Lower Tab height to 12.5, or raise Max cable ⌀.');
  assert.deepEqual(c.checkDesign(inputs({ H: 12.5, d: 2 })).notes, []);
});

test('CC-A58 tab narrower than the cable', () => {
  const r = c.checkDesign(inputs({ H: 8, d: 9 }));
  assert.ok(r.notes.includes('This tab is narrower than the cable is thick. Raise Tab height to 9.'));
});

test('CC-A59 tight slack is a note', () => {
  const r = c.checkDesign(inputs({ s: 0.5 }));
  assert.equal(r.notes[0], 'Slack under 1 mm makes the wrap tight. Raise it to 1.5, or print one tab to check.'); assert.ok(r.ok);
});

test('CC-R80 default verdict', () => {
  assert.equal(c.checkDesign(inputs()).verdict, 'Prints · 12 per sheet');
});

test('CC-R02 ranges', () => {
  assert.equal(c.rangeError('H', 30), "Tab height can't be 30. Enter 8 to 24 mm.");
  assert.equal(c.rangeError('H', 10), '');
});

test('CC-R41 zip is a readable archive', async () => {
  const blob = c.makeZip([{ name: 'a.png', data: new Uint8Array([1, 2, 3]) }]);
  const u8 = new Uint8Array(await blob.arrayBuffer());
  assert.equal(new DataView(u8.buffer).getUint32(0, true), 0x04034b50);
});

// ---------- wrap labels (CC-R120 to CC-R139) ----------
const wrapIn = (o = {}) => ({ ...c.WRAP_DEFAULTS, ...o });

test('CC-A82 switching style keeps every label, type, quantity and the flag sizes', () => {
  const s = { style: 'flag', inputs: inputs({ H: 12 }), wrap: wrapIn(), types: c.startTypes(), labels: c.exampleLabels() };
  const before = JSON.stringify({ inputs: s.inputs, types: s.types, labels: s.labels });
  const asWrap = c.readList(JSON.parse(JSON.stringify(c.writeList({ ...s, style: 'wrap' }))));
  assert.equal(asWrap.style, 'wrap');
  const back = c.readList(JSON.parse(JSON.stringify(c.writeList({ ...asWrap, style: 'flag' }))));
  assert.equal(back.style, 'flag');
  assert.equal(JSON.stringify({ inputs: back.inputs, types: back.types, labels: back.labels }), before);
});

test('CC-A83 wrap defaults: h 21.85, bar 5, 18 per sheet', () => {
  const r = c.checkWrap(wrapIn());
  near(r.g.H, 21.85, 0.005); assert.equal(r.g.bar, 5); assert.equal(r.per, 18);
  near(r.g.tw, 14); near(r.g.th, 17.35, 0.005);
  assert.equal(r.verdict, 'Prints · 1 note'); assert.deepEqual(r.notes, [c.UNTESTED]);
});

test('CC-A84 d 6, two lines: two copies in equal bands, none in the overlap', () => {
  const g = c.wrapGeom(wrapIn()), t = c.wrapText('usb · dock', 'Dock → Laptop', g, emWidth);
  assert.equal(t.n, 2); assert.equal(t.l1, 'USB · DOCK');
  const b = g.th / 2;
  t.copies.forEach((cp, k) => {
    const top = g.o + k * b;
    assert.ok(cp.y1 - t.s1 >= top - 1e-9 && cp.y2 <= top + b + 1e-9, `copy ${k + 1} stays in its band`);
    assert.ok(cp.y1 - t.s1 >= g.o, 'no text in the overlap');
  });
  near(t.copies[1].y1 - t.copies[0].y1, b, 1e-9);
});

test('CC-A85 d 6, one line: three copies', () => {
  assert.equal(c.wrapText('ETH-01', '', c.wrapGeom(wrapIn()), emWidth).n, 3);
  assert.equal(c.wrapText('', 'Router → Desk', c.wrapGeom(wrapIn()), emWidth).n, 3);
});

test('CC-A86 d 2: one copy', () => {
  const g = c.wrapGeom(wrapIn({ d: 2 }));
  assert.equal(c.wrapText('ETH-01', '', g, emWidth).n, 1);
  assert.equal(c.wrapText('USB', 'Dock → Laptop', g, emWidth).n, 1);
});

test('CC-E12 d 2, two lines: one copy in a 4.8 band, flagged small', () => {
  const g = c.wrapGeom(wrapIn({ d: 2 })), t = c.wrapText('USB', 'Dock → Laptop', g, emWidth);
  near(g.th, 4.78, 0.01); assert.equal(t.n, 1); assert.equal(t.small, 'Line 2');
});

test('CC-A87 d 6, w 25: clear 2:1 tube, 3/8 in (9.5 mm), cut to 31', () => {
  const h = c.heatShrink(wrapIn());
  assert.equal(h.tube.name, '3/8 in'); assert.equal(h.tube.open, 9.5); assert.equal(h.cut, 31);
  assert.equal(h.text, '3/8 in · 9.5 mm');
  assert.match(h.advice, /^Clear 2:1 tube\. Cut it 31 mm long/);
});

test('CC-A88 d 3 and d 12: 3/16 in and 3/4 in', () => {
  assert.equal(c.heatShrink(wrapIn({ d: 3 })).tube.name, '3/16 in');
  assert.equal(c.heatShrink(wrapIn({ d: 12 })).tube.name, '3/4 in');
  assert.equal(c.heatShrink(wrapIn({ d: 12 })).tube.open, 19.1);
});

test('CC-R135 every d from 2 to 15 has a standard size, and none fitting gives the limits', () => {
  for (let d = 2; d <= 15; d += 0.1) assert.ok(c.heatShrink(wrapIn({ d })).tube, `d ${d.toFixed(1)}`);
  const none = c.heatShrink(wrapIn({ d: 6 }), c.TUBES.filter((t) => t.name !== '3/8 in' && t.name !== '1/2 in' && t.name !== '3/4 in' && t.name !== '1 in'));
  assert.equal(none.tube, null);
  assert.equal(none.advice, 'No standard size fits. Use a 2:1 tube at least 6.9 mm across before shrinking and no more than 6 after.');
});

test('CC-A89 w 12: Can\'t print, naming a width that passes', () => {
  const r = c.checkWrap(wrapIn({ w: 12 }));
  assert.equal(r.verdict, "Can't print"); assert.ok(!r.ok);
  assert.equal(r.cant[0], 'A 12 mm label leaves 3 mm for text after the colour bar. Raise Label width to 15.');
  assert.ok(c.checkWrap(wrapIn({ w: 15 })).ok);
  const b3 = c.checkWrap(wrapIn({ w: 12, B: 3 })), fix = +b3.cant[0].match(/to ([\d.]+)\.$/)[1];
  assert.ok(c.checkWrap(wrapIn({ w: fix, B: 3 })).ok && !c.checkWrap(wrapIn({ w: fix - 0.1, B: 3 })).ok);
});

test('CC-A90 d 2: prints with notes, including the cut-size note', () => {
  const r = c.checkWrap(wrapIn({ d: 2 }));
  assert.ok(r.ok); assert.equal(r.verdict, 'Prints · 2 notes');
  assert.equal(r.notes[0], 'This label is 9.3 mm tall, which may be too small for the PixCut to cut cleanly. Raise Cable ⌀ to 2.3, or Overlap to 3.8.');
  assert.ok(c.wrapGeom(wrapIn({ d: 2.3 })).H >= 10 && c.wrapGeom(wrapIn({ d: 2, o: 3.8 })).H >= 10);
});

test('CC-R137 the twist, seam and gap notes', () => {
  assert.match(c.checkWrap(wrapIn({ w: 60, d: 2 })).notes.join(' '), /twist as it wraps\. Lower Label width to 27\.8\./);
  assert.match(c.checkWrap(wrapIn({ o: 2, B: 1.5 })).notes.join(' '), /white gap at the seam\. Raise Overlap to 3, or lower Cut border to 1\./);
  assert.match(c.checkWrap(wrapIn({ G: 2 })).notes.join(' '), /under the tested 4 mm/);
});

test('CC-A91 30 wraps: two sheets with wrap names', () => {
  const per = c.checkWrap(wrapIn()).per, m = c.sheetMarks([{ qty: 30 }], per), day = new Date(2026, 11, 2, 9);
  assert.equal(m.sheets, 2);
  assert.equal(c.sheetName(0, 2, day, 'wrap'), 'cable-wraps-90x170-2026-12-02-sheet-1-of-2.png');
  assert.equal(c.sheetName(1, 2, day, 'wrap'), 'cable-wraps-90x170-2026-12-02-sheet-2-of-2.png');
  assert.equal(c.zipName(day, 'wrap'), 'cable-wraps-90x170-2026-12-02.zip');
  assert.equal(c.sheetName(0, 2, day, 'flag'), 'cable-tabs-90x170-2026-12-02-sheet-1-of-2.png');
  assert.deepEqual([Math.round(90 * 300 / 25.4), Math.round(170 * 300 / 25.4)], [1063, 2008]);
});

test('CC-A95 both lines empty: the colour bar only', () => {
  const t = c.wrapText('', '', c.wrapGeom(wrapIn()), emWidth);
  assert.equal(t.n, 0); assert.deepEqual(t.copies, []);
});

test('CC-E11 d 15, w 60 fits, and the readout says how many', () => {
  const r = c.checkWrap(wrapIn({ d: 15, w: 60 }));
  near(r.g.H, 50.1, 0.05); assert.ok(r.ok); assert.ok(r.per > 0);
});

test('CC-E14 and CC-R139: an x0.0.7 list reads as Flag with the wrap defaults', () => {
  const old = { version: 1, inputs: inputs(), types: c.startTypes(), labels: c.exampleLabels() };
  const r = c.readList(old);
  assert.equal(r.style, 'flag'); assert.deepEqual(r.wrap, c.WRAP_DEFAULTS);
  const bad = c.readList({ ...old, style: 'spiral', wrap: { w: 99, d: 'x', o: 2 } });
  assert.equal(bad.style, 'flag'); assert.deepEqual(bad.wrap, { ...c.WRAP_DEFAULTS, o: 2 });
});

test('CC-R122 wrap ranges', () => {
  assert.equal(c.rangeError('w', 61, c.WRAP_RANGES), "Label width can't be 61. Enter 12 to 60 mm.");
  assert.equal(c.rangeError('d', 15, c.WRAP_RANGES), '');
  assert.ok(c.isWrapDefault(wrapIn())); assert.ok(!c.isWrapDefault(wrapIn({ w: 30 })));
});

// ---------- per-label wrap sizes (CC-R140 to CC-R151) ----------
const lab = (l1, d, w, qty = 2) => ({ l1, l2: '', typeId: 'other', qty, ...(d != null ? { d } : {}), ...(w != null ? { w } : {}) });
const mixedList = () => [lab('USB · DOCK', 4), lab('USB · DECK', 4), lab('ETH · DESK'), lab('ETH · TV'), lab('ETH · NAS'), lab('HDMI · TV', 8), lab('PWR · DESK', 9, 30)];

test('CC-A96 the template has Cable ⌀ and Label width after Quantity, with examples', async () => {
  const b = readFileSync(new URL('../site/cable-ctrl-template.xlsx', import.meta.url));
  const t = await c.readXlsx(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  assert.deepEqual(t[0], ['Line 1', 'Line 2', 'Type', 'Colour', 'Quantity', 'Cable ⌀', 'Label width']);
  const r = c.readTable(t);
  assert.deepEqual(r.skipped, []); assert.ok(r.rows.some((x) => x.d != null) && r.rows.some((x) => x.w != null) && r.rows.some((x) => x.d == null));
});

test('CC-A97 a Cable dia column with 6, 6.5 mm and blank', () => {
  const r = c.readTable([['line 1', 'Cable dia'], ['A', '6'], ['B', '6.5 mm'], ['C', '']]);
  assert.deepEqual(r.rows.map((x) => x.d), [6, 6.5, undefined]);
  const plan = c.planImport({ types: c.startTypes(), labels: [] }, r);
  assert.deepEqual(plan.labels.map((l) => l.d), [6, 6.5, undefined]); assert.equal(plan.sized, 2);
  assert.equal(c.sizeOf(c.WRAP_DEFAULTS, plan.labels[2]).d, 6);
  for (const h of ['Cable ⌀', 'Diameter', 'DIA', 'cable diameter']) assert.equal(c.readTable([['Line 1', h], ['A', '9']]).rows[0].d, 9, h);
  assert.equal(c.readTable([['Line 1', 'Width'], ['A', '30']]).rows[0].w, 30);
});

test('CC-A98 a row with Cable ⌀ 20 is skipped and named', () => {
  const r = c.readTable([['Line 1', 'Cable ⌀', 'Label width'], ['A', '6', ''], ['B', '20', ''], ['C', 'thick', ''], ['D', '', '70']]);
  assert.deepEqual(r.rows.map((x) => x.l1), ['A']);
  assert.deepEqual(r.skipped, ['Row 3: Cable ⌀ must be 2 to 15 mm.', 'Row 4: Cable ⌀ must be 2 to 15 mm.', 'Row 5: Label width must be 12 to 60 mm.']);
});

test('CC-A99 a label at ⌀ 9 is 25 × 31.3 while the list stays 21.8', () => {
  const g = c.wrapGeom(c.sizeOf(c.WRAP_DEFAULTS, lab('A', 9)));
  near(g.W, 25); near(g.H, 31.3); near(c.checkWrap(c.WRAP_DEFAULTS).g.H, 21.85, 0.005);
});

test('CC-A100 a label of its own ⌀ 2 and width 12 can\'t print; clearing its size fixes it', () => {
  const list = mixedList(); list[6] = lab('PWR · DESK', 2, 12);
  const r = c.checkWrapList(c.WRAP_DEFAULTS, list);
  assert.ok(r.listOk); assert.ok(!r.ok); assert.equal(r.rowsBad, 1);
  assert.equal(r.rows[6].cant[0], 'A 12 mm label leaves 3 mm for text after the colour bar. Raise its width to 15.');
  assert.match(r.rows[6].notes[0], /Raise its ⌀ to 2\.3/);
  assert.equal(r.verdict, 'Prints · 1 note'); assert.deepEqual(r.layout.pages, []);
  delete list[6].d; delete list[6].w;
  assert.ok(c.checkWrapList(c.WRAP_DEFAULTS, list).ok);
});

test('CC-A101 mixed sizes fill rows in list order, nothing overlapping, inside the margin', () => {
  const list = [lab('A', 3, null, 10), lab('B', 9, null, 10)], W = c.WRAP_DEFAULTS, r = c.checkWrapList(W, list);
  assert.ok(r.mixed); assert.ok(r.ok);
  const all = r.layout.pages.flat(); assert.equal(all.length, 20);
  assert.deepEqual(all.map((t) => t.lab.l1), [...Array(10).fill('A'), ...Array(10).fill('B')]);
  const m = c.margin(W.B);
  r.layout.pages.forEach((p) => p.forEach((a, i) => {
    const A = { x0: a.cx - a.g.W / 2, x1: a.cx + a.g.W / 2, y0: a.cy - a.g.H / 2, y1: a.cy + a.g.H / 2 };
    assert.ok(A.x0 >= m - 1e-9 && A.y0 >= m - 1e-9 && A.x1 <= c.SHEET.W - m + 1e-9 && A.y1 <= c.SHEET.H - m + 1e-9, 'inside the margin');
    p.slice(i + 1).forEach((b) => {
      const B = { x0: b.cx - b.g.W / 2, x1: b.cx + b.g.W / 2, y0: b.cy - b.g.H / 2, y1: b.cy + b.g.H / 2 };
      assert.ok(A.x1 + W.G <= B.x0 + 1e-9 || B.x1 + W.G <= A.x0 + 1e-9 || A.y1 + W.G <= B.y0 + 1e-9 || B.y1 + W.G <= A.y0 + 1e-9, 'G apart');
    });
  }));
  assert.equal(r.sheet.sheets, r.layout.pages.length); assert.equal(r.sheet.open, null);
  assert.equal(r.sheet.marks[0].before, 'Sheet 1');
});

test('CC-A102 heat shrink lists ⌀ 9 · 1/2 in and ⌀ 3 · 3/16 in with counts', () => {
  const hs = c.heatShrinkList(c.WRAP_DEFAULTS, [lab('A', 3, null, 10), lab('B', 9, null, 10)]);
  assert.deepEqual(hs.map((x) => [x.d, x.tube.name, x.n, x.cut]), [[9, '1/2 in', 10, 31], [3, '3/16 in', 10, 31]]);
  const w = c.heatShrinkList(c.WRAP_DEFAULTS, [lab('A', 9, 30), lab('B', 9)]);
  assert.deepEqual(w.map((x) => [x.d, x.w, x.cut]), [[9, 30, 36], [9, 25, 31]]);
});

test('CC-A103 a label keeps its own ⌀ when the list changes or resets', () => {
  const l = lab('A', 9);
  assert.equal(c.sizeOf({ ...c.WRAP_DEFAULTS, d: 4 }, l).d, 9);
  assert.equal(c.sizeOf(c.WRAP_DEFAULTS, l).d, 9);
  assert.equal(c.sizeOf({ ...c.WRAP_DEFAULTS, d: 4 }, lab('B')).d, 4);
});

test('CC-A105 a list with no per-label sizes lays out as x0.0.8', () => {
  const r = c.checkWrapList(c.WRAP_DEFAULTS, c.exampleLabels());
  assert.ok(!r.mixed); assert.equal(r.layout.per, 18);
  assert.deepEqual(r.sheet, c.sheetMarks(c.exampleLabels(), 18));
  const t30 = c.checkWrapList(c.WRAP_DEFAULTS, [lab('A', null, null, 30)]);
  assert.deepEqual(t30.layout.pages.map((p) => p.length), [18, 12]);
  const cap = c.capacity({ L: 25, H: Math.PI * 6 + 3 }, c.WRAP_DEFAULTS), first = t30.layout.pages[0][0];
  near(first.cx, (90 - (cap.cols * 25 + (cap.cols - 1) * 4)) / 2 + 12.5, 1e-9);
});

test('CC-R151 a label\'s sizes survive export, and bad ones are dropped', () => {
  const s = { style: 'wrap', inputs: inputs(), wrap: c.WRAP_DEFAULTS, types: c.startTypes(), labels: [lab('A', 9, 30), lab('B'), { ...lab('C'), d: 99, w: 'x' }] };
  const back = c.readList(JSON.parse(JSON.stringify(c.writeList(s))));
  assert.deepEqual(back.labels.map((l) => [l.d, l.w]), [[9, 30], [undefined, undefined], [undefined, undefined]]);
  assert.ok(!('d' in back.labels[1]));
});

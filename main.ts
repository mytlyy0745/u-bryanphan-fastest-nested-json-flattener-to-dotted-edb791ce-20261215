// Fastest Nested JSON Flattener to Dotted CSV (Node 22, plain JS in main.ts).
// Two passes over one JSON.parse, walking a column trie: each key path is a
// node {name, pos, kids} built once, so neither pass concatenates dotted
// names or hashes long strings per leaf -- both just look the short key up
// in the parent node's null-prototype kids map (safe for __proto__ /
// constructor keys). A node can be both a leaf column and a branch (a key
// that is a value in one row and an object in another); a dotted key and
// the same nested path are different nodes sharing one column, deduped by
// name when the node first registers as a leaf; empty objects name no
// column. Names are sorted with JS default sort() (UTF-16 order) and each
// leaf node's pos is remapped to its final position. Pass 2 fills one
// reused fields array per row (only touched slots are reset); sparse rows
// (touched*3 < columns) are built from the sorted touched positions plus
// slices of one comma run instead of joining every empty slot, dense rows
// join the array. Rows append to a rope string written out in a single
// writeFileSync. Arrays stay compact JSON.stringify text; null/missing
// are empty; a field is quoted exactly when it holds a comma, quote, LF or
// CR, inner quotes doubled; every line ends with LF, [] yields a single LF.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const files = readdirSync(inDir);
let name = files[0];
for (let i = 0; i < files.length; i++) if (files[i].endsWith('.in')) { name = files[i]; break; }
const rows = JSON.parse(readFileSync(inDir + '/' + name, 'utf8'));
const names = [];
const nameIdx = Object.create(null);
const leafNodes = [];
const NEED = /[",\n\r]/;
const stringify = JSON.stringify;
function esc(s) { return NEED.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s; }
const root = { name: '', pos: -1, kids: Object.create(null) };
function collect(obj, node) {
  const kids = node.kids;
  for (const k in obj) {
    const v = obj[k];
    let child = kids[k];
    if (child === undefined) {
      child = { name: node.name ? node.name + '.' + k : k, pos: -1, kids: Object.create(null) };
      kids[k] = child;
    }
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) collect(v, child);
    else if (child.pos < 0) {
      let t = nameIdx[child.name];
      if (t === undefined) { t = names.length; nameIdx[child.name] = t; names.push(child.name); }
      child.pos = t;
      leafNodes.push(child);
    }
  }
}
for (let r = 0; r < rows.length; r++) collect(rows[r], root);
const sorted = names.slice().sort();
const ncols = sorted.length;
const remap = new Int32Array(ncols);
for (let p = 0; p < ncols; p++) remap[nameIdx[sorted[p]]] = p;
for (let i = 0; i < leafNodes.length; i++) leafNodes[i].pos = remap[leafNodes[i].pos];
const header = new Array(ncols);
for (let p = 0; p < ncols; p++) header[p] = esc(sorted[p]);
const fields = new Array(ncols).fill('');
const touched = [];
function fill(obj, node) {
  const kids = node.kids;
  for (const k in obj) {
    const v = obj[k];
    const child = kids[k];
    if (v !== null && typeof v === 'object') {
      if (Array.isArray(v)) { const p = child.pos; fields[p] = esc(stringify(v)); touched.push(p); }
      else fill(v, child);
    } else {
      const p = child.pos;
      fields[p] = v === null ? '' : typeof v === 'string' ? esc(v) : String(v);
      touched.push(p);
    }
  }
}
const COMMA = ','.repeat(ncols);
const parts = [];
let out = header.join(',') + '\n';
for (let r = 0; r < rows.length; r++) {
  fill(rows[r], root);
  if (touched.length * 3 < ncols) {
    if (touched.length <= 32) { for (let j = 1; j < touched.length; j++) { const v = touched[j]; let q = j - 1; while (q >= 0 && touched[q] > v) { touched[q + 1] = touched[q]; q--; } touched[q + 1] = v; } }
    else touched.sort((x, y) => x - y);
    let cursor = 0;
    for (let j = 0; j < touched.length; j++) {
      const p = touched[j];
      parts.push(COMMA.slice(0, p - cursor + (j ? 1 : 0)), fields[p]);
      cursor = p + 1;
    }
    parts.push(COMMA.slice(0, ncols - cursor - (touched.length ? 0 : 1)), '\n');
    out += parts.join('');
    parts.length = 0;
  } else out += fields.join(',') + '\n';
  for (let j = 0; j < touched.length; j++) fields[touched[j]] = '';
  touched.length = 0;
}
writeFileSync(outDir + '/' + name.slice(0, -3) + '.out', out);

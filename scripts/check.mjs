// Validates OPF documents against the JSON Schema (§9) and the semantic rules (§10.2),
// and checks that SPEC.md Appendix A matches examples/minimal.opf.json.
//
//   node scripts/check.mjs [file.opf.json ...]     (default: examples/*.opf.json)
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import Ajv2020 from 'ajv/dist/2020.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const schema = JSON.parse(readFileSync(join(root, 'schema/opf.schema.json'), 'utf8'));
const validate = new Ajv2020({ allErrors: true, strict: true, strictRequired: false }).compile(schema);

const CONTOUR_PROPS = ['internalLines', 'internalCutouts', 'sewLines', 'stripeReferences', 'plaidReferences', 'gradeReferences'];
const POINT_PROPS = ['turnPoints', 'curvePoints', 'drillHoles'];

function contourIndices(c) {
  const out = [c.start];
  for (const s of c.segments) {
    if (s.type === 'lines') out.push(...s.to);
    else out.push(s.c1, s.c2, s.to);
  }
  return out;
}

/** Semantic rules of SPEC.md §10.2. Returns a list of messages. */
export function semanticErrors(doc) {
  const errors = [];
  const sizeRun = new Set(doc.sizes);
  const byId = new Map();
  const byName = new Map();

  for (const [pi, piece] of doc.pieces.entries()) {
    const where = `pieces[${pi}] (${piece.name})`;
    if (piece.id !== undefined) {
      if (byId.has(piece.id)) errors.push(`${where}: duplicate id "${piece.id}" (rule 5)`);
      byId.set(piece.id, piece);
    }
    byName.set(piece.name, [...(byName.get(piece.name) ?? []), piece]);

    for (const [size, snap] of Object.entries(piece.sizes)) {
      const at = `${where} size ${size}`;
      if (!sizeRun.has(size)) errors.push(`${at}: size not in document sizes (rule 4)`);
      if (snap.vertices.length % 2 !== 0) errors.push(`${at}: odd number of vertex coordinates (rule 1)`);
      if (!snap.boundary.closed) errors.push(`${at}: boundary is not closed (rule 3)`);

      const n = snap.vertices.length / 2;
      const contours = [snap.boundary, ...CONTOUR_PROPS.flatMap((p) => snap[p])];
      if (snap.grainLine) contours.push(snap.grainLine);
      if (snap.mirrorLine) contours.push(snap.mirrorLine);
      if (snap.qualityValidation) contours.push(...Object.values(snap.qualityValidation).flat());
      const indices = [
        ...contours.flatMap(contourIndices),
        ...POINT_PROPS.flatMap((p) => snap[p]),
        ...snap.notches.map((x) => x.vertex),
      ];
      const bad = indices.filter((i) => i >= n);
      if (bad.length) errors.push(`${at}: vertex index ${bad[0]} out of range (pool has ${n}) (rule 2)`);
    }
  }

  const resolve = (ref, at) => {
    if (byId.has(ref)) return byId.get(ref);
    const named = byName.get(ref) ?? [];
    if (named.length !== 1) {
      errors.push(`${at}: piece reference "${ref}" resolves to ${named.length} pieces (rule 6)`);
      return undefined;
    }
    return named[0];
  };

  const contourAt = (snap, ref) =>
    ref.property === 'boundary' ? snap.boundary : snap[ref.property]?.[ref.index];

  const checkContourRef = (piece, ref, at) => {
    for (const [size, snap] of Object.entries(piece.sizes)) {
      if (!contourAt(snap, ref)) errors.push(`${at}: contour ${JSON.stringify(ref)} missing in size ${size} (rule 7)`);
    }
  };

  for (const [si, seam] of (doc.sewing ?? []).entries()) {
    for (const side of ['first', 'second']) {
      const s = seam[side];
      const at = `sewing[${si}].${side}`;
      const piece = resolve(s.piece, at);
      if (!piece) continue;
      checkContourRef(piece, s.contour, at);
      const open = Object.values(piece.sizes).some((snap) => contourAt(snap, s.contour)?.closed === false);
      if (open && (s.reversed ? s.start < s.end : s.start > s.end)) {
        errors.push(`${at}: start/end order invalid on an open contour (rule 8)`);
      }
    }
  }

  const styleIds = new Set();
  for (const [i, st] of (doc.topstitchStyles ?? []).entries()) {
    if (styleIds.has(st.id)) errors.push(`topstitchStyles[${i}]: duplicate id "${st.id}" (rule 5)`);
    styleIds.add(st.id);
  }
  for (const [ti, ts] of (doc.topstitching ?? []).entries()) {
    const at = `topstitching[${ti}]`;
    if (ts.target) {
      const piece = resolve(ts.target.piece, `${at}.target`);
      if (piece && ts.target.contour) checkContourRef(piece, ts.target.contour, `${at}.target`);
    }
    if (ts.style !== undefined && !styleIds.has(ts.style)) errors.push(`${at}: unknown style "${ts.style}" (rule 9)`);
  }
  return errors;
}

let failed = false;
const report = (file, errors) => {
  if (errors.length) {
    failed = true;
    console.error(`✗ ${file}`);
    for (const e of errors) console.error(`    ${e}`);
  } else console.log(`✓ ${file}`);
};

const args = process.argv.slice(2);
const files = args.length
  ? args
  : readdirSync(join(root, 'examples'))
      .filter((f) => f.endsWith('.opf.json'))
      .map((f) => join(root, 'examples', f));

for (const file of files) {
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  const name = relative(root, file);
  if (!validate(doc)) {
    report(name, validate.errors.map((e) => `schema: ${e.instancePath || '/'} ${e.message}`));
  } else report(name, semanticErrors(doc));
}

if (!args.length) {
  // SPEC.md Appendix A must embed examples/minimal.opf.json.
  const spec = readFileSync(join(root, 'SPEC.md'), 'utf8');
  const appendix = spec.split('## Appendix A')[1]?.split('\n## ')[0] ?? '';
  const block = appendix.match(/```json\n([\s\S]*?)\n```/);
  const example = JSON.parse(readFileSync(join(root, 'examples/minimal.opf.json'), 'utf8'));
  const inSync = block && isDeepStrictEqual(JSON.parse(block[1]), example);
  report('SPEC.md Appendix A matches examples/minimal.opf.json', inSync ? [] : ['appendix differs from the example file']);

  // The version stated in SPEC.md must match the example documents.
  const stated = spec.match(/\*\*Version (\d+\.\d+\.\d+)\*\*/)?.[1];
  report(`SPEC.md version ${stated} matches examples`, stated === example.version ? [] : [`example has ${example.version}`]);
}

process.exit(failed ? 1 : 0);

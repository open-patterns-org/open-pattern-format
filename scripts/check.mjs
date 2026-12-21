// Validates OPF documents against the JSON Schema of their version (SPEC.md §10) and the
// semantic rules (§11.2), including classification values against the taxonomy (§9.4).
// Without arguments it also checks the repository's own consistency: SPEC.md Appendix A
// matches examples/minimal.opf.json, and TAXONOMY.md matches taxonomy/opf-taxonomy.json.
//
//   node scripts/check.mjs [file.opf.json ...]     (default: examples/*.opf.json)
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import Ajv2020 from 'ajv/dist/2020.js';
import { BEGIN, END, renderTables } from './taxonomy-tables.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false });

// One schema per format version, named by its $id (…/opf-<version>.json).
const validators = new Map();
for (const f of readdirSync(join(root, 'schema')).filter((f) => f.endsWith('.json'))) {
  const schema = JSON.parse(readFileSync(join(root, 'schema', f), 'utf8'));
  const version = schema.$id.match(/opf-(\d+\.\d+\.\d+)\.json$/)[1];
  validators.set(version, ajv.compile(schema));
}

// One taxonomy per taxonomy version.
const taxonomies = new Map();
for (const f of readdirSync(join(root, 'taxonomy')).filter((f) => f.endsWith('.json'))) {
  const t = JSON.parse(readFileSync(join(root, 'taxonomy', f), 'utf8'));
  taxonomies.set(t.version, t);
}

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

/** Semantic rules of SPEC.md §11.2. Returns { errors, warnings }. */
export function semanticErrors(doc) {
  const errors = [];
  const warnings = [];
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

  // Recommendation (§5.4): boundaries run counter-clockwise. Reported, not an error.
  let clockwise = 0;
  let boundaries = 0;
  for (const piece of doc.pieces) {
    for (const snap of Object.values(piece.sizes)) {
      const idx = contourIndices(snap.boundary);
      let area = 0;
      for (let i = 0; i < idx.length; i++) {
        const [a, b] = [idx[i], idx[(i + 1) % idx.length]];
        area += snap.vertices[2 * a] * snap.vertices[2 * b + 1] - snap.vertices[2 * b] * snap.vertices[2 * a + 1];
      }
      boundaries++;
      if (area < 0) clockwise++;
    }
  }
  if (clockwise) warnings.push(`${clockwise} of ${boundaries} boundaries run clockwise; counter-clockwise is recommended (§5.4)`);

  // Rule 10: garments.
  const garmentIds = new Set();
  for (const [i, g] of (doc.garments ?? []).entries()) {
    if (garmentIds.has(g.id)) errors.push(`garments[${i}]: duplicate id "${g.id}" (rule 5)`);
    garmentIds.add(g.id);
  }
  for (const [pi, piece] of doc.pieces.entries()) {
    const where = `pieces[${pi}] (${piece.name})`;
    if (piece.garment !== undefined && !garmentIds.has(piece.garment)) {
      errors.push(`${where}: garment "${piece.garment}" is not in garments (rule 10)`);
    }
    if (piece.garment === undefined && garmentIds.size > 1) {
      errors.push(`${where}: needs a garment, the document has ${garmentIds.size} garments (rule 10)`);
    }
  }

  // Rules 11 and 12: classification values.
  const classified = [
    ...doc.pieces.filter((p) => p.classification).map((p, i) => ['piece', `pieces (${p.name})`, p.classification]),
    ...(doc.garments ?? []).filter((g) => g.classification).map((g) => ['garment', `garments (${g.id})`, g.classification]),
  ];
  if (classified.length && doc.taxonomy === undefined) {
    errors.push('document has classifications but no taxonomy (rule 11)');
  } else if (classified.length) {
    const t = taxonomies.get(doc.taxonomy);
    if (!t) warnings.push(`taxonomy ${doc.taxonomy} is unknown to this checker: classification values not checked`);
    else errors.push(...classificationErrors(t, classified));
  }
  return { errors, warnings };
}

const ext = (v) => typeof v === 'string' && v.startsWith('x-');

/** Rule 12: every value is defined by the taxonomy (roles within their group), or is an x- extension. */
function classificationErrors(t, classified) {
  const errors = [];
  const groups = new Map(t.pieceGroups.map((g) => [g.id, new Set(g.roles.map((r) => r.id))]));
  const values = (attrs) => new Map(Object.entries(attrs).map(([k, a]) => [k, new Set(a.values.map((v) => v.id))]));
  const pieceAttrs = values(t.pieceAttributes);
  const garmentAttrs = values(t.garmentAttributes);
  const categories = new Set(t.garmentCategory.values.map((v) => v.id));

  for (const [kind, at, c] of classified) {
    const bad = (what) => errors.push(`${at}: ${what} is not in taxonomy ${t.version} (rule 12)`);
    if (kind === 'piece') {
      if (!ext(c.group) && !groups.has(c.group)) bad(`group "${c.group}"`);
      else if (c.role !== undefined && !ext(c.role) && !ext(c.group) && !groups.get(c.group).has(c.role)) {
        bad(`role "${c.role}" of group "${c.group}"`);
      }
    } else if (c.category !== undefined && !ext(c.category) && !categories.has(c.category)) {
      bad(`category "${c.category}"`);
    }
    const known = kind === 'piece' ? pieceAttrs : garmentAttrs;
    for (const [k, v] of Object.entries(c.attributes ?? {})) {
      if (ext(k)) continue;
      if (!known.has(k)) bad(`${kind} attribute "${k}"`);
      else if (!ext(v) && !known.get(k).has(v)) bad(`value "${v}" of ${kind} attribute "${k}"`);
    }
  }
  return errors;
}

let failed = false;
const report = (file, errors, warnings = []) => {
  if (errors.length) {
    failed = true;
    console.error(`✗ ${file}`);
    for (const e of errors) console.error(`    ${e}`);
  } else console.log(`✓ ${file}`);
  for (const w of warnings) console.log(`    ! ${w}`);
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
  const validate = validators.get(doc.version);
  if (!validate) {
    report(name, [`unknown OPF version "${doc.version}" (known: ${[...validators.keys()].join(', ')})`]);
  } else if (!validate(doc)) {
    report(name, validate.errors.map((e) => `schema ${doc.version}: ${e.instancePath || '/'} ${e.message}`));
  } else {
    const { errors, warnings } = semanticErrors(doc);
    report(`${name} (OPF ${doc.version})`, errors, warnings);
  }
}

if (!args.length) {
  // SPEC.md Appendix A must embed examples/minimal.opf.json.
  const spec = readFileSync(join(root, 'SPEC.md'), 'utf8');
  const appendix = spec.split('## Appendix A')[1]?.split('\n## ')[0] ?? '';
  const block = appendix.match(/```json\r?\n([\s\S]*?)\r?\n```/);
  const example = JSON.parse(readFileSync(join(root, 'examples/minimal.opf.json'), 'utf8'));
  const inSync = block && isDeepStrictEqual(JSON.parse(block[1]), example);
  report('SPEC.md Appendix A matches examples/minimal.opf.json', inSync ? [] : ['appendix differs from the example file']);

  // The version stated in SPEC.md must match the example documents.
  const stated = spec.match(/\*\*Version (\d+\.\d+\.\d+)\*\*/)?.[1];
  report(`SPEC.md version ${stated} matches examples`, stated === example.version ? [] : [`example has ${example.version}`]);

  // The current schema is the one SPEC.md specifies.
  const current = JSON.parse(readFileSync(join(root, 'schema/opf.schema.json'), 'utf8'));
  report('schema/opf.schema.json is the SPEC.md version', current.$id.endsWith(`opf-${stated}.json`) ? [] : [current.$id]);

  // TAXONOMY.md: version and generated tables match taxonomy/opf-taxonomy.json.
  const taxonomy = JSON.parse(readFileSync(join(root, 'taxonomy/opf-taxonomy.json'), 'utf8'));
  const tmd = readFileSync(join(root, 'TAXONOMY.md'), 'utf8');
  const generated = tmd.split(BEGIN)[1]?.split(END)[0]?.trim();
  const tErrors = [];
  if (generated !== renderTables(taxonomy).trim()) tErrors.push('tables out of date: run node scripts/taxonomy-tables.mjs');
  if (tmd.match(/\*\*Version (\d+\.\d+\.\d+)\*\*/)?.[1] !== taxonomy.version) tErrors.push('version differs');
  if (!taxonomy.$id.endsWith(`opf-taxonomy-${taxonomy.version}.json`)) tErrors.push(`$id ${taxonomy.$id} does not name the version`);
  if (example.taxonomy !== taxonomy.version) tErrors.push(`example uses taxonomy ${example.taxonomy}`);
  report(`TAXONOMY.md matches taxonomy/opf-taxonomy.json (${taxonomy.version})`, tErrors);
}

process.exit(failed ? 1 : 0);

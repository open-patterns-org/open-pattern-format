/**
 * Validation of OPF documents (SPEC.md §11): the JSON Schema of the document's version (§10),
 * then the semantic rules of §11.2, including classification values against the taxonomy (§9.4).
 */
import { Ajv2020, type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import { schemas } from './generated/schemas.js';
import { taxonomies as knownTaxonomies } from './generated/taxonomies.js';
import { OPF_VERSIONS } from './generated/versions.js';
import type { Taxonomy } from './taxonomy-types.js';

export interface ValidationResult {
  /** True when the document conforms: no schema errors and no rule violations. */
  valid: boolean;
  /** The document's `version`, if it has one. */
  version?: string;
  /** Violations of the schema or of a MUST rule. Each names its rule, e.g. "(rule 6)". */
  errors: string[];
  /** Departures from recommendations, and checks that could not be made. */
  warnings: string[];
}

export interface ValidateOptions {
  /** Additional taxonomy versions to check classification values against. */
  taxonomies?: Taxonomy[];
}

const ajv = new Ajv2020({ allErrors: true, strict: true, strictRequired: false });
const compiled = new Map<string, ValidateFunction>();

function schemaFor(version: string): ValidateFunction | undefined {
  if (!(OPF_VERSIONS as readonly string[]).includes(version)) return undefined;
  let fn = compiled.get(version);
  if (!fn) {
    fn = ajv.compile(schemas[version as keyof typeof schemas]);
    compiled.set(version, fn);
  }
  return fn;
}

/** The message of a schema error, with the property or the values it is about where Ajv leaves them out. */
function schemaMessage({ keyword, message, params }: ErrorObject): string {
  switch (keyword) {
    case 'additionalProperties':
      return `${message}: ${JSON.stringify(params.additionalProperty)}`;
    case 'propertyNames':
      return `${message}: ${JSON.stringify(params.propertyName)}`;
    case 'enum':
      return `${message}: ${params.allowedValues.map((v: unknown) => JSON.stringify(v)).join(', ')}`;
    case 'const':
      return `${message}: ${JSON.stringify(params.allowedValue)}`;
    default:
      return message ?? keyword;
  }
}

/** Validate a parsed OPF document: schema first, then the semantic rules. */
export function validate(doc: unknown, options: ValidateOptions = {}): ValidationResult {
  const version = (doc as { version?: unknown } | null)?.version;
  if (typeof version !== 'string') {
    return { valid: false, errors: ['document has no "version" string'], warnings: [] };
  }
  const check = schemaFor(version);
  if (!check) {
    return {
      valid: false,
      version,
      errors: [`unknown OPF version "${version}" (known: ${OPF_VERSIONS.join(', ')})`],
      warnings: [],
    };
  }
  if (!check(doc)) {
    return {
      valid: false,
      version,
      errors: (check.errors ?? []).map((e) => `schema ${version}: ${e.instancePath || '/'} ${schemaMessage(e)}`),
      warnings: [],
    };
  }
  const { errors, warnings } = semanticErrors(doc as Doc, options);
  return { valid: errors.length === 0, version, errors, warnings };
}

// ------------------------------------------------------------------ semantic rules

// The rules only read fields that every supported version shares, so they use a minimal shape.
interface Contour {
  start: number;
  closed: boolean;
  segments: Array<{ type: 'lines'; to: number[] } | { type: 'cubic'; c1: number; c2: number; to: number }>;
}
interface ContourRef {
  property: 'boundary' | 'sewLines' | 'internalLines' | 'internalCutouts';
  index?: number;
}
type Snapshot = Record<string, unknown> & {
  vertices: number[];
  boundary: Contour;
  grainLine?: Contour;
  mirrorLine?: Contour;
  notches: Array<{ vertex: number }>;
  qualityValidation?: Record<string, Contour[]>;
};
interface Classification {
  group?: string;
  role?: string;
  category?: string;
  attributes?: Record<string, string>;
}
interface Piece {
  id?: string;
  name: string;
  sizes: Record<string, Snapshot>;
  garment?: string;
  classification?: Classification;
}
interface Doc {
  sizes: string[];
  taxonomy?: string;
  garments?: Array<{ id: string; classification?: Classification }>;
  pieces: Piece[];
  sewing?: Array<Record<'first' | 'second', { piece: string; contour: ContourRef; start: number; end: number; reversed?: boolean }>>;
  topstitching?: Array<{ target?: { piece: string; contour?: ContourRef }; style?: string }>;
  topstitchStyles?: Array<{ id: string }>;
}

const CONTOUR_PROPS = ['internalLines', 'internalCutouts', 'sewLines', 'stripeReferences', 'plaidReferences', 'gradeReferences'];
const POINT_PROPS = ['turnPoints', 'curvePoints', 'drillHoles'];

function contourIndices(c: Contour): number[] {
  const out = [c.start];
  for (const s of c.segments) {
    if (s.type === 'lines') out.push(...s.to);
    else out.push(s.c1, s.c2, s.to);
  }
  return out;
}

/**
 * The semantic rules of SPEC.md §11.2 for a document that already conforms to its schema.
 * Most callers want {@link validate}, which checks the schema first.
 */
export function semanticErrors(doc: Doc, options: ValidateOptions = {}): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const sizeRun = new Set(doc.sizes);
  const byId = new Map<string, Piece>();
  const byName = new Map<string, Piece[]>();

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
      const contours: Contour[] = [snap.boundary, ...CONTOUR_PROPS.flatMap((p) => snap[p] as Contour[])];
      if (snap.grainLine) contours.push(snap.grainLine);
      if (snap.mirrorLine) contours.push(snap.mirrorLine);
      if (snap.qualityValidation) contours.push(...Object.values(snap.qualityValidation).flat());
      const indices = [
        ...contours.flatMap(contourIndices),
        ...POINT_PROPS.flatMap((p) => snap[p] as number[]),
        ...snap.notches.map((x) => x.vertex),
      ];
      const bad = indices.filter((i) => i >= n);
      if (bad.length) errors.push(`${at}: vertex index ${bad[0]} out of range (pool has ${n}) (rule 2)`);
    }
  }

  const resolve = (ref: string, at: string): Piece | undefined => {
    const byIdHit = byId.get(ref);
    if (byIdHit) return byIdHit;
    const named = byName.get(ref) ?? [];
    if (named.length !== 1) {
      errors.push(`${at}: piece reference "${ref}" resolves to ${named.length} pieces (rule 6)`);
      return undefined;
    }
    return named[0];
  };

  const contourAt = (snap: Snapshot, ref: ContourRef): Contour | undefined =>
    ref.property === 'boundary' ? snap.boundary : (snap[ref.property] as Contour[] | undefined)?.[ref.index ?? -1];

  const checkContourRef = (piece: Piece, ref: ContourRef, at: string): void => {
    for (const [size, snap] of Object.entries(piece.sizes)) {
      if (!contourAt(snap, ref)) errors.push(`${at}: contour ${JSON.stringify(ref)} missing in size ${size} (rule 7)`);
    }
  };

  for (const [si, seam] of (doc.sewing ?? []).entries()) {
    for (const side of ['first', 'second'] as const) {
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

  const styleIds = new Set<string>();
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
  const garmentIds = new Set<string>();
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
  const classified: Classified[] = [
    ...doc.pieces.filter((p) => p.classification).map((p): Classified => ['piece', `pieces (${p.name})`, p.classification!]),
    ...(doc.garments ?? [])
      .filter((g) => g.classification)
      .map((g): Classified => ['garment', `garments (${g.id})`, g.classification!]),
  ];
  if (classified.length && doc.taxonomy === undefined) {
    errors.push('document has classifications but no taxonomy (rule 11)');
  } else if (classified.length) {
    const t =
      options.taxonomies?.find((x) => x.version === doc.taxonomy) ?? knownTaxonomies[doc.taxonomy as string];
    if (!t) warnings.push(`taxonomy ${doc.taxonomy} is unknown to this checker: classification values not checked`);
    else errors.push(...classificationErrors(t, classified));
  }
  return { errors, warnings };
}

type Classified = ['piece' | 'garment', string, Classification];

const ext = (v: unknown): boolean => typeof v === 'string' && v.startsWith('x-');

/** Rule 12: every value is defined by the taxonomy (roles within their group), or is an x- extension. */
function classificationErrors(t: Taxonomy, classified: Classified[]): string[] {
  const errors: string[] = [];
  const groups = new Map(t.pieceGroups.map((g) => [g.id, new Set(g.roles.map((r) => r.id))]));
  const values = (attrs: Taxonomy['pieceAttributes']) =>
    new Map(Object.entries(attrs).map(([k, a]) => [k, new Set(a.values.map((v) => v.id))]));
  const pieceAttrs = values(t.pieceAttributes);
  const garmentAttrs = values(t.garmentAttributes);
  const categories = new Set(t.garmentCategory.values.map((v) => v.id));

  for (const [kind, at, c] of classified) {
    const bad = (what: string) => errors.push(`${at}: ${what} is not in taxonomy ${t.version} (rule 12)`);
    if (kind === 'piece') {
      if (!ext(c.group) && !groups.has(c.group!)) bad(`group "${c.group}"`);
      else if (c.role !== undefined && !ext(c.role) && !ext(c.group) && !groups.get(c.group!)!.has(c.role)) {
        bad(`role "${c.role}" of group "${c.group}"`);
      }
    } else if (c.category !== undefined && !ext(c.category) && !categories.has(c.category)) {
      bad(`category "${c.category}"`);
    }
    const known = kind === 'piece' ? pieceAttrs : garmentAttrs;
    for (const [k, v] of Object.entries(c.attributes ?? {})) {
      if (ext(k)) continue;
      if (!known.has(k)) bad(`${kind} attribute "${k}"`);
      else if (!ext(v) && !known.get(k)!.has(v)) bad(`value "${v}" of ${kind} attribute "${k}"`);
    }
  }
  return errors;
}

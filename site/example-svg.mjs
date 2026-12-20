// Renders an OPF document as an inline SVG for the landing page: every size as an
// outline (base size solid, others dashed), grain lines, notches, seams and topstitches.
// It is a small reference consumer: it uses only what SPEC.md defines.

const r = (n) => Math.round(n * 100) / 100;

function vertex(snap, i) {
  return [snap.vertices[2 * i], snap.vertices[2 * i + 1]];
}

/** Contour → polyline of [x, y] (cubic segments are sampled). */
function polyline(snap, contour) {
  const pts = [vertex(snap, contour.start)];
  for (const s of contour.segments) {
    if (s.type === 'lines') for (const i of s.to) pts.push(vertex(snap, i));
    else {
      const p0 = pts.at(-1);
      const [p1, p2, p3] = [s.c1, s.c2, s.to].map((i) => vertex(snap, i));
      for (let k = 1; k <= 16; k++) {
        const t = k / 16;
        const u = 1 - t;
        pts.push([0, 1].map((d) => u * u * u * p0[d] + 3 * u * u * t * p1[d] + 3 * u * t * t * p2[d] + t * t * t * p3[d]));
      }
    }
  }
  if (contour.closed) pts.push(pts[0]);
  return pts;
}

const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Points of the arc from start to end (SPEC.md §7.3), as a polyline. */
function arc(pts, closed, start = 0, end = 1, reversed = false) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i - 1], pts[i]));
  const L = cum.at(-1);
  const at = (t) => {
    const d = t * L;
    let i = cum.findIndex((c) => c >= d);
    if (i <= 0) return pts[0];
    const f = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1);
    return [pts[i - 1][0] + f * (pts[i][0] - pts[i - 1][0]), pts[i - 1][1] + f * (pts[i][1] - pts[i - 1][1])];
  };
  // Walk forward in parameter space, then reverse the result if needed.
  let [a, b] = reversed ? [end, start] : [start, end];
  if (b < a && closed) b += 1;
  const ts = [a];
  for (const c of cum) {
    for (const k of [0, 1]) {
      const t = c / L + k;
      if (t > a && t < b) ts.push(t);
    }
  }
  ts.push(b);
  ts.sort((x, y) => x - y);
  const out = ts.map((t) => at(t > 1 ? t - 1 : t));
  return reversed ? out.reverse() : out;
}

function signedArea(pts) {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += pts[i - 1][0] * pts[i][1] - pts[i][0] * pts[i - 1][1];
  return s / 2;
}

/** Offsets a polyline towards the inside of a closed contour (simple per-segment shift). */
function inset(pts, d, interiorLeft) {
  const sgn = interiorLeft ? 1 : -1;
  const out = [];
  for (let i = 1; i < pts.length; i++) {
    const [p, q] = [pts[i - 1], pts[i]];
    const len = dist(p, q) || 1;
    const n = [(-(q[1] - p[1]) / len) * d * sgn, ((q[0] - p[0]) / len) * d * sgn];
    out.push([p[0] + n[0], p[1] + n[1]], [q[0] + n[0], q[1] + n[1]]);
  }
  return out;
}

export function renderExampleSvg(doc) {
  const base = doc.style.baseSize;
  const xs = [];
  const ys = [];
  for (const piece of doc.pieces) {
    for (const snap of Object.values(piece.sizes)) {
      for (let i = 0; i < snap.vertices.length; i += 2) {
        xs.push(snap.vertices[i]);
        ys.push(snap.vertices[i + 1]);
      }
    }
  }
  const pad = 40;
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // y-up → y-down (SPEC.md §3.3)
  const P = ([x, y]) => `${r(x - minX + pad)},${r(maxY - y + pad)}`;
  const path = (pts, close) => `M${pts.map(P).join('L')}${close ? 'Z' : ''}`;
  const w = maxX - minX + 2 * pad;
  const h = maxY - minY + 2 * pad;

  const byRef = new Map(doc.pieces.map((p) => [p.id ?? p.name, p]));
  const parts = [];

  for (const piece of doc.pieces) {
    for (const [size, snap] of Object.entries(piece.sizes)) {
      if (size === base) continue;
      parts.push(`<path class="graded" d="${path(polyline(snap, snap.boundary), true)}"/>`);
    }
  }
  for (const piece of doc.pieces) {
    const snap = piece.sizes[base];
    if (!snap) continue;
    parts.push(`<path class="piece" d="${path(polyline(snap, snap.boundary), true)}"/>`);
    if (snap.grainLine) {
      parts.push(`<path class="grain" d="${path(polyline(snap, snap.grainLine), false)}" marker-start="url(#opf-arrow)" marker-end="url(#opf-arrow)"/>`);
    }
    const outline = polyline(snap, snap.boundary);
    const ccw = signedArea(outline) > 0;
    for (const n of snap.notches) {
      const v = vertex(snap, n.vertex);
      const i = outline.findIndex((p) => p[0] === v[0] && p[1] === v[1]);
      if (i < 0) continue;
      const prev = outline[(i - 1 + outline.length - 1) % (outline.length - 1)];
      const next = outline[i + 1];
      const tx = next[0] - prev[0];
      const ty = next[1] - prev[1];
      const len = Math.hypot(tx, ty) || 1;
      const s = (ccw ? 1 : -1) * 22;
      parts.push(`<path class="notch" d="${path([v, [v[0] - (ty / len) * s, v[1] + (tx / len) * s]], false)}"/>`);
    }
    for (const a of snap.annotations) {
      if (!a.position) continue;
      const [x, y] = P([a.position.x, a.position.y]).split(',');
      parts.push(`<text x="${x}" y="${y}" font-size="${(a.height ?? 12) * 1.4}">${a.text}</text>`);
    }
  }
  for (const seam of doc.sewing ?? []) {
    for (const side of [seam.first, seam.second]) {
      const snap = byRef.get(side.piece)?.sizes[base];
      if (!snap) continue;
      const c = side.contour.property === 'boundary' ? snap.boundary : snap[side.contour.property][side.contour.index];
      parts.push(`<path class="seam" d="${path(arc(polyline(snap, c), c.closed, side.start, side.end, side.reversed), false)}"/>`);
    }
  }
  for (const ts of doc.topstitching ?? []) {
    const snap = byRef.get(ts.target?.piece)?.sizes[base];
    if (!snap || !ts.target.contour) continue;
    const ref = ts.target.contour;
    const c = ref.property === 'boundary' ? snap.boundary : snap[ref.property][ref.index];
    const pts = polyline(snap, c);
    const seg = arc(pts, c.closed, ts.target.start, ts.target.end);
    parts.push(`<path class="topstitch" d="${path(inset(seg, ts.offset ?? 5, signedArea(pts) > 0), false)}"/>`);
  }

  return `<svg class="pattern" viewBox="0 0 ${r(w)} ${r(h)}" role="img" aria-label="Two pattern pieces, FRONT and BACK, in sizes S and M, joined by a side seam">
  <defs><marker id="opf-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="currentColor"/></marker></defs>
  ${parts.join('\n  ')}
</svg>`;
}

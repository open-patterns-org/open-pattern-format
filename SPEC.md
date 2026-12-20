# Open Pattern Format (OPF)

**Version 0.4.0** — Draft

OPF is an open interchange format for *2D apparel patterns*: the cut pieces of a garment, the size run they are graded into, and how the pieces are sewn together. Pattern CAD systems, 3D garment tools, marker makers, web viewers and analysis pipelines can read it.

The format is intentionally plain: a single JSON document, validated by a JSON Schema. It has no binary encoding, no required SDK and no vendor extensions. If you can parse JSON, you can read OPF. If you can draw an SVG path, you can draw a pattern piece.

This document is self-contained. It specifies all that is necessary to produce and consume OPF 0.4.0. The machine-readable definition is the JSON Schema in [`schema/opf.schema.json`](schema/opf.schema.json). §12 summarizes the changes from 0.3.0, and Appendix C lists the history of earlier versions.

---

## 1. Motivation

The industry-standard exchange path for graded patterns is DXF, following the ASTM D6673 / AAMA-292 layer conventions. That approach has structural problems:

- **Semantics by convention.** DXF knows nothing about patterns. Meaning is encoded in numbered layers (layer 4 = notches, layer 7 = grain line, …) and in free-text key/value pairs (`Piece Name: FRONT`). Nothing is validated, and every CAD vendor interprets the conventions slightly differently.
- **No structure.** A graded style is a flat list of DXF blocks: one block per piece *and* size. The piece/size relationship must be reconstructed by string matching on embedded text entities. The piece outline arrives as an unordered bag of polyline fragments.
- **Polylines only.** Curves are densified into hundreds of points. The designer's smooth curve is lost, except for marker points.
- **No construction data.** Which edges are sewn to which cannot be expressed at all, so every 3D or costing tool reconstructs it by hand.
- **Hard to consume.** Web and 3D applications need a full DXF parser and knowledge of the ASTM conventions before they can draw a single piece.

OPF makes the pattern domain model explicit, validatable and directly consumable by web tooling.

### Goals

1. Define a format that **producers** (pattern CAD exports, 3D garment tools, converters) can write without loss of the information that ASTM DXF carries.
2. Make that format directly usable by **consumers** (viewers, 3D simulators, nesting and costing tools, diff and analysis tools) with nothing more than a JSON parser.
3. Express **construction data** (seams and topstitching) in a way that is independent of the size: one definition applies to every graded size.
4. Be **validatable**: a JSON Schema catches structural errors before a document leaves the producer.

### Non-goals

- Define marker making, nesting or piece placement on fabric.
- Define materials, colorways, fabric physics or 3D simulation parameters.
- Define a fixed taxonomy of piece types (front, sleeve, collar, …).
- Replace the native file formats of CAD systems. OPF is an *exchange* format.

---

## 2. Terminology

- **Document**: One OPF JSON value that describes one style. The unit of exchange.
- **Producer**: A program that writes OPF documents.
- **Consumer**: A program that reads OPF documents.
- **Style**: A garment design with one size run. A document describes exactly one style.
- **Size**: A string identifier of one grade of the style, such as `"36"` or `"M"`.
- **Size run**: The ordered list of sizes of the style (§4.4).
- **Base size**: The size the pattern was drafted in. Other sizes are graded from it.
- **Piece**: One pattern piece of the style, for example a front panel or a cuff (§5.1).
- **Size snapshot** (or **snapshot**): The complete geometry of one piece in one size (§5.2).
- **Vertex pool**: The flat coordinate array of a snapshot (§5.3). All geometry of the snapshot refers to its vertices by index.
- **Vertex index**: A zero-based integer that addresses the vertex `(vertices[2i], vertices[2i+1])` of the pool.
- **Contour**: A path through pool vertices, made of straight and cubic Bézier segments (§6).
- **Boundary**: The closed contour that is the cut line of a piece (§5.4).
- **Contour reference**: A pointer from document-level data to one contour of a piece, in every size (§7.2).
- **Normalized parameter**: A position on a contour, expressed as a fraction in [0, 1] of the contour's total arc length (§7.3).
- **Seam**: A pair of contour ranges that are sewn together (§7).
- **Topstitch**: A stitch line that runs parallel to a contour range on one piece (§8).

---

## 3. Conventions

### 3.1 Requirement keywords

The key words MUST, MUST NOT, REQUIRED, SHOULD, SHOULD NOT, RECOMMENDED, MAY and OPTIONAL in this document are to be interpreted as described in [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119) and [RFC 8174](https://www.rfc-editor.org/rfc/rfc8174) when, and only when, they appear in all capitals. Sections and paragraphs marked *(informative)* do not contain requirements.

### 3.2 Encoding

An OPF document is a JSON object ([RFC 8259](https://www.rfc-editor.org/rfc/rfc8259)) encoded in UTF-8. Every object in the format is closed: a property that this specification does not define MUST NOT appear. The JSON Schema enforces this with `additionalProperties: false`.

The RECOMMENDED file extension is `.opf.json`.

Examples in this document use JSON with comments (`jsonc`) for readability. The comments are not part of the format.

### 3.3 Coordinates and units

- All coordinates and lengths are in the unit given by `asset.unit`, which is `"mm"` or `"inch"`.
- The coordinate system is **y-up** (the mathematical convention, as in DXF). Renderers that target y-down systems such as SVG or HTML canvas MUST flip the y axis.
- There is no prescribed origin. Pieces are positioned as authored, and consumers MUST NOT assume that pieces do not overlap.
- Angles are in degrees, counter-clockwise.

---

## 4. Document structure

### 4.1 Top-level object

```jsonc
{
  "version": "0.4.0",          // REQUIRED: OPF version of this document (§11)
  "asset":   { ... },          // REQUIRED: provenance and units (§4.2)
  "style":   { ... },          // REQUIRED: style-level information (§4.3)
  "sizes":   ["26", "28"],     // REQUIRED: the style's size run (§4.4)
  "pieces":  [ ... ],          // REQUIRED: pattern pieces (§5)
  "sewing":  [ ... ],          // OPTIONAL: assembly seams (§7)
  "topstitching":    [ ... ],  // OPTIONAL: stitch lines (§8)
  "topstitchStyles": [ ... ]   // OPTIONAL: stitch style definitions (§8.2)
}
```

`version` is a semantic version string of the form `<major>.<minor>.<patch>`.

### 4.2 `asset`

Provenance of the document. All fields are REQUIRED. A producer that does not know a value writes the empty string.

| Field                  | Type               | Description                                |
| ---------------------- | ------------------ | ------------------------------------------ |
| `authoringTool`        | string             | Tool that wrote the source, e.g. `"ACCUMARK"` |
| `authoringToolVersion` | string             | e.g. `"10.0.1"`                            |
| `authoringVendor`      | string             | e.g. `"GERBER TECHNOLOGY"`                 |
| `creationDate`         | string             | As written by the authoring tool           |
| `creationTime`         | string             | As written by the authoring tool           |
| `unit`                 | `"mm"` \| `"inch"` | Unit of **all** coordinates and lengths    |

`creationDate` and `creationTime` are copied verbatim from the source. Their format is not specified.

### 4.3 `style`

| Field      | Type   | Description                                       |
| ---------- | ------ | ------------------------------------------------- |
| `name`     | string | REQUIRED. Style identifier, e.g. `"ST-1042"`      |
| `baseSize` | string | REQUIRED. The size the pattern was drafted in     |

`baseSize` SHOULD be a member of `sizes`.

### 4.4 `sizes`

The style's size run: an array of unique size identifiers, as strings (`"36"`, `"M"`). Producers SHOULD sort the run numerically when every size is numeric, and alphabetically otherwise. A producer that knows the intended order of non-numeric sizes (`"S"`, `"M"`, `"L"`) MAY use it instead.

Individual pieces MAY exist in only a subset of the run (sparse size runs, §5.1).

---

## 5. Pieces and size snapshots

### 5.1 Pieces

A piece is a name plus one size snapshot for each size that it exists in:

```jsonc
{
  "id": "RXP8nE",              // OPTIONAL: stable identifier
  "name": "FRONT",             // REQUIRED, non-empty
  "sizes": {                   // REQUIRED, at least one entry
    "36": { ...sizeSnapshot },
    "38": { ...sizeSnapshot }
  }
}
```

- `id`, when present, MUST be unique within the document.
- `name` MAY repeat, for example for linked mirror copies of a piece.
- Each key of `sizes` MUST be a member of the document's `sizes` run.
- A piece SHOULD include a snapshot for the style's `baseSize`.

A document that contains `sewing` or `topstitching` MUST make every piece that they reference unambiguous: by `id`, or by a `name` that no other piece uses (§7.1).

### 5.2 Size snapshot

A snapshot is the complete, self-contained geometry of one piece in one size:

```jsonc
{
  "vertices": [0, 0, 12.5, 3.1, ...],   // REQUIRED: flat vertex pool (§5.3)
  "boundary": { ...contour },           // REQUIRED: the cut line, closed (§5.4)
  "internalLines":    [ ...contours ],  // REQUIRED: drawn on the piece, not cut
  "internalCutouts":  [ ...contours ],  // REQUIRED: cut lines inside the boundary
  "sewLines":         [ ...contours ],  // REQUIRED: stitch (net) lines
  "stripeReferences": [ ...contours ],  // REQUIRED
  "plaidReferences":  [ ...contours ],  // REQUIRED
  "gradeReferences":  [ ...contours ],  // REQUIRED
  "grainLine":  { ...contour },         // OPTIONAL, at most one
  "mirrorLine": { ...contour },         // OPTIONAL, at most one
  "turnPoints":  [3, 17, 42],           // REQUIRED: vertex indices (§5.6)
  "curvePoints": [5, 6, 9],             // REQUIRED: vertex indices
  "drillHoles":  [55, 61],              // REQUIRED: vertex indices
  "notches": [ { "vertex": 17, "type": "v-slit" } ],  // REQUIRED (§5.7)
  "annotations": [ ...textAnnotations ],              // REQUIRED (§5.8)
  "qualityValidation": { ... }          // OPTIONAL (§5.9)
}
```

Array-valued properties are REQUIRED even when they are empty. A snapshot is self-contained: a consumer can extract, transmit or draw one size of one piece with no other data from the document, except `asset.unit`.

### 5.3 Vertex pool

All coordinates of a snapshot are in one flat array `vertices = [x0, y0, x1, y1, …]`.

- `vertices` MUST have an even number of elements.
- Every vertex index in the snapshot MUST be less than `vertices.length / 2`.
- Producers SHOULD deduplicate vertices. When two geometric features share a coordinate (for example a notch exactly on a boundary vertex), they SHOULD refer to the same index, so that the topological relationship is explicit.

Vertex indices are local to their snapshot. The same index in two snapshots of a piece does not have to denote the corresponding point, although producers that grade by moving vertices usually preserve that correspondence.

### 5.4 `boundary`

The outline of the piece: the line it is cut along. There is exactly one boundary per snapshot, and its `closed` flag MUST be `true`. When the piece has seam allowance, the boundary includes it.

A producer that assembles OPF from fragments (for example the layer-1 polylines of an ASTM DXF block, Appendix B) MUST chain them into this single contour.

### 5.5 Line properties

The other contour-valued properties carry the remaining line geometry of the piece:

| Property           | Kind            | Meaning                                                        |
| ------------------ | --------------- | -------------------------------------------------------------- |
| `internalLines`    | contour array   | Lines drawn or marked on the piece but not cut (e.g. pocket placement, fold lines) |
| `internalCutouts`  | contour array   | Lines cut inside the boundary (e.g. holes, slits)              |
| `sewLines`         | contour array   | The stitch line (net outline) when it differs from the boundary |
| `stripeReferences` | contour array   | Reference lines for matching stripes                           |
| `plaidReferences`  | contour array   | Reference lines for matching plaids                            |
| `gradeReferences`  | contour array   | Reference lines used for grading                               |
| `grainLine`        | single contour  | Direction of the fabric grain. OPTIONAL                        |
| `mirrorLine`       | single contour  | Axis of a piece that is cut on the fold or mirrored. OPTIONAL  |

The order of contours in each array is significant: contour references (§7.2) address them by index. Producers MUST keep that order stable across the sizes of a piece.

### 5.6 Point properties

`turnPoints`, `curvePoints` and `drillHoles` are arrays of vertex indices.

- **Turn points** are the corners of the piece's contours: of the boundary, and also of sew lines, internal lines and other line properties. Each turn point SHOULD be a vertex of at least one contour of the snapshot.
- **Curve points** are the points through which the designer's curves were drawn. They are kept so that consumers can re-fit curves to densified outlines (§6.3).
- **Drill holes** mark positions to be drilled or punched through the fabric stack.

### 5.7 `notches`

Notches are objects:

```jsonc
{ "vertex": 17, "type": "v-slit" }
```

`vertex` is the index of the notch position, normally a vertex of the boundary. `type` is one of:

| `type`   | Notch                 |
| -------- | --------------------- |
| `v-slit` | V-notch or slit notch |
| `t`      | T-notch               |
| `castle` | Castle notch          |
| `check`  | Check notch           |
| `u`      | U-notch               |

### 5.8 `annotations`

Free text that belongs to the snapshot:

```jsonc
{
  "text": "Neckline Full Collar W/stand",   // REQUIRED
  "position": { "x": 755.02, "y": 427.63 }, // OPTIONAL: insertion point
  "height": 5.0,                            // OPTIONAL: text height, in document units
  "rotation": 269.9,                        // OPTIONAL: degrees, counter-clockwise
  "source": "boundary"                      // OPTIONAL
}
```

A plain annotation has no `source`. When the source format attached the text to geometry, `source` names the OPF property of that geometry, for example `"boundary"` or `"sewLines"`.

Text that a producer lifts into structured fields, such as piece names and sizes, SHOULD NOT also appear as an annotation.

### 5.9 `qualityValidation`

Some CAD systems write a second, system-generated copy of the cut geometry that a receiving system can compare against its import (ASTM layers 84–87). When the source has such copies, a producer MAY keep them here:

| Property          | Type          |
| ----------------- | ------------- |
| `boundary`        | contour array |
| `internalLines`   | contour array |
| `internalCutouts` | contour array |
| `sewLines`        | contour array |

When present, `qualityValidation` MUST have at least one property. Producers omit it when the source has no validation geometry. Consumers that only draw or cut patterns MAY ignore it.

---

## 6. Contours

### 6.1 Structure

A contour is a start vertex and a sequence of segments:

```jsonc
{
  "start": 12,         // REQUIRED: vertex index of the first point
  "closed": true,      // REQUIRED
  "segments": [        // REQUIRED
    { "type": "lines", "to": [13, 14, 15] },
    { "type": "cubic", "c1": 16, "c2": 17, "to": 18 }
  ]
}
```

| Segment | Fields              | Meaning                                                              |
| ------- | ------------------- | -------------------------------------------------------------------- |
| `lines` | `to` (≥ 1 indices)  | Straight segments from the current point through each listed vertex, in order |
| `cubic` | `c1`, `c2`, `to`    | Cubic Bézier curve from the current point with control points `c1`, `c2`, ending at `to` |

The current point starts at `start`, and each segment moves it to its last `to` vertex. When `closed` is `true`, an implicit straight edge connects the last point back to `start`. A closed contour SHOULD NOT repeat `start` as its final vertex.

Control points are pool vertices like any other. Transformations apply to them in the same way as to points on the curve.

### 6.2 Mapping to SVG *(informative)*

The mapping to an SVG path is direct: `M start`, then `L` for each vertex of a `lines` segment and `C c1 c2 to` for each `cubic` segment, then `Z` when the contour is closed. Remember to flip the y axis (§3.3).

```text
{ "start": 0, "closed": true,
  "segments": [ { "type": "lines", "to": [1, 2] },
                { "type": "cubic", "c1": 3, "c2": 4, "to": 5 } ] }

→  M x0 -y0  L x1 -y1  L x2 -y2  C x3 -y3, x4 -y4, x5 -y5  Z
```

### 6.3 Curves and curve points

Sources that only provide densified polylines, such as all ASTM DXF exports, produce contours of `lines` segments. The original curve fit points remain available in `curvePoints`, so that a consumer can re-fit curves. When a document has both a `cubic` representation of a curve and curve points on it, the `cubic` segments are authoritative.

---

## 7. Sewing

The OPTIONAL document-level `sewing` array records the assembly seams of the style: which contour ranges are sewn together. ASTM DXF cannot express this information. It comes from garment CAD and 3D tools.

```jsonc
{
  "name": "Sewing_185633",                     // OPTIONAL
  "first": {                                   // REQUIRED
    "piece": "RXP8nE",                         // REQUIRED: piece reference (§7.1)
    "contour": { "property": "sewLines", "index": 0 },  // REQUIRED (§7.2)
    "start": 0.5176,                           // REQUIRED (§7.3)
    "end": 0.2651,                             // REQUIRED
    "reversed": true                           // OPTIONAL, default false
  },
  "second": {                                  // REQUIRED
    "piece": "aB3dEf",
    "contour": { "property": "boundary" },
    "start": 0.1554,
    "end": 0.5815
  },
  "fold": { "angle": 180, "strength": 5 },     // OPTIONAL (§7.5)
  "turned": false                              // OPTIONAL (§7.5)
}
```

A seam has two **sides**, `first` and `second`. Both sides MAY be on the same piece, and both MAY be on the same contour (for example the underarm seam of a one-piece sleeve).

### 7.1 Piece references

The `piece` of a side is the piece's `id`. When no piece has that `id`, it is the `name` of a piece. A piece reference MUST resolve to exactly one piece. Producers SHOULD give every piece an `id` and reference pieces by it.

### 7.2 Contour references

```jsonc
{ "property": "sewLines", "index": 0 }
```

`property` is one of `boundary`, `sewLines`, `internalLines` and `internalCutouts`. `index` is REQUIRED for the three array-valued properties and is not used for `boundary`. The referenced contour MUST exist in every snapshot of the piece.

A reference addresses the *corresponding* contour in every size snapshot of the piece. This is why the order of contour arrays must be stable across sizes (§5.5).

A seam attaches to the line that is physically stitched, the net outline. For a piece whose `boundary` is a cut line with seam allowance, that is normally `sewLines[0]`. For a piece without separate seam allowance, it is the `boundary`.

### 7.3 Parameter ranges

`start` and `end` are **normalized arc-length parameters** in [0, 1]. A parameter `t` denotes the point at distance `t × L` along the contour, where `L` is the total length of the contour. The distance is measured from the contour's `start` vertex in segment order, and includes the implicit closing edge of a closed contour. Lengths of `cubic` segments are their true curve lengths.

Because the parameters are fractions of the total length, the same seam definition applies to every size. Seams are grading-invariant by construction.

A side covers the arc traveled **from `start` to `end`**:

- When `reversed` is `false` (the default), the traversal moves in the direction of increasing parameter. On a closed contour, it wraps from 1 to 0 when `end < start`.
- When `reversed` is `true`, the traversal moves in the direction of decreasing parameter. On a closed contour, it wraps from 0 to 1 when `end > start`.
- On an open contour there is no wrap. A side with `reversed: false` MUST have `start ≤ end`, and a side with `reversed: true` MUST have `start ≥ end`.

On a closed contour, the parameters 0 and 1 denote the same point.

### 7.4 Correspondence and ease

The sewn correspondence is linear in arc length between the two sides' traversals: the point at `first.start` meets the point at `second.start`, and both traversals progress together until they meet at `end`. When the two sides have different lengths, the difference is ease (gathering or stretch). It is distributed proportionally along the seam.

### 7.5 Fold and turned

- `fold.angle` is the fold angle across the seam in degrees. 180 means flat, that is, no fold. `fold.strength` is a stiffness value defined by the authoring tool.
- `turned` marks seams whose allowance is turned.

Both are informational for 2D consumers.

---

## 8. Topstitching

### 8.1 Topstitches

The OPTIONAL `topstitching` array records stitch lines that run parallel to a contour, such as edge stitching and decorative topstitching.

```jsonc
{
  "name": "Topstitch_1928505",
  "target": {
    "piece": "RXP8nE",                         // REQUIRED within target (§7.1)
    "contour": { "property": "boundary" },     // OPTIONAL (§7.2)
    "start": 0.0,                              // OPTIONAL (§7.3)
    "end": 0.25                                // OPTIONAL
  },
  "offset": 1.3,                               // distance from the contour, in document units
  "extendStart": true,
  "extendEnd": true,
  "corner": { "curved": false, "curvedLength": 5, "rightAngled": false },
  "placement": "Seam Both",
  "style": "st1"                               // -> topstitchStyles[].id
}
```

| Field         | Type    | Description                                                         |
| ------------- | ------- | ------------------------------------------------------------------- |
| `name`        | string  | Name of the stitch line                                             |
| `target`      | object  | Where the stitch runs: a piece reference and an optional contour range |
| `offset`      | number  | Distance between the target contour and the stitch line, in document units |
| `extendStart` | boolean | The stitch line extends beyond the start of the range               |
| `extendEnd`   | boolean | The stitch line extends beyond the end of the range                 |
| `corner`      | object  | Corner treatment: `curved` (boolean), `curvedLength` (number), `rightAngled` (boolean) |
| `placement`   | string  | Placement relative to a seam line, as named by the authoring tool (e.g. `"Seam Both"`) |
| `style`       | string  | The `id` of an entry in `topstitchStyles`                           |

All fields are OPTIONAL, but a topstitch MUST NOT be an empty object. Producers SHOULD write at least `name` or `target`.

`target` uses the same piece reference, contour reference and parameter semantics as a seam side (§7.1–§7.3). A target without `contour` refers to the piece as a whole; producers write that only when the source does not expose the stitched contour. A target without `start` and `end` covers the whole contour.

### 8.2 Topstitch styles

`topstitchStyles` holds reusable style definitions:

```jsonc
{ "id": "st1", "name": "Single needle 3 mm", "modelType": 0 }
```

| Field       | Type    | Description                                     |
| ----------- | ------- | ----------------------------------------------- |
| `id`        | string  | REQUIRED, non-empty. Unique within the document |
| `name`      | string  | OPTIONAL. Human-readable name                   |
| `modelType` | integer | OPTIONAL. Stitch model code of the authoring tool |

The `style` of each topstitch MUST match the `id` of exactly one entry in `topstitchStyles`.

---

## 9. JSON Schema

The JSON Schema in [`schema/opf.schema.json`](schema/opf.schema.json) (JSON Schema draft 2020-12) is the normative definition of the document *structure*: which properties exist, their types, which are required and which values are allowed. When this document and the schema disagree about structure, the schema is authoritative, and the disagreement is an erratum in this document.

The schema cannot express the rules that relate values to each other, such as index ranges and reference resolution. §10.2 lists those rules.

---

## 10. Conformance

### 10.1 Document conformance

A document is **conformant** with OPF 0.4.0 when:

1. It is valid against the JSON Schema of OPF 0.4.0 (§9), and
2. It satisfies every rule in §10.2.

### 10.2 Semantic rules

1. `vertices` of every snapshot has an even number of elements (§5.3).
2. Every vertex index is less than `vertices.length / 2` of its snapshot (§5.3).
3. The `boundary` of every snapshot has `closed: true` (§5.4).
4. Every key of a piece's `sizes` is a member of the document's `sizes` (§5.1).
5. Piece `id` values are unique, and `topstitchStyles` `id` values are unique (§5.1, §8.2).
6. Every piece reference in `sewing` and `topstitching` resolves to exactly one piece (§7.1).
7. Every contour reference resolves to a contour in every snapshot of the referenced piece (§7.2).
8. On open contours, seam sides satisfy the ordering rule for `start` and `end` (§7.3).
9. Every topstitch `style` matches a `topstitchStyles` entry (§8.2).

### 10.3 Producer rules

Producers:

- MUST write conformant documents.
- MUST write the `version` of the specification that they conform to.
- MUST keep the order of contour arrays stable across the sizes of a piece (§5.5).
- SHOULD give every piece an `id`, and SHOULD reference pieces by `id` (§7.1).
- SHOULD include a snapshot for the base size in every piece (§5.1).
- SHOULD deduplicate vertices of a snapshot (§5.3).

### 10.4 Consumer rules

Consumers:

- MUST flip the y axis when they render into a y-down coordinate system (§3.3).
- MUST interpret all coordinates and lengths in `asset.unit` (§3.3).
- MUST treat a missing `reversed` as `false` (§7).
- MUST treat the `cubic` segments as authoritative over `curvePoints` (§6.3).
- MUST NOT assume that a piece exists in every size of the run (§4.4).
- MUST NOT assume that vertex indices correspond across the snapshots of a piece (§5.3).
- MAY ignore `qualityValidation`, `fold`, `turned`, `topstitching` and `topstitchStyles`.
- SHOULD read a document whose `version` has the same major and minor version as the version they support, whatever its patch version.

---

## 11. Versioning

This document specifies OPF version **0.4.0**. OPF versions have the form `<major>.<minor>.<patch>`, following [Semantic Versioning](https://semver.org/).

- **Before 1.0.0**, a minor version MAY contain breaking changes. The "Changes" section MUST list each breaking change.
- **From 1.0.0**, a minor version contains only backward-compatible additions, such as new optional properties. Only a major version can contain breaking changes.
- A patch version contains only clarifications and errata. It does not change which documents are conformant.
- A **breaking change** removes or renames a property, changes its type or meaning, makes an optional property required, or narrows the allowed values.
- After the release of a version, a change to its normative text or its schema requires a new version.

Each version has its own JSON Schema. The schema's `$id` names the version.

### 11.1 Considered and deferred

These items stay for a future version:

- **Grading rules.** Every size's geometry is stored explicitly. A planned additive `grading` block will express the size run as the base snapshot plus per-vertex offsets, or as grade rules at grade points, with materialized snapshots as an optional derived form.
- **Piece classification.** A `classification` block for the role of a piece (body, sleeve, collar, pocket, …) and its position (front, back, left, right).
- **Seam allowance** as an explicit width. Today it is implicit in the relationship between `boundary` (cut line) and `sewLines` (stitch line).
- **Notch geometry**: angle, depth and width.
- **Edge names** derived from the seam graph, such as "armhole" for the boundary range sewn to a sleeve cap.

---

## 12. Changes from 0.3.0

0.4.0 is additive. Every conformant 0.3.0 document becomes a conformant 0.4.0 document when its `version` is changed to `"0.4.0"`.

- §5.1: Optional `piece.id`, a stable identifier that is unique within the document.
- §7: Document-level `sewing`: assembly seams as pairs of normalized arc-length ranges on contour references, invariant under grading.
- §8: Document-level `topstitching` and `topstitchStyles`.

This edition of the 0.4.0 text also restructures the specification. It adds §2 (terminology), §3 (conventions), §10 (conformance) and §11 (versioning policy), and documents the `topstitchStyles` fields that were in the schema only. Earlier drafts of 0.4.0 left some rules unstated. This edition makes them explicit:

- §5.1, §10.2: every key of a piece's `sizes` MUST be a member of the document's `sizes`.
- §5.3, §10.2: `vertices` MUST have an even number of elements, and vertex indices MUST be in range.
- §8.2, §10.2: `topstitchStyles` ids MUST be unique, and every topstitch `style` MUST resolve to one of them.
- §4.4: the sort order of the size run is a recommendation (SHOULD), and a producer MAY use a known order of non-numeric sizes. Earlier drafts described numeric-then-alphabetical sorting as the rule.

Documents that the reference implementation writes already satisfy these rules.

---

## Appendix A: Worked example

A minimal two-piece style in two sizes: a front and a back panel, sewn along one side seam, with a hem topstitch on the front. Size `M` is size `S` scaled by 1.05, so the normalized seam parameters are the same in both sizes. The file is [`examples/minimal.opf.json`](examples/minimal.opf.json).

The front's boundary runs `0 → 1 → 2 → 3 → 4 → 0` with a total length of 2000 mm in size `S`. Its right edge, from vertex 1 (at 400 mm, parameter 0.2) to vertex 3 (at 1000 mm, parameter 0.5), is sewn to the back's left edge. The back's left edge is traversed in reverse, from vertex 0 (parameter 0, the same point as 1) down to vertex 3 (parameter 0.7). The two notches sit at the midpoints of both traversals (parameters 0.35 and 0.85), so they meet when the seam is sewn.

```json
{
  "version": "0.4.0",
  "asset": {
    "authoringTool": "Hand-written",
    "authoringToolVersion": "",
    "authoringVendor": "",
    "creationDate": "",
    "creationTime": "",
    "unit": "mm"
  },
  "style": { "name": "OPF-EXAMPLE-01", "baseSize": "S" },
  "sizes": ["S", "M"],
  "pieces": [
    {
      "id": "front",
      "name": "FRONT",
      "sizes": {
        "S": {
          "vertices": [0, 0, 400, 0, 400, 300, 400, 600, 0, 600, 200, 50, 200, 550],
          "boundary": { "start": 0, "closed": true, "segments": [{ "type": "lines", "to": [1, 2, 3, 4] }] },
          "internalLines": [],
          "internalCutouts": [],
          "sewLines": [],
          "stripeReferences": [],
          "plaidReferences": [],
          "gradeReferences": [],
          "grainLine": { "start": 5, "closed": false, "segments": [{ "type": "lines", "to": [6] }] },
          "turnPoints": [0, 1, 3, 4],
          "curvePoints": [],
          "drillHoles": [],
          "notches": [{ "vertex": 2, "type": "v-slit" }],
          "annotations": [{ "text": "FRONT", "position": { "x": 200, "y": 300 }, "height": 20 }]
        },
        "M": {
          "vertices": [0, 0, 420, 0, 420, 315, 420, 630, 0, 630, 210, 52.5, 210, 577.5],
          "boundary": { "start": 0, "closed": true, "segments": [{ "type": "lines", "to": [1, 2, 3, 4] }] },
          "internalLines": [],
          "internalCutouts": [],
          "sewLines": [],
          "stripeReferences": [],
          "plaidReferences": [],
          "gradeReferences": [],
          "grainLine": { "start": 5, "closed": false, "segments": [{ "type": "lines", "to": [6] }] },
          "turnPoints": [0, 1, 3, 4],
          "curvePoints": [],
          "drillHoles": [],
          "notches": [{ "vertex": 2, "type": "v-slit" }],
          "annotations": [{ "text": "FRONT", "position": { "x": 210, "y": 315 }, "height": 20 }]
        }
      }
    },
    {
      "id": "back",
      "name": "BACK",
      "sizes": {
        "S": {
          "vertices": [500, 0, 900, 0, 900, 600, 500, 600, 500, 300, 700, 50, 700, 550],
          "boundary": { "start": 0, "closed": true, "segments": [{ "type": "lines", "to": [1, 2, 3, 4] }] },
          "internalLines": [],
          "internalCutouts": [],
          "sewLines": [],
          "stripeReferences": [],
          "plaidReferences": [],
          "gradeReferences": [],
          "grainLine": { "start": 5, "closed": false, "segments": [{ "type": "lines", "to": [6] }] },
          "turnPoints": [0, 1, 2, 3],
          "curvePoints": [],
          "drillHoles": [],
          "notches": [{ "vertex": 4, "type": "v-slit" }],
          "annotations": [{ "text": "BACK", "position": { "x": 700, "y": 300 }, "height": 20 }]
        },
        "M": {
          "vertices": [525, 0, 945, 0, 945, 630, 525, 630, 525, 315, 735, 52.5, 735, 577.5],
          "boundary": { "start": 0, "closed": true, "segments": [{ "type": "lines", "to": [1, 2, 3, 4] }] },
          "internalLines": [],
          "internalCutouts": [],
          "sewLines": [],
          "stripeReferences": [],
          "plaidReferences": [],
          "gradeReferences": [],
          "grainLine": { "start": 5, "closed": false, "segments": [{ "type": "lines", "to": [6] }] },
          "turnPoints": [0, 1, 2, 3],
          "curvePoints": [],
          "drillHoles": [],
          "notches": [{ "vertex": 4, "type": "v-slit" }],
          "annotations": [{ "text": "BACK", "position": { "x": 735, "y": 315 }, "height": 20 }]
        }
      }
    }
  ],
  "sewing": [
    {
      "name": "Side seam",
      "first": { "piece": "front", "contour": { "property": "boundary" }, "start": 0.2, "end": 0.5 },
      "second": { "piece": "back", "contour": { "property": "boundary" }, "start": 0, "end": 0.7, "reversed": true }
    }
  ],
  "topstitching": [
    {
      "name": "Hem stitch",
      "target": { "piece": "front", "contour": { "property": "boundary" }, "start": 0, "end": 0.2 },
      "offset": 10,
      "style": "single"
    }
  ],
  "topstitchStyles": [{ "id": "single", "name": "Single needle" }]
}
```

---

## Appendix B: Mapping from ASTM D6673 / AAMA-292 DXF *(informative)*

A producer that converts ASTM DXF files maps the layers as follows. ASTM DXF has no construction data, so documents converted from it have no `sewing`, `topstitching` or `topstitchStyles`.

| DXF layer | ASTM meaning                        | OPF property                        |
| --------- | ----------------------------------- | ----------------------------------- |
| 1         | Piece boundary                      | `boundary` (fragments chained)      |
| 2         | Turn points                         | `turnPoints`                        |
| 3         | Curve points                        | `curvePoints`                       |
| 4         | V-notch / slit notch                | `notches` (type `v-slit`)           |
| 5         | Grade reference                     | `gradeReferences`                   |
| 6         | Mirror line                         | `mirrorLine`                        |
| 7         | Grain line                          | `grainLine`                         |
| 8         | Internal lines (drawn, not cut)     | `internalLines`                     |
| 9         | Stripe reference                    | `stripeReferences`                  |
| 10        | Plaid reference                     | `plaidReferences`                   |
| 11        | Internal cutouts                    | `internalCutouts`                   |
| 13        | Drill holes                         | `drillHoles`                        |
| 14        | Sew lines                           | `sewLines`                          |
| 15        | Annotation text                     | `annotations`                       |
| 80        | T-notch                             | `notches` (type `t`)                |
| 81        | Castle notch                        | `notches` (type `castle`)           |
| 82        | Check notch                         | `notches` (type `check`)            |
| 83        | U-notch                             | `notches` (type `u`)                |
| 84        | Boundary quality validation         | `qualityValidation.boundary`        |
| 85        | Internal lines quality validation   | `qualityValidation.internalLines`   |
| 86        | Internal cutouts quality validation | `qualityValidation.internalCutouts` |
| 87        | Sew lines quality validation        | `qualityValidation.sewLines`        |

Style- and piece-level text metadata (`Piece Name:`, `Size:`, `Sample Size:`, `Style Name:`, `Units:`, …) is lifted into `asset`, `style`, `sizes` and the piece fields. A DXF file has one block per piece and size; the producer groups the blocks of a piece into one piece with one snapshot per size. Text on a geometry layer becomes an annotation whose `source` names that layer's OPF property.

Gerber AccuMark exports write turn points, curve points and notches only for the base size in some configurations. A producer cannot recover them for the other sizes, so those snapshots have empty point arrays.

---

## Appendix C: Version history *(informative)*

- **0.4.0** — Construction data, additive (§12): optional `piece.id`; document-level `sewing`, `topstitching` and `topstitchStyles`. Sourced from garment CAD and 3D tools.
- **0.3.0** — Inverted nesting: pieces hold self-contained per-size snapshots with local vertex pools. The boundary is chained into a single closed contour. Contours with `lines` and `cubic` segments (SVG path semantics). Singular `grainLine` and `mirrorLine`. Notch objects. Point layers as vertex index arrays. Optional `qualityValidation`. Sparse size runs.
- **0.2.0** — `version` field. `unit` as `"mm"` or `"inch"`. Annotation arrays. All ASTM layers, including sew lines, cutouts, notch types and quality validation.
- **0.1.0** (implicit) — Direct DXF transcription: per-layer shape collections keyed by size, numeric units, a single raw annotation.

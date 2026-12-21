# Open Pattern Format (OPF)

**Version 0.5.0** — Released 2026-12-21

**Authors:** [Kristian Sons](https://github.com/ksons), PixaScale GmbH [![pixascale.com](site/public/external-link.svg)](https://pixascale.com "pixascale.com")

OPF is an open format for *2D apparel patterns*: the cut pieces of a garment, the size run they are graded into, how the pieces are sewn together, and what each piece is. Pattern CAD systems, 3D garment tools, marker makers, web viewers, analysis pipelines and software agents can read and write it.

The format is intentionally plain: a single JSON document, validated by a JSON Schema, with a shared vocabulary for its semantics. It has no binary encoding, no required SDK and no vendor extensions. If you can parse JSON, you can read OPF. If you can draw an SVG path, you can draw a pattern piece.

This document is self-contained. It specifies all that is necessary to produce and consume OPF 0.5.0. The machine-readable definition is the JSON Schema in [`schema/opf.schema.json`](schema/opf.schema.json). The vocabulary for classification is the OPF Garment Taxonomy in [`TAXONOMY.md`](TAXONOMY.md), versioned separately. §13 summarizes the changes from 0.4.0, Appendix D lists the history of earlier versions, and [`ROADMAP.md`](ROADMAP.md) describes the planned versions.

---

## 1. Motivation

Pattern data has two problems today: it does not travel well between tools, and software cannot tell what it means.

**Exchange.** The industry-standard exchange path for graded patterns is DXF, following the ASTM D6673 / AAMA-292 layer conventions. That approach has structural problems:

- **Semantics by convention.** DXF knows nothing about patterns. Meaning is encoded in numbered layers (layer 4 = notches, layer 7 = grain line, …) and in free-text key/value pairs (`Piece Name: FRONT`). Nothing is validated, and every CAD vendor interprets the conventions slightly differently.
- **No structure.** A graded style is a flat list of DXF blocks: one block per piece *and* size. The piece/size relationship must be reconstructed by string matching on embedded text entities. The piece outline arrives as an unordered bag of polyline fragments.
- **Polylines only.** Curves are densified into hundreds of points. The designer's smooth curve is lost, except for marker points.
- **No construction data.** Which edges are sewn to which cannot be expressed at all, so every 3D or costing tool reconstructs it by hand.
- **Hard to consume.** Web and 3D applications need a full DXF parser and knowledge of the ASTM conventions before they can draw a single piece.

**Understanding.** Software agents built on large language models have started to operate CAD systems. In mechanical CAD, vendors expose their modelers to agents, and research has moved from generating parts to making agents reliable: working on a persistent, validated document instead of raw code, and checking that a reported success is a real one. Pattern making is starting too: research systems generate and edit sewing patterns from text and images, and pattern CAD vendors add AI features to their own tools. What is missing is a common ground. Each research system invents its own representation and its own piece labels, and each vendor's assistant works only inside that vendor's tool. There is no open pattern representation with a shared vocabulary that agents and tools from different makers can all work on.

An agent asked to *lengthen the sleeves by 2 cm* or *add a hood* needs four things:

1. A pattern it can read and write without a vendor SDK.
2. Names for what things are: which piece is a sleeve, which garment it belongs to.
3. A way to check that its result is still a valid pattern.
4. A way to describe what it changed.

DXF provides none of them. OPF provides the first three directly, and its stable identifiers and size-independent ranges make the fourth a matter of tooling (Appendix C). An open, shared foundation lets agents, tools and CAD systems from different vendors work on the same pattern.

### Goals

1. Define a format that **producers** (pattern CAD exports, 3D garment tools, converters, agents) can write without loss of the information that ASTM DXF carries.
2. Make that format directly usable by **consumers** (viewers, 3D simulators, nesting and costing tools, analysis tools, agents) with nothing more than a JSON parser.
3. Express **construction data** (seams and topstitching) in a way that is independent of the size: one definition applies to every graded size.
4. Give pieces and garments **semantics** from a shared vocabulary, with explicit provenance, so that a consumer knows what a piece is and how far to trust that statement.
5. Be **verifiable**: a JSON Schema and a short list of semantic rules decide whether a document is conformant, so that any tool or agent can check a document after every change.
6. Keep **references stable**: identifiers and normalized contour ranges stay valid across sizes and across edits that do not remove what they refer to.

### Non-goals

- Define a parametric design language. OPF records the pattern as drafted, not the program or rules that produced it. Parametric systems can export their results to OPF.
- Define marker making, nesting or piece placement on fabric.
- Define materials, colorways, fabric physics or 3D simulation parameters.
- Embed the classification vocabulary in the format. The taxonomy is a separate document with its own version (§9.4), so that it can grow without a new format version.
- Replace the native file formats of CAD systems. OPF is an *exchange* and *working* format.

---

## 2. Terminology

- **Document**: One OPF JSON value that describes one style. The unit of exchange.
- **Producer**: A program, or an agent, that writes OPF documents.
- **Consumer**: A program, or an agent, that reads OPF documents.
- **Agent**: Software, typically built on a language model, that reads and changes documents to carry out a task.
- **Style**: A pattern design with one size run. A document describes exactly one style.
- **Garment**: One wearable item of a style (§9.1). A style usually has one garment. A set, such as a top with trousers, has several.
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
- **Classification**: A statement of what a piece or garment is, in terms of the taxonomy, with its provenance (§9).
- **Taxonomy**: The OPF Garment Taxonomy, the shared vocabulary of classification values ([`TAXONOMY.md`](TAXONOMY.md)).

---

## 3. Conventions

### 3.1 Requirement keywords

The key words MUST, MUST NOT, REQUIRED, SHOULD, SHOULD NOT, RECOMMENDED, MAY and OPTIONAL in this document are to be interpreted as described in [RFC 2119](https://www.rfc-editor.org/rfc/rfc2119) and [RFC 8174](https://www.rfc-editor.org/rfc/rfc8174) when, and only when, they appear in all capitals. Sections and paragraphs marked *(informative)* do not contain requirements.

### 3.2 Encoding

An OPF document is a JSON object ([RFC 8259](https://www.rfc-editor.org/rfc/rfc8259)) encoded in UTF-8. Every object in the format is closed: a property that this specification does not define MUST NOT appear. The JSON Schema enforces this with `additionalProperties: false`. The only open maps are classification `attributes` (§9.2), whose keys come from the taxonomy.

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
  "version": "0.5.0",          // REQUIRED: OPF version of this document (§12)
  "asset":   { ... },          // REQUIRED: provenance and units (§4.2)
  "style":   { ... },          // REQUIRED: style-level information (§4.3)
  "sizes":   ["26", "28"],     // REQUIRED: the style's size run (§4.4)
  "taxonomy": "0.1.0",         // OPTIONAL: taxonomy version of classifications (§9.4)
  "garments": [ ... ],         // OPTIONAL: the garments of the style (§9.1)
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
  "garment": "jacket",         // OPTIONAL: garments[].id (§9.1)
  "classification": { ... },   // OPTIONAL: what the piece is (§9.2)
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

The boundary SHOULD run **counter-clockwise** in the y-up coordinate system, so that the inside of the piece lies to the left of the direction of travel. A canonical direction makes documents easier to compare, to learn from and to edit, and it gives seam ranges a predictable direction. Many existing sources write either direction, so consumers MUST NOT assume it: a consumer that needs the direction computes it, for example from the sign of the enclosed area.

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
  "turned": false,                             // OPTIONAL (§7.5)
  "source": "authored",                        // OPTIONAL, default authored (§7.6)
  "confidence": 1                              // OPTIONAL (§7.6)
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

### 7.6 Provenance

Seams have the same `source` and `confidence` as classifications, with the same values and meaning (§9.5). Seams used to come only from authoring tools. Models can now reconstruct them from piece shapes, for example for patterns converted from DXF, and such a seam is a hypothesis that a consumer must be able to recognize.

- A seam without `source` is `authored`.
- A producer MUST write `source` for every seam that no person or authoring tool stated: `derived` for seams computed by fixed rules from authored data, `inferred` for seams estimated by a model, an agent or heuristics.
- `confidence` follows §9.5: only a calibrated estimate, usually only for `inferred` seams.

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
| `offset`      | number  | Distance between the target contour and the stitch line, in document units. Positive is towards the inside of the piece (see below) |
| `extendStart` | boolean | The stitch line extends beyond the start of the range               |
| `extendEnd`   | boolean | The stitch line extends beyond the end of the range                 |
| `corner`      | object  | Corner treatment: `curved` (boolean), `curvedLength` (number), `rightAngled` (boolean) |
| `placement`   | string  | Placement relative to a seam line, as named by the authoring tool (e.g. `"Seam Both"`) |
| `style`       | string  | The `id` of an entry in `topstitchStyles`                           |

All fields are OPTIONAL, but a topstitch MUST NOT be an empty object. Producers SHOULD write at least `name` or `target`.

The sign of `offset` does not depend on the direction of the contour. On a closed contour, a positive `offset` lies towards the inside of the area that the contour encloses, and a negative one outside it. On an open contour, a positive `offset` lies to the left of the contour's direction of travel (in y-up coordinates), and a negative one to the right.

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

## 9. Garments and classification

A pattern says how pieces are cut and sewn. It does not say what they are. Classification adds that: *this piece is a sleeve, on the left, in the shell layer; this garment is a regular-fit top with set-in sleeves.* The vocabulary for these statements is the taxonomy (§9.4). The format defines where the statements go and how a consumer reads them.

### 9.1 Garments

The OPTIONAL `garments` array lists the wearable items of the style:

```jsonc
"garments": [
  { "id": "jacket", "name": "Track jacket", "classification": { ... } },
  { "id": "pants",  "name": "Track pants",  "classification": { ... } }
]
```

| Field            | Type   | Description                                       |
| ---------------- | ------ | ------------------------------------------------- |
| `id`             | string | REQUIRED, non-empty. Unique within the document   |
| `name`           | string | OPTIONAL. Human-readable name                     |
| `classification` | object | OPTIONAL. What the garment is (§9.3)              |

A piece belongs to a garment through its `garment` property, which MUST match the `id` of an entry in `garments`.

- When `garments` has more than one entry, every piece MUST have a `garment`.
- When `garments` has exactly one entry, a piece without `garment` belongs to that garment.
- When `garments` is absent, all pieces belong to one implicit garment that has no classification. A piece MUST NOT have a `garment` then.

Producers SHOULD write `garments` when the style contains more than one garment, or when they classify the garment.

### 9.2 Piece classification

```jsonc
"classification": {
  "group": "sleeve",                 // REQUIRED
  "role": "sleeve-upper",            // OPTIONAL
  "attributes": {                    // OPTIONAL
    "side": "left", "position": "front", "region": "arm", "layer": "shell"
  },
  "source": "inferred",              // REQUIRED (§9.5)
  "confidence": 0.82                 // OPTIONAL (§9.5)
}
```

| Field        | Type   | Description                                                         |
| ------------ | ------ | ------------------------------------------------------------------- |
| `group`      | string | REQUIRED. A piece group of the taxonomy: what kind of piece this is |
| `role`       | string | OPTIONAL. A role of that group: what the piece is precisely         |
| `attributes` | object | OPTIONAL. Piece attributes of the taxonomy, attribute id → value id |
| `source`     | string | REQUIRED. `authored`, `derived` or `inferred` (§9.5)                |
| `confidence` | number | OPTIONAL. In [0, 1] (§9.5)                                          |

A classification without `role` is a *group-only* statement. It is valid and useful: it says what kind of piece this is when the exact role is uncertain. A producer that cannot classify a piece at all omits `classification`.

Classification applies to the piece in every size.

### 9.3 Garment classification

```jsonc
"classification": {
  "category": "outerwear",           // OPTIONAL
  "attributes": {                    // OPTIONAL
    "fit": "regular", "sleeveConstruction": "raglan", "opening": "full-zip"
  },
  "source": "authored",              // REQUIRED (§9.5)
  "confidence": 1                    // OPTIONAL (§9.5)
}
```

`category` is a garment category of the taxonomy. `attributes` maps garment attributes of the taxonomy to their values. `source` and `confidence` apply to the whole object.

### 9.4 Taxonomy

The values of `group`, `role`, `category` and `attributes` come from the **OPF Garment Taxonomy** ([`TAXONOMY.md`](TAXONOMY.md)). It is a separate document with its own semantic version, so that new roles and attributes do not need a new format version.

A document that contains a `classification` MUST declare the taxonomy version it uses in the top-level `taxonomy` property, e.g. `"taxonomy": "0.1.0"`. The machine-readable taxonomy of that version is published at `https://open-patterns.org/taxonomy/opf-taxonomy-<version>.json`.

Every classification value MUST be defined by the declared taxonomy version, unless it starts with `x-` and is therefore an extension (§9.6). In addition, a `role` MUST be a role of the classification's `group`.

### 9.5 Source and confidence

`source` states where a classification, or a seam (§7.6), comes from:

| `source`   | Meaning                                                                                                   |
| ---------- | --------------------------------------------------------------------------------------------------------- |
| `authored` | A person stated it, in the authoring tool or by labelling the document.                                   |
| `derived`  | Computed deterministically from authored data, e.g. from where the piece is arranged on the avatar or from a vendor's own piece type. |
| `inferred` | Estimated by a classifier, a model or an agent from geometry, seams and names.                            |

`confidence` is the producer's estimate of the probability that the classification is correct. It is meaningful only when the producer calibrated it. Producers SHOULD write `confidence` for `inferred` classifications when they can calibrate it, and SHOULD NOT write an uncalibrated number.

A classification often combines evidence of different kinds, for example an inferred role with a side derived from the authoring tool. `source` then names the weakest kind that any part of the classification has, in the order `inferred` < `derived` < `authored`. A producer that wants to keep the stronger evidence apart MAY leave the weaker parts out.

An inferred classification is a hypothesis. A person or tool that confirms it SHOULD change `source` to `authored` and remove `confidence`.

### 9.6 Values outside the taxonomy

A producer that needs a value the taxonomy does not define MAY use an extension value that starts with `x-`, for example `"role": "x-kneepad"` or `"attributes": { "x-print": "sublimated" }`. Future taxonomy versions do not define values that start with `x-`.

Producers SHOULD prefer the nearest group with no role over an extension role, and SHOULD propose missing values for the taxonomy instead of relying on extensions. Mappings from a vendor's or brand's own vocabulary to the taxonomy belong in the producer, not in the document.

---

## 10. JSON Schema

The JSON Schema in [`schema/opf.schema.json`](schema/opf.schema.json) (JSON Schema draft 2020-12) is the normative definition of the document *structure*: which properties exist, their types, which are required and which values are allowed. Each version has its own schema; its `$id` names the version, e.g. `https://open-patterns.org/schema/opf-0.5.0.json`. When this document and the schema disagree about structure, the schema is authoritative, and the disagreement is an erratum in this document.

The schema does not contain the taxonomy's values, and it cannot express the rules that relate values to each other, such as index ranges and reference resolution. §11.2 lists those rules.

---

## 11. Conformance

### 11.1 Document conformance

A document is **conformant** with OPF 0.5.0 when:

1. It is valid against the JSON Schema of OPF 0.5.0 (§10), and
2. It satisfies every rule in §11.2.

### 11.2 Semantic rules

1. `vertices` of every snapshot has an even number of elements (§5.3).
2. Every vertex index is less than `vertices.length / 2` of its snapshot (§5.3).
3. The `boundary` of every snapshot has `closed: true` (§5.4).
4. Every key of a piece's `sizes` is a member of the document's `sizes` (§5.1).
5. Piece `id` values are unique, `garments` `id` values are unique, and `topstitchStyles` `id` values are unique (§5.1, §8.2, §9.1).
6. Every piece reference in `sewing` and `topstitching` resolves to exactly one piece (§7.1).
7. Every contour reference resolves to a contour in every snapshot of the referenced piece (§7.2).
8. On open contours, seam sides satisfy the ordering rule for `start` and `end` (§7.3).
9. Every topstitch `style` matches a `topstitchStyles` entry (§8.2).
10. Piece `garment` values follow the rules of §9.1.
11. A document with a `classification` declares `taxonomy` (§9.4).
12. Every classification value is defined by the declared taxonomy version, or is an extension value (§9.4, §9.6).

The repository's checker, [`scripts/check.mjs`](scripts/check.mjs), tests both the schema and these rules.

### 11.3 Producer rules

Producers:

- MUST write conformant documents.
- MUST write the `version` of the specification that they conform to.
- MUST keep the order of contour arrays stable across the sizes of a piece (§5.5).
- MUST write the `source` that is true of each classification and each seam: never `authored` for anything that no person or authoring tool stated (§7.6, §9.5).
- SHOULD write boundaries counter-clockwise (§5.4).
- SHOULD give every piece an `id`, and SHOULD reference pieces by `id` (§7.1).
- SHOULD keep a piece's `id` when they change the piece, so that references and comparisons stay valid (§1, goal 6).
- SHOULD include a snapshot for the base size in every piece (§5.1).
- SHOULD deduplicate vertices of a snapshot (§5.3).
- SHOULD omit a classification rather than guess one without basis (§9.2).

Agents that change documents are producers.

### 11.4 Consumer rules

Consumers:

- MUST flip the y axis when they render into a y-down coordinate system (§3.3).
- MUST interpret all coordinates and lengths in `asset.unit` (§3.3).
- MUST treat a missing `reversed` as `false` (§7).
- MUST treat the `cubic` segments as authoritative over `curvePoints` (§6.3).
- MUST NOT assume that a piece exists in every size of the run (§4.4).
- MUST NOT assume that vertex indices correspond across the snapshots of a piece (§5.3).
- MUST NOT assume the direction of a boundary (§5.4).
- MUST read a seam without `source` as `authored` (§7.6).
- MUST NOT present an `inferred` classification or seam as a fact (§7.6, §9.5).
- MAY ignore `qualityValidation`, `fold`, `turned`, `topstitching`, `topstitchStyles`, `garments` and `classification`.
- SHOULD read a document whose `version` has the same major and minor version as the version they support, whatever its patch version.

When a consumer does not know a classification value, for example because the document declares a newer taxonomy version or uses an extension value:

- An unknown `role` is read as a group-only classification.
- An unknown `group` or `category` is read as no classification.
- An unknown attribute or attribute value is ignored.

A consumer MUST NOT reject a document because of an unknown classification value.

---

## 12. Versioning

This document specifies OPF version **0.5.0**. OPF versions have the form `<major>.<minor>.<patch>`, following [Semantic Versioning](https://semver.org/).

- **Before 1.0.0**, a minor version MAY contain breaking changes. The "Changes" section MUST list each breaking change.
- **From 1.0.0**, a minor version contains only backward-compatible additions, such as new optional properties. Only a major version can contain breaking changes.
- A patch version contains only clarifications and errata. It does not change which documents are conformant.
- A **breaking change** removes or renames a property, changes its type or meaning, makes an optional property required, or narrows the allowed values.
- After the release of a version, a change to its normative text or its schema requires a new version.

The taxonomy follows the same rules, with its own version number. Adding a group, role, attribute or value is a minor change; removing or renaming one, or changing its meaning, is breaking. A format version does not require a particular taxonomy version.

### 12.1 Documents from earlier versions

Versions before 0.5.0 were internal drafts and were not published. 0.5.0 is additive over 0.4.0, the last of them, for which documents exist. A consumer of 0.5.0 SHOULD also read 0.4.0 documents, which have no `taxonomy`, `garments` or `classification`. A 0.4.0 document becomes a conformant 0.5.0 document when its `version` is changed to `"0.5.0"`.

### 12.2 Considered and deferred

These items stay for a future version. [`ROADMAP.md`](ROADMAP.md) gives the planned order.

- **Named edges and landmarks.** Names for contour ranges, such as armhole, neckline and hem, as normalized ranges like seam sides. They are what edit instructions refer to.
- **Points of measure**: garment measurements between landmarks, with tolerances.
- **Grading rules.** Every size's geometry is stored explicitly. A planned `grading` block will express the size run as the base snapshot plus per-vertex offsets, or as grade rules at grade points, with materialized snapshots as an optional derived form.
- **Seam allowance** as an explicit width. Today it is implicit in the relationship between `boundary` (cut line) and `sewLines` (stitch line).
- **Notch geometry**: angle, depth and width.
- **Placement on the body.** Where each piece sits around the body before simulation, as a 3D transform or as a body landmark. It makes a document simulation-ready and lets a tool compare a draped result with a reference.
- **Relations between garments**: layer order and relations such as *worn over* and *tucked into*, for sets and styling garments.

---

## 13. Changes from 0.4.0

0.5.0 is additive (§12.1):

- §9.1: Optional document-level `garments`, and optional `piece.garment`. A document can describe a set of garments.
- §9.2, §9.3: Optional `classification` of pieces and garments, with required `source` and optional `confidence`.
- §9.4: Optional top-level `taxonomy`, the version of the OPF Garment Taxonomy that classification values come from. The taxonomy is published separately, starting with version 0.1.0.
- §11.2: Rules 10–12 for garments and classification values.
- §7.6: Optional `source` and `confidence` on seams. A seam without `source` is authored, as all seams in 0.4.0 documents are.

Changes to the text:

- §1: The motivation and goals cover software agents as well as exchange. The non-goal "define a fixed taxonomy of piece types" is replaced: OPF defines a shared vocabulary, but keeps it out of the format schema.
- §2: New terms: agent, garment, classification, taxonomy.
- §3.2: Classification `attributes` are the only open maps of the format.
- §5.4: Boundaries SHOULD run counter-clockwise; consumers do not assume it.
- §8.1: The sign of a topstitch `offset` is defined: positive is towards the inside. Earlier text did not say.
- §11.3, §11.4: Producer and consumer rules for classifications, including how to read unknown values.
- §12: The versioning rules also govern the taxonomy.
- Appendix C: How agents use OPF.

---

## Appendix A: Worked example

A minimal sleeveless top in two sizes: a front and a back panel, sewn along one side seam, with a hem topstitch on the front. Size `M` is size `S` scaled by 1.05, so the normalized seam parameters are the same in both sizes. The front's classification was authored; the back's was inferred by a classifier, whose calibrated confidence for this case is 0.9. The file is [`examples/minimal.opf.json`](examples/minimal.opf.json).

The front's boundary runs `0 → 1 → 2 → 3 → 4 → 0` with a total length of 2000 mm in size `S`. Its right edge, from vertex 1 (at 400 mm, parameter 0.2) to vertex 3 (at 1000 mm, parameter 0.5), is sewn to the back's left edge. The back's left edge is traversed in reverse, from vertex 0 (parameter 0, the same point as 1) down to vertex 3 (parameter 0.7). The two notches sit at the midpoints of both traversals (parameters 0.35 and 0.85), so they meet when the seam is sewn.

```json
{
  "version": "0.5.0",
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
  "taxonomy": "0.1.0",
  "garments": [
    {
      "id": "top",
      "name": "Sleeveless top",
      "classification": {
        "category": "top",
        "attributes": { "fit": "regular", "sleeveConstruction": "sleeveless", "opening": "pullover" },
        "source": "authored"
      }
    }
  ],
  "pieces": [
    {
      "id": "front",
      "name": "FRONT",
      "garment": "top",
      "classification": {
        "group": "body",
        "role": "panel",
        "attributes": { "position": "front", "side": "center", "region": "torso", "layer": "shell" },
        "source": "authored"
      },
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
      "garment": "top",
      "classification": {
        "group": "body",
        "role": "panel",
        "attributes": { "position": "back" },
        "source": "inferred",
        "confidence": 0.9
      },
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

A producer that converts ASTM DXF files maps the layers as follows. ASTM DXF has no construction data, so documents converted from it have no `sewing`, `topstitching` or `topstitchStyles`. Their only semantic hints are piece names and free text, so any classification of their pieces is `inferred`.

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

## Appendix C: OPF in agent workflows *(informative)*

An agent that changes a pattern works in a loop. OPF supports each step without vendor software:

1. **Read.** The agent loads the document and finds what the task refers to through classification: *the sleeves* are the pieces with group `sleeve`; *the jacket* is a garment. Where classifications are missing or `inferred`, the agent can classify pieces itself and record its result as `inferred`.
2. **Change.** The agent edits geometry and construction data. Because seams and topstitches refer to pieces by `id` and to contours by normalized ranges, they stay attached when the agent moves or reshapes a piece, and they apply to every size.
3. **Verify.** The agent runs the conformance check (§11) on the result. A schema error or a broken rule, such as a seam that refers to a removed contour, is caught before anyone sees the pattern. Checks beyond conformance, such as comparing the lengths of the two sides of each seam, use the same data.
4. **Explain.** The agent compares the document before and after. Stable piece ids and normalized ranges let a comparison report changes at the level of pieces and contour regions, e.g. *"the sleeve cap of SLEEVE (sizes 36–44) was reshaped between 0.12 and 0.31"*, instead of listing changed coordinates. With classification, the report can say *sleeve* instead of a vendor's piece name.

Named edges and points of measure (§12.2) will let instructions and reports refer to *the armhole* or *the chest width* directly.

---

## Appendix D: Version history *(informative)*

- **0.5.0** — First public release. Semantics, additive (§13): `garments`, piece and garment `classification`, and the `taxonomy` version, with the OPF Garment Taxonomy published separately. Provenance of seams. Boundary direction and the sign of topstitch offsets defined. Motivation extended to software agents.
- **0.4.0** — Internal draft. Construction data, additive: optional `piece.id`; document-level `sewing`, `topstitching` and `topstitchStyles`. Sourced from garment CAD and 3D tools. Its final text added terminology, conformance and versioning sections, and made explicit that piece sizes must be in the size run, `vertices` has even length, vertex indices are in range, and topstitch styles resolve.
- **0.3.0** — Internal draft. Inverted nesting: pieces hold self-contained per-size snapshots with local vertex pools. The boundary is chained into a single closed contour. Contours with `lines` and `cubic` segments (SVG path semantics). Singular `grainLine` and `mirrorLine`. Notch objects. Point layers as vertex index arrays. Optional `qualityValidation`. Sparse size runs.
- **0.2.0** — Internal draft. `version` field. `unit` as `"mm"` or `"inch"`. Annotation arrays. All ASTM layers, including sew lines, cutouts, notch types and quality validation.
- **0.1.0** (implicit) — Internal draft. Direct DXF transcription: per-layer shape collections keyed by size, numeric units, a single raw annotation.

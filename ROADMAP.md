# Roadmap

OPF has three tracks: the **format** ([SPEC.md](SPEC.md)), the **taxonomy** ([TAXONOMY.md](TAXONOMY.md)), and the **tools** that produce, check and use documents. This page gives their planned order. It is a plan, not a promise. Each step is a separate version so that it can be reviewed and adopted on its own, and versions before 1.0.0 may still change earlier decisions ([SPEC.md §12](SPEC.md#12-versioning)).

The direction: OPF is an exchange format for patterns, and the foundation for software agents that work on patterns. Every step adds something an agent needs to read a pattern, change it, check the result and explain what changed.

## Format

Versions before 0.5.0 were internal drafts. 0.5.0 is the first public release.

| Version | Status | Theme | Content |
| ------- | ------ | ----- | ------- |
| 0.1.0 – 0.3.0 | internal | Geometry | DXF transcription, then per-size snapshots with vertex pools, closed boundaries, `lines`/`cubic` contours, notches, all ASTM layers. |
| 0.4.0 | internal | Construction | `piece.id`; `sewing` as size-independent contour ranges; `topstitching`, `topstitchStyles`. |
| **0.5.0** | **released** | **Semantics** | `garments`; piece and garment `classification` with `source` and `confidence`; `taxonomy` version; the OPF Garment Taxonomy as a separate document. Provenance of seams, so that seams reconstructed by a model are marked as such. Counter-clockwise boundaries and a defined sign for topstitch offsets. |
| 0.6.0 | planned | Named edges | Names for contour ranges (armhole, neckline, hem, waist, leg opening, center front), as normalized ranges like seam sides, with `source` like classifications. Most are derivable: the range of a body panel sewn to a sleeve cap is its armhole. Edges are what edit instructions name. |
| 0.7.0 | planned | Measurements | Points of measure: garment measurements between landmarks (chest width, sleeve length, …) per size, with tolerances. They let a person or an agent state and verify a change in garment terms. |
| 0.8.0 | planned | Grading | A `grading` block: base snapshot plus per-vertex offsets, or grade rules at grade points, with materialized snapshots as a derived form. Size system and body measurements of the size run. |
| 0.9.0 | planned | Assembly on the body | Placement of each piece around the body before simulation, as a 3D transform or a body landmark, so that a document is simulation-ready and a tool can compare the drape with a reference. Layer order and relations between garments (*worn over*, *tucked into*) for sets and styling garments. Sources already have this data: 3D garment tools arrange pieces on an avatar. |
| 0.10.0 | planned | Construction details | Explicit seam allowance widths, notch geometry (angle, depth, width), hem and fold allowances. |
| 1.0.0 | goal | Stable | See the criteria below. |

The order of 0.6 to 0.10 follows what agents and their users need first. It may change with feedback.

### Criteria for 1.0.0

- At least two independent producers from different sources (for example a DXF converter and a 3D garment tool exporter) and two consumers, writing and reading conformant documents.
- A public conformance test suite: valid and invalid documents with the expected checker results.
- The taxonomy at 1.0.0, evaluated on garments beyond one brand and one product category.
- Every item in [SPEC.md §12.2](SPEC.md#122-considered-and-deferred) either specified or explicitly out of scope.

## Taxonomy

| Version | Status | Content |
| ------- | ------ | ------- |
| **0.1.0** | **released** | 10 piece groups, 40 roles, 6 piece attributes, garment category and 11 garment attributes. Derived from a labelling vocabulary for a sportswear corpus; 389 hand-labelled pieces of 18 styles fit it unchanged. |
| 0.2.0 | planned | Edge names, for format 0.6.0. |
| later | open | Collar types; more categories and roles as tailored, formal and lingerie garments are classified. |
| 1.0.0 | goal | Stable ids, evaluated across brands and categories. |

## Tools

These are not part of the specification, but they decide whether OPF is useful.

| Tool | Status | Purpose |
| ---- | ------ | ------- |
| Conformance checker (`scripts/check.mjs`) | available | Schema and semantic rules, classification values against the taxonomy. |
| Command line ([opf-cli](https://github.com/open-patterns-org/opf-cli)) | available | Verify, summarize, convert and draw documents with one command, for people, scripts and coding agents. |
| DXF → OPF converter ([dxf2opf](https://github.com/open-patterns-org/dxf2opf)) | available | Read ASTM/AAMA DXF exports of pattern CAD systems. |
| OPF → DXF converter ([opf2dxf](https://github.com/open-patterns-org/opf2dxf)) | available | Write ASTM/AAMA DXF for pattern CAD systems. |
| SVG renderer ([opf2svg](https://github.com/open-patterns-org/opf2svg)) | available | Draw documents at true scale. |
| React viewer ([opf-react](https://github.com/open-patterns-org/opf-react)) | available | Show documents in web apps, and build viewers with your own layers and tools. |
| Semantic diff | available in [astm-parser](https://github.com/ksons/astm-parser) | Compare documents. Currently at format 0.4.0. |
| Piece classifier | in development | Infers piece classifications from seams and geometry (`source: inferred`). |
| 3D garment tool exporters | in development | Write OPF with sewing data and authored or derived classifications. |
| Agent tool server (MCP) | planned | Exposes validate, diff, classify and render to agents, so that any agent can work on OPF documents. |
| Conformance test suite | planned | Required for 1.0.0. |
| Converter from research datasets (e.g. GarmentCodeData) | considered | A large public benchmark for classifiers and agents. |

## How to influence the roadmap

Open an issue with a concrete case: a pattern that OPF cannot represent, a piece the taxonomy cannot classify, or a task an agent cannot carry out. Cases from real garments decide what comes next.

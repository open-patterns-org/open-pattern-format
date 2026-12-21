# OPF Garment Taxonomy

**Version 0.1.0** — Released 2026-12-21

**Authors:** [Kristian Sons](https://github.com/ksons), PixaScale GmbH [![pixascale.com](site/public/external-link.svg)](https://pixascale.com "pixascale.com")

The OPF Garment Taxonomy is the shared vocabulary for saying what a pattern piece or a garment *is*. OPF documents use it in `classification` objects ([SPEC.md §9](SPEC.md#9-garments-and-classification)). The machine-readable source is [`taxonomy/opf-taxonomy.json`](taxonomy/opf-taxonomy.json). The tables in this document are generated from it.

The taxonomy is versioned separately from the format, so that it can grow as more garments are classified without a new format version. A document names the version it uses in its top-level `taxonomy` property.

---

## 1. Structure

The taxonomy has two parts.

**Pieces** are classified on two levels, plus attributes:

- A **group** says what kind of piece it is: `body`, `sleeve`, `collar`, `hood`, `band`, `pocket`, `finishing`, `closure`, `trim` or `notion`.
- A **role** within the group says precisely what it is: a `sleeve` group piece is a one-piece `sleeve`, a `sleeve-upper` or a `sleeve-under`.
- **Attributes** say where and how the piece is used: `side`, `position`, `region`, `level`, `layer` and `fabric`.

**Garments** are classified by a **category** (`top`, `outerwear`, `trousers`, …) and garment **attributes**: `fit`, `sleeveConstruction`, `neckline`, `opening`, lengths, and so on.

```jsonc
// a piece
"classification": {
  "group": "sleeve", "role": "sleeve-upper",
  "attributes": { "side": "left", "region": "arm", "layer": "shell" },
  "source": "inferred", "confidence": 0.82
}

// a garment
"classification": {
  "category": "outerwear",
  "attributes": { "fit": "regular", "sleeveConstruction": "raglan", "opening": "full-zip" },
  "source": "authored"
}
```

## 2. Principles

1. **Two levels, and the group alone is a valid answer.** When the evidence supports the group but not the role, a classification names only the group. Consumers that need the coarse level, such as cut planning, viewers and change summaries, still get a useful answer, and a classifier does not have to guess.
2. **Known ambiguities stay inside a group.** Cuff and neckband, upper and under sleeve, facing and binding are hard to tell apart from geometry and seams. Each pair shares a group, so the group-level answer stays reliable when the role is not.
3. **Where a piece sits is an attribute, not a role.** Front/back, left/right and shell/lining are independent of what a piece is. A left front lining panel is `body/panel` with `side: left`, `position: front`, `layer: lining`, not a role of its own.
4. **Construction decides, not appearance.** Roles follow how a piece is built into the garment. A shoulder piece is a `yoke` only when body panels hang from it; a piece sewn on top of a complete shell is a `trim/applique`, whatever it looks like.
5. **Trade terms.** Ids follow common pattern-making usage (`undercollar`, `yoke`, `placket`), so that the vocabulary reads naturally to pattern makers and maps onto vendor vocabularies.
6. **Brand- and vendor-neutral.** Values are defined by garment construction and body facts, never by a brand's product codes or a tool's internal classes. Age groups, for example, are defined by body height as in EN 13402. Mapping a vendor's or brand's own vocabulary to the taxonomy is the producer's job.

## 3. Using the taxonomy

- A role MUST belong to the group it is used with.
- Values that start with `x-` are extensions ([SPEC.md §9.6](SPEC.md#96-values-outside-the-taxonomy)). The taxonomy never defines such values.
- A consumer that meets a value it does not know, for example from a newer version, reads an unknown role as group-only, an unknown group or category as no classification, and ignores unknown attributes ([SPEC.md §11.4](SPEC.md#114-consumer-rules)).
- A piece that cannot be classified has no `classification`. There is no `unknown` group.

## 4. Versioning

The taxonomy follows the versioning rules of the format ([SPEC.md §12](SPEC.md#12-versioning)) with its own version number. Adding a group, role, attribute or value is a minor change. Removing or renaming one, or changing its meaning, is a breaking change, which before 1.0.0 is allowed in a minor version and must be listed in the history below.

The machine-readable taxonomy of each version is published at `https://open-patterns.org/taxonomy/opf-taxonomy-<version>.json`.

## 5. Vocabulary

<!-- BEGIN GENERATED: node scripts/taxonomy-tables.mjs -->

### Piece groups and roles

| Group | Roles |
| ----- | ----- |
| `body` | `panel`, `yoke`, `gusset`, `godet` |
| `sleeve` | `sleeve`, `sleeve-upper`, `sleeve-under` |
| `collar` | `collar`, `undercollar`, `collar-stand` |
| `hood` | `hood-side`, `hood-center`, `hood-peak` |
| `band` | `neckband`, `cuff`, `waistband`, `hem-band`, `armhole-band` |
| `pocket` | `patch-pocket`, `pocket-bag`, `pocket-facing`, `pocket-flap`, `welt` |
| `finishing` | `facing`, `binding`, `casing` |
| `closure` | `placket`, `fly`, `zip-guard` |
| `trim` | `label`, `applique`, `strap`, `shoulder-pad`, `sleeve-head` |
| `notion` | `zipper-tape`, `drawcord`, `elastic`, `tape`, `piping`, `lace` |

#### `body`: Body

Main shell pieces of torso, skirt and trouser legs (front, back, side panels).

| Role | Label | Definition |
| ---- | ----- | ---------- |
| `panel` | Panel | Main body piece: front, back, side panel, trouser leg, skirt panel. Also contrast strips or inserts along a body seam (e.g. strips in a raglan seam), which belong to the side they continue into. Where the panel sits is given by the region and position attributes. |
| `yoke` | Yoke | Shaped panel across shoulders, back or hips that a lower panel is sewn to. If the panels continue underneath it (it is sewn on top of them), it is an overlay: trim/applique, region shoulder. |
| `gusset` | Gusset | Piece inserted where seams meet, to add room for movement: crotch, underarm. Length does not decide: a strip that fills the crotch and runs down the inner legs (knee to knee) is still a gusset (region crotch). A piece that only runs along one seam, such as underarm to hem, is a side panel (body/panel, position side). Not a hood centre strip (use hood/hood-center). |
| `godet` | Godet | Triangular flare inserted into a slit or seam, usually at a hem. |

#### `sleeve`: Sleeve

Pieces that cover the arm, including raglan and two-piece sleeves.

| Role | Label | Definition |
| ---- | ----- | ---------- |
| `sleeve` | Sleeve | One-piece sleeve (set-in, raglan, dropped shoulder). A sleeve cut into sections is still 'sleeve' for every section: raglan halves split along the overarm (position front/back); a sleeve split crosswise into a shoulder section and a lower sleeve (level upper/lower, region shoulder/arm); a saddle strap cut as a separate piece (region shoulder). The seams decide, not the cap: when the lengthwise seams run along the back of the arm and the inner arm (one piece over the top and front of the arm, one over the back and underarm), it is a two-piece sleeve (sleeve-upper/sleeve-under), set-in or raglan. |
| `sleeve-upper` | Top sleeve | Larger, outer piece of a two-piece sleeve: covers the top and front of the arm; the seams to the under sleeve run along the back of the arm and the inner arm. Set-in (tailored) or raglan; a raglan top sleeve reaches the neckline. Not a raglan half split along the overarm (sleeve/sleeve, position front/back). |
| `sleeve-under` | Under sleeve | Smaller, inner piece of a two-piece sleeve, facing the body: covers the back of the arm and the underarm. Set-in or raglan; a raglan under sleeve may end at the underarm, joining the body pieces there. |

#### `collar`: Collar

Shaped pieces that stand or fall at the neckline. A straight rib band is a band/neckband, not a collar.

| Role | Label | Definition |
| ---- | ----- | ---------- |
| `collar` | Collar / top collar | Visible collar ply, or a one-piece collar (shirt, polo, mandarin, sailor). |
| `undercollar` | Undercollar | Hidden ply under the top collar; usually the one sewn to the neckline in tailored garments. |
| `collar-stand` | Collar stand | Narrow band between neckline and collar fall (shirt collar stand), separate piece. |

#### `hood`: Hood

Pieces of a hood. Hood lining: same roles with layer=lining.

| Role | Label | Definition |
| ---- | ----- | ---------- |
| `hood-side` | Hood side | Left or right side of a two- or three-piece hood (side=left/right), or a one-piece hood (side=center). |
| `hood-center` | Hood centre panel | Centre strip or gusset running from forehead to nape between the hood sides. |
| `hood-peak` | Hood peak / visor | Brim or visor piece at the hood opening. |

#### `band`: Band

Bands that finish an opening, usually folded and often rib. Role is decided by the opening it finishes.

| Role | Label | Definition |
| ---- | ----- | ---------- |
| `neckband` | Neckband | Band finishing the neckline (rib crew neck, mock neck band). |
| `cuff` | Cuff | Band or folded piece finishing a sleeve end or trouser leg end (rib cuff, shirt cuff, ankle cuff). Construction details such as a thumbhole are not classified. |
| `waistband` | Waistband | Band at the waist of trousers, shorts or skirts, incl. elasticated/drawcord waistbands. |
| `hem-band` | Hem band | Band finishing the bottom hem of a top (rib welt of a sweatshirt or bomber). |
| `armhole-band` | Armhole band | Band finishing a sleeveless armhole. |

#### `pocket`: Pocket

Everything belonging to a pocket.

| Role | Label | Definition |
| ---- | ----- | ---------- |
| `patch-pocket` | Patch pocket | Pocket sewn on the outside of a panel along most of its outline (incl. kangaroo pocket). |
| `pocket-bag` | Pocket bag | Inside bag ply of a side-seam, slash or welt pocket. |
| `pocket-facing` | Pocket facing | Self-fabric piece facing the pocket opening, sewn onto the bag so the lining doesn't show. |
| `pocket-flap` | Pocket flap | Flap covering a pocket opening. |
| `welt` | Welt / jetting | Strip finishing a welt or jetted pocket opening. |

#### `finishing`: Finishing

Pieces that finish an edge from the inside or wrap it.

| Role | Label | Definition |
| ---- | ----- | ---------- |
| `facing` | Facing | Piece shaped like the edge it finishes, turned to the inside (front, neck, armhole, hem facing). |
| `binding` | Binding | Narrow strip wrapped around a raw edge, visible on both sides. |
| `casing` | Casing / tunnel | Channel carrying a drawcord or elastic, as a separate piece. |

#### `closure`: Closure

Pieces that build an opening and its fastening.

| Role | Label | Definition |
| ---- | ----- | ---------- |
| `placket` | Placket | Strip forming a buttoned or zipped opening (polo/shirt placket, sleeve placket). |
| `fly` | Fly | Fly facing or fly shield of a trouser front opening. |
| `zip-guard` | Zip guard | Flap or strip behind or over a zip, incl. chin guard / zip garage. |

#### `trim`: Trim

Fabric pieces added to a garment but not part of its shell.

| Role | Label | Definition |
| ---- | ----- | ---------- |
| `label` | Label | Brand, care or size label. |
| `applique` | Appliqué / overlay | Piece sewn on top of a shell that is complete underneath, decorative or reinforcing, of any size: badge, elbow or forearm patch, a shoulder overlay that looks like a yoke. Where it sits is given by region and position (e.g. region shoulder, or region arm with position back); its layer is shell. A patch with an opening is a pocket (pocket/patch-pocket). |
| `strap` | Strap / tab / loop | Strap, tab, belt loop or hanger loop. |
| `shoulder-pad` | Shoulder pad | Pad shaping the shoulder. |
| `sleeve-head` | Sleeve head | Wadding strip supporting the sleeve cap. |

#### `notion`: Notion

Non-fabric components (zips, cords, tapes, lace) that authoring tools represent as pattern pieces, usually thin strips.

| Role | Label | Definition |
| ---- | ----- | ---------- |
| `zipper-tape` | Zipper tape | Zip tape carrier strip. |
| `drawcord` | Drawcord | Cord, drawstring. |
| `elastic` | Elastic | Elastic tape. |
| `tape` | Tape | Neck tape, seam tape, reinforcement tape. |
| `piping` | Piping | Corded strip inserted into a seam. |
| `lace` | Lace | Lace trim. |

### Piece attributes

#### `side`

Which half of the body the piece is on, as worn.

| Value | Definition |
| ----- | ---------- |
| `left` | Wearer's left. |
| `right` | Wearer's right. |
| `center` | Straddles the centre line (cut on fold or one piece across CF/CB), or a single centred piece. |

#### `position`

Where on the circumference of its region the piece sits.

| Value | Definition |
| ----- | ---------- |
| `front` | Front of the body / limb. |
| `back` | Back of the body / limb. |
| `side` | Side panel between front and back. |
| `around` | Wraps all the way round (tube bands, one-piece legs, side-seamless bodies). |

#### `region`

Body region the piece covers when worn.

| Value | Definition |
| ----- | ---------- |
| `head` |  |
| `neck` |  |
| `shoulder` |  |
| `torso` |  |
| `waist` |  |
| `arm` |  |
| `wrist` |  |
| `crotch` |  |
| `leg` |  |
| `ankle` |  |

#### `level`

Vertical split within the region, for pieces cut into stacked sections (yoke over panel, upper/lower leg, colour-blocked sleeve). Omit when the piece spans the whole region.

| Value | Definition |
| ----- | ---------- |
| `upper` |  |
| `middle` |  |
| `lower` |  |

#### `layer`

Construction layer, outermost first. Facing is a role (finishing/facing), not a layer.

| Value | Definition |
| ----- | ---------- |
| `shell` | Outer, visible fabric. |
| `lining` | Inner lining, incl. mesh linings. |
| `insulation` | Padding / wadding layer (puffer, quilted). |
| `interlining` | Fusible or sew-in interfacing that stiffens another piece. |

#### `fabric`

Fabric class of the piece.

| Value | Definition |
| ----- | ---------- |
| `woven` |  |
| `knit` | Jersey, fleece, interlock. |
| `rib` | Rib knit (bands). |
| `mesh` |  |
| `nonwoven` | Wadding, fusible, felt. |
| `other` |  |

### Garment category

What the garment is, by body coverage. Lengths are separate attributes (sleeveLength, legLength).

| Value | Definition |
| ----- | ---------- |
| `top` | Upper-body garment worn as a base or mid layer: tee, polo, sweatshirt, pullover hoodie, tank top, shirt. |
| `outerwear` | Upper-body garment worn over a top: jacket, coat, windbreaker, track jacket, full-zip hoodie. |
| `vest` | Sleeveless outer layer: gilet, padded or tailored vest. A sleeveless tank top is a top. |
| `dress` | One piece covering torso and legs as a skirt. |
| `jumpsuit` | One piece covering torso and both legs: jumpsuit, overall, bodysuit with legs. |
| `trousers` | Any two-legged bottom: trousers, track pants, shorts, tights, leggings. |
| `skirt` | Unbifurcated bottom. |
| `swimwear` | Swimsuit, bikini, swim shorts, rash guard worn for swimming. |
| `underwear` | Bra, briefs, undershirt, base layer worn under clothing. A sports bra worn as an outer layer is a top. |
| `other` | Accessories and anything else. A set lists each of its garments with its own category. |

### Garment attributes

#### `gender`

Intended wearer, as stated for the product. It cannot be judged reliably from the pattern alone.

| Value | Definition |
| ----- | ---------- |
| `male` |  |
| `female` |  |
| `unisex` |  |

#### `ageGroup`

Intended wearer's age group, defined by body height as children's size systems do (e.g. EN 13402).

| Value | Definition |
| ----- | ---------- |
| `adult` | Adult sizes (including teen sizes above 176 cm). |
| `junior` | Body height about 128-176 cm (roughly 8-16 years). |
| `kids` | Body height about 104-128 cm (roughly 4-8 years). |
| `infant` | Body height below 104 cm (roughly 0-4 years). |

#### `sleeveLength`

Where the sleeve ends. Only for garments with sleeves.

| Value | Definition |
| ----- | ---------- |
| `short` | Above the elbow (incl. cap sleeves). |
| `elbow` | Around the elbow. |
| `three-quarter` | Between elbow and wrist. |
| `long` | To the wrist or beyond. |

#### `legLength`

Where the leg or hem ends: trousers, skirts, dresses, jumpsuits.

| Value | Definition |
| ----- | ---------- |
| `above-knee` | Shorts, mini. |
| `knee` | Around the knee: knee shorts, knee-length skirt. |
| `calf` | Between knee and ankle: capri, 3/4 and 7/8 tights, midi. |
| `ankle` | To the ankle or floor: full-length trousers, maxi. |

#### `legShape`

Silhouette of the leg from knee to hem. Only for two-legged bottoms whose legs reach below the knee, so not for shorts. Independent of fit: a regular-fit pant can be tapered.

| Value | Definition |
| ----- | ---------- |
| `straight` | About the same width from knee to hem. |
| `tapered` | Narrows clearly towards the hem (joggers, tapered chinos, skinny). |
| `wide` | Wide from hip to hem without narrowing (wide-leg, palazzo, baggy). |
| `flared` | Widens below the knee (bootcut, flare). |

#### `fit`

Ease of the whole garment relative to the body.

| Value | Definition |
| ----- | ---------- |
| `body-skimming` | Zero or negative ease: tights, compression, leggings. |
| `fitted` | Close to the body with small ease: slim tee, fitted jacket. |
| `regular` | Standard ease. |
| `loose` | Generous ease: relaxed fit, overgarments. |
| `oversized` | Deliberately larger than the body: dropped shoulders, boxy. |

#### `sleeveConstruction`

How the sleeves join the body (tops only). When the two sleeves differ, describe the left one. Overlays sewn on top of the shell (trim/applique) do not count: a shoulder overlay reaching the neckline does not make set-in sleeves raglan.

| Value | Definition |
| ----- | ---------- |
| `set-in` | Sleeve sewn into an armhole at the shoulder point. |
| `raglan` | The body has no armhole: the sleeve-to-body seam runs diagonally from the underarm to the neckline, so the sleeve (or its shoulder section) reaches the neckline or collar. Still raglan when the sleeve is split crosswise or the raglan seam carries an inserted strip. |
| `drop-shoulder` | Set-in style, but the armhole seam sits down on the upper arm (extended shoulder). |
| `saddle` | Sleeve has a strap that runs along the shoulder to the neckline, square to the shoulder seam. Saddle whether the strap is cut in one with the sleeve or as a separate piece. |
| `kimono` | Sleeve cut in one with the body: kimono, dolman, batwing. No separate sleeve piece (an underarm gusset is allowed). |
| `sleeveless` | No sleeves: vest, tank top. |

#### `opening`

Main opening used to put the garment on.

| Value | Definition |
| ----- | ---------- |
| `full-zip` | Zip along the full centre front. |
| `half-zip` | Partial zip from the neckline (half or quarter zip). |
| `buttoned` | Buttons, snaps or poppers along the front. |
| `fly` | Trouser/short front fly (zip or buttons). |
| `pullover` | No front opening: pulled over the head or on at the waist (incl. elastic waist bottoms). |
| `other` | Wrap, side zip, back zip and other openings. |

#### `neckline`

What finishes the neckline. Only for tops. A hood with a separate stand collar is hood.

| Value | Definition |
| ----- | ---------- |
| `crew` | Round neckline, usually with a rib neckband. |
| `scoop` | Wide/low round neckline. |
| `v-neck` | V-shaped neckline. |
| `stand` | Collar standing up from the neckline without a fall: stand, mandarin, mock neck, funnel. |
| `polo` | Polo or shirt collar that folds over (stand + fall), often with a placket. |
| `lapel` | Tailored collar with revers (notched, shawl). |
| `hood` | Hood attached at the neckline. |
| `none` | Raw, faced or bound neckline with no band or collar (e.g. boat neck, bound edge). |

#### `lined`

Whether the garment has a lining layer (pieces with layer=lining).

| Value | Definition |
| ----- | ---------- |
| `unlined` |  |
| `partial` | Lined in part: body only, mesh lining, half back, pockets/yoke excluded. |
| `full` | Body and sleeves (or legs) lined. |

#### `purpose`

Why the garment is in the document. Absent means product.

| Value | Definition |
| ----- | ---------- |
| `product` | The garment being developed or sold; every garment of a set is product. |
| `styling` | Included only to present the product, e.g. an undershirt under a jacket. Classifying its pieces is optional. |

<!-- END GENERATED -->

## 6. Not yet in the taxonomy

- **Edge names**, such as armhole, neckline, hem and leg opening, for named contour ranges. They come with the named-edges feature of the format ([ROADMAP.md](ROADMAP.md)).
- **Collar types** beyond what the garment's `neckline` attribute says.
- **Construction details within a piece**, such as a thumbhole in a cuff. A detail gets an attribute once a consumer needs it.

## 7. History

- **0.1.0** — First published version. Derived from the labelling vocabulary of a sportswear corpus of about 260 styles, with brand-specific terms removed. 389 pieces of 18 styles were classified by hand with it; all of them fit this version unchanged. It differs from that vocabulary in two ways: there is no `unknown` group (an unclassified piece has no classification), and definitions say what a value means instead of how to label it.

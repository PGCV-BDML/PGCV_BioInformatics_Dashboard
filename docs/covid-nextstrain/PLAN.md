# Plan: the Nextstrain tree, map and transmission lines on the COVID-19 Sample Tracker

**Status:** proposed (1 December 2026). The four questions at the end need answers before step 1.

## What we're adding

The COVID-19 Sample Tracker (`/dashboard/services/covid-sample-tracker`) lists sequencing runs. This plan adds a
second view, **Variant tree & map**, with:

1. **The time-scaled tree** of the lab's SARS-CoV-2 genomes, from the lab tour's Variant tree slide. You can colour it
   by lineage or by province and play it through time.
2. **The province map** with a bubble for each province, from the same slide.
3. **New: transmission lines**, like the ones on a Nextstrain (Auspice) map. Each curved arrow joins two provinces and
   shows how often the tree's inferred location changes from one to the other along a branch. Line width shows the
   count, and the lines build up as the timeline plays.
4. **New: a "Top routes" list** under the map. It gives each route's count and first and last month, for screen
   readers and for anyone who needs the exact numbers.

## What already exists

Most of the work is already done for the lab tour:

| Piece | Where | Reuse |
|---|---|---|
| Slimmed, privacy-safe tree file | `pgcv-tour-content/nextstrain/sars-cov-2-western-visayas.json` (5,911 genomes, 10,804 nodes, Nextstrain build of 26 Oct 2023) | As is, after step 1 regenerates it |
| Slimming script (raw Auspice → allowlisted tree) | `scripts/slim-auspice.mjs` | Extended in step 1 |
| Parser, layout, monthly and cumulative counts | `lib/tour-phylo.ts` (+ tests) | As is, plus two new fields |
| Western Visayas province shapes, with an anchor point per province | `lib/tour-map-shapes.ts` | As is: the anchors are the ends of each transmission line |
| Tree and map components | `app/tour/_components/phylo-tree.tsx`, `phylo-map.tsx` | Moved and reworked in step 2 |
| Tree endpoint | `app/api/tour/phylo/route.ts` | Pattern copied for a tracker endpoint |

The static tour in `pgcv-tour-content` (`deck-live.js`) draws the same tree and map. It doesn't draw transmission
lines either, so those are new work in both places.

## The catch: transmission lines need Nextstrain's inferred locations

Nextstrain draws a transmission line wherever a branch's **inferred** location changes between parent and child. Those
internal-node locations come from `augur traits`, a statistical reconstruction stored in the raw build as
`node_attrs.province` on internal nodes, with a confidence for each node.

`slim-auspice.mjs` doesn't keep those values. It gives every internal node **the most common province among its
tips** (line 150: "Internal nodes take the most common group/province among their tips"). That's fine for colouring
branches. For transmissions it produces an artefact, because Iloilo is 68% of the genomes and so wins nearly every
internal node. Counting changes along branches in today's file gives:

| Route (majority vote, today's file) | Changes |
|---|---|
| Iloilo → Negros Occidental | 473 |
| Iloilo → Guimaras | 246 |
| Negros Occidental → Iloilo | 217 |
| Iloilo → Capiz | 176 |
| Iloilo → Antique | 99 |
| … 1,392 changes in all (1,000 of them on tip branches) | |

These counts mostly measure where the lab sampled, not how the virus moved. **Don't draw transmission lines from
today's file.** Step 1 fixes the data first.

Even with Nextstrain's own inference, the lines are estimates from the tree. They're not person-to-person
transmissions, and provinces with more genomes tend to look like sources. The view says so in one line under the map
(see step 5).

## Where it goes on the page

**Recommended: a tab.** "Sequencing runs | Variant tree & map" sits under the stat cards, kept in the URL as
`?view=tree` so it can be linked to. Sequencing runs stays the default.

- The tree's code and data (~350 KB, an ~11k-node SVG) load only when someone opens the tab, so the runs table is
  never slower.
- The existing `?run_id=` link keeps working.
- Anyone who can view the tracker sees the tab (staff and approving officers, `canViewCovidSampleTracker`). It's
  read-only for everyone.

The alternatives were a card above the table (it pushes the table down and loads the tree for everyone) or a separate
sub-page (it splits a small tool in two).

## Build steps

### 1. Data: keep Nextstrain's inferred province (dashboard + content repo) · size S

- **First, check the raw build** (on the machine that has it; the raw build never goes in a repo):

  ```bash
  node -e 'const b=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")); console.log("root province:", b.tree.node_attrs?.province ?? "none"); console.log("geo resolutions:", (b.meta.geo_resolutions ?? []).map((g) => g.key))' ~/path/to/auspice.json
  ```

  If the root has a `province` value with a `confidence`, Nextstrain inferred it and nothing has to be rerun. If not,
  rerun the build's `augur traits` step with `province` in its columns, then `augur export`, before slimming.
- **`scripts/slim-auspice.mjs`:**
  - On internal nodes, take `province` from `node_attrs.province.value` when it's there. Merge small provinces into
    "Other" exactly as tips are merged now.
  - Keep its confidence as `pc`, the top probability as an integer from 0 to 100. Tips are observed and get no `pc`.
  - Record `source.provinceInference`: `"nextstrain"` when the values came from the build. Otherwise keep today's
    majority vote and write `null`.
  - Keep the lineage group's majority vote as it is. It only colours branches.
- **`lib/tour-phylo.ts`:** allowlist `pc` (an integer from 0 to 100, internal nodes only) and
  `source.provinceInference` (`"nextstrain"` or `null`). Old files still parse. They come back with
  `provinceInference: null`, and the UI hides the transmission lines for them.
- **`pgcv-tour-content`:** regenerate `nextstrain/sars-cov-2-western-visayas.json` with the updated script, then run
  `node scripts/build-deck-data.mjs` and commit `data/tree.js` with it. Teach that script's allowlist the same two
  fields. Side effect: in both tours, the branch colours in **Province** mode change from majority vote to
  Nextstrain's inference. That's more accurate and worth noting in the PR.

### 2. Move the tree and map out of the tour · size M

The dashboard's `/tour` page will be replaced by a redirect to the static tour, and `tour.json` will be deleted (see
the content repo's README, "Until the switch-over"). The tracker can't depend on either.

- **Move** `phylo-tree.tsx` and `phylo-map.tsx` from `app/tour/_components/` to `app/components/nextstrain/`. Leave
  `lib/tour-phylo.ts` and `lib/tour-map-shapes.ts` where they are. They're in `lib/`, so the switch-over doesn't touch
  them.
- **Watch out for `canvas:`.** It's a **global** `@media (width >= 48rem)` variant (`app/globals.css`, line 9), not
  limited to tour slides. Dropped onto a dashboard page as it is, the component would take its 1280 × 720 slide
  layout (`h-full`, the 460 px map column, 18 px text) on every screen from 768 px up. Add a
  `layout: "slide" | "panel"` prop that picks between the slide's classes and the dashboard's.
- **Make the data URL a prop** (`src`). It's `/api/tour/phylo` for the tour and `/api/covid/phylo` for the tracker.
- **New `lib/covid-phylo.ts` and `app/api/covid/phylo/route.ts`:**
  - Fetch the tree from a fixed path, `nextstrain/sars-cov-2-western-visayas.json`, which `COVID_PHYLO_PATH` can
    override (checked with `isSafeTourPhyloPath`). Use the existing `fetchTourRepoFile` and token.
  - Parse with `parseTourPhylo` and serve it with the same cache headers as `/api/tour/phylo`.
  - No sign-in check, because the file is already public on the tour.
- Point the tour's `variant-tree-slide.tsx` at the new import path with `layout="slide"`. The tour must look the same
  as before; check it against a screenshot.

### 3. Compute the transmissions · size S

Add a new, pure `lib/phylo-transmissions.ts` with tests:

- `transmissions(layout, phylo)` walks every branch. Where `province[parent] ≠ province[child]`, it records an event:
  `{ from, to, month: monthKey(x[child]), group: group[child], confidence: pc[child] ?? 100 }`.
- `routeTotals(events, months, cutoffIndex, { minConfidence })` returns each route's count, first month and last
  month, up to the current point of the timeline. It works like `cumulativeCounts`, so playback stays cheap.
- Events to or from **"Other"** have no place on the map. They're counted apart and shown as a note, as the map
  already does for genomes ("+ N from other or unrecorded provinces").
- If `provinceInference` is `null`, return no events. The UI then says "Transmission lines need a tree rebuilt with
  Nextstrain's inferred locations".

### 4. Draw the transmission lines on the map · size M

In `phylo-map.tsx`, add a layer over the province shapes and under the bubbles:

- **Shape:** one quadratic curve per route, from anchor to anchor, bent to the right of its direction. A→B and B→A
  bend to opposite sides and never overlap, the same idea Auspice uses. A small chevron at the middle shows the
  direction.
- **Width:** 1 + 5 × √(count ÷ largest count). **Colour:** the origin province's colour. In Lineage mode the lines go
  neutral, and the tooltip lists the route's top lineage groups.
- **Timeline:** a route fades in when the playhead reaches its first event and thickens as its count grows, using the
  tweening the bubbles already use. The existing `prefersReducedMotion` check also turns this off.
- **Hover or focus** shows a tooltip, e.g. "Iloilo → Capiz · 41 inferred moves · Mar 2022 – Sep 2023".
  **Clicking** a route highlights the destination branches on the tree, as hovering a province highlights its
  genomes today.
- **Controls:** a "Transmission lines" switch, on by default in the tracker and off on the tour slide. When the file
  has `pc` values, add an "Only confident (≥ 80%)" checkbox.
- **"Top routes" list** under the map: an ordered list of the routes with counts. It's the accessible version of the
  lines and gives officials the exact numbers.

### 5. Add the tab to the tracker page · size M

In `app/dashboard/services/covid-sample-tracker/page.tsx`:

- **Tabs** under the stat cards, kept in sync with `?view=` (via `router.replace`, without adding history). The panel
  loads with `next/dynamic` and `ssr: false`, as the tour does.
- **Header line:** the genome count, the sampling range, the number of provinces, and "**Snapshot** of the Nextstrain
  build from 26 Oct 2023". The tracker's runs carry on past the tree, so add a line from the runs the page already
  has, e.g. "**N runs (M samples) loaded since this tree was built**". It ties the tree to the tracker and shows
  when the tree is due for a rebuild.
- **Layout:** the tree on the left and the map with its routes on the right from `xl`, stacked below that. It fits
  the page's 1240 px width, and works at phone width with no sideways scroll.
- **Under the map, one line:** "Lines are inferred from the tree: where related viruses were sampled, not traced
  person-to-person spread. Provinces with more genomes tend to look like sources."
- **Optional:** an "Open in Nextstrain" link, if the lab's build has a public nextstrain.org address. Store it in an
  env var, not in code.
- Add `routes.services.covidSampleTrackerTree` beside `covidSampleTrackerByRunId` in `lib/routes.ts`.

Before writing code, read the Next.js 16 guides in `node_modules/next/dist/docs/` on `next/dynamic`, route handlers
and `useSearchParams` (per `AGENTS.md`).

### 6. Tests and checks · size S–M

- `lib/phylo-transmissions.test.ts`: toy trees with known changes; "Other" counted apart; the month cut-off; the
  confidence filter; no events when `provinceInference` is `null`.
- `lib/tour-phylo.test.ts`: `pc` and `provinceInference` accepted when valid and rejected when out of range; old
  files still parse.
- `scripts/slim-auspice.test.ts` (new; the script has no tests yet):
  - Inferred internal provinces are kept, and small ones merged into "Other".
  - `pc` comes from the confidence.
  - A build without inferred provinces gets `provinceInference: null`.
  - No other field of the raw build reaches the output.
- Component tests:
  - The map draws the routes with labels, and the switch hides them.
  - The tracker tab loads the panel only when opened, and `?view=tree` opens it directly.
- Run the app and take screenshots of the tab at desktop width and at 390 px, of the tour's Variant tree slide to
  confirm it hasn't changed, and of the tab with reduced motion on.
- CI as usual: `npm run lint`, `npx tsc --noEmit`, `npm run build`, `npm test`.

### 7. Optional: the same lines on the public tour · size S

Give the static tour's map in `deck-live.js` the same switch and lines, with the same arithmetic as
`lib/phylo-transmissions.ts`. Keep it off by default so the slide stays simple for school visitors.

## Files touched

**Dashboard:**
- `scripts/slim-auspice.mjs`
- `lib/tour-phylo.ts`
- new `lib/phylo-transmissions.ts`
- new `lib/covid-phylo.ts`
- new `app/api/covid/phylo/route.ts`
- `app/components/nextstrain/phylo-tree.tsx`, moved from `app/tour/_components/`
- `app/components/nextstrain/phylo-map.tsx`, moved from `app/tour/_components/`
- `app/tour/_components/slides/variant-tree-slide.tsx`
- `app/dashboard/services/covid-sample-tracker/page.tsx`
- `lib/routes.ts`
- tests for each of the above

**pgcv-tour-content:**
- `nextstrain/sars-cov-2-western-visayas.json` and `data/tree.js` (regenerated)
- `scripts/build-deck-data.mjs` (allowlist)
- `README.md` (one line on re-slimming with inferred provinces)
- `deck-live.js` (step 7 only)

## Risks

- **The lines can be read as proof of who infected whom.** The caption under the map and the word "inferred" in
  every tooltip guard against this. Iloilo's oversampling is named outright.
- **Privacy.** Nothing new leaves the raw build: a province per internal node and a confidence number. Both are
  aggregates, not patient data. The two allowlist parsers still reject anything else.
- **Stale data.** The tree is a snapshot from October 2023. The "since this tree was built" line makes that visible
  rather than hidden.
- **Performance.** At most 30 routes between 6 provinces, so the lines cost nothing next to the 11k-node tree, which
  loads only on the tab.
- **Breaking the tour.** Step 2 changes shared code, and the slide screenshot comparison in step 6 catches layout
  drift.

## Open questions

1. **Does the raw Auspice build have Nextstrain's inferred `province` on internal nodes?** The check is in step 1.
   This decides whether `augur traits` has to be rerun.
2. **Tab, or a card above the table?** My recommendation is the tab.
3. **Does the lab's build have a public nextstrain.org address** for the optional "Open in Nextstrain" link?
4. **Should the public tour get the lines too** (step 7), or should they stay a staff view for now?

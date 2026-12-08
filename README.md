# MixTape — Open Science FAIR Workflow Builder, Schema Mapper & Track Library

**MixTape** is a static-first, zero-backend web application and reusable GitHub Pages template grounded in **FAIR principles** (*Findable, Accessible, Interoperable, Reproducible*).

Out of the box, MixTape ships with a complete reference implementation for the **NOAA Fisheries Passive Acoustic Monitoring (PAM) National Program** and the **NMFS Cloud Acoustic Annotation Database v6** (`makara`, `core`, and `reconcile` schemas, HARP `.x.wav` / lossless `.x.flac` containers, MANTA/PyPAM calibrated SPL, LTSAs, QAQC modules, NCEI PassivePacker archival, and PACM presence governance).

---

## Template-First Architecture (Strict Engine vs. Domain Separation)

Any research community (eDNA/metabarcoding, oceanographic CTD synthesis, satellite remote sensing, bio-logging) can fork this repository and customize their own domain instance with **zero code rewrites**:

| Path | Responsibility |
| :--- | :--- |
| [`mixtape.config.json`](./mixtape.config.json) | Top-level branding, panel titles/accent colors, default categories, GitHub repository links, domain resources, and feature flags (`enableRatingsAndReviews`, `enableCloudDryRun`, etc.). |
| [`/catalog/*.json`](./catalog) | Individual standardized JSON specs for workflow building blocks. Drop a new `.json` file here via Pull Request and Vite discovers it automatically. |
| [`/schemas/*.json`](./schemas) | Versioned database & dataset schemas (`schema_ref` + `schema_version`) powering real-time port compatibility and visual field mapping. |
| [`/workflows/*.json`](./workflows) | Shared Community Mixes with full node coordinates, port wiring, and dataset schema mappings. |
| [`/review-rules/default-rules.json`](./review-rules/default-rules.json) | Declarative FAIR & structural scoring weights executed locally in the browser by [`/src/review-engine/`](./src/review-engine). |
| [`/examples/edna-biodiversity.config.json`](./examples/edna-biodiversity.config.json) | Example non-NOAA configuration demonstrating instant re-theming and category re-scoping. |

---

## Three-Pane Studio Workspace

1. **Left Panel — Catalog (*The Track Library*)**
   - Configurable 9-stage NOAA PAM category tree with local customization (`rename`, `reorder`, `add`, `hide` persisted in `localStorage` + 1-click export of updated `mixtape.config.json`).
   - Browse **Components**, **Community Mixes**, **Add New** builders / raw `.json` upload, and the community **Wishlist**.
2. **Center Panel — Canvas (*The Studio*)**
   - **Color-Coded Multi-Tab System**: Cool Cerulean tabs for Catalog inspections alongside Warm Amber/Teal tabs for active `My Mix` nodes and graph views.
   - **Draw.io-Style Interactive Workflow Graph (`@xyflow/react`)**: Auto-layout & preliminary port alignment across linear chains, one-to-many fan-out branches, and parallel tracks—with full manual drag-and-drop rewiring.
   - **Interactive Schema Registry & Mapper**: Bind dataset columns/URIs to workflow inputs/outputs and save/load reusable Schema Maps (`.json`).
3. **Right Panel — My Mix (*Workflow*)**
   - Real-time synchronized workflow sequencer, `Save As` forking, contextual non-intrusive `linked_qaqc` prompts, and live **Green** (compatible) vs. **Red** (mismatched with diagnostic hover tooltip) I/O status badges.

---

## Security & Read-Only Guarantees

- **Zero Credentials or Server Database**: MixTape runs 100% statically on GitHub Pages. Run `npm run audit:security` at any time to verify zero secrets, tokens, or project IDs exist anywhere in the repository.
- **Strict Sandboxed Dry-Run**: Optional Google Cloud Platform dry-run checks use ephemeral session-only OAuth tokens in memory with strictly read-only scopes (`devstorage.read_only`, `bigquery.readonly`) and an architectural `GET`-only guard (`safeReadOnlyGcpGet`) that cannot execute compute jobs or mutate external data.
- **Multi-Format Exports**: Export complete bundles in **JSON**, **Markdown (`.md`)**, runnable reactive **Marimo Python Notebooks (`.py`)** (with verbose raw metadata tucked inside collapsed `mo.accordion()` blocks), and print-formatted **PDF** summaries.

---

## Local Development & Deployment

```bash
npm install
npm run audit:security
npm test
npm run dev      # Start local Studio server
npm run build    # Build static site into ./dist for GitHub Pages
```

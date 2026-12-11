# MixTape — Open Science FAIR Workflow Builder, Schema Mapper & Track Library

**MixTape** is a static-first, zero-backend web application and reusable **GitHub Template** grounded in **FAIR principles** (*Findable, Accessible, Interoperable, Reproducible*).

Just like a classic mixtape, researchers select existing scientific building blocks ("tracks") from a curated library, wire them into a visual workflow, map their dataset variables to versioned schemas, and export reproducible documentation or reactive Python notebooks.

---

## Quick Start: Create Your Own Instance ("Use this template")

> **Why is the live template preview in Sandbox Mode?**
> On the hosted template site, `"templateSandboxMode": true` is enabled in [`mixtape.config.json`](./mixtape.config.json). Visitors can freely explore all profiles, wire workflows, run dry-runs, and download exports locally—**without** opening test GitHub Issues or Wishlist items against the upstream template repository.
>
> Making **one small edit** in your own copy unlocks live GitHub Issue, Wishlist, and Discussions routing for your community!

### Step 1 — Create Your Repository from This Template
1. Click the green **`Use this template`** button at the top of this GitHub repository and select **Create a new repository** (e.g., `your-org/your-mixtape`).

### Step 2 — Unlock Your Repository in `mixtape.config.json` (The 1-Minute Edit)
Open [`mixtape.config.json`](./mixtape.config.json) in your new repository and update **two fields**:

1. Set `"templateSandboxMode": false`
2. Point `"repository"` (and `"branding"`) to your new GitHub repository:

```json
{
  "templateVersion": "1.1.0",
  "activeProfile": "template-starter",
  "templateSandboxMode": false,
  "branding": {
    "appName": "MixTape",
    "domainTitle": "Your Research Community",
    "...": "..."
  },
  "repository": {
    "owner": "your-github-org-or-username",
    "repo": "your-repo-name",
    "branch": "main",
    "issuesUrl": "https://github.com/your-github-org-or-username/your-repo-name/issues",
    "discussionsUrl": "https://github.com/your-github-org-or-username/your-repo-name/discussions"
  }
}
```
*(Tip: If you are building off one of the included domain profiles—such as `noaa-pam`—you can copy [`profiles/noaa-pam/config.json`](./profiles/noaa-pam/config.json) into `mixtape.config.json`, set `"templateSandboxMode": false`, and update `"repository"`!)*

### Step 3 — Enable GitHub Pages Deployment
1. In your new GitHub repository, go to **Settings → Pages**.
2. Under **Build and deployment → Source**, select **GitHub Actions** (ignore the suggested Jekyll/Static HTML starter cards—[`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml) is already included).
3. Push your `mixtape.config.json` commit to `main` (or trigger **Deploy MixTape to GitHub Pages** in the **Actions** tab). Your site will publish automatically at `https://<your-org>.github.io/<your-repo>/`!

---

## Built-In Domain Profiles & URL Deep-Linking

Out of the box, MixTape includes three clean profiles selectable from **Profiles & Config** in the top bar (or via `?profile=` URL query parameters):

| Profile ID | Purpose & Direct Link Query | Config & Assets |
| :--- | :--- | :--- |
| **`template-starter`** *(Default)* | **Ready-to-Build Starter**: Clean slate with generic stages and minimal starter tracks for new communities. (`?profile=template-starter`) | [`mixtape.config.json`](./mixtape.config.json), [`/profiles/template-starter`](./profiles/template-starter), [`/schemas/open-science-starter-v1.json`](./schemas/open-science-starter-v1.json) |
| **`edna-demo`** | **Interactive Demo (Marine eDNA)**: Self-contained showcase with 12S metabarcoding tracks, QAQC blanks, and Darwin Core OBIS export. (`?profile=edna-demo`) | [`/profiles/edna-demo`](./profiles/edna-demo), [`/schemas/miuvig-edna-schema-v2.json`](./schemas/miuvig-edna-schema-v2.json) |
| **`noaa-pam`** | **NOAA Fisheries PAM**: Full 9-category passive acoustic library, HARP `.x.flac`, MANTA SPL, LTSAs, and NMFS Cloud Annotation DB v6 (`makara`, `core`, `reconcile`). (`?profile=noaa-pam`) | [`/profiles/noaa-pam/config.json`](./profiles/noaa-pam/config.json), [`/catalog`](./catalog), [`/schemas/noaa-pam-schema-v1.json`](./schemas/noaa-pam-schema-v1.json), [`/workflows`](./workflows) |

---

## Exporting & Importing Configurations and Saved Workspaces

Open **Profiles & Config** in the top navigation bar at any time to:
- **Save / Load Workspace in Browser**: Persist your active schema, field mappings, custom categories, and recent workflows locally without cluttering the initial launch screen.
- **Export or Import All Config Documents**:
  - **All-in-One Workspace Bundle (`.json`)** — Portable snapshot of your entire domain config, schemas, mappings, catalog, ruleset, and active Mix.
  - Individual `mixtape.config.json`, `Schema (.json)`, `Schema Field Map (.json)`, `Review Ruleset (.json)`, and `Catalog & Workflows Pack (.json)`.

---

## Three-Pane Studio Workspace

1. **Left Panel — Catalog (*The Track Library*)**
   - Browse **Components**, **Community Mixes**, **Add New** builders / drag-and-drop `.json` import, and the **Wishlist**. Rename, reorder, add, or hide categories locally and export an updated `mixtape.config.json`.
2. **Center Panel — Canvas (*The Studio*)**
   - Opens cleanly on **Studio Home** with a Quick Tour, collapsible *"What do you want to do?"* guides, and rotating Tips & Tricks.
   - **Color-Coded Multi-Tabs**: Cool Cerulean (`Lib`) tabs for Catalog specs alongside Warm Amber/Teal (`Mix`) tabs for active workflow steps and the Draw.io-style `@xyflow/react` graph editor.
   - **Schema Registry & Mapper**: Bind dataset columns/URIs to workflow ports with collapsible `ⓘ` reference guides.
3. **Right Panel — My Mix (*Workflow*)**
   - Defaults to a clean empty state with a 1-click shortcut to resume your most recent workflow, real-time **Green** (valid) vs. **Red** (mismatch tooltip) port validation, `Save As` forking, and non-intrusive `linked_qaqc` prompts.

---

## Security & Read-Only Guarantees

- **Zero Credentials or Server Database**: Run `npm run audit:security` to verify zero secrets, API keys, OAuth client IDs, or tokens exist anywhere in the codebase, `.env.example`, or configuration files.
- **Strict Sandboxed Dry-Run**: Optional Google Cloud Platform dry-run checks use ephemeral memory-only OAuth tokens with strictly read-only scopes (`devstorage.read_only`, `bigquery.readonly`) and an HTTP `GET`-only guard (`safeReadOnlyGcpGet`) that cannot run compute jobs or mutate data.
- **Multi-Format Exports**: Export complete workflow bundles in **JSON**, **Markdown (`.md`)**, runnable reactive **Marimo Python Notebooks (`.py`)** (with verbose raw metadata tucked inside collapsed `mo.accordion()` blocks), and print-formatted **PDF** reports.

---

## Local Development

```bash
npm install
npm run audit:security
npm test
npm run dev      # Start local Studio server
npm run build    # Build static site into ./dist for GitHub Pages
```

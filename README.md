# MixTape v2 — Open Science FAIR Workflow Builder, Runner & Studio Manager

**MixTape v2** is a static-first, open-source web application and reusable **GitHub Template** grounded in **FAIR principles** (*Findable, Accessible, Interoperable, Reproducible*). Just like a classic mixtape, researchers browse standardized scientific building blocks ("tracks"), compose nested **Sub-Mixes**, validate port schemas and `pointblank` QAQC hooks, step through human-in-the-loop runs, and track multi-analyst project timelines — with **zero backend servers or embedded API keys required**.

---

## Architectural Highlights

1. **Strict Engine Purity ("Record Player vs. Albums"):**
   - `/src` contains **zero** hardcoded domain names, acoustic MIME shortcuts, private URLs, or credentials.
   - All domain categories, schemas (`compatible_types`, `expected_file_extensions`), sample dry-run manifests, extension allowlists, and themes live strictly in declarative JSON (`mixtape.config.json`, `/profiles/*`, `/schemas/*`, `/extensions/*`, `/themes/*`).
2. **Four Seamless Views Sharing Live State (`Explore` · `Mix` · `Play` · `Manage`):**
   - **Explore (`R&D Workbench`):** Sandboxed data exploration and code development workbench for **Marimo Notebooks** (`wasm_sandbox` + `.py` Run Kits) and **Quarto Documents (`.qmd`)** (YAML frontmatter + live client-side preview + `_quarto.yml` Run Kits). Includes row-limit dataset guardrails, timestamped local snapshots (*Undo to Last Good State*), `/user-workspace/functions/` reusable helpers, `human_review_checkpoint` synced to the `Manage` board, deterministic **🔴 Red / 🟡 Yellow / 🟢 Green** Code Check, automatic `pyproject.toml` / `environment.yml` Reproducibility Envelopes, and **1-Click Graduation to a Workflow Component ("Track")**.
   - **Mix (`Build Studio`):** 7-stage Track Library (separating `6. Archive` and `7. Synthesis Products`), Composable Sub-Mixes, `pointblank`-by-default Add/Edit Wizard with `Retired` provenance tags, simplified Studio Home with Tips & Tricks, interactive `@xyflow/react` v12 branching canvas with toggleable Mini-Map, read-only dry-runs, and editable **`.drawio.svg`** / RO-Crate / Marimo `.py` / Markdown / YAML exports.
   - **Play: Run Workflows (`Deploy Mode`):** Biologist-friendly step-by-step execution (`Confirm Inputs` → `Run Step or Attach Receipt` → `Review QAQC & Save Outputs`), local Run Kits (`.psfx`, `.yaml`, CLI, Marimo `.py`), isolated offline Web Worker CSV/TSV validation, external `run-receipt.json` dropzone, and live sync to Manage.
   - **Manage (`Studio Manager`):** Pluggable Storage Adapter (`IndexedDB` + JSON/YAML logs for static deployments; cleanly abstracted `Postgres RBAC` adapter), **per-project multi-repository GitHub Issue linking** (`owner/repo` support for collaborators/members across different lab repos), friction timestamps, automation rules, repeatable dataset-swap templates, and a deterministic zero-key Manager Assistant filter bar.
3. **Strict Base-vs-User Data Separation, Personal Cloud Sign-On & Credential Safety:**
   - Click the top-right **`⚙ Settings`** icon → **`User Specifications Wizard`** to configure your researcher identity, multiple project GitHub repositories (`owner/repo`), local data/scratch paths, cloud storage (`gs://`), and PostgreSQL/VPN database links (`nmfs_annotation_db`) — including an optional 1-click **NOAA PAM GCloud** preset (which template adopters can disable anytime via `"enableNoaaPamCloudShortcut": false` in [`mixtape.config.json`](./mixtape.config.json)).
   - Double-click [`Start_MixTape_Bridge.bat`](./Start_MixTape_Bridge.bat) (`bridge/mixtape_cloud_bridge.py` on `127.0.0.1:8765`) for `annomate`-style personal Google sign-on (`gcloud auth login`) and live read-protected VPN database checks.
   - All user specifications save strictly to isolated user settings and gitignored `.user-config/user-specifications.json`, while database passwords and API keys stay exclusively in gitignored `.secrets/cloud_db.env` or `.env.local` (documented in [`.env.example`](./.env.example)), enforced by `scripts/security-audit.mjs` and `scripts/verify-offline.ps1`.
4. **Featured Demo Workflow — Beaked Whale BANTER:**
   - Modeled after [`shannonrankin/BANTER_BeakedWhales`](https://github.com/shannonrankin/BANTER_BeakedWhales): wires a **PAMGuard** click/whistle detector (`handoff_kit` with `.psfx` config template) → **PAMpal** AcousticStudy feature extraction → isolated **Pointblank** QAQC → **BANTER** two-stage hierarchical species classification → standardized `core.annotations` alignment.
5. **Dual-Repo & Multi-Discipline Ready:**
   - Ships with isolated profiles under `/profiles/template-starter`, `/profiles/noaa-pam`, and `/profiles/edna-demo` plus 4 springy themes (*Risograph Reef*, *Minimalist Canopy*, *Pop-Art Camera Trap*, *Playful Field Notebook*).

---

## Beginner-Friendly Setup: Deploying Your Own Fork to GitHub Pages

MixTape ships with `.github/workflows/deploy.yml` ready out of the box (`base: './'` ensures renaming your repository never breaks asset paths).

### Step 1 — Create Your Repository from This Template
1. Click the green **"Use this template"** → **"Create a new repository"** button on GitHub.
2. Name your repository (for example, `my-lab-mixtape` or `pam-mixtape`).

### Step 2 — Switch GitHub Pages Source to "GitHub Actions" *(Critical Step!)*
> **Why this matters:** On brand-new repositories, `actions/deploy-pages@v4` will fail until GitHub Pages is explicitly set to deploy from **GitHub Actions**.

1. Open your repository on GitHub and click **Settings** (top navigation bar).
2. In the left sidebar, click **Pages**.
3. Under **Build and deployment → Source**, change the dropdown from *Deploy from a branch* to **GitHub Actions**.
   - *(Ignore GitHub's "Static HTML" or "Jekyll" starter suggestion cards — you already have `.github/workflows/deploy.yml`!)*
4. Go to the **Actions** tab and re-run (or push any commit to `main` to trigger) **Audit, Build & Deploy MixTape v2 to GitHub Pages**. Your live app URL will appear in ~60 seconds!

### Step 3 — Unlock Outbound GitHub Submissions (When Ready)
Upstream template deployments ship with `"templateSandboxMode": true` in `mixtape.config.json` so public visitors can explore every feature without creating test issues on the template repo. Once your fork is ready for team submissions:
1. Edit `mixtape.config.json`:
   - Set `"templateSandboxMode": false`
   - Update `"repository"` (`owner`, `repo`, `issuesUrl`, `discussionsUrl`) to point to your repository.

---

## Local Development & 1-Click Windows Launch (`Start_MixTape.bat`)

### Easiest Local Launch (Just Like `Start_Annomate` — No Terminal Needed!)
Open your local `mixtape` folder in Windows File Explorer and double-click:
- **[`Start_MixTape.bat`](./Start_MixTape.bat):** Starts both the MixTape Web Studio (`http://localhost:5173`) **and** the local Cloud/VPN Database Bridge (`127.0.0.1:8765`), then automatically opens your web browser! Keep the launcher window minimized while working; close (`✕`) it when finished to shut everything down cleanly.
- **[`Start_MixTape_Demo.bat`](./Start_MixTape_Demo.bat):** Launches MixTape locally in **Offline Demo / Sandbox Mode** with zero VPN or Google Cloud connection required.
- *(PowerShell / Positron / VS Code alternative: run `.\run_mixtape.ps1`)*

### Standard Developer Commands (Node.js v20+)
```bash
npm install
npm run audit:security   # Runs zero-secret, schema_version & engine purity gate
npm run dev              # Starts local Vite studio
npm run build            # Typechecks, audits & builds static ./dist bundle
```

### Option B — Browser-Only / Managed Laptops (No Local Node Required)
If your institutional Windows/macOS image does not include `node`/`npm` on `PATH`:
- You can add or edit `/profiles/*/catalog/*.json`, `/schemas/*.json`, and `/workflows/*.json` directly in the MixTape browser UI (using **Export JSON/YAML**) or GitHub's web editor / **GitHub Codespaces**.
- On Windows workstations without Node.js, run the zero-dependency offline audit before pushing:
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\scripts\verify-offline.ps1
  ```
- Pushing or opening a Pull Request automatically runs `scripts/security-audit.mjs` and builds the site in GitHub Actions!

---

## Sharing Read-Only Workflows via URL (`?loadUrl=`)

Colleagues can preview a workflow JSON hosted on an allowlisted HTTPS domain (`raw.githubusercontent.com`, `gist.githubusercontent.com`) with zero downloads:
```text
https://<your-org>.github.io/<your-repo>/?profile=noaa-pam&loadUrl=https://raw.githubusercontent.com/<org>/<repo>/main/profiles/noaa-pam/workflows/beaked-whale-banter-noaa-v1.json
```

# Contributing to MixTape v2

Thank you for contributing reusable scientific tracks, composable Sub-Mixes, dataset schemas, or vetted extensions to **MixTape v2**!

---

## 1. Core Contribution Rules

1. **Engine Purity ("Record Player vs. Albums"):**
   - Never hardcode discipline-specific strings, MIME equivalences, file extensions, or organization URLs inside `/src`.
   - Place all domain definitions inside `/profiles/<profile-id>/`, `/schemas/*.json`, `/extensions/extensions.json`, or `mixtape.config.json`.
2. **Zero Secrets & Zero Private Endpoints:**
   - Never commit API keys, OAuth client secrets, PEM keys, database password URIs, internal `.run.app` URLs, or private IP addresses.
   - Run `npm run audit:security` locally (also enforced automatically on every PR).
3. **Immutable Provenance & `schema_version`:**
   - Every JSON model (`CatalogComponent`, `SchemaDefinition`, `WorkflowDefinition`, `SampleManifest`, `ExtensionManifest`) **must** declare `"schema_ref"` and semantic `"schema_version"` (e.g. `"1.0.0"`).
   - Editing an existing verified catalog track requires bumping its semantic `"version"` or assigning a new `"id"` so existing workflows remain reproducible.
4. **FAIR & `pointblank` QAQC by Default:**
   - Include a linked `pointblank` (or domain-equivalent) QAQC track whenever authoring a processing or modeling component.

---

## 2. Submitting an Extension — Mandatory 3-AI Review Protocol

MixTape separates the **Control Plane** (workflow graph, schema contracts, human-in-the-loop gates, receipts) from the **Data Plane** (`handoff_kit`, `wasm_sandbox`, `linked_service`).

When opening a Pull Request that adds or modifies an Extension, complete the **3-AI Review Protocol** (also available via 1-click copy buttons inside the app under **Extensions → 3-AI Review Prompt Generator**):

1. Submit **Embedded Prompt A** + your extension files independently to **2 separate AI models**.
2. Submit both resulting reports + **Embedded Prompt B** to a **3rd AI model**.
3. Paste the synthesized Markdown audit report into your Pull Request / Extension Issue template.

### Embedded Prompt A — Independent Extension Reviewer (Submit to 2 Separate AI Models)
> You are an independent code & architecture reviewer for a MixTape Extension PR.
> Evaluate the provided extension files against these strict criteria:
> 1. Control vs. Data Plane: No secrets, API keys, tokens, or internal URLs hardcoded. No unvetted server-side execution.
> 2. Schema & Provenance: Declares `schema_ref`, `schema_version`, extension `version`, `trust_tier`, and `max_sharing_code`. Emits/consumes `run-receipt.json` correctly.
> 3. Workstation & Cloud Safety: Degrades cleanly to local `handoff_kit` (no forced global installs/unsigned binaries) and warns before large cloud archive reads.
> 4. FAIR & QAQC: Includes clear documentation, input/output contracts, and `pointblank` (or equivalent) QAQC hooks.
> Output concise bullet points with exact file/line references under:
> - Strengths
> - Concerns (potential bugs, drift, or UX friction)
> - Critical Blockers (security, data loss, `sharing_code` leaks)

### Embedded Prompt B — Final Synthesizer (Submit Both Reports to a 3rd AI Model)
> You are the final PR Synthesizer for MixTape Extensions.
> Compare the two independent review reports below and produce a single concise PR Audit Report formatted in Markdown:
> - 🟢 GREEN LIGHT (Strengths & Verified Compliance)
> - 🟡 YELLOW LIGHT (Concerns — Must document or address in follow-up)
> - 🔴 RED LIGHT (Hard Blockers — PR cannot be merged until resolved)
> Rules: Deduplicate overlapping notes. If Reviewers A and B disagree on a safety/security issue, escalate it to YELLOW or RED and explain why. End with a single status line: `PASS` / `PASS WITH NOTES` / `BLOCKED`.

export const EMBEDDED_PROMPT_A_INDEPENDENT_REVIEWER = `You are an independent code & architecture reviewer for a MixTape Extension PR.
Evaluate the provided extension files against these strict criteria:
1. Control vs. Data Plane: No secrets, API keys, tokens, or internal URLs hardcoded. No unvetted server-side execution.
2. Schema & Provenance: Declares \`schema_ref\`, \`schema_version\`, extension \`version\`, \`trust_tier\`, and \`max_sharing_code\`. Emits/consumes \`run-receipt.json\` correctly.
3. Workstation & Cloud Safety: Degrades cleanly to local \`handoff_kit\` (no forced global installs/unsigned binaries) and warns before large cloud archive reads.
4. FAIR & QAQC: Includes clear documentation, input/output contracts, and \`pointblank\` (or equivalent) QAQC hooks.
Output concise bullet points with exact file/line references under:
- Strengths
- Concerns (potential bugs, drift, or UX friction)
- Critical Blockers (security, data loss, \`sharing_code\` leaks)`;

export const EMBEDDED_PROMPT_B_FINAL_SYNTHESIZER = `You are the final PR Synthesizer for MixTape Extensions.
Compare the two independent review reports below and produce a single concise PR Audit Report formatted in Markdown:
- 🟢 GREEN LIGHT (Strengths & Verified Compliance)
- 🟡 YELLOW LIGHT (Concerns — Must document or address in follow-up)
- 🔴 RED LIGHT (Hard Blockers — PR cannot be merged until resolved)
Rules: Deduplicate overlapping notes. If Reviewers A and B disagree on a safety/security issue, escalate it to YELLOW or RED and explain why. End with a single status line: \`PASS\` / \`PASS WITH NOTES\` / \`BLOCKED\`.`;

export function buildContextualPromptABundle(extensionJson: string, marimoScaffold?: string): string {
  return [
    EMBEDDED_PROMPT_A_INDEPENDENT_REVIEWER,
    '',
    '---',
    '### Extension Manifest JSON Under Review',
    '```json',
    extensionJson,
    '```',
    marimoScaffold
      ? ['### Attached Marimo / Runner Scaffold', '```python', marimoScaffold, '```'].join('\n')
      : ''
  ]
    .filter(Boolean)
    .join('\n');
}

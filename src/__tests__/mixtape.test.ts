import { describe, expect, it } from 'vitest';
import {
  BUNDLED_CATALOG,
  BUNDLED_SCHEMAS,
  BUNDLED_WORKFLOWS,
  DEFAULT_DOMAIN_CONFIG,
  DEFAULT_REVIEW_RULESET,
  EDNA_EXAMPLE_CONFIG,
  isTemplateSandboxLocked,
  PROFILE_PACKS,
  STARTER_TEMPLATE_CONFIG,
} from '../domain/loader';
import {
  ALLOWED_READONLY_GCP_SCOPES,
  BUILTIN_SAMPLE_MANIFESTS,
  clearEphemeralGcpToken,
  runLocalManifestDryRun,
  safeReadOnlyGcpGet,
  setEphemeralGcpToken,
} from '../engine/cloudDryRun';
import { validateAllWorkflowEdges, validateWorkflowEdge } from '../engine/compatibility';
import {
  generateJsonExportBundle,
  generateMarkdownExport,
  generateMarimoNotebookExport,
} from '../engine/exporters';
import {
  auditWorkflow,
  registerReviewScorerPlugin,
  reviewComponent,
} from '../review-engine';

describe('MixTape Engine, Schema Compatibility, Review & Security Gates', () => {
  const schemaV1 = BUNDLED_SCHEMAS.find(
    (s) => s.schema_ref === 'noaa-pam-schema' && s.schema_version === '1.0.0'
  )!;
  const schemaV2 = BUNDLED_SCHEMAS.find(
    (s) => s.schema_ref === 'noaa-pam-schema' && s.schema_version === '2.0.0'
  )!;
  const catalogMap = new Map(BUNDLED_CATALOG.map((c) => [c.id, c]));

  it('loads all 9 NOAA PAM default categories and cleanly swaps to non-NOAA domain config', () => {
    expect(DEFAULT_DOMAIN_CONFIG.categories).toHaveLength(9);
    expect(DEFAULT_DOMAIN_CONFIG.categories.map((c) => c.name)).toEqual([
      'Platform & Sensor',
      'Mission Execution',
      'Data Transfer & Storage',
      'Pre-Processing',
      'QAQC',
      'Process Raw Audio Data',
      'Analysis & Modeling',
      'Archive Data/Metadata',
      'Management Products',
    ]);

    // Non-NOAA config re-scopes categories, branding, and toggles ratings off
    expect(EDNA_EXAMPLE_CONFIG.branding.domainTitle).toContain('eDNA');
    expect(EDNA_EXAMPLE_CONFIG.features.enableRatingsAndReviews).toBe(false);
    expect(EDNA_EXAMPLE_CONFIG.categories.length).toBeGreaterThan(3);

    // All three clean domain profiles load distinct catalogs, schemas, and workflows
    expect(PROFILE_PACKS['template-starter'].catalog.length).toBeGreaterThanOrEqual(3);
    expect(PROFILE_PACKS['edna-demo'].catalog.length).toBeGreaterThanOrEqual(4);
    expect(PROFILE_PACKS['noaa-pam'].catalog.length).toBe(20);

    // Template sandbox lock requires flipping templateSandboxMode: false + real repo owner
    expect(isTemplateSandboxLocked(STARTER_TEMPLATE_CONFIG)).toBe(true);
    expect(
      isTemplateSandboxLocked({
        ...STARTER_TEMPLATE_CONFIG,
        templateSandboxMode: false,
        repository: {
          ...STARTER_TEMPLATE_CONFIG.repository,
          owner: 'shannonrankin',
          repo: 'pam-noaa',
        },
      })
    ).toBe(false);
  });

  it('validates linear and one-to-many fan-out connections as Green in reference NOAA HARP mix', () => {
    const harpMix = BUNDLED_WORKFLOWS.find((w) => w.id === 'noaa-harp-soundscape-ncei-mix-v1')!;
    const results = validateAllWorkflowEdges(harpMix, catalogMap, schemaV1);
    expect(results.length).toBe(harpMix.edges.length);
    expect(results.every((r) => r.valid)).toBe(true);
  });

  it('flags mismatched schema paths and cross-version drift as Red without blocking wiring', () => {
    // Wire SPL NetCDF output -> raw_wav audio input (intentional mismatch)
    const nodes = [
      { node_id: 'a', component_id: 'pam-calibrated-spl-v1', position: { x: 0, y: 0 } },
      { node_id: 'b', component_id: 'qaqc-clipping-check-v1', position: { x: 300, y: 0 } },
    ];
    const badEdge = {
      id: 'bad-1',
      source: 'a',
      sourceHandle: 'out:spl_timeseries',
      target: 'b',
      targetHandle: 'in:raw_acoustic_files',
    };
    const res = validateWorkflowEdge(badEdge, nodes, catalogMap, schemaV1, []);
    expect(res.valid).toBe(false);
    expect(res.summary).toContain('Schema path mismatch');

    // Validate same reference mix against v2.0.0 schema flags version mismatch
    const harpMix = BUNDLED_WORKFLOWS.find((w) => w.id === 'noaa-harp-soundscape-ncei-mix-v1')!;
    const v2Results = validateAllWorkflowEdges(harpMix, catalogMap, schemaV2);
    expect(v2Results.some((r) => !r.valid)).toBe(true);
  });

  it('evaluates FAIR completeness and supports pluggable custom ML/rule scorers', () => {
    const spl = catalogMap.get('pam-calibrated-spl-v1')!;
    const retired = catalogMap.get('legacy-uncalibrated-band-spl-v0')!;

    const splReport = reviewComponent(spl, DEFAULT_REVIEW_RULESET, schemaV1);
    const retiredReport = reviewComponent(retired, DEFAULT_REVIEW_RULESET, schemaV1);

    expect(splReport.overallScore).toBeGreaterThanOrEqual(90);
    expect(splReport.tier).toBe('exemplary');
    expect(retiredReport.overallScore).toBeLessThan(splReport.overallScore);

    registerReviewScorerPlugin({
      id: 'test-ml-scorer',
      name: 'Sample Custom Scorer',
      version: '1.0.0',
      evaluateComponent: () => ({ notes: ['Custom ML readiness verified'] }),
    });
    const withPlugin = reviewComponent(spl, DEFAULT_REVIEW_RULESET, schemaV1);
    expect(withPlugin.customScorerNotes).toContain('Custom ML readiness verified');
  });

  it('detects missing recommended QAQC branches in workflow audit', () => {
    const gliderDemo = BUNDLED_WORKFLOWS.find((w) => w.id === 'glider-survey-audit-demo-v1')!;
    const audit = auditWorkflow(gliderDemo, BUNDLED_CATALOG, schemaV1);
    expect(audit.missingQaqcByBranch.length).toBeGreaterThan(0);
  });

  it('generates valid JSON, Markdown, and reactive Marimo (.py) exports with collapsed mo.accordion()', () => {
    const cloudMix = BUNDLED_WORKFLOWS.find((w) => w.id === 'nmfs-cloud-annotation-pacm-mix-v1')!;
    const audit = auditWorkflow(cloudMix, BUNDLED_CATALOG, schemaV1);

    const jsonStr = generateJsonExportBundle(cloudMix, BUNDLED_CATALOG, schemaV1, audit);
    const parsedJson = JSON.parse(jsonStr);
    expect(parsedJson.workflow.schema_ref).toBe('noaa-pam-schema');
    expect(parsedJson.linked_component_specs.length).toBe(cloudMix.nodes.length);

    const mdStr = generateMarkdownExport(cloudMix, BUNDLED_CATALOG, schemaV1, audit);
    expect(mdStr).toContain('```mermaid');
    expect(mdStr).toContain('flowchart LR');

    const marimoPy = generateMarimoNotebookExport(cloudMix, BUNDLED_CATALOG, schemaV1);
    expect(marimoPy).toContain('import marimo');
    expect(marimoPy).toContain('app = marimo.App');
    expect(marimoPy).toContain('@app.cell');
    expect(marimoPy).toContain('mo.accordion(');
    expect(marimoPy).toContain('# TODO: Replace scaffold dictionary below');
  });

  it('enforces strict read-only scopes and blocks non-metadata / job execution cloud endpoints', async () => {
    expect(ALLOWED_READONLY_GCP_SCOPES).toEqual([
      'https://www.googleapis.com/auth/devstorage.read_only',
      'https://www.googleapis.com/auth/bigquery.readonly',
    ]);

    // Local dry-run differentiates complete vs incomplete manifests
    const harpMix = BUNDLED_WORKFLOWS.find((w) => w.id === 'noaa-harp-soundscape-ncei-mix-v1')!;
    const okRun = runLocalManifestDryRun(harpMix, BUNDLED_CATALOG, BUILTIN_SAMPLE_MANIFESTS[0]);
    const partialRun = runLocalManifestDryRun(harpMix, BUNDLED_CATALOG, BUILTIN_SAMPLE_MANIFESTS[1]);
    expect(okRun.allRequiredPresent).toBe(true);
    expect(partialRun.allRequiredPresent).toBe(false);

    // Cloud guard blocks unauthenticated calls and blocks job execution endpoints
    clearEphemeralGcpToken();
    await expect(
      safeReadOnlyGcpGet('https://storage.googleapis.com/storage/v1/b/example/o')
    ).rejects.toThrow(/No active ephemeral GCP OAuth session/);

    setEphemeralGcpToken('ephemeral-session-test-token', 60);
    await expect(
      safeReadOnlyGcpGet('https://bigquery.googleapis.com/bigquery/v2/projects/p/jobs')
    ).rejects.toThrow(/strictly forbids compute job execution/);
    await expect(
      safeReadOnlyGcpGet('https://evil.example.com/steal')
    ).rejects.toThrow(/Blocked host/);
    clearEphemeralGcpToken();
  });
});

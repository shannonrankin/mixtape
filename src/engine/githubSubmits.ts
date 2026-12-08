import { ComponentReviewReport, WorkflowAuditReport } from '../review-engine';
import { CatalogComponent, MixtapeConfig, WishlistItem, WorkflowDefinition } from '../types/mixtape';

export interface SubmitterInfo {
  name: string;
  email: string;
  comments: string;
}

export function buildComponentIssueUrl(
  config: MixtapeConfig,
  component: CatalogComponent,
  review: ComponentReviewReport,
  submitter: SubmitterInfo
): { issueUrl: string; markdownBody: string; jsonBundle: string } {
  const jsonPayload = {
    submission_type: 'catalog_component',
    submitted_at: new Date().toISOString(),
    submitter,
    preliminary_review: {
      overallScore: review.overallScore,
      tier: review.tier,
      dimensionScores: review.dimensionScores,
      warnings: review.findings.filter((f) => !f.passed).map((f) => `${f.ruleId}: ${f.message}`),
    },
    component,
  };

  const jsonBundle = JSON.stringify(jsonPayload, null, 2);
  const failedRules = review.findings.filter((f) => !f.passed);

  const markdownBody = [
    `## MixTape Catalog Component Submission: \`${component.id}\``,
    '',
    `- **Short Name**: ${component.short_name} (v${component.version})`,
    `- **Category**: ${component.category}`,
    `- **Status**: \`${component.status}\``,
    `- **Schema**: \`${component.schema_ref}@${component.schema_version}\``,
    `- **Submitted By**: ${submitter.name || component.metadata.submitted_by}${submitter.email ? ` (${submitter.email})` : ''}`,
    '',
    '### Submitter Notes',
    submitter.comments || '_No additional comments._',
    '',
    `### Preliminary Browser FAIR Audit: **${review.overallScore}/100** (\`${review.tier}\`)`,
    `- Findable: ${review.dimensionScores.findable}% | Accessible: ${review.dimensionScores.accessible}% | Interoperable: ${review.dimensionScores.interoperable}% | Reproducible: ${review.dimensionScores.reproducible}%`,
    ...(failedRules.length > 0
      ? [
          '- **Open Audit Flags**:',
          ...failedRules.map((f) => `  - [${f.severity.toUpperCase()}] **${f.title}**: ${f.message}`),
        ]
      : ['- Zero preliminary audit warnings.']),
    '',
    '### Standardized Component JSON (`catalog/' + component.id + '.json`)',
    '```json',
    JSON.stringify(component, null, 2),
    '```',
  ].join('\n');

  const safeBody =
    markdownBody.length > 6200
      ? markdownBody.slice(0, 6200) +
        '\n```\n\n_(Truncated for URL length — attach downloaded JSON payload to this Issue.)_'
      : markdownBody;

  const params = new URLSearchParams({
    title: `[Component] ${component.short_name} (${component.id})`,
    labels: 'catalog-submission,fair-review',
    body: safeBody,
  });

  return {
    issueUrl: `${config.repository.issuesUrl}/new?${params.toString()}`,
    markdownBody,
    jsonBundle,
  };
}

export function buildWorkflowIssueUrl(
  config: MixtapeConfig,
  workflow: WorkflowDefinition,
  audit: WorkflowAuditReport,
  submitter: SubmitterInfo
): { issueUrl: string; markdownBody: string; jsonBundle: string } {
  const jsonPayload = {
    submission_type: 'community_workflow',
    submitted_at: new Date().toISOString(),
    submitter,
    preliminary_audit: {
      overallHealthScore: audit.overallHealthScore,
      readyForArchive: audit.readyForArchive,
      invalidEdgeCount: audit.invalidEdges.length,
      missingQaqcCount: audit.missingQaqcByBranch.length,
    },
    workflow,
  };

  const jsonBundle = JSON.stringify(jsonPayload, null, 2);

  const markdownBody = [
    `## MixTape Community Workflow Submission: ${workflow.name}`,
    '',
    `- **Workflow ID**: \`${workflow.id}\` (v${workflow.version})`,
    `- **Nodes / Edges**: ${workflow.nodes.length} steps, ${workflow.edges.length} connections`,
    `- **Schema**: \`${workflow.schema_ref}@${workflow.schema_version}\``,
    `- **Submitted By**: ${submitter.name || workflow.author}${submitter.email ? ` (${submitter.email})` : ''}`,
    '',
    '### Submitter Comments',
    submitter.comments || '_No additional comments._',
    '',
    `### Preliminary Mix Audit: **${audit.overallHealthScore}/100**`,
    `- Invalid Connections: ${audit.invalidEdges.length} | Missing Recommended QAQC: ${audit.missingQaqcByBranch.length} | Orphan Nodes: ${audit.orphanNodes.length}`,
    '',
    '### Standardized Workflow JSON (`workflows/' + workflow.id + '.json`)',
    '```json',
    JSON.stringify(workflow, null, 2),
    '```',
  ].join('\n');

  const safeBody =
    markdownBody.length > 6200
      ? markdownBody.slice(0, 6200) +
        '\n```\n\n_(Truncated for URL length — attach downloaded JSON payload to this Issue.)_'
      : markdownBody;

  const params = new URLSearchParams({
    title: `[Community Mix] ${workflow.name}`,
    labels: 'workflow-submission,community-mix',
    body: safeBody,
  });

  return {
    issueUrl: `${config.repository.issuesUrl}/new?${params.toString()}`,
    markdownBody,
    jsonBundle,
  };
}

export function buildWishlistIssueUrl(
  config: MixtapeConfig,
  wish: WishlistItem,
  email?: string
): { issueUrl: string; jsonBundle: string } {
  const jsonBundle = JSON.stringify({ ...wish, email }, null, 2);
  const body = [
    `## Wishlist Request: ${wish.title}`,
    '',
    `- **Request Type**: \`${wish.request_type}\``,
    `- **Suggested Category**: ${wish.suggested_category || 'Open / Unspecified'}`,
    `- **Requested By**: ${wish.submitted_by || 'Community Member'}${email ? ` (${email})` : ''}`,
    ...(wish.desired_inputs ? [`- **Desired Inputs**: ${wish.desired_inputs}`] : []),
    ...(wish.desired_outputs ? [`- **Desired Outputs**: ${wish.desired_outputs}`] : []),
    '',
    '### Open-Ended Use Case & Community Notes',
    wish.comments,
  ].join('\n');

  const params = new URLSearchParams({
    title: `[Wishlist] ${wish.title}`,
    labels: 'wishlist,help wanted',
    body,
  });

  return {
    issueUrl: `${config.repository.issuesUrl}/new?${params.toString()}`,
    jsonBundle,
  };
}

export function buildComponentDiscussionSearchUrl(
  config: MixtapeConfig,
  componentId: string
): string {
  const q = encodeURIComponent(`"${componentId}"`);
  return `${config.repository.discussionsUrl}?discussions_q=${q}`;
}

import { CatalogComponent, EdgeValidationResult, SchemaDefinition, WorkflowDefinition } from '../types/mixtape';

export type FairDimension = 'findable' | 'accessible' | 'interoperable' | 'reproducible';
export type FindingSeverity = 'error' | 'warning' | 'info';

export interface RuleDefinition {
  id: string;
  dimension: FairDimension;
  severity: FindingSeverity;
  points: number;
  check:
    | 'regex'
    | 'min_length'
    | 'min_items'
    | 'non_empty'
    | 'allowed_values'
    | 'both_present'
    | 'io_ports_typed'
    | 'qaqc_recommended_for_processing'
    | 'no_embedded_secrets';
  field?: string;
  fields?: string[];
  pattern?: string;
  min?: number;
  allowed?: string[];
  exempt_categories?: string[];
  title: string;
  message: string;
  recommendation: string;
}

export interface ReviewRuleset {
  ruleset_id: string;
  version: string;
  name: string;
  description: string;
  dimension_weights: Record<FairDimension, number>;
  thresholds: {
    exemplary: number;
    ready: number;
    needs_attention: number;
  };
  component_rules: RuleDefinition[];
}

export interface ReviewFinding {
  ruleId: string;
  dimension: FairDimension | 'structural' | 'security';
  severity: FindingSeverity;
  passed: boolean;
  title: string;
  message: string;
  recommendation: string;
  targetNodeId?: string;
  suggestedComponentId?: string;
}

export interface ComponentReviewReport {
  componentId: string;
  rulesetId: string;
  rulesetVersion: string;
  evaluatedAt: string;
  overallScore: number; // 0-100
  tier: 'exemplary' | 'ready' | 'needs_attention' | 'incomplete';
  dimensionScores: Record<FairDimension, number>;
  findings: ReviewFinding[];
  passedCount: number;
  warningCount: number;
  errorCount: number;
  customScorerNotes: string[];
}

export interface MissingQaqcRecommendation {
  nodeId: string;
  componentId: string;
  componentName: string;
  missingQaqcIds: string[];
}

export interface ComplementaryRecommendation {
  component: CatalogComponent;
  direction: 'upstream' | 'downstream';
  matchingPortName: string;
  matchingSchemaPath: string;
  reason: string;
}

export interface WorkflowAuditReport {
  workflowId: string;
  workflowName: string;
  evaluatedAt: string;
  schemaRef: string;
  schemaVersion: string;
  overallHealthScore: number;
  readyForArchive: boolean;
  edgeValidations: EdgeValidationResult[];
  invalidEdges: EdgeValidationResult[];
  orphanNodes: { nodeId: string; componentName: string }[];
  unsatisfiedRequiredInputs: {
    nodeId: string;
    componentName: string;
    portName: string;
    schemaPath: string;
  }[];
  missingQaqcByBranch: MissingQaqcRecommendation[];
  unmappedSchemaPaths: string[];
  schemaVersionDriftNodes: {
    nodeId: string;
    componentName: string;
    componentSchemaRef: string;
    componentSchemaVersion: string;
  }[];
  hygieneFindings: ReviewFinding[];
  complementaryComponents: ComplementaryRecommendation[];
}

/**
 * Pluggable interface so repository maintainers can attach custom ML/heuristic
 * scoring plugins without embedding third-party LLM API keys in the browser.
 */
export interface ReviewScorerPlugin {
  id: string;
  name: string;
  version: string;
  evaluateComponent?: (
    component: CatalogComponent,
    activeSchema?: SchemaDefinition
  ) => { scoreAdjustment?: number; notes: string[]; extraFindings?: ReviewFinding[] };
  evaluateWorkflow?: (
    workflow: WorkflowDefinition,
    catalog: CatalogComponent[],
    activeSchema?: SchemaDefinition
  ) => { notes: string[]; extraFindings?: ReviewFinding[] };
}

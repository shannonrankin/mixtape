export type ComponentStatus = 'tested' | 'pilot' | 'draft' | 'retired' | 'unknown';

export interface PanelThemeConfig {
  title: string;
  subtitle: string;
  accentName?: string;
  accentRgb?: string;
  accentHex?: string;
  secondaryHex?: string;
}

export interface CategoryConfig {
  id: string;
  name: string;
  description: string;
  icon: string;
  order: number;
  visible: boolean;
}

export interface DomainResource {
  label: string;
  url: string;
  description: string;
}

export interface WishlistItem {
  id: string;
  title: string;
  request_type: 'component' | 'workflow';
  suggested_category: string;
  submitted_by: string;
  email?: string;
  created_at: string;
  upvotes: number;
  comments: string;
  desired_inputs?: string;
  desired_outputs?: string;
  github_issue_label: string;
}

export type ProfileId = 'template-starter' | 'edna-demo' | 'noaa-pam' | 'custom';

export interface MixtapeConfig {
  templateVersion: string;
  activeProfile?: ProfileId;
  templateSandboxMode?: boolean;
  branding: {
    appName: string;
    domainTitle: string;
    tagline: string;
    organization: string;
    logoIcon: string;
    panels: {
      catalog: PanelThemeConfig;
      studio: PanelThemeConfig;
      mix: PanelThemeConfig;
    };
  };
  repository: {
    owner: string;
    repo: string;
    branch: string;
    issuesUrl: string;
    discussionsUrl: string;
  };
  features: {
    enableRatingsAndReviews: boolean;
    enableCloudDryRun: boolean;
    enableWishlist: boolean;
    enableLocalCategoryCustomization: boolean;
    promptExitReviewOnUnsavedChanges: boolean;
  };
  defaults: {
    schemaRef: string;
    schemaVersion: string;
    reviewRulesPath: string;
  };
  domainResources?: DomainResource[];
  domainNotes?: string[];
  categories: CategoryConfig[];
  wishlistSeedItems?: WishlistItem[];
}

export interface IOPort {
  name: string;
  schema_path: string;
  data_type: string;
  required: boolean;
  description: string;
}

export interface ComponentLink {
  label: string;
  url: string;
}

export interface ComponentMetadata {
  submitted_by: string;
  reviewed_by: string;
  related_issues: string[];
  readme_markdown: string;
  settings_files: string[];
  links: ComponentLink[];
  image_url: string | null;
}

export interface CatalogComponent {
  id: string;
  short_name: string;
  long_name: string;
  version: string;
  category: string;
  status: ComponentStatus;
  description: string;
  keywords: string[];
  citations: string[];
  schema_ref: string;
  schema_version: string;
  inputs: IOPort[];
  outputs: IOPort[];
  linked_qaqc: string[];
  metadata: ComponentMetadata;
}

export interface SchemaNamespace {
  name: string;
  description: string;
}

export interface SchemaField {
  path: string;
  namespace: string;
  table: string;
  column: string;
  data_type: string;
  sql_type?: string;
  required: boolean;
  description: string;
  compatible_types?: string[];
}

export interface SchemaDefinition {
  id: string;
  schema_ref: string;
  schema_version: string;
  name: string;
  organization: string;
  description: string;
  documentation_url?: string;
  namespaces: SchemaNamespace[];
  fields: SchemaField[];
}

export interface SchemaMappingEntry {
  schema_path: string;
  dataset_variable: string;
  sample_value?: string;
  notes?: string;
}

export interface SavedSchemaMap {
  id: string;
  name: string;
  schema_ref: string;
  schema_version: string;
  created_at: string;
  mappings: SchemaMappingEntry[];
}

export interface WorkflowNodeInstance {
  node_id: string;
  component_id: string;
  position: { x: number; y: number };
  label_override?: string;
  notes?: string;
}

export interface WorkflowEdgeInstance {
  id: string;
  source: string;
  sourceHandle: string; // e.g., "out:spl_timeseries"
  target: string;
  targetHandle: string; // e.g., "in:spl_timeseries"
  manual_override?: boolean;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  created_at: string;
  updated_at: string;
  schema_ref: string;
  schema_version: string;
  tags: string[];
  nodes: WorkflowNodeInstance[];
  edges: WorkflowEdgeInstance[];
  schema_mappings: SchemaMappingEntry[];
}

export interface EdgeValidationResult {
  edgeId: string;
  valid: boolean;
  status: 'valid' | 'mapped-valid' | 'mismatch';
  sourcePort?: IOPort;
  targetPort?: IOPort;
  reasons: string[];
  summary: string;
}

export type TabAccent = 'catalog' | 'mix' | 'neutral';

export type StudioTabKind =
  | 'welcome-home'
  | 'catalog-grid'
  | 'component-detail'
  | 'workflow-canvas'
  | 'schema-mapper'
  | 'review-audit'
  | 'submission-form';

export interface StudioTab {
  id: string;
  kind: StudioTabKind;
  title: string;
  accent: TabAccent;
  closable: boolean;
  componentId?: string;
  nodeId?: string;
  categoryFilter?: string;
  submissionMode?: 'component' | 'workflow' | 'wishlist' | 'json-import';
}

export interface PendingQaqcPrompt {
  sourceNodeId: string;
  sourceComponentName: string;
  recommendedQaqcIds: string[];
}

export interface CommunityRatingEntry {
  id: string;
  component_id: string;
  author: string;
  affiliation: string;
  rating: number; // 1 to 5
  comment: string;
  created_at: string;
  github_discussion_ref?: string;
}

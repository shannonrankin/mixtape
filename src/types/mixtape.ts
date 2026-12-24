export type AppMode = 'explore' | 'build' | 'deploy' | 'manager';

export type ColorScheme = 'day' | 'night';

export type WorkingEnvironment = 'sandbox' | 'local' | 'cloud';

export type LeftNavMode = 'components' | 'workflows' | 'add-new' | 'wishlist';

export type SettingsSectionId =
  | 'profiles'
  | 'personalize'
  | 'environment'
  | 'export'
  | 'extensions'
  | 'schemas'
  | 'storage-github'
  | 'hygiene';

export type LifecycleState = 'Local Draft' | 'Under Review' | 'Community Verified';

export type ComponentStatus = 'tested' | 'pilot' | 'draft' | 'retired' | 'unknown';

export type AdapterKind = 'handoff_kit' | 'wasm_sandbox' | 'linked_service';

export type TrustTier =
  | 'vetted-org'
  | 'community-static'
  | 'local-user-code'
  | 'external-manual';

export type SharingCode =
  | 'PUBLIC'
  | 'PUBLIC_DATA_ONLY'
  | 'PACM_SUMMARY_ONLY'
  | 'ORG_INTERNAL'
  | 'NOAA_INTERNAL';

export type ExtensionsPolicy = 'vetted_registry' | 'local_handoff_only';

export type DisciplineId = 'acoustics' | 'forests' | 'camera' | 'wildlife' | 'genetics';

export interface PanelBranding {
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
  request_type: 'component' | 'workflow' | 'qaqc' | 'extension';
  suggested_category: string;
  submitted_by: string;
  created_at: string;
  upvotes: number;
  comments: string;
  github_issue_label: string;
}

export interface CloudShortcutPreset {
  id: string;
  label: string;
  description: string;
  cloudProvider: 'gcp_gcs' | 'aws_s3' | 'custom' | 'none';
  authMethod: 'gcloud_adc' | 'browser_oauth' | 'none';
  defaultOrgCode: string;
  defaultSharingCode: SharingCode;
  dbPort: number;
  dbName: string;
  dbSchemas: string[];
  dmlAllowedTables?: string[];
  recommendedEffort: string;
  bridgeUrl: string;
}

export interface MixtapeConfig {
  profileId?: string;
  templateVersion: string;
  activeProfile?: string;
  templateSandboxMode: boolean;
  defaultThemeId: string;
  defaultDiscipline: DisciplineId;
  extensionsPolicy: ExtensionsPolicy;
  allowlistDomains?: string[];
  storageAdapter?: {
    mode: 'static_local' | 'postgres_api';
    dbName: string;
    enterpriseApiBaseUrl: string | null;
  };
  branding: {
    appName: string;
    domainTitle: string;
    tagline: string;
    organization: string;
    logoIcon: string;
    panels: {
      catalog: PanelBranding;
      studio: PanelBranding;
      mix: PanelBranding;
    };
  };
  repository: {
    owner: string;
    repo: string;
    branch: string;
    issuesUrl: string;
    discussionsUrl: string;
  };
  features?: Record<string, boolean>;
  cloudShortcutPreset?: CloudShortcutPreset;
  defaults: {
    schemaRef: string;
    schemaVersion: string;
    reviewRulesPath?: string;
    featuredWorkflowId?: string;
  };
  domainResources: DomainResource[];
  domainNotes: string[];
  categories: CategoryConfig[];
  wishlistSeedItems?: WishlistItem[];
}

export interface ThemeDefinition {
  id: string;
  name: string;
  subtitle: string;
  recommendedDisciplines: DisciplineId[];
  description: string;
  colors: {
    bgCanvas: string;
    bgSurface: string;
    bgSubtle: string;
    textInk: string;
    textMuted: string;
    accentPrimary: string;
    accentSecondary: string;
    accentTertiary: string;
    borderColor: string;
  };
  borderWidthPx: number;
  borderRadiusPx: number;
  grainStyle: 'halftone' | 'clean-mist' | 'pop-dots' | 'notebook-grid';
  progressStyle: 'sine-wave' | 'canopy-bar' | 'shutter-ticks' | 'bouncy-dots';
  badgeStyle: 'stamp' | 'leaf' | 'sticker' | 'mascot';
}

export interface DisciplineDefinition {
  id: DisciplineId;
  label: string;
  recommendedThemeId: string;
  tagline: string;
  mascotId: string;
  encouragement: string;
}

export interface ThemesRegistry {
  version: string;
  disciplines: DisciplineDefinition[];
  themes: ThemeDefinition[];
}

export interface ComponentPort {
  name: string;
  schema_path: string;
  data_type: string;
  required: boolean;
  description: string;
}

export interface CatalogComponent {
  id: string;
  short_name: string;
  long_name: string;
  version: string;
  category: string;
  status: ComponentStatus;
  lifecycle: LifecycleState;
  description: string;
  keywords: string[];
  citations: string[];
  schema_ref: string;
  schema_version: string;
  extension_id?: string | null;
  default_sharing_code?: SharingCode;
  is_qaqc?: boolean;
  qaqc_framework?: string | null;
  inputs: ComponentPort[];
  outputs: ComponentPort[];
  linked_qaqc: string[];
  metadata: {
    submitted_by: string;
    reviewed_by?: string;
    related_issues?: string[];
    readme_markdown: string;
    settings_files?: string[];
    links?: { label: string; url: string }[];
    image_url?: string | null;
  };
}

export interface SchemaField {
  path: string;
  namespace: string;
  table: string;
  column: string;
  data_type: string;
  sql_type?: string;
  units?: string;
  required: boolean;
  description: string;
  compatible_types?: string[];
  expected_file_extensions?: string[];
  renamed_from?: string;
  steward_migration_note?: string;
}

export interface SchemaDefinition {
  id: string;
  schema_ref: string;
  schema_version: string;
  name: string;
  organization: string;
  description: string;
  documentation_url?: string;
  namespaces: { name: string; description: string }[];
  fields: SchemaField[];
}

export interface SchemaMapping {
  schema_path: string;
  dataset_variable: string;
  notes?: string;
}

export interface SavedSchemaMap {
  id: string;
  name: string;
  schema_ref: string;
  schema_version: string;
  mappings: SchemaMapping[];
  updated_at: string;
}

export interface IntermediaryStorageSpec {
  mode: 'temporary_file' | 'official_database';
  target_uri: string;
  standardized_name: string;
  standardized_units: string;
  standardized_definition: string;
}

export interface WorkflowNode {
  node_id: string;
  component_id: string;
  submix_id?: string;
  submix_name?: string;
  position: { x: number; y: number };
  label_override?: string;
  notes?: string;
  assigned_poc?: string;
  port_bindings?: Record<string, string>;
  intermediary_storage?: IntermediaryStorageSpec;
}

export interface WorkflowEdge {
  id: string;
  source: string;
  sourceHandle: string;
  target: string;
  targetHandle: string;
  manual_override?: boolean;
}

export interface WorkflowDefinition {
  id: string;
  name: string;
  version: string;
  lifecycle?: LifecycleState;
  composable?: boolean;
  description: string;
  author: string;
  created_at: string;
  updated_at: string;
  schema_ref: string;
  schema_version: string;
  tags: string[];
  nodes: WorkflowNode[];
  edges: WorkflowEdge[];
  schema_mappings: SchemaMapping[];
}

export interface SampleManifest {
  id: string;
  name: string;
  description: string;
  schema_ref: string;
  schema_version: string;
  storageTier?: 'STANDARD' | 'NEARLINE' | 'COLDLINE' | 'ARCHIVE';
  batchObjectCount?: number;
  availablePaths: string[];
  availableFiles: { uri: string; mimeType: string; sizeBytes: number }[];
  availableColumns: string[];
}

export interface EdgeValidationResult {
  edgeId: string;
  valid: boolean;
  reasons: string[];
  bridgedByMapping: boolean;
  versionDrift: boolean;
}

export interface ExtensionManifest {
  id: string;
  name: string;
  version: string;
  adapter_kind: AdapterKind;
  trust_tier: TrustTier;
  max_sharing_code: SharingCode;
  schema_ref: string;
  schema_version: string;
  service_domain: string | null;
  warns_on_cloud_archive_batch: boolean;
  qaqc_hook: string;
  description: string;
  config_template_filename: string;
  config_template_content: string;
  cli_snippet: string;
  sop_checklist: string[];
}

export interface ExtensionRegistry {
  registry_id: string;
  schema_ref: string;
  schema_version: string;
  updated_at: string;
  extensions: ExtensionManifest[];
}

export interface QaqcAssertionResult {
  rule: string;
  column: string;
  passed: boolean;
  passRate: number;
  details: string;
}

export interface QaqcReport {
  report_id: string;
  framework: string;
  generated_at: string;
  mode: 'automatic' | 'manual';
  passed: boolean;
  checks_total: number;
  checks_passed: number;
  warnings: string[];
  assertions: QaqcAssertionResult[];
  summary_markdown: string;
}

export interface RunReceipt {
  receipt_id: string;
  schema_ref: string;
  schema_version: string;
  workflow_id: string;
  node_id: string;
  component_id: string;
  extension_id: string;
  expected_extension_version: string;
  actual_extension_version: string;
  executed_at: string;
  executed_by: string;
  execution_mode: AdapterKind | 'external_manual';
  offline_run?: boolean;
  sharing_code: SharingCode;
  outputs: {
    port_name: string;
    uri: string;
    checksum_sha256?: string;
    row_or_file_count?: number;
  }[];
  qaqc_summary: {
    framework: string;
    passed: boolean;
    checks_total: number;
    checks_passed: number;
    notes?: string;
  };
}

export type DeployStepStatus =
  | 'locked_upstream'
  | 'awaiting_pre_accept'
  | 'ready_to_run'
  | 'running'
  | 'awaiting_qaqc_or_post_accept'
  | 'completed'
  | 'warning_or_blocked';

export interface DeployStepState {
  nodeId: string;
  componentId: string;
  stepTitle: string;
  poc: string;
  status: DeployStepStatus;
  sharingCode: SharingCode;
  availableAt: string | null;
  preRunAcceptedAt: string | null;
  preRunAcceptedBy: string | null;
  activeAt: string | null;
  completedAt: string | null;
  postRunAcceptedAt: string | null;
  postRunAcceptedBy: string | null;
  expectedNextStart: string | null;
  delayNotes: string;
  outputLocationUri: string;
  runReceipt: RunReceipt | null;
  qaqcReport: QaqcReport | null;
  versionDriftWarning: string | null;
  warnings: string[];
  offlineRun: boolean;
}

export interface DeployRunSession {
  runId: string;
  projectName: string;
  workflowId: string;
  workflowName: string;
  initialDatasetUri: string;
  startedAt: string;
  updatedAt: string;
  effectiveSharingCode: SharingCode;
  steps: Record<string, DeployStepState>;
}

export type ManagerPermissionLevel = 'view' | 'comment' | 'manage';

export interface ManagerSubTask {
  id: string;
  kind: 'component_step' | 'wire_linkage';
  githubIssueNumber: string;
  parentIssueNumber: string;
  title: string;
  nodeId?: string;
  edgeId?: string;
  poc: string;
  permission: ManagerPermissionLevel;
  status: 'queued' | 'available' | 'in_progress' | 'review_gate' | 'done' | 'blocked';
  sharingCode: SharingCode;
  available_at: string | null;
  active_at: string | null;
  completed_at: string | null;
  expected_next_start: string | null;
  delay_notes: string;
  warnings: string[];
  offline_run: boolean;
  qaqc_attached: QaqcReport | null;
  prior_qaqc_attached_id: string | null;
}

export interface ManagerProject {
  id: string;
  name: string;
  templateWorkflowId: string;
  workflowSnapshot: WorkflowDefinition;
  initialDatasetUri: string;
  githubRootIssueNumber: string;
  targetGithubRepo?: string;
  linkedGithubIssueUrl?: string;
  ownerPoc: string;
  rolePermission: ManagerPermissionLevel;
  sharingCode: SharingCode;
  created_at: string;
  updated_at: string;
  subTasks: ManagerSubTask[];
}

export interface AutomationRulesConfig {
  alertOnFinishOrError: boolean;
  autoRunQaqcOnStepFinish: boolean;
  autoAssignNextPocWithPriorQaqc: boolean;
}

export interface AutomationEvent {
  id: string;
  timestamp: string;
  rule: string;
  projectId: string;
  message: string;
  severity: 'info' | 'success' | 'warning';
}

export interface StudioTab {
  id: string;
  kind:
    | 'home'
    | 'catalog-grid'
    | 'component-detail'
    | 'canvas'
    | 'schema-mapper'
    | 'audit-dryrun'
    | 'extensions-lab'
    | 'settings';
  title: string;
  badge: 'Home' | 'Lib' | 'Mix' | 'Map' | 'Audit' | 'Ext' | 'Cfg';
  componentId?: string;
  categoryFilter?: string;
  settingsSection?: SettingsSectionId;
}

export interface PlayStudioTab {
  id: string;
  kind: 'home' | 'runner' | 'step-focus';
  title: string;
  badge: 'Home' | 'Run' | 'Step';
  nodeId?: string;
}

export interface ManageStudioTab {
  id: string;
  kind: 'home' | 'friction' | 'board' | 'github';
  title: string;
  badge: 'Home' | 'Table' | 'Board' | 'Git';
}

export interface UserGithubRepoLink {
  id: string;
  slug: string;
  label: string;
  isDefault: boolean;
}

export interface UserCloudAndDbSpecs {
  localDataDir: string;
  localScratchDir: string;
  cloudProvider: 'none' | 'gcp_gcs' | 'aws_s3' | 'custom';
  authMethod: 'gcloud_adc' | 'browser_oauth' | 'none';
  gcpProjectId: string;
  defaultBucketUri: string;
  autoclassMaxClips: number;
  maxPreviewRows: number;
  bridgeUrl: string;
  dbEnabled: boolean;
  dbHost: string;
  dbPort: number;
  dbName: string;
  dbUser: string;
  dbSchemas: string[];
  recommendedEffort: string;
  erdUrl: string;
  dbAccessMode: 'readonly' | 'authorized_dml';
}

export interface UserSpecifications {
  analystName: string;
  analystCode: string;
  organizationCode: string;
  defaultSharingCode: SharingCode;
  githubRepos: UserGithubRepoLink[];
  cloudAndDb: UserCloudAndDbSpecs;
}

export interface CloudBridgeHealthStatus {
  checkedAt: string;
  bridgeOnline: boolean;
  gcloudSignedIn: boolean;
  gcloudAccount: string | null;
  gcpProject: string | null;
  gcloudMessage: string | null;
  dbConnected: boolean;
  dbHost: string | null;
  dbName: string | null;
  dbUser: string | null;
  dbCounts: Record<string, number> | null;
  dbError: string | null;
  hasSecretEnvPassword: boolean;
}

export interface UserSettingsConfig {
  settingsType: 'mixtape-user-settings';
  version: string;
  updatedAt: string;
  activeThemeId: string;
  activeDiscipline: DisciplineId;
  colorScheme: ColorScheme;
  workingEnvironment: WorkingEnvironment;
  defaultGithubRepo: string;
  customThemes: ThemeDefinition[];
  categoryOverridesByProfile: Record<string, CategoryConfig[]>;
  exploreRuleOverrides?: Record<string, ExploreRuleOverride>;
  userSpecs?: UserSpecifications;
}

// ================== EXPLORE MODE (R&D WORKBENCH) ==================

export type ExploreArtifactKind = 'marimo' | 'quarto';

export type ExploreExecutionMode = 'wasm_sandbox' | 'handoff_kit';

export type ExploreRuleLevel = 'red' | 'yellow' | 'green';

export interface ExploreReviewRule {
  id: string;
  level: ExploreRuleLevel;
  title: string;
  description: string;
  remediation: string;
  userOverridable: boolean;
}

export interface ExploreRulesetFile {
  id: string;
  version: string;
  description: string;
  rules: ExploreReviewRule[];
}

export interface ExploreRuleOverride {
  enabled: boolean;
  levelOverride?: 'yellow' | 'green';
}

export interface ExploreReviewFinding {
  ruleId: string;
  level: ExploreRuleLevel;
  title: string;
  detail: string;
  remediation: string;
}

export interface ExploreReviewReport {
  evaluatedAt: string;
  passedForPublish: boolean;
  redCount: number;
  yellowCount: number;
  greenCount: number;
  findings: ExploreReviewFinding[];
  markdownReport: string;
}

export interface QuartoFrontmatter {
  title: string;
  author: string;
  date: string;
  format: 'html' | 'pdf' | 'docx';
  execute_echo: boolean;
}

export interface ExploreSnapshot {
  id: string;
  saved_at: string;
  label: string;
  code_content: string;
  quarto_frontmatter?: QuartoFrontmatter;
}

export interface ExploreDatasetPreview {
  name: string;
  uri: string;
  totalRows: number;
  loadedRowLimit: number;
  truncated: boolean;
  schemaOnly: boolean;
  sizeBytes: number;
  columns: string[];
  sampleRows: Record<string, string>[];
}

export interface ExploreCheckpointState {
  active: boolean;
  stepName: string;
  flaggedCount: number;
  reason: string;
  pausedAt: string;
  resolvedAt?: string | null;
  decisionNote: string;
  syncedManagerTaskId?: string | null;
}

export interface ExploreStarterTemplate {
  id: string;
  name: string;
  title: string;
  author: string;
  date_initiated: string;
  description: string;
  kind: ExploreArtifactKind;
  execution_mode: ExploreExecutionMode;
  schema_ref: string;
  schema_version: string;
  sharing_code: SharingCode;
  suggested_category?: string;
  tags: string[];
  prior_run_receipt?: Record<string, unknown> | null;
  quarto_frontmatter?: QuartoFrontmatter;
  code_content: string;
}

export interface ExploreNotebookDraft {
  id: string;
  name: string;
  title: string;
  author: string;
  date_initiated: string;
  description: string;
  kind: ExploreArtifactKind;
  execution_mode: ExploreExecutionMode;
  schema_ref: string;
  schema_version: string;
  sharing_code: SharingCode;
  suggested_category: string;
  tags: string[];
  target_github_repo?: string;
  linked_github_issue?: string;
  linked_manager_project_id?: string | null;
  forked_from_id?: string | null;
  stripped_prior_receipt?: boolean;
  created_at: string;
  updated_at: string;
  code_content: string;
  quarto_frontmatter?: QuartoFrontmatter;
  dataset_preview?: ExploreDatasetPreview | null;
  checkpoint_state?: ExploreCheckpointState | null;
  snapshots: ExploreSnapshot[];
  run_receipt: RunReceipt | null;
}

export interface SavedUserFunction {
  id: string;
  name: string;
  language: 'python' | 'r';
  signature: string;
  description: string;
  code: string;
  tags: string[];
  created_at: string;
}

export interface ExploreSessionDownload {
  id: string;
  filename: string;
  mimeType: string;
  content: string;
  exportedAt: string;
  kindLabel: string;
}

export interface ReviewRuleset {
  id: string;
  version: string;
  description: string;
  componentRules: {
    id: string;
    label: string;
    weight: number;
    severity: 'info' | 'warning' | 'error' | 'critical';
    remediation: string;
  }[];
  workflowRules: {
    id: string;
    label: string;
    deductionPerViolation: number;
    severity: 'info' | 'warning' | 'error';
  }[];
}

export interface WorkspaceBundle {
  bundleType: 'mixtape-workspace-bundle';
  version: string;
  savedAt: string;
  activeProfileId: string;
  activeThemeId: string;
  activeDiscipline: DisciplineId;
  config: MixtapeConfig;
  categories: CategoryConfig[];
  activeSchemaRef: string;
  activeSchemaVersion: string;
  schemas: SchemaDefinition[];
  savedSchemaMaps: SavedSchemaMap[];
  catalog: CatalogComponent[];
  communityWorkflows: WorkflowDefinition[];
  myMix: WorkflowDefinition;
  wishlist: WishlistItem[];
  managerProjects: ManagerProject[];
  studioTabs?: StudioTab[];
  activeTabId?: string;
}

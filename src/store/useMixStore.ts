import { create } from 'zustand';
import YAML from 'yaml';
import type {
  AppMode,
  AutomationEvent,
  AutomationRulesConfig,
  CatalogComponent,
  CategoryConfig,
  CloudBridgeHealthStatus,
  ColorScheme,
  ComponentStatus,
  DeployRunSession,
  DeployStepState,
  DisciplineId,
  EdgeValidationResult,
  ExploreArtifactKind,
  ExploreDatasetPreview,
  ExploreExecutionMode,
  ExploreNotebookDraft,
  ExploreReviewRule,
  ExploreRuleOverride,
  ExploreSessionDownload,
  ExploreStarterTemplate,
  ExtensionManifest,
  ExtensionsPolicy,
  IntermediaryStorageSpec,
  LeftNavMode,
  ManagerPermissionLevel,
  ManagerProject,
  ManagerSubTask,
  ManageStudioTab,
  MixtapeConfig,
  PlayStudioTab,
  QaqcReport,
  QuartoFrontmatter,
  RunReceipt,
  SampleManifest,
  SavedSchemaMap,
  SavedUserFunction,
  SchemaDefinition,
  SchemaMapping,
  SettingsSectionId,
  SharingCode,
  StudioTab,
  ThemeDefinition,
  ThemesRegistry,
  UserSettingsConfig,
  UserSpecifications,
  WishlistItem,
  WorkflowDefinition,
  WorkflowEdge,
  WorkflowNode,
  WorkingEnvironment,
  WorkspaceBundle
} from '../types/mixtape';
import {
  applyThemeToDom,
  discoverProfiles,
  fetchSharedWorkflowFromUrl,
  getAllSchemas,
  getExploreReviewRules,
  getExtensionsRegistry,
  getThemesRegistry,
  type ProfilePack
} from '../domain/loader';
import {
  createBlankExploreDraft,
  forkExploreTemplateOrDraft
} from '../engine/explore';
import { triggerFileDownload } from '../engine/exporters';
import {
  composeSubMixIntoWorkflow,
  computePreliminaryAutoEdges,
  validateAllEdges
} from '../engine/compatibility';
import { autoLayoutWorkflowNodes, computeTopologicalOrder } from '../engine/layout';
import { forkWorkflowToSchemaVersion } from '../engine/schemaDiff';
import {
  evaluateTabularTextInIsolatedWorker,
  getExtensionAdapter,
  propagateSharingCode,
  validateUploadedRunReceipt
} from '../engine/extensions';
import {
  buildProjectFromWorkflowTemplate,
  PostgresEnterpriseAdapter,
  StaticLocalStorageAdapter,
  type StudioStorageAdapter
} from '../engine/storage';
import {
  checkLocalCloudBridgeHealth,
  syncUserSpecsToLocalBridge
} from '../engine/cloudBridgeClient';
import { scanForRawCredentialsOnly, scanObjectForSecrets } from '../review-engine';

const MAX_UNDO_STEPS = 20;
function pushHistory(past: WorkflowDefinition[], current: WorkflowDefinition): WorkflowDefinition[] {
  const snapshot: WorkflowDefinition = JSON.parse(JSON.stringify(current));
  return [...past.slice(-(MAX_UNDO_STEPS - 1)), snapshot];
}

const WORKSPACE_STORAGE_KEY = 'mixtape_v2_saved_workspace_v1';
const FULLSCREEN_HANDOFF_KEY = 'mixtape_v2_fullscreen_handoff_v1';
const USER_SETTINGS_STORAGE_KEY = 'mixtape_v2_user_settings_v1';
const EXPLORE_DRAFTS_STORAGE_KEY = 'mixtape_v2_explore_drafts_v1';
const USER_FUNCTIONS_STORAGE_KEY = 'mixtape_v2_user_functions_v1';
const RECENT_MIX_KEY_PREFIX = 'mixtape_v2_recent_mix_';
export const EXPLORE_SYNC_CHANNEL = 'mixtape_v2_explore_sync';

interface FullScreenHandoffSnapshot {
  savedAt: string;
  appMode: AppMode;
  activeProfileId: string;
  studioTabs: StudioTab[];
  activeTabId: string;
  selectedCategory: string;
  catalogSearch: string;
  catalogStatusFilter: 'ALL' | ComponentStatus;
  activeSettingsSection: SettingsSectionId;
  selectedCanvasNodeId: string | null;
  exploreOpenTabIds: string[];
  activeExploreTabId: string;
  activeExploreDraftId: string | null;
  playTabs: PlayStudioTab[];
  activePlayTabId: string;
  deployWorkflow: WorkflowDefinition | null;
  deploySession: DeployRunSession | null;
  selectedDeployNodeId: string | null;
  extensionsPolicy: ExtensionsPolicy;
  manageTabs: ManageStudioTab[];
  activeManageTabId: string;
  selectedProjectId: string | null;
  managerQuery: string;
  automationRules: AutomationRulesConfig;
  automationEvents: AutomationEvent[];
}

function persistFullScreenHandoff(s: MixStoreState): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const payload: FullScreenHandoffSnapshot = {
      savedAt: new Date().toISOString(),
      appMode: s.appMode,
      activeProfileId: s.activeProfileId,
      studioTabs: s.studioTabs,
      activeTabId: s.activeTabId,
      selectedCategory: s.selectedCategory,
      catalogSearch: s.catalogSearch,
      catalogStatusFilter: s.catalogStatusFilter,
      activeSettingsSection: s.activeSettingsSection,
      selectedCanvasNodeId: s.selectedCanvasNodeId,
      exploreOpenTabIds: s.exploreOpenTabIds,
      activeExploreTabId: s.activeExploreTabId,
      activeExploreDraftId: s.activeExploreDraftId,
      playTabs: s.playTabs,
      activePlayTabId: s.activePlayTabId,
      deployWorkflow: s.deployWorkflow,
      deploySession: s.deploySession,
      selectedDeployNodeId: s.selectedDeployNodeId,
      extensionsPolicy: s.extensionsPolicy,
      manageTabs: s.manageTabs,
      activeManageTabId: s.activeManageTabId,
      selectedProjectId: s.selectedProjectId,
      managerQuery: s.managerQuery,
      automationRules: s.automationRules,
      automationEvents: s.automationEvents
    };
    localStorage.setItem(FULLSCREEN_HANDOFF_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }

  if (typeof window !== 'undefined' && s.fullScreenMode === 'center') {
    const url = new URL(window.location.href);
    const activeTabForMode =
      s.appMode === 'explore'
        ? s.activeExploreTabId
        : s.appMode === 'deploy'
          ? s.activePlayTabId
          : s.appMode === 'manager'
            ? s.activeManageTabId
            : s.activeTabId;
    url.searchParams.set('mode', s.appMode);
    url.searchParams.set('tab', activeTabForMode);
    if (s.appMode === 'explore' && s.activeExploreDraftId) {
      url.searchParams.set('draftId', s.activeExploreDraftId);
    } else {
      url.searchParams.delete('draftId');
    }
    window.history.replaceState({}, '', url.toString());
  }
}

function loadFullScreenHandoff(): FullScreenHandoffSnapshot | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(FULLSCREEN_HANDOFF_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FullScreenHandoffSnapshot;
    if (!parsed || typeof parsed !== 'object') return null;
    if (scanObjectForSecrets(parsed).length > 0) return null;
    return parsed;
  } catch {
    return null;
  }
}

function broadcastExploreDraftUpdate(draft: ExploreNotebookDraft): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const ch = new BroadcastChannel(EXPLORE_SYNC_CHANNEL);
    ch.postMessage({ type: 'draft_updated', draft });
    ch.close();
  } catch {
    // ignore unsupported environments
  }
}

const DEFAULT_SEEDED_USER_FUNCTIONS: SavedUserFunction[] = [
  {
    id: 'ufn-iqr-outlier-screen',
    name: 'flag_iqr_outliers',
    language: 'python',
    signature: 'flag_iqr_outliers(df, column: str, k: float = 1.5)',
    description: 'Flags numeric values outside [Q1 - k*IQR, Q3 + k*IQR] without dropping rows.',
    code: `def flag_iqr_outliers(df, column: str, k: float = 1.5):\n    q1 = df[column].quantile(0.25)\n    q3 = df[column].quantile(0.75)\n    iqr = q3 - q1\n    return (df[column] < (q1 - k * iqr)) | (df[column] > (q3 + k * iqr))`,
    tags: ['outliers', 'qaqc', 'reusable'],
    created_at: '2026-12-22T00:00:00Z'
  },
  {
    id: 'ufn-effort-normalize',
    name: 'normalize_by_effort_hours',
    language: 'python',
    signature: 'normalize_by_effort_hours(counts, effort_hours)',
    description: 'Computes effort-normalized observation rate with zero-division protection.',
    code: `def normalize_by_effort_hours(counts, effort_hours):\n    safe_effort = effort_hours.clip(lower=1e-6)\n    return counts / safe_effort`,
    tags: ['synthesis', 'effort', 'metrics'],
    created_at: '2026-12-22T00:00:00Z'
  }
];

function loadPersistedExploreDrafts(): ExploreNotebookDraft[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(EXPLORE_DRAFTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as ExploreNotebookDraft[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let exploreDraftSaveTimer: ReturnType<typeof setTimeout> | null = null;

function savePersistedExploreDrafts(drafts: ExploreNotebookDraft[], immediate = false): void {
  if (typeof localStorage === 'undefined') return;
  const persistNow = () => {
    try {
      if (scanObjectForSecrets(drafts).length > 0) return;
      localStorage.setItem(EXPLORE_DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
    } catch {
      // ignore quota errors
    }
  };
  if (immediate) {
    if (exploreDraftSaveTimer) clearTimeout(exploreDraftSaveTimer);
    persistNow();
    return;
  }
  if (exploreDraftSaveTimer) clearTimeout(exploreDraftSaveTimer);
  exploreDraftSaveTimer = setTimeout(persistNow, 350);
}

function loadPersistedUserFunctions(): SavedUserFunction[] {
  if (typeof localStorage === 'undefined') return DEFAULT_SEEDED_USER_FUNCTIONS;
  try {
    const raw = localStorage.getItem(USER_FUNCTIONS_STORAGE_KEY);
    if (!raw) return DEFAULT_SEEDED_USER_FUNCTIONS;
    const parsed = JSON.parse(raw) as SavedUserFunction[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_SEEDED_USER_FUNCTIONS;
  } catch {
    return DEFAULT_SEEDED_USER_FUNCTIONS;
  }
}

function savePersistedUserFunctions(fns: SavedUserFunction[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (scanObjectForSecrets(fns).length > 0) return;
    localStorage.setItem(USER_FUNCTIONS_STORAGE_KEY, JSON.stringify(fns));
  } catch {
    // ignore quota errors
  }
}

function loadPersistedUserSettings(): Partial<UserSettingsConfig> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(USER_SETTINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<UserSettingsConfig>;
    if (parsed && parsed.settingsType === 'mixtape-user-settings') {
      return parsed;
    }
    return {};
  } catch {
    return {};
  }
}

function savePersistedUserSettings(settings: UserSettingsConfig): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (scanForRawCredentialsOnly(settings).length > 0) return;
    localStorage.setItem(USER_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

function buildDefaultUserSpecs(defaultRepoSlug: string): UserSpecifications {
  return {
    analystName: 'Local Researcher',
    analystCode: 'RESEARCHER',
    organizationCode: 'OPEN_SCI',
    defaultSharingCode: 'ORG_INTERNAL',
    githubRepos: [
      {
        id: 'repo-default',
        slug: defaultRepoSlug,
        label: 'Primary Workflow Repository',
        isDefault: true
      }
    ],
    cloudAndDb: {
      localDataDir: './datasets',
      localScratchDir: './user-workspace/scratch',
      cloudProvider: 'none',
      authMethod: 'none',
      gcpProjectId: '',
      defaultBucketUri: '',
      autoclassMaxClips: 6,
      maxPreviewRows: 100,
      bridgeUrl: 'http://127.0.0.1:8765',
      dbEnabled: false,
      dbHost: '',
      dbPort: 5432,
      dbName: '',
      dbUser: '',
      dbSchemas: ['public'],
      recommendedEffort: '',
      erdUrl: '',
      dbAccessMode: 'readonly'
    }
  };
}

function createEmptyMix(schemaRef: string, schemaVersion: string): WorkflowDefinition {
  const now = new Date().toISOString();
  return {
    id: `my-mix-${Date.now().toString(36)}`,
    name: 'Untitled Scientific Mix',
    version: '1.0.0',
    lifecycle: 'Local Draft',
    composable: true,
    description: 'Draft FAIR workflow assembled in MixTape Studio.',
    author: 'Local Researcher',
    created_at: now,
    updated_at: now,
    schema_ref: schemaRef,
    schema_version: schemaVersion,
    tags: [],
    nodes: [],
    edges: [],
    schema_mappings: []
  };
}

function buildDeploySessionFromWorkflow(
  workflow: WorkflowDefinition,
  catalog: CatalogComponent[],
  projectName?: string,
  initialDatasetUri?: string
): DeployRunSession {
  const catMap = new Map(catalog.map((c) => [c.id, c]));
  const ordered = computeTopologicalOrder(workflow);
  const now = new Date().toISOString();
  const steps: Record<string, DeployStepState> = {};

  const sharingCodes = ordered.map(({ node }) => catMap.get(node.component_id)?.default_sharing_code);
  const effectiveSharingCode = propagateSharingCode(sharingCodes);

  for (const { stageIndex, node } of ordered) {
    const comp = catMap.get(node.component_id);
    const isEntry = stageIndex === 0;
    steps[node.node_id] = {
      nodeId: node.node_id,
      componentId: node.component_id,
      stepTitle: node.label_override || comp?.short_name || node.component_id,
      poc: node.assigned_poc || 'Lead Analyst',
      status: isEntry ? 'awaiting_pre_accept' : 'locked_upstream',
      sharingCode: comp?.default_sharing_code ?? effectiveSharingCode,
      availableAt: isEntry ? now : null,
      preRunAcceptedAt: null,
      preRunAcceptedBy: null,
      activeAt: null,
      completedAt: null,
      postRunAcceptedAt: null,
      postRunAcceptedBy: null,
      expectedNextStart: new Date(Date.now() + stageIndex * 4 * 3600 * 1000).toISOString(),
      delayNotes: '',
      outputLocationUri: node.intermediary_storage?.target_uri || `./outputs/${node.node_id}`,
      runReceipt: null,
      qaqcReport: null,
      versionDriftWarning: null,
      warnings: [],
      offlineRun: false
    };
  }

  return {
    runId: `run-${Date.now().toString(36)}`,
    projectName: projectName || `${workflow.name} — Run`,
    workflowId: workflow.id,
    workflowName: workflow.name,
    initialDatasetUri:
      initialDatasetUri || workflow.schema_mappings[0]?.dataset_variable || './datasets/primary_input',
    startedAt: now,
    updatedAt: now,
    effectiveSharingCode,
    steps
  };
}

export interface MixStoreState {
  appMode: AppMode;
  profiles: Record<string, ProfilePack>;
  activeProfileId: string;
  config: MixtapeConfig;
  categories: CategoryConfig[];
  themesRegistry: ThemesRegistry;
  activeThemeId: string;
  activeDiscipline: DisciplineId;
  colorScheme: ColorScheme;
  workingEnvironment: WorkingEnvironment;
  defaultGithubRepo: string;
  userSpecs: UserSpecifications;
  userSpecsWizardOpen: boolean;
  cloudBridgeHealth: CloudBridgeHealthStatus | null;
  customThemes: ThemeDefinition[];
  categoryOverridesByProfile: Record<string, CategoryConfig[]>;
  extensionsPolicy: ExtensionsPolicy;
  extensions: ExtensionManifest[];
  schemas: SchemaDefinition[];
  activeSchemaRef: string;
  activeSchemaVersion: string;
  savedSchemaMaps: SavedSchemaMap[];
  catalog: CatalogComponent[];
  workflows: WorkflowDefinition[];
  sampleManifests: SampleManifest[];
  wishlist: WishlistItem[];
  myMix: WorkflowDefinition;
  recentMix: WorkflowDefinition | null;
  edgeValidations: Record<string, EdgeValidationResult>;
  pendingQaqcPrompt: { nodeId: string; stepName: string; qaqcIds: string[] } | null;

  // UI & Tabs
  leftNavMode: LeftNavMode;
  selectedCategory: string;
  catalogSearch: string;
  catalogStatusFilter: 'ALL' | ComponentStatus;
  activeSettingsSection: SettingsSectionId;
  studioTabs: StudioTab[];
  activeTabId: string;
  selectedCanvasNodeId: string | null;
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  hasSavedSnapshot: boolean;
  sharedUrlNotice: string | null;

  // Modals & Full-Screen
  tourOpen: boolean;
  tourScope: AppMode;
  fullScreenMode: 'none' | 'center' | 'explore-preview';
  themeModalOpen: boolean;
  exportModalOpen: boolean;
  addWizardOpen: boolean;
  editingComponent: CatalogComponent | null;
  extensionWizardOpen: boolean;

  // Deploy Mode
  playTabs: PlayStudioTab[];
  activePlayTabId: string;
  deployWorkflow: WorkflowDefinition | null;
  deploySession: DeployRunSession | null;
  selectedDeployNodeId: string | null;

  // History & Dirty Guard
  pastMixes: WorkflowDefinition[];
  futureMixes: WorkflowDefinition[];
  isDirty: boolean;

  // Manager Mode
  manageTabs: ManageStudioTab[];
  activeManageTabId: string;
  storageAdapterMode: 'static_local' | 'postgres_api';
  storageAdapterNotice: string | null;
  managerProjects: ManagerProject[];
  selectedProjectId: string | null;
  automationRules: AutomationRulesConfig;
  automationEvents: AutomationEvent[];
  managerQuery: string;

  // Explore Mode (R&D Workbench)
  exploreOpenTabIds: string[];
  activeExploreTabId: string;
  exploreTemplates: ExploreStarterTemplate[];
  exploreRules: ExploreReviewRule[];
  exploreRuleOverrides: Record<string, ExploreRuleOverride>;
  exploreDrafts: ExploreNotebookDraft[];
  activeExploreDraftId: string | null;
  userFunctions: SavedUserFunction[];
  exploreSessionDownloads: ExploreSessionDownload[];

  // Actions
  initializeFromEnvironment: () => Promise<void>;
  setAppMode: (mode: AppMode) => void;
  switchProfile: (profileId: string) => void;
  setThemeAndDiscipline: (themeId: string, discipline?: DisciplineId) => void;
  setColorScheme: (scheme: ColorScheme) => void;
  toggleColorScheme: () => void;
  setWorkingEnvironment: (env: WorkingEnvironment) => void;
  setDefaultGithubRepo: (repo: string) => void;
  setUserSpecsWizardOpen: (open: boolean) => void;
  updateUserSpecs: (
    nextSpecs: UserSpecifications,
    optionalDbPasswordForBridge?: string
  ) => Promise<{ syncedToDisk: boolean; error?: string }>;
  refreshCloudBridgeHealth: () => Promise<CloudBridgeHealthStatus>;
  setLeftNavMode: (mode: LeftNavMode) => void;
  selectCatalogCategory: (category: string) => void;
  setCatalogSearch: (query: string) => void;
  setCatalogStatusFilter: (status: 'ALL' | ComponentStatus) => void;
  openSettingsInStudio: (section: SettingsSectionId) => void;
  exportUserSettings: () => UserSettingsConfig;
  resetUserSettingsToDefaults: () => void;
  clearLocalDraftCache: () => void;
  upsertCustomTheme: (theme: ThemeDefinition) => void;
  setExtensionsPolicy: (policy: ExtensionsPolicy) => void;
  setActiveSchema: (schemaRef: string, schemaVersion: string) => void;
  forkMixToSchemaVersion: (targetSchemaRef: string, targetSchemaVersion: string) => void;
  updateCategories: (categories: CategoryConfig[]) => void;
  undoMix: () => void;
  redoMix: () => void;

  // Tabs & Navigation
  openTab: (tab: StudioTab) => void;
  closeTab: (tabId: string) => void;
  setActiveTab: (tabId: string) => void;
  setLeftCollapsed: (collapsed: boolean) => void;
  setRightCollapsed: (collapsed: boolean) => void;
  setSelectedCanvasNodeId: (nodeId: string | null) => void;

  // Modals & Full-Screen
  setTourOpen: (open: boolean) => void;
  launchTour: (scope?: AppMode) => void;
  setFullScreenMode: (mode: 'none' | 'center' | 'explore-preview') => void;
  openCenterFullScreenInNewPage: (targetMode?: AppMode, queryExtras?: Record<string, string>) => void;
  openExploreSandboxPreviewWindow: (draftId: string) => void;
  openPlayTab: (tab: PlayStudioTab) => void;
  closePlayTab: (tabId: string) => void;
  setActivePlayTab: (tabId: string) => void;
  openManageTab: (tab: ManageStudioTab) => void;
  closeManageTab: (tabId: string) => void;
  setActiveManageTab: (tabId: string) => void;
  openExploreDraftTab: (draftId: string) => void;
  closeExploreTab: (tabId: string) => void;
  setActiveExploreTab: (tabId: string) => void;
  setThemeModalOpen: (open: boolean) => void;
  setExportModalOpen: (open: boolean) => void;
  openAddComponentWizard: (baseComp?: CatalogComponent | null) => void;
  closeAddComponentWizard: () => void;
  setExtensionWizardOpen: (open: boolean) => void;

  // Catalog, Sub-Mix & Canvas Actions
  addComponentToMix: (componentId: string) => void;
  nestSubMixIntoMix: (subMixId: string) => void;
  loadWorkflowIntoMix: (workflow: WorkflowDefinition) => void;
  clearMyMix: () => void;
  dismissQaqcPrompt: () => void;
  acceptQaqcPrompt: (qaqcIds: string[]) => void;
  updateMixMetadata: (patch: Partial<Pick<WorkflowDefinition, 'name' | 'version' | 'description' | 'author'>>) => void;
  updateNodePosition: (nodeId: string, position: { x: number; y: number }) => void;
  updateNodeDetails: (
    nodeId: string,
    patch: Partial<Pick<WorkflowNode, 'label_override' | 'notes' | 'assigned_poc'>>
  ) => void;
  bindPortDatasetInline: (nodeId: string, portName: string, datasetUri: string) => void;
  updateNodeIntermediaryStorage: (nodeId: string, storage: IntermediaryStorageSpec) => void;
  removeNodeFromMix: (nodeId: string) => void;
  connectMixPorts: (edge: Omit<WorkflowEdge, 'id'>) => void;
  reconnectMixEdge: (oldEdgeId: string, newEdge: Omit<WorkflowEdge, 'id'>) => void;
  removeEdgeFromMix: (edgeId: string) => void;
  runAutoLayout: () => void;
  upsertSchemaMapping: (mapping: SchemaMapping) => void;
  saveNamedSchemaMap: (name: string) => void;
  applySavedSchemaMap: (mapId: string) => void;
  saveCurrentMixToLibrary: () => void;

  // Add/Edit Component & Extension Registration
  registerLocalComponent: (comp: CatalogComponent, originalComp?: CatalogComponent | null) => {
    ok: boolean;
    error?: string;
  };
  registerLocalExtension: (ext: ExtensionManifest) => void;
  upvoteWishlist: (id: string) => void;
  addWishlistItem: (item: Omit<WishlistItem, 'id' | 'created_at' | 'upvotes' | 'github_issue_label'>) => void;

  // Workspace Persistence & Universal Importer
  saveWorkspaceSnapshot: () => WorkspaceBundle;
  loadLastWorkspaceSnapshot: () => boolean;
  importUniversalJsonOrYaml: (rawContent: string) => { importedKind?: string; error?: string };

  // Deploy Mode Actions
  startDeployForWorkflow: (workflow: WorkflowDefinition, projectName?: string, datasetUri?: string) => void;
  setSelectedDeployNodeId: (nodeId: string | null) => void;
  acceptPreRunGate: (nodeId: string, analystName: string) => void;
  runStepWithExtension: (
    nodeId: string,
    analystName: string,
    options?: { sandboxDemoSimulation?: boolean }
  ) => Promise<{ kitFiles?: { filename: string; content: string }[]; requiresExternalReceipt?: boolean }>;
  runIsolatedWorkerTableValidation: (
    nodeId: string,
    rawTableText: string,
    fileName: string,
    byteSize: number,
    sha256Hex: string | undefined,
    analystName: string
  ) => Promise<{ ok: boolean; error?: string }>;
  attachExternalRunReceipt: (
    nodeId: string,
    rawReceiptJson: string,
    outputUri: string,
    offlineRun: boolean
  ) => { ok: boolean; error?: string };
  triggerManualStepQaqc: (nodeId: string, passed: boolean, notes: string) => void;
  acceptPostRunAndFinalizeStep: (nodeId: string, analystName: string) => void;

  // Studio Manager Actions
  setStorageAdapterMode: (mode: 'static_local' | 'postgres_api') => Promise<void>;
  setSelectedProjectId: (projectId: string | null) => void;
  createRepeatableProjectFromTemplate: (
    workflowId: string,
    projectName: string,
    swappedDatasetUri: string,
    ownerPoc: string
  ) => Promise<void>;
  updateSubTaskDetails: (
    projectId: string,
    subTaskId: string,
    patch: {
      poc?: string;
      permission?: ManagerPermissionLevel;
      delay_notes?: string;
      status?: 'queued' | 'available' | 'in_progress' | 'review_gate' | 'done' | 'blocked';
    }
  ) => Promise<void>;
  updateProjectGithubTarget: (
    projectId: string,
    patch: {
      targetGithubRepo?: string;
      githubRootIssueNumber?: string;
      linkedGithubIssueUrl?: string;
    }
  ) => Promise<void>;
  updateAutomationRules: (patch: Partial<AutomationRulesConfig>) => void;
  setManagerQuery: (query: string) => void;

  // Explore Mode Actions
  setActiveExploreDraftId: (id: string | null) => void;
  createExploreDraft: (params: {
    name: string;
    author: string;
    dateInitiated: string;
    description: string;
    kind: ExploreArtifactKind;
    executionMode: ExploreExecutionMode;
    sharingCode: SharingCode;
    suggestedCategory: string;
    targetGithubRepo?: string;
    linkedGithubIssue?: string;
    pairWithManageBoard?: boolean;
  }) => ExploreNotebookDraft;
  forkExploreItem: (
    source: ExploreStarterTemplate | ExploreNotebookDraft,
    newName: string,
    author: string
  ) => ExploreNotebookDraft;
  updateActiveExploreDraft: (
    patch: Partial<
      Pick<
        ExploreNotebookDraft,
        | 'name'
        | 'title'
        | 'author'
        | 'description'
        | 'execution_mode'
        | 'sharing_code'
        | 'suggested_category'
        | 'target_github_repo'
        | 'linked_github_issue'
        | 'code_content'
        | 'quarto_frontmatter'
      >
    >
  ) => void;
  deleteExploreDraft: (draftId: string) => void;
  saveExploreSnapshot: (label?: string) => void;
  restoreExploreSnapshot: (snapshotId: string) => void;
  bindExploreDatasetPreview: (preview: ExploreDatasetPreview | null) => void;
  triggerExploreHumanCheckpoint: (stepName: string, flaggedCount: number, reason: string) => void;
  resolveExploreHumanCheckpoint: (decisionNote: string) => void;
  saveUserFunction: (fn: Omit<SavedUserFunction, 'id' | 'created_at'>) => void;
  deleteUserFunction: (id: string) => void;
  updateExploreRuleOverride: (ruleId: string, override: ExploreRuleOverride) => void;
  recordExploreDownload: (
    filename: string,
    mimeType: string,
    content: string,
    kindLabel: string
  ) => void;
}

const initialProfiles = discoverProfiles();
const initialThemes = getThemesRegistry();
const initialExtensions = getExtensionsRegistry().extensions;
const initialSchemas = getAllSchemas();
const defaultProfileId = initialProfiles['template-starter']
  ? 'template-starter'
  : Object.keys(initialProfiles)[0];
const defaultPack = initialProfiles[defaultProfileId];
const defaultSchemaRef = defaultPack.config.defaults.schemaRef;
const defaultSchemaVersion = defaultPack.config.defaults.schemaVersion;

function getAdapter(mode: 'static_local' | 'postgres_api', apiUrl: string | null): StudioStorageAdapter {
  return mode === 'postgres_api'
    ? new PostgresEnterpriseAdapter(apiUrl)
    : new StaticLocalStorageAdapter();
}

const persistedSettings = loadPersistedUserSettings();
const mergedInitialThemes: ThemesRegistry = {
  ...initialThemes,
  themes: [
    ...(persistedSettings.customThemes ?? []),
    ...initialThemes.themes.filter(
      (t) => !(persistedSettings.customThemes ?? []).some((ct) => ct.id === t.id)
    )
  ]
};

function buildUserSettingsSnapshot(s: MixStoreState): UserSettingsConfig {
  return {
    settingsType: 'mixtape-user-settings',
    version: '2.0.0',
    updatedAt: new Date().toISOString(),
    activeThemeId: s.activeThemeId,
    activeDiscipline: s.activeDiscipline,
    colorScheme: s.colorScheme,
    workingEnvironment: s.workingEnvironment,
    defaultGithubRepo: s.defaultGithubRepo,
    customThemes: s.customThemes,
    categoryOverridesByProfile: s.categoryOverridesByProfile,
    exploreRuleOverrides: s.exploreRuleOverrides,
    userSpecs: s.userSpecs
  };
}

const initialDefaultRepoSlug =
  persistedSettings.defaultGithubRepo ||
  `${defaultPack.config.repository.owner}/${defaultPack.config.repository.repo}`;
const fallbackUserSpecs = buildDefaultUserSpecs(initialDefaultRepoSlug);
const hydratedUserSpecs: UserSpecifications = persistedSettings.userSpecs
  ? {
      ...fallbackUserSpecs,
      ...persistedSettings.userSpecs,
      githubRepos:
        Array.isArray(persistedSettings.userSpecs.githubRepos) &&
        persistedSettings.userSpecs.githubRepos.length > 0
          ? persistedSettings.userSpecs.githubRepos
          : fallbackUserSpecs.githubRepos,
      cloudAndDb: {
        ...fallbackUserSpecs.cloudAndDb,
        ...(persistedSettings.userSpecs.cloudAndDb ?? {})
      }
    }
  : fallbackUserSpecs;

export const useMixStore = create<MixStoreState>((set, get) => ({
  appMode: 'build',
  profiles: initialProfiles,
  activeProfileId: defaultProfileId,
  config: defaultPack.config,
  categories: [
    ...(persistedSettings.categoryOverridesByProfile?.[defaultProfileId] ??
      defaultPack.config.categories)
  ].sort((a, b) => a.order - b.order),
  themesRegistry: mergedInitialThemes,
  activeThemeId:
    persistedSettings.activeThemeId || defaultPack.config.defaultThemeId || 'risograph-reef',
  activeDiscipline:
    persistedSettings.activeDiscipline || defaultPack.config.defaultDiscipline || 'acoustics',
  colorScheme: persistedSettings.colorScheme || 'day',
  workingEnvironment:
    persistedSettings.workingEnvironment ||
    (defaultPack.config.templateSandboxMode ? 'sandbox' : 'local'),
  defaultGithubRepo: initialDefaultRepoSlug,
  userSpecs: hydratedUserSpecs,
  userSpecsWizardOpen: false,
  cloudBridgeHealth: null,
  customThemes: persistedSettings.customThemes ?? [],
  categoryOverridesByProfile: persistedSettings.categoryOverridesByProfile ?? {},
  extensionsPolicy: defaultPack.config.extensionsPolicy || 'vetted_registry',
  extensions: initialExtensions,
  schemas: initialSchemas,
  activeSchemaRef: defaultSchemaRef,
  activeSchemaVersion: defaultSchemaVersion,
  savedSchemaMaps: [],
  catalog: defaultPack.catalog,
  workflows: defaultPack.workflows,
  sampleManifests: defaultPack.sampleManifests,
  wishlist: defaultPack.config.wishlistSeedItems ?? [],
  myMix: createEmptyMix(defaultSchemaRef, defaultSchemaVersion),
  recentMix: null,
  edgeValidations: {},
  pendingQaqcPrompt: null,

  leftNavMode: 'components',
  selectedCategory: 'ALL',
  catalogSearch: '',
  catalogStatusFilter: 'ALL',
  activeSettingsSection: 'profiles',
  studioTabs: [{ id: 'tab-home', kind: 'home', title: 'Mix Home', badge: 'Home' }],
  activeTabId: 'tab-home',
  selectedCanvasNodeId: null,
  leftCollapsed: false,
  rightCollapsed: false,
  hasSavedSnapshot:
    typeof localStorage !== 'undefined' && Boolean(localStorage.getItem(WORKSPACE_STORAGE_KEY)),
  sharedUrlNotice: null,

  tourOpen: false,
  tourScope: 'build',
  fullScreenMode: 'none',
  themeModalOpen: false,
  exportModalOpen: false,
  addWizardOpen: false,
  editingComponent: null,
  extensionWizardOpen: false,

  playTabs: [
    { id: 'play-home', kind: 'home', title: 'Play Home', badge: 'Home' },
    { id: 'play-runner', kind: 'runner', title: 'Workflow Runner', badge: 'Run' }
  ],
  activePlayTabId: 'play-home',
  deployWorkflow: defaultPack.workflows[0] ?? null,
  deploySession: defaultPack.workflows[0]
    ? buildDeploySessionFromWorkflow(defaultPack.workflows[0], defaultPack.catalog)
    : null,
  selectedDeployNodeId: defaultPack.workflows[0]?.nodes[0]?.node_id ?? null,

  pastMixes: [],
  futureMixes: [],
  isDirty: false,

  manageTabs: [
    { id: 'mgr-home', kind: 'home', title: 'Manage Home', badge: 'Home' },
    { id: 'mgr-friction', kind: 'friction', title: 'Timestamps & Friction', badge: 'Table' },
    { id: 'mgr-board', kind: 'board', title: 'Kanban Board', badge: 'Board' },
    { id: 'mgr-github', kind: 'github', title: 'GitHub 1:1 Issues', badge: 'Git' }
  ],
  activeManageTabId: 'mgr-home',
  storageAdapterMode: 'static_local',
  storageAdapterNotice: null,
  managerProjects: [],
  selectedProjectId: null,
  automationRules: {
    alertOnFinishOrError: true,
    autoRunQaqcOnStepFinish: true,
    autoAssignNextPocWithPriorQaqc: true
  },
  automationEvents: [],
  managerQuery: '',

  exploreOpenTabIds: ['explore-home'],
  activeExploreTabId: 'explore-home',
  exploreTemplates: defaultPack.exploreTemplates ?? [],
  exploreRules: getExploreReviewRules().rules,
  exploreRuleOverrides: persistedSettings.exploreRuleOverrides ?? {},
  exploreDrafts: loadPersistedExploreDrafts(),
  activeExploreDraftId: null,
  userFunctions: loadPersistedUserFunctions(),
  exploreSessionDownloads: [],

  initializeFromEnvironment: async () => {
    const state = get();
    const themeObj =
      state.themesRegistry.themes.find((t) => t.id === state.activeThemeId) ??
      state.themesRegistry.themes[0];
    applyThemeToDom(themeObj, state.activeDiscipline, state.colorScheme);

    // Check URL query parameters (?profile=... & ?loadUrl=...)
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const urlProfile = params.get('profile');
      if (urlProfile && state.profiles[urlProfile]) {
        get().switchProfile(urlProfile);
      }

      // Restore saved workspace & all open Center Panel tabs if opening a full-screen child page (or reloading with ?tab=...)
      const fsParam = params.get('fullscreen');
      const hasTabContext = Boolean(params.get('tab') || params.get('draftId'));
      if (fsParam === 'center' || fsParam === 'explore-preview' || hasTabContext) {
        get().loadLastWorkspaceSnapshot();
        const handoff = loadFullScreenHandoff();
        const latestDrafts = loadPersistedExploreDrafts();
        if (handoff) {
          const validStudioTabs =
            Array.isArray(handoff.studioTabs) && handoff.studioTabs.length > 0
              ? handoff.studioTabs
              : get().studioTabs;
          const validExploreTabs =
            Array.isArray(handoff.exploreOpenTabIds) && handoff.exploreOpenTabIds.length > 0
              ? Array.from(
                  new Set([
                    'explore-home',
                    ...handoff.exploreOpenTabIds.filter(
                      (id) => id === 'explore-home' || latestDrafts.some((d) => d.id === id)
                    )
                  ])
                )
              : get().exploreOpenTabIds;
          const validPlayTabs =
            Array.isArray(handoff.playTabs) && handoff.playTabs.length > 0
              ? handoff.playTabs
              : get().playTabs;
          const validManageTabs =
            Array.isArray(handoff.manageTabs) && handoff.manageTabs.length > 0
              ? handoff.manageTabs
              : get().manageTabs;

          set({
            exploreDrafts: latestDrafts,
            studioTabs: validStudioTabs,
            activeTabId: validStudioTabs.some((t) => t.id === handoff.activeTabId)
              ? handoff.activeTabId
              : validStudioTabs[0].id,
            selectedCategory: handoff.selectedCategory ?? get().selectedCategory,
            catalogSearch: handoff.catalogSearch ?? '',
            catalogStatusFilter: handoff.catalogStatusFilter ?? 'ALL',
            activeSettingsSection: handoff.activeSettingsSection ?? get().activeSettingsSection,
            selectedCanvasNodeId: handoff.selectedCanvasNodeId ?? null,
            exploreOpenTabIds: validExploreTabs,
            activeExploreTabId: validExploreTabs.includes(handoff.activeExploreTabId)
              ? handoff.activeExploreTabId
              : 'explore-home',
            activeExploreDraftId:
              handoff.activeExploreDraftId &&
              latestDrafts.some((d) => d.id === handoff.activeExploreDraftId)
                ? handoff.activeExploreDraftId
                : null,
            playTabs: validPlayTabs,
            activePlayTabId: validPlayTabs.some((t) => t.id === handoff.activePlayTabId)
              ? handoff.activePlayTabId
              : validPlayTabs[0].id,
            deployWorkflow: handoff.deployWorkflow ?? get().deployWorkflow,
            deploySession: handoff.deploySession ?? get().deploySession,
            selectedDeployNodeId: handoff.selectedDeployNodeId ?? get().selectedDeployNodeId,
            extensionsPolicy: handoff.extensionsPolicy ?? get().extensionsPolicy,
            manageTabs: validManageTabs,
            activeManageTabId: validManageTabs.some((t) => t.id === handoff.activeManageTabId)
              ? handoff.activeManageTabId
              : validManageTabs[0].id,
            selectedProjectId: handoff.selectedProjectId ?? get().selectedProjectId,
            managerQuery: handoff.managerQuery ?? '',
            automationRules: handoff.automationRules ?? get().automationRules,
            automationEvents: handoff.automationEvents ?? get().automationEvents
          });
        }
        if (fsParam === 'center' || fsParam === 'explore-preview') {
          set({ fullScreenMode: fsParam });
        }
      }

      const urlMode = params.get('mode') as AppMode | null;
      if (urlMode && ['explore', 'build', 'deploy', 'manager'].includes(urlMode)) {
        set({ appMode: urlMode, tourScope: urlMode });
      }

      const draftIdParam = params.get('draftId');
      if (draftIdParam) {
        const latestDrafts = loadPersistedExploreDrafts();
        const foundDraft = latestDrafts.find((d) => d.id === draftIdParam);
        if (foundDraft) {
          set({
            exploreDrafts: latestDrafts,
            activeExploreDraftId: foundDraft.id,
            exploreOpenTabIds: Array.from(
              new Set([...get().exploreOpenTabIds, 'explore-home', foundDraft.id])
            ),
            activeExploreTabId: foundDraft.id
          });
        }
      }

      const tabParam = params.get('tab');
      if (tabParam) {
        const effectiveMode = urlMode ?? get().appMode;
        if (effectiveMode === 'explore') {
          const latestDrafts = get().exploreDrafts;
          const validTab =
            tabParam === 'explore-home' || latestDrafts.some((d) => d.id === tabParam);
          if (validTab) {
            set({
              exploreOpenTabIds: Array.from(new Set([...get().exploreOpenTabIds, tabParam])),
              activeExploreTabId: tabParam,
              activeExploreDraftId: tabParam === 'explore-home' ? null : tabParam
            });
          }
        } else if (effectiveMode === 'deploy') {
          const curPlayTabs = get().playTabs;
          if (!curPlayTabs.some((t) => t.id === tabParam)) {
            if (tabParam === 'play-runner') {
              get().openPlayTab({
                id: 'play-runner',
                kind: 'runner',
                title: 'Workflow Runner',
                badge: 'Run'
              });
            } else if (tabParam.startsWith('play-step-')) {
              const nodeId = tabParam.replace(/^play-step-/, '');
              const stTitle =
                get().deploySession?.steps[nodeId]?.stepTitle || nodeId || 'Step Focus';
              get().openPlayTab({
                id: tabParam,
                kind: 'step-focus',
                title: stTitle,
                badge: 'Step',
                nodeId
              });
            }
          } else {
            set({ activePlayTabId: tabParam });
          }
        } else if (effectiveMode === 'manager') {
          const curMgrTabs = get().manageTabs;
          if (!curMgrTabs.some((t) => t.id === tabParam)) {
            const fallbackMgrMap: Record<string, ManageStudioTab> = {
              'mgr-friction': {
                id: 'mgr-friction',
                kind: 'friction',
                title: 'Timestamps & Friction',
                badge: 'Table'
              },
              'mgr-board': {
                id: 'mgr-board',
                kind: 'board',
                title: 'Kanban Board',
                badge: 'Board'
              },
              'mgr-github': {
                id: 'mgr-github',
                kind: 'github',
                title: 'GitHub 1:1 Issues',
                badge: 'Git'
              }
            };
            if (fallbackMgrMap[tabParam]) {
              get().openManageTab(fallbackMgrMap[tabParam]);
            }
          } else {
            set({ activeManageTabId: tabParam });
          }
        } else {
          // Mix (build) Studio tabs — ensure cold-linked built-in or component tabs open cleanly
          const curTabs = get().studioTabs;
          if (curTabs.some((t) => t.id === tabParam)) {
            set({ activeTabId: tabParam });
          } else if (tabParam === 'tab-canvas') {
            get().openTab({ id: 'tab-canvas', kind: 'canvas', title: 'Workflow Canvas', badge: 'Mix' });
          } else if (tabParam === 'tab-mapper') {
            get().openTab({
              id: 'tab-mapper',
              kind: 'schema-mapper',
              title: 'Schema Mapper',
              badge: 'Map'
            });
          } else if (tabParam === 'tab-audit') {
            get().openTab({
              id: 'tab-audit',
              kind: 'audit-dryrun',
              title: 'Audit & Dry-Run',
              badge: 'Audit'
            });
          } else if (tabParam === 'tab-catalog-grid') {
            const cat = get().selectedCategory;
            get().openTab({
              id: 'tab-catalog-grid',
              kind: 'catalog-grid',
              title: cat === 'ALL' ? 'All Track Components' : cat,
              badge: 'Lib',
              categoryFilter: cat
            });
          } else if (tabParam === 'tab-settings') {
            get().openSettingsInStudio(get().activeSettingsSection);
          } else if (tabParam.startsWith('comp-')) {
            const compId = tabParam.replace(/^comp-/, '');
            const foundComp = get().catalog.find((c) => c.id === compId);
            if (foundComp) {
              get().openTab({
                id: tabParam,
                kind: 'component-detail',
                title: foundComp.short_name,
                badge: 'Lib',
                componentId: foundComp.id
              });
            }
          }
        }
      }

      // Check recent mix in localStorage for active profile
      const activeProf = get().activeProfileId;
      const savedRecent = localStorage.getItem(`${RECENT_MIX_KEY_PREFIX}${activeProf}`);
      if (savedRecent) {
        try {
          set({ recentMix: JSON.parse(savedRecent) as WorkflowDefinition });
        } catch {
          // ignore
        }
      }

      const loadUrl = params.get('loadUrl');
      if (loadUrl) {
        const allowlist = get().config.allowlistDomains ?? [];
        const res = await fetchSharedWorkflowFromUrl(loadUrl, allowlist);
        if (res.workflow) {
          get().loadWorkflowIntoMix(res.workflow);
          set({
            sharedUrlNotice: `Loaded read-only shared workflow "${res.workflow.name}" from URL.`
          });
        } else if (res.error) {
          set({ sharedUrlNotice: `URL Load Guard: ${res.error}` });
        }
      }
    }

    // Load or seed Studio Manager projects from Storage Adapter
    const adapter = getAdapter(
      get().storageAdapterMode,
      get().config.storageAdapter?.enterpriseApiBaseUrl ?? null
    );
    let loadedProjects = await adapter.loadProjects();
    if (loadedProjects.length === 0 && get().workflows.length > 0) {
      const featured = get().workflows[0];
      const seeded = buildProjectFromWorkflowTemplate(featured, get().catalog, {
        projectName: `${featured.name} — Pilot Survey`,
        initialDatasetUri:
          featured.schema_mappings[0]?.dataset_variable || './datasets/survey_batch_01/*',
        ownerPoc: 'Project Science Lead',
        issueBaseNumber: 410
      });
      loadedProjects = [seeded];
      await adapter.saveProjects(loadedProjects);
    }
    const currentSelectedProj = get().selectedProjectId;
    const validSelectedProj =
      loadedProjects.find((p) => p.id === currentSelectedProj)?.id ??
      loadedProjects[0]?.id ??
      null;
    set({
      managerProjects: loadedProjects,
      selectedProjectId: validSelectedProj
    });

    // When running locally on localhost/127.0.0.1, silently probe local cloud/DB companion bridge
    if (
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
    ) {
      void get().refreshCloudBridgeHealth();
    }
  },

  setAppMode: (mode) => {
    const state = get();
    if (mode === 'deploy' && state.myMix.nodes.length > 0 && state.deployWorkflow?.id !== state.myMix.id) {
      state.startDeployForWorkflow(state.myMix);
    }
    set({ appMode: mode });
  },

  switchProfile: (profileId) => {
    const pack = get().profiles[profileId];
    if (!pack) return;
    const themeId = pack.config.defaultThemeId || 'risograph-reef';
    const discipline = pack.config.defaultDiscipline || 'acoustics';
    const themeObj =
      get().themesRegistry.themes.find((t) => t.id === themeId) ?? get().themesRegistry.themes[0];
    applyThemeToDom(themeObj, discipline, get().colorScheme);

    let recent: WorkflowDefinition | null = null;
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(`${RECENT_MIX_KEY_PREFIX}${profileId}`);
      if (raw) {
        try {
          recent = JSON.parse(raw) as WorkflowDefinition;
        } catch {
          recent = null;
        }
      }
    }

    const schemaRef = pack.config.defaults.schemaRef;
    const schemaVersion = pack.config.defaults.schemaVersion;
    const firstWf = pack.workflows[0] ?? null;
    const customCats = get().categoryOverridesByProfile[profileId];

    set({
      activeProfileId: profileId,
      config: pack.config,
      categories: [...(customCats ?? pack.config.categories)].sort((a, b) => a.order - b.order),
      activeThemeId: themeId,
      activeDiscipline: discipline,
      extensionsPolicy: pack.config.extensionsPolicy || 'vetted_registry',
      activeSchemaRef: schemaRef,
      activeSchemaVersion: schemaVersion,
      catalog: pack.catalog,
      workflows: pack.workflows,
      sampleManifests: pack.sampleManifests,
      exploreTemplates: pack.exploreTemplates ?? [],
      myMix: createEmptyMix(schemaRef, schemaVersion),
      recentMix: recent,
      edgeValidations: {},
      pendingQaqcPrompt: null,
      selectedCategory: 'ALL',
      studioTabs: [{ id: 'tab-home', kind: 'home', title: 'Mix Home', badge: 'Home' }],
      activeTabId: 'tab-home',
      deployWorkflow: firstWf,
      deploySession: firstWf ? buildDeploySessionFromWorkflow(firstWf, pack.catalog) : null,
      selectedDeployNodeId: firstWf?.nodes[0]?.node_id ?? null
    });
  },

  setThemeAndDiscipline: (themeId, discipline) => {
    const state = get();
    const nextDiscipline = discipline ?? state.activeDiscipline;
    const themeObj =
      state.themesRegistry.themes.find((t) => t.id === themeId) ?? state.themesRegistry.themes[0];
    applyThemeToDom(themeObj, nextDiscipline, state.colorScheme);
    set({ activeThemeId: themeObj.id, activeDiscipline: nextDiscipline });
    savePersistedUserSettings(buildUserSettingsSnapshot(get()));
  },

  setColorScheme: (scheme) => {
    const state = get();
    const themeObj =
      state.themesRegistry.themes.find((t) => t.id === state.activeThemeId) ??
      state.themesRegistry.themes[0];
    applyThemeToDom(themeObj, state.activeDiscipline, scheme);
    set({ colorScheme: scheme });
    savePersistedUserSettings(buildUserSettingsSnapshot(get()));
  },

  toggleColorScheme: () => {
    const next: ColorScheme = get().colorScheme === 'day' ? 'night' : 'day';
    get().setColorScheme(next);
  },

  setWorkingEnvironment: (env) => {
    const policy: ExtensionsPolicy =
      env === 'local' ? 'local_handoff_only' : get().config.extensionsPolicy || 'vetted_registry';
    set({ workingEnvironment: env, extensionsPolicy: policy });
    savePersistedUserSettings(buildUserSettingsSnapshot(get()));
  },

  setDefaultGithubRepo: (repo) => {
    const clean = repo.trim();
    const curSpecs = get().userSpecs;
    const hasSlug = curSpecs.githubRepos.some((r) => r.slug.toLowerCase() === clean.toLowerCase());
    const nextRepos = hasSlug
      ? curSpecs.githubRepos.map((r) => ({
          ...r,
          isDefault: r.slug.toLowerCase() === clean.toLowerCase()
        }))
      : [
          {
            id: `repo-${Date.now().toString(36)}`,
            slug: clean,
            label: 'Default Project Repo',
            isDefault: true
          },
          ...curSpecs.githubRepos.map((r) => ({ ...r, isDefault: false }))
        ];
    set({
      defaultGithubRepo: clean,
      userSpecs: { ...curSpecs, githubRepos: nextRepos }
    });
    savePersistedUserSettings(buildUserSettingsSnapshot(get()));
  },

  setUserSpecsWizardOpen: (open) => set({ userSpecsWizardOpen: open }),

  updateUserSpecs: async (nextSpecs, optionalDbPasswordForBridge) => {
    const credHits = scanForRawCredentialsOnly(nextSpecs);
    if (credHits.length > 0) {
      return { syncedToDisk: false, error: credHits[0] };
    }
    const defaultRepoEntry =
      nextSpecs.githubRepos.find((r) => r.isDefault) ?? nextSpecs.githubRepos[0];
    const nextDefaultRepo = defaultRepoEntry?.slug?.trim() || get().defaultGithubRepo;

    set({
      userSpecs: nextSpecs,
      defaultGithubRepo: nextDefaultRepo
    });
    savePersistedUserSettings(buildUserSettingsSnapshot(get()));

    const syncRes = await syncUserSpecsToLocalBridge(
      nextSpecs.cloudAndDb.bridgeUrl,
      nextSpecs,
      optionalDbPasswordForBridge
    );
    if (syncRes.ok) {
      await get().refreshCloudBridgeHealth();
    }
    return { syncedToDisk: syncRes.ok, error: syncRes.error };
  },

  refreshCloudBridgeHealth: async () => {
    const bridgeUrl = get().userSpecs.cloudAndDb.bridgeUrl;
    const { status, diskUserSpecs } = await checkLocalCloudBridgeHealth(bridgeUrl);
    if (diskUserSpecs && typeof diskUserSpecs === 'object') {
      const cur = get().userSpecs;
      // Hydrate from .user-config/user-specifications.json if user hasn't customized in browser yet
      const isFreshBrowserSpecs = !cur.cloudAndDb.dbHost && Boolean(diskUserSpecs.cloudAndDb?.dbHost);
      if (isFreshBrowserSpecs) {
        const merged: UserSpecifications = {
          ...cur,
          ...diskUserSpecs,
          githubRepos:
            Array.isArray(diskUserSpecs.githubRepos) && diskUserSpecs.githubRepos.length > 0
              ? diskUserSpecs.githubRepos
              : cur.githubRepos,
          cloudAndDb: {
            ...cur.cloudAndDb,
            ...(diskUserSpecs.cloudAndDb ?? {})
          }
        };
        const defRepo = merged.githubRepos.find((r) => r.isDefault)?.slug || get().defaultGithubRepo;
        set({ userSpecs: merged, defaultGithubRepo: defRepo });
        savePersistedUserSettings(buildUserSettingsSnapshot(get()));
      }
    }
    set({ cloudBridgeHealth: status });
    return status;
  },

  setLeftNavMode: (mode) => set({ leftNavMode: mode }),

  selectCatalogCategory: (category) => {
    set({ selectedCategory: category, leftNavMode: 'components' });
    const title = category === 'ALL' ? 'All Track Components' : category;
    const existing = get().studioTabs.find((t) => t.id === 'tab-catalog-grid');
    if (existing) {
      set({
        studioTabs: get().studioTabs.map((t) =>
          t.id === 'tab-catalog-grid' ? { ...t, title, categoryFilter: category } : t
        ),
        activeTabId: 'tab-catalog-grid'
      });
      persistFullScreenHandoff(get());
    } else {
      get().openTab({
        id: 'tab-catalog-grid',
        kind: 'catalog-grid',
        title,
        badge: 'Lib',
        categoryFilter: category
      });
    }
  },

  setCatalogSearch: (query) => set({ catalogSearch: query }),

  setCatalogStatusFilter: (status) => set({ catalogStatusFilter: status }),

  openSettingsInStudio: (section) => {
    set({ appMode: 'build', activeSettingsSection: section });
    const sectionTitles: Record<SettingsSectionId, string> = {
      profiles: 'Settings · Profiles',
      personalize: 'Settings · Personalize',
      environment: 'Settings · Environment',
      export: 'Settings · Export',
      extensions: 'Settings · Extensions',
      schemas: 'Settings · Schemas',
      'storage-github': 'Settings · Storage & GitHub',
      hygiene: 'Settings · Workspace Hygiene'
    };
    const existing = get().studioTabs.find((t) => t.id === 'tab-settings');
    if (existing) {
      set({
        studioTabs: get().studioTabs.map((t) =>
          t.id === 'tab-settings'
            ? { ...t, title: sectionTitles[section], settingsSection: section }
            : t
        ),
        activeTabId: 'tab-settings'
      });
      persistFullScreenHandoff(get());
    } else {
      get().openTab({
        id: 'tab-settings',
        kind: 'settings',
        title: sectionTitles[section],
        badge: 'Cfg',
        settingsSection: section
      });
    }
  },

  exportUserSettings: () => buildUserSettingsSnapshot(get()),

  resetUserSettingsToDefaults: () => {
    const state = get();
    const pack = state.profiles[state.activeProfileId];
    const defaultThemeId = pack.config.defaultThemeId || 'risograph-reef';
    const defaultDisc = pack.config.defaultDiscipline || 'acoustics';
    const themeObj =
      initialThemes.themes.find((t) => t.id === defaultThemeId) ?? initialThemes.themes[0];
    applyThemeToDom(themeObj, defaultDisc, 'day');
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(USER_SETTINGS_STORAGE_KEY);
    }
    set({
      themesRegistry: initialThemes,
      customThemes: [],
      categoryOverridesByProfile: {},
      categories: [...pack.config.categories].sort((a, b) => a.order - b.order),
      activeThemeId: defaultThemeId,
      activeDiscipline: defaultDisc,
      colorScheme: 'day',
      workingEnvironment: pack.config.templateSandboxMode ? 'sandbox' : 'local',
      defaultGithubRepo: `${pack.config.repository.owner}/${pack.config.repository.repo}`
    });
  },

  clearLocalDraftCache: () => {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(WORKSPACE_STORAGE_KEY);
      localStorage.removeItem(FULLSCREEN_HANDOFF_KEY);
      localStorage.removeItem(EXPLORE_DRAFTS_STORAGE_KEY);
      for (const pid of Object.keys(get().profiles)) {
        localStorage.removeItem(`${RECENT_MIX_KEY_PREFIX}${pid}`);
      }
    }
    set({
      hasSavedSnapshot: false,
      recentMix: null,
      exploreDrafts: [],
      activeExploreDraftId: null
    });
  },

  upsertCustomTheme: (theme) => {
    const state = get();
    const nextCustom = [theme, ...state.customThemes.filter((t) => t.id !== theme.id)];
    const nextThemes = [
      theme,
      ...state.themesRegistry.themes.filter((t) => t.id !== theme.id)
    ];
    applyThemeToDom(theme, state.activeDiscipline, state.colorScheme);
    set({
      customThemes: nextCustom,
      themesRegistry: { ...state.themesRegistry, themes: nextThemes },
      activeThemeId: theme.id
    });
    savePersistedUserSettings(buildUserSettingsSnapshot(get()));
  },

  undoMix: () => {
    const state = get();
    if (state.pastMixes.length === 0) return;
    const previous = state.pastMixes[state.pastMixes.length - 1];
    const remainingPast = state.pastMixes.slice(0, -1);
    const activeSchema = state.schemas.find(
      (s) => s.schema_ref === previous.schema_ref && s.schema_version === previous.schema_version
    );
    set({
      myMix: previous,
      pastMixes: remainingPast,
      futureMixes: [JSON.parse(JSON.stringify(state.myMix)), ...state.futureMixes].slice(0, MAX_UNDO_STEPS),
      edgeValidations: validateAllEdges(previous, state.catalog, activeSchema),
      isDirty: true
    });
  },

  redoMix: () => {
    const state = get();
    if (state.futureMixes.length === 0) return;
    const [next, ...restFuture] = state.futureMixes;
    const activeSchema = state.schemas.find(
      (s) => s.schema_ref === next.schema_ref && s.schema_version === next.schema_version
    );
    set({
      myMix: next,
      pastMixes: pushHistory(state.pastMixes, state.myMix),
      futureMixes: restFuture,
      edgeValidations: validateAllEdges(next, state.catalog, activeSchema),
      isDirty: true
    });
  },

  setExtensionsPolicy: (policy) => set({ extensionsPolicy: policy }),

  setActiveSchema: (schemaRef, schemaVersion) => {
    const state = get();
    const activeSchema = state.schemas.find(
      (s) => s.schema_ref === schemaRef && s.schema_version === schemaVersion
    );
    const updatedMix: WorkflowDefinition = {
      ...state.myMix,
      schema_ref: schemaRef,
      schema_version: schemaVersion,
      updated_at: new Date().toISOString()
    };
    set({
      activeSchemaRef: schemaRef,
      activeSchemaVersion: schemaVersion,
      myMix: updatedMix,
      edgeValidations: validateAllEdges(updatedMix, state.catalog, activeSchema)
    });
  },

  forkMixToSchemaVersion: (targetSchemaRef, targetSchemaVersion) => {
    const state = get();
    const sourceSchema = state.schemas.find(
      (s) => s.schema_ref === state.activeSchemaRef && s.schema_version === state.activeSchemaVersion
    );
    const targetSchema = state.schemas.find(
      (s) => s.schema_ref === targetSchemaRef && s.schema_version === targetSchemaVersion
    );
    if (!sourceSchema || !targetSchema) return;

    // Preserve historical Mix in library before switching to the new forked Mix
    const archivedOriginal: WorkflowDefinition = JSON.parse(JSON.stringify(state.myMix));
    const forkedMix = forkWorkflowToSchemaVersion(state.myMix, sourceSchema, targetSchema);

    set({
      pastMixes: pushHistory(state.pastMixes, state.myMix),
      futureMixes: [],
      activeSchemaRef: targetSchema.schema_ref,
      activeSchemaVersion: targetSchema.schema_version,
      myMix: forkedMix,
      workflows: [
        forkedMix,
        ...(archivedOriginal.nodes.length > 0
          ? [archivedOriginal, ...state.workflows.filter((w) => w.id !== archivedOriginal.id && w.id !== forkedMix.id)]
          : state.workflows.filter((w) => w.id !== forkedMix.id))
      ],
      edgeValidations: validateAllEdges(forkedMix, state.catalog, targetSchema),
      isDirty: true
    });
  },

  updateCategories: (categories) => {
    const sorted = [...categories].sort((a, b) => a.order - b.order);
    const nextOverrides = {
      ...get().categoryOverridesByProfile,
      [get().activeProfileId]: sorted
    };
    set({ categories: sorted, categoryOverridesByProfile: nextOverrides });
    savePersistedUserSettings(buildUserSettingsSnapshot(get()));
  },

  openTab: (tab) => {
    const existing = get().studioTabs.find((t) => t.id === tab.id);
    if (existing) {
      set({ activeTabId: existing.id });
    } else {
      set({ studioTabs: [...get().studioTabs, tab], activeTabId: tab.id });
    }
    persistFullScreenHandoff(get());
  },

  closeTab: (tabId) => {
    if (tabId === 'tab-home') return;
    const remaining = get().studioTabs.filter((t) => t.id !== tabId);
    const nextActive =
      get().activeTabId === tabId ? remaining[remaining.length - 1]?.id ?? 'tab-home' : get().activeTabId;
    set({ studioTabs: remaining, activeTabId: nextActive });
    persistFullScreenHandoff(get());
  },

  setActiveTab: (tabId) => {
    set({ activeTabId: tabId });
    persistFullScreenHandoff(get());
  },
  setLeftCollapsed: (collapsed) => set({ leftCollapsed: collapsed }),
  setRightCollapsed: (collapsed) => set({ rightCollapsed: collapsed }),
  setSelectedCanvasNodeId: (nodeId) => set({ selectedCanvasNodeId: nodeId }),

  setTourOpen: (open) => set((s) => ({ tourOpen: open, tourScope: open ? s.tourScope : s.appMode })),

  launchTour: (scope) => {
    const resolved = scope ?? get().appMode;
    set({ appMode: resolved, tourScope: resolved, tourOpen: true });
  },

  setFullScreenMode: (mode) => set({ fullScreenMode: mode }),

  openCenterFullScreenInNewPage: (targetMode, queryExtras) => {
    const s = get();
    savePersistedExploreDrafts(s.exploreDrafts, true);
    s.saveWorkspaceSnapshot();
    persistFullScreenHandoff(get());
    if (typeof window === 'undefined') return;
    const mode = targetMode ?? s.appMode;
    const url = new URL(window.location.href);
    url.searchParams.set('fullscreen', 'center');
    url.searchParams.set('mode', mode);
    url.searchParams.set('profile', s.activeProfileId);
    if (mode === 'explore') {
      url.searchParams.set('tab', s.activeExploreTabId);
      if (s.activeExploreDraftId) {
        url.searchParams.set('draftId', s.activeExploreDraftId);
      } else {
        url.searchParams.delete('draftId');
      }
    } else if (mode === 'deploy') {
      url.searchParams.set('tab', s.activePlayTabId);
      url.searchParams.delete('draftId');
    } else if (mode === 'manager') {
      url.searchParams.set('tab', s.activeManageTabId);
      url.searchParams.delete('draftId');
    } else {
      url.searchParams.set('tab', s.activeTabId);
      url.searchParams.delete('draftId');
    }
    if (queryExtras) {
      for (const [k, v] of Object.entries(queryExtras)) {
        url.searchParams.set(k, v);
      }
    }
    window.open(url.toString(), '_blank', 'noopener');
  },

  openExploreSandboxPreviewWindow: (draftId) => {
    const s = get();
    savePersistedExploreDrafts(s.exploreDrafts, true);
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.set('fullscreen', 'explore-preview');
    url.searchParams.set('mode', 'explore');
    url.searchParams.set('draftId', draftId);
    window.open(
      url.toString(),
      'mixtape_explore_sandbox_preview',
      'width=920,height=720,resizable=yes,scrollbars=yes'
    );
  },

  openPlayTab: (tab) => {
    const exists = get().playTabs.find((t) => t.id === tab.id);
    if (exists) {
      set({ activePlayTabId: exists.id });
    } else {
      set({ playTabs: [...get().playTabs, tab], activePlayTabId: tab.id });
    }
    persistFullScreenHandoff(get());
  },

  closePlayTab: (tabId) => {
    if (tabId === 'play-home') return;
    const remaining = get().playTabs.filter((t) => t.id !== tabId);
    const nextActive =
      get().activePlayTabId === tabId
        ? remaining[remaining.length - 1]?.id ?? 'play-home'
        : get().activePlayTabId;
    set({ playTabs: remaining, activePlayTabId: nextActive });
    persistFullScreenHandoff(get());
  },

  setActivePlayTab: (tabId) => {
    set({ activePlayTabId: tabId });
    persistFullScreenHandoff(get());
  },

  openManageTab: (tab) => {
    const exists = get().manageTabs.find((t) => t.id === tab.id);
    if (exists) {
      set({ activeManageTabId: exists.id });
    } else {
      set({ manageTabs: [...get().manageTabs, tab], activeManageTabId: tab.id });
    }
    persistFullScreenHandoff(get());
  },

  closeManageTab: (tabId) => {
    if (tabId === 'mgr-home') return;
    const remaining = get().manageTabs.filter((t) => t.id !== tabId);
    const nextActive =
      get().activeManageTabId === tabId
        ? remaining[remaining.length - 1]?.id ?? 'mgr-home'
        : get().activeManageTabId;
    set({ manageTabs: remaining, activeManageTabId: nextActive });
    persistFullScreenHandoff(get());
  },

  setActiveManageTab: (tabId) => {
    set({ activeManageTabId: tabId });
    persistFullScreenHandoff(get());
  },

  openExploreDraftTab: (draftId) => {
    const nextIds = Array.from(new Set(['explore-home', ...get().exploreOpenTabIds, draftId]));
    set({
      exploreOpenTabIds: nextIds,
      activeExploreTabId: draftId,
      activeExploreDraftId: draftId
    });
    persistFullScreenHandoff(get());
  },

  closeExploreTab: (tabId) => {
    if (tabId === 'explore-home') return;
    const remaining = get().exploreOpenTabIds.filter((id) => id !== tabId);
    const nextActive =
      get().activeExploreTabId === tabId
        ? remaining[remaining.length - 1] ?? 'explore-home'
        : get().activeExploreTabId;
    set({
      exploreOpenTabIds: remaining,
      activeExploreTabId: nextActive,
      activeExploreDraftId: nextActive === 'explore-home' ? null : nextActive
    });
    persistFullScreenHandoff(get());
  },

  setActiveExploreTab: (tabId) => {
    set({
      activeExploreTabId: tabId,
      activeExploreDraftId: tabId === 'explore-home' ? null : tabId
    });
    persistFullScreenHandoff(get());
  },
  setThemeModalOpen: (open) => set({ themeModalOpen: open }),
  setExportModalOpen: (open) => set({ exportModalOpen: open }),
  openAddComponentWizard: (baseComp = null) =>
    set({ addWizardOpen: true, editingComponent: baseComp ?? null }),
  closeAddComponentWizard: () => set({ addWizardOpen: false, editingComponent: null }),
  setExtensionWizardOpen: (open) => set({ extensionWizardOpen: open }),

  addComponentToMix: (componentId) => {
    const state = get();
    const comp = state.catalog.find((c) => c.id === componentId);
    if (!comp) return;
    const activeSchema = state.schemas.find(
      (s) => s.schema_ref === state.activeSchemaRef && s.schema_version === state.activeSchemaVersion
    );

    const newNode: WorkflowNode = {
      node_id: `n-${comp.id.slice(0, 12)}-${Date.now().toString(36).slice(-4)}`,
      component_id: comp.id,
      position: { x: 80 + state.myMix.nodes.length * 300, y: 150 },
      label_override: comp.short_name,
      assigned_poc: 'Unassigned',
      intermediary_storage: {
        mode: 'temporary_file',
        target_uri: `./scratch/${comp.id}_out`,
        standardized_name: '',
        standardized_units: '',
        standardized_definition: ''
      }
    };

    const nextEdges = computePreliminaryAutoEdges(
      state.myMix.nodes,
      newNode,
      state.myMix.edges,
      state.catalog,
      activeSchema
    );
    const nextNodes = autoLayoutWorkflowNodes([...state.myMix.nodes, newNode], nextEdges);

    const updatedMix: WorkflowDefinition = {
      ...state.myMix,
      updated_at: new Date().toISOString(),
      nodes: nextNodes,
      edges: nextEdges
    };

    const presentIds = new Set(updatedMix.nodes.map((n) => n.component_id));
    const missingQaqc = (comp.linked_qaqc ?? []).filter(
      (qid) => !presentIds.has(qid) && state.catalog.some((c) => c.id === qid)
    );

    // Ensure Canvas tab is open
    get().openTab({ id: 'tab-canvas', kind: 'canvas', title: 'Workflow Canvas', badge: 'Mix' });

    set({
      pastMixes: pushHistory(state.pastMixes, state.myMix),
      futureMixes: [],
      isDirty: true,
      myMix: updatedMix,
      selectedCanvasNodeId: newNode.node_id,
      edgeValidations: validateAllEdges(updatedMix, state.catalog, activeSchema),
      pendingQaqcPrompt:
        missingQaqc.length > 0
          ? { nodeId: newNode.node_id, stepName: comp.short_name, qaqcIds: missingQaqc }
          : state.pendingQaqcPrompt
    });
  },

  nestSubMixIntoMix: (subMixId) => {
    const state = get();
    const subMix = state.workflows.find((w) => w.id === subMixId);
    if (!subMix) return;
    const activeSchema = state.schemas.find(
      (s) => s.schema_ref === state.activeSchemaRef && s.schema_version === state.activeSchemaVersion
    );
    const composed = composeSubMixIntoWorkflow(state.myMix, subMix, state.catalog, activeSchema);
    const laidOutNodes = autoLayoutWorkflowNodes(composed.nodes, composed.edges);
    const finalMix = { ...composed, nodes: laidOutNodes };

    get().openTab({ id: 'tab-canvas', kind: 'canvas', title: 'Workflow Canvas', badge: 'Mix' });
    set({
      pastMixes: pushHistory(state.pastMixes, state.myMix),
      futureMixes: [],
      isDirty: true,
      myMix: finalMix,
      edgeValidations: validateAllEdges(finalMix, state.catalog, activeSchema)
    });
  },

  loadWorkflowIntoMix: (workflow) => {
    const state = get();
    const activeSchema =
      state.schemas.find(
        (s) => s.schema_ref === workflow.schema_ref && s.schema_version === workflow.schema_version
      ) ??
      state.schemas.find(
        (s) => s.schema_ref === state.activeSchemaRef && s.schema_version === state.activeSchemaVersion
      );

    const cloned: WorkflowDefinition = JSON.parse(JSON.stringify(workflow));
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(`${RECENT_MIX_KEY_PREFIX}${state.activeProfileId}`, JSON.stringify(cloned));
      } catch {
        // ignore
      }
    }

    get().openTab({ id: 'tab-canvas', kind: 'canvas', title: 'Workflow Canvas', badge: 'Mix' });

    set({
      pastMixes: pushHistory(state.pastMixes, state.myMix),
      futureMixes: [],
      isDirty: false,
      myMix: cloned,
      recentMix: cloned,
      activeSchemaRef: cloned.schema_ref,
      activeSchemaVersion: cloned.schema_version,
      selectedCanvasNodeId: cloned.nodes[0]?.node_id ?? null,
      edgeValidations: validateAllEdges(cloned, state.catalog, activeSchema),
      pendingQaqcPrompt: null
    });
  },

  clearMyMix: () => {
    const state = get();
    set({
      myMix: createEmptyMix(state.activeSchemaRef, state.activeSchemaVersion),
      edgeValidations: {},
      selectedCanvasNodeId: null,
      pendingQaqcPrompt: null
    });
  },

  dismissQaqcPrompt: () => set({ pendingQaqcPrompt: null }),

  acceptQaqcPrompt: (qaqcIds) => {
    set({ pendingQaqcPrompt: null });
    for (const qid of qaqcIds) {
      get().addComponentToMix(qid);
    }
  },

  updateMixMetadata: (patch) => {
    set((state) => ({
      myMix: { ...state.myMix, ...patch, updated_at: new Date().toISOString() }
    }));
  },

  updateNodePosition: (nodeId, position) => {
    set((state) => ({
      myMix: {
        ...state.myMix,
        nodes: state.myMix.nodes.map((n) => (n.node_id === nodeId ? { ...n, position } : n))
      }
    }));
  },

  updateNodeDetails: (nodeId, patch) => {
    set((state) => ({
      myMix: {
        ...state.myMix,
        updated_at: new Date().toISOString(),
        nodes: state.myMix.nodes.map((n) => (n.node_id === nodeId ? { ...n, ...patch } : n))
      }
    }));
  },

  bindPortDatasetInline: (nodeId, portName, datasetUri) => {
    const state = get();
    const node = state.myMix.nodes.find((n) => n.node_id === nodeId);
    const comp = state.catalog.find((c) => c.id === node?.component_id);
    const inPort = comp?.inputs.find((p) => p.name === portName);

    const nextNodes = state.myMix.nodes.map((n) =>
      n.node_id === nodeId
        ? { ...n, port_bindings: { ...(n.port_bindings ?? {}), [portName]: datasetUri } }
        : n
    );

    let nextMappings = [...state.myMix.schema_mappings];
    if (inPort && datasetUri.trim()) {
      const idx = nextMappings.findIndex((m) => m.schema_path === inPort.schema_path);
      if (idx === -1) {
        // Populate global schema mapping only if not already bound by another step
        nextMappings.push({
          schema_path: inPort.schema_path,
          dataset_variable: datasetUri,
          notes: `Bound inline on ${node?.label_override || comp?.short_name}`
        });
      }
    }

    const activeSchema = state.schemas.find(
      (s) => s.schema_ref === state.activeSchemaRef && s.schema_version === state.activeSchemaVersion
    );
    const updatedMix = {
      ...state.myMix,
      nodes: nextNodes,
      schema_mappings: nextMappings,
      updated_at: new Date().toISOString()
    };

    set({
      myMix: updatedMix,
      edgeValidations: validateAllEdges(updatedMix, state.catalog, activeSchema)
    });
  },

  updateNodeIntermediaryStorage: (nodeId, storage) => {
    set((state) => ({
      myMix: {
        ...state.myMix,
        updated_at: new Date().toISOString(),
        nodes: state.myMix.nodes.map((n) =>
          n.node_id === nodeId ? { ...n, intermediary_storage: storage } : n
        )
      }
    }));
  },

  removeNodeFromMix: (nodeId) => {
    const state = get();
    const activeSchema = state.schemas.find(
      (s) => s.schema_ref === state.activeSchemaRef && s.schema_version === state.activeSchemaVersion
    );
    const updatedMix: WorkflowDefinition = {
      ...state.myMix,
      updated_at: new Date().toISOString(),
      nodes: state.myMix.nodes.filter((n) => n.node_id !== nodeId),
      edges: state.myMix.edges.filter((e) => e.source !== nodeId && e.target !== nodeId)
    };
    set({
      pastMixes: pushHistory(state.pastMixes, state.myMix),
      futureMixes: [],
      isDirty: true,
      myMix: updatedMix,
      selectedCanvasNodeId: state.selectedCanvasNodeId === nodeId ? null : state.selectedCanvasNodeId,
      edgeValidations: validateAllEdges(updatedMix, state.catalog, activeSchema)
    });
  },

  connectMixPorts: (edgeInput) => {
    const state = get();
    const activeSchema = state.schemas.find(
      (s) => s.schema_ref === state.activeSchemaRef && s.schema_version === state.activeSchemaVersion
    );
    const exists = state.myMix.edges.some(
      (e) =>
        e.source === edgeInput.source &&
        e.sourceHandle === edgeInput.sourceHandle &&
        e.target === edgeInput.target &&
        e.targetHandle === edgeInput.targetHandle
    );
    if (exists) return;

    const newEdge: WorkflowEdge = {
      ...edgeInput,
      id: `e-manual-${Date.now().toString(36)}`,
      manual_override: true
    };
    const updatedMix: WorkflowDefinition = {
      ...state.myMix,
      updated_at: new Date().toISOString(),
      edges: [...state.myMix.edges, newEdge]
    };
    set({
      pastMixes: pushHistory(state.pastMixes, state.myMix),
      futureMixes: [],
      isDirty: true,
      myMix: updatedMix,
      edgeValidations: validateAllEdges(updatedMix, state.catalog, activeSchema)
    });
  },

  reconnectMixEdge: (oldEdgeId, newEdgeInput) => {
    const state = get();
    const activeSchema = state.schemas.find(
      (s) => s.schema_ref === state.activeSchemaRef && s.schema_version === state.activeSchemaVersion
    );
    const updatedEdges = state.myMix.edges.map((e) =>
      e.id === oldEdgeId
        ? {
            ...e,
            source: newEdgeInput.source,
            sourceHandle: newEdgeInput.sourceHandle,
            target: newEdgeInput.target,
            targetHandle: newEdgeInput.targetHandle,
            manual_override: true
          }
        : e
    );
    const updatedMix: WorkflowDefinition = {
      ...state.myMix,
      updated_at: new Date().toISOString(),
      edges: updatedEdges
    };
    set({
      pastMixes: pushHistory(state.pastMixes, state.myMix),
      futureMixes: [],
      isDirty: true,
      myMix: updatedMix,
      edgeValidations: validateAllEdges(updatedMix, state.catalog, activeSchema)
    });
  },

  removeEdgeFromMix: (edgeId) => {
    const state = get();
    const activeSchema = state.schemas.find(
      (s) => s.schema_ref === state.activeSchemaRef && s.schema_version === state.activeSchemaVersion
    );
    const updatedMix: WorkflowDefinition = {
      ...state.myMix,
      updated_at: new Date().toISOString(),
      edges: state.myMix.edges.filter((e) => e.id !== edgeId)
    };
    set({
      pastMixes: pushHistory(state.pastMixes, state.myMix),
      futureMixes: [],
      isDirty: true,
      myMix: updatedMix,
      edgeValidations: validateAllEdges(updatedMix, state.catalog, activeSchema)
    });
  },

  runAutoLayout: () => {
    const state = get();
    const laidOut = autoLayoutWorkflowNodes(state.myMix.nodes, state.myMix.edges);
    set({
      myMix: { ...state.myMix, nodes: laidOut, updated_at: new Date().toISOString() }
    });
  },

  upsertSchemaMapping: (mapping) => {
    const state = get();
    const activeSchema = state.schemas.find(
      (s) => s.schema_ref === state.activeSchemaRef && s.schema_version === state.activeSchemaVersion
    );
    const idx = state.myMix.schema_mappings.findIndex((m) => m.schema_path === mapping.schema_path);
    const nextMappings = [...state.myMix.schema_mappings];
    if (idx >= 0) {
      nextMappings[idx] = mapping;
    } else {
      nextMappings.push(mapping);
    }
    const updatedMix = {
      ...state.myMix,
      schema_mappings: nextMappings,
      updated_at: new Date().toISOString()
    };
    set({
      isDirty: true,
      myMix: updatedMix,
      edgeValidations: validateAllEdges(updatedMix, state.catalog, activeSchema)
    });
  },

  saveNamedSchemaMap: (name) => {
    const state = get();
    if (!name.trim()) return;
    const entry: SavedSchemaMap = {
      id: `smap-${Date.now().toString(36)}`,
      name: name.trim(),
      schema_ref: state.activeSchemaRef,
      schema_version: state.activeSchemaVersion,
      mappings: JSON.parse(JSON.stringify(state.myMix.schema_mappings)),
      updated_at: new Date().toISOString()
    };
    set({
      savedSchemaMaps: [entry, ...state.savedSchemaMaps.filter((m) => m.name !== entry.name)]
    });
  },

  applySavedSchemaMap: (mapId) => {
    const state = get();
    const found = state.savedSchemaMaps.find((m) => m.id === mapId);
    if (!found) return;
    const activeSchema = state.schemas.find(
      (s) => s.schema_ref === found.schema_ref && s.schema_version === found.schema_version
    );
    const updatedMix: WorkflowDefinition = {
      ...state.myMix,
      schema_ref: found.schema_ref,
      schema_version: found.schema_version,
      schema_mappings: JSON.parse(JSON.stringify(found.mappings)),
      updated_at: new Date().toISOString()
    };
    set({
      activeSchemaRef: found.schema_ref,
      activeSchemaVersion: found.schema_version,
      myMix: updatedMix,
      edgeValidations: validateAllEdges(updatedMix, state.catalog, activeSchema),
      isDirty: true
    });
  },

  saveCurrentMixToLibrary: () => {
    const state = get();
    if (state.myMix.nodes.length === 0) return;
    const forkId = state.workflows.some((w) => w.id === state.myMix.id)
      ? `${state.myMix.id}-fork-${Date.now().toString(36).slice(-3)}`
      : state.myMix.id;
    const saved: WorkflowDefinition = {
      ...JSON.parse(JSON.stringify(state.myMix)),
      id: forkId,
      lifecycle: 'Local Draft',
      composable: true,
      updated_at: new Date().toISOString()
    };
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(`${RECENT_MIX_KEY_PREFIX}${state.activeProfileId}`, JSON.stringify(saved));
      } catch {
        // ignore
      }
    }
    set({
      isDirty: false,
      myMix: saved,
      recentMix: saved,
      workflows: [saved, ...state.workflows.filter((w) => w.id !== saved.id)]
    });
  },

  registerLocalComponent: (comp, originalComp = null) => {
    const state = get();
    const secretHits = scanObjectForSecrets(comp);
    if (secretHits.length > 0) {
      return {
        ok: false,
        error: `Blocked by Secret Hygiene Gate: ${secretHits[0]}`
      };
    }
    // Enforce immutable provenance rule: editing an existing component MUST change id/name OR increment version
    if (originalComp) {
      const sameIdAndVersion =
        comp.id.trim() === originalComp.id.trim() &&
        comp.version.trim() === originalComp.version.trim() &&
        comp.short_name.trim() === originalComp.short_name.trim();
      if (sameIdAndVersion) {
        return {
          ok: false,
          error:
            'Immutable Provenance Rule: Editing an existing component requires bumping semantic version (e.g., 1.0.0 -> 1.1.0) or assigning a new Component ID / Name.'
        };
      }
    }

    const collision = state.catalog.find(
      (existing) => existing.id === comp.id && existing.version === comp.version
    );
    if (collision) {
      return {
        ok: false,
        error: `Component "${comp.id}" at version "${comp.version}" already exists in Catalog. Increment version or rename ID.`
      };
    }

    set({
      catalog: [comp, ...state.catalog]
    });
    return { ok: true };
  },

  registerLocalExtension: (ext) => {
    set((state) => ({
      extensions: [ext, ...state.extensions.filter((e) => e.id !== ext.id)]
    }));
  },

  upvoteWishlist: (id) => {
    set((state) => ({
      wishlist: state.wishlist.map((w) => (w.id === id ? { ...w, upvotes: w.upvotes + 1 } : w))
    }));
  },

  addWishlistItem: (item) => {
    const newItem: WishlistItem = {
      ...item,
      id: `wish-${Date.now().toString(36)}`,
      created_at: new Date().toISOString().slice(0, 10),
      upvotes: 1,
      github_issue_label: 'wishlist'
    };
    set((state) => ({ wishlist: [newItem, ...state.wishlist] }));
  },

  saveWorkspaceSnapshot: () => {
    const s = get();
    const bundle: WorkspaceBundle = {
      bundleType: 'mixtape-workspace-bundle',
      version: '2.0.0',
      savedAt: new Date().toISOString(),
      activeProfileId: s.activeProfileId,
      activeThemeId: s.activeThemeId,
      activeDiscipline: s.activeDiscipline,
      config: s.config,
      categories: s.categories,
      activeSchemaRef: s.activeSchemaRef,
      activeSchemaVersion: s.activeSchemaVersion,
      schemas: s.schemas,
      savedSchemaMaps: s.savedSchemaMaps,
      catalog: s.catalog,
      communityWorkflows: s.workflows,
      myMix: s.myMix,
      wishlist: s.wishlist,
      managerProjects: s.managerProjects,
      studioTabs: s.studioTabs,
      activeTabId: s.activeTabId
    };
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(bundle));
      } catch {
        // ignore
      }
    }
    set({ hasSavedSnapshot: true });
    return bundle;
  },

  loadLastWorkspaceSnapshot: () => {
    if (typeof localStorage === 'undefined') return false;
    const raw = localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (!raw) return false;
    try {
      const b = JSON.parse(raw) as WorkspaceBundle;
      if (b.bundleType !== 'mixtape-workspace-bundle') return false;
      if (scanObjectForSecrets(b).length > 0) return false;

      // Pin security policy fields strictly to compiled repo profile (never allow bundle escalation)
      const targetProfId = get().profiles[b.activeProfileId]
        ? b.activeProfileId
        : get().activeProfileId;
      const trustedProfileConfig = get().profiles[targetProfId].config;
      const safeMergedConfig: MixtapeConfig = {
        ...b.config,
        templateSandboxMode: trustedProfileConfig.templateSandboxMode,
        extensionsPolicy: trustedProfileConfig.extensionsPolicy,
        allowlistDomains: trustedProfileConfig.allowlistDomains,
        storageAdapter: trustedProfileConfig.storageAdapter
      };

      const themeObj =
        get().themesRegistry.themes.find((t) => t.id === b.activeThemeId) ??
        get().themesRegistry.themes[0];
      applyThemeToDom(themeObj, b.activeDiscipline || 'acoustics', get().colorScheme);
      const activeSchema = b.schemas.find(
        (sc) => sc.schema_ref === b.activeSchemaRef && sc.schema_version === b.activeSchemaVersion
      );
      set({
        activeProfileId: targetProfId,
        activeThemeId: b.activeThemeId,
        activeDiscipline: b.activeDiscipline,
        config: safeMergedConfig,
        categories: b.categories,
        activeSchemaRef: b.activeSchemaRef,
        activeSchemaVersion: b.activeSchemaVersion,
        schemas: b.schemas,
        savedSchemaMaps: b.savedSchemaMaps ?? [],
        catalog: b.catalog,
        workflows: b.communityWorkflows,
        myMix: b.myMix,
        wishlist: b.wishlist,
        managerProjects: b.managerProjects ?? get().managerProjects,
        studioTabs:
          Array.isArray(b.studioTabs) && b.studioTabs.length > 0 ? b.studioTabs : get().studioTabs,
        activeTabId:
          b.activeTabId &&
          Array.isArray(b.studioTabs) &&
          b.studioTabs.some((t) => t.id === b.activeTabId)
            ? b.activeTabId
            : get().activeTabId,
        edgeValidations: validateAllEdges(b.myMix, b.catalog, activeSchema),
        isDirty: false
      });
      return true;
    } catch {
      return false;
    }
  },

  importUniversalJsonOrYaml: (rawContent) => {
    try {
      const trimmed = rawContent.trim();
      if (!trimmed) return { error: 'Empty input.' };

      const parsed = (
        trimmed.startsWith('{') || trimmed.startsWith('[')
          ? JSON.parse(trimmed)
          : YAML.parse(trimmed)
      ) as Record<string, unknown>;

      if (!parsed || typeof parsed !== 'object') {
        return { error: 'Document must parse to a JSON or YAML object.' };
      }

      const secretHits = scanObjectForSecrets(parsed);
      if (secretHits.length > 0) {
        return { error: `Blocked by Secret Scanner: ${secretHits[0]}` };
      }

      // 0. Isolated User Settings (.user-config/mixtape-user-settings.json or .yaml)
      if (parsed.settingsType === 'mixtape-user-settings') {
        const us = parsed as unknown as UserSettingsConfig;
        const custom = Array.isArray(us.customThemes) ? us.customThemes : [];
        const mergedThemes = [
          ...custom,
          ...initialThemes.themes.filter((t) => !custom.some((ct) => ct.id === t.id))
        ];
        const nextScheme: ColorScheme = us.colorScheme === 'night' ? 'night' : 'day';
        const nextThemeId = us.activeThemeId || get().activeThemeId;
        const nextDisc = us.activeDiscipline || get().activeDiscipline;
        const themeObj =
          mergedThemes.find((t) => t.id === nextThemeId) ?? mergedThemes[0];
        applyThemeToDom(themeObj, nextDisc, nextScheme);

        const overrides = us.categoryOverridesByProfile ?? get().categoryOverridesByProfile;
        const profCats =
          overrides[get().activeProfileId] ?? get().profiles[get().activeProfileId].config.categories;

        set({
          customThemes: custom,
          themesRegistry: { ...get().themesRegistry, themes: mergedThemes },
          activeThemeId: themeObj.id,
          activeDiscipline: nextDisc,
          colorScheme: nextScheme,
          workingEnvironment: us.workingEnvironment || get().workingEnvironment,
          defaultGithubRepo: us.defaultGithubRepo || get().defaultGithubRepo,
          categoryOverridesByProfile: overrides,
          categories: [...profCats].sort((a, b) => a.order - b.order)
        });
        savePersistedUserSettings(buildUserSettingsSnapshot(get()));
        return { importedKind: 'Personal User Settings (Isolated from Global Repo Config)' };
      }

      // 1. Workspace Bundle
      if (parsed.bundleType === 'mixtape-workspace-bundle') {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(parsed));
        }
        const ok = get().loadLastWorkspaceSnapshot();
        return ok
          ? { importedKind: 'Workspace Bundle (Security Policies Pinned)' }
          : { error: 'Failed to load workspace bundle.' };
      }
      // 2. Workflow / Mix
      if (Array.isArray(parsed.nodes) && Array.isArray(parsed.edges) && parsed.schema_ref) {
        get().loadWorkflowIntoMix(parsed as unknown as WorkflowDefinition);
        return { importedKind: 'Workflow Mix' };
      }
      // 3. Catalog Component
      if (parsed.short_name && Array.isArray(parsed.inputs) && Array.isArray(parsed.outputs)) {
        const res = get().registerLocalComponent(parsed as unknown as CatalogComponent);
        if (!res.ok) return { error: res.error };
        return { importedKind: 'Catalog Component' };
      }
      // 4. Schema Definition
      if (Array.isArray(parsed.fields) && Array.isArray(parsed.namespaces) && parsed.schema_ref) {
        const schema = parsed as unknown as SchemaDefinition;
        set((s) => ({
          schemas: [
            schema,
            ...s.schemas.filter(
              (x) => !(x.schema_ref === schema.schema_ref && x.schema_version === schema.schema_version)
            )
          ]
        }));
        return { importedKind: `Dataset Schema (${schema.schema_ref}@${schema.schema_version})` };
      }
      // 5. Saved Schema Map
      if (Array.isArray(parsed.mappings) && parsed.schema_ref && parsed.name) {
        const smap = parsed as unknown as SavedSchemaMap;
        set((s) => ({
          savedSchemaMaps: [smap, ...s.savedSchemaMaps.filter((m) => m.id !== smap.id)]
        }));
        return { importedKind: `Saved Schema Map (${smap.name})` };
      }
      // 6. Extension Manifest
      if (parsed.adapter_kind && parsed.trust_tier && parsed.max_sharing_code) {
        const ext = parsed as unknown as ExtensionManifest;
        if (ext.adapter_kind === 'linked_service') {
          const allowed = (get().config.allowlistDomains ?? []).map((d) => d.toLowerCase());
          if (!ext.service_domain || !allowed.includes(ext.service_domain.toLowerCase())) {
            return {
              error: `Extension service_domain "${ext.service_domain}" is not in allowlistDomains.`
            };
          }
        }
        get().registerLocalExtension(ext);
        return { importedKind: `Extension Manifest (${ext.name})` };
      }
      // 7. Theme Definition
      if (parsed.colors && parsed.grainStyle && parsed.progressStyle && parsed.id) {
        get().upsertCustomTheme(parsed as unknown as ThemeDefinition);
        return { importedKind: `Custom Theme (${String(parsed.name || parsed.id)})` };
      }
      // 8. Saved Functions Library Bundle (/user-workspace/functions/)
      if (
        parsed.bundleType === 'mixtape-user-functions-bundle' &&
        Array.isArray(parsed.functions)
      ) {
        const incoming = parsed.functions as SavedUserFunction[];
        const merged = [
          ...incoming,
          ...get().userFunctions.filter((uf) => !incoming.some((inc) => inc.id === uf.id))
        ];
        savePersistedUserFunctions(merged);
        set({ userFunctions: merged });
        return { importedKind: `Saved Functions Bundle (${incoming.length} function(s))` };
      }
      // 9. Graduated Explore Track Bundle
      if (parsed.bundleType === 'mixtape-graduated-track-bundle' && parsed.component) {
        const res = get().registerLocalComponent(parsed.component as CatalogComponent);
        if (!res.ok) return { error: res.error };
        return { importedKind: 'Graduated Explore Track Bundle' };
      }

      return {
        error:
          'Unrecognized MixTape JSON/YAML structure (supported: Workspace Bundle, Workflow, Component, Schema, Schema Map, Extension, Saved Functions, or Theme).'
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Failed to parse JSON/YAML.' };
    }
  },

  // ================== DEPLOY MODE (PLAY) ==================
  startDeployForWorkflow: (workflow, projectName, datasetUri) => {
    const state = get();
    const session = buildDeploySessionFromWorkflow(workflow, state.catalog, projectName, datasetUri);
    set({
      deployWorkflow: workflow,
      deploySession: session,
      selectedDeployNodeId: workflow.nodes[0]?.node_id ?? null
    });
  },

  setSelectedDeployNodeId: (nodeId) => set({ selectedDeployNodeId: nodeId }),

  acceptPreRunGate: (nodeId, analystName) => {
    const state = get();
    if (!state.deploySession) return;
    const step = state.deploySession.steps[nodeId];
    if (!step) return;
    const now = new Date().toISOString();

    const updatedStep: DeployStepState = {
      ...step,
      preRunAcceptedAt: now,
      preRunAcceptedBy: analystName || 'Analyst',
      status: 'ready_to_run'
    };

    set({
      deploySession: {
        ...state.deploySession,
        updatedAt: now,
        steps: { ...state.deploySession.steps, [nodeId]: updatedStep }
      }
    });
  },

  runStepWithExtension: async (nodeId, analystName, options) => {
    const state = get();
    if (!state.deploySession || !state.deployWorkflow) return {};
    const step = state.deploySession.steps[nodeId];
    // Enforce mandatory Pre-Run Human-in-the-Loop Accept Gate
    if (!step || !step.preRunAcceptedAt) return {};

    // Never allow synthetic demo simulation when templateSandboxMode is false
    const allowSandboxSim = Boolean(
      options?.sandboxDemoSimulation && state.config.templateSandboxMode
    );

    const node = state.deployWorkflow.nodes.find((n) => n.node_id === nodeId);
    const comp = state.catalog.find((c) => c.id === step.componentId);
    if (!node || !comp) return {};

    const nowStart = new Date().toISOString();
    set({
      deploySession: {
        ...state.deploySession,
        steps: {
          ...state.deploySession.steps,
          [nodeId]: { ...step, status: 'running', activeAt: nowStart }
        }
      }
    });

    const ext =
      state.extensions.find((e) => e.id === comp.extension_id) ?? {
        id: 'ext-generic-handoff',
        name: 'Standard Local Handoff Kit',
        version: '1.0.0',
        adapter_kind: 'handoff_kit' as const,
        trust_tier: 'community-static' as const,
        max_sharing_code: 'NOAA_INTERNAL' as const,
        schema_ref: comp.schema_ref,
        schema_version: comp.schema_version,
        service_domain: null,
        warns_on_cloud_archive_batch: false,
        qaqc_hook: 'pointblank',
        description: 'Local handoff kit.',
        config_template_filename: 'settings.yaml',
        config_template_content: '# Default settings\n',
        cli_snippet: 'echo "Run local step"',
        sop_checklist: ['Verify inputs and upload run-receipt.json']
      };

    const adapter = getExtensionAdapter(ext.adapter_kind);
    const outcome = await adapter.execute({
      workflowId: state.deployWorkflow.id,
      node,
      component: comp,
      extension: ext,
      policy: state.extensionsPolicy,
      allowlistDomains: state.config.allowlistDomains ?? [],
      activeSharingCode: state.deploySession.effectiveSharingCode,
      analystName,
      outputUri: step.outputLocationUri,
      sandboxDemoSimulation: allowSandboxSim
    });

    const warnings = [...step.warnings];
    if (outcome.degradedReason && !warnings.includes(outcome.degradedReason)) {
      warnings.push(outcome.degradedReason);
    }
    if (outcome.archiveWarning && !warnings.includes(outcome.archiveWarning)) {
      warnings.push(outcome.archiveWarning);
    }
    if (outcome.requiresExternalReceipt) {
      const msg =
        'Handoff Run Kit prepared. Run externally on your workstation and attach run-receipt.json below (no synthetic pass emitted).';
      if (!warnings.includes(msg)) warnings.push(msg);
    }

    const autoQaqc = state.automationRules.autoRunQaqcOnStepFinish ? outcome.qaqcReport : null;

    const updatedStep: DeployStepState = {
      ...get().deploySession!.steps[nodeId],
      status: outcome.requiresExternalReceipt
        ? 'ready_to_run'
        : 'awaiting_qaqc_or_post_accept',
      runReceipt: outcome.receipt,
      qaqcReport: autoQaqc,
      warnings
    };

    const nextEvents = [...get().automationEvents];
    if (state.automationRules.autoRunQaqcOnStepFinish && autoQaqc) {
      nextEvents.unshift({
        id: `evt-${Date.now().toString(36)}-qaqc`,
        timestamp: new Date().toISOString(),
        rule: 'autoRunQaqcOnStepFinish',
        projectId: state.selectedProjectId || 'deploy',
        message: `Auto-ran ${autoQaqc.framework} on "${step.stepTitle}" (${autoQaqc.checks_passed}/${autoQaqc.checks_total} passed).`,
        severity: autoQaqc.passed ? 'success' : 'warning'
      });
    }

    set({
      deploySession: {
        ...get().deploySession!,
        updatedAt: new Date().toISOString(),
        steps: { ...get().deploySession!.steps, [nodeId]: updatedStep }
      },
      automationEvents: nextEvents
    });

    return {
      kitFiles: outcome.kitFiles,
      requiresExternalReceipt: outcome.requiresExternalReceipt
    };
  },

  runIsolatedWorkerTableValidation: async (
    nodeId,
    rawTableText,
    fileName,
    byteSize,
    sha256Hex,
    analystName
  ) => {
    const state = get();
    if (!state.deploySession || !state.deployWorkflow) {
      return { ok: false, error: 'No active deploy session.' };
    }
    const step = state.deploySession.steps[nodeId];
    if (!step || !step.preRunAcceptedAt) {
      return { ok: false, error: 'Accept Gate 1 before running tabular validation.' };
    }
    const comp = state.catalog.find((c) => c.id === step.componentId);
    if (!comp) return { ok: false, error: 'Component specification not found.' };
    const ext = state.extensions.find((e) => e.id === comp.extension_id);

    const res = await evaluateTabularTextInIsolatedWorker({
      rawTableText,
      fileName,
      byteSize,
      sha256Hex,
      workflowId: state.deployWorkflow.id,
      nodeId,
      component: comp,
      extension: ext,
      analystName,
      sharingCode: state.deploySession.effectiveSharingCode,
      outputUri: step.outputLocationUri
    });

    if (res.error || !res.receipt || !res.qaqcReport) {
      return { ok: false, error: res.error || 'Worker validation failed.' };
    }

    const now = new Date().toISOString();
    const warnings = [...step.warnings, ...res.qaqcReport.warnings];

    const nextEvents = [
      {
        id: `evt-worker-${Date.now().toString(36)}`,
        timestamp: now,
        rule: 'isolatedWorkerPointblank',
        projectId: state.selectedProjectId || 'deploy',
        message: `Evaluated "${fileName}" in zero-network Worker for "${step.stepTitle}": ${res.qaqcReport.checks_passed}/${res.qaqcReport.checks_total} assertions passed.`,
        severity: (res.qaqcReport.passed ? 'success' : 'warning') as 'success' | 'warning'
      },
      ...state.automationEvents
    ];

    set({
      deploySession: {
        ...state.deploySession,
        updatedAt: now,
        steps: {
          ...state.deploySession.steps,
          [nodeId]: {
            ...step,
            activeAt: step.activeAt || now,
            status: 'awaiting_qaqc_or_post_accept',
            runReceipt: res.receipt,
            qaqcReport: res.qaqcReport,
            warnings
          }
        }
      },
      automationEvents: nextEvents
    });

    return { ok: true };
  },

  attachExternalRunReceipt: (nodeId, rawReceiptJson, outputUri, offlineRun) => {
    const state = get();
    if (!state.deploySession) return { ok: false, error: 'No active deploy session.' };
    const step = state.deploySession.steps[nodeId];
    if (!step || !step.preRunAcceptedAt) {
      return { ok: false, error: 'Accept the Pre-Run Human Gate before attaching an external receipt.' };
    }
    const comp = state.catalog.find((c) => c.id === step.componentId);
    const ext = state.extensions.find((e) => e.id === comp?.extension_id);

    const validated = validateUploadedRunReceipt(rawReceiptJson, ext?.version);
    if (validated.error || !validated.receipt) {
      return { ok: false, error: validated.error };
    }

    const warnings = [...step.warnings];
    if (validated.versionDriftWarning) warnings.push(validated.versionDriftWarning);
    if (offlineRun) warnings.push('Offline workstation execution logged via external run-receipt.json.');

    const qaqcFromReceipt: QaqcReport = {
      report_id: `qaqc-ext-${Date.now().toString(36)}`,
      framework: validated.receipt.qaqc_summary.framework || 'pointblank',
      generated_at: validated.receipt.executed_at,
      mode: 'automatic',
      passed: validated.receipt.qaqc_summary.passed,
      checks_total: validated.receipt.qaqc_summary.checks_total,
      checks_passed: validated.receipt.qaqc_summary.checks_passed,
      warnings: validated.versionDriftWarning ? [validated.versionDriftWarning] : [],
      assertions: [
        {
          rule: 'receipt_provenance_audit',
          column: 'run-receipt.json',
          passed: validated.receipt.qaqc_summary.passed,
          passRate:
            validated.receipt.qaqc_summary.checks_passed /
            Math.max(1, validated.receipt.qaqc_summary.checks_total),
          details: validated.receipt.qaqc_summary.notes || 'Imported from external run receipt.'
        }
      ],
      summary_markdown: `External Receipt QAQC: ${validated.receipt.qaqc_summary.checks_passed}/${validated.receipt.qaqc_summary.checks_total} passed.`
    };

    const now = new Date().toISOString();
    set({
      deploySession: {
        ...state.deploySession,
        updatedAt: now,
        steps: {
          ...state.deploySession.steps,
          [nodeId]: {
            ...step,
            activeAt: step.activeAt || now,
            status: 'awaiting_qaqc_or_post_accept',
            outputLocationUri: outputUri || step.outputLocationUri,
            runReceipt: validated.receipt,
            qaqcReport: qaqcFromReceipt,
            versionDriftWarning: validated.versionDriftWarning,
            warnings,
            offlineRun
          }
        }
      }
    });
    return { ok: true };
  },

  triggerManualStepQaqc: (nodeId, passed, notes) => {
    const state = get();
    if (!state.deploySession) return;
    const step = state.deploySession.steps[nodeId];
    if (!step) return;
    const report: QaqcReport = {
      report_id: `qaqc-manual-${Date.now().toString(36)}`,
      framework: 'pointblank + human-audit',
      generated_at: new Date().toISOString(),
      mode: 'manual',
      passed,
      checks_total: 3,
      checks_passed: passed ? 3 : 2,
      warnings: passed ? [] : [notes || 'Manual QAQC flagged an advisory concern.'],
      assertions: [
        {
          rule: 'human_steward_inspection',
          column: 'step_outputs',
          passed,
          passRate: passed ? 1.0 : 0.67,
          details: notes || 'Verified manually in Play Studio.'
        }
      ],
      summary_markdown: `### Manual QAQC Inspection\n- **Result:** ${passed ? 'PASS' : 'WARN'}\n- **Notes:** ${notes || 'Verified.'}`
    };

    set({
      deploySession: {
        ...state.deploySession,
        steps: {
          ...state.deploySession.steps,
          [nodeId]: { ...step, qaqcReport: report }
        }
      }
    });
  },

  acceptPostRunAndFinalizeStep: (nodeId, analystName) => {
    const state = get();
    if (!state.deploySession || !state.deployWorkflow) return;
    const step = state.deploySession.steps[nodeId];
    if (!step) return;
    const now = new Date().toISOString();

    const nextSteps: Record<string, DeployStepState> = {
      ...state.deploySession.steps,
      [nodeId]: {
        ...step,
        postRunAcceptedAt: now,
        postRunAcceptedBy: analystName || 'Analyst',
        completedAt: now,
        status: 'completed'
      }
    };

    // Unlock downstream steps whose upstream dependencies are all completed
    const ordered = computeTopologicalOrder(state.deployWorkflow);
    const unlockedNames: string[] = [];
    for (const { node, upstreamNodeIds } of ordered) {
      const ds = nextSteps[node.node_id];
      if (!ds || ds.status !== 'locked_upstream') continue;
      const allUpDone = upstreamNodeIds.every((uid) => nextSteps[uid]?.status === 'completed');
      if (allUpDone) {
        nextSteps[node.node_id] = {
          ...ds,
          status: 'awaiting_pre_accept',
          availableAt: now
        };
        unlockedNames.push(ds.stepTitle);
      }
    }

    // Sync directly to Studio Manager active project + Automation Rules!
    const nextEvents = [...state.automationEvents];
    if (state.automationRules.alertOnFinishOrError) {
      nextEvents.unshift({
        id: `evt-fin-${Date.now().toString(36)}`,
        timestamp: now,
        rule: 'alertOnFinishOrError',
        projectId: state.selectedProjectId || 'deploy',
        message: `Step "${step.stepTitle}" ACCEPTED & saved to ${step.outputLocationUri}.`,
        severity: step.warnings.length > 0 ? 'warning' : 'success'
      });
    }
    if (state.automationRules.autoAssignNextPocWithPriorQaqc && unlockedNames.length > 0) {
      nextEvents.unshift({
        id: `evt-poc-${Date.now().toString(36)}`,
        timestamp: now,
        rule: 'autoAssignNextPocWithPriorQaqc',
        projectId: state.selectedProjectId || 'deploy',
        message: `Auto-notified next POC for [${unlockedNames.join(', ')}] with prior QAQC report (${step.qaqcReport?.report_id || 'attached'}) linked.`,
        severity: 'info'
      });
    }

    // Mirror timestamps & QAQC into matching Manager Project
    const updatedProjects = state.managerProjects.map((proj) => {
      if (proj.templateWorkflowId !== state.deployWorkflow!.id) return proj;
      return {
        ...proj,
        updated_at: now,
        subTasks: proj.subTasks.map((st) => {
          if (st.nodeId === nodeId) {
            return {
              ...st,
              status: 'done' as const,
              active_at: step.activeAt || now,
              completed_at: now,
              warnings: step.warnings,
              offline_run: step.offlineRun,
              qaqc_attached: step.qaqcReport
            };
          }
          if (st.nodeId && nextSteps[st.nodeId]?.status === 'awaiting_pre_accept' && st.status === 'queued') {
            return {
              ...st,
              status: 'available' as const,
              available_at: now,
              prior_qaqc_attached_id: step.qaqcReport?.report_id ?? null
            };
          }
          return st;
        })
      };
    });

    const adapter = getAdapter(
      state.storageAdapterMode,
      state.config.storageAdapter?.enterpriseApiBaseUrl ?? null
    );
    void adapter.saveProjects(updatedProjects);

    set({
      deploySession: {
        ...state.deploySession,
        updatedAt: now,
        steps: nextSteps
      },
      managerProjects: updatedProjects,
      automationEvents: nextEvents
    });
  },

  // ================== STUDIO MANAGER MODE ==================
  setStorageAdapterMode: async (mode) => {
    const apiUrl = get().config.storageAdapter?.enterpriseApiBaseUrl ?? null;
    const adapter = getAdapter(mode, apiUrl);
    const notice =
      adapter instanceof PostgresEnterpriseAdapter ? adapter.getStatusNotice() : null;
    const loaded = await adapter.loadProjects();
    set({
      storageAdapterMode: mode,
      storageAdapterNotice: notice,
      managerProjects: loaded.length > 0 ? loaded : get().managerProjects
    });
  },

  setSelectedProjectId: (projectId) => set({ selectedProjectId: projectId }),

  createRepeatableProjectFromTemplate: async (
    workflowId,
    projectName,
    swappedDatasetUri,
    ownerPoc
  ) => {
    const state = get();
    const wf = state.workflows.find((w) => w.id === workflowId) ?? state.myMix;
    const newProj = buildProjectFromWorkflowTemplate(wf, state.catalog, {
      projectName,
      initialDatasetUri: swappedDatasetUri,
      ownerPoc
    });
    const nextProjects = [newProj, ...state.managerProjects];
    const adapter = getAdapter(
      state.storageAdapterMode,
      state.config.storageAdapter?.enterpriseApiBaseUrl ?? null
    );
    await adapter.saveProjects(nextProjects);

    set({
      managerProjects: nextProjects,
      selectedProjectId: newProj.id,
      automationEvents: [
        {
          id: `evt-tpl-${Date.now().toString(36)}`,
          timestamp: new Date().toISOString(),
          rule: 'repeatableTemplateClone',
          projectId: newProj.id,
          message: `Created repeatable project "${projectName}" from "${wf.name}" with dataset "${swappedDatasetUri}".`,
          severity: 'success'
        },
        ...state.automationEvents
      ]
    });
  },

  updateSubTaskDetails: async (projectId, subTaskId, patch) => {
    const state = get();
    const now = new Date().toISOString();
    const nextProjects = state.managerProjects.map((proj) => {
      if (proj.id !== projectId) return proj;
      return {
        ...proj,
        updated_at: now,
        subTasks: proj.subTasks.map((st) => {
          if (st.id !== subTaskId) return st;
          const next = { ...st, ...patch };
          if (patch.status === 'in_progress' && !next.active_at) next.active_at = now;
          if (patch.status === 'done' && !next.completed_at) next.completed_at = now;
          if (patch.status === 'available' && !next.available_at) next.available_at = now;
          return next;
        })
      };
    });
    const adapter = getAdapter(
      state.storageAdapterMode,
      state.config.storageAdapter?.enterpriseApiBaseUrl ?? null
    );
    await adapter.saveProjects(nextProjects);
    set({ managerProjects: nextProjects });
  },

  updateProjectGithubTarget: async (projectId, patch) => {
    const state = get();
    const now = new Date().toISOString();
    const nextProjects = state.managerProjects.map((proj) =>
      proj.id === projectId ? { ...proj, ...patch, updated_at: now } : proj
    );
    const adapter = getAdapter(
      state.storageAdapterMode,
      state.config.storageAdapter?.enterpriseApiBaseUrl ?? null
    );
    await adapter.saveProjects(nextProjects);
    set({ managerProjects: nextProjects });
  },

  updateAutomationRules: (patch) =>
    set((state) => ({ automationRules: { ...state.automationRules, ...patch } })),

  setManagerQuery: (query) => set({ managerQuery: query }),

  // ================== EXPLORE MODE (R&D WORKBENCH) ==================
  setActiveExploreDraftId: (id) => {
    if (!id) {
      set({ activeExploreDraftId: null, activeExploreTabId: 'explore-home' });
      return;
    }
    const nextIds = Array.from(new Set(['explore-home', ...get().exploreOpenTabIds, id]));
    set({
      exploreOpenTabIds: nextIds,
      activeExploreTabId: id,
      activeExploreDraftId: id
    });
  },

  createExploreDraft: (params) => {
    const state = get();
    const activeSchema = state.schemas.find(
      (s) => s.schema_ref === state.activeSchemaRef && s.schema_version === state.activeSchemaVersion
    );
    const linkedProjId =
      params.pairWithManageBoard && state.managerProjects[0]
        ? state.selectedProjectId || state.managerProjects[0].id
        : null;

    const newDraft = createBlankExploreDraft({
      name: params.name,
      author: params.author,
      dateInitiated: params.dateInitiated,
      description: params.description,
      kind: params.kind,
      executionMode: params.executionMode,
      schemaRef: state.activeSchemaRef,
      schemaVersion: state.activeSchemaVersion,
      sharingCode: params.sharingCode,
      suggestedCategory: params.suggestedCategory,
      targetGithubRepo: params.targetGithubRepo || state.defaultGithubRepo,
      linkedGithubIssue: params.linkedGithubIssue,
      linkedManagerProjectId: linkedProjId,
      primaryInPath: activeSchema?.fields[0]?.path,
      primaryOutPath: activeSchema?.fields[1]?.path ?? activeSchema?.fields[0]?.path
    });

    const nextDrafts = [newDraft, ...state.exploreDrafts];
    savePersistedExploreDrafts(nextDrafts);

    let nextProjects = state.managerProjects;
    const nextEvents = [...state.automationEvents];

    if (params.pairWithManageBoard && linkedProjId) {
      const now = new Date().toISOString();
      nextProjects = state.managerProjects.map((proj) => {
        if (proj.id !== linkedProjId) return proj;
        const newSubTask: ManagerSubTask = {
          id: `st-exp-${newDraft.id}`,
          kind: 'component_step',
          githubIssueNumber: params.linkedGithubIssue || `#EXP-${proj.subTasks.length + 1}`,
          parentIssueNumber: proj.githubRootIssueNumber,
          title: `[Explore R&D] ${newDraft.name}`,
          poc: newDraft.author,
          permission: 'manage',
          status: 'in_progress',
          sharingCode: newDraft.sharing_code,
          available_at: now,
          active_at: now,
          completed_at: null,
          expected_next_start: null,
          delay_notes: '',
          warnings: [],
          offline_run: newDraft.execution_mode === 'handoff_kit',
          qaqc_attached: null,
          prior_qaqc_attached_id: null
        };
        return {
          ...proj,
          targetGithubRepo: params.targetGithubRepo || proj.targetGithubRepo,
          updated_at: now,
          subTasks: [newSubTask, ...proj.subTasks]
        };
      });
      const adapter = getAdapter(
        state.storageAdapterMode,
        state.config.storageAdapter?.enterpriseApiBaseUrl ?? null
      );
      void adapter.saveProjects(nextProjects);
      nextEvents.unshift({
        id: `evt-exp-${Date.now().toString(36)}`,
        timestamp: now,
        rule: 'exploreManagePairing',
        projectId: linkedProjId,
        message: `Paired Explore ${newDraft.kind.toUpperCase()} draft "${newDraft.name}" onto Manage board.`,
        severity: 'info'
      });
    }

    set({
      exploreDrafts: nextDrafts,
      exploreOpenTabIds: Array.from(new Set(['explore-home', ...state.exploreOpenTabIds, newDraft.id])),
      activeExploreTabId: newDraft.id,
      activeExploreDraftId: newDraft.id,
      managerProjects: nextProjects,
      automationEvents: nextEvents
    });
    persistFullScreenHandoff(get());
    return newDraft;
  },

  forkExploreItem: (source, newName, author) => {
    const state = get();
    const forked = forkExploreTemplateOrDraft(source, newName, author);
    forked.target_github_repo = state.defaultGithubRepo;
    const nextDrafts = [forked, ...state.exploreDrafts];
    savePersistedExploreDrafts(nextDrafts);
    set({
      exploreDrafts: nextDrafts,
      exploreOpenTabIds: Array.from(new Set(['explore-home', ...state.exploreOpenTabIds, forked.id])),
      activeExploreTabId: forked.id,
      activeExploreDraftId: forked.id
    });
    persistFullScreenHandoff(get());
    return forked;
  },

  updateActiveExploreDraft: (patch) => {
    const state = get();
    if (!state.activeExploreDraftId) return;
    const now = new Date().toISOString();
    let updatedObj: ExploreNotebookDraft | null = null;
    const nextDrafts = state.exploreDrafts.map((d) => {
      if (d.id === state.activeExploreDraftId) {
        updatedObj = { ...d, ...patch, updated_at: now };
        return updatedObj;
      }
      return d;
    });
    savePersistedExploreDrafts(nextDrafts);
    if (updatedObj) broadcastExploreDraftUpdate(updatedObj);
    set({ exploreDrafts: nextDrafts });
  },

  deleteExploreDraft: (draftId) => {
    const state = get();
    const nextDrafts = state.exploreDrafts.filter((d) => d.id !== draftId);
    const remainingTabs = state.exploreOpenTabIds.filter((id) => id !== draftId);
    const nextTab =
      state.activeExploreTabId === draftId
        ? remainingTabs[remainingTabs.length - 1] ?? 'explore-home'
        : state.activeExploreTabId;
    savePersistedExploreDrafts(nextDrafts, true);
    set({
      exploreDrafts: nextDrafts,
      exploreOpenTabIds: remainingTabs,
      activeExploreTabId: nextTab,
      activeExploreDraftId: nextTab === 'explore-home' ? null : nextTab
    });
    persistFullScreenHandoff(get());
  },

  saveExploreSnapshot: (label) => {
    const state = get();
    const active = state.exploreDrafts.find((d) => d.id === state.activeExploreDraftId);
    if (!active) return;
    const now = new Date().toISOString();
    const snap = {
      id: `snap-${Date.now().toString(36)}`,
      saved_at: now,
      label: label?.trim() || `Checkpoint ${now.slice(11, 19)}`,
      code_content: active.code_content,
      quarto_frontmatter: active.quarto_frontmatter
        ? ({ ...active.quarto_frontmatter } as QuartoFrontmatter)
        : undefined
    };
    const nextDrafts = state.exploreDrafts.map((d) =>
      d.id === active.id
        ? { ...d, updated_at: now, snapshots: [snap, ...d.snapshots].slice(0, 15) }
        : d
    );
    savePersistedExploreDrafts(nextDrafts);
    set({ exploreDrafts: nextDrafts });
  },

  restoreExploreSnapshot: (snapshotId) => {
    const state = get();
    const active = state.exploreDrafts.find((d) => d.id === state.activeExploreDraftId);
    if (!active) return;
    const found = active.snapshots.find((s) => s.id === snapshotId);
    if (!found) return;
    const now = new Date().toISOString();
    const nextDrafts = state.exploreDrafts.map((d) =>
      d.id === active.id
        ? {
            ...d,
            code_content: found.code_content,
            quarto_frontmatter: found.quarto_frontmatter ?? d.quarto_frontmatter,
            updated_at: now
          }
        : d
    );
    savePersistedExploreDrafts(nextDrafts);
    set({ exploreDrafts: nextDrafts });
  },

  bindExploreDatasetPreview: (preview) => {
    const state = get();
    if (!state.activeExploreDraftId) return;
    let updatedObj: ExploreNotebookDraft | null = null;
    const nextDrafts = state.exploreDrafts.map((d) => {
      if (d.id === state.activeExploreDraftId) {
        updatedObj = { ...d, dataset_preview: preview, updated_at: new Date().toISOString() };
        return updatedObj;
      }
      return d;
    });
    savePersistedExploreDrafts(nextDrafts, true);
    if (updatedObj) broadcastExploreDraftUpdate(updatedObj);
    set({ exploreDrafts: nextDrafts });
  },

  triggerExploreHumanCheckpoint: (stepName, flaggedCount, reason) => {
    const state = get();
    const active = state.exploreDrafts.find((d) => d.id === state.activeExploreDraftId);
    if (!active) return;
    const now = new Date().toISOString();
    const targetProjId =
      active.linked_manager_project_id ||
      state.selectedProjectId ||
      state.managerProjects[0]?.id ||
      null;
    const taskId = `st-cp-${active.id}`;

    let nextProjects = state.managerProjects;
    if (targetProjId) {
      nextProjects = state.managerProjects.map((proj) => {
        if (proj.id !== targetProjId) return proj;
        const exists = proj.subTasks.some((t) => t.id === taskId);
        const cpTask: ManagerSubTask = {
          id: taskId,
          kind: 'component_step',
          githubIssueNumber: active.linked_github_issue || `#CP-${proj.subTasks.length + 1}`,
          parentIssueNumber: proj.githubRootIssueNumber,
          title: `[Explore Checkpoint] ${stepName} (${flaggedCount} flagged)`,
          poc: active.author,
          permission: 'manage',
          status: 'review_gate',
          sharingCode: active.sharing_code,
          available_at: now,
          active_at: now,
          completed_at: null,
          expected_next_start: null,
          delay_notes: `Paused at human_review_checkpoint: ${reason}`,
          warnings: [`${flaggedCount} outlier/marginal item(s) awaiting human review.`],
          offline_run: true,
          qaqc_attached: null,
          prior_qaqc_attached_id: null
        };
        return {
          ...proj,
          updated_at: now,
          subTasks: exists
            ? proj.subTasks.map((t) => (t.id === taskId ? cpTask : t))
            : [cpTask, ...proj.subTasks]
        };
      });
      const adapter = getAdapter(
        state.storageAdapterMode,
        state.config.storageAdapter?.enterpriseApiBaseUrl ?? null
      );
      void adapter.saveProjects(nextProjects);
    }

    const cpState = {
      active: true,
      stepName,
      flaggedCount,
      reason,
      pausedAt: now,
      resolvedAt: null,
      decisionNote: '',
      syncedManagerTaskId: targetProjId ? taskId : null
    };

    const nextDrafts = state.exploreDrafts.map((d) =>
      d.id === active.id ? { ...d, checkpoint_state: cpState, updated_at: now } : d
    );
    savePersistedExploreDrafts(nextDrafts);

    set({
      exploreDrafts: nextDrafts,
      managerProjects: nextProjects,
      automationEvents: [
        {
          id: `evt-cp-${Date.now().toString(36)}`,
          timestamp: now,
          rule: 'human_review_checkpoint',
          projectId: targetProjId || 'explore',
          message: `Explore paused at "${stepName}" (${flaggedCount} flagged) — synced task to Manage board.`,
          severity: 'warning'
        },
        ...state.automationEvents
      ]
    });
  },

  resolveExploreHumanCheckpoint: (decisionNote) => {
    const state = get();
    const active = state.exploreDrafts.find((d) => d.id === state.activeExploreDraftId);
    if (!active || !active.checkpoint_state) return;
    const now = new Date().toISOString();
    const taskId = active.checkpoint_state.syncedManagerTaskId;

    let nextProjects = state.managerProjects;
    if (taskId) {
      nextProjects = state.managerProjects.map((proj) => ({
        ...proj,
        subTasks: proj.subTasks.map((st) =>
          st.id === taskId
            ? {
                ...st,
                status: 'done' as const,
                completed_at: now,
                delay_notes: `Checkpoint approved: ${decisionNote || 'Verified'}`
              }
            : st
        )
      }));
      const adapter = getAdapter(
        state.storageAdapterMode,
        state.config.storageAdapter?.enterpriseApiBaseUrl ?? null
      );
      void adapter.saveProjects(nextProjects);
    }

    const nextDrafts = state.exploreDrafts.map((d) =>
      d.id === active.id
        ? {
            ...d,
            updated_at: now,
            checkpoint_state: {
              ...d.checkpoint_state!,
              active: false,
              resolvedAt: now,
              decisionNote: decisionNote || 'Approved in Explore workbench.'
            }
          }
        : d
    );
    savePersistedExploreDrafts(nextDrafts);
    set({ exploreDrafts: nextDrafts, managerProjects: nextProjects });
  },

  saveUserFunction: (fnInput) => {
    const state = get();
    const entry: SavedUserFunction = {
      ...fnInput,
      id: `ufn-${Date.now().toString(36)}`,
      created_at: new Date().toISOString()
    };
    const nextFns = [entry, ...state.userFunctions.filter((f) => f.name !== entry.name)];
    savePersistedUserFunctions(nextFns);
    set({ userFunctions: nextFns });
  },

  deleteUserFunction: (id) => {
    const nextFns = get().userFunctions.filter((f) => f.id !== id);
    savePersistedUserFunctions(nextFns);
    set({ userFunctions: nextFns });
  },

  updateExploreRuleOverride: (ruleId, override) => {
    const nextOverrides = {
      ...get().exploreRuleOverrides,
      [ruleId]: override
    };
    set({ exploreRuleOverrides: nextOverrides });
    savePersistedUserSettings(buildUserSettingsSnapshot(get()));
  },

  recordExploreDownload: (filename, mimeType, content, kindLabel) => {
    triggerFileDownload(filename, content, mimeType);
    const cappedContent =
      content.length > 512 * 1024 ? content.slice(0, 512 * 1024) : content;
    const rec: ExploreSessionDownload = {
      id: `dl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      filename,
      mimeType,
      content: cappedContent,
      exportedAt: new Date().toISOString(),
      kindLabel
    };
    set((s) => ({
      exploreSessionDownloads: [rec, ...s.exploreSessionDownloads].slice(0, 30)
    }));
  }
}));

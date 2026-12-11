import { create } from 'zustand';
import {
  applyDomainThemeToDocument,
  DEFAULT_REVIEW_RULESET,
  PROFILE_PACKS,
  resolveInitialProfileId,
} from '../domain/loader';
import { computePreliminaryAutoEdges } from '../engine/compatibility';
import { triggerBrowserDownload } from '../engine/exporters';
import { autoLayoutWorkflowNodes } from '../engine/layout';
import { ReviewRuleset } from '../review-engine';
import {
  CatalogComponent,
  CategoryConfig,
  CommunityRatingEntry,
  MixtapeConfig,
  PendingQaqcPrompt,
  ProfileId,
  SavedSchemaMap,
  SchemaDefinition,
  SchemaMappingEntry,
  StudioTab,
  WishlistItem,
  WorkflowDefinition,
  WorkflowEdgeInstance,
  WorkflowNodeInstance,
} from '../types/mixtape';

const STORAGE_KEYS = {
  RECENT_MIX_PREFIX: 'mixtape_recent_mix_v2_',
  SAVED_WORKSPACE: 'mixtape_saved_workspace_v2',
  RATINGS: 'mixtape_community_ratings_v1',
  THEME: 'mixtape_dark_mode_v1',
};

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Non-fatal quota / private mode
  }
}

export interface WorkspaceSnapshot {
  bundleType: 'mixtape-workspace-bundle';
  version: '1.1.0';
  savedAt: string;
  activeProfileId: ProfileId;
  config: MixtapeConfig;
  categories: CategoryConfig[];
  activeSchemaRef: string;
  activeSchemaVersion: string;
  schemas: SchemaDefinition[];
  savedSchemaMaps: SavedSchemaMap[];
  catalog: CatalogComponent[];
  communityWorkflows: WorkflowDefinition[];
  ruleset: ReviewRuleset;
  myMix: WorkflowDefinition;
  wishlist: WishlistItem[];
}

const SEED_RATINGS: CommunityRatingEntry[] = [
  {
    id: 'r-1',
    component_id: 'pam-calibrated-spl-v1',
    author: 'Dr. M. McKenna',
    affiliation: 'Soundscape Ecology Lab',
    rating: 5,
    comment:
      'Clean MANTA-aligned hybrid millidecade integration. Verified within 0.05 dB against reference hydrophone tone injections.',
    created_at: '2026-11-18',
    github_discussion_ref: 'Discussion #14',
  },
  {
    id: 'r-2',
    component_id: 'preproc-hrp-to-xflac-v1',
    author: 'S. Wiggins / Bioacoustics Eng.',
    affiliation: 'Scripps / SWFSC',
    rating: 5,
    comment:
      'Preserves the RIFF harp subfile chunk byte-for-byte via flac --keep-foreign-metadata while cutting GCS storage in half.',
    created_at: '2026-11-26',
    github_discussion_ref: 'Discussion #23',
  },
];

export function createEmptyMix(schemaRef: string, schemaVersion: string): WorkflowDefinition {
  return {
    id: `mix-${Date.now().toString(36)}-v1`,
    name: 'Untitled Mix',
    version: '1.0.0',
    description: 'Select tracks from the Catalog to build your reproducible workflow.',
    author: '',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    schema_ref: schemaRef,
    schema_version: schemaVersion,
    tags: [],
    nodes: [],
    edges: [],
    schema_mappings: [],
  };
}

function makeDefaultWelcomeTabs(): StudioTab[] {
  return [
    {
      id: 'tab-welcome-home',
      kind: 'welcome-home',
      title: 'Studio Home',
      accent: 'neutral',
      closable: false,
    },
  ];
}

export type LeftNavMode = 'components' | 'workflows' | 'add-new' | 'wishlist';

export interface MixStoreState {
  activeProfileId: ProfileId;
  config: MixtapeConfig;
  ruleset: ReviewRuleset;
  darkMode: boolean;
  leftNavMode: LeftNavMode;
  selectedCategory: string;
  categories: CategoryConfig[];

  catalog: CatalogComponent[];
  schemas: SchemaDefinition[];
  activeSchemaRef: string;
  activeSchemaVersion: string;
  savedSchemaMaps: SavedSchemaMap[];

  communityWorkflows: WorkflowDefinition[];
  myMix: WorkflowDefinition;
  recentMix: WorkflowDefinition | null;
  hasLocalWorkspaceSnapshot: boolean;
  isDirty: boolean;

  tabs: StudioTab[];
  activeTabId: string;

  pendingQaqcPrompt: PendingQaqcPrompt | null;
  qaqcPickerModalOpen: boolean;
  deferredQaqcNoticeCount: number;
  exportModalOpen: boolean;
  configModalOpen: boolean;
  quickTourOpen: boolean;

  wishlist: WishlistItem[];
  ratings: CommunityRatingEntry[];

  // Actions
  toggleDarkMode: () => void;
  setLeftNavMode: (mode: LeftNavMode) => void;
  selectCategoryAndBrowse: (categoryName: string) => void;

  // Profile, Config & Full Workspace Management
  selectProfile: (profileId: Exclude<ProfileId, 'custom'>) => void;
  swapDomainConfig: (newConfig: MixtapeConfig) => void;
  resetDomainConfig: () => void;
  exportCurrentDomainConfig: () => void;
  updateRuleset: (ruleset: ReviewRuleset) => void;
  saveWorkspaceToBrowser: () => void;
  restoreWorkspaceFromBrowser: () => boolean;
  buildWorkspaceBundleObject: () => WorkspaceSnapshot;
  importWorkspaceBundleObject: (bundle: Partial<WorkspaceSnapshot>) => void;

  // Local Category Customization
  renameCategory: (id: string, newName: string) => void;
  reorderCategory: (id: string, direction: 'up' | 'down') => void;
  addCategory: (name: string, description?: string) => void;
  toggleCategoryVisibility: (id: string) => void;
  resetCategoriesToDefault: () => void;

  // Multi-Tab Studio System
  setActiveTab: (tabId: string) => void;
  closeTab: (tabId: string) => void;
  openWelcomeHomeTab: () => void;
  openCatalogComponentTab: (componentId: string) => void;
  openMixNodeTab: (nodeId: string) => void;
  openFullMixInStudio: () => void;
  openSchemaMapperTab: () => void;
  openReviewAuditTab: () => void;
  openSubmissionTab: (mode: StudioTab['submissionMode']) => void;

  // Catalog & Schema Management
  upsertCatalogComponent: (comp: CatalogComponent) => void;
  importCatalogPack: (items: CatalogComponent[]) => void;
  importWorkflowsPack: (items: WorkflowDefinition[]) => void;
  setActiveSchema: (schemaRef: string, schemaVersion: string) => void;
  upsertSchemaDefinition: (schema: SchemaDefinition) => void;
  updateSchemaMapping: (schemaPath: string, datasetVariable: string, notes?: string) => void;
  saveCurrentSchemaMap: (name: string) => void;
  applySavedSchemaMap: (mapId: string) => void;

  // My Mix Workflow & Graph Canvas Operations
  addComponentToMix: (
    componentId: string,
    opts?: { skipQaqcPrompt?: boolean; position?: { x: number; y: number } }
  ) => string;
  removeNodeFromMix: (nodeId: string) => void;
  updateNodePosition: (nodeId: string, position: { x: number; y: number }) => void;
  connectMixPorts: (
    source: string,
    sourceHandle: string,
    target: string,
    targetHandle: string
  ) => void;
  reconnectMixEdge: (
    oldEdgeId: string,
    newSource: string,
    newSourceHandle: string,
    newTarget: string,
    newTargetHandle: string
  ) => void;
  deleteMixEdge: (edgeId: string) => void;
  runAutoLayoutOnMix: () => void;
  updateMixMetadata: (
    patch: Partial<Pick<WorkflowDefinition, 'name' | 'version' | 'description' | 'author' | 'tags'>>
  ) => void;
  loadWorkflowIntoMix: (workflow: WorkflowDefinition) => void;
  loadRecentMixIntoMix: () => void;
  forkCurrentMix: (newName: string) => void;
  clearCurrentMix: () => void;
  markMixSaved: () => void;

  // Modals & Prompts
  dismissQaqcPromptAndDefer: () => void;
  openQaqcPickerModal: () => void;
  closeQaqcPickerModal: () => void;
  setExportModalOpen: (open: boolean) => void;
  setConfigModalOpen: (open: boolean) => void;
  setQuickTourOpen: (open: boolean) => void;

  // Wishlist & Optional Ratings
  addWishlistItem: (item: WishlistItem) => void;
  upvoteWishlistItem: (id: string) => void;
  addCommunityRating: (entry: Omit<CommunityRatingEntry, 'id' | 'created_at'>) => void;
}

const initialDark = safeReadJson<boolean>(STORAGE_KEYS.THEME, true);
const initialProfileId = resolveInitialProfileId();
const initialPack = PROFILE_PACKS[initialProfileId];

if (typeof document !== 'undefined') {
  document.documentElement.classList.toggle('dark', initialDark);
  applyDomainThemeToDocument(initialPack.config);
}

const storedRatings = safeReadJson<CommunityRatingEntry[] | null>(STORAGE_KEYS.RATINGS, null);
const existingWorkspaceSnap = safeReadJson<WorkspaceSnapshot | null>(
  STORAGE_KEYS.SAVED_WORKSPACE,
  null
);

function mergeById<T extends { id: string }>(base: T[], extra: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of base) map.set(item.id, item);
  for (const item of extra) map.set(item.id, item);
  return Array.from(map.values());
}

function mergeSchemas(base: SchemaDefinition[], extra: SchemaDefinition[]): SchemaDefinition[] {
  const map = new Map<string, SchemaDefinition>();
  for (const s of base) map.set(`${s.schema_ref}@${s.schema_version}`, s);
  for (const s of extra) map.set(`${s.schema_ref}@${s.schema_version}`, s);
  return Array.from(map.values());
}

function persistRecentMixIfNonEmpty(profileId: ProfileId, mix: WorkflowDefinition) {
  if (mix.nodes.length > 0) {
    safeWriteJson(`${STORAGE_KEYS.RECENT_MIX_PREFIX}${profileId}`, mix);
  }
}

export const useMixStore = create<MixStoreState>((set, get) => {
  const initialSchemaRef = initialPack.config.defaults.schemaRef;
  const initialSchemaVer = initialPack.config.defaults.schemaVersion;
  const initialRecentMix = safeReadJson<WorkflowDefinition | null>(
    `${STORAGE_KEYS.RECENT_MIX_PREFIX}${initialProfileId}`,
    null
  );

  return {
    activeProfileId: initialProfileId,
    config: initialPack.config,
    ruleset: DEFAULT_REVIEW_RULESET,
    darkMode: initialDark,
    leftNavMode: 'components',
    selectedCategory: 'ALL',
    categories: initialPack.config.categories,

    catalog: initialPack.catalog,
    schemas: initialPack.schemas,
    activeSchemaRef: initialSchemaRef,
    activeSchemaVersion: initialSchemaVer,
    savedSchemaMaps: [],

    communityWorkflows: initialPack.workflows,
    // Requirement 4d: Right panel defaults to "Your Mix is Empty" (never auto-populated on open!)
    myMix: createEmptyMix(initialSchemaRef, initialSchemaVer),
    recentMix: initialRecentMix,
    hasLocalWorkspaceSnapshot: Boolean(existingWorkspaceSnap),
    isDirty: false,

    // Requirement 4b: Center Canvas starts cleanly on Studio Home instructions!
    tabs: makeDefaultWelcomeTabs(),
    activeTabId: 'tab-welcome-home',

    pendingQaqcPrompt: null,
    qaqcPickerModalOpen: false,
    deferredQaqcNoticeCount: 0,
    exportModalOpen: false,
    configModalOpen: false,
    quickTourOpen: false,

    wishlist: initialPack.config.wishlistSeedItems ?? [],
    ratings: storedRatings ?? SEED_RATINGS,

    toggleDarkMode: () => {
      const next = !get().darkMode;
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', next);
      }
      safeWriteJson(STORAGE_KEYS.THEME, next);
      set({ darkMode: next });
    },

    setLeftNavMode: (mode) => set({ leftNavMode: mode }),

    selectCategoryAndBrowse: (categoryName) => {
      const { tabs } = get();
      const hasGrid = tabs.some((t) => t.id === 'tab-catalog-grid');
      const title = categoryName === 'ALL' ? 'Track Library' : categoryName;
      const nextTabs: StudioTab[] = hasGrid
        ? tabs.map((t) =>
            t.id === 'tab-catalog-grid' ? { ...t, categoryFilter: categoryName, title } : t
          )
        : [
            ...tabs,
            {
              id: 'tab-catalog-grid',
              kind: 'catalog-grid',
              title,
              accent: 'catalog',
              closable: true,
              categoryFilter: categoryName,
            },
          ];
      set({
        leftNavMode: 'components',
        selectedCategory: categoryName,
        tabs: nextTabs,
        activeTabId: 'tab-catalog-grid',
      });
    },

    selectProfile: (profileId) => {
      const pack = PROFILE_PACKS[profileId];
      applyDomainThemeToDocument(pack.config);
      const sRef = pack.config.defaults.schemaRef;
      const sVer = pack.config.defaults.schemaVersion;
      const savedRecent = safeReadJson<WorkflowDefinition | null>(
        `${STORAGE_KEYS.RECENT_MIX_PREFIX}${profileId}`,
        null
      );

      set({
        activeProfileId: profileId,
        config: pack.config,
        categories: pack.config.categories,
        selectedCategory: 'ALL',
        catalog: pack.catalog,
        schemas: pack.schemas,
        activeSchemaRef: sRef,
        activeSchemaVersion: sVer,
        communityWorkflows: pack.workflows,
        myMix: createEmptyMix(sRef, sVer),
        recentMix: savedRecent,
        wishlist: pack.config.wishlistSeedItems ?? [],
        tabs: makeDefaultWelcomeTabs(),
        activeTabId: 'tab-welcome-home',
        pendingQaqcPrompt: null,
        isDirty: false,
      });
    },

    swapDomainConfig: (newConfig) => {
      applyDomainThemeToDocument(newConfig);
      const prof = newConfig.activeProfile ?? 'custom';
      const matchingSchema = get().schemas.find(
        (s) =>
          s.schema_ref === newConfig.defaults.schemaRef &&
          s.schema_version === newConfig.defaults.schemaVersion
      );
      set({
        activeProfileId: prof,
        config: newConfig,
        categories: newConfig.categories,
        selectedCategory: 'ALL',
        wishlist: newConfig.wishlistSeedItems ?? get().wishlist,
        activeSchemaRef: matchingSchema ? matchingSchema.schema_ref : get().activeSchemaRef,
        activeSchemaVersion: matchingSchema
          ? matchingSchema.schema_version
          : get().activeSchemaVersion,
      });
    },

    resetDomainConfig: () => {
      const currentProf = get().activeProfileId;
      if (currentProf !== 'custom') {
        get().selectProfile(currentProf);
      } else {
        get().selectProfile('template-starter');
      }
    },

    exportCurrentDomainConfig: () => {
      const exported: MixtapeConfig = {
        ...get().config,
        categories: get().categories,
      };
      triggerBrowserDownload(
        'mixtape.config.json',
        JSON.stringify(exported, null, 2),
        'application/json'
      );
    },

    updateRuleset: (ruleset) => set({ ruleset }),

    buildWorkspaceBundleObject: () => {
      const st = get();
      return {
        bundleType: 'mixtape-workspace-bundle',
        version: '1.1.0',
        savedAt: new Date().toISOString(),
        activeProfileId: st.activeProfileId,
        config: { ...st.config, categories: st.categories },
        categories: st.categories,
        activeSchemaRef: st.activeSchemaRef,
        activeSchemaVersion: st.activeSchemaVersion,
        schemas: st.schemas,
        savedSchemaMaps: st.savedSchemaMaps,
        catalog: st.catalog,
        communityWorkflows: st.communityWorkflows,
        ruleset: st.ruleset,
        myMix: st.myMix,
        wishlist: st.wishlist,
      };
    },

    saveWorkspaceToBrowser: () => {
      const snap = get().buildWorkspaceBundleObject();
      safeWriteJson(STORAGE_KEYS.SAVED_WORKSPACE, snap);
      persistRecentMixIfNonEmpty(snap.activeProfileId, snap.myMix);
      set({ hasLocalWorkspaceSnapshot: true, isDirty: false });
    },

    restoreWorkspaceFromBrowser: () => {
      const snap = safeReadJson<WorkspaceSnapshot | null>(STORAGE_KEYS.SAVED_WORKSPACE, null);
      if (!snap) return false;
      get().importWorkspaceBundleObject(snap);
      return true;
    },

    importWorkspaceBundleObject: (bundle) => {
      const nextCfg = bundle.config ?? get().config;
      applyDomainThemeToDocument(nextCfg);
      const nextSchemas = bundle.schemas?.length ? bundle.schemas : get().schemas;
      const sRef = bundle.activeSchemaRef ?? nextCfg.defaults.schemaRef;
      const sVer = bundle.activeSchemaVersion ?? nextCfg.defaults.schemaVersion;
      const nextMix = bundle.myMix ?? createEmptyMix(sRef, sVer);

      set({
        activeProfileId: bundle.activeProfileId ?? nextCfg.activeProfile ?? 'custom',
        config: nextCfg,
        categories: bundle.categories ?? nextCfg.categories,
        schemas: nextSchemas,
        activeSchemaRef: sRef,
        activeSchemaVersion: sVer,
        savedSchemaMaps: bundle.savedSchemaMaps ?? get().savedSchemaMaps,
        catalog: bundle.catalog ?? get().catalog,
        communityWorkflows: bundle.communityWorkflows ?? get().communityWorkflows,
        ruleset: bundle.ruleset ?? get().ruleset,
        myMix: nextMix,
        wishlist: bundle.wishlist ?? nextCfg.wishlistSeedItems ?? [],
        isDirty: false,
      });

      if (nextMix.nodes.length > 0) {
        get().openFullMixInStudio();
      }
    },

    renameCategory: (id, newName) => {
      const trimmed = newName.trim();
      if (!trimmed) return;
      const oldCat = get().categories.find((c) => c.id === id);
      const updated = get().categories.map((c) => (c.id === id ? { ...c, name: trimmed } : c));
      set({
        categories: updated,
        selectedCategory:
          oldCat && get().selectedCategory === oldCat.name ? trimmed : get().selectedCategory,
      });
    },

    reorderCategory: (id, direction) => {
      const sorted = [...get().categories].sort((a, b) => a.order - b.order);
      const idx = sorted.findIndex((c) => c.id === id);
      const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return;
      const temp = sorted[idx];
      sorted[idx] = sorted[swapIdx];
      sorted[swapIdx] = temp;
      const reindexed = sorted.map((c, i) => ({ ...c, order: i + 1 }));
      set({ categories: reindexed });
    },

    addCategory: (name, description = 'Custom workspace category') => {
      const clean = name.trim();
      if (!clean) return;
      const next: CategoryConfig = {
        id: `custom-${Date.now()}`,
        name: clean,
        description,
        icon: 'folder-plus',
        order: get().categories.length + 1,
        visible: true,
      };
      set({ categories: [...get().categories, next] });
    },

    toggleCategoryVisibility: (id) => {
      set({
        categories: get().categories.map((c) =>
          c.id === id ? { ...c, visible: !c.visible } : c
        ),
      });
    },

    resetCategoriesToDefault: () => {
      set({ categories: get().config.categories, selectedCategory: 'ALL' });
    },

    setActiveTab: (tabId) => set({ activeTabId: tabId }),

    closeTab: (tabId) => {
      const { tabs, activeTabId } = get();
      const target = tabs.find((t) => t.id === tabId);
      if (!target || !target.closable) return;
      const remaining = tabs.filter((t) => t.id !== tabId);
      const nextActive =
        activeTabId === tabId
          ? remaining[remaining.length - 1]?.id ?? 'tab-welcome-home'
          : activeTabId;
      set({ tabs: remaining, activeTabId: nextActive });
    },

    openWelcomeHomeTab: () => {
      const existing = get().tabs.find((t) => t.id === 'tab-welcome-home');
      if (existing) {
        set({ activeTabId: 'tab-welcome-home' });
      } else {
        set({
          tabs: [...makeDefaultWelcomeTabs(), ...get().tabs],
          activeTabId: 'tab-welcome-home',
        });
      }
    },

    openCatalogComponentTab: (componentId) => {
      const comp = get().catalog.find((c) => c.id === componentId);
      if (!comp) return;
      const tabId = `tab-cat-comp-${componentId}`;
      const existing = get().tabs.find((t) => t.id === tabId);
      if (existing) {
        set({ activeTabId: tabId });
        return;
      }
      const newTab: StudioTab = {
        id: tabId,
        kind: 'component-detail',
        title: comp.short_name,
        accent: 'catalog',
        closable: true,
        componentId,
      };
      set({ tabs: [...get().tabs, newTab], activeTabId: tabId });
    },

    openMixNodeTab: (nodeId) => {
      const node = get().myMix.nodes.find((n) => n.node_id === nodeId);
      if (!node) return;
      const comp = get().catalog.find((c) => c.id === node.component_id);
      if (!comp) return;
      const tabId = `tab-mix-node-${nodeId}`;
      const existing = get().tabs.find((t) => t.id === tabId);
      if (existing) {
        set({ activeTabId: tabId });
        return;
      }
      const newTab: StudioTab = {
        id: tabId,
        kind: 'component-detail',
        title: `${node.label_override || comp.short_name}`,
        accent: 'mix',
        closable: true,
        componentId: comp.id,
        nodeId,
      };
      set({ tabs: [...get().tabs, newTab], activeTabId: tabId });
    },

    openFullMixInStudio: () => {
      const existing = get().tabs.find((t) => t.id === 'tab-workflow-canvas');
      if (existing) {
        set({ activeTabId: 'tab-workflow-canvas' });
      } else {
        const tab: StudioTab = {
          id: 'tab-workflow-canvas',
          kind: 'workflow-canvas',
          title: 'My Mix Graph',
          accent: 'mix',
          closable: true,
        };
        set({ tabs: [...get().tabs, tab], activeTabId: tab.id });
      }
    },

    openSchemaMapperTab: () => {
      const existing = get().tabs.find((t) => t.id === 'tab-schema-mapper');
      if (existing) {
        set({ activeTabId: 'tab-schema-mapper' });
      } else {
        const tab: StudioTab = {
          id: 'tab-schema-mapper',
          kind: 'schema-mapper',
          title: 'Schema Registry',
          accent: 'neutral',
          closable: true,
        };
        set({ tabs: [...get().tabs, tab], activeTabId: tab.id });
      }
    },

    openReviewAuditTab: () => {
      const tabId = 'tab-review-audit';
      const existing = get().tabs.find((t) => t.id === tabId);
      if (existing) {
        set({ activeTabId: tabId });
      } else {
        const tab: StudioTab = {
          id: tabId,
          kind: 'review-audit',
          title: 'Review & Dry-Run',
          accent: 'mix',
          closable: true,
        };
        set({ tabs: [...get().tabs, tab], activeTabId: tabId });
      }
    },

    openSubmissionTab: (mode = 'component') => {
      const labels: Record<NonNullable<StudioTab['submissionMode']>, string> = {
        component: 'New Component',
        workflow: 'Share Mix',
        wishlist: 'Wishlist Request',
        'json-import': 'Import JSON',
      };
      const tabId = `tab-submit-${mode}`;
      const existing = get().tabs.find((t) => t.id === tabId);
      if (existing) {
        set({ activeTabId: tabId });
      } else {
        const tab: StudioTab = {
          id: tabId,
          kind: 'submission-form',
          title: labels[mode],
          accent: 'catalog',
          closable: true,
          submissionMode: mode,
        };
        set({ tabs: [...get().tabs, tab], activeTabId: tabId });
      }
    },

    upsertCatalogComponent: (comp) => {
      set({ catalog: mergeById(get().catalog, [comp]) });
    },

    importCatalogPack: (items) => {
      set({ catalog: mergeById(get().catalog, items) });
    },

    importWorkflowsPack: (items) => {
      set({ communityWorkflows: mergeById(get().communityWorkflows, items) });
    },

    setActiveSchema: (schemaRef, schemaVersion) => {
      const updatedMix: WorkflowDefinition = {
        ...get().myMix,
        schema_ref: schemaRef,
        schema_version: schemaVersion,
        updated_at: new Date().toISOString(),
      };
      set({
        activeSchemaRef: schemaRef,
        activeSchemaVersion: schemaVersion,
        myMix: updatedMix,
      });
    },

    upsertSchemaDefinition: (schema) => {
      const nextSchemas = mergeSchemas(get().schemas, [schema]);
      set({
        schemas: nextSchemas,
        activeSchemaRef: schema.schema_ref,
        activeSchemaVersion: schema.schema_version,
      });
    },

    updateSchemaMapping: (schemaPath, datasetVariable, notes) => {
      const existing = get().myMix.schema_mappings;
      const idx = existing.findIndex((m) => m.schema_path === schemaPath);
      let nextMappings: SchemaMappingEntry[];
      if (!datasetVariable.trim() && !notes?.trim()) {
        nextMappings = existing.filter((m) => m.schema_path !== schemaPath);
      } else if (idx >= 0) {
        nextMappings = existing.map((m, i) =>
          i === idx ? { ...m, dataset_variable: datasetVariable, notes: notes ?? m.notes } : m
        );
      } else {
        nextMappings = [
          ...existing,
          { schema_path: schemaPath, dataset_variable: datasetVariable, notes },
        ];
      }
      const nextMix: WorkflowDefinition = {
        ...get().myMix,
        schema_mappings: nextMappings,
        updated_at: new Date().toISOString(),
      };
      persistRecentMixIfNonEmpty(get().activeProfileId, nextMix);
      set({ myMix: nextMix, isDirty: true });
    },

    saveCurrentSchemaMap: (name) => {
      const clean = name.trim() || `Schema Map (${new Date().toLocaleDateString()})`;
      const entry: SavedSchemaMap = {
        id: `smap-${Date.now()}`,
        name: clean,
        schema_ref: get().activeSchemaRef,
        schema_version: get().activeSchemaVersion,
        created_at: new Date().toISOString(),
        mappings: [...get().myMix.schema_mappings],
      };
      set({ savedSchemaMaps: [entry, ...get().savedSchemaMaps] });
    },

    applySavedSchemaMap: (mapId) => {
      const found = get().savedSchemaMaps.find((m) => m.id === mapId);
      if (!found) return;
      const nextMix: WorkflowDefinition = {
        ...get().myMix,
        schema_ref: found.schema_ref,
        schema_version: found.schema_version,
        schema_mappings: [...found.mappings],
        updated_at: new Date().toISOString(),
      };
      set({
        myMix: nextMix,
        activeSchemaRef: found.schema_ref,
        activeSchemaVersion: found.schema_version,
        isDirty: true,
      });
    },

    addComponentToMix: (componentId, opts) => {
      const { catalog, myMix, activeProfileId } = get();
      const catalogMap = new Map(catalog.map((c) => [c.id, c]));
      const comp = catalogMap.get(componentId);
      const newNodeId = `node-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      if (!comp) return newNodeId;

      const maxX = myMix.nodes.reduce((m, n) => Math.max(m, n.position.x), 40);
      const preliminaryNode: WorkflowNodeInstance = {
        node_id: newNodeId,
        component_id: componentId,
        position: opts?.position ?? { x: maxX + 320, y: 200 },
      };

      const autoEdges = computePreliminaryAutoEdges(
        preliminaryNode,
        myMix.nodes,
        myMix.edges,
        catalogMap
      );

      const combinedNodes = [...myMix.nodes, preliminaryNode];
      const combinedEdges = [...myMix.edges, ...autoEdges];

      const laidOutNodes = opts?.position
        ? combinedNodes
        : autoLayoutWorkflowNodes(combinedNodes, combinedEdges, catalogMap);

      const nextMix: WorkflowDefinition = {
        ...myMix,
        nodes: laidOutNodes,
        edges: combinedEdges,
        updated_at: new Date().toISOString(),
      };

      const presentCompIds = new Set(laidOutNodes.map((n) => n.component_id));
      const missingQaqc = (comp.linked_qaqc ?? []).filter(
        (qId) => !presentCompIds.has(qId) && catalogMap.has(qId)
      );

      const qaqcPrompt: PendingQaqcPrompt | null =
        !opts?.skipQaqcPrompt && missingQaqc.length > 0
          ? {
              sourceNodeId: newNodeId,
              sourceComponentName: comp.short_name,
              recommendedQaqcIds: missingQaqc,
            }
          : get().pendingQaqcPrompt;

      persistRecentMixIfNonEmpty(activeProfileId, nextMix);
      set({
        myMix: nextMix,
        recentMix: nextMix,
        pendingQaqcPrompt: qaqcPrompt,
        isDirty: true,
      });
      return newNodeId;
    },

    removeNodeFromMix: (nodeId) => {
      const { myMix, tabs, activeTabId, pendingQaqcPrompt, activeProfileId } = get();
      const nextNodes = myMix.nodes.filter((n) => n.node_id !== nodeId);
      const nextEdges = myMix.edges.filter((e) => e.source !== nodeId && e.target !== nodeId);
      const nextMix: WorkflowDefinition = {
        ...myMix,
        nodes: nextNodes,
        edges: nextEdges,
        updated_at: new Date().toISOString(),
      };
      const filteredTabs = tabs.filter((t) => t.nodeId !== nodeId);
      persistRecentMixIfNonEmpty(activeProfileId, nextMix);
      set({
        myMix: nextMix,
        tabs: filteredTabs,
        activeTabId: filteredTabs.some((t) => t.id === activeTabId)
          ? activeTabId
          : filteredTabs[0]?.id ?? 'tab-welcome-home',
        pendingQaqcPrompt:
          pendingQaqcPrompt?.sourceNodeId === nodeId ? null : pendingQaqcPrompt,
        isDirty: nextNodes.length > 0,
      });
    },

    updateNodePosition: (nodeId, position) => {
      const nextNodes = get().myMix.nodes.map((n) =>
        n.node_id === nodeId ? { ...n, position } : n
      );
      const nextMix = { ...get().myMix, nodes: nextNodes };
      persistRecentMixIfNonEmpty(get().activeProfileId, nextMix);
      set({ myMix: nextMix, recentMix: nextMix, isDirty: true });
    },

    connectMixPorts: (source, sourceHandle, target, targetHandle) => {
      if (source === target) return;
      const exists = get().myMix.edges.some(
        (e) =>
          e.source === source &&
          e.sourceHandle === sourceHandle &&
          e.target === target &&
          e.targetHandle === targetHandle
      );
      if (exists) return;

      const newEdge: WorkflowEdgeInstance = {
        id: `edge-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        source,
        sourceHandle,
        target,
        targetHandle,
        manual_override: true,
      };
      const nextMix: WorkflowDefinition = {
        ...get().myMix,
        edges: [...get().myMix.edges, newEdge],
        updated_at: new Date().toISOString(),
      };
      persistRecentMixIfNonEmpty(get().activeProfileId, nextMix);
      set({ myMix: nextMix, recentMix: nextMix, isDirty: true });
    },

    reconnectMixEdge: (oldEdgeId, newSource, newSourceHandle, newTarget, newTargetHandle) => {
      if (newSource === newTarget) return;
      const nextEdges = get().myMix.edges.map((e) =>
        e.id === oldEdgeId
          ? {
              ...e,
              source: newSource,
              sourceHandle: newSourceHandle,
              target: newTarget,
              targetHandle: newTargetHandle,
              manual_override: true,
            }
          : e
      );
      const nextMix: WorkflowDefinition = {
        ...get().myMix,
        edges: nextEdges,
        updated_at: new Date().toISOString(),
      };
      persistRecentMixIfNonEmpty(get().activeProfileId, nextMix);
      set({ myMix: nextMix, recentMix: nextMix, isDirty: true });
    },

    deleteMixEdge: (edgeId) => {
      const nextMix: WorkflowDefinition = {
        ...get().myMix,
        edges: get().myMix.edges.filter((e) => e.id !== edgeId),
        updated_at: new Date().toISOString(),
      };
      persistRecentMixIfNonEmpty(get().activeProfileId, nextMix);
      set({ myMix: nextMix, recentMix: nextMix, isDirty: true });
    },

    runAutoLayoutOnMix: () => {
      const catalogMap = new Map(get().catalog.map((c) => [c.id, c]));
      const laidOut = autoLayoutWorkflowNodes(get().myMix.nodes, get().myMix.edges, catalogMap);
      const nextMix = {
        ...get().myMix,
        nodes: laidOut,
        updated_at: new Date().toISOString(),
      };
      persistRecentMixIfNonEmpty(get().activeProfileId, nextMix);
      set({ myMix: nextMix, recentMix: nextMix, isDirty: true });
    },

    updateMixMetadata: (patch) => {
      const nextMix: WorkflowDefinition = {
        ...get().myMix,
        ...patch,
        updated_at: new Date().toISOString(),
      };
      persistRecentMixIfNonEmpty(get().activeProfileId, nextMix);
      set({ myMix: nextMix, isDirty: get().myMix.nodes.length > 0 });
    },

    loadWorkflowIntoMix: (workflow) => {
      const cloned = JSON.parse(JSON.stringify(workflow)) as WorkflowDefinition;
      const schemaExists = get().schemas.some(
        (s) => s.schema_ref === cloned.schema_ref && s.schema_version === cloned.schema_version
      );
      persistRecentMixIfNonEmpty(get().activeProfileId, cloned);
      set({
        myMix: cloned,
        recentMix: cloned,
        activeSchemaRef: schemaExists ? cloned.schema_ref : get().activeSchemaRef,
        activeSchemaVersion: schemaExists ? cloned.schema_version : get().activeSchemaVersion,
        pendingQaqcPrompt: null,
        isDirty: false,
      });
    },

    loadRecentMixIntoMix: () => {
      const rec = get().recentMix;
      if (!rec) return;
      get().loadWorkflowIntoMix(rec);
      get().openFullMixInStudio();
    },

    forkCurrentMix: (newName) => {
      const cleanName = newName.trim() || `${get().myMix.name} (Fork)`;
      const slug = cleanName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      const forked: WorkflowDefinition = {
        ...JSON.parse(JSON.stringify(get().myMix)),
        id: `${slug || 'forked-mix'}-v1`,
        name: cleanName,
        version: '1.0.0',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      const nextCommunity = mergeById(get().communityWorkflows, [forked]);
      persistRecentMixIfNonEmpty(get().activeProfileId, forked);
      set({
        myMix: forked,
        recentMix: forked,
        communityWorkflows: nextCommunity,
        isDirty: false,
      });
    },

    clearCurrentMix: () => {
      set({
        myMix: createEmptyMix(get().activeSchemaRef, get().activeSchemaVersion),
        pendingQaqcPrompt: null,
        isDirty: false,
      });
    },

    markMixSaved: () => set({ isDirty: false }),

    dismissQaqcPromptAndDefer: () =>
      set({
        pendingQaqcPrompt: null,
        deferredQaqcNoticeCount: get().deferredQaqcNoticeCount + 1,
      }),

    openQaqcPickerModal: () => set({ qaqcPickerModalOpen: true }),
    closeQaqcPickerModal: () => set({ qaqcPickerModalOpen: false, pendingQaqcPrompt: null }),
    setExportModalOpen: (open) => set({ exportModalOpen: open }),
    setConfigModalOpen: (open) => set({ configModalOpen: open }),
    setQuickTourOpen: (open) => set({ quickTourOpen: open }),

    addWishlistItem: (item) => {
      set({ wishlist: [item, ...get().wishlist] });
    },

    upvoteWishlistItem: (id) => {
      set({
        wishlist: get().wishlist.map((w) =>
          w.id === id ? { ...w, upvotes: w.upvotes + 1 } : w
        ),
      });
    },

    addCommunityRating: (entry) => {
      const full: CommunityRatingEntry = {
        ...entry,
        id: `rating-${Date.now()}`,
        created_at: new Date().toISOString().slice(0, 10),
      };
      const next = [full, ...get().ratings];
      safeWriteJson(STORAGE_KEYS.RATINGS, next);
      set({ ratings: next });
    },
  };
});

import { create } from 'zustand';
import {
  applyDomainThemeToDocument,
  BUNDLED_CATALOG,
  BUNDLED_SCHEMAS,
  BUNDLED_WORKFLOWS,
  DEFAULT_DOMAIN_CONFIG,
  DEFAULT_REVIEW_RULESET,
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
  CATEGORIES: 'mixtape_local_categories_v1',
  CUSTOM_COMPONENTS: 'mixtape_custom_components_v1',
  CUSTOM_SCHEMAS: 'mixtape_custom_schemas_v1',
  SAVED_SCHEMA_MAPS: 'mixtape_saved_schema_maps_v1',
  SAVED_MIXES: 'mixtape_saved_workflows_v1',
  ACTIVE_MIX: 'mixtape_active_mix_v1',
  WISHLIST: 'mixtape_wishlist_v1',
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
  {
    id: 'r-3',
    component_id: 'analysis-cetacean-ml-detector-v1',
    author: 'NEFSC Passive Acoustics Analyst',
    affiliation: 'NOAA Fisheries NEFSC',
    rating: 4,
    comment:
      'Strong recall on humpback song and NARW upcalls; pair with qaqc-clipping-check-v1 on shallow moorings with snapping shrimp.',
    created_at: '2026-12-01',
    github_discussion_ref: 'Discussion #39',
  },
];

function createDefaultStarterMix(config: MixtapeConfig): WorkflowDefinition {
  // Start with the flagship NOAA HARP Soundscape Mix loaded or clean forkable workspace
  const starter = BUNDLED_WORKFLOWS.find((w) => w.id === 'noaa-harp-soundscape-ncei-mix-v1');
  if (starter) {
    return JSON.parse(JSON.stringify(starter)) as WorkflowDefinition;
  }
  return {
    id: 'my-custom-mix-v1',
    name: 'Untitled Acoustic Mix',
    version: '1.0.0',
    description: 'Interactive open-science workflow built in MixTape.',
    author: '',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    schema_ref: config.defaults.schemaRef,
    schema_version: config.defaults.schemaVersion,
    tags: [],
    nodes: [],
    edges: [],
    schema_mappings: [],
  };
}

export type LeftNavMode = 'components' | 'workflows' | 'add-new' | 'wishlist';

export interface MixStoreState {
  config: MixtapeConfig;
  ruleset: ReviewRuleset;
  darkMode: boolean;
  leftNavMode: LeftNavMode;
  selectedCategory: string; // 'ALL' or category.name
  categories: CategoryConfig[];

  catalog: CatalogComponent[];
  schemas: SchemaDefinition[];
  activeSchemaRef: string;
  activeSchemaVersion: string;
  savedSchemaMaps: SavedSchemaMap[];

  communityWorkflows: WorkflowDefinition[];
  myMix: WorkflowDefinition;
  isDirty: boolean;

  tabs: StudioTab[];
  activeTabId: string;

  pendingQaqcPrompt: PendingQaqcPrompt | null;
  qaqcPickerModalOpen: boolean;
  deferredQaqcNoticeCount: number;
  exportModalOpen: boolean;

  wishlist: WishlistItem[];
  ratings: CommunityRatingEntry[];

  // Actions
  toggleDarkMode: () => void;
  setLeftNavMode: (mode: LeftNavMode) => void;
  selectCategoryAndBrowse: (categoryName: string) => void;

  // Domain Config Swapping (Template Portability)
  swapDomainConfig: (newConfig: MixtapeConfig) => void;
  resetDomainConfig: () => void;
  exportCurrentDomainConfig: () => void;

  // Local Category Customization
  renameCategory: (id: string, newName: string) => void;
  reorderCategory: (id: string, direction: 'up' | 'down') => void;
  addCategory: (name: string, description?: string) => void;
  toggleCategoryVisibility: (id: string) => void;
  resetCategoriesToDefault: () => void;

  // Multi-Tab Studio System
  setActiveTab: (tabId: string) => void;
  closeTab: (tabId: string) => void;
  openCatalogComponentTab: (componentId: string) => void;
  openMixNodeTab: (nodeId: string) => void;
  openFullMixInStudio: () => void;
  openSchemaMapperTab: () => void;
  openReviewAuditTab: () => void;
  openSubmissionTab: (mode: StudioTab['submissionMode']) => void;

  // Catalog & Schema Management
  upsertCatalogComponent: (comp: CatalogComponent) => void;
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
  forkCurrentMix: (newName: string) => void;
  clearCurrentMix: () => void;
  markMixSaved: () => void;

  // Contextual QAQC Prompting
  dismissQaqcPromptAndDefer: () => void;
  openQaqcPickerModal: () => void;
  closeQaqcPickerModal: () => void;
  setExportModalOpen: (open: boolean) => void;

  // Wishlist & Optional Ratings
  addWishlistItem: (item: WishlistItem) => void;
  upvoteWishlistItem: (id: string) => void;
  addCommunityRating: (entry: Omit<CommunityRatingEntry, 'id' | 'created_at'>) => void;
}

const initialDark = safeReadJson<boolean>(STORAGE_KEYS.THEME, true);
if (typeof document !== 'undefined') {
  document.documentElement.classList.toggle('dark', initialDark);
  applyDomainThemeToDocument(DEFAULT_DOMAIN_CONFIG);
}

const storedCategories = safeReadJson<CategoryConfig[] | null>(STORAGE_KEYS.CATEGORIES, null);
const customComponents = safeReadJson<CatalogComponent[]>(STORAGE_KEYS.CUSTOM_COMPONENTS, []);
const customSchemas = safeReadJson<SchemaDefinition[]>(STORAGE_KEYS.CUSTOM_SCHEMAS, []);
const savedMaps = safeReadJson<SavedSchemaMap[]>(STORAGE_KEYS.SAVED_SCHEMA_MAPS, []);
const customMixes = safeReadJson<WorkflowDefinition[]>(STORAGE_KEYS.SAVED_MIXES, []);
const savedActiveMix = safeReadJson<WorkflowDefinition | null>(STORAGE_KEYS.ACTIVE_MIX, null);
const storedWishlist = safeReadJson<WishlistItem[] | null>(STORAGE_KEYS.WISHLIST, null);
const storedRatings = safeReadJson<CommunityRatingEntry[] | null>(STORAGE_KEYS.RATINGS, null);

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

export const useMixStore = create<MixStoreState>((set, get) => {
  const initialMix = savedActiveMix ?? createDefaultStarterMix(DEFAULT_DOMAIN_CONFIG);

  const initialTabs: StudioTab[] = [
    {
      id: 'tab-catalog-grid',
      kind: 'catalog-grid',
      title: 'Track Library',
      accent: 'catalog',
      closable: false,
      categoryFilter: 'ALL',
    },
    {
      id: 'tab-workflow-canvas',
      kind: 'workflow-canvas',
      title: 'My Mix Studio Graph',
      accent: 'mix',
      closable: false,
    },
    {
      id: 'tab-schema-mapper',
      kind: 'schema-mapper',
      title: 'Schema Registry & Mapper',
      accent: 'neutral',
      closable: true,
    },
  ];

  return {
    config: DEFAULT_DOMAIN_CONFIG,
    ruleset: DEFAULT_REVIEW_RULESET,
    darkMode: initialDark,
    leftNavMode: 'components',
    selectedCategory: 'ALL',
    categories: storedCategories ?? DEFAULT_DOMAIN_CONFIG.categories,

    catalog: mergeById(BUNDLED_CATALOG, customComponents),
    schemas: mergeSchemas(BUNDLED_SCHEMAS, customSchemas),
    activeSchemaRef: initialMix.schema_ref || DEFAULT_DOMAIN_CONFIG.defaults.schemaRef,
    activeSchemaVersion: initialMix.schema_version || DEFAULT_DOMAIN_CONFIG.defaults.schemaVersion,
    savedSchemaMaps: savedMaps,

    communityWorkflows: mergeById(BUNDLED_WORKFLOWS, customMixes),
    myMix: initialMix,
    isDirty: false,

    tabs: initialTabs,
    activeTabId: 'tab-catalog-grid',

    pendingQaqcPrompt: null,
    qaqcPickerModalOpen: false,
    deferredQaqcNoticeCount: 0,
    exportModalOpen: false,

    wishlist: storedWishlist ?? (DEFAULT_DOMAIN_CONFIG.wishlistSeedItems ?? []),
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
      const nextTabs: StudioTab[] = hasGrid
        ? tabs.map((t) =>
            t.id === 'tab-catalog-grid'
              ? {
                  ...t,
                  categoryFilter: categoryName,
                  title: categoryName === 'ALL' ? 'Track Library' : categoryName,
                }
              : t
          )
        : [
            {
              id: 'tab-catalog-grid',
              kind: 'catalog-grid',
              title: categoryName === 'ALL' ? 'Track Library' : categoryName,
              accent: 'catalog',
              closable: false,
              categoryFilter: categoryName,
            },
            ...tabs,
          ];
      set({
        leftNavMode: 'components',
        selectedCategory: categoryName,
        tabs: nextTabs,
        activeTabId: 'tab-catalog-grid',
      });
    },

    swapDomainConfig: (newConfig) => {
      applyDomainThemeToDocument(newConfig);
      const matchingSchema = get().schemas.find(
        (s) =>
          s.schema_ref === newConfig.defaults.schemaRef &&
          s.schema_version === newConfig.defaults.schemaVersion
      );
      set({
        config: newConfig,
        categories: newConfig.categories,
        selectedCategory: 'ALL',
        wishlist: newConfig.wishlistSeedItems ?? [],
        activeSchemaRef: matchingSchema
          ? matchingSchema.schema_ref
          : get().activeSchemaRef,
        activeSchemaVersion: matchingSchema
          ? matchingSchema.schema_version
          : get().activeSchemaVersion,
      });
    },

    resetDomainConfig: () => {
      applyDomainThemeToDocument(DEFAULT_DOMAIN_CONFIG);
      safeWriteJson(STORAGE_KEYS.CATEGORIES, DEFAULT_DOMAIN_CONFIG.categories);
      set({
        config: DEFAULT_DOMAIN_CONFIG,
        categories: DEFAULT_DOMAIN_CONFIG.categories,
        selectedCategory: 'ALL',
        wishlist: storedWishlist ?? (DEFAULT_DOMAIN_CONFIG.wishlistSeedItems ?? []),
        activeSchemaRef: DEFAULT_DOMAIN_CONFIG.defaults.schemaRef,
        activeSchemaVersion: DEFAULT_DOMAIN_CONFIG.defaults.schemaVersion,
      });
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

    renameCategory: (id, newName) => {
      const trimmed = newName.trim();
      if (!trimmed) return;
      const oldCat = get().categories.find((c) => c.id === id);
      const updated = get().categories.map((c) => (c.id === id ? { ...c, name: trimmed } : c));
      safeWriteJson(STORAGE_KEYS.CATEGORIES, updated);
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
      safeWriteJson(STORAGE_KEYS.CATEGORIES, reindexed);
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
      const updated = [...get().categories, next];
      safeWriteJson(STORAGE_KEYS.CATEGORIES, updated);
      set({ categories: updated });
    },

    toggleCategoryVisibility: (id) => {
      const updated = get().categories.map((c) =>
        c.id === id ? { ...c, visible: !c.visible } : c
      );
      safeWriteJson(STORAGE_KEYS.CATEGORIES, updated);
      set({ categories: updated });
    },

    resetCategoriesToDefault: () => {
      const defaults = get().config.categories;
      safeWriteJson(STORAGE_KEYS.CATEGORIES, defaults);
      set({ categories: defaults, selectedCategory: 'ALL' });
    },

    setActiveTab: (tabId) => set({ activeTabId: tabId }),

    closeTab: (tabId) => {
      const { tabs, activeTabId } = get();
      const target = tabs.find((t) => t.id === tabId);
      if (!target || !target.closable) return;
      const remaining = tabs.filter((t) => t.id !== tabId);
      const nextActive =
        activeTabId === tabId
          ? remaining[remaining.length - 1]?.id ?? 'tab-catalog-grid'
          : activeTabId;
      set({ tabs: remaining, activeTabId: nextActive });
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
        title: `${node.label_override || comp.short_name} (Mix)`,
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
          title: 'My Mix Studio Graph',
          accent: 'mix',
          closable: false,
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
          title: 'Schema Registry & Mapper',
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
          title: 'Review Mix & Dry-Run',
          accent: 'mix',
          closable: true,
        };
        set({ tabs: [...get().tabs, tab], activeTabId: tabId });
      }
    },

    openSubmissionTab: (mode = 'component') => {
      const labels: Record<NonNullable<StudioTab['submissionMode']>, string> = {
        component: 'New Component Builder',
        workflow: 'Share Mix to Community',
        wishlist: 'Wishlist Request',
        'json-import': 'Upload / Paste JSON',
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
      const nextCatalog = mergeById(get().catalog, [comp]);
      const extraOnly = nextCatalog.filter(
        (c) => !BUNDLED_CATALOG.some((b) => b.id === c.id) || JSON.stringify(c) !== JSON.stringify(BUNDLED_CATALOG.find((b) => b.id === c.id))
      );
      safeWriteJson(STORAGE_KEYS.CUSTOM_COMPONENTS, extraOnly);
      set({ catalog: nextCatalog });
    },

    setActiveSchema: (schemaRef, schemaVersion) => {
      const updatedMix: WorkflowDefinition = {
        ...get().myMix,
        schema_ref: schemaRef,
        schema_version: schemaVersion,
        updated_at: new Date().toISOString(),
      };
      safeWriteJson(STORAGE_KEYS.ACTIVE_MIX, updatedMix);
      set({
        activeSchemaRef: schemaRef,
        activeSchemaVersion: schemaVersion,
        myMix: updatedMix,
        isDirty: true,
      });
    },

    upsertSchemaDefinition: (schema) => {
      const nextSchemas = mergeSchemas(get().schemas, [schema]);
      const customOnly = nextSchemas.filter(
        (s) =>
          !BUNDLED_SCHEMAS.some(
            (b) => b.schema_ref === s.schema_ref && b.schema_version === s.schema_version
          )
      );
      safeWriteJson(STORAGE_KEYS.CUSTOM_SCHEMAS, customOnly);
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
      safeWriteJson(STORAGE_KEYS.ACTIVE_MIX, nextMix);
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
      const next = [entry, ...get().savedSchemaMaps];
      safeWriteJson(STORAGE_KEYS.SAVED_SCHEMA_MAPS, next);
      set({ savedSchemaMaps: next });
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
      safeWriteJson(STORAGE_KEYS.ACTIVE_MIX, nextMix);
      set({
        myMix: nextMix,
        activeSchemaRef: found.schema_ref,
        activeSchemaVersion: found.schema_version,
        isDirty: true,
      });
    },

    addComponentToMix: (componentId, opts) => {
      const { catalog, myMix } = get();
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

      // Contextual QAQC check: check if component declares linked_qaqc not yet present in mix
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

      safeWriteJson(STORAGE_KEYS.ACTIVE_MIX, nextMix);
      set({
        myMix: nextMix,
        pendingQaqcPrompt: qaqcPrompt,
        isDirty: true,
      });
      return newNodeId;
    },

    removeNodeFromMix: (nodeId) => {
      const { myMix, tabs, activeTabId, pendingQaqcPrompt } = get();
      const nextNodes = myMix.nodes.filter((n) => n.node_id !== nodeId);
      const nextEdges = myMix.edges.filter((e) => e.source !== nodeId && e.target !== nodeId);
      const nextMix: WorkflowDefinition = {
        ...myMix,
        nodes: nextNodes,
        edges: nextEdges,
        updated_at: new Date().toISOString(),
      };
      const filteredTabs = tabs.filter((t) => t.nodeId !== nodeId);
      safeWriteJson(STORAGE_KEYS.ACTIVE_MIX, nextMix);
      set({
        myMix: nextMix,
        tabs: filteredTabs,
        activeTabId: filteredTabs.some((t) => t.id === activeTabId)
          ? activeTabId
          : 'tab-workflow-canvas',
        pendingQaqcPrompt:
          pendingQaqcPrompt?.sourceNodeId === nodeId ? null : pendingQaqcPrompt,
        isDirty: true,
      });
    },

    updateNodePosition: (nodeId, position) => {
      const nextNodes = get().myMix.nodes.map((n) =>
        n.node_id === nodeId ? { ...n, position } : n
      );
      const nextMix = { ...get().myMix, nodes: nextNodes };
      safeWriteJson(STORAGE_KEYS.ACTIVE_MIX, nextMix);
      set({ myMix: nextMix, isDirty: true });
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
      safeWriteJson(STORAGE_KEYS.ACTIVE_MIX, nextMix);
      set({ myMix: nextMix, isDirty: true });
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
      safeWriteJson(STORAGE_KEYS.ACTIVE_MIX, nextMix);
      set({ myMix: nextMix, isDirty: true });
    },

    deleteMixEdge: (edgeId) => {
      const nextMix: WorkflowDefinition = {
        ...get().myMix,
        edges: get().myMix.edges.filter((e) => e.id !== edgeId),
        updated_at: new Date().toISOString(),
      };
      safeWriteJson(STORAGE_KEYS.ACTIVE_MIX, nextMix);
      set({ myMix: nextMix, isDirty: true });
    },

    runAutoLayoutOnMix: () => {
      const catalogMap = new Map(get().catalog.map((c) => [c.id, c]));
      const laidOut = autoLayoutWorkflowNodes(get().myMix.nodes, get().myMix.edges, catalogMap);
      const nextMix = {
        ...get().myMix,
        nodes: laidOut,
        updated_at: new Date().toISOString(),
      };
      safeWriteJson(STORAGE_KEYS.ACTIVE_MIX, nextMix);
      set({ myMix: nextMix, isDirty: true });
    },

    updateMixMetadata: (patch) => {
      const nextMix: WorkflowDefinition = {
        ...get().myMix,
        ...patch,
        updated_at: new Date().toISOString(),
      };
      safeWriteJson(STORAGE_KEYS.ACTIVE_MIX, nextMix);
      set({ myMix: nextMix, isDirty: true });
    },

    loadWorkflowIntoMix: (workflow) => {
      const cloned = JSON.parse(JSON.stringify(workflow)) as WorkflowDefinition;
      const schemaExists = get().schemas.some(
        (s) => s.schema_ref === cloned.schema_ref && s.schema_version === cloned.schema_version
      );
      safeWriteJson(STORAGE_KEYS.ACTIVE_MIX, cloned);
      set({
        myMix: cloned,
        activeSchemaRef: schemaExists ? cloned.schema_ref : get().activeSchemaRef,
        activeSchemaVersion: schemaExists ? cloned.schema_version : get().activeSchemaVersion,
        pendingQaqcPrompt: null,
        isDirty: false,
      });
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
      const extraOnly = nextCommunity.filter(
        (w) => !BUNDLED_WORKFLOWS.some((b) => b.id === w.id)
      );
      safeWriteJson(STORAGE_KEYS.SAVED_MIXES, extraOnly);
      safeWriteJson(STORAGE_KEYS.ACTIVE_MIX, forked);
      set({
        myMix: forked,
        communityWorkflows: nextCommunity,
        isDirty: false,
      });
    },

    clearCurrentMix: () => {
      const empty: WorkflowDefinition = {
        id: `custom-mix-${Date.now().toString(36)}-v1`,
        name: 'Untitled Acoustic Mix',
        version: '1.0.0',
        description: 'Build your workflow by adding tracks from the Catalog.',
        author: '',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        schema_ref: get().activeSchemaRef,
        schema_version: get().activeSchemaVersion,
        tags: [],
        nodes: [],
        edges: [],
        schema_mappings: [],
      };
      safeWriteJson(STORAGE_KEYS.ACTIVE_MIX, empty);
      set({ myMix: empty, pendingQaqcPrompt: null, isDirty: false });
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

    addWishlistItem: (item) => {
      const next = [item, ...get().wishlist];
      safeWriteJson(STORAGE_KEYS.WISHLIST, next);
      set({ wishlist: next });
    },

    upvoteWishlistItem: (id) => {
      const next = get().wishlist.map((w) =>
        w.id === id ? { ...w, upvotes: w.upvotes + 1 } : w
      );
      safeWriteJson(STORAGE_KEYS.WISHLIST, next);
      set({ wishlist: next });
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

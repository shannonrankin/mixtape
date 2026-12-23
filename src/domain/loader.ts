import type {
  CatalogComponent,
  ColorScheme,
  DisciplineId,
  ExploreRulesetFile,
  ExploreStarterTemplate,
  ExtensionRegistry,
  MixtapeConfig,
  ReviewRuleset,
  SampleManifest,
  SchemaDefinition,
  ThemeDefinition,
  ThemesRegistry,
  WorkflowDefinition
} from '../types/mixtape';

import rootConfigJson from '../../mixtape.config.json';
import themesRegistryJson from '../../themes/themes.json';
import extensionsRegistryJson from '../../extensions/extensions.json';
import defaultRulesJson from '../../review-rules/default-rules.json';
import exploreRulesJson from '../../review-rules/explore-rules.json';

const profileConfigModules = import.meta.glob('../../profiles/*/config.json', { eager: true }) as Record<
  string,
  { default: Partial<MixtapeConfig> }
>;
const profileManifestModules = import.meta.glob('../../profiles/*/sample-manifests.json', {
  eager: true
}) as Record<string, { default: SampleManifest[] }>;
const profileCatalogModules = import.meta.glob('../../profiles/*/catalog/*.json', { eager: true }) as Record<
  string,
  { default: CatalogComponent }
>;
const profileWorkflowModules = import.meta.glob('../../profiles/*/workflows/*.json', { eager: true }) as Record<
  string,
  { default: WorkflowDefinition }
>;
const profileExploreModules = import.meta.glob('../../profiles/*/explore/*.json', { eager: true }) as Record<
  string,
  { default: ExploreStarterTemplate }
>;
const schemaModules = import.meta.glob('../../schemas/*.json', { eager: true }) as Record<
  string,
  { default: SchemaDefinition }
>;

export interface ProfilePack {
  profileId: string;
  config: MixtapeConfig;
  catalog: CatalogComponent[];
  workflows: WorkflowDefinition[];
  sampleManifests: SampleManifest[];
  exploreTemplates: ExploreStarterTemplate[];
}

export function getRootConfig(): MixtapeConfig {
  return rootConfigJson as unknown as MixtapeConfig;
}

export function getThemesRegistry(): ThemesRegistry {
  return themesRegistryJson as unknown as ThemesRegistry;
}

export function getExtensionsRegistry(): ExtensionRegistry {
  return extensionsRegistryJson as unknown as ExtensionRegistry;
}

export function getDefaultReviewRules(): ReviewRuleset {
  return defaultRulesJson as unknown as ReviewRuleset;
}

export function getExploreReviewRules(): ExploreRulesetFile {
  return exploreRulesJson as unknown as ExploreRulesetFile;
}

export function getAllSchemas(): SchemaDefinition[] {
  return Object.values(schemaModules).map((m) => m.default);
}

export function discoverProfiles(): Record<string, ProfilePack> {
  const root = getRootConfig();
  const packs: Record<string, ProfilePack> = {};

  for (const [pathKey, mod] of Object.entries(profileConfigModules)) {
    const match = pathKey.match(/profiles\/([^/]+)\/config\.json$/);
    if (!match) continue;
    const profileId = match[1];
    const partial = mod.default;

    const mergedConfig: MixtapeConfig = {
      ...root,
      ...partial,
      profileId,
      allowlistDomains: partial.allowlistDomains ?? root.allowlistDomains ?? [],
      features: { ...(root.features ?? {}), ...(partial.features ?? {}) },
      branding: {
        ...root.branding,
        ...(partial.branding ?? {}),
        panels: {
          ...root.branding.panels,
          ...(partial.branding?.panels ?? {})
        }
      }
    };

    const catalog: CatalogComponent[] = [];
    for (const [catPath, catMod] of Object.entries(profileCatalogModules)) {
      if (catPath.includes(`/profiles/${profileId}/catalog/`)) {
        catalog.push(catMod.default);
      }
    }

    const workflows: WorkflowDefinition[] = [];
    for (const [wfPath, wfMod] of Object.entries(profileWorkflowModules)) {
      if (wfPath.includes(`/profiles/${profileId}/workflows/`)) {
        workflows.push(wfMod.default);
      }
    }

    let sampleManifests: SampleManifest[] = [];
    for (const [manPath, manMod] of Object.entries(profileManifestModules)) {
      if (manPath.includes(`/profiles/${profileId}/sample-manifests.json`)) {
        sampleManifests = manMod.default;
      }
    }

    const exploreTemplates: ExploreStarterTemplate[] = [];
    for (const [expPath, expMod] of Object.entries(profileExploreModules)) {
      if (expPath.includes(`/profiles/${profileId}/explore/`)) {
        exploreTemplates.push(expMod.default);
      }
    }

    packs[profileId] = {
      profileId,
      config: mergedConfig,
      catalog,
      workflows,
      sampleManifests,
      exploreTemplates
    };
  }

  return packs;
}

function hexToRgbChannels(hex: string): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return `${r} ${g} ${b}`;
  }
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return '15 23 42';
  return `${(num >> 16) & 255} ${(num >> 8) & 255} ${num & 255}`;
}

export function applyThemeToDom(
  theme: ThemeDefinition,
  discipline: DisciplineId,
  colorScheme: ColorScheme = 'day'
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isNight = colorScheme === 'night';

  const nightSurfaceByTheme: Record<
    string,
    { bgCanvas: string; bgSurface: string; bgSubtle: string; textInk: string; textMuted: string; borderColor: string }
  > = {
    'risograph-reef': {
      bgCanvas: '#0b1220',
      bgSurface: '#111a2e',
      bgSubtle: '#1a2640',
      textInk: '#f8fafc',
      textMuted: '#94a3b8',
      borderColor: '#2d3f5e'
    },
    'minimalist-canopy': {
      bgCanvas: '#0c1512',
      bgSurface: '#13201b',
      bgSubtle: '#1c2e27',
      textInk: '#f1f5f9',
      textMuted: '#94a3b8',
      borderColor: '#2d443b'
    },
    'pop-art-camera-trap': {
      bgCanvas: '#0f1015',
      bgSurface: '#181a22',
      bgSubtle: '#232632',
      textInk: '#fafafa',
      textMuted: '#a1a1aa',
      borderColor: '#e2e8f0'
    },
    'playful-field-notebook': {
      bgCanvas: '#13101d',
      bgSurface: '#1c172b',
      bgSubtle: '#27203b',
      textInk: '#faf5ff',
      textMuted: '#a8a2b8',
      borderColor: '#3d3359'
    }
  };

  const nightPalette = nightSurfaceByTheme[theme.id] ?? nightSurfaceByTheme['risograph-reef'];

  const entries: [string, string][] = [
    ['--mt-bg-canvas', isNight ? nightPalette.bgCanvas : theme.colors.bgCanvas],
    ['--mt-bg-surface', isNight ? nightPalette.bgSurface : theme.colors.bgSurface],
    ['--mt-bg-subtle', isNight ? nightPalette.bgSubtle : theme.colors.bgSubtle],
    ['--mt-text-ink', isNight ? nightPalette.textInk : theme.colors.textInk],
    ['--mt-text-muted', isNight ? nightPalette.textMuted : theme.colors.textMuted],
    ['--mt-accent-primary', theme.colors.accentPrimary],
    ['--mt-accent-secondary', theme.colors.accentSecondary],
    ['--mt-accent-tertiary', theme.colors.accentTertiary],
    ['--mt-border-color', isNight ? nightPalette.borderColor : theme.colors.borderColor]
  ];
  for (const [cssVar, hex] of entries) {
    root.style.setProperty(cssVar, hex);
    root.style.setProperty(`${cssVar}-rgb`, hexToRgbChannels(hex));
  }
  root.style.setProperty('--mt-border-width', `${theme.borderWidthPx}px`);
  root.style.setProperty('--mt-border-radius', `${theme.borderRadiusPx}px`);
  root.dataset.mtTheme = theme.id;
  root.dataset.mtGrain = theme.grainStyle;
  root.dataset.mtProgress = theme.progressStyle;
  root.dataset.mtBadge = theme.badgeStyle;
  root.dataset.mtDiscipline = discipline;
  root.dataset.mtScheme = colorScheme;
  if (isNight) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}

import { scanObjectForSecrets } from '../review-engine';

const MAX_SHARED_WORKFLOW_BYTES = 2 * 1024 * 1024; // 2 MB cap to prevent large object downloads via ?loadUrl=

export async function fetchSharedWorkflowFromUrl(
  rawUrl: string,
  allowlistDomains: string[]
): Promise<{ workflow?: WorkflowDefinition; error?: string }> {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') {
      return { error: 'Shared ?loadUrl= must use HTTPS.' };
    }
    const allowed = allowlistDomains.map((d) => d.toLowerCase());
    if (!allowed.includes(parsed.hostname.toLowerCase())) {
      return {
        error: `Domain "${parsed.hostname}" is not in allowlistDomains (${allowlistDomains.join(', ')}).`
      };
    }
    const resp = await fetch(parsed.toString(), { method: 'GET', credentials: 'omit' });
    if (!resp.ok) {
      return { error: `Failed to fetch shared workflow (HTTP ${resp.status}).` };
    }
    const contentLen = Number(resp.headers.get('content-length') || '0');
    if (contentLen > MAX_SHARED_WORKFLOW_BYTES) {
      return { error: 'Rejected ?loadUrl= response exceeding 2 MB workflow JSON cap.' };
    }
    const rawText = await resp.text();
    if (rawText.length > MAX_SHARED_WORKFLOW_BYTES) {
      return { error: 'Rejected ?loadUrl= payload exceeding 2 MB workflow JSON cap.' };
    }
    const data = JSON.parse(rawText) as WorkflowDefinition;
    if (!data || !Array.isArray(data.nodes) || !Array.isArray(data.edges) || !data.schema_ref) {
      return { error: 'Fetched JSON is not a valid MixTape WorkflowDefinition.' };
    }
    const secretHits = scanObjectForSecrets(data);
    if (secretHits.length > 0) {
      return { error: `Blocked ?loadUrl= payload due to hygiene check: ${secretHits[0]}` };
    }
    return { workflow: data };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Invalid ?loadUrl= parameter.' };
  }
}

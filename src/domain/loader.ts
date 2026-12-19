import type {
  CatalogComponent,
  DisciplineId,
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

    packs[profileId] = {
      profileId,
      config: mergedConfig,
      catalog,
      workflows,
      sampleManifests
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

export function applyThemeToDom(theme: ThemeDefinition, discipline: DisciplineId): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const entries: [string, string][] = [
    ['--mt-bg-canvas', theme.colors.bgCanvas],
    ['--mt-bg-surface', theme.colors.bgSurface],
    ['--mt-bg-subtle', theme.colors.bgSubtle],
    ['--mt-text-ink', theme.colors.textInk],
    ['--mt-text-muted', theme.colors.textMuted],
    ['--mt-accent-primary', theme.colors.accentPrimary],
    ['--mt-accent-secondary', theme.colors.accentSecondary],
    ['--mt-accent-tertiary', theme.colors.accentTertiary],
    ['--mt-border-color', theme.colors.borderColor]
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

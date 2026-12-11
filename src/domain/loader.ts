import rawRootConfig from '../../mixtape.config.json';
import rawNoaaConfig from '../../profiles/noaa-pam/config.json';
import rawEdnaConfig from '../../profiles/edna-demo/config.json';
import rawDefaultRules from '../../review-rules/default-rules.json';
import { ReviewRuleset } from '../review-engine';
import {
  CatalogComponent,
  MixtapeConfig,
  ProfileId,
  SchemaDefinition,
  WorkflowDefinition,
} from '../types/mixtape';

// Root /catalog, /schemas, /workflows (NOAA PAM reference collection + global schemas)
const rootCatalogModules = import.meta.glob<{ default: CatalogComponent }>(
  '../../catalog/*.json',
  { eager: true }
);
const starterCatalogModules = import.meta.glob<{ default: CatalogComponent }>(
  '../../profiles/template-starter/catalog/*.json',
  { eager: true }
);
const ednaCatalogModules = import.meta.glob<{ default: CatalogComponent }>(
  '../../profiles/edna-demo/catalog/*.json',
  { eager: true }
);

const rootSchemaModules = import.meta.glob<{ default: SchemaDefinition }>(
  '../../schemas/*.json',
  { eager: true }
);

const rootWorkflowModules = import.meta.glob<{ default: WorkflowDefinition }>(
  '../../workflows/*.json',
  { eager: true }
);
const starterWorkflowModules = import.meta.glob<{ default: WorkflowDefinition }>(
  '../../profiles/template-starter/workflows/*.json',
  { eager: true }
);
const ednaWorkflowModules = import.meta.glob<{ default: WorkflowDefinition }>(
  '../../profiles/edna-demo/workflows/*.json',
  { eager: true }
);

export const STARTER_TEMPLATE_CONFIG: MixtapeConfig = rawRootConfig as unknown as MixtapeConfig;
export const NOAA_PAM_CONFIG: MixtapeConfig = rawNoaaConfig as unknown as MixtapeConfig;
export const EDNA_DEMO_CONFIG: MixtapeConfig = rawEdnaConfig as unknown as MixtapeConfig;

// Backwards-compatible aliases for tests & external consumers
export const DEFAULT_DOMAIN_CONFIG: MixtapeConfig = NOAA_PAM_CONFIG;
export const EDNA_EXAMPLE_CONFIG: MixtapeConfig = EDNA_DEMO_CONFIG;
export const DEFAULT_REVIEW_RULESET: ReviewRuleset = rawDefaultRules as unknown as ReviewRuleset;

const noaaCatalog = Object.values(rootCatalogModules)
  .map((m) => m.default)
  .sort((a, b) => a.short_name.localeCompare(b.short_name));

const starterCatalog = Object.values(starterCatalogModules)
  .map((m) => m.default)
  .sort((a, b) => a.short_name.localeCompare(b.short_name));

const ednaCatalog = Object.values(ednaCatalogModules)
  .map((m) => m.default)
  .sort((a, b) => a.short_name.localeCompare(b.short_name));

const allSchemas = Object.values(rootSchemaModules)
  .map((m) => m.default)
  .sort((a, b) =>
    `${a.schema_ref}@${a.schema_version}`.localeCompare(`${b.schema_ref}@${b.schema_version}`)
  );

const noaaWorkflows = Object.values(rootWorkflowModules)
  .map((m) => m.default)
  .sort((a, b) => a.name.localeCompare(b.name));

const starterWorkflows = Object.values(starterWorkflowModules)
  .map((m) => m.default)
  .sort((a, b) => a.name.localeCompare(b.name));

const ednaWorkflows = Object.values(ednaWorkflowModules)
  .map((m) => m.default)
  .sort((a, b) => a.name.localeCompare(b.name));

export const BUNDLED_CATALOG: CatalogComponent[] = noaaCatalog;
export const BUNDLED_SCHEMAS: SchemaDefinition[] = allSchemas;
export const BUNDLED_WORKFLOWS: WorkflowDefinition[] = noaaWorkflows;

export interface DomainProfilePack {
  id: ProfileId;
  badge: string;
  label: string;
  summary: string;
  config: MixtapeConfig;
  catalog: CatalogComponent[];
  schemas: SchemaDefinition[];
  workflows: WorkflowDefinition[];
}

export const PROFILE_PACKS: Record<Exclude<ProfileId, 'custom'>, DomainProfilePack> = {
  'template-starter': {
    id: 'template-starter',
    badge: 'Default',
    label: 'Starter Template (Ready to Build)',
    summary: 'Clean slate for new research groups to define categories, schemas, and components.',
    config: STARTER_TEMPLATE_CONFIG,
    catalog: starterCatalog,
    schemas: allSchemas.filter((s) => s.schema_ref === 'open-science-starter'),
    workflows: starterWorkflows,
  },
  'edna-demo': {
    id: 'edna-demo',
    badge: 'Demo',
    label: 'Marine eDNA & Metabarcoding',
    summary: 'Interactive non-acoustic showcase with 12S amplicon tracks & Darwin Core schema.',
    config: EDNA_DEMO_CONFIG,
    catalog: ednaCatalog,
    schemas: allSchemas.filter((s) => s.schema_ref === 'miuvig-edna-schema'),
    workflows: ednaWorkflows,
  },
  'noaa-pam': {
    id: 'noaa-pam',
    badge: 'Domain Pack',
    label: 'NOAA Fisheries PAM',
    summary: 'Full passive acoustic monitoring library, HARP .x.flac, and NMFS Annotation DB v6.',
    config: NOAA_PAM_CONFIG,
    catalog: noaaCatalog,
    schemas: allSchemas.filter((s) => s.schema_ref === 'noaa-pam-schema'),
    workflows: noaaWorkflows,
  },
};

export function resolveInitialProfileId(): Exclude<ProfileId, 'custom'> {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('profile');
    if (q === 'noaa-pam' || q === 'edna-demo' || q === 'template-starter') {
      return q;
    }
  }
  const cfgProfile = STARTER_TEMPLATE_CONFIG.activeProfile;
  if (cfgProfile === 'noaa-pam' || cfgProfile === 'edna-demo' || cfgProfile === 'template-starter') {
    return cfgProfile;
  }
  return 'template-starter';
}

/**
 * Returns true if this deployment is running as an unconfigured/upstream template preview,
 * preventing visitors from accidentally opening GitHub Issues/Wishlist items against the
 * upstream template repository while still allowing full local exploration & file exports.
 */
export function isTemplateSandboxLocked(config: MixtapeConfig): boolean {
  if (config.templateSandboxMode === true) return true;
  const owner = config.repository?.owner ?? '';
  if (!owner || owner === 'YOUR_GITHUB_ORG_OR_USER') return true;
  return false;
}

function hexToRgbTriplet(hex: string | undefined, fallback: string): string {
  if (!hex || !/^#?[0-9a-fA-F]{6}$/.test(hex.trim())) return fallback;
  const clean = hex.trim().replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r} ${g} ${b}`;
}

export function applyDomainThemeToDocument(config: MixtapeConfig): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const catRgb =
    config.branding.panels.catalog.accentRgb ||
    hexToRgbTriplet(config.branding.panels.catalog.accentHex, '14 165 233');
  const mixRgb =
    config.branding.panels.mix.accentRgb ||
    hexToRgbTriplet(config.branding.panels.mix.accentHex, '245 158 11');

  root.style.setProperty('--color-catalog-50', catRgb);
  root.style.setProperty('--color-catalog-100', catRgb);
  root.style.setProperty('--color-catalog-400', catRgb);
  root.style.setProperty('--color-catalog-500', catRgb);
  root.style.setProperty('--color-catalog-600', catRgb);
  root.style.setProperty('--color-catalog-700', catRgb);

  root.style.setProperty('--color-mix-50', mixRgb);
  root.style.setProperty('--color-mix-100', mixRgb);
  root.style.setProperty('--color-mix-400', mixRgb);
  root.style.setProperty('--color-mix-500', mixRgb);
  root.style.setProperty('--color-mix-600', mixRgb);
  root.style.setProperty('--color-mix-700', mixRgb);

  document.title = `${config.branding.appName} — ${config.branding.domainTitle}`;
}

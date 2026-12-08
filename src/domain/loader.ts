import rawDefaultConfig from '../../mixtape.config.json';
import rawEdnaExampleConfig from '../../examples/edna-biodiversity.config.json';
import rawDefaultRules from '../../review-rules/default-rules.json';
import { ReviewRuleset } from '../review-engine';
import {
  CatalogComponent,
  MixtapeConfig,
  SchemaDefinition,
  WorkflowDefinition,
} from '../types/mixtape';

const catalogModules = import.meta.glob<{ default: CatalogComponent }>('../../catalog/*.json', {
  eager: true,
});
const schemaModules = import.meta.glob<{ default: SchemaDefinition }>('../../schemas/*.json', {
  eager: true,
});
const workflowModules = import.meta.glob<{ default: WorkflowDefinition }>(
  '../../workflows/*.json',
  { eager: true }
);

export const DEFAULT_DOMAIN_CONFIG: MixtapeConfig = rawDefaultConfig as unknown as MixtapeConfig;
export const EDNA_EXAMPLE_CONFIG: MixtapeConfig = rawEdnaExampleConfig as unknown as MixtapeConfig;
export const DEFAULT_REVIEW_RULESET: ReviewRuleset = rawDefaultRules as unknown as ReviewRuleset;

export const BUNDLED_CATALOG: CatalogComponent[] = Object.values(catalogModules)
  .map((m) => m.default)
  .sort((a, b) => a.short_name.localeCompare(b.short_name));

export const BUNDLED_SCHEMAS: SchemaDefinition[] = Object.values(schemaModules)
  .map((m) => m.default)
  .sort((a, b) => `${a.schema_ref}@${a.schema_version}`.localeCompare(`${b.schema_ref}@${b.schema_version}`));

export const BUNDLED_WORKFLOWS: WorkflowDefinition[] = Object.values(workflowModules)
  .map((m) => m.default)
  .sort((a, b) => a.name.localeCompare(b.name));

function hexToRgbTriplet(hex: string | undefined, fallback: string): string {
  if (!hex || !/^#?[0-9a-fA-F]{6}$/.test(hex.trim())) return fallback;
  const clean = hex.trim().replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r} ${g} ${b}`;
}

/**
 * Applies domain theme variables from mixtape.config.json onto :root so swapping
 * mixtape.config.json immediately re-themes Catalog tabs, My Mix tabs, and badges.
 */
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

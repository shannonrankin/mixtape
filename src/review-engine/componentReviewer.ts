import { CatalogComponent, SchemaDefinition } from '../types/mixtape';
import { scanObjectForSecrets } from './secretScanner';
import {
  ComponentReviewReport,
  FairDimension,
  ReviewFinding,
  ReviewRuleset,
  ReviewScorerPlugin,
  RuleDefinition,
} from './types';

const registeredPlugins: ReviewScorerPlugin[] = [];

export function registerReviewScorerPlugin(plugin: ReviewScorerPlugin): void {
  const existingIdx = registeredPlugins.findIndex((p) => p.id === plugin.id);
  if (existingIdx >= 0) {
    registeredPlugins[existingIdx] = plugin;
  } else {
    registeredPlugins.push(plugin);
  }
}

export function getRegisteredReviewPlugins(): readonly ReviewScorerPlugin[] {
  return registeredPlugins;
}

function getNestedValue(obj: unknown, dotPath?: string): unknown {
  if (!dotPath || !obj || typeof obj !== 'object') return undefined;
  return dotPath.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object' && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

function evaluateSingleRule(rule: RuleDefinition, component: CatalogComponent): boolean {
  switch (rule.check) {
    case 'regex': {
      const val = getNestedValue(component, rule.field);
      if (typeof val !== 'string' || !rule.pattern) return false;
      return new RegExp(rule.pattern).test(val.trim());
    }
    case 'min_length': {
      const val = getNestedValue(component, rule.field);
      return typeof val === 'string' && val.trim().length >= (rule.min ?? 1);
    }
    case 'min_items': {
      const val = getNestedValue(component, rule.field);
      return Array.isArray(val) && val.length >= (rule.min ?? 1);
    }
    case 'non_empty': {
      const val = getNestedValue(component, rule.field);
      return typeof val === 'string' ? val.trim().length > 0 : Boolean(val);
    }
    case 'allowed_values': {
      const val = getNestedValue(component, rule.field);
      return typeof val === 'string' && (rule.allowed ?? []).includes(val);
    }
    case 'both_present': {
      return (rule.fields ?? []).every((f) => {
        const v = getNestedValue(component, f);
        return typeof v === 'string' && v.trim().length > 0;
      });
    }
    case 'io_ports_typed': {
      const allPorts = [...(component.inputs ?? []), ...(component.outputs ?? [])];
      if (allPorts.length === 0) return false;
      return allPorts.every(
        (p) =>
          Boolean(p.name?.trim()) &&
          Boolean(p.schema_path?.trim()) &&
          Boolean(p.data_type?.trim())
      );
    }
    case 'qaqc_recommended_for_processing': {
      if ((rule.exempt_categories ?? []).includes(component.category)) {
        return true;
      }
      return Array.isArray(component.linked_qaqc) && component.linked_qaqc.length > 0;
    }
    case 'no_embedded_secrets': {
      return scanObjectForSecrets(component).length === 0;
    }
    default:
      return true;
  }
}

export function reviewComponent(
  component: CatalogComponent,
  ruleset: ReviewRuleset,
  activeSchema?: SchemaDefinition
): ComponentReviewReport {
  const dimensions: FairDimension[] = ['findable', 'accessible', 'interoperable', 'reproducible'];
  const earnedByDim: Record<FairDimension, number> = {
    findable: 0,
    accessible: 0,
    interoperable: 0,
    reproducible: 0,
  };
  const maxByDim: Record<FairDimension, number> = {
    findable: 0,
    accessible: 0,
    interoperable: 0,
    reproducible: 0,
  };

  const findings: ReviewFinding[] = [];

  for (const rule of ruleset.component_rules) {
    const passed = evaluateSingleRule(rule, component);
    maxByDim[rule.dimension] += rule.points;
    if (passed) {
      earnedByDim[rule.dimension] += rule.points;
    }
    findings.push({
      ruleId: rule.id,
      dimension: rule.dimension,
      severity: rule.severity,
      passed,
      title: rule.title,
      message: passed ? `${rule.title} verified.` : rule.message,
      recommendation: rule.recommendation,
    });
  }

  // Schema path resolution bonus check when activeSchema matches schema_ref
  if (activeSchema && component.schema_ref === activeSchema.schema_ref) {
    const knownPaths = new Set(activeSchema.fields.map((f) => f.path));
    const allPorts = [...(component.inputs ?? []), ...(component.outputs ?? [])];
    const unresolved = allPorts.filter((p) => p.schema_path && !knownPaths.has(p.schema_path));
    const versionMatches = component.schema_version === activeSchema.schema_version;

    findings.push({
      ruleId: 'I3-active-schema-path-alignment',
      dimension: 'interoperable',
      severity: unresolved.length > 0 ? 'warning' : 'info',
      passed: unresolved.length === 0 && versionMatches,
      title: `Schema Path Resolution (${activeSchema.schema_ref} @ ${activeSchema.schema_version})`,
      message:
        unresolved.length === 0 && versionMatches
          ? `All ${allPorts.length} port(s) resolve cleanly against ${activeSchema.schema_ref} v${activeSchema.schema_version}.`
          : !versionMatches
            ? `Component targets ${component.schema_ref} v${component.schema_version} while active Studio schema is v${activeSchema.schema_version}.`
            : `Unrecognized schema path(s) in v${activeSchema.schema_version}: ${unresolved.map((u) => u.schema_path).join(', ')}`,
      recommendation:
        'Register custom paths in the Studio Schema Registry or align component ports with canonical schema paths.',
    });
  }

  const dimensionScores: Record<FairDimension, number> = {
    findable: 100,
    accessible: 100,
    interoperable: 100,
    reproducible: 100,
  };

  for (const dim of dimensions) {
    dimensionScores[dim] =
      maxByDim[dim] > 0 ? Math.round((earnedByDim[dim] / maxByDim[dim]) * 100) : 100;
  }

  let weightedScore = 0;
  for (const dim of dimensions) {
    weightedScore += dimensionScores[dim] * (ruleset.dimension_weights[dim] ?? 0.25);
  }

  const customScorerNotes: string[] = [];
  for (const plugin of registeredPlugins) {
    if (plugin.evaluateComponent) {
      const res = plugin.evaluateComponent(component, activeSchema);
      if (res.scoreAdjustment) weightedScore += res.scoreAdjustment;
      if (res.notes.length) customScorerNotes.push(...res.notes);
      if (res.extraFindings?.length) findings.push(...res.extraFindings);
    }
  }

  const overallScore = Math.max(0, Math.min(100, Math.round(weightedScore)));
  const failedFindings = findings.filter((f) => !f.passed);
  const errorCount = failedFindings.filter((f) => f.severity === 'error').length;
  const warningCount = failedFindings.filter((f) => f.severity === 'warning').length;
  const passedCount = findings.filter((f) => f.passed).length;

  let tier: ComponentReviewReport['tier'] = 'incomplete';
  if (errorCount === 0 && overallScore >= ruleset.thresholds.exemplary) {
    tier = 'exemplary';
  } else if (errorCount === 0 && overallScore >= ruleset.thresholds.ready) {
    tier = 'ready';
  } else if (overallScore >= ruleset.thresholds.needs_attention) {
    tier = 'needs_attention';
  }

  return {
    componentId: component.id || 'draft-component',
    rulesetId: ruleset.ruleset_id,
    rulesetVersion: ruleset.version,
    evaluatedAt: new Date().toISOString(),
    overallScore,
    tier,
    dimensionScores,
    findings,
    passedCount,
    warningCount,
    errorCount,
    customScorerNotes,
  };
}

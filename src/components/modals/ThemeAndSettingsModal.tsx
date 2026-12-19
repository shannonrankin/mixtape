import React, { useState } from 'react';
import { Check, Palette, RefreshCw, X } from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import {
  parseSettingsPreservingMandatoryKeys,
  serializeToYaml,
  triggerFileDownload
} from '../../engine/exporters';
import { DisciplineMascotBadge } from '../common/Badges';
import type { CategoryConfig, DisciplineId, ThemeDefinition } from '../../types/mixtape';

type SettingsTarget = 'mix' | 'theme' | 'categories';

export const ThemeAndSettingsModal: React.FC = () => {
  const {
    themeModalOpen,
    setThemeModalOpen,
    themesRegistry,
    activeThemeId,
    activeDiscipline,
    setThemeAndDiscipline,
    upsertCustomTheme,
    categories,
    updateCategories,
    myMix,
    loadWorkflowIntoMix
  } = useMixStore();

  const [targetKind, setTargetKind] = useState<SettingsTarget>('mix');
  const [format, setFormat] = useState<'json' | 'yaml'>('yaml');
  const [editorText, setEditorText] = useState('');
  const [editorStatus, setEditorStatus] = useState<string | null>(null);

  if (!themeModalOpen) return null;

  const activeThemeObj =
    themesRegistry.themes.find((t) => t.id === activeThemeId) ?? themesRegistry.themes[0];

  const getTargetObject = (): Record<string, unknown> => {
    if (targetKind === 'theme') return activeThemeObj as unknown as Record<string, unknown>;
    if (targetKind === 'categories') return { categories } as Record<string, unknown>;
    return myMix as unknown as Record<string, unknown>;
  };

  const targetObj = getTargetObject();
  const currentSerialized =
    format === 'json' ? JSON.stringify(targetObj, null, 2) : serializeToYaml(targetObj);

  const switchTargetOrFormat = (nextTarget: SettingsTarget, nextFmt: 'json' | 'yaml') => {
    setTargetKind(nextTarget);
    setFormat(nextFmt);
    const obj =
      nextTarget === 'theme'
        ? activeThemeObj
        : nextTarget === 'categories'
          ? { categories }
          : myMix;
    setEditorText(nextFmt === 'json' ? JSON.stringify(obj, null, 2) : serializeToYaml(obj));
    setEditorStatus(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Theme Configurator and Canonical Settings"
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="mt-themed-card w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-3.5 border-b border-bordercol bg-subtle/60 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-primary" />
            <div>
              <h2 className="font-extrabold text-base text-ink">
                Theme Configurator, Disciplines & Canonical JSON/YAML Settings
              </h2>
              <p className="text-xs text-muted">
                Springy original palettes + seamless JSON ↔ YAML conversion across Workflows, Themes, and Workspace Categories.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setThemeModalOpen(false)}
            className="p-1.5 rounded-lg hover:bg-surface text-muted"
            aria-label="Close Theme and Settings Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* Discipline Selector */}
          <div className="space-y-2">
            <div className="font-bold text-ink uppercase tracking-wider text-[11px]">
              1. Select Scientific Discipline
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {themesRegistry.disciplines.map((disc) => {
                const selected = activeDiscipline === disc.id;
                return (
                  <button
                    key={disc.id}
                    type="button"
                    onClick={() =>
                      setThemeAndDiscipline(disc.recommendedThemeId, disc.id as DisciplineId)
                    }
                    className={`mt-spring-btn p-2.5 rounded-xl border text-left space-y-1.5 ${
                      selected
                        ? 'border-primary bg-primary/10 ring-2 ring-primary/40'
                        : 'border-bordercol bg-surface hover:border-primary'
                    }`}
                  >
                    <DisciplineMascotBadge discipline={disc.id} />
                    <div className="font-bold text-ink">{disc.label}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4 Joyful Themes */}
          <div className="space-y-2">
            <div className="font-bold text-ink uppercase tracking-wider text-[11px]">
              2. Choose Color Palette & Springy Card Style
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {themesRegistry.themes.map((theme) => {
                const active = activeThemeId === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => setThemeAndDiscipline(theme.id)}
                    className={`mt-spring-btn p-3.5 rounded-2xl border text-left space-y-2 ${
                      active
                        ? 'border-primary ring-2 ring-primary bg-primary/5'
                        : 'border-bordercol bg-surface'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-extrabold text-sm text-ink">{theme.name}</span>
                        <span className="ml-2 text-[11px] text-muted">{theme.subtitle}</span>
                      </div>
                      {active && <Check className="w-4 h-4 text-primary" />}
                    </div>
                    <p className="text-[11px] text-muted">{theme.description}</p>
                    <div className="flex items-center gap-1.5 pt-1">
                      {[
                        theme.colors.bgCanvas,
                        theme.colors.accentPrimary,
                        theme.colors.accentSecondary,
                        theme.colors.accentTertiary
                      ].map((hex) => (
                        <span
                          key={hex}
                          className="w-6 h-6 rounded-full border border-slate-400"
                          style={{ backgroundColor: hex }}
                          title={hex}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Multi-Target Canonical JSON <-> YAML Settings Converter */}
          <div className="space-y-2.5 pt-3 border-t border-bordercol">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-ink uppercase tracking-wider text-[11px]">
                  3. Canonical Settings — JSON ↔ YAML Round-Trip Editor
                </div>
                <p className="text-[11px] text-muted">
                  Mandatory keys (<code>id</code>, <code>version</code>, <code>schema_ref</code>, <code>schema_version</code>, <code>colors</code>) are preserved automatically on edit.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={targetKind}
                  onChange={(e) =>
                    switchTargetOrFormat(e.target.value as SettingsTarget, format)
                  }
                  className="px-2.5 py-1 rounded-lg border border-bordercol bg-subtle font-bold text-xs"
                >
                  <option value="mix">Target: Active Workflow Mix</option>
                  <option value="theme">Target: Active Theme Palette</option>
                  <option value="categories">Target: Workspace Categories</option>
                </select>

                <div className="flex items-center gap-1 bg-subtle p-1 rounded-lg border border-bordercol">
                  <button
                    type="button"
                    onClick={() => switchTargetOrFormat(targetKind, 'yaml')}
                    className={`px-2.5 py-0.5 rounded font-bold ${
                      format === 'yaml' ? 'bg-primary text-white' : 'text-muted'
                    }`}
                  >
                    YAML
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTargetOrFormat(targetKind, 'json')}
                    className={`px-2.5 py-0.5 rounded font-bold ${
                      format === 'json' ? 'bg-primary text-white' : 'text-muted'
                    }`}
                  >
                    JSON
                  </button>
                </div>
              </div>
            </div>

            <textarea
              rows={7}
              value={editorText || currentSerialized}
              onChange={(e) => setEditorText(e.target.value)}
              className="w-full p-3 rounded-xl bg-slate-950 text-emerald-200 font-mono text-[11px]"
            />

            {editorStatus && (
              <div className="text-xs font-semibold text-primary">{editorStatus}</div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const raw = editorText || currentSerialized;
                  if (targetKind === 'mix') {
                    const parsed = parseSettingsPreservingMandatoryKeys(
                      raw,
                      myMix as unknown as Record<string, unknown>,
                      ['id', 'version', 'schema_ref', 'schema_version']
                    );
                    if (parsed.error || !parsed.data) {
                      setEditorStatus(`Error: ${parsed.error}`);
                    } else {
                      loadWorkflowIntoMix(parsed.data as unknown as typeof myMix);
                      setEditorStatus(
                        'Applied workflow settings (mandatory schema_ref/version keys preserved)!'
                      );
                    }
                  } else if (targetKind === 'theme') {
                    const parsed = parseSettingsPreservingMandatoryKeys(
                      raw,
                      activeThemeObj as unknown as Record<string, unknown>,
                      ['id', 'name', 'colors', 'grainStyle', 'progressStyle', 'badgeStyle']
                    );
                    if (parsed.error || !parsed.data) {
                      setEditorStatus(`Error: ${parsed.error}`);
                    } else {
                      upsertCustomTheme(parsed.data as unknown as ThemeDefinition);
                      setEditorStatus('Applied custom theme palette live!');
                    }
                  } else {
                    const parsed = parseSettingsPreservingMandatoryKeys(
                      raw,
                      { categories } as Record<string, unknown>,
                      ['categories']
                    );
                    if (parsed.error || !parsed.data || !Array.isArray(parsed.data.categories)) {
                      setEditorStatus(`Error: ${parsed.error || 'categories must be an array'}`);
                    } else {
                      updateCategories(parsed.data.categories as CategoryConfig[]);
                      setEditorStatus('Applied customized workspace categories!');
                    }
                  }
                }}
                className="mt-spring-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-primary text-white font-bold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Apply Edited {format.toUpperCase()}
              </button>

              <button
                type="button"
                onClick={() =>
                  triggerFileDownload(
                    `mixtape-${targetKind}.${format}`,
                    editorText || currentSerialized
                  )
                }
                className="px-3 py-1.5 rounded-xl border border-bordercol bg-surface font-semibold"
              >
                Download .{format}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

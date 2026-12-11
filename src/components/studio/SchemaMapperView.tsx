import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Database,
  Download,
  ExternalLink,
  FileUp,
  Plus,
  Save,
} from 'lucide-react';
import { triggerBrowserDownload } from '../../engine/exporters';
import { useMixStore } from '../../store/useMixStore';
import { SavedSchemaMap, SchemaDefinition, SchemaField } from '../../types/mixtape';
import { InfoDrawerTrigger } from '../common/InfoToggle';

export const SchemaMapperView: React.FC = () => {
  const {
    config,
    schemas,
    activeSchemaRef,
    activeSchemaVersion,
    setActiveSchema,
    upsertSchemaDefinition,
    myMix,
    catalog,
    updateSchemaMapping,
    savedSchemaMaps,
    saveCurrentSchemaMap,
    applySavedSchemaMap,
  } = useMixStore();

  const [mapSaveName, setMapSaveName] = useState('');
  const [newSchemaModal, setNewSchemaModal] = useState(false);
  const [showFieldDictionary, setShowFieldDictionary] = useState(false);
  const [customRef, setCustomRef] = useState('custom-community-schema');
  const [customVer, setCustomVer] = useState('1.0.0');
  const [customName, setCustomName] = useState('Custom Community Schema');
  const [newFieldPath, setNewFieldPath] = useState('');
  const [newFieldType, setNewFieldType] = useState('application/json');
  const [newFieldDesc, setNewFieldDesc] = useState('');

  const schemaUploadRef = useRef<HTMLInputElement>(null);
  const mapUploadRef = useRef<HTMLInputElement>(null);

  const activeSchema = useMemo(
    () =>
      schemas.find(
        (s) => s.schema_ref === activeSchemaRef && s.schema_version === activeSchemaVersion
      ) ?? schemas[0],
    [schemas, activeSchemaRef, activeSchemaVersion]
  );

  const workflowSchemaRequirements = useMemo(() => {
    const catalogMap = new Map(catalog.map((c) => [c.id, c]));
    const byPath = new Map<
      string,
      {
        schemaPath: string;
        dataTypes: Set<string>;
        usedBySteps: Set<string>;
        directions: Set<'IN' | 'OUT'>;
      }
    >();

    for (const node of myMix.nodes) {
      const comp = catalogMap.get(node.component_id);
      if (!comp) continue;
      for (const inp of comp.inputs) {
        if (!byPath.has(inp.schema_path)) {
          byPath.set(inp.schema_path, {
            schemaPath: inp.schema_path,
            dataTypes: new Set(),
            usedBySteps: new Set(),
            directions: new Set(),
          });
        }
        const entry = byPath.get(inp.schema_path)!;
        entry.dataTypes.add(inp.data_type);
        entry.usedBySteps.add(comp.short_name);
        entry.directions.add('IN');
      }
      for (const out of comp.outputs) {
        if (!byPath.has(out.schema_path)) {
          byPath.set(out.schema_path, {
            schemaPath: out.schema_path,
            dataTypes: new Set(),
            usedBySteps: new Set(),
            directions: new Set(),
          });
        }
        const entry = byPath.get(out.schema_path)!;
        entry.dataTypes.add(out.data_type);
        entry.usedBySteps.add(comp.short_name);
        entry.directions.add('OUT');
      }
    }
    return Array.from(byPath.values());
  }, [myMix.nodes, catalog]);

  const mappingsByPath = useMemo(
    () => new Map(myMix.schema_mappings.map((m) => [m.schema_path, m])),
    [myMix.schema_mappings]
  );

  const handleImportSchemaJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as SchemaDefinition;
        if (parsed.schema_ref && parsed.schema_version && Array.isArray(parsed.fields)) {
          upsertSchemaDefinition(parsed);
        } else {
          alert('Schema JSON must include schema_ref, schema_version, and fields[].');
        }
      } catch {
        alert('Invalid JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImportSchemaMapJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as SavedSchemaMap;
        if (Array.isArray(parsed.mappings)) {
          for (const m of parsed.mappings) {
            updateSchemaMapping(m.schema_path, m.dataset_variable, m.notes);
          }
        } else {
          alert('Expected a Schema Map JSON containing mappings[].');
        }
      } catch {
        alert('Invalid Schema Map JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAddFieldToActiveSchema = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFieldPath.trim()) return;
    const ns = newFieldPath.split('.')[0] || 'custom';
    const addedField: SchemaField = {
      path: newFieldPath.trim(),
      namespace: ns,
      table: ns,
      column: newFieldPath.split('.').slice(1).join('_') || 'value',
      data_type: newFieldType.trim() || 'application/json',
      required: false,
      description: newFieldDesc.trim() || 'User-defined schema path',
    };
    const updatedSchema: SchemaDefinition = {
      ...activeSchema,
      fields: [...activeSchema.fields.filter((f) => f.path !== addedField.path), addedField],
    };
    upsertSchemaDefinition(updatedSchema);
    setNewFieldPath('');
    setNewFieldDesc('');
  };

  if (!activeSchema) return null;

  return (
    <div className="h-full overflow-y-auto p-6 space-y-5">
      {/* Top Box: Clean Active Schema Selector + ⓘ More Information Toggle */}
      <div className="rounded-2xl border border-teal-500/35 bg-gradient-to-r from-teal-500/10 via-slate-500/5 to-transparent p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-teal-500 shrink-0" />
            <h1 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Schema Registry &amp; Mapper
            </h1>
            <InfoDrawerTrigger label="Schema Info & Links">
              <p>{activeSchema.description}</p>
              {config.domainNotes && config.domainNotes.length > 0 && (
                <ul className="list-disc pl-4 space-y-1 pt-1">
                  {config.domainNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              )}
              {config.domainResources && config.domainResources.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {config.domainResources.map((res) => (
                    <a
                      key={res.url}
                      href={res.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={res.description}
                      className="inline-flex items-center gap-1 rounded-lg border border-catalog-500/35 bg-catalog-500/10 px-2.5 py-1 text-[11px] font-semibold text-catalog-700 dark:text-catalog-300 hover:bg-catalog-500/20"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>{res.label}</span>
                    </a>
                  ))}
                </div>
              )}
            </InfoDrawerTrigger>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select Active Schema"
              value={`${activeSchema.schema_ref}@${activeSchema.schema_version}`}
              onChange={(e) => {
                const [r, v] = e.target.value.split('@');
                setActiveSchema(r, v);
              }}
              className="rounded-xl border border-teal-500/40 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-mono font-semibold"
            >
              {schemas.map((s) => (
                <option
                  key={`${s.schema_ref}@${s.schema_version}`}
                  value={`${s.schema_ref}@${s.schema_version}`}
                >
                  {s.name} ({s.schema_ref}@v{s.schema_version})
                </option>
              ))}
            </select>

            <button
              onClick={() => setNewSchemaModal((v) => !v)}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
              New
            </button>

            <button
              onClick={() => schemaUploadRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <FileUp className="w-3.5 h-3.5" />
              Import
            </button>
            <input
              ref={schemaUploadRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportSchemaJson}
              className="hidden"
            />

            <button
              onClick={() =>
                triggerBrowserDownload(
                  `${activeSchema.schema_ref}-v${activeSchema.schema_version}.json`,
                  JSON.stringify(activeSchema, null, 2),
                  'application/json'
                )
              }
              className="inline-flex items-center gap-1 rounded-xl bg-teal-500 hover:bg-teal-600 text-slate-950 font-semibold px-3 py-1.5 text-xs"
            >
              <Download className="w-3.5 h-3.5" />
              Export
            </button>
          </div>
        </div>

        {newSchemaModal && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const forked: SchemaDefinition = {
                id: customRef.trim(),
                schema_ref: customRef.trim(),
                schema_version: customVer.trim(),
                name: customName.trim(),
                organization: config.branding.organization,
                description: 'Custom forked community schema created in MixTape Studio.',
                namespaces: [...activeSchema.namespaces],
                fields: [...activeSchema.fields],
              };
              upsertSchemaDefinition(forked);
              setNewSchemaModal(false);
            }}
            className="rounded-xl border border-teal-500/30 bg-white dark:bg-slate-950 p-3 grid grid-cols-1 md:grid-cols-4 gap-2 text-xs"
          >
            <input
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Schema Display Name"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5"
            />
            <input
              value={customRef}
              onChange={(e) => setCustomRef(e.target.value)}
              placeholder="schema_ref"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 font-mono"
            />
            <input
              value={customVer}
              onChange={(e) => setCustomVer(e.target.value)}
              placeholder="1.0.0"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 font-mono"
            />
            <button
              type="submit"
              className="rounded-lg bg-teal-500 text-slate-950 font-semibold px-3 py-1.5"
            >
              Create Fork
            </button>
          </form>
        )}
      </div>

      {/* Visual Dataset-to-Workflow Field Mapper */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Field Mapping (`{myMix.name}`)
            </h2>
            <InfoDrawerTrigger>
              Bind your dataset columns, cloud bucket prefixes, or local paths to the schema paths required by steps in My Mix. Mapping two different schema paths to the same variable bridges custom connections automatically.
            </InfoDrawerTrigger>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <input
              type="text"
              value={mapSaveName}
              onChange={(e) => setMapSaveName(e.target.value)}
              placeholder="Map name..."
              className="w-32 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs"
            />
            <button
              onClick={() => {
                saveCurrentSchemaMap(mapSaveName);
                setMapSaveName('');
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Save className="w-3.5 h-3.5" />
              Save
            </button>
            {savedSchemaMaps.length > 0 && (
              <select
                aria-label="Load Saved Schema Map"
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) applySavedSchemaMap(e.target.value);
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1.5"
              >
                <option value="">Saved Maps...</option>
                {savedSchemaMaps.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={() => mapUploadRef.current?.click()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <FileUp className="w-3.5 h-3.5" />
              Import Map
            </button>
            <input
              ref={mapUploadRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportSchemaMapJson}
              className="hidden"
            />
            <button
              onClick={() =>
                triggerBrowserDownload(
                  `${myMix.id}-schema-map.json`,
                  JSON.stringify(
                    {
                      id: `${myMix.id}-map`,
                      name: `${myMix.name} Schema Map`,
                      schema_ref: activeSchema.schema_ref,
                      schema_version: activeSchema.schema_version,
                      created_at: new Date().toISOString(),
                      mappings: myMix.schema_mappings,
                    },
                    null,
                    2
                  ),
                  'application/json'
                )
              }
              className="inline-flex items-center gap-1 rounded-lg bg-mix-500 hover:bg-mix-600 text-slate-950 font-semibold px-2.5 py-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Export Map
            </button>
          </div>
        </div>

        {workflowSchemaRequirements.length === 0 ? (
          <p className="text-xs italic text-slate-400">
            Add tracks to My Mix to map their Input/Output schema paths here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-3">Schema Path</th>
                  <th className="py-2 px-3">Steps</th>
                  <th className="py-2 px-3">Dataset Variable / URI / Column</th>
                  <th className="py-2 pl-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {workflowSchemaRequirements.map((req) => {
                  const current = mappingsByPath.get(req.schemaPath);
                  const isRegisteredInSchema = activeSchema.fields.some(
                    (f) => f.path === req.schemaPath
                  );
                  return (
                    <tr key={req.schemaPath}>
                      <td className="py-2.5 pr-3 align-top">
                        <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {req.schemaPath}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {Array.from(req.directions).join('/')} •{' '}
                          {Array.from(req.dataTypes).join(', ')}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 align-top text-slate-600 dark:text-slate-300">
                        {Array.from(req.usedBySteps).join(', ')}
                      </td>
                      <td className="py-2.5 px-3 align-top">
                        <input
                          type="text"
                          value={current?.dataset_variable ?? ''}
                          onChange={(e) =>
                            updateSchemaMapping(req.schemaPath, e.target.value, current?.notes)
                          }
                          placeholder={`Bind path or column...`}
                          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 font-mono text-xs focus:outline-none focus:border-teal-500"
                        />
                      </td>
                      <td className="py-2.5 pl-3 align-top whitespace-nowrap">
                        {current?.dataset_variable?.trim() ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
                            <CheckCircle2 className="w-3 h-3" />
                            Mapped
                          </span>
                        ) : isRegisteredInSchema ? (
                          <span className="rounded-full bg-slate-200 dark:bg-slate-800 px-2 py-0.5 text-[10px] text-slate-500">
                            Unmapped
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-600 dark:text-amber-300">
                            Not in v{activeSchema.schema_version}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Collapsible Schema Field Dictionary (Hidden by default to reduce clutter!) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowFieldDictionary((v) => !v)}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 transition"
        >
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Schema Field Dictionary (`{activeSchema.schema_ref}@v{activeSchema.schema_version}`)
            </span>
            <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-500">
              {activeSchema.fields.length} fields
            </span>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-slate-400 transition-transform ${
              showFieldDictionary ? 'rotate-180' : ''
            }`}
          />
        </button>

        {showFieldDictionary && (
          <div className="p-5 pt-2 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <form
              onSubmit={handleAddFieldToActiveSchema}
              className="grid grid-cols-1 md:grid-cols-4 gap-2 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3 text-xs"
            >
              <input
                value={newFieldPath}
                onChange={(e) => setNewFieldPath(e.target.value)}
                placeholder="field.path"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
              />
              <input
                value={newFieldType}
                onChange={(e) => setNewFieldType(e.target.value)}
                placeholder="MIME type"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono"
              />
              <input
                value={newFieldDesc}
                onChange={(e) => setNewFieldDesc(e.target.value)}
                placeholder="Description"
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
              />
              <button
                type="submit"
                className="rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold px-3 py-1.5"
              >
                + Register Field
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {activeSchema.fields.map((f) => (
                <div
                  key={f.path}
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/50 p-3 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-teal-700 dark:text-teal-300">
                      {f.path}
                    </span>
                    <span className="rounded bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                      {f.data_type}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">{f.description}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

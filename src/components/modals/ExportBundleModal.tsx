import React, { useMemo, useState } from 'react';
import { Check, Code2, Download, FileJson, FileText, Printer, X } from 'lucide-react';
import {
  generateJsonExportBundle,
  generateMarkdownExport,
  generateMarimoNotebookExport,
  openPdfPrintSummary,
  triggerBrowserDownload,
} from '../../engine/exporters';
import { auditWorkflow } from '../../review-engine';
import { useMixStore } from '../../store/useMixStore';

export const ExportBundleModal: React.FC = () => {
  const {
    exportModalOpen,
    setExportModalOpen,
    myMix,
    catalog,
    schemas,
    activeSchemaRef,
    activeSchemaVersion,
    markMixSaved,
  } = useMixStore();

  // JSON and Markdown checked by default per specification
  const [includeJson, setIncludeJson] = useState(true);
  const [includeMd, setIncludeMd] = useState(true);
  const [includeMarimo, setIncludeMarimo] = useState(false);
  const [includePdf, setIncludePdf] = useState(false);
  const [previewTab, setPreviewTab] = useState<'json' | 'md' | 'marimo'>('marimo');

  const activeSchema = useMemo(
    () =>
      schemas.find(
        (s) => s.schema_ref === activeSchemaRef && s.schema_version === activeSchemaVersion
      ) ?? schemas[0],
    [schemas, activeSchemaRef, activeSchemaVersion]
  );

  const audit = useMemo(
    () => auditWorkflow(myMix, catalog, activeSchema),
    [myMix, catalog, activeSchema]
  );

  const jsonOut = useMemo(
    () =>
      exportModalOpen ? generateJsonExportBundle(myMix, catalog, activeSchema, audit) : '',
    [exportModalOpen, myMix, catalog, activeSchema, audit]
  );

  const mdOut = useMemo(
    () => (exportModalOpen ? generateMarkdownExport(myMix, catalog, activeSchema, audit) : ''),
    [exportModalOpen, myMix, catalog, activeSchema, audit]
  );

  const marimoOut = useMemo(
    () =>
      exportModalOpen ? generateMarimoNotebookExport(myMix, catalog, activeSchema) : '',
    [exportModalOpen, myMix, catalog, activeSchema]
  );

  if (!exportModalOpen) return null;

  const baseSlug = myMix.id || 'mixtape-workflow';

  const handleExportSelected = () => {
    if (includeJson) {
      triggerBrowserDownload(`${baseSlug}-bundle.json`, jsonOut, 'application/json');
    }
    if (includeMd) {
      triggerBrowserDownload(`${baseSlug}-provenance.md`, mdOut, 'text/markdown');
    }
    if (includeMarimo) {
      triggerBrowserDownload(`${baseSlug}_marimo.py`, marimoOut, 'text/x-python');
    }
    if (includePdf) {
      openPdfPrintSummary(myMix, catalog, activeSchema, audit);
    }
    markMixSaved();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Multi-Format FAIR Workflow Export Bundle
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Includes workflow graph coordinates, `{activeSchema.schema_ref}@{activeSchema.schema_version}` mappings, component specs, and audit report ({audit.overallHealthScore}/100).
            </p>
          </div>
          <button
            onClick={() => setExportModalOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Format Checkboxes */}
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 border-b border-slate-200 dark:border-slate-800 text-xs">
          {[
            {
              checked: includeJson,
              toggle: () => setIncludeJson((v) => !v),
              icon: <FileJson className="w-4 h-4 text-sky-500" />,
              title: 'JSON Bundle (.json)',
              sub: 'Default • Machine-readable graph, coordinates & audit',
            },
            {
              checked: includeMd,
              toggle: () => setIncludeMd((v) => !v),
              icon: <FileText className="w-4 h-4 text-teal-500" />,
              title: 'Markdown Report (.md)',
              sub: 'Default • Human-readable FAIR provenance & Mermaid diagram',
            },
            {
              checked: includeMarimo,
              toggle: () => setIncludeMarimo((v) => !v),
              icon: <Code2 className="w-4 h-4 text-amber-500" />,
              title: 'Marimo Notebook (.py)',
              sub: 'Reactive Python cells with collapsed mo.accordion() JSON metadata',
            },
            {
              checked: includePdf,
              toggle: () => setIncludePdf((v) => !v),
              icon: <Printer className="w-4 h-4 text-violet-500" />,
              title: 'PDF Summary Report',
              sub: 'Clean print-formatted provenance report (Save as PDF)',
            },
          ].map((item) => (
            <button
              key={item.title}
              type="button"
              onClick={item.toggle}
              className={`text-left rounded-xl border p-3 space-y-1.5 transition ${
                item.checked
                  ? 'border-mix-500 bg-mix-500/10'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between">
                {item.icon}
                <span
                  className={`h-4 w-4 rounded flex items-center justify-center border ${
                    item.checked
                      ? 'bg-mix-500 border-mix-500 text-slate-950'
                      : 'border-slate-400'
                  }`}
                >
                  {item.checked && <Check className="w-3 h-3" />}
                </span>
              </div>
              <div className="font-bold text-slate-900 dark:text-slate-100">{item.title}</div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                {item.sub}
              </p>
            </button>
          ))}
        </div>

        {/* Live Output Artifact Preview */}
        <div className="flex-1 min-h-0 flex flex-col p-5 space-y-2.5 overflow-hidden">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              Live Export Preview:
            </span>
            <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-950 p-0.5 border border-slate-200 dark:border-slate-800">
              {(
                [
                  ['marimo', 'Marimo (.py)'],
                  ['md', 'Markdown (.md)'],
                  ['json', 'JSON (.json)'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setPreviewTab(id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                    previewTab === id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <pre className="flex-1 overflow-auto rounded-xl bg-slate-950 text-slate-200 border border-slate-800 p-4 font-mono text-[11px] leading-relaxed">
            {previewTab === 'json' ? jsonOut : previewTab === 'md' ? mdOut : marimoOut}
          </pre>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-xs text-slate-500">
            Zero credentials or session tokens are ever included in exported files.
          </span>
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setExportModalOpen(false)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium"
            >
              Close
            </button>
            <button
              onClick={handleExportSelected}
              disabled={!includeJson && !includeMd && !includeMarimo && !includePdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-mix-500 hover:bg-mix-600 text-slate-950 font-bold px-5 py-2 text-xs shadow-sm disabled:opacity-40"
            >
              <Download className="w-4 h-4" />
              Download Selected Formats
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

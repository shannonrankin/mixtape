import React, { useMemo, useState } from 'react';
import { ArrowRight, Filter, Plus, Search, Sparkles } from 'lucide-react';
import { reviewComponent } from '../../review-engine';
import { useMixStore } from '../../store/useMixStore';
import { ComponentStatus } from '../../types/mixtape';
import { InfoDrawerTrigger } from '../common/InfoToggle';
import {
  CategoryIllustrationBadge,
  FairScoreBadge,
  StatusPill,
} from '../common/StatusAndCategoryBadges';

export const CatalogGridView: React.FC<{ categoryFilter?: string }> = ({
  categoryFilter = 'ALL',
}) => {
  const {
    catalog,
    ruleset,
    schemas,
    activeSchemaRef,
    activeSchemaVersion,
    openCatalogComponentTab,
    addComponentToMix,
    openSubmissionTab,
  } = useMixStore();

  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ComponentStatus>('ALL');
  const [schemaCompatFilter, setSchemaCompatFilter] = useState<'ALL' | 'EXACT' | 'SAME_REF'>('ALL');
  const [minFairScore, setMinFairScore] = useState<number>(0);

  const activeSchema = useMemo(
    () =>
      schemas.find(
        (s) => s.schema_ref === activeSchemaRef && s.schema_version === activeSchemaVersion
      ) ?? schemas[0],
    [schemas, activeSchemaRef, activeSchemaVersion]
  );

  const enrichedCatalog = useMemo(
    () =>
      catalog.map((comp) => ({
        comp,
        review: reviewComponent(comp, ruleset, activeSchema),
      })),
    [catalog, ruleset, activeSchema]
  );

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return enrichedCatalog.filter(({ comp, review }) => {
      if (categoryFilter !== 'ALL' && comp.category !== categoryFilter) {
        return false;
      }
      if (statusFilter !== 'ALL' && comp.status !== statusFilter) {
        return false;
      }
      if (
        schemaCompatFilter === 'EXACT' &&
        (comp.schema_ref !== activeSchemaRef || comp.schema_version !== activeSchemaVersion)
      ) {
        return false;
      }
      if (schemaCompatFilter === 'SAME_REF' && comp.schema_ref !== activeSchemaRef) {
        return false;
      }
      if (review.overallScore < minFairScore) {
        return false;
      }
      if (!q) return true;

      const haystack = [
        comp.id,
        comp.short_name,
        comp.long_name,
        comp.description,
        comp.category,
        ...comp.keywords,
        ...comp.inputs.map((i) => `${i.name} ${i.schema_path} ${i.data_type}`),
        ...comp.outputs.map((o) => `${o.name} ${o.schema_path} ${o.data_type}`),
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [
    enrichedCatalog,
    categoryFilter,
    statusFilter,
    schemaCompatFilter,
    activeSchemaRef,
    activeSchemaVersion,
    minFairScore,
    keyword,
  ]);

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Search & Filter Toolbar */}
      <div className="shrink-0 border-b border-slate-200 dark:border-slate-800/90 bg-white/80 dark:bg-slate-900/70 px-5 py-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {categoryFilter === 'ALL' ? 'All Workflow Building Blocks' : categoryFilter}
            </h2>
            <InfoDrawerTrigger>
              Click any card to inspect its methodology, citations, and I/O ports in a{' '}
              <strong className="text-catalog-500">Catalog-accented tab</strong>, or click{' '}
              <strong>+ Add to My Mix</strong> to sequence it into your workflow.
            </InfoDrawerTrigger>
          </div>
          <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-mono text-slate-600 dark:text-slate-300">
            {filtered.length} / {catalog.length} tracks
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[210px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Search by keyword, schema path (e.g. core.annotations), MIME type..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-catalog-500"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              aria-label="Filter by Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ComponentStatus)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-catalog-500"
            >
              <option value="ALL">Status: All</option>
              <option value="tested">Tested</option>
              <option value="pilot">Pilot</option>
              <option value="draft">Draft</option>
              <option value="retired">Retired</option>
              <option value="unknown">Unknown</option>
            </select>

            <select
              aria-label="Filter by Schema Compatibility"
              value={schemaCompatFilter}
              onChange={(e) =>
                setSchemaCompatFilter(e.target.value as 'ALL' | 'EXACT' | 'SAME_REF')
              }
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-catalog-500"
            >
              <option value="ALL">Schema: All Versions</option>
              <option value="EXACT">
                Exact ({activeSchemaRef}@{activeSchemaVersion})
              </option>
              <option value="SAME_REF">Family ({activeSchemaRef})</option>
            </select>

            <select
              aria-label="Filter by Minimum FAIR Completeness"
              value={minFairScore}
              onChange={(e) => setMinFairScore(Number(e.target.value))}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:border-catalog-500"
            >
              <option value={0}>FAIR: Any Score</option>
              <option value={70}>FAIR &ge; 70%</option>
              <option value={85}>FAIR &ge; 85%</option>
              <option value={95}>FAIR &ge; 95%</option>
            </select>
          </div>
        </div>
      </div>

      {/* Component Card Grid */}
      <div className="flex-1 overflow-y-auto p-5">
        {filtered.length === 0 ? (
          <div className="h-64 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800 flex flex-col items-center justify-center text-center p-6 space-y-3">
            <Sparkles className="w-8 h-8 text-catalog-500/70" />
            <div>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                No matching tracks in this view
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mt-1">
                Try relaxing your status/schema filters, or author a new Catalog component or Wishlist request.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setKeyword('');
                  setStatusFilter('ALL');
                  setSchemaCompatFilter('ALL');
                  setMinFairScore(0);
                }}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Reset Filters
              </button>
              <button
                onClick={() => openSubmissionTab('component')}
                className="rounded-lg bg-catalog-500 text-white px-3 py-1.5 text-xs font-semibold hover:bg-catalog-600"
              >
                + Author New Component
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
            {filtered.map(({ comp, review }) => {
              const versionMismatch =
                comp.schema_ref !== activeSchemaRef ||
                comp.schema_version !== activeSchemaVersion;

              return (
                <div
                  key={comp.id}
                  onClick={() => openCatalogComponentTab(comp.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') openCatalogComponentTab(comp.id);
                  }}
                  className="group relative rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-slate-900/90 hover:border-catalog-500/60 dark:hover:border-catalog-400/50 p-4 flex flex-col justify-between gap-3.5 shadow-sm hover:shadow-studio transition cursor-pointer"
                >
                  {/* Top Header */}
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <CategoryIllustrationBadge
                          category={comp.category}
                          imageUrl={comp.metadata.image_url}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate group-hover:text-catalog-600 dark:group-hover:text-catalog-400 transition">
                              {comp.short_name}
                            </h3>
                            <span className="font-mono text-[10px] text-slate-400 shrink-0">
                              v{comp.version}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {comp.category}
                          </p>
                        </div>
                      </div>
                      <StatusPill status={comp.status} />
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                      {comp.description}
                    </p>
                  </div>

                  {/* Middle: I/O Port Summary */}
                  <div className="space-y-2 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                    <div className="flex flex-wrap items-center gap-1 text-[10px]">
                      <span className="font-semibold uppercase tracking-wider text-slate-400 mr-0.5">
                        IN:
                      </span>
                      {comp.inputs.length === 0 ? (
                        <span className="italic text-slate-400">Source (none)</span>
                      ) : (
                        comp.inputs.slice(0, 2).map((inp) => (
                          <span
                            key={inp.name}
                            title={`${inp.schema_path} (${inp.data_type})`}
                            className="rounded-md bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-slate-700 dark:text-slate-300 truncate max-w-[140px]"
                          >
                            {inp.name}
                          </span>
                        ))
                      )}
                      {comp.inputs.length > 2 && (
                        <span className="text-slate-400 font-mono">
                          +{comp.inputs.length - 2}
                        </span>
                      )}

                      <ArrowRight className="w-3 h-3 text-slate-400 mx-0.5 shrink-0" />

                      <span className="font-semibold uppercase tracking-wider text-slate-400 mr-0.5">
                        OUT:
                      </span>
                      {comp.outputs.slice(0, 2).map((out) => (
                        <span
                          key={out.name}
                          title={`${out.schema_path} (${out.data_type})`}
                          className="rounded-md bg-teal-500/10 border border-teal-500/20 px-1.5 py-0.5 font-mono text-teal-700 dark:text-teal-300 truncate max-w-[140px]"
                        >
                          {out.name}
                        </span>
                      ))}
                    </div>

                    {/* Footer: Schema + FAIR + Quick Add */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <FairScoreBadge score={review.overallScore} compact />
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] truncate ${
                            versionMismatch
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          }`}
                          title={`Built against ${comp.schema_ref}@${comp.schema_version}`}
                        >
                          {comp.schema_version}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          addComponentToMix(comp.id);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg bg-mix-500/15 hover:bg-mix-500 text-mix-700 dark:text-mix-400 hover:text-slate-950 border border-mix-500/35 px-2.5 py-1 text-xs font-semibold transition shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add to My Mix
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

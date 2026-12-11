import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Blocks,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileUp,
  FolderPlus,
  GitFork,
  HeartHandshake,
  Layers,
  Play,
  Plus,
  PlusCircle,
  RotateCcw,
  Search,
  Settings2,
  ThumbsUp,
} from 'lucide-react';
import { isTemplateSandboxLocked } from '../../domain/loader';
import { buildWishlistIssueUrl } from '../../engine/githubSubmits';
import { LeftNavMode, useMixStore } from '../../store/useMixStore';
import { getCategoryIcon } from '../common/StatusAndCategoryBadges';

export const LeftCatalogPanel: React.FC = () => {
  const {
    config,
    leftNavMode,
    setLeftNavMode,
    categories,
    selectedCategory,
    selectCategoryAndBrowse,
    catalog,
    communityWorkflows,
    loadWorkflowIntoMix,
    openFullMixInStudio,
    openSubmissionTab,
    wishlist,
    upvoteWishlistItem,
    renameCategory,
    reorderCategory,
    addCategory,
    toggleCategoryVisibility,
    resetCategoriesToDefault,
    exportCurrentDomainConfig,
    setConfigModalOpen,
  } = useMixStore();

  const sandboxLocked = isTemplateSandboxLocked(config);

  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [workflowQuery, setWorkflowQuery] = useState('');
  const [wishQuery, setWishQuery] = useState('');

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.order - b.order),
    [categories]
  );

  const visibleCategories = useMemo(
    () => sortedCategories.filter((c) => c.visible),
    [sortedCategories]
  );

  const countsByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of catalog) {
      map.set(c.category, (map.get(c.category) ?? 0) + 1);
    }
    return map;
  }, [catalog]);

  const filteredWorkflows = useMemo(() => {
    const q = workflowQuery.trim().toLowerCase();
    if (!q) return communityWorkflows;
    return communityWorkflows.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.description.toLowerCase().includes(q) ||
        w.tags.some((t) => t.toLowerCase().includes(q)) ||
        w.author.toLowerCase().includes(q)
    );
  }, [communityWorkflows, workflowQuery]);

  const filteredWishlist = useMemo(() => {
    const q = wishQuery.trim().toLowerCase();
    if (!q) return wishlist;
    return wishlist.filter(
      (w) =>
        w.title.toLowerCase().includes(q) ||
        w.comments.toLowerCase().includes(q) ||
        w.suggested_category.toLowerCase().includes(q)
    );
  }, [wishlist, wishQuery]);

  const navModes: { id: LeftNavMode; label: string; icon: React.ReactNode }[] = [
    { id: 'components', label: 'Components', icon: <Blocks className="w-3.5 h-3.5" /> },
    { id: 'workflows', label: 'Mixes', icon: <Layers className="w-3.5 h-3.5" /> },
    { id: 'add-new', label: 'Add New', icon: <PlusCircle className="w-3.5 h-3.5" /> },
    ...(config.features.enableWishlist
      ? [{ id: 'wishlist' as LeftNavMode, label: 'Wishlist', icon: <HeartHandshake className="w-3.5 h-3.5" /> }]
      : []),
  ];

  return (
    <aside className="w-72 xl:w-80 shrink-0 border-r border-slate-200 dark:border-slate-800/90 bg-slate-50/70 dark:bg-slate-950 flex flex-col h-full select-none">
      {/* Panel Title Header */}
      <div className="px-4 pt-3.5 pb-2.5 border-b border-slate-200/80 dark:border-slate-800/80 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-catalog-500 shadow-[0_0_8px_rgba(14,165,233,0.6)]" />
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              {config.branding.panels.catalog.title}
            </h2>
            <p className="text-[11px] text-catalog-600 dark:text-catalog-400 font-medium">
              {config.branding.panels.catalog.subtitle}
            </p>
          </div>
        </div>
        {leftNavMode === 'components' && config.features.enableLocalCategoryCustomization && (
          <button
            onClick={() => setCustomizeOpen((v) => !v)}
            title="Customize local category tree (rename, reorder, add, hide, or export config)"
            className={`p-1.5 rounded-lg border text-xs transition ${
              customizeOpen
                ? 'border-catalog-500/50 bg-catalog-500/15 text-catalog-600 dark:text-catalog-300'
                : 'border-transparent hover:border-slate-300 dark:hover:border-slate-700 text-slate-500 dark:text-slate-400'
            }`}
          >
            <Settings2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Primary 4-Mode Navigation Segmented Control */}
      <div className="p-2 border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 p-1">
          {navModes.map((m) => {
            const active = leftNavMode === m.id;
            return (
              <button
                key={m.id}
                onClick={() => setLeftNavMode(m.id)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1.5 px-1 text-[10px] font-semibold transition ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-catalog-600 dark:text-catalog-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {m.icon}
                <span className="truncate max-w-full">{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Mode Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* MODE 1: COMPONENTS & CONFIGURABLE CATEGORY TREE */}
        {leftNavMode === 'components' && (
          <>
            {customizeOpen && (
              <div className="rounded-xl border border-catalog-500/30 bg-white dark:bg-slate-900/90 p-3 space-y-2.5 text-xs shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Customize Categories
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={resetCategoriesToDefault}
                      title="Reset categories to mixtape.config.json defaults"
                      className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={exportCurrentDomainConfig}
                      title="Export updated mixtape.config.json"
                      className="inline-flex items-center gap-1 rounded bg-catalog-500/15 text-catalog-600 dark:text-catalog-300 px-2 py-0.5 text-[11px] font-medium hover:bg-catalog-500/25"
                    >
                      <Download className="w-3 h-3" />
                      Export
                    </button>
                  </div>
                </div>

                {/* Add Category Input */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (newCatName.trim()) {
                      addCategory(newCatName);
                      setNewCatName('');
                    }
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Add custom category..."
                    className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-catalog-500"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-catalog-500 text-white px-2 py-1 hover:bg-catalog-600"
                    title="Add category"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                  </button>
                </form>

                {/* Reorder / Rename / Hide list */}
                <div className="max-h-56 overflow-y-auto space-y-1 pr-0.5">
                  {sortedCategories.map((cat, idx) => (
                    <div
                      key={cat.id}
                      className="flex items-center gap-1 rounded-lg border border-slate-200/70 dark:border-slate-800 px-2 py-1 bg-slate-50/60 dark:bg-slate-950/60"
                    >
                      {editingCatId === cat.id ? (
                        <input
                          autoFocus
                          value={editingCatName}
                          onChange={(e) => setEditingCatName(e.target.value)}
                          onBlur={() => {
                            renameCategory(cat.id, editingCatName);
                            setEditingCatId(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              renameCategory(cat.id, editingCatName);
                              setEditingCatId(null);
                            }
                          }}
                          className="flex-1 bg-white dark:bg-slate-900 border border-catalog-500 rounded px-1.5 py-0.5 text-xs text-slate-900 dark:text-slate-100"
                        />
                      ) : (
                        <span
                          className={`flex-1 truncate text-[11px] ${
                            cat.visible
                              ? 'text-slate-800 dark:text-slate-200'
                              : 'line-through text-slate-400'
                          }`}
                        >
                          {idx + 1}. {cat.name}
                        </span>
                      )}
                      <button
                        onClick={() => {
                          setEditingCatId(cat.id);
                          setEditingCatName(cat.name);
                        }}
                        title="Rename"
                        className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => reorderCategory(cat.id, 'up')}
                        disabled={idx === 0}
                        title="Move up"
                        className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => reorderCategory(cat.id, 'down')}
                        disabled={idx === sortedCategories.length - 1}
                        title="Move down"
                        className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => toggleCategoryVisibility(cat.id)}
                        title={cat.visible ? 'Hide category' : 'Show category'}
                        className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        {cat.visible ? (
                          <Eye className="w-3 h-3" />
                        ) : (
                          <EyeOff className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Category Tree */}
            <nav aria-label="Workflow Categories" className="space-y-1">
              <button
                onClick={() => selectCategoryAndBrowse('ALL')}
                className={`w-full flex items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                  selectedCategory === 'ALL'
                    ? 'bg-catalog-500/15 text-catalog-700 dark:text-catalog-300 border border-catalog-500/35 shadow-sm'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-900 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Blocks className="w-4 h-4 text-catalog-500" />
                  <span>All Track Components</span>
                </span>
                <span className="rounded-full bg-slate-200/80 dark:bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                  {catalog.length}
                </span>
              </button>

              <div className="pt-1 pb-0.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Pipeline Stages ({visibleCategories.length})
              </div>

              {visibleCategories.map((cat, index) => {
                const count = countsByCategory.get(cat.name) ?? 0;
                const active = selectedCategory === cat.name;
                return (
                  <button
                    key={cat.id}
                    onClick={() => selectCategoryAndBrowse(cat.name)}
                    title={cat.description}
                    className={`group w-full flex items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                      active
                        ? 'bg-catalog-500/15 text-catalog-700 dark:text-catalog-300 border border-catalog-500/35 font-semibold shadow-sm'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-900 border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500 w-3.5 shrink-0">
                        {index + 1}.
                      </span>
                      <span
                        className={`shrink-0 ${
                          active
                            ? 'text-catalog-500'
                            : 'text-slate-400 dark:text-slate-500 group-hover:text-catalog-500'
                        }`}
                      >
                        {getCategoryIcon(cat.icon || cat.name, 'w-4 h-4')}
                      </span>
                      <span className="truncate">{cat.name}</span>
                    </span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] shrink-0 ${
                        active
                          ? 'bg-catalog-500/20 text-catalog-700 dark:text-catalog-200'
                          : 'bg-slate-200/70 dark:bg-slate-800/90 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </nav>
          </>
        )}

        {/* MODE 2: COMMUNITY MIXES (WORKFLOWS) */}
        {leftNavMode === 'workflows' && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={workflowQuery}
                onChange={(e) => setWorkflowQuery(e.target.value)}
                placeholder="Search community mixes..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-catalog-500"
              />
            </div>

            <div className="space-y-2.5">
              {filteredWorkflows.map((wf) => (
                <div
                  key={wf.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3 space-y-2 hover:border-catalog-500/40 transition shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {wf.name}
                    </h3>
                    <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:text-slate-300 shrink-0">
                      {wf.nodes.length} steps
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-3">
                    {wf.description}
                  </p>
                  <div className="flex flex-wrap gap-1">
                    <span className="rounded bg-teal-500/10 border border-teal-500/25 px-1.5 py-0.5 font-mono text-[10px] text-teal-600 dark:text-teal-300">
                      {wf.schema_ref}@{wf.schema_version}
                    </span>
                    {wf.tags.slice(0, 3).map((t) => (
                      <span
                        key={t}
                        className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-600 dark:text-slate-400"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                  <div className="pt-1 flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        loadWorkflowIntoMix(wf);
                        openFullMixInStudio();
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-mix-500 hover:bg-mix-600 text-slate-950 font-semibold py-1.5 px-2 text-[11px] transition"
                    >
                      <Play className="w-3 h-3" />
                      Load into My Mix
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MODE 3: ADD NEW (GUIDED BUILDERS & JSON IMPORT) */}
        {leftNavMode === 'add-new' && (
          <div className="space-y-2.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400 px-1">
              Author new FAIR building blocks, share your active Mix, or import raw `.json` specs with live local pre-submission review.
            </p>

            <button
              onClick={() => openSubmissionTab('component')}
              className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-catalog-500/50 p-3.5 transition space-y-1 shadow-sm"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <PlusCircle className="w-4 h-4 text-catalog-500" />
                <span>Guided Component Builder</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Create a typed `/catalog/*.json` track with schema paths, linked QAQC, FAIR score check, and GitHub Issue submission.
              </p>
            </button>

            <button
              onClick={() => openSubmissionTab('workflow')}
              className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-mix-500/50 p-3.5 transition space-y-1 shadow-sm"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <GitFork className="w-4 h-4 text-mix-500" />
                <span>Publish Community Mix</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Package your current `My Mix` graph, coordinates, and preliminary audit report for `/workflows` PR or GitHub Issue review.
              </p>
            </button>

            <button
              onClick={() => openSubmissionTab('json-import')}
              className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-teal-500/50 p-3.5 transition space-y-1 shadow-sm"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <FileUp className="w-4 h-4 text-teal-500" />
                <span>Upload or Paste Raw `.json`</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Drop a Component or Workflow `.json` file (or paste JSON text) to validate, preview in Studio, and add to your workspace.
              </p>
            </button>

            {config.features.enableWishlist && (
              <button
                onClick={() => openSubmissionTab('wishlist')}
                className="w-full text-left rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-amber-500/50 p-3.5 transition space-y-1 shadow-sm"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <HeartHandshake className="w-4 h-4 text-amber-500" />
                  <span>Submit Wishlist Request</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Request a needed detector, converter, or protocol using a relaxed open-ended form tagged `wishlist` on GitHub Issues.
                </p>
              </button>
            )}
          </div>
        )}

        {/* MODE 4: COMMUNITY WISHLIST */}
        {leftNavMode === 'wishlist' && (
          <div className="space-y-3">
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={wishQuery}
                  onChange={(e) => setWishQuery(e.target.value)}
                  placeholder="Search wishlist..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-8 pr-2 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-catalog-500"
                />
              </div>
              <button
                onClick={() => openSubmissionTab('wishlist')}
                className="inline-flex items-center gap-1 rounded-xl bg-catalog-500 hover:bg-catalog-600 text-white px-2.5 py-1.5 text-xs font-medium shrink-0"
                title="Request a new component or workflow"
              >
                <Plus className="w-3.5 h-3.5" />
                New
              </button>
            </div>

            <div className="space-y-2.5">
              {filteredWishlist.map((item) => {
                const { issueUrl } = buildWishlistIssueUrl(config, item);
                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3 space-y-2 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-600 dark:text-amber-300">
                        {item.request_type} • wishlist
                      </span>
                      <button
                        onClick={() => upvoteWishlistItem(item.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[11px] text-slate-600 dark:text-slate-300 hover:border-catalog-500 hover:text-catalog-500 transition"
                        title="Upvote community request"
                      >
                        <ThumbsUp className="w-3 h-3" />
                        <span>{item.upvotes}</span>
                      </button>
                    </div>
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {item.title}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.comments}
                    </p>
                    <div className="flex items-center justify-between pt-1 text-[10px] text-slate-400">
                      <span className="truncate">{item.suggested_category}</span>
                      {sandboxLocked ? (
                        <button
                          type="button"
                          onClick={() => setConfigModalOpen(true)}
                          className="text-amber-600 dark:text-amber-400 hover:underline font-medium shrink-0"
                        >
                          Preview Only (Unlock Repo)
                        </button>
                      ) : (
                        <a
                          href={issueUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-catalog-600 dark:text-catalog-400 hover:underline font-medium shrink-0"
                        >
                          Open GitHub Issue ↗
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};

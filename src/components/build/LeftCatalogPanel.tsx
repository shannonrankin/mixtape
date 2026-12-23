import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Layers,
  ListMusic,
  Plus,
  PlusCircle,
  Search,
  Settings2,
  Sparkles,
  ThumbsUp
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import type { ComponentStatus, LeftNavMode } from '../../types/mixtape';
import { InfoDrawer } from '../common/InfoDrawer';
import { getCategoryIcon, LifecycleBadge } from '../common/Badges';

export const LeftCatalogPanel: React.FC = () => {
  const {
    config,
    categories,
    updateCategories,
    catalog,
    workflows,
    wishlist,
    leftNavMode,
    setLeftNavMode,
    selectedCategory,
    selectCatalogCategory,
    catalogSearch,
    setCatalogSearch,
    catalogStatusFilter,
    setCatalogStatusFilter,
    leftCollapsed,
    setLeftCollapsed,
    loadWorkflowIntoMix,
    nestSubMixIntoMix,
    saveCurrentMixToLibrary,
    openAddComponentWizard,
    setExtensionWizardOpen,
    upvoteWishlist,
    addWishlistItem,
    myMix
  } = useMixStore();

  const [editingCategories, setEditingCategories] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [showWishForm, setShowWishForm] = useState(false);
  const [wishTitle, setWishTitle] = useState('');
  const [wishType, setWishType] = useState<'component' | 'workflow' | 'qaqc' | 'extension'>('component');
  const [wishCategory, setWishCategory] = useState(categories[0]?.name ?? '');
  const [wishComment, setWishComment] = useState('');

  const sortedCategories = useMemo(
    () => [...categories].sort((a, b) => a.order - b.order),
    [categories]
  );
  const visibleCategories = useMemo(
    () => sortedCategories.filter((c) => c.visible),
    [sortedCategories]
  );

  const countByCategory = useMemo(() => {
    const map: Record<string, number> = { ALL: catalog.length };
    for (const c of catalog) {
      map[c.category] = (map[c.category] ?? 0) + 1;
    }
    return map;
  }, [catalog]);

  if (leftCollapsed) {
    return (
      <aside
        data-tour="catalog-panel"
        className="no-print w-12 shrink-0 border-r border-bordercol bg-surface flex flex-col items-center py-3 gap-3"
      >
        <button
          type="button"
          onClick={() => setLeftCollapsed(false)}
          title="Expand Catalog Panel"
          className="p-2 rounded-xl hover:bg-subtle text-primary"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <span className="[writing-mode:vertical-rl] rotate-180 text-[10px] font-extrabold uppercase tracking-widest text-primary">
          {config.branding.panels.catalog.title}
        </span>
      </aside>
    );
  }

  const moveCat = (id: string, dir: -1 | 1) => {
    const idx = sortedCategories.findIndex((c) => c.id === id);
    const swapIdx = idx + dir;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sortedCategories.length) return;
    const clone = sortedCategories.map((c) => ({ ...c }));
    const tmp = clone[idx].order;
    clone[idx].order = clone[swapIdx].order;
    clone[swapIdx].order = tmp;
    updateCategories(clone);
  };

  const toggleCatVisible = (id: string) => {
    updateCategories(
      sortedCategories.map((c) => (c.id === id ? { ...c, visible: !c.visible } : c))
    );
  };

  const addLocalCategory = () => {
    if (!newCatName.trim()) return;
    const maxOrder = sortedCategories.reduce((m, c) => Math.max(m, c.order), 0);
    updateCategories([
      ...sortedCategories,
      {
        id: `custom-stage-${Date.now().toString(36)}`,
        name: newCatName.trim(),
        description: 'Custom personal pipeline stage',
        icon: 'layers',
        order: maxOrder + 1,
        visible: true
      }
    ]);
    setNewCatName('');
  };

  return (
    <aside
      data-tour="catalog-panel"
      className="no-print w-80 shrink-0 border-r border-bordercol border-t-[3px] border-t-primary bg-surface flex flex-col h-full select-none overflow-hidden"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-bordercol bg-primary/5 flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-2.5 w-2.5 rounded-full bg-primary ring-4 ring-primary/20 shrink-0" />
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-primary truncate">
            {config.branding.panels.catalog.title}
          </h2>
          <span className="text-[11px] font-medium text-muted truncate">
            {config.branding.panels.catalog.subtitle}
          </span>
          <InfoDrawer title="Catalog & Track Library" compact>
            <p>
              Browse pipeline stages (including separate <strong>6. Archive</strong> and <strong>7. Synthesis Products</strong>), search or filter by status (including <code>Retired</code>), nest composable Mixes, or author new tracks.
            </p>
          </InfoDrawer>
        </div>
        <button
          type="button"
          onClick={() => setLeftCollapsed(true)}
          title="Collapse Catalog"
          className="p-1 rounded-lg hover:bg-subtle text-muted hover:text-ink"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Persistent Top Search & Status Filter (including 'retired') */}
      <div className="p-2.5 border-b border-bordercol bg-subtle/35 space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={catalogSearch}
            onChange={(e) => {
              setCatalogSearch(e.target.value);
              selectCatalogCategory(selectedCategory);
            }}
            placeholder="Search tracks, tags, schema..."
            className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-bordercol bg-canvas text-xs text-ink placeholder:text-muted focus:outline-none focus:border-primary"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted shrink-0">
            Filter:
          </span>
          <select
            value={catalogStatusFilter}
            onChange={(e) => {
              setCatalogStatusFilter(e.target.value as 'ALL' | ComponentStatus);
              selectCatalogCategory(selectedCategory);
            }}
            aria-label="Filter tracks by status tag"
            className="flex-1 px-2 py-1 rounded-lg border border-bordercol bg-canvas text-[11px] font-bold text-ink focus:outline-none focus:border-primary"
          >
            <option value="ALL">All Tags & Statuses</option>
            <option value="tested">Tested</option>
            <option value="pilot">Pilot</option>
            <option value="draft">Draft</option>
            <option value="retired">Retired</option>
          </select>
        </div>
      </div>

      {/* 4-Mode Segmented Navigation (beta-mixtape pattern) */}
      <div className="p-2 border-b border-bordercol grid grid-cols-4 gap-1 bg-subtle/50 text-[11px]">
        {(
          [
            { id: 'components' as LeftNavMode, label: 'Components', icon: <Layers className="w-3.5 h-3.5" /> },
            { id: 'workflows' as LeftNavMode, label: 'Mixes', icon: <ListMusic className="w-3.5 h-3.5" /> },
            { id: 'add-new' as LeftNavMode, label: 'Add New', icon: <PlusCircle className="w-3.5 h-3.5" /> },
            { id: 'wishlist' as LeftNavMode, label: 'Wishlist', icon: <Sparkles className="w-3.5 h-3.5" /> }
          ] as const
        ).map((tab) => {
          const active = leftNavMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setLeftNavMode(tab.id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-xl font-bold transition-all ${
                active
                  ? 'bg-surface text-primary shadow-sm ring-1 ring-bordercol'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
        {/* 1. PIPELINE STAGE CATEGORIES */}
        {leftNavMode === 'components' && (
          <>
            <div className="flex items-center justify-between px-1 pb-0.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
                Pipeline Stages
              </span>
              {config.features?.enableLocalCategoryCustomization !== false && (
                <button
                  type="button"
                  onClick={() => setEditingCategories((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted hover:text-primary"
                >
                  <Settings2 className="w-3 h-3" />
                  <span>{editingCategories ? 'Done' : 'Customize'}</span>
                </button>
              )}
            </div>

            {editingCategories && (
              <div className="p-2.5 rounded-xl bg-subtle/80 border border-bordercol space-y-1.5 text-[11px]">
                {sortedCategories.map((cat, idx) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg bg-surface border border-bordercol"
                  >
                    <span className={`truncate font-medium ${!cat.visible ? 'line-through opacity-50' : ''}`}>
                      {cat.name}
                    </span>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveCat(cat.id, -1)}
                        className="p-0.5 rounded hover:bg-subtle disabled:opacity-30"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sortedCategories.length - 1}
                        onClick={() => moveCat(cat.id, 1)}
                        className="p-0.5 rounded hover:bg-subtle disabled:opacity-30"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleCatVisible(cat.id)}
                        className="p-0.5 rounded hover:bg-subtle"
                      >
                        {cat.visible ? (
                          <Eye className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <EyeOff className="w-3 h-3 text-muted" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
                <div className="flex gap-1 pt-1">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Add stage..."
                    className="flex-1 px-2 py-1 rounded border border-bordercol bg-surface text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={addLocalCategory}
                    className="px-2 py-1 rounded bg-primary text-white font-bold"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => selectCatalogCategory('ALL')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl border text-left transition-all ${
                selectedCategory === 'ALL'
                  ? 'bg-primary/12 border-primary/45 text-primary font-extrabold'
                  : 'bg-surface border-bordercol/80 text-ink hover:border-primary/40 font-semibold'
              }`}
            >
              <span className="flex items-center gap-2">
                <Layers className="w-4 h-4 shrink-0 text-primary" />
                <span>All Track Components</span>
              </span>
              <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-md bg-subtle text-muted">
                {countByCategory.ALL ?? 0}
              </span>
            </button>

            {visibleCategories.map((cat) => {
              const active = selectedCategory === cat.name;
              const cnt = countByCategory[cat.name] ?? 0;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => selectCatalogCategory(cat.name)}
                  title={cat.description}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-all ${
                    active
                      ? 'bg-primary/12 border-primary/45 text-primary font-extrabold shadow-sm'
                      : 'bg-surface border-bordercol/80 text-ink hover:border-primary/40 font-medium'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-primary shrink-0">
                      {getCategoryIcon(cat.icon || cat.name, 'w-4 h-4')}
                    </span>
                    <span className="truncate">{cat.name}</span>
                  </div>
                  <span className="text-[11px] font-mono px-1.5 py-0.5 rounded-md bg-subtle text-muted shrink-0">
                    {cnt}
                  </span>
                </button>
              );
            })}
          </>
        )}

        {/* 2. REFERENCE & COMPOSABLE MIXES */}
        {leftNavMode === 'workflows' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
                Saved & Composable Mixes
              </span>
              <InfoDrawer title="Composable Sub-Mixes" compact>
                <p>
                  Load a complete workflow into The Studio, or nest a composable Sub-Mix directly onto the end of your active Mix.
                </p>
              </InfoDrawer>
            </div>
            {workflows.map((wf) => (
              <div key={wf.id} className="mt-themed-card p-3 space-y-2">
                <div className="flex items-start justify-between gap-1.5">
                  <div className="font-bold text-ink leading-snug">{wf.name}</div>
                  <LifecycleBadge lifecycle={wf.lifecycle} />
                </div>
                <div className="text-[10px] font-mono text-muted">
                  {wf.nodes.length} steps · {wf.schema_ref}@{wf.schema_version}
                </div>
                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => loadWorkflowIntoMix(wf)}
                    className="flex-1 mt-spring-btn py-1.5 px-2 rounded-lg bg-primary text-white font-bold text-[11px]"
                  >
                    Load Mix
                  </button>
                  {wf.composable !== false && (
                    <button
                      type="button"
                      onClick={() => nestSubMixIntoMix(wf.id)}
                      className="mt-spring-btn py-1.5 px-2.5 rounded-lg border border-tertiary text-tertiary hover:bg-tertiary/10 font-bold text-[11px]"
                      title="Nest this Mix inside your active workflow"
                    >
                      + Nest
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* 3. ADD NEW */}
        {leftNavMode === 'add-new' && (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => openAddComponentWizard(null)}
              className="w-full text-left mt-themed-card mt-hover-lift p-3.5 space-y-1 border-primary/35"
            >
              <div className="font-extrabold text-primary">1. Add Component Track</div>
              <p className="text-[11px] text-muted">
                Guided wizard with default Pointblank QAQC, status/retired tags, and GitHub issue export.
              </p>
            </button>

            <button
              type="button"
              disabled={myMix.nodes.length === 0}
              onClick={saveCurrentMixToLibrary}
              className="w-full text-left mt-themed-card mt-hover-lift p-3.5 space-y-1 disabled:opacity-50"
            >
              <div className="font-extrabold text-secondary">2. Save Active Mix to Library</div>
              <p className="text-[11px] text-muted">
                Save your current workflow ({myMix.nodes.length} steps) as a reusable Mix template.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setExtensionWizardOpen(true)}
              className="w-full text-left mt-themed-card mt-hover-lift p-3.5 space-y-1"
            >
              <div className="font-extrabold text-tertiary">3. Extension & 3-AI Review Builder</div>
              <p className="text-[11px] text-muted">
                Scaffold a Run Kit or Marimo notebook and copy the 3-AI PR Audit prompts.
              </p>
            </button>
          </div>
        )}

        {/* 4. WISHLIST */}
        {leftNavMode === 'wishlist' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-muted">
                Community Wishlist
              </span>
              <button
                type="button"
                onClick={() => setShowWishForm((v) => !v)}
                className="text-[11px] font-bold text-primary hover:underline"
              >
                {showWishForm ? 'Cancel' : '+ Request'}
              </button>
            </div>

            {showWishForm && (
              <div className="p-2.5 rounded-xl bg-subtle/80 border border-bordercol space-y-2">
                <input
                  type="text"
                  value={wishTitle}
                  onChange={(e) => setWishTitle(e.target.value)}
                  placeholder="Requested track or Mix..."
                  className="w-full px-2 py-1.5 rounded-lg border border-bordercol bg-surface text-xs"
                />
                <div className="flex gap-1.5">
                  <select
                    value={wishType}
                    onChange={(e) =>
                      setWishType(e.target.value as 'component' | 'workflow' | 'qaqc' | 'extension')
                    }
                    className="px-2 py-1 rounded-lg border border-bordercol bg-surface text-[11px]"
                  >
                    <option value="component">Track</option>
                    <option value="workflow">Mix</option>
                    <option value="qaqc">QAQC</option>
                    <option value="extension">Extension</option>
                  </select>
                  <select
                    value={wishCategory}
                    onChange={(e) => setWishCategory(e.target.value)}
                    className="flex-1 px-2 py-1 rounded-lg border border-bordercol bg-surface text-[11px] truncate"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <textarea
                  rows={2}
                  value={wishComment}
                  onChange={(e) => setWishComment(e.target.value)}
                  placeholder="Brief scientific need..."
                  className="w-full px-2 py-1 rounded-lg border border-bordercol bg-surface text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!wishTitle.trim()) return;
                    addWishlistItem({
                      title: wishTitle.trim(),
                      request_type: wishType,
                      suggested_category: wishCategory || categories[0]?.name || 'General',
                      submitted_by: 'Studio User',
                      comments: wishComment.trim()
                    });
                    setWishTitle('');
                    setWishComment('');
                    setShowWishForm(false);
                  }}
                  className="w-full py-1.5 rounded-lg bg-primary text-white font-bold text-[11px]"
                >
                  Add to Wishlist
                </button>
              </div>
            )}

            {wishlist.map((item) => (
              <div key={item.id} className="mt-themed-card p-2.5 space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold text-ink leading-snug">{item.title}</span>
                  <button
                    type="button"
                    onClick={() => upvoteWishlist(item.id)}
                    className="mt-spring-btn inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-subtle border border-bordercol text-[11px] font-bold text-primary shrink-0"
                  >
                    <ThumbsUp className="w-3 h-3" />
                    {item.upvotes}
                  </button>
                </div>
                <div className="text-[10px] text-muted">{item.suggested_category}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};

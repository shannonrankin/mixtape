import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FolderPlus,
  GitMerge,
  Heart,
  Layers,
  Library,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles
} from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import { InfoDrawer } from '../common/InfoDrawer';
import { LifecycleBadge, SharingCodeBadge, TrustTierBadge } from '../common/Badges';

export const LeftCatalogPanel: React.FC = () => {
  const {
    config,
    categories,
    updateCategories,
    catalog,
    workflows,
    extensions,
    wishlist,
    upvoteWishlist,
    addWishlistItem,
    leftCollapsed,
    setLeftCollapsed,
    addComponentToMix,
    nestSubMixIntoMix,
    loadWorkflowIntoMix,
    openTab,
    openAddComponentWizard
  } = useMixStore();

  const [section, setSection] = useState<'tracks' | 'mixes' | 'wishlist'>('tracks');
  const [search, setSearch] = useState('');
  const [customizingCats, setCustomizingCats] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [wishTitle, setWishTitle] = useState('');
  const [wishNotes, setWishNotes] = useState('');

  if (leftCollapsed) {
    return (
      <aside className="no-print w-12 shrink-0 border-r border-bordercol bg-surface flex flex-col items-center py-3 gap-4">
        <button
          type="button"
          onClick={() => setLeftCollapsed(false)}
          className="p-1.5 rounded-lg hover:bg-subtle text-primary"
          title="Expand Catalog Panel"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
        <span className="text-[11px] font-bold tracking-widest uppercase text-primary [writing-mode:vertical-rl] rotate-180">
          {config.branding.panels.catalog.title} ({catalog.length})
        </span>
      </aside>
    );
  }

  const filteredCatalog = catalog.filter((c) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      c.short_name.toLowerCase().includes(q) ||
      c.long_name.toLowerCase().includes(q) ||
      c.category.toLowerCase().includes(q) ||
      c.keywords.some((k) => k.toLowerCase().includes(q))
    );
  });

  const visibleCategories = categories.filter((cat) => cat.visible);

  return (
    <aside
      data-tour="catalog-panel"
      className="no-print w-80 xl:w-88 shrink-0 border-r border-bordercol bg-surface flex flex-col h-[calc(100vh-57px)] overflow-hidden"
    >
      {/* Header */}
      <div className="p-3.5 border-b border-bordercol bg-subtle/40 flex items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-1.5">
            <Library className="w-4 h-4 text-primary" />
            <h2 className="font-bold text-sm text-ink">{config.branding.panels.catalog.title}</h2>
            <InfoDrawer title="Track Library & Composable Mixes" compact>
              <p>
                Browse standardized domain components, nest existing <strong>Sub-Mixes</strong> into larger pipelines, or author a new track with automatic <code>pointblank</code> QAQC scaffolding.
              </p>
            </InfoDrawer>
          </div>
          <p className="text-[11px] text-muted">{config.branding.panels.catalog.subtitle}</p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => openAddComponentWizard(null)}
            className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-primary text-white text-xs font-bold shadow-sm"
            title="Create a new component track (defaults to including Pointblank QAQC)"
          >
            <Plus className="w-3.5 h-3.5" />
            Add New
          </button>
          <button
            type="button"
            onClick={() => setLeftCollapsed(true)}
            className="p-1.5 rounded-lg hover:bg-subtle text-muted"
            title="Collapse Catalog"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="grid grid-cols-3 gap-1 p-2 border-b border-bordercol bg-canvas/60 text-xs font-semibold">
        <button
          type="button"
          onClick={() => setSection('tracks')}
          className={`py-1.5 rounded-lg transition-colors ${
            section === 'tracks' ? 'bg-primary text-white' : 'text-muted hover:text-ink'
          }`}
        >
          Tracks ({catalog.length})
        </button>
        <button
          type="button"
          onClick={() => setSection('mixes')}
          className={`py-1.5 rounded-lg transition-colors ${
            section === 'mixes' ? 'bg-primary text-white' : 'text-muted hover:text-ink'
          }`}
        >
          Mixes ({workflows.length})
        </button>
        <button
          type="button"
          onClick={() => setSection('wishlist')}
          className={`py-1.5 rounded-lg transition-colors ${
            section === 'wishlist' ? 'bg-primary text-white' : 'text-muted hover:text-ink'
          }`}
        >
          Wishlist ({wishlist.length})
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {section === 'tracks' && (
          <>
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-muted absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter tracks, keywords, QAQC..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-bordercol bg-canvas text-ink focus:outline-none focus:border-primary"
                />
              </div>
              <button
                type="button"
                onClick={() => setCustomizingCats((v) => !v)}
                className="p-1.5 rounded-lg border border-bordercol hover:border-primary text-muted hover:text-primary"
                title="Customize Local Categories"
              >
                <Settings2 className="w-4 h-4" />
              </button>
            </div>

            {customizingCats && (
              <div className="p-2.5 rounded-xl bg-subtle/70 border border-bordercol space-y-2 text-xs">
                <div className="font-bold text-ink flex items-center justify-between">
                  <span>Customize Categories</span>
                  <button
                    type="button"
                    onClick={() => setCustomizingCats(false)}
                    className="text-[11px] text-primary underline"
                  >
                    Done
                  </button>
                </div>
                {categories.map((cat) => (
                  <label key={cat.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">{cat.name}</span>
                    <input
                      type="checkbox"
                      checked={cat.visible}
                      onChange={(e) =>
                        updateCategories(
                          categories.map((c) =>
                            c.id === cat.id ? { ...c, visible: e.target.checked } : c
                          )
                        )
                      }
                    />
                  </label>
                ))}
                <div className="flex gap-1 pt-1">
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="New category name..."
                    className="flex-1 px-2 py-1 rounded border border-bordercol bg-surface text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newCatName.trim()) return;
                      updateCategories([
                        ...categories,
                        {
                          id: newCatName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                          name: newCatName.trim(),
                          description: 'Custom local category',
                          icon: 'folder',
                          order: categories.length + 1,
                          visible: true
                        }
                      ]);
                      setNewCatName('');
                    }}
                    className="px-2 py-1 rounded bg-primary text-white font-semibold"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {visibleCategories.map((cat) => {
              const items = filteredCatalog.filter(
                (c) => c.category.toLowerCase() === cat.name.toLowerCase()
              );
              if (items.length === 0 && search.trim()) return null;
              return (
                <div key={cat.id} className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted pt-1">
                    <span>{cat.name}</span>
                    <span className="px-1.5 py-0.5 rounded bg-subtle text-ink font-mono">
                      {items.length}
                    </span>
                  </div>
                  {items.map((comp) => {
                    const ext = extensions.find((e) => e.id === comp.extension_id);
                    return (
                      <div
                        key={`${comp.id}-${comp.version}`}
                        className="mt-themed-card mt-card-grain mt-hover-lift p-2.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              openTab({
                                id: `tab-comp-${comp.id}`,
                                kind: 'component-detail',
                                title: comp.short_name,
                                badge: 'Lib',
                                componentId: comp.id
                              })
                            }
                            className="text-left group"
                          >
                            <div className="font-bold text-xs text-ink group-hover:text-primary flex items-center gap-1">
                              {comp.is_qaqc && (
                                <ShieldCheck className="w-3.5 h-3.5 text-tertiary shrink-0" />
                              )}
                              <span>{comp.short_name}</span>
                              <span className="text-[10px] font-mono text-muted">v{comp.version}</span>
                            </div>
                            <p className="text-[11px] text-muted line-clamp-2 mt-0.5">
                              {comp.description}
                            </p>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1">
                          <LifecycleBadge lifecycle={comp.lifecycle} />
                          {ext && <TrustTierBadge tier={ext.trust_tier} />}
                          {comp.default_sharing_code && (
                            <SharingCodeBadge code={comp.default_sharing_code} />
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-bordercol/60">
                          <button
                            type="button"
                            onClick={() =>
                              openTab({
                                id: `tab-comp-${comp.id}`,
                                kind: 'component-detail',
                                title: comp.short_name,
                                badge: 'Lib',
                                componentId: comp.id
                              })
                            }
                            className="text-[11px] font-semibold text-primary hover:underline"
                          >
                            Inspect Spec
                          </button>
                          <button
                            type="button"
                            onClick={() => addComponentToMix(comp.id)}
                            className="mt-spring-btn inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-secondary/20 hover:bg-secondary text-ink font-bold text-[11px]"
                          >
                            <Plus className="w-3 h-3" />
                            Add to Mix
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </>
        )}

        {section === 'mixes' && (
          <div className="space-y-3">
            <div className="p-2.5 rounded-xl bg-primary/5 border border-primary/20 text-xs text-muted">
              <strong className="text-ink flex items-center gap-1 mb-0.5">
                <Layers className="w-3.5 h-3.5 text-primary" />
                Composable Mixes
              </strong>
              Open a complete pipeline or click <strong>Nest into Mix</strong> to combine reusable Sub-Mixes into your current workflow!
            </div>

            {workflows.map((wf) => (
              <div key={wf.id} className="mt-themed-card mt-card-grain p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-xs text-ink">{wf.name}</h3>
                    <p className="text-[10px] font-mono text-muted">
                      v{wf.version} · {wf.nodes.length} steps · {wf.schema_ref}@{wf.schema_version}
                    </p>
                  </div>
                  <LifecycleBadge lifecycle={wf.lifecycle ?? 'Community Verified'} />
                </div>
                <p className="text-[11px] text-muted line-clamp-3">{wf.description}</p>
                <div className="flex flex-wrap gap-1">
                  {wf.tags.map((t) => (
                    <span
                      key={t}
                      className="px-1.5 py-0.5 rounded bg-subtle text-[10px] font-medium text-muted"
                    >
                      {t}
                    </span>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => loadWorkflowIntoMix(wf)}
                    className="mt-spring-btn py-1.5 px-2 rounded-lg bg-primary text-white text-[11px] font-bold flex items-center justify-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" />
                    Load Mix
                  </button>
                  <button
                    type="button"
                    onClick={() => nestSubMixIntoMix(wf.id)}
                    className="mt-spring-btn py-1.5 px-2 rounded-lg border border-tertiary text-tertiary hover:bg-tertiary hover:text-white text-[11px] font-bold flex items-center justify-center gap-1"
                    title="Combine / nest all steps of this Mix into your current Mix"
                  >
                    <GitMerge className="w-3 h-3" />
                    Nest into Mix
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {section === 'wishlist' && (
          <div className="space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!wishTitle.trim()) return;
                addWishlistItem({
                  title: wishTitle.trim(),
                  request_type: 'component',
                  suggested_category: categories[0]?.name || 'General',
                  submitted_by: 'Community Researcher',
                  comments: wishNotes.trim() || 'Requested in local MixTape Studio.'
                });
                setWishTitle('');
                setWishNotes('');
              }}
              className="mt-themed-card p-2.5 space-y-2 text-xs"
            >
              <div className="font-bold text-ink">Request a Track or Sub-Mix</div>
              <input
                type="text"
                value={wishTitle}
                onChange={(e) => setWishTitle(e.target.value)}
                placeholder="e.g., Automated Field Sensor QAQC Validator..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas"
              />
              <textarea
                rows={2}
                value={wishNotes}
                onChange={(e) => setWishNotes(e.target.value)}
                placeholder="Use case & expected inputs/outputs..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-bordercol bg-canvas"
              />
              <button
                type="submit"
                className="mt-spring-btn w-full py-1.5 rounded-lg bg-primary text-white font-bold"
              >
                + Add to Local Wishlist
              </button>
              {config.templateSandboxMode && (
                <p className="text-[10px] text-amber-800">
                  Sandbox Mode: Saved locally (upstream GitHub Issue creation locked until forked).
                </p>
              )}
            </form>

            {wishlist.map((item) => (
              <div key={item.id} className="mt-themed-card p-2.5 space-y-1.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold text-ink">{item.title}</span>
                  <button
                    type="button"
                    onClick={() => upvoteWishlist(item.id)}
                    className="mt-spring-btn inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-bold text-[11px]"
                  >
                    <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
                    {item.upvotes}
                  </button>
                </div>
                <p className="text-[11px] text-muted">{item.comments}</p>
                <div className="text-[10px] text-muted font-mono">
                  {item.request_type} · {item.suggested_category} · {item.created_at}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};

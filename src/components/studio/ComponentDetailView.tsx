import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  MessageSquarePlus,
  Plus,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { isTemplateSandboxLocked } from '../../domain/loader';
import { triggerBrowserDownload } from '../../engine/exporters';
import { buildComponentDiscussionSearchUrl } from '../../engine/githubSubmits';
import { reviewComponent } from '../../review-engine';
import { useMixStore } from '../../store/useMixStore';
import { TabAccent } from '../../types/mixtape';
import {
  CategoryIllustrationBadge,
  FairScoreBadge,
  StatusPill,
} from '../common/StatusAndCategoryBadges';
import { FormattedMarkdown } from '../common/FormattedMarkdown';

export const ComponentDetailView: React.FC<{
  componentId: string;
  nodeId?: string;
  accent: TabAccent;
}> = ({ componentId, nodeId, accent }) => {
  const {
    config,
    catalog,
    ruleset,
    schemas,
    activeSchemaRef,
    activeSchemaVersion,
    addComponentToMix,
    openCatalogComponentTab,
    ratings,
    addCommunityRating,
    setConfigModalOpen,
  } = useMixStore();

  const sandboxLocked = isTemplateSandboxLocked(config);

  const [copiedJson, setCopiedJson] = useState(false);
  const [showRawJson, setShowRawJson] = useState(false);
  const [newAuthor, setNewAuthor] = useState('');
  const [newAffiliation, setNewAffiliation] = useState('');
  const [newStars, setNewStars] = useState(5);
  const [newComment, setNewComment] = useState('');

  const comp = useMemo(
    () => catalog.find((c) => c.id === componentId),
    [catalog, componentId]
  );

  const activeSchema = useMemo(
    () =>
      schemas.find(
        (s) => s.schema_ref === activeSchemaRef && s.schema_version === activeSchemaVersion
      ) ?? schemas[0],
    [schemas, activeSchemaRef, activeSchemaVersion]
  );

  const review = useMemo(
    () => (comp ? reviewComponent(comp, ruleset, activeSchema) : null),
    [comp, ruleset, activeSchema]
  );

  const compRatings = useMemo(
    () => ratings.filter((r) => r.component_id === componentId),
    [ratings, componentId]
  );

  const avgStars = useMemo(() => {
    if (compRatings.length === 0) return null;
    const total = compRatings.reduce((acc, r) => acc + r.rating, 0);
    return (total / compRatings.length).toFixed(1);
  }, [compRatings]);

  if (!comp || !review) {
    return (
      <div className="p-8 text-sm text-slate-500">Component `{componentId}` not found.</div>
    );
  }

  const isMixTab = accent === 'mix';
  const discussionUrl = buildComponentDiscussionSearchUrl(config, comp.id);

  return (
    <div className="h-full overflow-y-auto p-6 space-y-6">
      {/* Accent Header Banner */}
      <div
        className={`rounded-2xl border p-5 space-y-4 ${
          isMixTab
            ? 'border-mix-500/40 bg-gradient-to-r from-mix-500/10 via-teal-500/5 to-transparent'
            : 'border-catalog-500/40 bg-gradient-to-r from-catalog-500/10 via-sky-500/5 to-transparent'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <CategoryIllustrationBadge
              category={comp.category}
              imageUrl={comp.metadata.image_url}
              size="lg"
            />
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                    isMixTab
                      ? 'bg-mix-500/20 text-mix-600 dark:text-mix-300'
                      : 'bg-catalog-500/20 text-catalog-600 dark:text-catalog-300'
                  }`}
                >
                  {isMixTab ? `My Mix Node (${nodeId})` : 'Catalog Track Spec'}
                </span>
                <StatusPill status={comp.status} size="sm" />
                <FairScoreBadge score={review.overallScore} />
                <span className="rounded-md bg-slate-200/70 dark:bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-700 dark:text-slate-300">
                  {comp.id} @ v{comp.version}
                </span>
              </div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                {comp.long_name}
              </h1>
              <p className="text-xs text-slate-600 dark:text-slate-300 max-w-3xl">
                {comp.description}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => addComponentToMix(comp.id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-mix-500 hover:bg-mix-600 text-slate-950 font-semibold px-3.5 py-2 text-xs shadow-sm transition"
            >
              <Plus className="w-4 h-4" />
              Add to My Mix
            </button>
            <button
              onClick={() => {
                navigator.clipboard.writeText(JSON.stringify(comp, null, 2));
                setCopiedJson(true);
                setTimeout(() => setCopiedJson(false), 1800);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {copiedJson ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedJson ? 'Copied JSON' : 'Copy JSON'}
            </button>
            <button
              onClick={() =>
                triggerBrowserDownload(
                  `${comp.id}.json`,
                  JSON.stringify(comp, null, 2),
                  'application/json'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              `.json`
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
          <span className="font-mono rounded-md bg-teal-500/10 border border-teal-500/25 px-2 py-0.5 text-teal-700 dark:text-teal-300">
            Schema: {comp.schema_ref} @ v{comp.schema_version}
          </span>
          {comp.keywords.map((kw) => (
            <span
              key={kw}
              className="rounded-full bg-slate-200/70 dark:bg-slate-800/90 px-2.5 py-0.5 text-[11px] text-slate-600 dark:text-slate-300"
            >
              #{kw}
            </span>
          ))}
        </div>
      </div>

      {/* Input & Output Schema Contracts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-4 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Inputs ({comp.inputs.length})
          </h2>
          {comp.inputs.length === 0 ? (
            <p className="text-xs italic text-slate-400">
              Root source component — requires no upstream workflow inputs.
            </p>
          ) : (
            <div className="space-y-2">
              {comp.inputs.map((inp) => (
                <div
                  key={inp.name}
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {inp.name}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-slate-200 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:text-slate-300">
                        {inp.data_type}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          inp.required
                            ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {inp.required ? 'Required' : 'Optional'}
                      </span>
                    </div>
                  </div>
                  <div className="font-mono text-[11px] text-catalog-600 dark:text-catalog-400">
                    {inp.schema_path}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {inp.description}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-4 space-y-3">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Outputs ({comp.outputs.length})
          </h2>
          {comp.outputs.length === 0 ? (
            <p className="text-xs italic text-slate-400">Terminal reporting/sink step.</p>
          ) : (
            <div className="space-y-2">
              {comp.outputs.map((out) => (
                <div
                  key={out.name}
                  className="rounded-xl border border-teal-500/25 bg-teal-500/5 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {out.name}
                    </span>
                    <span className="rounded bg-teal-500/15 px-1.5 py-0.5 font-mono text-[10px] text-teal-700 dark:text-teal-300">
                      {out.data_type}
                    </span>
                  </div>
                  <div className="font-mono text-[11px] text-teal-600 dark:text-teal-400">
                    {out.schema_path}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {out.description}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Methodology README + Provenance Metadata */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Methodology &amp; Reproducibility Notes
            </h2>
            <button
              onClick={() => setShowRawJson((v) => !v)}
              className="inline-flex items-center gap-1 text-xs text-catalog-600 dark:text-catalog-400 hover:underline"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              {showRawJson ? 'Hide Raw JSON' : 'Inspect Standardized JSON'}
            </button>
          </div>

          <div className="pt-1">
            <FormattedMarkdown content={comp.metadata.readme_markdown} />
          </div>

          {showRawJson && (
            <pre className="mt-3 rounded-xl bg-slate-950 text-slate-200 p-4 text-[11px] font-mono overflow-x-auto border border-slate-800">
              {JSON.stringify(comp, null, 2)}
            </pre>
          )}
        </div>

        {/* Linked QAQC, Citations & FAIR Breakdown */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4 text-xs">
          <div>
            <h3 className="font-bold uppercase tracking-wider text-[11px] text-slate-500 dark:text-slate-400 mb-2">
              Recommended Linked QAQC
            </h3>
            {comp.linked_qaqc.length === 0 ? (
              <p className="text-slate-400 italic">None declared.</p>
            ) : (
              <div className="space-y-1.5">
                {comp.linked_qaqc.map((qId) => {
                  const qComp = catalog.find((c) => c.id === qId);
                  return (
                    <div
                      key={qId}
                      className="flex items-center justify-between rounded-xl border border-teal-500/25 bg-teal-500/5 px-3 py-2"
                    >
                      <button
                        onClick={() => openCatalogComponentTab(qId)}
                        className="flex items-center gap-2 text-left font-medium text-teal-700 dark:text-teal-300 hover:underline"
                      >
                        <ShieldCheck className="w-4 h-4 shrink-0" />
                        <span>{qComp?.short_name ?? qId}</span>
                      </button>
                      <button
                        onClick={() => addComponentToMix(qId, { skipQaqcPrompt: true })}
                        className="rounded bg-teal-500/20 hover:bg-teal-500 hover:text-slate-950 px-2 py-0.5 text-[11px] font-semibold text-teal-700 dark:text-teal-200 transition"
                      >
                        + Add
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <h3 className="font-bold uppercase tracking-wider text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
              Citations &amp; External Links
            </h3>
            <ul className="space-y-1.5">
              {comp.citations.map((cit) => (
                <li key={cit}>
                  <a
                    href={cit}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-catalog-600 dark:text-catalog-400 hover:underline break-all"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    {cit}
                  </a>
                </li>
              ))}
              {comp.metadata.links.map((lnk) => (
                <li key={lnk.url}>
                  <a
                    href={lnk.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-catalog-600 dark:text-catalog-400 hover:underline"
                  >
                    <ExternalLink className="w-3 h-3 shrink-0" />
                    {lnk.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
            <div>
              <strong>Submitted by:</strong> {comp.metadata.submitted_by || 'Community'}
            </div>
            <div>
              <strong>Reviewed by:</strong> {comp.metadata.reviewed_by || 'Pending review'}
            </div>
            {comp.metadata.settings_files.length > 0 && (
              <div>
                <strong>Config templates:</strong>{' '}
                <span className="font-mono">{comp.metadata.settings_files.join(', ')}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* OPTIONAL COMMUNITY RATINGS & REVIEWS (Toggled via mixtape.config.json) */}
      {config.features.enableRatingsAndReviews && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                Community Ratings &amp; Peer Notes
              </h2>
              {avgStars && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-300">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  {avgStars} / 5 ({compRatings.length})
                </span>
              )}
            </div>
            {sandboxLocked ? (
              <button
                type="button"
                onClick={() => setConfigModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                Unlock GitHub Discussions in Config
              </button>
            ) : (
              <a
                href={discussionUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-catalog-600 dark:text-catalog-400 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
                GitHub Discussions (`{comp.id}`) ↗
              </a>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              {compRatings.length === 0 ? (
                <p className="text-xs text-slate-500 italic">
                  No community reviews recorded yet for `{comp.id}`. Share field verification notes!
                </p>
              ) : (
                compRatings.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {r.author}{' '}
                        <span className="font-normal text-slate-500">• {r.affiliation}</span>
                      </span>
                      <span className="inline-flex items-center text-amber-500">
                        {Array.from({ length: r.rating }).map((_, idx) => (
                          <Star key={idx} className="w-3 h-3 fill-current" />
                        ))}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{r.comment}</p>
                    <div className="text-[10px] text-slate-400 flex justify-between">
                      <span>{r.created_at}</span>
                      {r.github_discussion_ref && <span>{r.github_discussion_ref}</span>}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Add Peer Field Note */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newComment.trim()) return;
                addCommunityRating({
                  component_id: comp.id,
                  author: newAuthor.trim() || 'Community Researcher',
                  affiliation: newAffiliation.trim() || 'Open Science User',
                  rating: newStars,
                  comment: newComment.trim(),
                  github_discussion_ref: 'Local Preview • Sync via GitHub Discussions',
                });
                setNewComment('');
              }}
              className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-3.5 space-y-2.5 text-xs"
            >
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                Log Peer Verification Note
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newAuthor}
                  onChange={(e) => setNewAuthor(e.target.value)}
                  placeholder="Your Name"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={newAffiliation}
                  onChange={(e) => setNewAffiliation(e.target.value)}
                  placeholder="Lab / Center"
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-slate-500">Rating:</span>
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setNewStars(star)}
                    className={`p-0.5 ${
                      star <= newStars ? 'text-amber-500' : 'text-slate-300 dark:text-slate-700'
                    }`}
                  >
                    <Star className="w-4 h-4 fill-current" />
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Share calibration notes, SNR edge cases, or deployment benchmarks..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="rounded-lg bg-catalog-500 hover:bg-catalog-600 text-white font-semibold px-3 py-1.5 text-xs"
              >
                Post Field Note
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Compass, Sparkles, X } from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import type { AppMode } from '../../types/mixtape';

interface TourStep {
  selector: string;
  requiredMode: AppMode;
  title: string;
  targetLabel: string;
  body: string;
  highlightNote: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    selector: '[data-tour="mode-switcher"]',
    requiredMode: 'build',
    title: 'Four Connected Studio Modes: Explore · Mix · Play · Manage',
    targetLabel: 'Upper-Left View Switcher',
    body: 'Use the view dropdown right under the MixTape cassette emblem to move seamlessly from R&D prototyping (Explore), to visual pipeline wiring (Mix), step-by-step execution (Play: Run Workflows), and multi-repo project tracking (Manage).',
    highlightNote: 'Spend more time on science and less on data wrangling — 100% static-first and shareable as JSON.'
  },
  {
    selector: '[data-tour="explore-workbench"]',
    requiredMode: 'explore',
    title: 'Explore Mode: Experiment → Review → Graduate to a Track',
    targetLabel: 'Explore R&D Workbench',
    body: 'Prototype Marimo notebooks or Quarto (.qmd) reports safely on row-capped dataset previews, pause at human_review_checkpoint gates synced to your Manage board, run the Red/Yellow/Green Code Check, and graduate your code into a reusable Mix Catalog Track in 1 click!',
    highlightNote: 'Automatically extracts your Python/R dependencies (pyproject.toml / environment.yml), schema paths, and Pointblank QAQC hooks.'
  },
  {
    selector: '[data-tour="catalog-panel"]',
    requiredMode: 'build',
    title: '7-Stage Track Library, Composable Mixes & Retired Provenance',
    targetLabel: 'Left Panel — Catalog',
    body: 'Search and filter vetted tracks (including graduated Explore tracks!), step through numbered stages (separating 6. Archive and 7. Synthesis Products), or compose nested Sub-Mixes.',
    highlightNote: 'Historical tracks can be tagged "Retired" so past publications remain 100% reproducible.'
  },
  {
    selector: '[data-tour="center-studio"]',
    requiredMode: 'build',
    title: 'Clean Studio Canvas, Component Specs & Tips',
    targetLabel: 'Center Panel — The Studio',
    body: 'Inspect any track specification, wire branching workflows with live green/red schema diagnostics, toggle the optional Workflow Mini-Map, and click any ⓘ button for deeper technical context without clutter.',
    highlightNote: 'Click any unwired input port right on a workflow card to bind a dataset path inline.'
  },
  {
    selector: '[data-tour="right-mix-panel"]',
    requiredMode: 'build',
    title: 'My Mix Sequencer, Play & Multi-Repo Manage',
    targetLabel: 'Right Panel — My Mix',
    body: 'Review ordered workflow steps and I/O schema status here — then launch Play: Run Workflows to confirm upstream QAQC, run steps, and sync progress to your Manage board.',
    highlightNote: 'In Manage, each project can link to its own collaborative GitHub repository and issue!'
  },
  {
    selector: '[data-tour="settings-trigger"]',
    requiredMode: 'build',
    title: 'Settings Cog, Day/Night & Isolated User Data',
    targetLabel: 'Upper-Right Settings & Day/Night',
    body: 'Flip between Day and Night modes in one click, or open the Settings Cog to load Profiles, Themes, Work Environment (Sandbox / Local / Cloud), Export, Extensions, and Schemas directly into The Studio.',
    highlightNote: 'User drafts, /user-workspace/functions/, .user-config/, and .secrets/ stay strictly gitignored and separated from base code.'
  }
];

interface BoxRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * Studio-Integrated Guided Tour:
 * Centers the Tour card cleanly inside the active Studio/Workbench area,
 * drawing live SVG pointer arrows outward to each highlighted UI component without auto-scrolling.
 */
export const GuidedTourModal: React.FC = () => {
  const { tourOpen, setTourOpen, appMode, setAppMode } = useMixStore();
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<BoxRect | null>(null);
  const [studioRect, setStudioRect] = useState<BoxRect | null>(null);

  // If opened while in Explore Mode, start directly on the Explore tour step!
  useEffect(() => {
    if (tourOpen) {
      setStepIdx(appMode === 'explore' ? 1 : 0);
    }
  }, [tourOpen]);

  const step = TOUR_STEPS[stepIdx] ?? TOUR_STEPS[0];

  useEffect(() => {
    if (!tourOpen) return undefined;
    if (appMode !== step.requiredMode) {
      setAppMode(step.requiredMode);
    }

    const measure = () => {
      const studioEl =
        document.querySelector('[data-tour="center-studio"]') ||
        document.querySelector('[data-tour="explore-workbench"]');
      if (studioEl) {
        const sr = studioEl.getBoundingClientRect();
        if (sr.width > 0 && sr.height > 0) {
          setStudioRect({ top: sr.top, left: sr.left, width: sr.width, height: sr.height });
        }
      } else {
        setStudioRect(null);
      }

      const el = document.querySelector(step.selector);
      if (!el) {
        setTargetRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        setTargetRect(null);
      } else {
        setTargetRect({ top: r.top, left: r.left, width: r.width, height: r.height });
      }
    };

    const raf = requestAnimationFrame(measure);
    const timer = window.setTimeout(measure, 100);
    window.addEventListener('resize', measure);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTourOpen(false);
      if (e.key === 'ArrowRight') setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setStepIdx((i) => Math.max(0, i - 1));
    };
    document.addEventListener('keydown', onKey);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('resize', measure);
      document.removeEventListener('keydown', onKey);
    };
  }, [tourOpen, stepIdx, step.selector, step.requiredMode, appMode, setAppMode, setTourOpen]);

  if (!tourOpen) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  const cardW = Math.min(480, vw - 36);
  const cardH = 310;
  const studioCenterX = studioRect ? studioRect.left + studioRect.width / 2 : vw / 2;
  const studioCenterY = studioRect ? studioRect.top + studioRect.height / 2 : vh / 2;

  const cardLeft = Math.max(16, Math.min(studioCenterX - cardW / 2, vw - cardW - 16));
  const cardTop = Math.max(84, Math.min(studioCenterY - cardH / 2, vh - cardH - 20));

  const isFullCenterStep =
    step.selector === '[data-tour="center-studio"]' ||
    step.selector === '[data-tour="explore-workbench"]';
  let arrowPath: string | null = null;

  if (targetRect && !isFullCenterStep) {
    const targetCenterX = targetRect.left + targetRect.width / 2;
    const targetCenterY = targetRect.top + targetRect.height / 2;
    const cardMidX = cardLeft + cardW / 2;
    const cardMidY = cardTop + cardH / 2;

    const dx = targetCenterX - cardMidX;
    const dy = targetCenterY - cardMidY;

    let startX = cardMidX;
    let startY = cardMidY;
    let endX = targetCenterX;
    let endY = targetCenterY;

    if (Math.abs(dy) > Math.abs(dx) * 0.85 && dy < 0) {
      startX = Math.max(cardLeft + 48, Math.min(cardLeft + cardW - 48, targetCenterX));
      startY = cardTop - 4;
      endX = targetCenterX;
      endY = targetRect.top + targetRect.height + 10;
    } else if (dx < 0) {
      startX = cardLeft - 6;
      startY = cardMidY - 12;
      endX = Math.min(targetRect.left + targetRect.width + 8, cardLeft - 24);
      endY = Math.max(targetRect.top + 60, Math.min(cardMidY - 12, targetRect.top + targetRect.height - 60));
    } else {
      startX = cardLeft + cardW + 6;
      startY = cardMidY - 12;
      endX = Math.max(targetRect.left - 8, cardLeft + cardW + 24);
      endY = Math.max(targetRect.top + 60, Math.min(cardMidY - 12, targetRect.top + targetRect.height - 60));
    }

    const ctrlX = (startX + endX) / 2;
    const ctrlY = startY + (endY - startY) * 0.25;
    arrowPath = `M ${startX} ${startY} Q ${ctrlX} ${ctrlY}, ${endX} ${endY}`;
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Studio Guided Tour"
      className="fixed inset-0 z-50 pointer-events-auto"
    >
      <div
        onClick={() => setTourOpen(false)}
        className="absolute inset-0 bg-slate-950/25 backdrop-blur-[1px] transition-opacity"
      />

      {targetRect && (
        <div
          style={{
            top: Math.max(4, targetRect.top - 4),
            left: Math.max(4, targetRect.left - 4),
            width: Math.min(vw - 8, targetRect.width + 8),
            height: Math.min(vh - 8, targetRect.height + 8)
          }}
          className="fixed pointer-events-none rounded-2xl border-2 border-secondary ring-4 ring-secondary/30 shadow-[0_0_28px_rgba(245,158,11,0.4)] transition-all duration-300 ease-spring z-50"
        />
      )}

      {arrowPath && (
        <svg
          className="fixed inset-0 w-full h-full pointer-events-none z-50"
          aria-hidden="true"
        >
          <defs>
            <marker
              id="tour-arrowhead"
              markerWidth="10"
              markerHeight="10"
              refX="8"
              refY="5"
              orient="auto"
            >
              <path d="M 0 1 L 9 5 L 0 9 z" fill="#f59e0b" />
            </marker>
          </defs>
          <path
            d={arrowPath}
            fill="none"
            stroke="#f59e0b"
            strokeWidth="3.2"
            strokeDasharray="6 4"
            strokeLinecap="round"
            markerEnd="url(#tour-arrowhead)"
          />
        </svg>
      )}

      <div
        style={{ top: cardTop, left: cardLeft, width: cardW }}
        className="fixed z-50 mt-themed-card mt-card-grain border-2 border-primary/50 p-6 space-y-4 shadow-elevated animate-popover-in"
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-bordercol/80">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-primary/15 text-primary text-[11px] font-extrabold border border-primary/30">
              <Compass className="w-3.5 h-3.5" />
              Studio Guide · {stepIdx + 1} / {TOUR_STEPS.length}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-secondary/20 border border-secondary/40 text-[10px] font-mono font-bold text-ink">
              {step.targetLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setTourOpen(false)}
            className="p-1 rounded-lg hover:bg-subtle text-muted hover:text-ink"
            aria-label="Close Studio Guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <h2 className="font-display text-lg font-extrabold text-ink leading-snug">
            {step.title}
          </h2>
          <p className="text-xs text-muted leading-relaxed">{step.body}</p>
        </div>

        <div className="p-3 rounded-xl bg-primary/10 border border-primary/25 text-xs text-ink flex items-start gap-2.5">
          <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" />
          <span className="font-medium">{step.highlightNote}</span>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-bordercol">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
            className="mt-spring-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-bordercol bg-surface disabled:opacity-40 text-xs font-bold"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>

          <div className="flex items-center gap-1.5">
            {TOUR_STEPS.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setStepIdx(idx)}
                aria-label={`Jump to step ${idx + 1}`}
                className={`h-2 rounded-full transition-all duration-300 ${
                  idx === stepIdx ? 'w-6 bg-primary' : 'w-2 bg-bordercol hover:bg-muted'
                }`}
              />
            ))}
          </div>

          {stepIdx < TOUR_STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStepIdx((i) => i + 1)}
              className="mt-spring-btn inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-primary text-white text-xs font-extrabold shadow-sm"
            >
              Next
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setStepIdx(0);
                setTourOpen(false);
              }}
              className="mt-spring-btn px-4 py-1.5 rounded-xl bg-tertiary text-white text-xs font-extrabold shadow-sm"
            >
              Start Exploring!
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

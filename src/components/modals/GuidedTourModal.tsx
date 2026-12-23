import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Compass, Kanban, Play, Search, Sliders, Sparkles, X } from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';
import type { AppMode } from '../../types/mixtape';

interface TourStep {
  selector: string;
  title: string;
  targetLabel: string;
  body: string;
  highlightNote: string;
}

const TOURS_BY_MODE: Record<AppMode, { modeTitle: string; centerSelector: string; steps: TourStep[] }> = {
  explore: {
    modeTitle: 'Explore Tour',
    centerSelector: '[data-tour="explore-center-panel"]',
    steps: [
      {
        selector: '[data-tour="explore-left-panel"]',
        title: 'Explore Library & Row Guardrail',
        targetLabel: 'Left — Explore Library',
        body: 'Open a Marimo Notebook or Quarto Document, fork vetted starters with old receipts stripped, and cap preview rows to protect memory and cloud budgets.',
        highlightNote: 'Use "Schema Draft" for a 0-cost synthetic preview table.'
      },
      {
        selector: '[data-tour="explore-center-panel"]',
        title: 'Source, Resizable Split & Pop-out Preview',
        targetLabel: 'Center — Workbench',
        body: 'Work across multiple tabs, drag the Source/Preview split width, save local Snapshots, or open a live-synced Sandbox Preview window.',
        highlightNote: 'Click "Full Screen ↗" anytime to focus on the Center Studio.'
      },
      {
        selector: '[data-tour="explore-right-panel"]',
        title: 'Assistant, Code Check & Track Graduation',
        targetLabel: 'Right — Assistant & Check',
        body: 'Insert saved functions, run the Red / Yellow / Green Code Check, and graduate your notebook into a reusable Mix Catalog Track in 1 click.',
        highlightNote: 'Bundles pyproject.toml, environment.yml, and schema ports automatically.'
      }
    ]
  },
  build: {
    modeTitle: 'Mix Tour',
    centerSelector: '[data-tour="center-studio"]',
    steps: [
      {
        selector: '[data-tour="mode-switcher"]',
        title: 'Four Symmetric Studio Views',
        targetLabel: 'Header — View Switcher',
        body: 'Move seamlessly between Explore (R&D), Mix (Build Studio), Play (Run Workflows), and Manage (Studio Manager) right beside the cassette logo.',
        highlightNote: 'Click any ⓘ button across MixTape for details without clutter.'
      },
      {
        selector: '[data-tour="catalog-panel"]',
        title: '7-Stage Catalog & Composable Mixes',
        targetLabel: 'Left — Catalog',
        body: 'Filter tracks by status (including Retired), browse stages separating 6. Archive and 7. Synthesis Products, or nest Sub-Mixes.',
        highlightNote: 'Tracks graduated from Explore appear directly in this Catalog.'
      },
      {
        selector: '[data-tour="center-studio"]',
        title: 'Multi-Tab Canvas & Live Diagnostics',
        targetLabel: 'Center — Mix Studio',
        body: 'Inspect specs, wire branching pipelines with green/red port diagnostics, toggle the Mini-Map, or launch Full Screen ↗ in a new page.',
        highlightNote: 'Click any unwired input port on a card to bind a dataset URI inline.'
      },
      {
        selector: '[data-tour="right-mix-panel"]',
        title: 'My Mix Sequencer & Export',
        targetLabel: 'Right — My Mix',
        body: 'Review ordered steps and port readiness, then launch Play to execute or Export to .drawio.svg, RO-Crate, YAML, or JSON.',
        highlightNote: 'Personal settings stay isolated from global repo files via Settings.'
      }
    ]
  },
  deploy: {
    modeTitle: 'Play Tour',
    centerSelector: '[data-tour="play-center-panel"]',
    steps: [
      {
        selector: '[data-tour="play-left-panel"]',
        title: 'Step Queue & Offline Policy',
        targetLabel: 'Left — Step Queue',
        body: 'Select a workflow, toggle vetted_registry or offline local_handoff_only policy, and click (or double-click for a tab) any ordered step.',
        highlightNote: 'Saving an upstream step automatically unlocks downstream steps.'
      },
      {
        selector: '[data-tour="play-center-panel"]',
        title: '3-Step Runner & Offline QAQC',
        targetLabel: 'Center — Play Studio',
        body: '1. Confirm Inputs, 2. Download a local Run Kit, validate CSV/TSV in an offline Worker, or attach run-receipt.json, and 3. Save & Verify.',
        highlightNote: 'Local file hashing computes SHA-256 in browser with zero uploads.'
      },
      {
        selector: '[data-tour="play-right-panel"]',
        title: 'Live Run Status & Manage Sync',
        targetLabel: 'Right — Run Status',
        body: 'Track completion progress, sharing governance, timestamps, and live handoff events streaming directly into Manage.',
        highlightNote: 'Version drift or offline runs show clear non-blocking advisories.'
      }
    ]
  },
  manager: {
    modeTitle: 'Manage Tour',
    centerSelector: '[data-tour="manage-center-panel"]',
    steps: [
      {
        selector: '[data-tour="manage-left-panel"]',
        title: 'Projects, Repeatable Runs & GitHub',
        targetLabel: 'Left — Projects & GitHub',
        body: 'Clone repeatable runs by swapping only the dataset URI, and link each project to any collaborative GitHub repository (owner/repo).',
        highlightNote: 'Works with zero stored GitHub tokens via pre-filled Issue links.'
      },
      {
        selector: '[data-tour="manage-center-panel"]',
        title: 'Timestamps, Kanban & 1:1 Issues',
        targetLabel: 'Center — Manage Studio',
        body: 'Switch between Timestamps & Friction, the Kanban Board, and ready-to-paste 1:1 GitHub Issue checklists — or open Full Screen ↗.',
        highlightNote: 'Explore human checkpoints appear automatically as review_gate tasks.'
      },
      {
        selector: '[data-tour="manage-right-panel"]',
        title: 'Zero-Key Filter & Automation',
        targetLabel: 'Right — Filter & Automation',
        body: 'Filter delays, warnings, steps, wires, or POCs locally with zero API keys, and configure automatic QAQC handoffs.',
        highlightNote: 'Export portable project logs anytime as JSON or YAML.'
      }
    ]
  }
};

interface BoxRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * View-Scoped Studio Guided Tour:
 * Centers the Tour card squarely inside the active Studio View's Center Panel,
 * drawing live SVG pointer arrows outward to each highlighted UI component without auto-scrolling.
 */
export const GuidedTourModal: React.FC = () => {
  const { tourOpen, tourScope, launchTour, setTourOpen, appMode, setAppMode } = useMixStore();
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<BoxRect | null>(null);
  const [studioRect, setStudioRect] = useState<BoxRect | null>(null);

  const activeTour = TOURS_BY_MODE[tourScope] ?? TOURS_BY_MODE.build;
  const steps = activeTour.steps;
  const step = steps[stepIdx] ?? steps[0];

  useEffect(() => {
    setStepIdx(0);
  }, [tourScope, tourOpen]);

  useEffect(() => {
    if (!tourOpen) return undefined;
    if (appMode !== tourScope) {
      setAppMode(tourScope);
    }

    const measure = () => {
      const studioEl = document.querySelector(activeTour.centerSelector);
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
      if (e.key === 'ArrowRight') setStepIdx((i) => Math.min(steps.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setStepIdx((i) => Math.max(0, i - 1));
    };
    document.addEventListener('keydown', onKey);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('resize', measure);
      document.removeEventListener('keydown', onKey);
    };
  }, [
    tourOpen,
    tourScope,
    stepIdx,
    step.selector,
    activeTour.centerSelector,
    steps.length,
    appMode,
    setAppMode,
    setTourOpen
  ]);

  if (!tourOpen) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  const cardW = Math.min(480, vw - 36);
  const cardH = 320;
  const studioCenterX = studioRect ? studioRect.left + studioRect.width / 2 : vw / 2;
  const studioCenterY = studioRect ? studioRect.top + studioRect.height / 2 : vh / 2;

  const cardLeft = Math.max(16, Math.min(studioCenterX - cardW / 2, vw - cardW - 16));
  const cardTop = Math.max(92, Math.min(studioCenterY - cardH / 2, vh - cardH - 20));

  const isCenterTarget = step.selector === activeTour.centerSelector;
  let arrowPath: string | null = null;

  if (targetRect && !isCenterTarget) {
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
      endY = Math.max(
        targetRect.top + 60,
        Math.min(cardMidY - 12, targetRect.top + targetRect.height - 60)
      );
    } else {
      startX = cardLeft + cardW + 6;
      startY = cardMidY - 12;
      endX = Math.max(targetRect.left - 8, cardLeft + cardW + 24);
      endY = Math.max(
        targetRect.top + 60,
        Math.min(cardMidY - 12, targetRect.top + targetRect.height - 60)
      );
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
        className="fixed z-50 mt-themed-card mt-card-grain border-2 border-primary/50 p-5 space-y-3.5 shadow-elevated animate-popover-in"
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-bordercol/80">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary/15 text-primary text-[11px] font-extrabold border border-primary/30">
              <Compass className="w-3.5 h-3.5" />
              {activeTour.modeTitle} · {stepIdx + 1}/{steps.length}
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

        {/* View Tour Switcher Pills */}
        <div className="flex items-center gap-1.5 text-[10px]">
          {(
            [
              { id: 'explore' as AppMode, label: 'Explore', icon: <Search className="w-3 h-3" /> },
              { id: 'build' as AppMode, label: 'Mix', icon: <Sliders className="w-3 h-3" /> },
              { id: 'deploy' as AppMode, label: 'Play', icon: <Play className="w-3 h-3" /> },
              { id: 'manager' as AppMode, label: 'Manage', icon: <Kanban className="w-3 h-3" /> }
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => launchTour(m.id)}
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-bold border transition-colors ${
                tourScope === m.id
                  ? 'bg-primary text-white border-primary'
                  : 'bg-subtle text-muted border-bordercol hover:text-ink'
              }`}
            >
              {m.icon}
              <span>{m.label}</span>
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <h2 className="font-display text-base sm:text-lg font-extrabold text-ink leading-snug">
            {step.title}
          </h2>
          <p className="text-xs text-muted leading-relaxed">{step.body}</p>
        </div>

        <div className="p-2.5 rounded-xl bg-primary/10 border border-primary/25 text-xs text-ink flex items-start gap-2">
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
            {steps.map((_, idx) => (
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

          {stepIdx < steps.length - 1 ? (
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
              Done!
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

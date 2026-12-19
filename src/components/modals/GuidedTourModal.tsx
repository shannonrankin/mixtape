import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Compass, Sparkles, X } from 'lucide-react';
import { useMixStore } from '../../store/useMixStore';

interface TourStep {
  selector: string;
  placement: 'bottom' | 'right' | 'left' | 'center';
  title: string;
  targetHint: string;
  body: string;
  highlightNote: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    selector: '[data-tour="mode-switcher"]',
    placement: 'bottom',
    title: 'Spend More Time on Science, Less on Data Wrangling',
    targetHint: 'Mix · Play · Studio Manager',
    body: 'MixTape v2 separates universal workflow mechanics ("the Record Player") from discipline-specific schemas and tracks ("the Albums"). Across ocean monitoring, forest canopies, camera traps, wildlife telemetry, or genomics, you build once and share reproducible pipelines as lightweight JSON.',
    highlightNote: 'Zero backend keys or cloud lock-in required — 100% static-first and fork-ready.'
  },
  {
    selector: '[data-tour="catalog-panel"]',
    placement: 'right',
    title: 'Track Library, Composable Sub-Mixes & Pointblank Wizard',
    targetHint: 'Left Panel — Catalog & Sub-Mixes',
    body: 'Browse vetted tracks, nest entire reusable Sub-Mixes inside larger workflows, or click "+ Add New" where Pointblank data validation is included by default (with an uncheck option) and immutable semantic versioning protects historical pipelines.',
    highlightNote: 'Lifecycle badges clearly distinguish Local Draft, Under Review, and Community Verified tracks.'
  },
  {
    selector: '[data-tour="center-studio"]',
    placement: 'center',
    title: 'Interactive Studio: Branching Canvas & Official DB Contracts',
    targetHint: 'Center Studio — Multi-Tab Patchbay',
    body: 'Wire linear, fan-out, or parallel QAQC branches. Schema mismatches surface clear Red dashed diagnostics without ever blocking exploration. Pick whether outputs land in a Temporary File or an Official Database (with standardized names, units, and definitions) and export editable .drawio.svg figures.',
    highlightNote: 'Click any unwired input handle right on a node to bind a dataset URI inline!'
  },
  {
    selector: '[data-tour="right-mix-panel"]',
    placement: 'left',
    title: 'My Mix Sequencer, Human-Gated Play & Studio Manager',
    targetHint: 'Right Panel — Sequencer & Play Handoff',
    body: 'Review topologically ordered stages here, then jump into Play Mode where mandatory human ACCEPT gates verify upstream QAQC before running and before saving outputs. Studio Manager tracks timestamps, POCs, and bottlenecks with a zero-key deterministic assistant.',
    highlightNote: 'Every workflow, step, and wire maps 1:1 to a GitHub Issue & Sub-Issue checklist.'
  },
  {
    selector: '[data-tour="theme-trigger"]',
    placement: 'bottom',
    title: 'Make the Studio Yours: 4 Joyful Themes & YAML/JSON Sync',
    targetHint: 'Top Right — Themes & Configurator',
    body: 'Switch seamlessly between Risograph Reef, Minimalist Canopy, Pop-Art Camera Trap, and Playful Field Notebook — and round-trip any component or workflow between canonical JSON and human-friendly YAML without losing mandatory provenance keys.',
    highlightNote: 'Ready to explore? Load the featured demo workflow in 1 click from Studio Home!'
  }
];

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * Interactive Guided Tour with Live Spotlight Ring & SVG Directional Arrow.
 * Strictly zero auto-scroll: measures visible viewport coordinates in place.
 */
export const GuidedTourModal: React.FC = () => {
  const { tourOpen, setTourOpen, appMode, setAppMode } = useMixStore();
  const [stepIdx, setStepIdx] = useState(0);
  const [targetRect, setTargetRect] = useState<RectBox | null>(null);

  const step = TOUR_STEPS[stepIdx];

  useEffect(() => {
    if (!tourOpen) return undefined;
    // Ensure Build Mode panels are visible if user launches tour from another mode
    if (appMode !== 'build' && stepIdx > 0 && stepIdx < 4) {
      setAppMode('build');
    }

    const measure = () => {
      const el = document.querySelector(step.selector);
      if (!el) {
        setTargetRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) {
        setTargetRect(null);
        return;
      }
      setTargetRect({
        top: r.top,
        left: r.left,
        width: r.width,
        height: r.height
      });
    };

    const raf = requestAnimationFrame(measure);
    window.addEventListener('resize', measure);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTourOpen(false);
      if (e.key === 'ArrowRight') setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setStepIdx((i) => Math.max(0, i - 1));
    };
    document.addEventListener('keydown', onKey);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
      document.removeEventListener('keydown', onKey);
    };
  }, [tourOpen, stepIdx, step.selector, appMode, setAppMode, setTourOpen]);

  if (!tourOpen) return null;

  // Compute anchored popover coordinates without scrolling
  const cardWidth = 430;
  let cardStyle: React.CSSProperties = {
    top: '50%',
    left: '50%',
    transform: 'translate(-50%, -50%)'
  };
  let arrowIndicator = '⊙ Highlighted Studio Region';

  if (targetRect && typeof window !== 'undefined' && window.innerWidth >= 900) {
    if (step.placement === 'bottom') {
      const left = Math.max(
        16,
        Math.min(
          targetRect.left + targetRect.width / 2 - cardWidth / 2,
          window.innerWidth - cardWidth - 16
        )
      );
      cardStyle = {
        top: Math.min(targetRect.top + targetRect.height + 22, window.innerHeight - 340),
        left
      };
      arrowIndicator = '↑ Pointing to Highlighted Bar Above';
    } else if (step.placement === 'right') {
      cardStyle = {
        top: Math.max(76, Math.min(targetRect.top + 40, window.innerHeight - 340)),
        left: Math.min(targetRect.left + targetRect.width + 22, window.innerWidth - cardWidth - 16)
      };
      arrowIndicator = '← Pointing to Highlighted Left Catalog';
    } else if (step.placement === 'left') {
      cardStyle = {
        top: Math.max(76, Math.min(targetRect.top + 40, window.innerHeight - 340)),
        left: Math.max(16, targetRect.left - cardWidth - 22)
      };
      arrowIndicator = '→ Pointing to Highlighted My Mix Sequencer';
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Interactive Studio Guided Tour"
      className="fixed inset-0 z-50 pointer-events-auto"
    >
      {/* Subtle dimmed backdrop */}
      <div
        onClick={() => setTourOpen(false)}
        className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px] transition-opacity"
      />

      {/* Live UI Target Spotlight Ring */}
      {targetRect && (
        <div
          style={{
            top: Math.max(4, targetRect.top - 4),
            left: Math.max(4, targetRect.left - 4),
            width: targetRect.width + 8,
            height: targetRect.height + 8
          }}
          className="fixed pointer-events-none rounded-2xl border-2 border-secondary ring-4 ring-secondary/35 shadow-[0_0_32px_rgba(245,158,11,0.45)] transition-all duration-300 ease-spring z-50"
        />
      )}

      {/* Anchored Tour Callout Card */}
      <div
        style={{ ...cardStyle, width: 'min(430px, calc(100vw - 32px))' }}
        className="fixed z-50 mt-themed-card mt-card-grain p-6 space-y-4 shadow-elevated animate-popover-in"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/15 text-primary text-xs font-extrabold border border-primary/25">
            <Compass className="w-3.5 h-3.5" />
            Guided Studio Tour · {stepIdx + 1} / {TOUR_STEPS.length}
          </span>
          <button
            type="button"
            onClick={() => setTourOpen(false)}
            className="p-1.5 rounded-lg hover:bg-subtle text-muted hover:text-ink"
            aria-label="Close Guided Tour"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Directional Callout Pill */}
        <div className="px-3 py-2 rounded-xl bg-secondary/20 border border-secondary/45 text-xs font-extrabold text-ink flex items-center justify-between gap-2">
          <span>{arrowIndicator}</span>
          <span className="font-mono text-[10px] text-muted truncate">{step.targetHint}</span>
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

        {/* Step Progress Dots + Controls */}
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
                aria-label={`Jump to tour step ${idx + 1}`}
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
              Start Building!
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

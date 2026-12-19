import React from 'react';
import type {
  DisciplineId,
  LifecycleState,
  SharingCode,
  TrustTier
} from '../../types/mixtape';
import { getTrustTierMeta } from '../../engine/extensions';
import { useMixStore } from '../../store/useMixStore';

export const LifecycleBadge: React.FC<{ lifecycle?: LifecycleState }> = ({
  lifecycle = 'Local Draft'
}) => {
  const styles: Record<LifecycleState, { cls: string; dot: string }> = {
    'Local Draft': {
      cls: 'bg-amber-50 text-amber-900 border-amber-300',
      dot: 'bg-amber-500'
    },
    'Under Review': {
      cls: 'bg-sky-50 text-sky-900 border-sky-300',
      dot: 'bg-sky-500'
    },
    'Community Verified': {
      cls: 'bg-emerald-50 text-emerald-900 border-emerald-300',
      dot: 'bg-emerald-500'
    }
  };
  const meta = styles[lifecycle];
  return (
    <span
      className={`mt-shutter-pill inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold border transition-spring ${meta.cls}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${meta.dot}`} />
      {lifecycle}
    </span>
  );
};

export const TrustTierBadge: React.FC<{ tier: TrustTier }> = ({ tier }) => {
  const meta = getTrustTierMeta(tier);
  return (
    <span
      title={meta.description}
      className={`mt-shutter-pill inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border transition-spring ${meta.colorClass}`}
    >
      {meta.label}
    </span>
  );
};

export const SharingCodeBadge: React.FC<{ code: SharingCode }> = ({ code }) => {
  const color =
    code === 'PUBLIC'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
      : code === 'PUBLIC_DATA_ONLY' || code === 'PACM_SUMMARY_ONLY'
        ? 'bg-teal-50 text-teal-800 border-teal-300'
        : 'bg-rose-50 text-rose-900 border-rose-300';
  return (
    <span
      title="Monotonically propagated data sharing governance scope"
      className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold border tracking-tight ${color}`}
    >
      {code}
    </span>
  );
};

/**
 * Original geometric SVG discipline mascot badge (zero artist-ripoff),
 * styled as a tactile studio emblem with layered depth.
 */
export const DisciplineMascotBadge: React.FC<{
  discipline: DisciplineId;
  size?: 'sm' | 'lg';
}> = ({ discipline, size = 'sm' }) => {
  const dim = size === 'lg' ? 'w-12 h-12 rounded-2xl' : 'w-9 h-9 rounded-xl';
  const iconDim = size === 'lg' ? 'w-7 h-7' : 'w-5 h-5';
  return (
    <span
      className={`inline-flex items-center justify-center ${dim} bg-gradient-to-br from-primary/20 via-primary/10 to-secondary/15 border border-primary/35 text-primary shadow-sm shrink-0`}
    >
      {discipline === 'acoustics' && (
        <svg viewBox="0 0 24 24" className={iconDim} fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="9" strokeOpacity="0.28" />
          <path d="M3 12h2l2-5 3 10 3-8 2 5 2-2h4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      {discipline === 'forests' && (
        <svg viewBox="0 0 24 24" className={iconDim} fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 3L5 12h4.5L6.5 18h11l-3-6H19L12 3z" strokeLinejoin="round" />
          <path d="M12 18v3" strokeLinecap="round" />
        </svg>
      )}
      {discipline === 'camera' && (
        <svg viewBox="0 0 24 24" className={iconDim} fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="6" width="18" height="14" rx="3" />
          <circle cx="12" cy="13" r="3.8" />
          <circle cx="17.5" cy="9.5" r="0.8" fill="currentColor" />
          <path d="M8 6l1.5-2h5L16 6" />
        </svg>
      )}
      {discipline === 'wildlife' && (
        <svg viewBox="0 0 24 24" className={iconDim} fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="9" strokeOpacity="0.28" />
          <polygon points="12 4 14.5 9.5 20 12 14.5 14.5 12 20 9.5 14.5 4 12 9.5 9.5 12 4" strokeLinejoin="round" />
        </svg>
      )}
      {discipline === 'genetics' && (
        <svg viewBox="0 0 24 24" className={iconDim} fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M7 4c0 5 10 5 10 10s-10 5-10 10" strokeLinecap="round" />
          <path d="M17 4c0 5-10 5-10 10s10 5 10 10" strokeLinecap="round" />
          <path d="M8.5 7.5h7M8.5 16.5h7" strokeOpacity="0.45" strokeLinecap="round" />
        </svg>
      )}
    </span>
  );
};

/**
 * Theme-aware progress bar adapting visually across all 4 themes:
 * - `sine-wave` (Risograph Reef): Animated ocean waveform SVG
 * - `canopy-bar` (Minimalist Canopy): Smooth organic gradient leaf bar
 * - `shutter-ticks` (Pop-Art Camera Trap): Bold segmented camera frame ticks
 * - `bouncy-dots` (Playful Field Notebook): Cheerful field-marker trail
 */
export const SineWaveProgressBar: React.FC<{ percent: number; label?: string }> = ({
  percent,
  label
}) => {
  const { activeThemeId, themesRegistry } = useMixStore();
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const activeTheme = themesRegistry.themes.find((t) => t.id === activeThemeId);
  const styleKind = activeTheme?.progressStyle ?? 'sine-wave';

  return (
    <div className="w-full space-y-1.5">
      {label && (
        <div className="flex items-center justify-between text-xs font-semibold text-muted">
          <span>{label}</span>
          <span className="font-mono font-extrabold text-primary px-2 py-0.5 rounded-full bg-primary/10">
            {clamped}%
          </span>
        </div>
      )}

      {styleKind === 'shutter-ticks' ? (
        <div className="grid grid-cols-10 gap-1 p-1 rounded-lg bg-subtle border-2 border-ink">
          {Array.from({ length: 10 }).map((_, idx) => {
            const filled = clamped >= (idx + 1) * 10;
            const partial = !filled && clamped > idx * 10;
            return (
              <div
                key={idx}
                className={`h-3 rounded-sm transition-all duration-300 ease-spring ${
                  filled
                    ? 'bg-primary'
                    : partial
                      ? 'bg-secondary'
                      : 'bg-surface border border-ink/25'
                }`}
              />
            );
          })}
        </div>
      ) : styleKind === 'bouncy-dots' ? (
        <div className="relative h-5 w-full rounded-full bg-subtle border border-bordercol px-1.5 flex items-center">
          <div
            className="h-3 rounded-full bg-gradient-to-r from-primary via-secondary to-tertiary transition-all duration-500 ease-spring"
            style={{ width: `${Math.max(clamped, 4)}%` }}
          />
        </div>
      ) : styleKind === 'canopy-bar' ? (
        <div className="relative h-3.5 w-full rounded-full bg-subtle border border-bordercol overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-primary to-tertiary transition-all duration-500 ease-calm"
            style={{ width: `${clamped}%` }}
          />
        </div>
      ) : (
        <div className="relative h-5 w-full rounded-full bg-subtle border border-bordercol overflow-hidden shadow-inner">
          <div
            className="h-full bg-gradient-to-r from-primary/25 via-primary/20 to-tertiary/25 transition-all duration-500 ease-spring relative overflow-hidden"
            style={{ width: `${clamped}%` }}
          >
            <svg
              className="w-[200%] h-full text-primary animate-sine-wave"
              viewBox="0 0 192 20"
              preserveAspectRatio="none"
            >
              <path
                d="M0 10 Q 12 2, 24 10 T 48 10 T 72 10 T 96 10 T 120 10 T 144 10 T 168 10 T 192 10"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.8"
              />
            </svg>
          </div>
        </div>
      )}
    </div>
  );
};

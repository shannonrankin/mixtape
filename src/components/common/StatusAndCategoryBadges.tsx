import React from 'react';
import {
  Archive,
  AudioWaveform,
  BarChart3,
  BrainCircuit,
  Compass,
  Cpu,
  Database,
  Droplets,
  FlaskConical,
  Folder,
  HardDriveDownload,
  Radio,
  ShieldCheck,
  SlidersHorizontal,
  Waves,
} from 'lucide-react';
import { ComponentStatus } from '../../types/mixtape';

export const StatusPill: React.FC<{ status: ComponentStatus; size?: 'xs' | 'sm' }> = ({
  status,
  size = 'xs',
}) => {
  const styles: Record<ComponentStatus, string> = {
    tested:
      'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
    pilot: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30',
    draft: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
    retired:
      'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30 line-through',
    unknown: 'bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-500/30',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-medium uppercase tracking-wider ${
        size === 'xs' ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-0.5 text-[11px]'
      } ${styles[status] ?? styles.unknown}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-85" />
      {status}
    </span>
  );
};

export const FairScoreBadge: React.FC<{ score: number; compact?: boolean }> = ({
  score,
  compact = false,
}) => {
  const tone =
    score >= 88
      ? 'text-emerald-600 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/25'
      : score >= 70
        ? 'text-sky-600 dark:text-sky-300 bg-sky-500/10 border-sky-500/25'
        : 'text-amber-600 dark:text-amber-300 bg-amber-500/10 border-amber-500/25';

  return (
    <span
      title={`FAIR Completeness Score: ${score}/100`}
      className={`inline-flex items-center gap-1 rounded-md border font-mono font-semibold ${
        compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]'
      } ${tone}`}
    >
      {compact ? `${score}%` : `FAIR ${score}%`}
    </span>
  );
};

export function getCategoryIcon(categoryOrIconName: string, className = 'w-4 h-4') {
  const key = categoryOrIconName.toLowerCase();
  if (key.includes('platform') || key.includes('sensor') || key === 'radio') {
    return <Radio className={className} />;
  }
  if (key.includes('mission') || key === 'compass') {
    return <Compass className={className} />;
  }
  if (key.includes('transfer') || key.includes('storage') || key === 'hard-drive-download') {
    return <HardDriveDownload className={className} />;
  }
  if (key.includes('pre-processing') || key === 'sliders-horizontal') {
    return <SlidersHorizontal className={className} />;
  }
  if (key.includes('qaqc') || key === 'shield-check') {
    return <ShieldCheck className={className} />;
  }
  if (key.includes('raw audio') || key.includes('process') || key === 'waves') {
    return <Waves className={className} />;
  }
  if (key.includes('analysis') || key.includes('modeling') || key === 'brain-circuit') {
    return <BrainCircuit className={className} />;
  }
  if (key.includes('archive') || key === 'archive') {
    return <Archive className={className} />;
  }
  if (key.includes('management') || key === 'bar-chart-3') {
    return <BarChart3 className={className} />;
  }
  if (key.includes('water') || key === 'droplets') {
    return <Droplets className={className} />;
  }
  if (key.includes('dna') || key.includes('pcr') || key === 'flask-conical') {
    return <FlaskConical className={className} />;
  }
  if (key.includes('bioinformatics') || key === 'cpu') {
    return <Cpu className={className} />;
  }
  if (key.includes('taxonomy') || key === 'database') {
    return <Database className={className} />;
  }
  if (key === 'audio-waveform') {
    return <AudioWaveform className={className} />;
  }
  return <Folder className={className} />;
}

/**
 * Crisp fallback category visual badge when component.metadata.image_url is null.
 */
export const CategoryIllustrationBadge: React.FC<{
  category: string;
  imageUrl?: string | null;
  size?: 'sm' | 'md' | 'lg';
}> = ({ category, imageUrl, size = 'md' }) => {
  const dims =
    size === 'sm' ? 'h-8 w-8 rounded-lg' : size === 'lg' ? 'h-14 w-14 rounded-xl' : 'h-10 w-10 rounded-xl';
  const iconDims = size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-7 w-7' : 'h-5 w-5';

  if (imageUrl) {
    return (
      <img
        src={imageUrl}
        alt={category}
        className={`${dims} object-cover border border-slate-200 dark:border-slate-700 shrink-0`}
      />
    );
  }

  const lower = category.toLowerCase();
  const palette = lower.includes('qaqc')
    ? 'from-teal-500/20 to-emerald-500/10 text-teal-600 dark:text-teal-300 border-teal-500/30'
    : lower.includes('analysis')
      ? 'from-violet-500/20 to-indigo-500/10 text-violet-600 dark:text-violet-300 border-violet-500/30'
      : lower.includes('audio') || lower.includes('pre-processing')
        ? 'from-sky-500/20 to-cyan-500/10 text-sky-600 dark:text-sky-300 border-sky-500/30'
        : lower.includes('archive') || lower.includes('management')
          ? 'from-amber-500/20 to-orange-500/10 text-amber-600 dark:text-amber-300 border-amber-500/30'
          : 'from-slate-500/20 to-sky-500/10 text-sky-600 dark:text-sky-300 border-slate-400/30';

  return (
    <div
      className={`${dims} relative flex items-center justify-center bg-gradient-to-br ${palette} border shrink-0 overflow-hidden`}
      title={category}
    >
      <svg
        className="absolute inset-0 h-full w-full opacity-20 pointer-events-none"
        viewBox="0 0 40 40"
        fill="none"
      >
        <path
          d="M0 28 Q10 14 20 26 T40 20"
          stroke="currentColor"
          strokeWidth="1.5"
        />
      </svg>
      {getCategoryIcon(category, `${iconDims} relative z-10`)}
    </div>
  );
};

import React from 'react';

function renderInlineFormatting(text: string): React.ReactNode[] {
  // Split on inline `code` and **bold**
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((tok, i) => {
    if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
      return (
        <code
          key={i}
          className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] text-teal-700 dark:text-teal-300 border border-slate-200/70 dark:border-slate-700/70"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return (
        <strong key={i} className="font-semibold text-slate-900 dark:text-slate-100">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={i}>{tok}</React.Fragment>;
  });
}

export const FormattedMarkdown: React.FC<{ content: string }> = ({ content }) => {
  if (!content?.trim()) {
    return <p className="text-xs italic text-slate-400">No methodology notes provided.</p>;
  }

  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let bulletBuffer: string[] = [];

  const flushBullets = (keyPrefix: string) => {
    if (bulletBuffer.length === 0) return;
    blocks.push(
      <ul key={`${keyPrefix}-ul`} className="list-disc pl-5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
        {bulletBuffer.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {renderInlineFormatting(item)}
          </li>
        ))}
      </ul>
    );
    bulletBuffer = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushBullets(`b-${idx}`);
      return;
    }

    if (line.startsWith('### ')) {
      flushBullets(`b-${idx}`);
      blocks.push(
        <h3
          key={`h3-${idx}`}
          className="text-xs font-bold uppercase tracking-wider text-slate-800 dark:text-slate-100 pt-1"
        >
          {renderInlineFormatting(line.slice(4))}
        </h3>
      );
      return;
    }

    if (line.startsWith('## ')) {
      flushBullets(`b-${idx}`);
      blocks.push(
        <h2
          key={`h2-${idx}`}
          className="text-sm font-bold text-slate-900 dark:text-slate-100 pt-1"
        >
          {renderInlineFormatting(line.slice(3))}
        </h2>
      );
      return;
    }

    if (line.startsWith('> ')) {
      flushBullets(`b-${idx}`);
      blocks.push(
        <blockquote
          key={`q-${idx}`}
          className="rounded-xl border-l-4 border-l-amber-500 bg-amber-500/10 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-200"
        >
          {renderInlineFormatting(line.slice(2))}
        </blockquote>
      );
      return;
    }

    if (/^[-*]\s+/.test(line) || /^[0-9]+\.\s+/.test(line)) {
      bulletBuffer.push(line.replace(/^([-*]|\d+\.)\s+/, ''));
      return;
    }

    flushBullets(`b-${idx}`);
    blocks.push(
      <p key={`p-${idx}`} className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
        {renderInlineFormatting(line)}
      </p>
    );
  });

  flushBullets('final');

  return <div className="space-y-2.5">{blocks}</div>;
};

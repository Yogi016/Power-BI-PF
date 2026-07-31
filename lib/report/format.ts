/**
 * id-ID formatters shared by every report model and slide.
 *
 * Kept in their own module (rather than in `projectReportModel`) so the pure
 * model layers can be imported without dragging the Supabase client — and its
 * `import.meta.env` access — into a plain Node process.
 */

/**
 * Percentages must read exactly as they do on the dashboard — a deck that says
 * 36,3% where the screen says 36.25% invites a "which one is right?" that
 * derails the meeting. So: no forced decimals, up to `maxDigits` kept.
 */
export const fmtPct = (n: number, maxDigits = 2): string =>
  `${n.toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: maxDigits })}%`;

export const fmtSignedPct = (n: number, maxDigits = 2): string =>
  `${n > 0 ? '+' : ''}${fmtPct(n, maxDigits)}`;

export const fmtDate = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const fmtDateLong = (d: Date): string =>
  d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

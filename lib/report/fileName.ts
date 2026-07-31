/** Filename helpers shared by the project and portfolio deck generators. */

/** Windows forbids \ / : * ? " < > | in filenames; strip them plus whitespace runs. */
export function safeFileName(name: string, fallback = 'Laporan_Proyek'): string {
  return name.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, '_').slice(0, 80) || fallback;
}

export function isoDay(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

import jsPDF from 'jspdf';
import { CUTI_FIELDS, formatNomor, formatTanggal, MAX_PENGIKUT, normalizeSpd, type SpdData } from '../lib/spd/spd';

/**
 * PDF SPD yang meniru lembar spreadsheet SPD: A4 tegak, satu halaman.
 *
 * Semua ukuran memakai satuan titik lembar aslinya, lalu diskalakan sekali di
 * `k`. Surat yang isinya panjang mengecil seluruhnya supaya tetap satu halaman.
 */

// Tepi kolom A–S pada lembar asli. Kolom N (MUTASI) tersembunyi di sana, jadi tidak ada di sini.
const X = {
  A: 0, B: 27.8, C: 80, E: 107.9, F: 122.5, G: 174.7, H: 196.3, J: 238, L: 284.7, M: 311.8,
  O: 318.1, P: 344.6, Q: 378, R: 423.2, S: 445.5, END: 525.5,
} as const;

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN_X = 50.4;
const MARGIN_Y = 54;

const ROW = 14.25;
const LINE = 13;
const PAD = 3;
const LABEL = 7;
/** Jarak garis dasar huruf dari atas baris. */
const BASE = 11;
/** Jarak isian cuti dari tepi kolom titik duanya. */
const CUTI_INDENT = 6;
const THIN = 0.6;
const MEDIUM = 1.5;
const LOGO = { x: 10, y: 6, w: 128, h: (128 * 1643) / 6201 };

/** Font bawaan PDF hanya mengenal Windows-1252. Karakter lain akan tercetak rusak. */
const WIN1252_EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const printable = (text: string) =>
  Array.from(text.normalize('NFC'), (ch) => {
    if (ch <= '\u00ff' || WIN1252_EXTRA.includes(ch)) return ch;
    const base = ch.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    return base && Array.from(base).every((c) => c <= '\u00ff') ? base : '?';
  }).join('');

type FontStyle = 'normal' | 'bold' | 'italic';
interface TextOptions {
  size?: number;
  style?: FontStyle;
  align?: 'left' | 'center' | 'right';
  underline?: boolean;
}

/** `logo` adalah data URL PNG; lihat `buildSpdPDF` untuk pemakaian di browser. */
export function createSpdPDF(input: SpdData, logo: string): jsPDF {
  const spd = normalizeSpd(input);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  doc.setProperties({ title: `Surat Perjalanan Dinas ${spd.nama}`, creator: 'Project Fungsi Lingkungan' });

  const wrap = (text: string, width: number, size = 11, style: FontStyle = 'normal'): string[] => {
    if (!text) return [];
    doc.setFont('helvetica', style);
    doc.setFontSize(size);
    return doc.splitTextToSize(printable(text), width) as string[];
  };

  // ── Hitung tinggi dulu, supaya skala diketahui sebelum menggambar ──
  const tripWidth = X.L - X.F - PAD * 2;
  // Kolom cuti sempit: huruf mengecil dulu sampai 8, baru teksnya dipecah ke baris berikutnya.
  const cutiWidth = X.END - X.S - CUTI_INDENT - PAD;
  const cuti = CUTI_FIELDS.map(([key, nama]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    const width = doc.getTextWidth(printable(spd.cuti[key]));
    const size = Math.max(8, Math.min(10, (9.9 * cutiWidth) / (width || 1)));
    return { nama, size, value: wrap(spd.cuti[key], cutiWidth, size) };
  });
  const trip = ([
    ['Dari / asal', wrap(spd.asal, tripWidth)],
    ['Tempat tujuan', wrap(spd.tujuan, tripWidth)],
    ['Terhitung mulai tgl.', [formatTanggal(spd.tanggalMulai)]],
    ['Berangkat/kembali tgl.', [formatTanggal(spd.tanggalKembali)]],
    ['Berkendaraan', wrap(spd.kendaraan, tripWidth)],
    ['Biaya ditanggung oleh', wrap(spd.biaya, tripWidth)],
  ] as [nama: string, value: string[]][]).map(([nama, value], i) => ({ nama, value, cuti: cuti[i] }));
  const identityWidth = X.END - X.F - PAD * 2;
  const identity: [nama: string, value: string[]][] = [
    ['Nama', wrap(spd.nama, identityWidth)],
    ['No. Pekerja', wrap(spd.noPekerja, identityWidth)],
    ['Pangkat / Golongan', wrap(spd.pangkat, identityWidth)],
    ['J a b a t a n', wrap(spd.jabatan, identityWidth)],
    ['Eselon', wrap(spd.eselon, identityWidth)],
  ];
  const linesHeight = (lines: string[], min = ROW) => Math.max(min, lines.length * LINE + 1.25);
  const tripHeight = (row: (typeof trip)[number]) => Math.max(linesHeight(row.value), linesHeight(row.cuti?.value ?? []));

  const keperluan = spd.keperluan.map((item) => wrap(item, X.END - X.B - PAD * 2));
  const keperluanHeights = keperluan.map((lines) => lines.length * LINE + 4);
  const keperluanTotal = Math.max(33.75, keperluanHeights.reduce((a, b) => a + b, 0));

  const pengikut = Array.from({ length: Math.max(MAX_PENGIKUT, spd.pengikut.length) }, (_, i) => {
    const p = spd.pengikut[i];
    const cells = {
      nama: wrap(p?.nama ?? '', X.G - X.B - PAD * 2),
      golongan: wrap(p?.golongan ?? '', X.J - X.G - PAD * 2, 10),
      jabatan: wrap(p?.jabatan ?? '', X.Q - X.J - PAD * 2, 10),
      keterangan: wrap(p?.keterangan ?? '', X.END - X.Q - PAD * 2, 10),
    };
    return { cells, height: Math.max(18, ...Object.values(cells).map((c) => c.length * LINE + 5)) };
  });

  const kanan = spd.penandatangan[spd.penandatangan.length - 1];
  const tengah = spd.penandatangan.length > 1 ? spd.penandatangan[0] : undefined;
  const signers = [
    { x: X.B, width: (tengah ? X.J : X.Q) - X.B, kepala: 'Yang Bersangkutan,', jabatan: spd.jabatan, style: 'italic' as FontStyle, nama: spd.nama },
    ...(tengah ? [{ x: X.J, width: X.Q - X.J, kepala: '', jabatan: tengah.jabatan, style: 'normal' as FontStyle, nama: tengah.nama }] : []),
    { x: X.Q, width: X.END - X.Q, kepala: 'Pertamina Foundation,', jabatan: kanan?.jabatan ?? '', style: 'normal' as FontStyle, nama: kanan?.nama ?? '' },
  ].map((s) => ({
    ...s,
    jabatanLines: wrap(s.jabatan, s.width - PAD * 2, 11, s.style),
    namaLines: wrap(s.nama, s.width - PAD * 2, 11, 'bold'),
  }));
  const signerJabatanHeight = Math.max(15.75, ...signers.map((s) => s.jabatanLines.length * LINE + 2.75));
  const signerNamaHeight = Math.max(17.25, ...signers.map((s) => s.namaLines.length * LINE + 4.25));

  const HEADER = 25.5 + 17.25 + 12.75 + 18 + 18 + 12.75 + ROW * 2;
  const TTD_SPACE = 60;
  const totalHeight =
    HEADER +
    identity.reduce((h, [, v]) => h + linesHeight(v), 0) +
    ROW * 4 +
    trip.reduce((h, row) => h + tripHeight(row), 0) +
    15 + keperluanTotal + 30.75 +
    pengikut.reduce((h, p) => h + p.height, 0) +
    18.75 + 15 + signerJabatanHeight + TTD_SPACE + signerNamaHeight + 7.5 +
    33 + 36 + 69;

  const k = Math.min((PAGE_W - MARGIN_X * 2) / X.END, (PAGE_H - MARGIN_Y * 2) / totalHeight);
  const left = (PAGE_W - X.END * k) / 2;
  const px = (x: number) => left + x * k;
  const py = (y: number) => MARGIN_Y + y * k;

  // ── Alat gambar ────────────────────────────────────────────────────
  const line = (x1: number, y1: number, x2: number, y2: number, width = THIN) => {
    doc.setLineWidth(width * k);
    doc.line(px(x1), py(y1), px(x2), py(y2));
  };
  const box = (x1: number, y1: number, x2: number, y2: number, width = THIN) => {
    doc.setLineWidth(width * k);
    doc.rect(px(x1), py(y1), (x2 - x1) * k, (y2 - y1) * k);
  };
  /** `y` adalah garis dasar huruf. */
  const text = (value: string, x: number, y: number, o: TextOptions = {}) => {
    if (!value) return;
    const { size = 11, style = 'normal', align = 'left', underline = false } = o;
    const out = printable(value);
    doc.setFont('helvetica', style);
    doc.setFontSize(size * k);
    doc.text(out, px(x), py(y), { align });
    if (underline) {
      const w = doc.getTextWidth(out);
      const x0 = px(x) - (align === 'center' ? w / 2 : align === 'right' ? w : 0);
      doc.setLineWidth(0.8 * k);
      doc.line(x0, py(y + 1.8), x0 + w, py(y + 1.8));
    }
  };
  /** Label kiri mengecil bila perlu supaya tidak menabrak titik dua. */
  const label = (value: string, y: number) => {
    const max = X.E - LABEL - 2;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    text(value, LABEL, y, { size: Math.min(11, (11 * max) / doc.getTextWidth(value)) });
  };
  const lines = (values: string[], x: number, y: number, o: TextOptions = {}) =>
    values.forEach((v, i) => text(v, x, y + i * LINE, o));
  /** Teks satu atau beberapa baris, tepat di tengah sebuah sel. */
  const cell = (values: string[], x1: number, x2: number, y: number, height: number, o: TextOptions = {}) => {
    const size = o.size ?? 11;
    const first = y + (height - values.length * LINE) / 2 + LINE / 2 + size * 0.36;
    const x = o.align === 'left' ? x1 + PAD : (x1 + x2) / 2;
    lines(values, x, first, { align: 'center', ...o });
  };

  // ── Kepala surat ───────────────────────────────────────────────────
  doc.addImage(logo, 'PNG', px(LOGO.x), py(LOGO.y), LOGO.w * k, LOGO.h * k, 'logo', 'FAST');
  const center = X.END / 2;
  let y = 25.5;
  text('PERTAMINA FOUNDATION', center, y + 14.3, { size: 16, align: 'center' });
  y += 17.25 + 12.75;
  text('SURAT  KETERANGAN', center, y + 14, { size: 14, style: 'bold', align: 'center', underline: true });
  y += 18;
  text(`Nomor: ${formatNomor(spd)}`, center, y + 13.3, { size: 12, align: 'center' });
  y += 18 + 12.75;
  text('Dengan ini mengijinkan / menugaskan :', LABEL, y + BASE);
  y += ROW * 2;

  for (const [nama, value] of identity) {
    label(nama, y + BASE);
    text(':', X.E + 1, y + BASE);
    lines(value, X.F + 1, y + BASE);
    y += linesHeight(value);
  }
  y += ROW;

  // ── Jenis perjalanan ───────────────────────────────────────────────
  label('Untuk melaksanakan /', y + BASE);
  label('dipergunakan', y + BASE + LINE);
  text(':', X.E + 1, y + BASE);
  const jenis: { label: string; x1: number; x2: number; checked: boolean }[] = [
    { label: 'PD-DN', x1: X.F, x2: X.G, checked: spd.jenis === 'PD-DN' },
    { label: 'PD-LN', x1: X.H, x2: X.J, checked: spd.jenis === 'PD-LN' },
    { label: 'SIJ', x1: X.L, x2: X.M, checked: false },
    { label: 'CUTI', x1: X.Q, x2: X.R, checked: false },
    { label: 'Lain-Lain', x1: X.S, x2: X.S + 46, checked: false },
  ];
  for (const j of jenis) {
    box(j.x1, y, j.x2, y + ROW, 1);
    text(j.label, (j.x1 + j.x2) / 2, y + ROW + 10.6, { size: 10, align: 'center' });
    if (j.checked) {
      const cx = (j.x1 + j.x2) / 2;
      const cy = y + ROW / 2;
      line(cx - 4.5, cy, cx - 1.2, cy + 3.6, 1.4);
      line(cx - 1.2, cy + 3.6, cx + 5, cy - 4, 1.4);
    }
  }
  y += ROW * 3;

  // ── Rincian perjalanan ─────────────────────────────────────────────
  for (const row of trip) {
    label(row.nama, y + BASE);
    text(':', X.E + 1, y + BASE);
    lines(row.value, X.F + 1, y + BASE);
    if (row.cuti) {
      text(row.cuti.nama, X.L + 1, y + BASE, { size: 10 });
      text(':', X.S + 1, y + BASE, { size: 10 });
      lines(row.cuti.value, X.S + CUTI_INDENT, y + BASE, { size: row.cuti.size });
    }
    y += tripHeight(row);
  }

  // ── Keperluan ──────────────────────────────────────────────────────
  line(0, y, X.END, y, MEDIUM);
  text('Keterangan / Keperluan', LABEL, y + 11.6);
  y += 15;
  let ky = y;
  keperluan.forEach((item, i) => {
    text(`${i + 1}.`, X.B - PAD, ky + BASE, { align: 'right' });
    lines(item, X.B + PAD, ky + BASE);
    ky += keperluanHeights[i];
  });
  y += keperluanTotal;

  // ── Pengikut ───────────────────────────────────────────────────────
  const tableTop = y;
  line(0, y, X.END, y);
  cell(['No.'], X.A, X.B, y, 30.75);
  cell(['Nama Pengikut &', 'No. Pekerja'], X.B, X.G, y, 30.75);
  cell(['Golongan', 'Pekerja'], X.G, X.J, y, 30.75);
  cell(['Jabatan'], X.J, X.Q, y, 30.75);
  cell(['Keterangan'], X.Q, X.END, y, 30.75);
  y += 30.75;
  pengikut.forEach(({ cells, height }, i) => {
    line(0, y, X.END, y);
    if (spd.pengikut[i]) cell([`${i + 1}`], X.A, X.B, y, height);
    cell(cells.nama, X.B, X.G, y, height, { align: 'left' });
    cell(cells.golongan, X.G, X.J, y, height, { size: 10 });
    cell(cells.jabatan, X.J, X.Q, y, height, { size: 10 });
    cell(cells.keterangan, X.Q, X.END, y, height, { size: 10 });
    y += height;
  });
  line(0, y, X.END, y);
  for (const x of [X.B, X.G, X.J, X.Q]) line(x, tableTop, x, y);

  // ── Tanda tangan ───────────────────────────────────────────────────
  const tempatTanggal = [spd.kotaSurat, formatTanggal(spd.tanggalSurat)].filter(Boolean).join(', ');
  text(tempatTanggal, X.Q + PAD, y + 15.5);
  y += 18.75;
  for (const s of signers) {
    text(s.kepala, s.x + PAD, y + 11.6);
    lines(s.jabatanLines, s.x + PAD, y + 15 + BASE, { style: s.style });
    lines(s.namaLines, s.x + PAD, y + 15 + signerJabatanHeight + TTD_SPACE + 13, { style: 'bold', underline: true });
  }
  y += 15 + signerJabatanHeight + TTD_SPACE + signerNamaHeight + 7.5;

  // ── Pengesahan di tempat tujuan ────────────────────────────────────
  const tujuanTop = y;
  const kolom = [X.C, X.H, X.M, X.R, X.END];
  line(0, y, X.END, y, MEDIUM);
  cell(['KETERANGAN'], X.A, X.C, y, 33, { size: 10.5 });
  cell(['TUJUAN'], X.C, X.END, y, 16.5);
  line(X.C, y + 16.5, X.END, y + 16.5);
  ['I', 'II', 'III', 'IV'].forEach((n, i) => cell([n], kolom[i], kolom[i + 1], y + 16.5, 16.5, { size: 12 }));
  y += 33;
  line(0, y, X.END, y);
  text('Tanggal Tiba', LABEL, y + 12.5, { size: 10 });
  y += 18;
  line(0, y, X.END, y);
  text('Tanggal Kembali', LABEL, y + 12.5, { size: 9.5 });
  y += 18;
  line(0, y, X.END, y, MEDIUM);
  text('Tanda Tangan', 4, y + 17.25 + 10.6, { size: 6, style: 'italic' });
  text('Pejabat yang dikunjungi', 4, y + 34.5 + 10.6, { size: 6, style: 'italic' });
  y += 69;
  for (const x of kolom.slice(0, 4)) line(x, x === X.C ? tujuanTop : tujuanTop + 16.5, x, y);

  box(0, 0, X.END, y, 2);
  return doc;
}

let logoPromise: Promise<string> | null = null;

/** Berkas logo selebar 6201 piksel; 1200 piksel sudah setara 600 dpi di ukuran cetaknya. */
function loadLogo(): Promise<string> {
  logoPromise ??= new Promise<string>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1200;
      canvas.height = Math.round((1200 * image.naturalHeight) / image.naturalWidth);
      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) {
        reject(new Error('Logo gagal diproses.'));
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/png'));
    };
    image.onerror = () => reject(new Error('Logo gagal dimuat. Periksa koneksi, lalu coba lagi.'));
    image.src = '/pf-logo.png';
  }).catch((err) => {
    logoPromise = null;
    throw err;
  });
  return logoPromise;
}

export async function buildSpdPDF(spd: SpdData): Promise<jsPDF> {
  return createSpdPDF(spd, await loadLogo());
}

/** Gambar halaman SPD untuk pratinjau. Dipakai karena browser HP sering tidak bisa menampilkan PDF di dalam halaman. */
export async function renderSpdPreview(doc: jsPDF): Promise<string> {
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  const task = pdfjsLib.getDocument({ data: doc.output('arraybuffer') });
  try {
    const page = await (await task.promise).getPage(1);
    const viewport = page.getViewport({ scale: 2.5 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvas, viewport }).promise;
    return canvas.toDataURL('image/png');
  } finally {
    void task.destroy();
  }
}

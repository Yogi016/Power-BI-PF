import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, FileText, Loader2, Plus, Search, Trash2, X, XCircle } from 'lucide-react';
import type jsPDF from 'jspdf';
import { SpdPratinjau } from '../components/SpdPratinjau';
import { PilihanCombobox, type PilihanItem } from '../components/PilihanCombobox';
import { Button, Card, StatusBadge } from '../components/ui';
import {
  buildSaran, cleanText, CUTI_FIELDS, emptySpd, findNomorBentrok, formatNomor, formatTanggal, groupPegawai, isSamePerson, kendaraanBaku, MAX_PENGIKUT,
  normalizeSpd, PILIHAN_KENDARAAN, sortTerbaru, spdFileName, validateSpd,
  type SpdAutoField, type SpdData, type SpdErrors, type SpdJenis, type SpdPengikut, type SpdRecord,
} from '../lib/spd/spd';
import { cariTujuan, gabungTujuan } from '../lib/spd/wilayah';
import { fetchSpdRecords, saveSpdRecord, SpdTableUnavailableError } from '../lib/spd/spdStore';

type Notice = { type: 'success' | 'warning' | 'error'; message: string } | null;
type StoreStatus = 'loading' | 'ready' | 'unavailable' | 'error';

const AUTO_FIELDS: SpdAutoField[] = [
  'noPekerja', 'pangkat', 'jabatan', 'eselon', 'asal', 'biaya', 'nomorKode', 'penandatangan', 'kendaraan', 'tanggalSurat',
  'cuti',
];
/** Isian teks di bagian Isian otomatis, sesuai urutan tampilnya. */
const AUTO_LABELS = [
  ['jabatan', 'Jabatan'],
  ['noPekerja', 'No. pekerja'],
  ['asal', 'Asal'],
  ['biaya', 'Biaya ditanggung oleh'],
] as const;

/** Isian otomatis yang tetap berlaku walau nama pegawai diganti. */
const TRIP_FIELDS: ReadonlySet<SpdAutoField> = new Set(['asal', 'kendaraan', 'tanggalSurat']);
const HISTORY_STEP = 15;

const inputClass = (state: 'normal' | 'missing' | 'error' = 'normal') =>
  `w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:outline-none focus:ring-2 focus:ring-[#0071e3] ${
    state === 'error' ? 'border-red-400' : state === 'missing' ? 'border-amber-300' : 'border-slate-300'
  }`;

/** Isian yang boleh kosong dan tidak pernah terisi sendiri. */
const countOptional = (spd: SpdData) =>
  [spd.pangkat, spd.eselon, ...Object.values(spd.cuti)].filter((v) => cleanText(v)).length;

const cariNama = (pilihan: readonly PilihanItem[], teks: string) => {
  const kata = teks.toLowerCase().split(/\s+/).filter(Boolean);
  return pilihan.filter((p) => kata.every((k) => p.nama.toLowerCase().includes(k)));
};

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : String(err));

interface FieldProps {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  missing?: boolean;
  className?: string;
  children: (props: { id: string; className: string; 'aria-describedby': string | undefined; 'aria-invalid': boolean }) => React.ReactNode;
}

const Field: React.FC<FieldProps> = ({ label, required, error, hint, missing = false, className = '', children }) => {
  const id = useId();
  const noteId = `${id}-note`;
  const hasNote = Boolean(error || missing || hint);
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-slate-700">
        {label}
        {required && <span className="text-red-600"> *</span>}
      </label>
      {children({
        id,
        className: inputClass(error ? 'error' : missing ? 'missing' : 'normal'),
        'aria-describedby': hasNote ? noteId : undefined,
        'aria-invalid': Boolean(error),
      })}
      {hasNote && (
        <p
          id={noteId}
          className={`mt-1 flex items-center gap-1 text-xs ${error ? 'text-red-600' : missing ? 'text-amber-700' : 'text-slate-500'}`}
        >
          {!error && missing && <AlertTriangle size={12} className="shrink-0" />}
          {error ?? (missing ? 'Belum ada data' : hint)}
        </p>
      )}
    </div>
  );
};

const NOTICE_STYLE = {
  success: { cls: 'border-emerald-200 bg-emerald-50 text-emerald-800', Icon: CheckCircle2 },
  warning: { cls: 'border-amber-200 bg-amber-50 text-amber-800', Icon: AlertTriangle },
  error: { cls: 'border-red-200 bg-red-50 text-red-700', Icon: XCircle },
} as const;

const NoticeBar: React.FC<{ type: keyof typeof NOTICE_STYLE; children: React.ReactNode; onClose?: () => void }> = ({ type, children, onClose }) => {
  const { cls, Icon } = NOTICE_STYLE[type];
  return (
    <div role={type === 'error' ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-lg border px-4 py-3 text-sm ${cls}`}>
      <Icon size={18} className="shrink-0" />
      <span className="min-w-0 flex-1">{children}</span>
      {onClose && (
        <button type="button" onClick={onClose} className="rounded p-0.5 hover:bg-white/60" aria-label="Tutup notifikasi">
          <X size={16} />
        </button>
      )}
    </div>
  );
};

/** Bagian yang bisa dilipat. Isinya tidak dirender selama tertutup. */
const Disclosure: React.FC<{
  as: 'h2' | 'h3';
  title: string;
  note: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}> = ({ as: Heading, title, note, open, onToggle, children }) => {
  const id = useId();
  return (
    <div className="rounded-lg border border-slate-200">
      <Heading>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={onToggle}
          className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0071e3]"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-slate-900">{title}</span>
            <span className="block text-xs text-slate-500">{note}</span>
          </span>
          <ChevronDown size={18} className={`shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </Heading>
      {open && <div id={id} className="space-y-4 border-t border-slate-200 p-4">{children}</div>}
    </div>
  );
};

export const SpdPage: React.FC = () => {
  const [records, setRecords] = useState<SpdRecord[]>([]);
  const [status, setStatus] = useState<StoreStatus>('loading');
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState<Notice>(null);
  const [viewError, setViewError] = useState('');
  const [draft, setDraft] = useState<SpdData>(emptySpd);
  /** Isian otomatis yang sudah diubah pengguna; saran tidak lagi menimpanya. */
  const [edited, setEdited] = useState<ReadonlySet<SpdAutoField>>(new Set());
  /** Nama pegawai saat isian otomatis terakhir diubah. */
  const [editedFor, setEditedFor] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [showAuto, setShowAuto] = useState(false);
  const [showOptional, setShowOptional] = useState(false);
  const [busy, setBusy] = useState<'pratinjau' | 'terbit' | null>(null);
  /** Surat yang sedang diperiksa. `id` null berarti SPD baru. */
  const [pratinjau, setPratinjau] = useState<{ id: string | null; data: SpdData; pdf: jsPDF; gambar: string } | null>(null);
  const [terbitError, setTerbitError] = useState('');
  /** Mengunci klik ganda; `busy` baru berubah setelah render, dan SPD ganda tidak bisa dihapus dari aplikasi. */
  const sedangTerbit = useRef(false);
  const [search, setSearch] = useState('');
  const [year, setYear] = useState('');
  const [visible, setVisible] = useState(HISTORY_STEP);
  const formRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const load = useCallback(async () => {
    try {
      setRecords(await fetchSpdRecords());
      setStatus('ready');
    } catch (err) {
      if (err instanceof SpdTableUnavailableError) {
        setStatus('unavailable');
      } else {
        setLoadError(errorMessage(err));
        setStatus('error');
      }
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const pegawai = useMemo(() => groupPegawai(records), [records]);
  // Orang di luar tim ditandai di database (`di_luar_tim`), bukan dari halaman ini.
  const pilihanNama = useMemo(
    () => pegawai.filter((p) => !p.diLuarTim).map((p) => ({
      nama: p.nama,
      keterangan: [p.jabatan, p.noPekerja || 'No. pekerja belum ada'].filter(Boolean).join(' · '),
    })),
    [pegawai],
  );
  const pilihanTujuan = useMemo(
    () => gabungTujuan([...new Set(records.map((r) => cleanText(r.tujuan)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'))),
    [records],
  );
  const { nama, tujuan, tanggalMulai } = draft;
  const saran = useMemo(() => buildSaran({ nama, tujuan, tanggalMulai }, records), [nama, tujuan, tanggalMulai, records]);

  // Isian manual milik seseorang tidak boleh terbawa ke surat orang lain.
  const touched = useMemo<ReadonlySet<SpdAutoField>>(
    () => (!cleanText(editedFor) || isSamePerson(editedFor, nama)
      ? edited
      : new Set([...edited].filter((field) => TRIP_FIELDS.has(field)))),
    [edited, editedFor, nama],
  );
  // Mengganti nama setelah menyimpan berarti surat baru, bukan menimpa surat orang sebelumnya.
  const editing = records.find((r) => r.id === editingId);
  const activeId = editing && isSamePerson(editing.nama, nama) ? editing.id : null;

  // Isian yang belum disentuh selalu mengikuti saran, sehingga mengganti nama
  // tidak meninggalkan jabatan atau nomor pekerja milik orang sebelumnya.
  const spd = useMemo<SpdData>(() => {
    const blank = emptySpd();
    const merged: SpdData = { ...draft };
    for (const field of AUTO_FIELDS) {
      if (!touched.has(field)) Object.assign(merged, { [field]: saran.values[field] ?? blank[field] });
    }
    return merged;
  }, [draft, touched, saran]);

  const errors: SpdErrors = showErrors ? validateSpd(spd) : {};
  const bentrok = useMemo(() => findNomorBentrok(spd, records, activeId), [spd, records, activeId]);
  const jabatanLain = useMemo(
    () => [...new Set((pegawai.find((p) => p.riwayat.some((r) => cleanText(r.nama) === cleanText(nama)))?.riwayat ?? [])
      .map((r) => r.jabatan).filter(Boolean))],
    [pegawai, nama],
  );

  const set = <K extends keyof SpdData>(field: K, value: SpdData[K]) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setNotice(null);
  };
  const setAuto = <K extends SpdAutoField>(field: K, value: SpdData[K]) => {
    set(field, value);
    setEdited(new Set(touched).add(field));
    setEditedFor(nama);
  };
  const autoNote = (field: SpdAutoField) => {
    // Kendaraan mengikuti tujuan, jadi belum bisa disebut tidak ada data sebelum tujuan diisi.
    if (field === 'kendaraan' && !spd.kendaraan && !cleanText(tujuan)) return { hint: 'Terisi setelah tujuan dipilih' };
    return { missing: Boolean(cleanText(nama)) && !spd[field] };
  };

  const startNew = () => {
    setDraft(emptySpd());
    setEdited(new Set());
    setEditedFor('');
    setEditingId(null);
    setShowErrors(false);
    setShowAuto(false);
    setShowOptional(false);
    setNotice(null);
  };

  /** Hanya untuk SPD buatan aplikasi; hasil impor cukup dilihat PDF-nya. */
  const openRecord = (record: SpdRecord) => {
    const { id, sumber, sumberKunci, createdAt, diLuarTim, ...data } = record;
    setDraft({
      ...data,
      kendaraan: kendaraanBaku(data.kendaraan) || data.kendaraan,
      keperluan: data.keperluan.length ? data.keperluan : [''],
      penandatangan: data.penandatangan.length ? data.penandatangan : emptySpd().penandatangan,
    });
    setEdited(new Set(AUTO_FIELDS));
    setEditedFor(data.nama);
    setEditingId(id);
    setShowErrors(false);
    setShowOptional(countOptional(data) > 0);
    setNotice(null);
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const viewPdf = async (record: SpdRecord) => {
    setViewError('');
    // Tab dibuka langsung saat klik; setelah `await`, browser akan memblokirnya.
    const tab = window.open('', '_blank');
    if (!tab) {
      setViewError('Browser memblokir tab baru. Izinkan pop-up untuk situs ini, lalu coba lagi.');
      return;
    }
    try {
      const { buildSpdPDF } = await import('../utils/generateSpdPDF');
      const url = URL.createObjectURL((await buildSpdPDF(record)).output('blob'));
      tab.location.href = url;
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      tab.close();
      setViewError(`PDF gagal ditampilkan: ${errorMessage(err)}`);
    }
  };

  /** Hanya membuat pratinjau. Menyimpan dan mengunduh terjadi di `handleTerbitkan`. */
  const handleGenerate = async () => {
    if (busy) return;
    if (Object.keys(validateSpd(spd)).length > 0) {
      setShowErrors(true);
      setNotice({ type: 'error', message: 'Lengkapi isian yang ditandai merah.' });
      // Tunggu tanda merah tampil, lalu bawa pengguna ke isian pertama yang kurang.
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setBusy('pratinjau');
    setNotice(null);
    setTerbitError('');
    const data = normalizeSpd(spd);
    try {
      const { buildSpdPDF, renderSpdPreview } = await import('../utils/generateSpdPDF');
      const pdf = await buildSpdPDF(data);
      setPratinjau({ id: activeId, data, pdf, gambar: await renderSpdPreview(pdf) });
    } catch (err) {
      setNotice({ type: 'error', message: `Pratinjau SPD gagal dibuat: ${errorMessage(err)}` });
    } finally {
      setBusy(null);
    }
  };

  /** Menyimpan dan mengunduh persis surat yang tampil di pratinjau. */
  const handleTerbitkan = async () => {
    if (!pratinjau || sedangTerbit.current) return;
    sedangTerbit.current = true;
    const { id, data, pdf } = pratinjau;
    setBusy('terbit');
    setTerbitError('');
    let hasil: Notice;
    try {
      if (status !== 'ready') throw new SpdTableUnavailableError();
      const { record, cutiTersimpan } = await saveSpdRecord(id, data);
      setRecords((prev) => [record, ...prev.filter((r) => r.id !== record.id)]);
      setEditingId(record.id);
      hasil = cutiTersimpan
        ? { type: 'success', message: 'SPD diterbitkan: tersimpan di riwayat dan PDF diunduh.' }
        : { type: 'warning', message: 'SPD diterbitkan dan PDF diunduh, tetapi isian cuti tidak tersimpan karena database belum menyediakan kolomnya.' };
    } catch (err) {
      if (!(err instanceof SpdTableUnavailableError)) {
        // Pratinjau tetap terbuka supaya bisa dicoba lagi; PDF belum diunduh.
        setTerbitError(`SPD belum diterbitkan karena gagal disimpan: ${errorMessage(err)}`);
        setBusy(null);
        sedangTerbit.current = false;
        return;
      }
      hasil = { type: 'warning', message: 'PDF diunduh, tetapi SPD ini belum tersimpan di riwayat karena penyimpanan belum siap.' };
    }
    pdf.save(spdFileName(data));
    setPratinjau(null);
    setNotice(hasil);
    setBusy(null);
    sedangTerbit.current = false;
  };

  const daftarTahun = useMemo(
    () => [...new Set(records.map((r) => r.tanggalMulai.slice(0, 4)).filter(Boolean))].sort().reverse(),
    [records],
  );
  const history = useMemo(() => {
    const q = cleanText(search).toLowerCase();
    return sortTerbaru(records).filter((r) =>
      (!year || r.tanggalMulai.startsWith(year)) && (!q || [r.nama, r.tujuan, r.keperluan.join(' '), formatNomor(r)].some((v) => v.toLowerCase().includes(q))));
  }, [records, search, year]);

  const updateSigner = (index: number, key: 'jabatan' | 'nama', value: string) =>
    setAuto('penandatangan', spd.penandatangan.map((p, i) => (i === index ? { ...p, [key]: value } : p)));
  const updatePengikut = (index: number, key: keyof SpdPengikut, value: string) =>
    set('pengikut', spd.pengikut.map((p, i) => (i === index ? { ...p, [key]: value } : p)));

  const optionalCount = countOptional(spd);
  // Saat bagian Isian otomatis tertutup, isinya diringkas supaya yang kosong tetap terlihat.
  const belumAda = AUTO_LABELS.filter(([field]) => !spd[field]).map(([, label]) => label);
  const ringkasanAuto = !cleanText(nama)
    ? 'Terisi sendiri setelah nama dipilih'
    : belumAda.length > 0
      ? (
        <span className="flex items-center gap-1 text-amber-700">
          <AlertTriangle size={12} className="shrink-0" /> Belum ada data: {belumAda.join(', ')}
        </span>
      )
      : [...AUTO_LABELS.map(([field]) => spd[field]), spd.jenis, optionalCount ? `${optionalCount} isian opsional` : ''].filter(Boolean).join(' · ');
  const optionalField = (field: 'pangkat' | 'eselon', label: string) => (
    <Field label={label}>
      {(p) => <input {...p} type="text" autoComplete="off" value={spd[field]} onChange={(e) => setAuto(field, e.target.value)} />}
    </Field>
  );
  const textField = (field: 'noPekerja' | 'jabatan' | 'asal' | 'biaya', label: string, list?: string) => (
    <Field label={label} {...autoNote(field)}>
      {(p) => <input {...p} type="text" list={list} value={spd[field]} onChange={(e) => setAuto(field, e.target.value)} />}
    </Field>
  );

  return (
    <div className="min-h-full overflow-y-auto bg-slate-50 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-24">
      <div className="mx-auto max-w-7xl space-y-6">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Surat Perjalanan Dinas</h1>

        {status === 'unavailable' && (
          <NoticeBar type="warning">
            Penyimpanan SPD belum disiapkan di database. PDF tetap bisa dibuat, tetapi SPD tidak tersimpan di riwayat.
          </NoticeBar>
        )}
        {status === 'error' && <NoticeBar type="error">Riwayat SPD gagal dimuat: {loadError}</NoticeBar>}
        {(status === 'ready' || status === 'unavailable') && records.length === 0 && (
          <p className="text-sm text-slate-600">
            Belum ada riwayat SPD, jadi isian otomatis masih kosong.
          </p>
        )}

        <div ref={formRef} className="scroll-mt-4">
          <Card>
            <form
              noValidate
              onSubmit={(e) => { e.preventDefault(); void handleGenerate(); }}
              className="space-y-8"
            >
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold tracking-tight text-slate-900">{activeId ? 'Ubah SPD' : 'SPD baru'}</h2>
                  {(activeId || nama || tujuan) && (
                    <Button type="button" variant="tertiary" className="px-0! py-0!" onClick={() => startNew()}>Mulai SPD baru</Button>
                  )}
                </div>
                <div className="grid gap-4 md:grid-cols-6">
                  <Field className="md:col-span-3" label="Nama" required error={errors.nama}>
                    {(p) => (
                      <PilihanCombobox
                        inputProps={p} pilihan={pilihanNama} cari={cariNama} value={spd.nama} onChange={(value) => set('nama', value)}
                        placeholder="Pilih atau ketik nama" namaDaftar="nama pegawai"
                      />
                    )}
                  </Field>
                  <Field className="md:col-span-3" label="Tempat tujuan" required error={errors.tujuan}>
                    {(p) => (
                      <PilihanCombobox
                        inputProps={p} pilihan={pilihanTujuan} cari={cariTujuan} value={spd.tujuan} onChange={(value) => set('tujuan', value)}
                        placeholder="Cari kota, kabupaten, atau provinsi" namaDaftar="tempat tujuan"
                      />
                    )}
                  </Field>
                  <Field className="md:col-span-2" label="Tanggal berangkat" required error={errors.tanggalMulai}>
                    {(p) => <input {...p} type="date" value={spd.tanggalMulai} onChange={(e) => set('tanggalMulai', e.target.value)} />}
                  </Field>
                  <Field className="md:col-span-2" label="Tanggal kembali" required error={errors.tanggalKembali}>
                    {(p) => <input {...p} type="date" min={spd.tanggalMulai || undefined} value={spd.tanggalKembali} onChange={(e) => set('tanggalKembali', e.target.value)} />}
                  </Field>
                  <Field className="md:col-span-2" label="Berkendaraan" {...autoNote('kendaraan')}>
                    {(p) => (
                      <select {...p} value={spd.kendaraan} onChange={(e) => setAuto('kendaraan', e.target.value)}>
                        <option value="">Pilih kendaraan</option>
                        {PILIHAN_KENDARAAN.map((k) => <option key={k} value={k}>{k}</option>)}
                        {/* Isian SPD lama di luar pilihan tetap tampil supaya tidak berubah diam-diam. */}
                        {spd.kendaraan && !kendaraanBaku(spd.kendaraan) && <option value={spd.kendaraan}>{spd.kendaraan}</option>}
                      </select>
                    )}
                  </Field>
                </div>
                <datalist id={`${listId}-jabatan`}>{jabatanLain.map((j) => <option key={j} value={j} />)}</datalist>

                {spd.keperluan.map((item, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <Field
                      className="flex-1"
                      label={spd.keperluan.length > 1 ? `Keperluan dinas ${i + 1}` : 'Keperluan dinas'}
                      required={i === 0}
                      error={i === 0 ? errors.keperluan : undefined}
                    >
                      {(p) => (
                        <textarea
                          {...p}
                          rows={2}
                          value={item}
                          onChange={(e) => set('keperluan', spd.keperluan.map((k, n) => (n === i ? e.target.value : k)))}
                        />
                      )}
                    </Field>
                    {spd.keperluan.length > 1 && (
                      <button
                        type="button"
                        onClick={() => set('keperluan', spd.keperluan.filter((_, n) => n !== i))}
                        className="mt-7 rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        aria-label={`Hapus keperluan ${i + 1}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                ))}
                <Button type="button" variant="tertiary" className="px-0! py-0!" leadingIcon={<Plus size={16} />} onClick={() => set('keperluan', [...spd.keperluan, ''])}>
                  Tambah keperluan
                </Button>
              </section>

              <Disclosure as="h2" title="Isian otomatis" note={ringkasanAuto} open={showAuto} onToggle={() => setShowAuto((v) => !v)}>
                <p className="text-sm text-slate-500">
                  {cleanText(nama)
                    ? 'Diambil dari SPD terakhir dan bisa diubah. Isian bertanda “Belum ada data” akan kosong di PDF.'
                    : 'Pilih nama di atas, lalu bagian ini terisi sendiri dari SPD terakhirnya.'}
                </p>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {AUTO_LABELS.map(([field, label]) => (
                    <React.Fragment key={field}>{textField(field, label, field === 'jabatan' ? `${listId}-jabatan` : undefined)}</React.Fragment>
                  ))}
                  <Field label="Jenis perjalanan">
                    {(p) => (
                      <select {...p} value={spd.jenis} onChange={(e) => set('jenis', e.target.value as SpdJenis)}>
                        <option value="PD-DN">Dalam negeri (PD-DN)</option>
                        <option value="PD-LN">Luar negeri (PD-LN)</option>
                      </select>
                    )}
                  </Field>
                </div>

                <Disclosure
                  as="h3"
                  title="Pangkat, eselon, dan cuti (opsional)"
                  note={optionalCount ? `${optionalCount} isian terisi` : 'Kosong di PDF kecuali diisi'}
                  open={showOptional}
                  onToggle={() => setShowOptional((v) => !v)}
                >
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {optionalField('pangkat', 'Pangkat / golongan')}
                    {optionalField('eselon', 'Eselon')}
                    {CUTI_FIELDS.map(([key, label]) => (
                      <Field key={key} label={label}>
                        {(p) => (
                          <input
                            {...p}
                            type="text"
                            autoComplete="off"
                            value={spd.cuti[key]}
                            onChange={(e) => setAuto('cuti', { ...spd.cuti, [key]: e.target.value })}
                          />
                        )}
                      </Field>
                    ))}
                  </div>
                </Disclosure>
              </Disclosure>

              <section className="space-y-4 border-t border-slate-200 pt-6">
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">Nomor dan tanda tangan</h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <Field label="Nomor urut" hint="Kosongkan bila belum ada">
                    {(p) => <input {...p} type="text" inputMode="decimal" autoComplete="off" value={spd.nomorUrut} onChange={(e) => set('nomorUrut', e.target.value)} />}
                  </Field>
                  <Field label="Kode surat" {...autoNote('nomorKode')}>
                    {(p) => <input {...p} type="text" inputMode="numeric" autoComplete="off" value={spd.nomorKode} onChange={(e) => setAuto('nomorKode', e.target.value)} />}
                  </Field>
                  <Field label="Kota surat">
                    {(p) => <input {...p} type="text" value={spd.kotaSurat} onChange={(e) => set('kotaSurat', e.target.value)} />}
                  </Field>
                  <Field label="Tanggal surat" hint={tanggalMulai && !touched.has('tanggalSurat') ? 'Mengikuti tanggal berangkat' : undefined}>
                    {(p) => <input {...p} type="date" value={spd.tanggalSurat} onChange={(e) => setAuto('tanggalSurat', e.target.value)} />}
                  </Field>
                </div>
                <p className="text-sm text-slate-600">
                  Nomor surat: <span className="whitespace-pre font-medium tabular-nums text-slate-900">{formatNomor(spd)}</span>
                </p>
                {bentrok.length > 0 && (
                  <NoticeBar type="warning">
                    Nomor urut {cleanText(spd.nomorUrut)} sudah dipakai pada SPD {bentrok.slice(0, 3).map((r) => `${r.nama} (${formatTanggal(r.tanggalMulai)})`).join(', ')}.
                  </NoticeBar>
                )}

                {spd.penandatangan.map((p, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <div className="grid flex-1 gap-4 sm:grid-cols-2">
                      <Field
                        label={spd.penandatangan.length > 1 ? `Jabatan penanda tangan ${i + 1}` : 'Jabatan penanda tangan'}
                        missing={Boolean(cleanText(nama)) && !p.jabatan}
                      >
                        {(f) => <input {...f} type="text" value={p.jabatan} onChange={(e) => updateSigner(i, 'jabatan', e.target.value)} />}
                      </Field>
                      <Field
                        label={spd.penandatangan.length > 1 ? `Nama penanda tangan ${i + 1}` : 'Nama penanda tangan'}
                        missing={Boolean(cleanText(nama)) && !p.nama}
                      >
                        {(f) => <input {...f} type="text" value={p.nama} onChange={(e) => updateSigner(i, 'nama', e.target.value)} />}
                      </Field>
                    </div>
                    {spd.penandatangan.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setAuto('penandatangan', spd.penandatangan.filter((_, n) => n !== i))}
                        className="mt-7 rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        aria-label={`Hapus penanda tangan ${i + 1}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                ))}
                {spd.penandatangan.length < 2 && (
                  <Button
                    type="button"
                    variant="tertiary"
                    className="px-0! py-0!"
                    leadingIcon={<Plus size={16} />}
                    onClick={() => setAuto('penandatangan', [{ jabatan: '', nama: '' }, ...spd.penandatangan])}
                  >
                    Tambah penanda tangan
                  </Button>
                )}
              </section>

              <section className="space-y-4 border-t border-slate-200 pt-6">
                <h2 className="text-lg font-semibold tracking-tight text-slate-900">Pengikut</h2>
                {spd.pengikut.map((p, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <div className="grid flex-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                      {([['nama', 'Nama & no. pekerja'], ['golongan', 'Golongan'], ['jabatan', 'Jabatan'], ['keterangan', 'Keterangan']] as const).map(([key, label]) => (
                        <Field key={key} label={`${label} (pengikut ${i + 1})`}>
                          {(f) => <input {...f} type="text" value={p[key]} onChange={(e) => updatePengikut(i, key, e.target.value)} />}
                        </Field>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => set('pengikut', spd.pengikut.filter((_, n) => n !== i))}
                      className="mt-7 rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      aria-label={`Hapus pengikut ${i + 1}`}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))}
                {spd.pengikut.length < MAX_PENGIKUT && (
                  <Button
                    type="button"
                    variant="tertiary"
                    className="px-0! py-0!"
                    leadingIcon={<Plus size={16} />}
                    onClick={() => set('pengikut', [...spd.pengikut, { nama: '', golongan: '', jabatan: '', keterangan: '' }])}
                  >
                    Tambah pengikut
                  </Button>
                )}
              </section>

              <div className="space-y-4 border-t border-slate-200 pt-6">
                {notice && <NoticeBar type={notice.type} onClose={() => setNotice(null)}>{notice.message}</NoticeBar>}
                <Button
                  type="submit"
                  disabled={busy !== null || status === 'loading'}
                  leadingIcon={busy === 'pratinjau' ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />}
                >
                  Generate SPD
                </Button>
                {activeId && (
                  <p className="text-sm text-slate-500">
                    Menerbitkan lagi akan memperbarui SPD yang sudah tersimpan. Untuk perjalanan lain, pilih “Mulai SPD baru”.
                  </p>
                )}
              </div>
            </form>
          </Card>
        </div>

        <Card
          title="Riwayat SPD"
          action={
            <div className="flex flex-wrap items-center justify-end gap-2">
              <select
                aria-label="Tahun berangkat"
                value={year}
                onChange={(e) => { setYear(e.target.value); setVisible(HISTORY_STEP); }}
                className="rounded-full border border-slate-300 bg-white py-2 pl-3 pr-2 text-sm tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
              >
                <option value="">Semua tahun</option>
                {daftarTahun.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <label className="relative block w-44 sm:w-72">
                <span className="sr-only">Cari riwayat SPD</span>
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setVisible(HISTORY_STEP); }}
                  placeholder="Cari nama, tujuan, nomor"
                  className="w-full rounded-full border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#0071e3]"
                />
              </label>
            </div>
          }
        >
          {viewError && <div className="mb-4"><NoticeBar type="error" onClose={() => setViewError('')}>{viewError}</NoticeBar></div>}
          {status === 'loading' ? (
            <div className="flex items-center gap-2 py-6 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" /> Memuat riwayat...</div>
          ) : history.length === 0 ? (
            <p className="py-6 text-sm text-slate-500">{records.length ? 'Tidak ada SPD yang cocok.' : 'Belum ada SPD.'}</p>
          ) : (
            <>
              <div className="relative overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead className="bg-slate-100 text-xs font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Nomor</th>
                      <th className="px-3 py-2">Nama</th>
                      <th className="px-3 py-2">Tujuan</th>
                      <th className="px-3 py-2">Berangkat</th>
                      <th className="px-3 py-2">Keperluan</th>
                      <th className="sticky right-0 bg-slate-100 px-3 py-2"><span className="sr-only">Tindakan</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {history.slice(0, visible).map((r) => (
                      <tr key={r.id} className={r.id === activeId ? 'bg-blue-50' : 'bg-white hover:bg-slate-50'}>
                        <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-slate-700">
                          {r.nomorUrut ? formatNomor(r) : <StatusBadge status="neutral" label="Belum bernomor" />}
                        </td>
                        <td className="px-3 py-2.5 font-medium text-slate-900">{r.nama}</td>
                        <td className="px-3 py-2.5 text-slate-700">{r.tujuan}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-slate-700">{formatTanggal(r.tanggalMulai)}</td>
                        <td className="max-w-xs truncate px-3 py-2.5 text-slate-700" title={r.keperluan.join('; ')}>{r.keperluan.join('; ')}</td>
                        <td className="sticky right-0 whitespace-nowrap bg-inherit px-3 py-2.5 text-right">
                          {r.sumber === 'app' && (
                            <button type="button" onClick={() => openRecord(r)} className="font-medium text-[#0066cc] hover:underline">Buka</button>
                          )}
                          <button
                            type="button"
                            onClick={() => void viewPdf(r)}
                            className="ml-3 rounded-lg p-1.5 align-middle text-[#0066cc] hover:bg-blue-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0071e3]"
                            title="Lihat PDF"
                            aria-label={`Lihat PDF SPD ${r.nama}, ${formatTanggal(r.tanggalMulai)}`}
                          >
                            <FileText size={18} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-4 flex items-center justify-between text-sm text-slate-500">
                <span className="tabular-nums">{Math.min(visible, history.length)} dari {history.length} SPD</span>
                {visible < history.length && (
                  <Button type="button" variant="tertiary" className="px-0! py-0!" onClick={() => setVisible((v) => v + HISTORY_STEP)}>Tampilkan lagi</Button>
                )}
              </div>
            </>
          )}
        </Card>
      </div>

      {pratinjau && (
        <SpdPratinjau
          gambar={pratinjau.gambar}
          keterangan={`Surat Perjalanan Dinas ${pratinjau.data.nama}, tujuan ${pratinjau.data.tujuan}, berangkat ${formatTanggal(pratinjau.data.tanggalMulai)}`}
          menerbitkan={busy === 'terbit'}
          error={terbitError}
          onTerbitkan={() => void handleTerbitkan()}
          onTutup={() => setPratinjau(null)}
        />
      )}
    </div>
  );
};

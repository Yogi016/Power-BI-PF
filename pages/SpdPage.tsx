import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, Download, FileSpreadsheet, FileText, Loader2, Plus, Search, Trash2, X, XCircle } from 'lucide-react';
import { PegawaiCombobox } from '../components/PegawaiCombobox';
import { Button, Card, StatusBadge } from '../components/ui';
import {
  buildSaran, cleanText, CUTI_FIELDS, emptySpd, findNomorBentrok, formatNomor, formatTanggal, groupPegawai, isSamePerson, MAX_PENGIKUT,
  normalizeSpd, pertahankanNoPekerja, sortTerbaru, validateSpd,
  type SpdAutoField, type SpdData, type SpdErrors, type SpdJenis, type SpdPegawai, type SpdPengikut, type SpdRecord,
} from '../lib/spd/spd';
import { fetchSpdRecords, importSpdRows, saveSpdRecord, setDiLuarTim, SpdTableUnavailableError } from '../lib/spd/spdStore';

type Notice = { type: 'success' | 'warning' | 'error'; message: string } | null;
type StoreStatus = 'loading' | 'ready' | 'unavailable' | 'error';

const AUTO_FIELDS: SpdAutoField[] = [
  'noPekerja', 'pangkat', 'jabatan', 'eselon', 'asal', 'biaya', 'nomorKode', 'penandatangan', 'kendaraan', 'tanggalSurat',
  'cuti',
];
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

export const SpdPage: React.FC = () => {
  const [records, setRecords] = useState<SpdRecord[]>([]);
  const [status, setStatus] = useState<StoreStatus>('loading');
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState<Notice>(null);
  const [importNotice, setImportNotice] = useState<Notice>(null);
  const [viewError, setViewError] = useState('');
  const [draft, setDraft] = useState<SpdData>(emptySpd);
  /** Isian otomatis yang sudah diubah pengguna; saran tidak lagi menimpanya. */
  const [edited, setEdited] = useState<ReadonlySet<SpdAutoField>>(new Set());
  /** Nama pegawai saat isian otomatis terakhir diubah. */
  const [editedFor, setEditedFor] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [showOptional, setShowOptional] = useState(false);
  const [showNames, setShowNames] = useState(false);
  const [namesError, setNamesError] = useState('');
  const [savingName, setSavingName] = useState('');
  const [busy, setBusy] = useState<'pdf' | 'impor' | null>(null);
  const [search, setSearch] = useState('');
  const [year, setYear] = useState('');
  const [visible, setVisible] = useState(HISTORY_STEP);
  const fileRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const optionalId = useId();
  const namesId = useId();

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
  const pilihanNama = useMemo(() => pegawai.filter((p) => !p.diLuarTim), [pegawai]);
  const bisaAturNama = records.some((r) => r.diLuarTim !== undefined);
  const daftarTujuan = useMemo(
    () => [...new Set(records.map((r) => cleanText(r.tujuan)).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id')),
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
    return {
      missing: Boolean(cleanText(nama)) && !spd[field],
      hint: touched.has(field) ? undefined : saran.asalNilai[field],
    };
  };

  const startNew = () => {
    setDraft(emptySpd());
    setEdited(new Set());
    setEditedFor('');
    setEditingId(null);
    setShowErrors(false);
    setShowOptional(false);
    setNotice(null);
  };

  /** Hanya untuk SPD buatan aplikasi; hasil impor cukup dilihat PDF-nya. */
  const openRecord = (record: SpdRecord) => {
    const { id, sumber, sumberKunci, createdAt, diLuarTim, ...data } = record;
    setDraft({
      ...data,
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

  const toggleNama = async (p: SpdPegawai) => {
    const ids = new Set(p.riwayat.map((r) => r.id));
    setNamesError('');
    setSavingName(p.nama);
    try {
      await setDiLuarTim([...ids], !p.diLuarTim);
      setRecords((prev) => prev.map((r) => (ids.has(r.id) ? { ...r, diLuarTim: !p.diLuarTim } : r)));
    } catch (err) {
      setNamesError(`Perubahan untuk ${p.nama} gagal disimpan: ${errorMessage(err)}`);
    } finally {
      setSavingName('');
    }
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

  const handleDownload = async () => {
    if (Object.keys(validateSpd(spd)).length > 0) {
      setShowErrors(true);
      setNotice({ type: 'error', message: 'Lengkapi isian yang ditandai merah.' });
      // Tunggu tanda merah tampil, lalu bawa pengguna ke isian pertama yang kurang.
      requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setBusy('pdf');
    setNotice(null);
    const final = normalizeSpd(spd);
    try {
      const { downloadSpdPDF } = await import('../utils/generateSpdPDF');
      await downloadSpdPDF(final);
    } catch (err) {
      setNotice({ type: 'error', message: `PDF gagal dibuat: ${errorMessage(err)}` });
      setBusy(null);
      return;
    }
    try {
      if (status !== 'ready') throw new SpdTableUnavailableError();
      const { record, cutiTersimpan } = await saveSpdRecord(activeId, final);
      setRecords((prev) => [record, ...prev.filter((r) => r.id !== record.id)]);
      setEditingId(record.id);
      setNotice(cutiTersimpan
        ? { type: 'success', message: 'PDF diunduh dan SPD tersimpan di riwayat.' }
        : { type: 'warning', message: 'PDF diunduh dan SPD tersimpan, kecuali isian cuti karena database belum menyediakan kolomnya.' });
    } catch (err) {
      setNotice({
        type: 'warning',
        message: err instanceof SpdTableUnavailableError
          ? 'PDF diunduh, tetapi SPD ini belum tersimpan di riwayat karena penyimpanan belum siap.'
          : `PDF diunduh, tetapi SPD ini gagal disimpan: ${errorMessage(err)}`,
      });
    } finally {
      setBusy(null);
    }
  };

  const handleImport = async (file: File) => {
    setBusy('impor');
    setImportNotice(null);
    try {
      const { parseSpdWorkbook } = await import('../lib/spd/spdImport');
      const { rows: terbaca, dilewati } = parseSpdWorkbook(await file.arrayBuffer(), file.name);
      const rows = pertahankanNoPekerja(terbaca, records);
      if (rows.length === 0) {
        setImportNotice({ type: 'error', message: 'Tidak ada SPD yang terbaca. Pastikan file ini unduhan .xlsx dari spreadsheet SPD.' });
        return;
      }
      const skipped = dilewati.length ? ` Tab yang dilewati: ${dilewati.join(', ')}.` : '';
      try {
        if (status !== 'ready') throw new SpdTableUnavailableError();
        await importSpdRows(rows);
        await load();
        setImportNotice({ type: 'success', message: `${rows.length} SPD dimuat.${skipped}` });
      } catch (err) {
        if (!(err instanceof SpdTableUnavailableError)) throw err;
        const keys = new Set(rows.map((r) => r.sumberKunci));
        setRecords((prev) => [
          ...prev.filter((r) => !r.sumberKunci || !keys.has(r.sumberKunci)),
          ...rows.map(({ sumberKunci, data }): SpdRecord => ({ ...data, id: sumberKunci, sumber: 'impor', sumberKunci, createdAt: '' })),
        ]);
        setImportNotice({ type: 'warning', message: `${rows.length} SPD dimuat hanya selama halaman ini terbuka.${skipped}` });
      }
    } catch (err) {
      setImportNotice({ type: 'error', message: `File gagal dimuat: ${errorMessage(err)}` });
    } finally {
      setBusy(null);
    }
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
  const optionalField = (field: 'pangkat' | 'eselon', label: string) => (
    <Field label={label}>
      {(p) => <input {...p} type="text" autoComplete="off" value={spd[field]} onChange={(e) => setAuto(field, e.target.value)} />}
    </Field>
  );
  const textField = (field: 'noPekerja' | 'jabatan' | 'asal' | 'kendaraan' | 'biaya', label: string, list?: string) => (
    <Field label={label} {...autoNote(field)}>
      {(p) => <input {...p} type="text" list={list} value={spd[field]} onChange={(e) => setAuto(field, e.target.value)} />}
    </Field>
  );

  return (
    <div className="min-h-full overflow-y-auto bg-slate-50 p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8 lg:pb-24">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Surat Perjalanan Dinas</h1>
            <p className="mt-1 text-sm text-slate-500">Isi data perjalanan, periksa isian otomatis, lalu unduh PDF.</p>
          </div>
          <div>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) void handleImport(file);
              }}
            />
            <Button
              type="button"
              variant="secondary"
              disabled={busy !== null || status === 'loading'}
              leadingIcon={busy === 'impor' ? <Loader2 size={16} className="animate-spin" /> : <FileSpreadsheet size={16} />}
              onClick={() => fileRef.current?.click()}
            >
              Muat Excel SPD
            </Button>
          </div>
        </div>

        {importNotice && <NoticeBar type={importNotice.type} onClose={() => setImportNotice(null)}>{importNotice.message}</NoticeBar>}
        {status === 'unavailable' && (
          <NoticeBar type="warning">
            Penyimpanan SPD belum disiapkan di database. PDF tetap bisa dibuat, tetapi riwayat hilang saat halaman ini ditutup.
          </NoticeBar>
        )}
        {status === 'error' && <NoticeBar type="error">Riwayat SPD gagal dimuat: {loadError}</NoticeBar>}
        {(status === 'ready' || status === 'unavailable') && records.length === 0 && (
          <p className="text-sm text-slate-600">
            Belum ada riwayat SPD, jadi isian otomatis masih kosong. Unduh spreadsheet SPD sebagai .xlsx, lalu pilih “Muat Excel SPD”.
          </p>
        )}

        <div ref={formRef} className="scroll-mt-4">
          <Card>
            <form
              noValidate
              onSubmit={(e) => { e.preventDefault(); void handleDownload(); }}
              className="space-y-8"
            >
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-semibold tracking-tight text-slate-900">{activeId ? 'Ubah SPD' : 'SPD baru'}</h2>
                  {(activeId || nama || tujuan) && (
                    <Button type="button" variant="tertiary" className="px-0! py-0!" onClick={() => startNew()}>Mulai SPD baru</Button>
                  )}
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Nama" required error={errors.nama}>
                    {(p) => <PegawaiCombobox inputProps={p} pegawai={pilihanNama} value={spd.nama} onChange={(value) => set('nama', value)} />}
                  </Field>
                  <Field label="Tempat tujuan" required error={errors.tujuan}>
                    {(p) => <input {...p} type="text" list={`${listId}-tujuan`} autoComplete="off" value={spd.tujuan} onChange={(e) => set('tujuan', e.target.value)} />}
                  </Field>
                  <Field label="Tanggal berangkat" required error={errors.tanggalMulai}>
                    {(p) => <input {...p} type="date" value={spd.tanggalMulai} onChange={(e) => set('tanggalMulai', e.target.value)} />}
                  </Field>
                  <Field label="Tanggal kembali" required error={errors.tanggalKembali}>
                    {(p) => <input {...p} type="date" min={spd.tanggalMulai || undefined} value={spd.tanggalKembali} onChange={(e) => set('tanggalKembali', e.target.value)} />}
                  </Field>
                </div>
                {bisaAturNama && (
                  <div className="space-y-3">
                    <Button
                      type="button"
                      variant="tertiary"
                      className="px-0! py-0!"
                      aria-expanded={showNames}
                      aria-controls={namesId}
                      onClick={() => setShowNames((v) => !v)}
                    >
                      {showNames ? 'Tutup pengaturan nama' : 'Atur daftar nama'}
                    </Button>
                    {showNames && (
                      <fieldset id={namesId} className="rounded-lg border border-slate-200 p-4">
                        <legend className="px-1 text-sm font-medium text-slate-900">Nama yang muncul di pilihan</legend>
                        <p className="mb-3 text-xs text-slate-500">Berlaku untuk semua pengguna. SPD orang yang tidak dicentang tetap ada di riwayat.</p>
                        {namesError && <div className="mb-3"><NoticeBar type="error" onClose={() => setNamesError('')}>{namesError}</NoticeBar></div>}
                        <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                          {pegawai.map((p) => (
                            <label key={p.nama} className="flex items-center gap-2 text-sm text-slate-700">
                              <input
                                type="checkbox"
                                className="h-4 w-4 accent-[#0066cc]"
                                checked={!p.diLuarTim}
                                disabled={savingName !== ''}
                                onChange={() => void toggleNama(p)}
                              />
                              {p.nama}
                            </label>
                          ))}
                        </div>
                      </fieldset>
                    )}
                  </div>
                )}
                <datalist id={`${listId}-tujuan`}>{daftarTujuan.map((t) => <option key={t} value={t} />)}</datalist>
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

              <section className="space-y-4 border-t border-slate-200 pt-6">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-slate-900">Isian otomatis</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {cleanText(nama)
                      ? 'Diambil dari SPD terakhir dan bisa diubah. Isian bertanda “Belum ada data” akan kosong di PDF.'
                      : 'Pilih nama di atas, lalu bagian ini terisi sendiri dari SPD terakhirnya.'}
                  </p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {textField('jabatan', 'Jabatan', `${listId}-jabatan`)}
                  {textField('noPekerja', 'No. pekerja')}
                  {textField('asal', 'Asal')}
                  {textField('kendaraan', 'Berkendaraan')}
                  {textField('biaya', 'Biaya ditanggung oleh')}
                  <Field label="Jenis perjalanan">
                    {(p) => (
                      <select {...p} value={spd.jenis} onChange={(e) => set('jenis', e.target.value as SpdJenis)}>
                        <option value="PD-DN">Dalam negeri (PD-DN)</option>
                        <option value="PD-LN">Luar negeri (PD-LN)</option>
                      </select>
                    )}
                  </Field>
                </div>

                <div className="rounded-lg border border-slate-200">
                  <button
                    type="button"
                    aria-expanded={showOptional}
                    aria-controls={optionalId}
                    onClick={() => setShowOptional((v) => !v)}
                    className="flex w-full items-center gap-3 rounded-lg px-4 py-3 text-left hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0071e3]"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-slate-900">Pangkat, eselon, dan cuti (opsional)</span>
                      <span className="block text-xs text-slate-500">
                        {optionalCount ? `${optionalCount} isian terisi` : 'Kosong di PDF kecuali diisi'}
                      </span>
                    </span>
                    <ChevronDown size={18} className={`shrink-0 text-slate-500 transition-transform ${showOptional ? 'rotate-180' : ''}`} />
                  </button>
                  {showOptional && (
                    <div id={optionalId} className="grid gap-4 border-t border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-4">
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
                  )}
                </div>
              </section>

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
                  <Field label="Tanggal surat" hint={touched.has('tanggalSurat') ? undefined : saran.asalNilai.tanggalSurat}>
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
                        hint={touched.has('penandatangan') ? undefined : saran.asalNilai.penandatangan}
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
                  leadingIcon={busy === 'pdf' ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
                >
                  Unduh PDF
                </Button>
                {activeId && (
                  <p className="text-sm text-slate-500">
                    Mengunduh lagi akan memperbarui SPD yang sudah tersimpan. Untuk perjalanan lain, pilih “Mulai SPD baru”.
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
    </div>
  );
};

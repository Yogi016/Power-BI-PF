import React, { useEffect, useId, useRef } from 'react';
import { FileCheck2, Loader2, X } from 'lucide-react';
import { Button } from './ui';

interface SpdPratinjauProps {
  /** Gambar halaman PDF yang akan diterbitkan. */
  gambar: string;
  /** Teks pengganti gambar untuk pembaca layar. */
  keterangan: string;
  menerbitkan: boolean;
  error: string;
  onTerbitkan: () => void;
  onTutup: () => void;
}

/** Pratinjau SPD layar penuh. Belum ada yang disimpan atau diunduh sebelum "Terbitkan SPD" ditekan. */
export const SpdPratinjau: React.FC<SpdPratinjauProps> = ({ gambar, keterangan, menerbitkan, error, onTerbitkan, onTutup }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const judulId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={judulId}
      // Escape: penutupan diatur lewat state, dan ditahan selama SPD sedang diterbitkan.
      onCancel={(e) => { e.preventDefault(); if (!menerbitkan) onTutup(); }}
      className="m-auto h-dvh max-h-none w-full max-w-none overflow-hidden bg-white p-0 text-slate-900 backdrop:bg-slate-900/50 sm:h-[calc(100dvh-3rem)] sm:max-w-3xl sm:rounded-xl"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-4 py-3 sm:px-6">
          <div>
            <h2 id={judulId} className="text-lg font-semibold tracking-tight">Pratinjau SPD</h2>
            <p className="text-sm text-slate-500">Periksa dulu isinya. SPD ini belum diterbitkan.</p>
          </div>
          <button
            type="button"
            onClick={onTutup}
            disabled={menerbitkan}
            aria-label="Tutup pratinjau"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0071e3] disabled:text-slate-300"
          >
            <X size={20} />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-auto bg-slate-100 p-3 sm:p-6">
          <img src={gambar} alt={keterangan} className="mx-auto block w-full border border-slate-200 bg-white" />
        </div>

        <div className="space-y-3 border-t border-slate-200 px-4 py-3 sm:px-6">
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" disabled={menerbitkan} onClick={onTutup}>Ubah isian</Button>
            <Button
              type="button"
              disabled={menerbitkan}
              onClick={onTerbitkan}
              leadingIcon={menerbitkan ? <Loader2 size={16} className="animate-spin" /> : <FileCheck2 size={16} />}
            >
              Terbitkan SPD
            </Button>
          </div>
        </div>
      </div>
    </dialog>
  );
};

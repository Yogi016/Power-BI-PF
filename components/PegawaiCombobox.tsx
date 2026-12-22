import React, { useId, useMemo, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { SpdPegawai } from '../lib/spd/spd';

interface PegawaiComboboxProps {
  value: string;
  pegawai: SpdPegawai[];
  onChange: (nama: string) => void;
  /** Atribut dari pembungkus isian: id, className, dan aria. */
  inputProps: React.InputHTMLAttributes<HTMLInputElement>;
}

/** Pilih nama dari riwayat SPD, atau ketik nama yang belum ada di daftar. */
export const PegawaiCombobox: React.FC<PegawaiComboboxProps> = ({ value, pegawai, onChange, inputProps }) => {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  /** Daftar baru disaring setelah pengguna mengetik, supaya nama terpilih tidak menyembunyikan nama lain. */
  const [typing, setTyping] = useState(false);
  const [active, setActive] = useState(-1);

  const options = useMemo(() => {
    const words = typing ? value.toLowerCase().split(/\s+/).filter(Boolean) : [];
    return pegawai.filter((p) => words.every((w) => p.nama.toLowerCase().includes(w)));
  }, [pegawai, typing, value]);
  const showList = open && options.length > 0;

  const openAll = () => {
    setTyping(false);
    setActive(-1);
    setOpen(true);
  };
  const pick = (nama: string) => {
    onChange(nama);
    setOpen(false);
  };
  const moveTo = (index: number) => {
    setActive(index);
    document.getElementById(`${listId}-${index}`)?.scrollIntoView({ block: 'nearest' });
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!showList) openAll();
      else if (e.key === 'ArrowDown') moveTo((active + 1) % options.length);
      else moveTo(active <= 0 ? options.length - 1 : active - 1);
    } else if (e.key === 'Enter' && showList && options[active]) {
      e.preventDefault();
      pick(options[active].nama);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <input
        {...inputProps}
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder="Pilih atau ketik nama"
        className={`${inputProps.className ?? ''} pr-10`}
        value={value}
        onClick={() => { if (!open) openAll(); }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
        onChange={(e) => {
          onChange(e.target.value);
          setTyping(true);
          setActive(-1);
          setOpen(true);
        }}
      />
      <button
        type="button"
        tabIndex={-1}
        aria-label="Tampilkan daftar nama"
        // Fokus tetap di kotak isian supaya daftar tidak langsung tertutup oleh `onBlur`.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          inputRef.current?.focus();
          if (showList) setOpen(false);
          else openAll();
        }}
        className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-500"
      >
        <ChevronDown size={18} className={`transition-transform ${showList ? 'rotate-180' : ''}`} />
      </button>
      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Nama pegawai"
          onMouseDown={(e) => e.preventDefault()}
          className="absolute left-0 right-0 z-20 mt-1 max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
        >
          {options.map((p, i) => (
            <li
              key={p.nama}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={p.nama === value}
              onClick={() => pick(p.nama)}
              onMouseMove={() => { if (active !== i) setActive(i); }}
              className={`cursor-pointer px-3 py-2 ${i === active ? 'bg-slate-100' : p.nama === value ? 'bg-blue-50' : ''}`}
            >
              <span className={`block text-sm font-medium ${p.nama === value ? 'text-[#0066cc]' : 'text-slate-900'}`}>{p.nama}</span>
              <span className="block text-xs tabular-nums text-slate-500">
                {[p.jabatan, p.noPekerja || 'No. pekerja belum ada'].filter(Boolean).join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

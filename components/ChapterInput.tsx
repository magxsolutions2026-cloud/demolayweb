'use client';

import { useId, useMemo, useState } from 'react';
import { CHAPTERS } from '@/lib/chapters';

/** Lowercase, no accents, dots/dashes as spaces, single spaces. */
const fold = (v: string) =>
  v
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[.\-,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const squash = (v: string) => v.replace(/\s/g, '');

const SEARCHABLE = CHAPTERS.map((name) => {
  const key = fold(name);
  return { name, key, flat: squash(key), no: name.match(/(\d+)$/)?.[1] ?? '' };
});

/**
 * Chapters matching what was typed. Spaces don't matter ("tdele", "t de le" and "de leon 47" all find
 * "T De Leon Chapter no. 47"), and a bare number matches the chapter number. Prefix matches come first.
 */
export function searchChapters(input: string, limit = 8): string[] {
  const q = fold(input);
  if (!q) return [];
  const bareNumber = q.replace(/\b(chapter|no)\b/g, '').replace(/\s/g, '');
  if (/^\d+$/.test(bareNumber)) {
    return SEARCHABLE.filter((c) => c.no.startsWith(bareNumber))
      .sort((a, b) => Number(b.no === bareNumber) - Number(a.no === bareNumber))
      .map((c) => c.name)
      .slice(0, limit);
  }
  const flatQ = squash(q);
  const words = q.split(' ').filter((w) => w && w !== 'chapter' && w !== 'no');
  return SEARCHABLE.filter((c) => c.flat.includes(flatQ) || (words.length > 0 && words.every((w) => c.flat.includes(w))))
    .sort((a, b) => Number(b.flat.startsWith(flatQ)) - Number(a.flat.startsWith(flatQ)))
    .map((c) => c.name)
    .filter((name) => name !== input)
    .slice(0, limit);
}

/** Free-text chapter field with suggestions from the chapter list. */
export function ChapterInput({
  value,
  onChange,
  className,
  required,
  placeholder = 'Type the chapter name or number',
}: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
  required?: boolean;
  placeholder?: string;
}) {
  const listId = useId();
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);
  const matches = useMemo(() => searchChapters(value), [value]);

  const show = focused && matches.length > 0;
  const pick = (name: string) => {
    onChange(name);
    setFocused(false);
  };

  return (
    <div className="relative">
      <input
        required={required}
        role="combobox"
        aria-expanded={show}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        maxLength={255}
        placeholder={placeholder}
        className={className}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setActive(0);
          setFocused(true);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 120)}
        onKeyDown={(e) => {
          if (!show) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((i) => Math.min(matches.length - 1, i + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => Math.max(0, i - 1));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            pick(matches[active]);
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            setFocused(false);
          }
        }}
      />
      {show ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-xl bg-[#17110f] py-1 text-sm normal-case tracking-normal shadow-2xl ring-1 ring-[#d4af37]/30"
        >
          {matches.map((name, i) => (
            <li
              key={name}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(name);
              }}
              onMouseEnter={() => setActive(i)}
              className={`cursor-pointer px-3.5 py-2 ${i === active ? 'bg-[#d4af37]/15 text-[#d4af37]' : 'text-white/80'}`}
            >
              {name}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

'use client';

import { X } from 'lucide-react';

export type ConclaveRole = 'delegate' | 'advisor' | 'observer' | 'other';

/**
 * Role of a conclave delegate: Delegate, Advisor or Observer from the list; "Others…" turns the field
 * into a text box for any other role (×  goes back to the list).
 */
export function ConclaveRoleField({
  role,
  other,
  onChange,
  className,
}: {
  role: ConclaveRole;
  other: string;
  onChange: (role: ConclaveRole, other: string) => void;
  className: string;
}) {
  if (role === 'other') {
    return (
      <span className="relative block">
        <input
          autoFocus
          aria-label="Type the role"
          placeholder="Type the role"
          maxLength={64}
          className={`${className} pr-9`}
          value={other}
          onChange={(e) => onChange('other', e.target.value)}
        />
        <button
          type="button"
          aria-label="Back to the role list"
          className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-current opacity-60 hover:opacity-100"
          onClick={() => onChange('delegate', '')}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </span>
    );
  }
  return (
    <select aria-label="Role" className={className} value={role} onChange={(e) => onChange(e.target.value as ConclaveRole, '')}>
      <option value="delegate">Delegate</option>
      <option value="advisor">Advisor</option>
      <option value="observer">Observer</option>
      <option value="other">Others…</option>
    </select>
  );
}

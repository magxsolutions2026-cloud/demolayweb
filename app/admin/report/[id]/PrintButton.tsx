'use client';

import { useEffect } from 'react';

/** Opens the print dialog once the report has rendered; the button reopens it. */
export default function PrintButton() {
  useEffect(() => {
    const timer = setTimeout(() => window.print(), 400);
    return () => clearTimeout(timer);
  }, []);
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="print-hide fixed right-6 top-6 rounded-lg bg-[#730e1b] px-4 py-2 text-sm font-semibold text-white shadow-lg"
    >
      Print / Save as PDF
    </button>
  );
}

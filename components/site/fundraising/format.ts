/** Philippine peso, no trailing .00 (e.g. ₱650, ₱1,299.50). Safe on server and client. */
export const peso = (n: number) => `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

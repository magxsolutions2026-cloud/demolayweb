import localFont from 'next/font/local';

/**
 * Self-hosted fonts (Latin variable files from Google Fonts, OFL licensed).
 * Kept in the repo so builds never depend on fetching from Google.
 * Each font is defined once here and imported wherever it is used.
 */
export const inter = localFont({
  src: './Inter-Variable.woff2',
  weight: '100 900',
  variable: '--font-inter',
  display: 'swap',
});

export const playfair = localFont({
  src: './PlayfairDisplay-Variable.woff2',
  weight: '400 900',
  variable: '--font-playfair',
  display: 'swap',
});

export const orbitron = localFont({
  src: './Orbitron-Variable.woff2',
  weight: '400 900',
  variable: '--font-orbitron',
  display: 'swap',
});

export const jetbrainsMono = localFont({
  src: './JetBrainsMono-Variable.woff2',
  weight: '100 800',
  variable: '--font-mono',
  display: 'swap',
});

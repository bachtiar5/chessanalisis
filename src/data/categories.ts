import type { MoveCategoryKey } from '../types/chess';

export interface MoveCategoryMeta {
  key: MoveCategoryKey;
  label: string;
  shortLabel: string;
  symbol: string;
  bg: string;
  bgDark: string;
  fg: string;
  textColor: string;
  svgIcon: string;
}

export const MOVE_CATEGORIES: Record<MoveCategoryKey, MoveCategoryMeta> = {
  brilliant: {
    key: 'brilliant',
    label: 'Brilliant',
    shortLabel: 'Brilliant',
    symbol: '!!',
    bg: 'oklch(0.68 0.13 190)',
    bgDark: 'oklch(0.50 0.11 190)',
    fg: 'oklch(0.99 0.004 190)',
    textColor: 'oklch(0.76 0.13 190)',
    svgIcon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7.6 4.5h2.7l-.5 9.8H8.1L7.6 4.5zm6.1 0h2.7l-.5 9.8h-1.7l-.5-9.8zM7.5 16.5h2.9v2.9H7.5v-2.9zm6.1 0h2.9v2.9h-2.9v-2.9z"/></svg>`,
  },
  great: {
    key: 'great',
    label: 'Great',
    shortLabel: 'Great',
    symbol: '!',
    bg: 'oklch(0.62 0.12 242)',
    bgDark: 'oklch(0.45 0.10 242)',
    fg: 'oklch(0.99 0.004 242)',
    textColor: 'oklch(0.73 0.12 242)',
    svgIcon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M10.4 4.5h3.2l-.6 10h-2l-.6-10zm.1 12.1h3v3h-3v-3z"/></svg>`,
  },
  best: {
    key: 'best',
    label: 'Best',
    shortLabel: 'Best',
    symbol: '★',
    bg: 'oklch(0.69 0.16 130)',
    bgDark: 'oklch(0.51 0.13 130)',
    fg: 'oklch(0.99 0.004 130)',
    textColor: 'oklch(0.75 0.16 130)',
    svgIcon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 3.2l2.6 5.4 6 .8-4.3 4.2 1 6-5.3-2.8-5.3 2.8 1-6-4.3-4.2 6-.8L12 3.2z"/></svg>`,
  },
  excellent: {
    key: 'excellent',
    label: 'Excellent',
    shortLabel: 'Excellent',
    symbol: '✓',
    bg: 'oklch(0.71 0.14 125)',
    bgDark: 'oklch(0.53 0.11 125)',
    fg: 'oklch(0.99 0.004 125)',
    textColor: 'oklch(0.76 0.13 125)',
    svgIcon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`,
  },
  good: {
    key: 'good',
    label: 'Good',
    shortLabel: 'Good',
    symbol: '✓',
    bg: 'oklch(0.66 0.065 135)',
    bgDark: 'oklch(0.49 0.055 135)',
    fg: 'oklch(0.98 0.004 135)',
    textColor: 'oklch(0.74 0.065 135)',
    svgIcon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12.5l4 4 8-8"/></svg>`,
  },
  book: {
    key: 'book',
    label: 'Book',
    shortLabel: 'Book',
    symbol: 'B',
    bg: 'oklch(0.64 0.09 72)',
    bgDark: 'oklch(0.47 0.075 72)',
    fg: 'oklch(0.99 0.004 72)',
    textColor: 'oklch(0.76 0.09 72)',
    svgIcon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H11v15H6.5A2.5 2.5 0 0 0 4 21V6.5z"/><path d="M20 6.5A2.5 2.5 0 0 0 17.5 4H13v15h4.5a2.5 2.5 0 0 1 2.5 2V6.5z"/></svg>`,
  },
  inaccuracy: {
    key: 'inaccuracy',
    label: 'Inaccuracy',
    shortLabel: 'Inaccuracy',
    symbol: '?!',
    bg: 'oklch(0.81 0.15 88)',
    bgDark: 'oklch(0.61 0.13 88)',
    fg: 'oklch(0.18 0.03 88)',
    textColor: 'oklch(0.84 0.15 88)',
    svgIcon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6.4 8.2c0-2.1 1.6-3.6 3.9-3.6 2.2 0 3.7 1.3 3.7 3.2 0 1.3-.6 2.1-1.7 2.8-.8.5-1.1.9-1.1 1.8v.6H8.8v-.8c0-1.4.5-2.2 1.5-2.9.8-.5 1.2-.9 1.2-1.6 0-.7-.5-1.2-1.3-1.2-.9 0-1.4.6-1.4 1.7H6.4zm2.3 6.8h2.6v2.6H8.7V15zm6.6-10.1h2.5l-.4 8.6h-1.7l-.4-8.6zm0 10.1h2.5v2.6h-2.5V15z"/></svg>`,
  },
  mistake: {
    key: 'mistake',
    label: 'Mistake',
    shortLabel: 'Mistake',
    symbol: '?',
    bg: 'oklch(0.71 0.16 58)',
    bgDark: 'oklch(0.52 0.14 58)',
    fg: 'oklch(0.99 0.004 58)',
    textColor: 'oklch(0.77 0.16 58)',
    svgIcon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8.1 8.4c0-2.3 1.8-4 4.3-4 2.4 0 4.1 1.4 4.1 3.5 0 1.4-.6 2.3-1.9 3.1-.9.6-1.2 1-1.2 2v.7h-2.7v-.9c0-1.5.5-2.4 1.6-3.1.9-.6 1.3-1 1.3-1.8 0-.8-.6-1.3-1.4-1.3-1 0-1.5.6-1.5 1.8H8.1zm2.5 7.5h2.9v2.9h-2.9v-2.9z"/></svg>`,
  },
  miss: {
    key: 'miss',
    label: 'Miss',
    shortLabel: 'Miss',
    symbol: '×',
    bg: 'oklch(0.63 0.18 32)',
    bgDark: 'oklch(0.45 0.15 32)',
    fg: 'oklch(0.99 0.004 32)',
    textColor: 'oklch(0.73 0.18 32)',
    svgIcon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>`,
  },
  blunder: {
    key: 'blunder',
    label: 'Blunder',
    shortLabel: 'Blunder',
    symbol: '??',
    bg: 'oklch(0.56 0.21 25)',
    bgDark: 'oklch(0.40 0.17 25)',
    fg: 'oklch(0.99 0.004 25)',
    textColor: 'oklch(0.70 0.20 25)',
    svgIcon: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4.2 8.4c0-2.1 1.5-3.6 3.6-3.6 2 0 3.4 1.2 3.4 3.1 0 1.2-.5 2-1.6 2.7-.7.5-1 .8-1 1.7v.6H6.4v-.8c0-1.3.4-2.1 1.4-2.7.7-.5 1-.8 1-1.5 0-.6-.4-1.1-1.1-1.1-.8 0-1.2.5-1.2 1.6H4.2zm2.1 6.7h2.4v2.5H6.3v-2.5zm6.5-6.7c0-2.1 1.5-3.6 3.6-3.6 2 0 3.4 1.2 3.4 3.1 0 1.2-.5 2-1.6 2.7-.7.5-1 .8-1 1.7v.6h-2.2v-.8c0-1.3.4-2.1 1.4-2.7.7-.5 1-.8 1-1.5 0-.6-.4-1.1-1.1-1.1-.8 0-1.2.5-1.2 1.6h-2.3zm2.1 6.7h2.4v2.5h-2.4v-2.5z"/></svg>`,
  },
};

export const CATEGORY_ORDER: MoveCategoryKey[] = [
  'brilliant',
  'great',
  'best',
  'excellent',
  'good',
  'book',
  'inaccuracy',
  'mistake',
  'miss',
  'blunder',
];

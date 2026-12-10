import type {
  BoardThemeMeta,
  CellIndex,
  DeskObjectMeta,
  RulesConfig,
  ShiftSpec,
} from './types';

export const BOARD_SIZE = 3;
export const CELL_COUNT = 9;

export const TURN_TIMER_SECONDS = 20;
export const SELECT_TIMER_SECONDS = 20;
export const DISCONNECT_GRACE_SECONDS = 15;
export const ROOM_CODE_LENGTH = 6;

export const WINNING_LINES: readonly (readonly [CellIndex, CellIndex, CellIndex])[] = [
  // Rows
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  // Columns
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  // Diagonals
  [0, 4, 8],
  [2, 4, 6],
] as const;

export const DEFAULT_RULES_CONFIG: RulesConfig = {
  adjacency: 'lines',
  maxPiecesPerPlayer: 3,
  maxTurns: 50,
  vanishingMarks: false,
  shiftingBoard: false,
  shiftInterval: 4,
  noWinOnPlacement: true,
};

export const SHIFT_SCHEDULE: readonly ShiftSpec[] = [
  { axis: 'row', index: 0, direction: 1 },
  { axis: 'col', index: 2, direction: 1 },
  { axis: 'row', index: 2, direction: -1 },
  { axis: 'col', index: 0, direction: -1 },
  { axis: 'row', index: 1, direction: 1 },
  { axis: 'col', index: 1, direction: 1 },
  { axis: 'row', index: 0, direction: -1 },
  { axis: 'col', index: 2, direction: -1 },
  { axis: 'row', index: 2, direction: 1 },
  { axis: 'col', index: 0, direction: 1 },
  { axis: 'row', index: 1, direction: -1 },
  { axis: 'col', index: 1, direction: -1 },
] as const;

export const DESK_OBJECTS: readonly DeskObjectMeta[] = [
  {
    id: 'eraser',
    name: 'Dusty Eraser',
    tagline: 'Skids across the wood with rubbery grit.',
    unlockWinsRequired: 0,
    motionStyle: 'skid',
    accentColor: '#e05a5a',
  },
  {
    id: 'pen_cap',
    name: 'Chewed Pen Cap',
    tagline: 'Snaps down with a crisp plastic click.',
    unlockWinsRequired: 0,
    motionStyle: 'click',
    accentColor: '#3b82f6',
  },
  {
    id: 'sharpener',
    name: 'Brass Sharpener',
    tagline: 'Heavy metallic slide with a sharp edge.',
    unlockWinsRequired: 0,
    motionStyle: 'slide',
    accentColor: '#d97706',
  },
  {
    id: 'marble',
    name: 'Cat-Eye Marble',
    tagline: 'Rolls smoothly into open territory.',
    unlockWinsRequired: 0,
    motionStyle: 'roll',
    accentColor: '#14b8a6',
  },
  {
    id: 'coin',
    name: 'Lucky Five-Coin',
    tagline: 'Spins to a metallic clink on impact.',
    unlockWinsRequired: 1,
    motionStyle: 'spin',
    accentColor: '#eab308',
  },
  {
    id: 'chalk',
    name: 'Chalk Stub',
    tagline: 'Leaves a faint dusty trail behind.',
    unlockWinsRequired: 2,
    motionStyle: 'scrape',
    accentColor: '#f4f4f5',
  },
  {
    id: 'bottle_cap',
    name: 'Crimped Cap',
    tagline: 'Clacks loudly against the tabletop.',
    unlockWinsRequired: 3,
    motionStyle: 'clack',
    accentColor: '#ef4444',
  },
  {
    id: 'paper_ball',
    name: 'Crumpled Note',
    tagline: 'Hops lightly from desk corner to corner.',
    unlockWinsRequired: 5,
    motionStyle: 'bounce',
    accentColor: '#fde68a',
  },
] as const;

export const BOARD_THEMES: readonly BoardThemeMeta[] = [
  {
    id: 'school_desk',
    name: 'School Desk',
    subtitle: 'Scratched oak, carved initials & ink stains',
    previewColor: '#7c5333',
  },
  {
    id: 'notebook_page',
    name: 'Notebook Page',
    subtitle: 'Blue ruled margins & red ink grid',
    previewColor: '#f3efe2',
  },
  {
    id: 'blackboard',
    name: 'Blackboard',
    subtitle: 'Slate dust & hand-drawn chalk lines',
    previewColor: '#1d2d27',
  },
  {
    id: 'back_bench',
    name: 'Back Bench',
    subtitle: 'Marker tags & compass scratches',
    previewColor: '#4b3b30',
  },
  {
    id: 'sand',
    name: 'Playground Sand',
    subtitle: 'Sunlit grains & stick-drawn grooves',
    previewColor: '#d6b47c',
  },
] as const;

export const LOADING_QUIPS: readonly string[] = [
  'Varnishing the desk...',
  'Checking under the bench...',
  'Dusting off the blackboard...',
  'Stealing a spare eraser...',
  'Sharpening the compass...',
  'Drawing the grid with a ruler...',
] as const;

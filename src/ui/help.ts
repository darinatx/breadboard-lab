/** Help panel content per detected input (REQ-BB-019, REQ-INT-017, REQ-UI-005). Pure. */
import type { DetectedInput } from '../interact/wheel.ts';

export interface HelpRow {
  action: string;
  gesture?: string;
  keys?: readonly string[];
}
export interface HelpSection {
  title: 'View' | 'Build' | 'Simulate';
  rows: HelpRow[];
}

export function helpSections(input: DetectedInput | null, mac: boolean): HelpSection[] {
  if (input === 'touch') {
    return [
      {
        title: 'View',
        rows: [
          { action: 'Zoom', gesture: 'Pinch' },
          { action: 'Move', gesture: 'Drag' },
          { action: 'See connections', gesture: 'Press and hold a hole' },
        ],
      },
      {
        title: 'Build',
        rows: [
          { action: 'Add a part', gesture: 'Tap it, then tap the board' },
          { action: 'Move a part', gesture: 'Drag it' },
          { action: 'More actions', gesture: 'Press and hold a part' },
          { action: 'Wire', gesture: 'Turn on Wire, drag hole to hole' },
        ],
      },
      {
        title: 'Simulate',
        rows: [
          { action: 'Run or stop', gesture: 'Run' },
          { action: 'Measure', gesture: 'Meter, then drag the probes' },
          { action: 'Watch over time', gesture: 'Meter, then Scope' },
          { action: 'Scope probes', gesture: 'Watch only: they draw no current' },
        ],
      },
    ];
  }
  const mod = mac ? '⌘' : 'Ctrl';
  return [
    {
      title: 'View',
      rows: [
        {
          action: 'Zoom',
          gesture: input === 'mouse' ? 'Scroll wheel' : 'Pinch or Ctrl/⌘ + scroll',
          keys: ['+', '−'],
        },
        {
          action: 'Move',
          gesture: input === 'mouse' ? 'Drag' : 'Two-finger scroll or drag',
          keys: ['←', '↑', '↓', '→'],
        },
        { action: 'Fit board', keys: ['0'] },
        { action: 'See connections', gesture: 'Point at a hole' },
      ],
    },
    {
      title: 'Build',
      rows: [
        { action: 'Add a part', gesture: 'Drag it from Parts' },
        { action: 'More actions', gesture: 'Right-click a part' },
        { action: 'Rotate', keys: ['R'] },
        { action: 'Flip', keys: ['F'] },
        { action: 'Delete', keys: ['Del'] },
        { action: 'Wire mode', keys: ['W'] },
        { action: 'Tidy wires', keys: ['T'] },
        { action: 'Undo', keys: [mod, 'Z'] },
        { action: 'Redo', keys: [mod, '⇧', 'Z'] },
        { action: 'Cancel', keys: ['Esc'] },
      ],
    },
    {
      title: 'Simulate',
      rows: [
        { action: 'Run or pause', keys: ['Space'] },
        { action: 'Step while paused', keys: ['.'] },
        { action: 'Meter on or off', keys: ['M'] },
        { action: 'Watch over time', gesture: 'Scope, then drag its probes' },
        { action: 'Scope probes', gesture: 'Watch only: they draw no current' },
        { action: 'Press a button', keys: ['P'] },
      ],
    },
  ];
}

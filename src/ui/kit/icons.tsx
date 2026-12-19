/** Toolbar and panel icons: one 20 × 20 stroke set (specs/ui-guidelines.md §3). Decorative only. */
import type { JSX } from 'preact';

const PATHS = {
  plus: 'M10 4v12M4 10h12',
  wire: 'M4.5 15.5c6 0 5-11 11-11M3 15.5h3M14 4.5h3',
  meter: 'M5.5 2.5h9v15h-9zM7.5 9a2.5 2.5 0 0 1 5 0M10 9l1.2-1.6M8 13.5h4',
  scope: 'M2.5 4.5h15v11h-15zM4.5 12.5c1.5 0 1.5-5 3-5s1.5 5 3 5 1.5-5 3-5 1.5 3 2 3',
  play: 'M7 5l8 5-8 5z',
  stop: 'M6 6h8v8H6z',
  pause: 'M7.5 5v10M12.5 5v10',
  pin: 'M7 3.5h6M8 3.5v5l-3 3h10l-3-3v-5M10 11.5v5.5',
  step: 'M5.5 5l7 5-7 5zM15 5v10',
  reset: 'M5 10a5 5 0 1 0 1.5-3.5M5 4v3h3',
  undo: 'M8 5L4 9l4 4M4 9h8a4 4 0 0 1 0 8h-2',
  redo: 'M12 5l4 4-4 4M16 9H8a4 4 0 0 0 0 8h2',
  help: 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM8 8a2 2 0 1 1 2.8 1.8c-.5.2-.8.6-.8 1.2v.5M10 14v0',
  settings:
    'M10 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM10 3v2M10 15v2M3 10h2M15 10h2M5 5l1.4 1.4M13.6 13.6L15 15M5 15l1.4-1.4M13.6 6.4L15 5',
  star: 'M10 2.8l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 8.1l5-.7z',
  'star-filled': 'M10 2.8l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 8.1l5-.7z',
  'check-circle': 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM6.5 10.2l2.4 2.4 4.6-5',
  circle: 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15z',
  lock: 'M5.5 9h9v8h-9zM7.5 9V6.5a2.5 2.5 0 0 1 5 0V9',
  hint: 'M7.5 14.5h5M8 17h4M10 2.5a5 5 0 0 0-3 9c.6.5 1 1.2 1 2h4c0-.8.4-1.5 1-2a5 5 0 0 0-3-9z',
  ghost: 'M5 17V9a5 5 0 0 1 10 0v8l-2-1.5-1.5 1.5-1.5-1.5L8.5 17 7 15.5zM8 9v0M12 9v0',
  back: 'M12 4l-6 6 6 6',
  info: 'M10 2.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM10 9v5M10 6v0',
  select:
    'M3.5 3.5h3M9 3.5h2M13.5 3.5h3v3M16.5 9v2M3.5 6.5v0M3.5 9v2M3.5 13.5v3h3M9 16.5h2M10 10l6.5 2.2-2.8 1.1 2.3 2.3-1.1 1.1-2.3-2.3-1.1 2.8z',
  bolt: 'M11 2.5L4.5 11h5L8.5 17.5 15.5 9h-5z',
  paste: 'M7 4.5H5v13h10v-13h-2M7.5 3h5v3h-5zM7.5 10h5M7.5 13h5',
  chevron: 'M6 8l4 4 4-4',
  more: 'M5 10v0M10 10v0M15 10v0',
  folder: 'M2.5 5.5h5l2 2h8v9h-15z',
  copy: 'M7.5 7.5h9v9h-9zM12.5 4.5v-1h-9v9h1',
  cut: 'M6 12.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM14 12.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM7.4 13L14.5 3M12.6 13L5.5 3',
  duplicate: 'M3.5 3.5h9v9h-9zM7.5 16.5h9v-9M8 5.5v5M5.5 8h5',
  inspect:
    'M8.5 3a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11zM12.5 12.5l4.5 4.5M6.5 8.5h4M6.5 6.5h4M6.5 10.5h2',
  trash: 'M3.5 5.5h13M8 5.5v-2h4v2M5.5 5.5l1 11h7l1-11M8.5 8.5v5M11.5 8.5v5',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon(props: { name: IconName }): JSX.Element {
  return (
    <svg class={`icon icon--${props.name}`} viewBox="0 0 20 20" aria-hidden="true">
      <path d={PATHS[props.name]} />
    </svg>
  );
}

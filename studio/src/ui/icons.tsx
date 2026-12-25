import type { ReactNode } from "react";

const icons: Record<string, ReactNode> = {
  home: (
    <>
      <path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z" />
    </>
  ),
  exit: (
    <>
      <path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5" />
      <path d="M14 8l4 4-4 4M8 12h10" />
    </>
  ),
  plus: (
    <>
      <path d="M12 5v14M5 12h14" />
    </>
  ),
  copy: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14" />
      <path d="M10 11v6M14 11v6" />
    </>
  ),
  folder: (
    <>
      <path d="M3 7h7l2-3h8a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z" />
      <path d="M3 8h18" />
    </>
  ),
  arrow: (
    <>
      <path d="M5 12h14m-5-5 5 5-5 5" />
    </>
  ),
  code: (
    <>
      <path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16" />
    </>
  ),
  layers: (
    <>
      <path d="m12 3 10 5-10 5L2 8Zm-9 10 9 5 9-5m-18 5 9 5 9-5" />
    </>
  ),
  board: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <path d="M3 9h18M9 9v12" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 8a2.5 2.5 0 1 1 4.2 1.8c-1.2.7-1.7 1.2-1.7 2.7m0 3.5h.01" />
    </>
  ),
  chevron: <path d="m9 5 7 7-7 7" />,
  check: <path d="m5 12 4 4L19 6" />,
  close: <path d="m6 6 12 12M6 18 18 6" />,
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 4 4" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10" width="14" height="11" rx="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3" />
    </>
  ),
  desktop: (
    <>
      <rect x="2" y="3" width="20" height="14" rx="2" />
      <path d="M8 22h8m-4-5v5" />
    </>
  ),
  undo: (
    <>
      <path d="M4 4v6h6M4 10a8 8 0 1 1 0 7" />
    </>
  ),
  redo: (
    <>
      <path d="M20 4v6h-6M20 10a8 8 0 1 0 0 7" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 4v6h-6M4 20v-6h6M4 9a8 8 0 0 1 13-5l3 6M4 14l3 6a8 8 0 0 0 13-5" />
    </>
  ),
  file: (
    <>
      <path d="M13 2H5a1 1 0 0 0-1 1v18a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9Z" />
      <path d="M13 2v7h7m-12 4h8m-8 4h6" />
    </>
  ),
  play: <path d="m8 4 13 8-13 8Z" />,
  stop: <rect x="5" y="5" width="14" height="14" rx="2" />,
  assets: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="8" cy="8" r="1.5" />
      <path d="m3 17 6-6 5 5 3-3 4 4" />
    </>
  ),
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <ellipse cx="12" cy="12" rx="4" ry="9" />
      <path d="M3 12h18" />
    </>
  ),
  container: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <rect x="7" y="8" width="10" height="8" rx="1" />
    </>
  ),
  "button-control": (
    <>
      <rect x="3" y="6" width="18" height="12" rx="3" />
      <path d="M8 12h8" />
    </>
  ),
  paragraph: (
    <>
      <path d="M15 4H9a4 4 0 0 0 0 8h3" />
      <path d="M12 4v16M16 4v16" />
    </>
  ),
  heading: (
    <>
      <path d="M4 5v14M14 5v14M4 12h10" />
      <path d="m17 10 2-2v11M17 19h4" />
    </>
  ),
  section: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 9h18M8 9v11" />
    </>
  ),
  "text-input": (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M8 9v6M11 9v6M8 12h3" />
    </>
  ),
  "text-area": (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 9h10M7 13h6M18 17l-3 0M18 17v-3" />
    </>
  ),
  label: (
    <>
      <path d="M4 6v5l9 9 7-7-9-9H6a2 2 0 0 0-2 2Z" />
      <path d="M8.500 8.500h.01" />
    </>
  ),
  link: <path d="M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-5.700-5.700l-1.500 1.500M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 5.700 5.700l1.500-1.500" />,
  checkbox: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M7 3v4M17 3v4M3 10h18M7 14h.01M12 14h.01M17 14h.01M7 18h.01M12 18h.01" />
    </>
  ),
  combo: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M16 6v12m-3-7 3 3 3-3" />
    </>
  ),
  table: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 9h18M3 14h18M9 4v16M15 4v16" />
    </>
  ),
  form: (
    <>
      <path d="M5 6h4M5 12h4M5 18h4" />
      <rect x="11" y="4" width="8" height="4" rx="1" />
      <rect x="11" y="10" width="8" height="4" rx="1" />
      <rect x="11" y="16" width="8" height="4" rx="1" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3 2.8 20h18.4Z" />
      <path d="M12 9v5m0 3h.01" />
    </>
  ),
  "align-left": (
    <>
      <path d="M4 3v18M8 6h11M8 10h7M8 14h11M8 18h6" />
    </>
  ),
  "align-right": (
    <>
      <path d="M20 3v18M5 6h11M9 10h7M5 14h11M10 18h6" />
    </>
  ),
  "align-top": (
    <>
      <path d="M3 4h18M6 8v11M10 8v7M14 8v11M18 8v6" />
    </>
  ),
  "distribute-x": <path d="M4 3v18M20 3v18M9 7h6v10H9Z" />,
  "distribute-y": <path d="M3 4h18M3 20h18M7 9h10v6H7Z" />,
  "align-bottom": (
    <>
      <path d="M3 20h18M6 5v11M10 9v7M14 5v11M18 10v6" />
    </>
  ),
  "align-center": (
    <>
      <path d="M12 3v18M6 7h12M8 12h8M5 17h14" />
    </>
  ),
  "align-middle": (
    <>
      <path d="M3 12h18M7 6v12M12 8v8M17 5v14" />
    </>
  ),
  "text-left": <path d="M4 5h16M4 10h10M4 15h16M4 20h8" />,
  "text-center": <path d="M4 5h16M7 10h10M4 15h16M8 20h8" />,
  "text-right": <path d="M4 5h16M10 10h10M4 15h16M12 20h8" />,
  "text-justify": <path d="M4 5h16M4 10h16M4 15h16M4 20h16" />,
  bullets: <path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />,
  numbers: <path d="M10 6h10M10 12h10M10 18h10M4 4.5 5.5 4v5M4 15h2.5L4 19h3" />,
  position: (
    <>
      <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />
    </>
  ),
  pencil: <path d="m4 20 1-4L16 5l3 3L8 19ZM14 7l3 3" />,
  duplicate: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="1" />
      <path d="M16 8V4H4v12h4" />
    </>
  ),
  shield: <path d="M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6Z" />,
  "eye-off": <path d="M4 4l16 16M9.5 5.4A9 9 0 0 1 12 5c5 0 8 4 9 7a13 13 0 0 1-2.4 3.7M6.4 7.4A13 13 0 0 0 3 12c1 3 4 7 9 7a9 9 0 0 0 4-1M10 10a3 3 0 0 0 4 4" />,
  "to-front": (
    <>
      <path d="M5 4h14M12 20V8M7.5 12.5 12 8l4.5 4.5" />
    </>
  ),
  forward: <path d="M12 20V6M7 11l5-5 5 5" />,
  backward: <path d="M12 4v14M7 13l5 5 5-5" />,
  "to-back": (
    <>
      <path d="M5 20h14M12 4v12M7.5 11.5 12 16l4.5-4.5" />
    </>
  ),
  "panel-left": (
    <>
      <rect x="3" y="4" width="18" height="16" rx="1" />
      <path d="M9 4v16" />
    </>
  ),
  "panel-right": (
    <>
      <rect x="3" y="4" width="18" height="16" rx="1" />
      <path d="M15 4v16" />
    </>
  ),
  data: (
    <>
      <ellipse cx="12" cy="6" rx="7" ry="3" />
      <path d="M5 6v12c0 1.7 3 3 7 3s7-1.3 7-3V6M5 12c0 1.7 3 3 7 3s7-1.3 7-3" />
    </>
  ),
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="2.6" />,
  "nudge-left": <path d="M20 12H5M11 6l-6 6 6 6" />,
  "nudge-right": <path d="M4 12h15M13 6l6 6-6 6" />,
  "nudge-up": <path d="M12 20V5M6 11l6-6 6 6" />,
  "nudge-down": <path d="M12 4v15M6 13l6 6 6-6" />,
  add: <path d="M12 5v14M5 12h14" />,
  box: <rect x="4" y="5" width="16" height="14" rx="1" />,
  line: <path d="M4 12h16" />,
  text: <path d="M5 6V4h14v2M12 4v16M9 20h6" />,
  cursor: <path d="M6 3v16l4.2-4 2.6 6 2.6-1.1-2.6-5.9H18.500Z" />,
  hand: <path d="M8 13V6.500a1.500 1.500 0 0 1 3 0V11M11 11V4.500a1.500 1.500 0 0 1 3 0V11M14 11V6.500a1.500 1.500 0 0 1 3 0V14c0 4-2 7-5.500 7-3 0-4.500-1.500-6-4l-2-3.500c-.7-1.300 1.200-2.500 2.200-1.300L8 14.500" />,
  eyedropper: <path d="m4 20 1-4 8-8 3 3-8 8ZM12 7l5 5M14.500 9.500l3.800-3.800a1.900 1.900 0 0 0-2.700-2.700L11.800 6.800" />,
  barcode: <path d="M4 5v14M7 5v14M11 5v14M13 5v14M17 5v14M20 5v14" />,
};

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {icons[name] || icons.code}
    </svg>
  );
}

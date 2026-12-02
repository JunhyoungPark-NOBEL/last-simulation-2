import type { ReactNode } from 'react';

/** 화면에 쓰는 선 아이콘 묶음. 24×24 격자, 색은 글자색을 따른다. */
const PATHS = {
  play: <path d="M8 5.2v13.6l11.2-6.800z" fill="currentColor" stroke="none" />,
  pause: (
    <>
      <rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none" />
      <rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  rewind: (
    <>
      <path d="M4.500 12a7.500 7.500 0 1 0 2.400-5.500" />
      <path d="M4.200 4.800v4.400h4.400" />
    </>
  ),
  graph: (
    <>
      <circle cx="5.500" cy="12" r="2.300" />
      <circle cx="18" cy="6" r="2.300" />
      <circle cx="18" cy="18" r="2.300" />
      <path d="M7.600 11l8.300-4M7.600 13l8.300 4" />
    </>
  ),
  shield: <path d="M12 3.500l7 2.600v5.400c0 4.300-2.900 7.500-7 9-4.100-1.500-7-4.700-7-9V6.100z" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="8.500" />
      <path d="M3.500 12h17M12 3.500c2.500 2.400 3.700 5.200 3.700 8.500s-1.200 6.100-3.700 8.500c-2.500-2.400-3.700-5.200-3.700-8.500s1.200-6.100 3.700-8.500z" />
    </>
  ),
  pillars: <path d="M4 20h16M4.500 9h15L12 4zM7 9v11M12 9v11M17 9v11" />,
  refuge: <path d="M3.500 19.500h17M6 19.500v-6.500a6 6 0 0 1 12 0v6.500M10.200 19.500v-4.500h3.600v4.500" />,
  log: <path d="M5 6h14M5 11h14M5 16h9" />,
  flag: <path d="M6 21V4M6 5h11.500l-2.700 4 2.700 4H6" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  help: (
    <>
      <circle cx="12" cy="12" r="8.500" />
      <path d="M9.600 9.600a2.500 2.500 0 1 1 3.600 2.200c-.800.400-1.200 1-1.200 1.900M12 16.700v.2" />
    </>
  ),
  home: <path d="M4 11.500L12 4.500l8 7M6.500 10v9.500h11V10" />,
  check: <path d="M5 12.500l4.500 4.500L19 7.500" />,
  chevron: <path d="M9 6l6 6-6 6" />,
  settings: (
    <>
      <path d="M4 7h8.500M17.500 7H20M4 12h2.500M11.500 12H20M4 17h10.500M19.500 17h.5" />
      <circle cx="15" cy="7" r="2.300" />
      <circle cx="9" cy="12" r="2.300" />
      <circle cx="17" cy="17" r="2.300" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="3.800" />
      <path d="M12 3.200v2.200M12 18.600v2.200M3.200 12h2.200M18.600 12h2.200M5.800 5.800l1.500 1.500M16.700 16.700l1.500 1.500M5.800 18.200l1.500-1.500M16.700 7.300l1.500-1.500" />
    </>
  ),
  moon: <path d="M19.500 14.300A8 8 0 0 1 9.700 4.500a8 8 0 1 0 9.800 9.800z" />,
  flask: <path d="M9.500 3.500h5M10.500 3.500v5.200L5.600 17.600a1.600 1.600 0 0 0 1.400 2.400h10a1.600 1.600 0 0 0 1.400-2.400L13.500 8.700V3.500M8.200 14.500h7.600" />,
  people: (
    <>
      <circle cx="9" cy="8.500" r="3" />
      <path d="M3.500 19.500c0-3 2.500-5 5.500-5s5.500 2 5.500 5" />
      <circle cx="16.800" cy="9.300" r="2.300" />
      <path d="M16.200 14.600c2.500 0 4.300 1.700 4.300 4.400" />
    </>
  ),
  alert: <path d="M12 4.500l8.500 14.500h-17zM12 10v4.200M12 16.900v.2" />,
  lock: (
    <>
      <rect x="5.500" y="10.500" width="13" height="9" rx="2" />
      <path d="M8.500 10.500V8a3.500 3.500 0 0 1 7 0v2.500" />
    </>
  ),
  chart: <path d="M4 19.500h16M6.500 15.500l4-5 3.500 3 4.500-7" />,
  skull: (
    <>
      <path d="M6 14.500a7 7 0 1 1 12 0v2.500h-3v2.500H9V17H6z" />
      <path d="M9.300 11.500v.2M14.700 11.500v.2" />
    </>
  ),
  music: (
    <>
      <path d="M9 17.500V6l10-2v11.500" />
      <circle cx="6.800" cy="17.500" r="2.300" />
      <circle cx="16.800" cy="15.500" r="2.300" />
    </>
  ),
  sound: (
    <>
      <path d="M4.500 9.500h3l4.500-4v13l-4.500-4h-3z" />
      <path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11" />
    </>
  ),
  voice: (
    <>
      <path d="M5 6.500a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-6l-4 3.500v-3.500H7a2 2 0 0 1-2-2z" />
      <path d="M9 9.500v1.500M12 8.500v3.500M15 9.500v1.500" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {PATHS[name]}
    </svg>
  );
}

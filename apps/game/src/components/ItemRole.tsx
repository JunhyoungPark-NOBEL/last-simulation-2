import type { ReactElement } from 'react';
import { GEAR_DEF, SLOT, isLeader, isScientist } from '@lr/meta';
import type { SlotId } from '@lr/meta';

export type ItemRole = SlotId | 'scientist' | 'leader';
export const ITEM_ROLES: ItemRole[] = ['respond', 'detect', 'block', 'recover', 'comm', 'command', 'scientist', 'leader'];

export function itemRole(id?: string | null): ItemRole | undefined {
  if (!id) return;
  if (Object.prototype.hasOwnProperty.call(GEAR_DEF, id)) return GEAR_DEF[id].slot;
  if (isScientist(id)) return 'scientist';
  if (isLeader(id)) return 'leader';
}

export function roleName(role: ItemRole): string {
  if (role === 'scientist') return '과학자';
  if (role === 'leader') return '지도자';
  return SLOT[role].name;
}

// One silhouette per role. The dark enamel and light rim stay legible on
// both inventory themes, independently of the item's rarity colour.
const SYMBOL: Record<ItemRole, [string, ReactElement]> = {
  respond: ['#ffc784', <><circle cx="10" cy="10" r="4"/><path d="M10 3v4m0 6v4M3 10h4m6 0h4"/></>],
  detect: ['#a4f7e8', <><path d="M2.5 10q7.5-10 15 0-7.5 10-15 0Z"/><circle cx="10" cy="10" r="2.2" fill="currentColor" stroke="none"/></>],
  block: ['#ffda7c', <><path d="M4 15V8h2v7ZM5 7h12v4H5Z" fill="currentColor" strokeWidth="1"/><path d="m9 7-2 4m7-4-2 4" stroke="#142332" strokeWidth="1.8"/></>],
  recover: ['#b1f0cb', <path d="M8 3.5h4V8h4.5v4H12v4.5H8V12H3.5V8H8Z" fill="currentColor" stroke="none"/>],
  comm: ['#abd8ff', <><path d="M5.8 6.5a6 6 0 0 0 0 7m8.4-7a6 6 0 0 1 0 7M10 10v6"/><circle cx="10" cy="8.7" r="2.2" fill="currentColor" stroke="none"/></>],
  command: ['#f9dc99', <path d="M5.5 16V4m0 1 4-1 3 1.5 3.5-.8v6l-3.5.8L9.5 10l-4 1" fill="currentColor"/>],
  scientist: ['#b4edeb', <><path d="M7.2 4h5.6M8.5 4v5l-4 6q-.5 1.3 1.3 1.3h8.4q1.8 0 1.3-1.3l-4-6V4"/><path d="M7 13h6l1.5 2.5h-9Z" fill="currentColor" stroke="none"/></>],
  leader: ['#ffdd89', <><path d="m3.3 6.5 4 2.5L10 4l2.7 5 4-2.5-1.5 7h-10Z" fill="currentColor" strokeWidth="1"/><path d="M6 16h8"/></>],
};

export function RoleStamp({role, transform}: { role: ItemRole; transform?: string }) {
  const [ink, glyph] = SYMBOL[role];
  return <g aria-hidden="true" data-item-role={role} transform={transform}>
    <rect x=".7" y=".7" width="18.6" height="18.6" rx="5.5" fill="#192a39" stroke="#a6b6bc" strokeWidth="1.35"/>
    <g color={ink} stroke="currentColor" fill="none" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{glyph}</g>
  </g>;
}

export function RoleMark({role, size = 18}: { role: ItemRole; size?: number }) {
  return <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 20 20"><RoleStamp role={role}/></svg>;
}

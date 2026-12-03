import { createContext } from 'react';

export const SHOP_SECTIONS = { packs: '패키지', funds: '기금', tickets: '보급권', materials: '강화 재료' } as const;
export type ShopSection = keyof typeof SHOP_SECTIONS;
export const OpenShop = createContext<(section?: ShopSection, product?: string, presentation?: 'page' | 'dialog') => void>(() => {});

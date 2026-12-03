import { afterEach, describe, expect, it } from 'vitest';
import messages from './catalog.json';
import { deviceLocale, getLocale, setLocale, t } from './locale';
import { renderProps } from './renderProps';

describe('offline game languages', () => {
  const initial = getLocale();
  afterEach(() => setLocale(initial));

  it('uses the first supported device language, including regional variants', () => {
    expect(deviceLocale(['pt-BR', 'es-MX', 'en'])).toBe('es');
    expect(deviceLocale(['ko_KR'])).toBe('ko');
    expect(deviceLocale(['fr-CA', 'ja-JP'])).toBe('ja');
    for (const language of ['zh', 'zh-CN', 'zh-TW', 'zh-Hant-HK']) {
      expect(deviceLocale([language])).toBe('zh-Hans');
    }
    expect(deviceLocale(['de-DE'])).toBe('en');
  });

  it('keeps names, amounts and their positions intact in either translation', () => {
    expect(t('3초 붙잡기, 한 번에 2개까지', 'en')).toBe('Holds up to 2 threats for 3s');
    expect(t('3초 붙잡기, 한 번에 2개까지', 'es')).toBe('Retiene hasta 2 amenazas durante 3 s');
    expect(t('이번 목표는 ‘대재앙’이에요', 'en')).toBe('Goal: Catastrophe');
    expect(t('이번 목표는 ‘대재앙’이에요', 'es')).toBe('Objetivo: Catástrofe');
    expect(t('예산 5', 'ko')).toBe('예산 5');
  });

  it('handles Korean particles without inventing words or dropping a currency shortfall', () => {
    expect(t('를', 'es')).toBe('');
    expect(t('는', 'en')).toBe('');
    expect(t('기금이 200 모자랍니다.', 'en')).toBe('You need 200 more Funds.');
    expect(t('기금이 200 모자랍니다.', 'es')).toBe('Te faltan 200 fondos.');
    expect(t('미등록용어를', 'en')).toBe('미등록용어를');
  });

  it('localizes purchases and region names in Chinese and Japanese observations', () => {
    expect(t('기금이 200 모자랍니다.', 'zh-Hans')).toBe('还差 200 基金。');
    expect(t('기금이 200 모자랍니다.', 'ja')).toBe('基金があと200足りません。');
    expect(t('남아시아 오경보', 'zh-Hans')).toBe('南亚误报');
    expect(t('남아시아 오경보', 'ja')).toBe('南アジアで誤警報');
    expect(t('남아시아 오경보', 'en')).toBe('False alarm in South Asia');
  });

  it('translates assembled text and accessibility labels while preserving element identity and game IDs', () => {
    const sibling = { type: 'button' };
    const props = { 'aria-label': '예산 10', 'data-id': '예산', children: ['예산 ', 10, sibling] };
    setLocale('es');
    const output = renderProps('span', props) as typeof props;
    expect(output['aria-label']).toBe('Presupuesto: 10');
    expect(output['data-id']).toBe('예산');
    expect(output.children).toEqual(['Presupuesto: 10', null, sibling]);
    expect(output.children[2]).toBe(sibling);
    expect(renderProps(() => null, props)).toBe(props);
    expect(renderProps('option', { translate: 'no', children: '한국어' })).toEqual({ translate: 'no', children: '한국어' });
  });

  it('ships all four translations with every substitution present in each offline message', () => {
    const slots = (s: string) => [...new Set(s.match(/\{(?:\d+|region|pillar|from|to)\}/g) ?? [])].sort();
    const incomplete = Object.entries(messages).filter(([source, pair]) =>
      pair.length !== 4 || pair.some(value =>
        !value.trim() || /[가-힣]/.test(value) || slots(value).join() !== slots(source).join()));
    expect(incomplete.map(([source]) => source).slice(0, 12), `${incomplete.length} incomplete messages`).toEqual([]);
  });
});

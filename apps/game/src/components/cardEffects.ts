import { T, computeTraits } from '@lr/sim-core';
import type { Content, NodeDef, World } from '@lr/sim-core';
import { effectLines } from '@lr/content';

const change = (before: number, after: number) => Math.round(100 * (after / before - 1));

/** 선택한 카드의 규칙만 읽는다. 시간이 흐른 뒤의 사건이나 승률은 예측하지 않는다. */
export function cardEffects(world: World, content: Content, node: NodeDef): string[] {
  if (node.isOrigin) return ['판을 시작할 때 정해지는 카드예요. 통찰을 쓰지 않아요.', node.causal];
  if (node.researchStep === 'piece') return ['다른 무늬 조각 하나와 짝을 맞추면 변이 카드를 열 수 있어요.'];
  const isResearchBonus = node.effects.length > 0 && node.effects.every(e => e.trait === 'costMult' || e.trait === 'studyBonus');
  if (isResearchBonus) {
    const bonuses = node.effects.map(e => e.trait === 'studyBonus'
      ? `${T.insight.trickleEvery}일마다 통찰을 ${e.value}점 더 받아요.`
      : `이후 카드에 드는 통찰이 ${Math.round((1 - e.value) * 100)}% 줄어요.`);
    if (node.researchStep === 'source') bonuses.unshift('빛·박자·고리 조각이 열려요.');
    return bonuses;
  }

  const lines = effectLines(content, node.id);
  const [first] = node.effects;
  const owned = world.owned.includes(node.id);
  if (world.ai) {
    const traits = world.ai.traits;
    const growth = node.effects.find(e => e.trait === 'growth')?.value ?? 0;
    const compute = node.effects.find(e => e.trait === 'compute')?.value ?? 0;
    if (growth || compute) {
      const g = traits.growth - (owned ? growth : 0);
      const c = traits.compute - (owned ? compute : 0);
      lines[0] = `AI 역량의 성장 속도가 ${change(g * c, (g + growth) * (c + compute))}% 빨라져요.`;
    }
    if (first?.trait === 'useful') {
      const base = traits.useful - (owned ? first.value : 0);
      lines[0] = `같은 조건에서 AI 의존도가 ${change(base, base + first.value)}% 더 빠르게 올라요.`;
    }
    if (first?.trait === 'charm') lines[0] = `AI 신뢰도가 향하는 값이 약 ${Math.round(12 * first.value)}~${Math.round(28.8 * first.value)}점 올라요. AI 의존도가 높을수록 차이가 커요.`;
  }
  if (world.war && (first?.trait === 'race' || first?.trait === 'auto')) {
    const race = node.effects.find(e => e.trait === 'race')?.value ?? 0;
    const auto = node.effects.find(e => e.trait === 'auto')?.value ?? 0;
    const r = world.war.traits.race - (owned ? race : 0);
    const a = world.war.traits.auto - (owned ? auto : 0);
    const faster = change(r * (1 + 1.5 * a), (r + race) * (1 + 1.5 * (a + auto)));
    const result = [`군 AI 의존도가 오르는 속도가 ${faster}% 빨라져요.`];
    if (auto) result.push(`자동 반응이 위기 막대를 채우는 속도도 ${change(1 + a, 1 + a + auto)}% 빨라져요.`);
    if (race) result.push(`두 진영 사이의 기본 긴장이 ${change(.55 + .45 * r, .55 + .45 * (r + race))}% 높아져요.`);
    return [...result, ...lines.filter(line => !line.startsWith('군 AI 의존도가 느는 속도'))];
  }
  if (first?.trait === 'beta' && world.cfg.family === 'bio') {
    const origin = computeTraits(content, world.cfg.originId, [world.cfg.originId]).beta;
    if (origin > 0) {
      const before = world.traits.beta - (owned ? first.value : 0);
      lines[0] = `전파력 ${(before / origin).toFixed(2)}배 → ${((before + first.value) / origin).toFixed(2)}배`;
    }
  }
  if (first?.trait === 'ifrMult' && first.op === 'mul') {
    const before = 100 * world.traits.ifr * world.traits.ifrMult / (owned ? first.value : 1);
    lines[0] = `기본 치명률 ${+before.toFixed(2)}% → ${+(before * first.value).toFixed(2)}%`;
  }
  return lines.length ? lines : [node.causal];
}

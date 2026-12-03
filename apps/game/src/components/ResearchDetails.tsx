import { nodeCost, T } from '@lr/sim-core';
import type { NodeDef, World } from '@lr/sim-core';
import { t } from '../i18n/locale';

function percentage(factor: number) {
  return Math.round((1 - factor) * 100);
}

export function researchReceipt(world: World, node: NodeDef, nodes: NodeDef[], previousPrices: number[]) {
  const lines: string[] = [];
  for (const effect of node.effects) {
    if (effect.trait === 'costMult') {
      lines.push(`이후 설계 비용 ${percentage(effect.value)}% 할인`);
      const i = nodes.findIndex((other, index) => !other.isOrigin && !world.owned.includes(other.id) &&
        !other.excludes?.some(id => world.owned.includes(id)) && previousPrices[index] > nodeCost(world, other));
      if (i >= 0) lines.push(`${t(nodes[i].name)} ${previousPrices[i]} → ${nodeCost(world, nodes[i])}`);
    } else if (effect.trait === 'studyBonus') {
      const days = T.insight.trickleEvery - world.tick % T.insight.trickleEvery;
      lines.push(`다음 지급까지 ${days}일 · 연구 수입 +${world.traits.studyBonus}`);
    }
  }
  return lines;
}

export function ResearchDetails({ node, nodes, owned, select }: {
  node: NodeDef; nodes: NodeDef[]; owned: string[]; select: (id: string) => void;
}) {
  if (node.researchStep !== 'piece') return null;
  const variants = nodes.filter(n => n.researchStep === 'variant');
  const complete = variants.some(n => owned.includes(n.id));
  if (complete) return <p className="research-rule">이번 판의 변이를 이미 완성했어요.</p>;
  return <div className="research-options">
    <strong>이번 판에 완성할 수 있는 변이는 하나예요.</strong>
    {variants.filter(v => v.requires?.includes(node.id)).map(v => <button key={v.id} onClick={() => select(v.id)}>
      <span><b>{v.name}</b><small>{v.requires?.map(id => t(nodes.find(n => n.id === id)?.name ?? id)).join(' + ')}</small></span>
      <span className="research-payoff">{v.effects.map(e => t(e.trait === 'costMult'
        ? `설계 ${percentage(e.value)}% 할인` : `${T.insight.trickleEvery}일마다 추가 통찰 +${e.value}`)).join(' · ')}</span>
    </button>)}
  </div>;
}

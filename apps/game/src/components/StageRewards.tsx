import type { ReactNode } from 'react';
import { STAGE_CARDS } from '@lr/defense';
import { designRewardPreview, PREP_RESEARCH } from '@lr/meta';
import type { PrepId, StageDef } from '@lr/sim-core';
import { stageCardGrade } from '../codex';
import { t } from '../i18n/locale';
import { getMeta } from '../metaStore';
import { Glyph } from './Glyphs';
import { Icon } from './Icons';
import { ShopGoodsArt } from './ShopGoodsArt';
import { VulnerabilityArt } from './VulnerabilityArt';

export function RewardTile({ art, name, amount, kind, condition }: {
  art: ReactNode; name: string; amount: string; kind: string; condition?: string;
}) {
  const label = `${t(name)} · ${t(amount)}`;
  return <li className={`stage-prize prize-${kind}`} title={condition ? `${t(condition)} · ${label}` : label}>
    <div className="stage-prize-face" role="img" aria-label={label}>
      <div className="stage-prize-icon" aria-hidden="true">{art}</div>
      <b aria-hidden="true">{amount}</b>
    </div>
    {kind === 'card' && <span aria-hidden="true">{name}</span>}
  </li>;
}

export function StageRewards({ stage, prep }: { stage: StageDef; prep: PrepId }) {
  const reward = designRewardPreview(getMeta(), stage.id, prep);
  const card = STAGE_CARDS[stage.id];
  const grade = PREP_RESEARCH[prep].knowledgeLevel;
  const earnsCard = stageCardGrade(stage.id) < grade;
  const first = earnsCard || reward.fund > 0 || reward.tickets > 0 || reward.notes > 0;
  return <section className="stage-loot" aria-label="클리어 보상">
    <header><h4>{first ? '첫 클리어 보상' : '승리 보상'}</h4>
      {first && reward.bonusXp > 0 && <small>+{reward.bonusXp} XP</small>}
    </header>
    <ul>
      {earnsCard && <RewardTile kind="card" name={card.title} amount={`${grade}등급`}
        art={<VulnerabilityArt family={stage.family} category={card.category}/>} />}
      {reward.fund > 0 && <RewardTile kind="fund" name="기금" amount={`×${reward.fund}`} art={<Glyph name="token" size={38}/>} />}
      {reward.tickets > 0 && <RewardTile kind="ticket" name="보급권" amount={`×${reward.tickets}`} art={<ShopGoodsArt id="ticket"/>} />}
      {(!first || reward.notes > 0) && <RewardTile kind="notes" name="연구 노트" art={<ShopGoodsArt id="notes"/>}
        amount={first ? `×${reward.notes}` : `${reward.runNotes[0]}–${reward.runNotes[1]}`}/>}
      {!first && reward.winXp > 0 && <RewardTile kind="xp" name="플레이어 경험치" art={<Icon name="star" size={28}/>}
        amount={reward.canEarnMoreXp ? `${reward.winXp}+` : String(reward.winXp)} />}
    </ul>
  </section>;
}

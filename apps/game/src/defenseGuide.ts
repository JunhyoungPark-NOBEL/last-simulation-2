import { ENEMIES, ENEMY_NAME, FACILITY_NAME, MAP_REGIONS, josa } from '@lr/defense';
import type { LevelDef, ThreatFamily, WaveForecast } from '@lr/defense';

const families: ThreatFamily[] = ['bio', 'ai', 'war'];
const names = { bio: '역병', ai: '반역', war: '전쟁' };
const marks = { bio: '●', ai: '◆', war: '▶' };

export function forecastCue(forecast: WaveForecast | null): string {
  // 지도는 전체 웨이브 합계가 아닌 출발지별 수를 표식에 적는다.
  const source = forecast?.bySource[0];
  const group = source?.groups[0];
  if (!source || !group) return '';
  const region = MAP_REGIONS.find(r => r.id === source.source)?.name;
  if (!region) return '';
  const family = ENEMIES[group.kind].family;
  return `${region} 옆 ‘${marks[family]} ×${group.count}’ 표시를 보세요. 모양은 ${names[family]}, 숫자는 이 무리에 속한 적의 수예요.`;
}

function threatsIn(level: LevelDef): string {
  const here = families.filter(f => level.families.includes(f)).map(f => names[f]);
  return here.length === 2 ? josa(here[0], '과/와') + ' ' + here[1] : here.join('·');
}

export function defenseLesson(level: LevelDef) {
  const first = level.waves[0].g[0][0];
  const firstName = ENEMY_NAME[first];
  const traits = ENEMIES[first].traits;
  const facility = traits.includes('camo') ? 'detect' : 'respond';
  let firstDetail = '빈자리에 대응팀을 지으면 가까이 온 적을 자동으로 공격해요.';
  if (facility === 'detect') firstDetail = '첫 적이 숨어서 와요. 감시소를 짓고 그 옆에 대응팀을 두면, 숨어 있던 적을 공격할 수 있어요.';
  else if (traits.includes('split')) firstDetail = '이 적은 쓰러지면 둘로 나뉘어요. 작은 적도 대응팀의 사거리 안에 있어야 막을 수 있어요.';
  else if (traits.includes('gate')) firstDetail = '이 적은 기본 검문소를 그냥 지나쳐요. 길이 대응팀의 사거리 안에 들어오는 자리를 고르세요.';
  else if (traits.includes('jam')) firstDetail = '이 적은 가까운 시설을 잠시 멈춰요. 대응팀 두 곳이 같은 길을 볼 수 있으면 서로 도와요.';
  else if (traits.includes('regen')) firstDetail = '이 적은 한동안 맞지 않으면 체력을 되찾아요. 대응팀 둘의 사거리가 이어지면 계속 공격할 수 있어요.';
  else if (traits.includes('drain')) firstDetail = '이 적이 살아 있는 동안 예산이 줄어요. 들어오는 길에 대응팀을 두면 일찍 공격할 수 있어요.';
  else if (first === 'deepfake') firstDetail = '딥페이크는 빠르고 체력이 적어요. 들어오는 길에 대응팀을 두면 일찍 공격할 수 있어요.';
  return {
    firstName, facility, firstDetail, mix: threatsIn(level),
    buildCue: `${josa(firstName, '이/가')} 먼저 와요. 빈자리를 눌러 ${josa(FACILITY_NAME[facility], '을/를')} 지어요.`,
    waveCue: facility === 'detect' ? '감시소 곁에 대응팀도 지어야 적을 공격할 수 있어요. 준비되면 ▶를 눌러요.'
      : traits.includes('split') ? '▶를 눌러 첫 무리를 불러요. 이 적은 쓰러지면 작은 적 둘로 나뉘어요.'
      : '▶를 누르면 첫 무리가 와요. 길 위 화살표로 어느 쪽에서 오는지 보세요.',
  };
}

export function defenseGuidePages(level: LevelDef) {
  const lesson = defenseLesson(level);
  const mixed = level.family === 'mixed';
  const figures = level.chapter === 1 ? 'survive' : 'survive-c' + level.chapter;
  const caption = `${level.chapter}-01 플레이 예시`;
  const title = mixed ? josa(lesson.mix, '을/를') + ' 한 판에서 막아요' : `${level.chapter}장 ${lesson.mix} · 도시를 지켜요`;
  const pages = [{
    label: '목표', picture: figures + '-goal', caption,
    alt: `${caption}. 지도 위 신뢰 막대와 웨이브 횟수`,
    title, text: `적이 도시까지 오면 신뢰가 줄어요. ${level.waves.length}번째 웨이브가 끝날 때까지 신뢰가 남아 있으면 이겨요.`,
  }, {
    label: '첫 시설', picture: figures + '-build', caption,
    alt: `${caption}. 빈자리를 누르면 열리는 시설 선택 메뉴`,
    title: `처음 오는 적 · ${lesson.firstName}`, text: lesson.firstDetail,
  }];
  if (mixed) pages.push({
    label: '다음 무리', picture: 'survive-c4-forecast', caption: '예시 · 4-07 세 갈래의 세 번째 웨이브',
    alt: '4-07의 세 번째 무리 예고. 남부 아프리카 옆에 세모 5, 동그라미 10, 마름모 8이 표시돼 있어요.',
    title: '다음에는 어느 길로 올까요?',
    text: '동그라미는 역병, 마름모는 반역, 세모는 전쟁이에요. 옆 숫자는 다음에 올 적의 수예요. 화살표가 가리키는 길로 와요.',
  });
  pages.push({
    label: '시작', picture: figures + '-start', caption,
    alt: `${caption}. 방어 지도 오른쪽 아래 시작 버튼`,
    title: '준비됐으면 오른쪽 아래 ▶를 눌러요',
    text: mixed ? '4장에서는 수호자를 두 명까지 데려갈 수 있어요. 수호자 아래 이동 버튼을 누르고 맡길 권역을 고르면, 둘이 서로 다른 길을 지킬 수 있어요.'
      : '첫 무리가 출발해요. 싸우는 동안에도 빈자리에 시설을 더 지을 수 있어요.',
  });
  pages.push({
    label: '전투 레벨', picture: 'survive-field', caption: '1-01 플레이 예시',
    alt: '첫 전투 레벨업 때 전장이 멈추고 강화 카드 네 장이 열린 화면',
    title: '적을 막으면 어디를 더 강하게 할지 고를 수 있어요',
    text: '적을 쓰러뜨리면 전투 경험치가 차요. 막대가 다 차면 전장이 멈춰요. 카드 네 장 중 하나를 고르면 바로 적용돼요. 이번 판이 끝날 때까지만 쓰는 강화예요.',
  });
  return pages;
}

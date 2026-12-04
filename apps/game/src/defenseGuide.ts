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
  else if (traits.includes('gate')) firstDetail = '이 적은 검문을 피해 가요. 들어오는 길에 대응팀을 두세요. 식별 검문소가 있다면 처음부터 붙잡을 수도 있어요.';
  else if (traits.includes('jam')) firstDetail = '이 적은 가까운 시설을 잠시 멈춰요. 대응팀 두 곳이 같은 길을 볼 수 있으면 서로 도와요.';
  else if (traits.includes('regen')) firstDetail = '이 적은 한동안 맞지 않으면 체력을 되찾아요. 대응팀 둘의 사거리가 이어지면 계속 공격할 수 있어요.';
  else if (traits.includes('drain')) firstDetail = '이 적이 살아 있는 동안 예산이 줄어요. 들어오는 길에 대응팀을 두면 일찍 공격할 수 있어요.';
  else if (first === 'deepfake') firstDetail = '딥페이크는 빠르고 체력이 적어요. 들어오는 길에 대응팀을 두면 일찍 공격할 수 있어요.';
  return {
    firstName, facility, firstDetail, mix: threatsIn(level),
    buildCue: `${josa(firstName, '이/가')} 먼저 와요. 길가의 +를 눌러 ${josa(FACILITY_NAME[facility], '을/를')} 지어요.`,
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
    label: '첫 시설', picture: figures + '-build', caption: '짓기 → 길가의 + → 시설 선택',
    alt: `${caption}. 짓기를 누른 뒤 길가의 +에서 연 시설 메뉴`,
    title: `처음 오는 적 · ${lesson.firstName}`, text: lesson.firstDetail,
    detail: { label: '시설은 어떻게 고르나요?', text: '길가의 대응팀은 적을 공격하고, 감시소는 숨은 적을 찾아요. 길 위의 +를 누르면 그 길을 지날 적 수가 보여요. 검문소는 그 길만 막아요. 지은 검문소를 눌러 레벨을 올리거나 전투 중 검문 카드를 골라 보세요. 첫 강화 때 차단봉이 바리케이드로 바뀌고, 두 번째엔 콘크리트 문이 돼요.' },
  }];
  if (mixed) pages.push({
    label: '다음 무리', picture: 'survive-c4-forecast', caption: '예시 · 4-07 세 갈래의 세 번째 웨이브',
    alt: '4-07의 세 번째 무리 예고. 남부 아프리카 옆에 세모 5, 동그라미 10, 마름모 8이 표시돼 있어요.',
    title: '다음에는 어느 길로 올까요?',
    text: '동그라미는 역병, 마름모는 반역, 세모는 전쟁이에요. 옆 숫자는 다음에 올 적의 수예요. 화살표가 가리키는 길로 와요.',
  });
  pages.push({
    label: '수호자', picture: 'survive-skill', caption: '1-01 하단 조작 예시',
    alt: '전투 화면 아래의 수호자 기술 버튼과 바로 밑의 이동 화살표',
    title: '화살표는 이동, 둥근 버튼은 기술이에요',
    text: '화살표로 수호자를 적이 오는 길에 보내세요. 적이 가까워지면 둥근 버튼을 눌러 역학 조사를 써요. 조사받은 적은 잠시 더 큰 피해를 받아요. 버튼에 뜬 숫자는 다음 기술까지 남은 초예요.',
  }, {
    label: '취약점 카드', picture: 'survive-hand', caption: '1-01 하단 조작 예시',
    alt: '전투 화면 아래에 있는 자물쇠 모양의 봉쇄 카드',
    title: '적을 놓칠 것 같으면 봉쇄 카드를 눌러요',
    text: '자물쇠를 누르면 보이는 일반 적 하나가 10초 동안 멈춰요. 그동안 대응팀이 더 공격할 수 있어요. 봉쇄는 웨이브마다 한 번 쓸 수 있고, 검문소 할인은 장착하면 계속 적용돼요.',
  });
  pages.push({
    label: '시작', picture: figures + '-start', caption,
    alt: `${caption}. 방어 지도 오른쪽 아래 시작 버튼`,
    title: '준비됐으면 오른쪽 아래 ▶를 눌러요',
    text: mixed ? '4장에서는 수호자를 두 명까지 데려갈 수 있어요. 수호자 아래 이동 버튼을 누르고 맡길 권역을 고르면, 둘이 서로 다른 길을 지킬 수 있어요.'
      : '첫 무리가 출발해요. 전투 중에도 짓기를 누르면 시설을 더 지을 수 있어요.',
  });
  pages.push({
    label: '전투 레벨', picture: 'survive-field', caption: '1-01 플레이 예시',
    alt: '첫 전투 레벨업 때 전장이 멈추고 강화 카드 네 장이 열린 화면',
    title: '내 시설에 맞는 카드를 골라요',
    text: '적을 쓰러뜨려 전투 레벨이 오르면 카드 네 장이 떠요. 지금 쓰는 시설을 강화하거나 예산 같은 지원을 받을 수 있어요. 고른 효과는 이번 판이 끝날 때까지 이어져요.',
    detail: { label: '세 시설을 어떻게 같이 쓰나요?', text: '감시소가 숨은 적을 찾고 검문소가 길에서 붙잡아요. 그때 대응팀이 쓰러뜨리면 ‘협공’이 떠요. 검문 카드를 고르면 차단기가 적이 오는 쪽으로 전진해 더 일찍 막을 수 있어요.' },
  });
  return pages;
}

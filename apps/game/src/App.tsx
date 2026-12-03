import { useEffect } from 'react';
import { useLocale } from './i18n/locale';
import { playMusic, setIntensity } from './audio';
import { Tutorial } from './components/Tutorial';
import { DefenseScreen } from './screens/Defense';
import { Play } from './screens/Play';
import { Result } from './screens/Result';
import { Setup } from './screens/Setup';
import { ShopHost } from './screens/Shop';
import { S, useSession } from './session';

export function App() {
  useLocale();
  const version = useSession();

  // 화면에 맞는 곡. 판 안에서는 긴장도가 곡을 짙게 만든다
  const fam = S.world?.cfg.family ?? 'bio';
  useEffect(() => {
    playMusic(S.screen === 'play' ? fam : S.screen === 'defense' ? 'defense' : S.screen === 'result' ? 'off' : 'menu');
  }, [S.screen, fam]);
  useEffect(() => {
    const w = S.world;
    if (S.screen !== 'play' || !w) return;
    setIntensity(0.12 + (w.alert / 4) * 0.45 + ((w.phase - 1) / 3) * 0.43);
  }, [version]);

  return (
    <ShopHost>
      {S.screen === 'play' ? (
        <Play version={version} />
      ) : S.screen === 'result' ? (
        <Result />
      ) : S.screen === 'defense' ? (
        <DefenseScreen />
      ) : (
        <Setup />
      )}
      <Tutorial />
    </ShopHost>
  );
}

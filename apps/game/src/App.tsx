import { useEffect } from 'react';
import { playMusic, setIntensity } from './audio';
import { Tutorial } from './components/Tutorial';
import { EarthScreen } from './screens/Earth';
import { Play } from './screens/Play';
import { Result } from './screens/Result';
import { Setup } from './screens/Setup';
import { S, useSession } from './session';

export function App() {
  const version = useSession();

  // 화면에 맞는 곡. 판 안에서는 긴장도가 곡을 짙게 만든다
  useEffect(() => {
    playMusic(S.screen === 'play' ? 'bio' : S.screen === 'earth' ? 'defense' : S.screen === 'result' ? 'off' : 'menu');
  }, [S.screen]);
  useEffect(() => {
    const w = S.world;
    if (S.screen !== 'play' || !w) return;
    setIntensity(0.12 + (w.alert / 4) * 0.45 + ((w.phase - 1) / 3) * 0.43);
  }, [version]);

  return (
    <>
      {S.screen === 'play' ? (
        <Play version={version} />
      ) : S.screen === 'result' ? (
        <Result />
      ) : S.screen === 'earth' ? (
        <EarthScreen version={version} />
      ) : (
        <Setup />
      )}
      <Tutorial />
    </>
  );
}

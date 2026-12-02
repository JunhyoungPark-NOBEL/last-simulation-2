import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import * as audio from './audio';
import { initSettings } from './settings';
import './styles.css';

initSettings();
audio.installAudio();
audio.wireClickSounds();
// 개발용 손잡이: 콘솔에서 소리를 시험한다
if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__audio = audio;

// 설치형 웹앱: 한 번 연 뒤에는 오프라인에서도 열린다.
// 파일로 직접 연 경우(file:)와 Android 앱(파일이 이미 앱 안에 들어 있다)에서는 등록하지 않는다.
if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol.startsWith('http') && !('Capacitor' in window)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined);
  });
}

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

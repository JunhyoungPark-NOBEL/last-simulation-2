import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import * as audio from './audio';
import { installBackButton } from './backButton';
import { initSettings } from './settings';
import { syncDocumentLocale } from './i18n/locale';
import { startPayments } from './pay';
import './styles.css';
import './v2.css';
import './meta.css';
import './art.css';
import './home.css';
import './defense.css';
import './shop.css';

initSettings();
syncDocumentLocale();
startPayments();
audio.installAudio();
audio.wireClickSounds();
// Android 앱과 홈 화면에 설치한 웹 앱: 뒤로 가기로 창을 닫고 한 단계씩 물러난다 (브라우저 탭에서는 아무것도 걸지 않는다)
installBackButton();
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

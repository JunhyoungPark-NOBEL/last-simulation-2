/** 소리: 효과음 · 배경 음악 · 카산드라의 목소리. 모두 그 자리에서 합성한다 (소리 파일 없음). */
export { installAudio, applyVolume, Volume, live } from './engine';
export { sfx, wireClickSounds } from './sfx';
export type { Sfx } from './sfx';
export { playMusic, setIntensity, resetIntensity, duck, stinger, currentTrack } from './music';
export type { Track } from './music';
export { speak, hush, CHAR_SEC } from './voice';

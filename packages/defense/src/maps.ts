import type { MapDef } from './types';

/**
 * 지도 틀 열 개. 레벨은 이 가운데 하나를 골라 길 몇 개만 쓴다.
 * 길은 권역 id 의 줄이다 (발원 → … → 목표). 이웃한 두 권역은 content 의 연결로 이어져 있어야 한다 (map.ts 가 검사한다).
 * view 의 반대편 경도에서 지도를 잘라도 쓰는 길이 끊기지 않게 골랐다.
 */
export const MAPS: MapDef[] = [
  {
    id: 'africa',
    sources: ['af_s'],
    regions: [
      ['af_w', 3],
      ['af_e', 3],
      ['af_n', 3],
      ['eu_w', 2],
      ['as_w', 2],
    ],
    routes: [
      ['af_s', 'af_w', 'af_n', 'eu_w'],
      ['af_s', 'af_e', 'as_w'],
      ['af_s', 'af_e', 'af_n', 'eu_w'],
      ['af_s', 'af_w', 'af_e', 'as_w'],
    ],
    view: { lon: 20, lat: 12 },
  },
  {
    id: 'andes',
    sources: ['sa_s'],
    regions: [
      ['and', 3],
      ['amz', 3],
      ['cam', 3],
      ['na_w', 2],
      ['na_e', 2],
    ],
    routes: [
      ['sa_s', 'and', 'cam', 'na_w'],
      ['sa_s', 'amz', 'cam', 'na_w'],
      ['sa_s', 'amz', 'na_e'],
      ['sa_s', 'and', 'na_e'],
    ],
    view: { lon: -75, lat: 5 },
  },
  {
    id: 'southasia',
    sources: ['sea_i'],
    regions: [
      ['sea_c', 3],
      ['as_s', 3],
      ['ea_c', 3],
      ['as_c', 2],
      ['as_w', 2],
    ],
    routes: [
      ['sea_i', 'sea_c', 'ea_c', 'as_c'],
      ['sea_i', 'as_s', 'as_w'],
      ['sea_i', 'sea_c', 'as_s', 'as_c'],
    ],
    view: { lon: 95, lat: 18 },
  },
  {
    id: 'eastasia',
    sources: ['ea_m'],
    regions: [
      ['ea_c', 3],
      ['sea_c', 3],
      ['sea_i', 2],
      ['as_c', 2],
      ['as_s', 3],
      ['as_w', 2],
    ],
    routes: [
      ['ea_m', 'ea_c', 'as_c', 'as_w'],
      ['ea_m', 'ea_c', 'sea_c', 'as_s'],
      ['ea_m', 'sea_i', 'sea_c', 'as_s'],
      ['ea_m', 'sea_i', 'as_s'],
    ],
    view: { lon: 105, lat: 22 },
  },
  {
    id: 'america',
    sources: ['na_w'],
    regions: [
      ['na_e', 3],
      ['cam', 3],
      ['and', 2],
      ['amz', 3],
      ['sa_s', 2],
    ],
    routes: [
      ['na_w', 'cam', 'and', 'sa_s'],
      ['na_w', 'cam', 'amz'],
      ['na_w', 'na_e', 'amz'],
      ['na_w', 'na_e', 'and', 'sa_s'],
    ],
    view: { lon: -80, lat: 10 },
  },
  {
    id: 'europe',
    sources: ['n_eur', 'as_w'],
    regions: [
      ['eu_n', 2],
      ['eu_e', 3],
      ['eu_w', 3],
      ['af_n', 3],
      ['af_w', 2],
    ],
    routes: [
      ['n_eur', 'eu_n', 'eu_w'],
      ['n_eur', 'eu_e', 'eu_w'],
      ['as_w', 'eu_e', 'eu_w', 'af_n'],
      ['as_w', 'af_n', 'eu_w'],
      ['as_w', 'eu_w'],
      ['as_w', 'af_w', 'af_n'],
    ],
    view: { lon: 20, lat: 42 },
  },
  {
    id: 'atlantic',
    sources: ['pol'],
    regions: [
      ['na_e', 3],
      ['eu_w', 3],
      ['eu_n', 2],
      ['af_w', 2],
      ['cam', 2],
    ],
    routes: [
      ['pol', 'na_e', 'cam'],
      ['pol', 'eu_w', 'af_w'],
      ['pol', 'eu_n', 'eu_w'],
      ['pol', 'na_e', 'af_w'],
      ['pol', 'na_e', 'eu_w'],
    ],
    view: { lon: -30, lat: 40 },
  },
  {
    id: 'indian',
    sources: ['af_e', 'ea_m'],
    regions: [
      ['as_w', 2],
      ['as_c', 2],
      ['as_s', 3],
      ['sea_c', 3],
      ['ea_c', 3],
      ['sea_i', 2],
    ],
    routes: [
      ['af_e', 'as_w', 'as_s'],
      ['af_e', 'as_s', 'sea_c'],
      ['ea_m', 'ea_c', 'as_c', 'as_s'],
      ['ea_m', 'sea_i', 'sea_c'],
      ['ea_m', 'ea_c', 'sea_c', 'as_s'],
    ],
    view: { lon: 88, lat: 18 },
  },
  {
    id: 'americas',
    sources: ['na_w', 'pol'],
    regions: [
      ['na_e', 3],
      ['cam', 3],
      ['and', 3],
      ['amz', 3],
    ],
    routes: [
      ['na_w', 'cam', 'and', 'amz'],
      ['na_w', 'na_e', 'cam'],
      ['na_w', 'cam', 'amz'],
      ['pol', 'na_e'],
      ['pol', 'na_e', 'amz'],
      ['pol', 'na_e', 'cam'],
    ],
    view: { lon: -75, lat: 22 },
  },
  {
    id: 'eurasia',
    sources: ['n_eur', 'af_s', 'ea_m'],
    regions: [
      ['eu_e', 3],
      ['eu_w', 3],
      ['af_e', 3],
      ['af_n', 2],
      ['as_c', 3],
      ['as_w', 3],
      ['as_s', 3],
      ['ea_c', 3],
    ],
    routes: [
      ['n_eur', 'eu_e', 'eu_w'],
      ['n_eur', 'as_c', 'as_w'],
      ['af_s', 'af_e', 'af_n', 'eu_w'],
      ['af_s', 'af_e', 'as_w'],
      ['af_s', 'af_e', 'as_s'],
      ['ea_m', 'ea_c', 'as_s'],
      ['ea_m', 'ea_c', 'as_c', 'as_w'],
    ],
    view: { lon: 65, lat: 28 },
  },
];

export const MAP: Record<string, MapDef> = Object.fromEntries(MAPS.map((m) => [m.id, m]));

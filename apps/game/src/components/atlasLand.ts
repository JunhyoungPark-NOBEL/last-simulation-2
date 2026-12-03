import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import land from 'world-atlas/land-110m.json';

const atlas = land as unknown as Topology<{ land: GeometryCollection }>;
export const atlasLand = feature(atlas, atlas.objects.land);

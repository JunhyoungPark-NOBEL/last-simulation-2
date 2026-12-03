import * as runtime from 'react/jsx-dev-runtime';
import { renderProps } from './renderProps';
export { Fragment } from 'react/jsx-dev-runtime';
export type { JSX } from 'react/jsx-dev-runtime';
export const jsxDEV: typeof runtime.jsxDEV = (type, props, key, isStatic, source, self) =>
  runtime.jsxDEV(type, renderProps(type, props), key, isStatic, source, self);

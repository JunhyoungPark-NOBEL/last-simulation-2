import * as runtime from 'react/jsx-runtime';
import { renderProps } from './renderProps';
export { Fragment } from 'react/jsx-runtime';
export type { JSX } from 'react/jsx-runtime';
export const jsx: typeof runtime.jsx = (type, props, key) => runtime.jsx(type, renderProps(type, props), key);
export const jsxs: typeof runtime.jsxs = (type, props, key) => runtime.jsxs(type, renderProps(type, props), key);

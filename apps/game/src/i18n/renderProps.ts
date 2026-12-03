import { Fragment } from 'react';
import { displayNumber, getLocale, t } from './locale';

const displayAttributes = ['aria-label', 'aria-description', 'aria-valuetext', 'title', 'alt', 'placeholder'];
const isText = (value: unknown): value is string | number => typeof value === 'string' || typeof value === 'number';

/** Translate complete phrases before React mounts them. Portals and SVG labels follow the same path. */
export function renderProps(type: unknown, original: unknown): unknown {
  if (getLocale() === 'ko' || !original || typeof original !== 'object' || (typeof type !== 'string' && type !== Fragment)) return original;
  const props = original as Record<string, unknown>;
  if (props.translate === 'no') return original;
  let result = props;
  function set(key: string, next: unknown): void {
    if (next === props[key]) return;
    if (result === props) result = { ...props };
    result[key] = next;
  }
  for (const attr of displayAttributes) if (typeof props[attr] === 'string') set(attr, t(props[attr] as string));
  const children = props.children;
  if (typeof children === 'string') set('children', displayNumber(t(children)));
  else if (Array.isArray(children)) {
    const out = children.slice();
    let changed = false;
    for (let i=0; i<children.length; i++) {
      if (!isText(children[i])) continue;
      const start = i;
      while (i+1 < children.length && isText(children[i+1])) i++;
      const phrase = children.slice(start,i+1).join('');
      const localized = displayNumber(t(phrase));
      if (phrase !== localized) {
        out[start] = localized;
        for (let j=start+1; j<=i; j++) out[j] = null;
        changed = true;
      }
    }
    if (changed) set('children', out);
  }
  return result;
}

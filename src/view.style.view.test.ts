import { describe, expect, it } from 'vitest';
import { CARD_HEIGHT_PX, CARD_WIDTH_PX } from './view.layout.service.ts';
import { VIEW_STYLE } from './view.style.view.ts';

function readNames(rule: string): string[] {
  return [...rule.matchAll(/(--[a-z0-9]+):(?:#|rgba)/g)].flatMap((match) => match[1] ?? []);
}

describe('VIEW_STYLE', () => {
  it('cannot close the style element it is inlined in', () => {
    expect(VIEW_STYLE).not.toContain('</');
  });

  it('gives a block card the size the layout places it by', () => {
    expect(VIEW_STYLE).toContain(`.bcard{position:absolute;width:${CARD_WIDTH_PX}px;height:${CARD_HEIGHT_PX}px;`);
  });

  it('gives the dark theme every colour the light one has', () => {
    const light = /^:root\{(.*?)\}/ms.exec(VIEW_STYLE)?.[1] ?? '';
    const dark = /^:root\[data-theme=dark\]\{(.*?)\}/ms.exec(VIEW_STYLE)?.[1] ?? '';

    expect(readNames(light).length).toBeGreaterThan(0);
    expect(readNames(dark)).toEqual(readNames(light));
  });
});

import { describe, expect, it } from 'vitest';
import { CARD_HEIGHT_PX, CARD_WIDTH_PX } from './view.layout.service.ts';
import { VIEW_STYLE } from './view.style.view.ts';

const LIGHT = /^:root\{(.*?)\}/ms.exec(VIEW_STYLE)?.[1] ?? '';
const DARK = /^:root\[data-theme=dark\]\{(.*?)\}/ms.exec(VIEW_STYLE)?.[1] ?? '';
// The colours text is written in, and the surfaces it is written on.
const TEXT = ['--ink', '--ink2', '--muted', '--readytx', '--startedtx', '--donetx', '--nexttx', '--risktx'];
const SURFACES = ['--bg', '--chrome', '--card'];

function readNames(rule: string): string[] {
  return [...rule.matchAll(/(--[a-z0-9]+):(?:#|rgba)/g)].flatMap((match) => match[1] ?? []);
}

function readHex(rule: string, name: string): string {
  return new RegExp(`${name}:#([0-9A-Fa-f]{6})`).exec(rule)?.[1] ?? '';
}

/** A colour's relative luminance, as WCAG 2 defines it. */
function readLuminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [0, 2, 4].map((at) => {
    const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function readContrast(one: string, other: string): number {
  const [lighter = 0, darker = 0] = [readLuminance(one), readLuminance(other)].toSorted((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('VIEW_STYLE', () => {
  it('cannot close the style element it is inlined in', () => {
    expect(VIEW_STYLE).not.toContain('</');
  });

  it('gives a block card the size the layout places it by', () => {
    expect(VIEW_STYLE).toContain(`.bcard{position:absolute;width:${CARD_WIDTH_PX}px;height:${CARD_HEIGHT_PX}px;`);
  });

  it('gives the dark theme every colour the light one has', () => {
    expect(readNames(LIGHT).length).toBeGreaterThan(0);
    expect(readNames(DARK)).toEqual(readNames(LIGHT));
  });

  it.each([
    ['light', LIGHT],
    ['dark', DARK],
  ])('writes text at 4.5 to 1 or more on every surface of the %s theme', (_, theme) => {
    const faint = TEXT.flatMap((text) =>
      SURFACES.filter((surface) => readContrast(readHex(theme, text), readHex(theme, surface)) < 4.5).map(
        (surface) => `${text} on ${surface}`,
      ),
    );

    expect(TEXT.map((text) => readHex(theme, text))).not.toContain('');
    expect(faint).toEqual([]);
  });

  it.each([
    ['light', LIGHT],
    ['dark', DARK],
  ])('draws lines, dots and field borders at 3 to 1 or more on the %s theme', (_, theme) => {
    const drawn = ['--edge', '--field', '--waiting', '--ready', '--started', '--done', '--next', '--risk'];
    const faint = drawn.flatMap((colour) =>
      ['--bg', '--card']
        .filter((surface) => readContrast(readHex(theme, colour), readHex(theme, surface)) < 3)
        .map((surface) => `${colour} on ${surface}`),
    );

    expect(drawn.map((colour) => readHex(theme, colour))).not.toContain('');
    expect(faint).toEqual([]);
  });

  it('keeps the graph’s tools on one line when the page is narrow, cutting the note short before a button wraps', () => {
    expect(VIEW_STYLE).toContain('.tools .seg{flex:none}.seg button{white-space:nowrap}');
    expect(VIEW_STYLE).toMatch(/\.note\{[^}]*min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis\}/);
  });

  it('colours text with the text colours, not with the brighter ones the dots are filled with', () => {
    const coloured = [...VIEW_STYLE.matchAll(/[^-]color:var\((--(?:ready|started|done|next|risk))\)/g)].map(
      (match) => match[1],
    );

    expect(coloured).toEqual([]);
  });

  it('moves nothing under the pointer but the dot it hovers, and shows no help cursor', () => {
    const moved = [...VIEW_STYLE.matchAll(/([^{}]*:hover[^{}]*)\{[^}]*transform:/g)].map((match) => match[1]?.trim());

    expect(moved).toEqual(['.node:hover .pop']);
    expect(VIEW_STYLE).not.toContain('cursor:help');
  });
});

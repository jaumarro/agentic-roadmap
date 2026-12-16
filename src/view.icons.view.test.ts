import { describe, expect, it } from 'vitest';
import { renderIcon, type Icon } from './view.icons.view.ts';

const ICONS: Icon[] = ['search', 'board', 'theme', 'branch', 'risk', 'alert', 'info', 'health'];

describe('renderIcon', () => {
  it.each(ICONS)('draws %s as inline SVG that takes the colour of its text and hides from a screen reader', (icon) => {
    const svg = renderIcon(icon);

    expect(svg).toMatch(/^<svg class="ic" width="14" height="14" viewBox="0 0 24 24" [^>]*>.+<\/svg>$/);
    expect(svg).toContain('stroke="currentColor"');
    expect(svg).toContain('aria-hidden="true"');
  });

  it('fetches nothing and runs nothing, as the page’s policy would refuse both', () => {
    const all = ICONS.map((icon) => renderIcon(icon)).join('');

    expect(all).not.toMatch(/href|url\(|<script|<image|<use/);
  });

  it('draws at the size asked for', () => {
    expect(renderIcon('search', 20)).toContain('width="20" height="20"');
  });
});

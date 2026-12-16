/// <reference lib="dom" />

import type { Viewer } from './view.script.view.ts';

// Inlined into the page as source text, like the core: these functions reach the core only through the viewer they are
// handed.

function readTipTarget(element: Element | null): Element | null {
  return element?.closest('[data-tip-text], .node[data-task], .bc[data-task]') ?? null;
}

function clearChain(): void {
  for (const svg of document.querySelectorAll('svg.lighting')) svg.classList.remove('lighting');
  for (const lit of document.querySelectorAll<SVGElement>('.lit')) {
    lit.classList.remove('lit');
    lit.style.transitionDelay = '';
  }
}

function markZoom(event: KeyboardEvent): void {
  for (const canvas of document.querySelectorAll('.canvas'))
    canvas.classList.toggle('zooming', event.metaKey || event.ctrlKey);
}

/** Draws a graph at `scale` times the size it was laid out at. */
function zoom(svg: SVGSVGElement, scale: number): void {
  svg.dataset['scale'] = String(scale);
  svg.setAttribute('width', String(Number(svg.dataset['width']) * scale));
  svg.setAttribute('height', String(Number(svg.dataset['height']) * scale));
}

/** What follows the pointer and the focus: tooltips, the lit chain of a task, and panning and zooming a graph. */
function runPointer(viewer: Viewer): void {
  const tip = viewer.byId('tip');
  let tipTimer = 0;
  let tipTarget: Element | null = null;
  let lastHidden = 0;
  const hideTip = (): void => {
    clearTimeout(tipTimer);
    if (tip === null || tipTarget === null) return;
    tipTarget = null;
    lastHidden = Date.now();
    tip.classList.remove('show');
    tip.hidden = true;
  };
  const placeTip = (target: Element): void => {
    if (tip === null) return;
    const box = target.getBoundingClientRect();
    const own = tip.getBoundingClientRect();
    const gap = 10;
    const below = box.bottom + gap + own.height <= innerHeight - 8;
    const top = below ? box.bottom + gap : Math.max(8, box.top - gap - own.height);
    const left = Math.min(Math.max(8, box.left + box.width / 2 - own.width / 2), innerWidth - own.width - 8);
    tip.style.top = `${top}px`;
    tip.style.left = `${left}px`;
  };
  const fillTip = (target: Element): boolean => {
    if (tip === null) return false;
    const text = target.getAttribute('data-tip-text');
    const task = target.getAttribute('data-task');
    const template = task === null ? null : viewer.byId(`tip:${task}`);
    tip.replaceChildren();
    if (text !== null) {
      tip.className = 'tip sm';
      tip.textContent = text;
      return true;
    }
    if (template instanceof HTMLTemplateElement) {
      tip.className = 'tip';
      tip.append(template.content.cloneNode(true));
      return true;
    }
    return false;
  };
  const showTip = (target: Element, now: boolean): void => {
    if (tip === null || target === tipTarget) return;
    clearTimeout(tipTimer);
    // Once one tooltip is open, the next opens at once, so sweeping across dots reads like scrubbing.
    const warm = tipTarget !== null || Date.now() - lastHidden < 400;
    const open = (): void => {
      if (!fillTip(target)) return;
      tipTarget = target;
      tip.hidden = false;
      tip.classList.remove('show');
      placeTip(target);
      requestAnimationFrame(() => tip.classList.add('show'));
    };
    if (now || warm) open();
    else tipTimer = window.setTimeout(open, 300);
  };

  const lightChain = (node: Element): void => {
    const svg = node.closest('svg');
    const id = node.getAttribute('data-task');
    if (svg === null || id === null) return;
    const edges = viewer.all<SVGPathElement>('.edge', svg);
    const hop = viewer.readMs('--hop');
    const walk = (start: string, forward: boolean): void => {
      const seen = new Map<string, number>([[start, 0]]);
      const queue = [start];
      for (let at = 0; at < queue.length; at++) {
        const current = queue[at] ?? '';
        const depth = seen.get(current) ?? 0;
        for (const edge of edges) {
          const from = edge.getAttribute('data-from') ?? '';
          const to = edge.getAttribute('data-to') ?? '';
          const [near, far] = forward ? [from, to] : [to, from];
          if (near !== current) continue;
          edge.classList.add('lit');
          edge.style.transitionDelay = `${depth * hop}ms`;
          if (seen.has(far)) continue;
          seen.set(far, depth + 1);
          queue.push(far);
        }
      }
      for (const [each, depth] of seen) {
        const selector = each.startsWith('pile:')
          ? `.pile[data-pile="${CSS.escape(each.slice(5))}"]`
          : `.node[data-task="${CSS.escape(each)}"]`;
        const target = svg.querySelector<SVGElement>(selector);
        target?.classList.add('lit');
        if (target !== null) target.style.transitionDelay = `${depth * hop}ms`;
      }
    };
    walk(id, true);
    walk(id, false);
    svg.classList.add('lighting');
  };
  const lightOnly = (node: Element): void => {
    clearChain();
    lightChain(node);
  };
  // With no task under the pointer or the focus, the open task's chain stays lit.
  const restChain = (): void => {
    clearChain();
    const id = viewer.readRoute().task;
    if (id === null) return;
    for (const node of viewer.all(`.node[data-task="${CSS.escape(id)}"]`)) lightChain(node);
  };

  const settle = (): void => {
    hideTip();
    restChain();
  };
  document.addEventListener('mouseover', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const node = target?.closest('.node');
    if (node !== null && node !== undefined) lightOnly(node);
    const tipped = readTipTarget(target);
    if (tipped !== null) showTip(tipped, false);
  });
  document.addEventListener('mouseout', (event) => {
    const from = event.target instanceof Element ? event.target : null;
    const to = event.relatedTarget instanceof Element ? event.relatedTarget : null;
    const node = from?.closest('.node');
    if (node !== null && node !== undefined && to?.closest('.node') !== node) restChain();
    const tipped = readTipTarget(from);
    if (tipped !== null && readTipTarget(to) !== tipped) hideTip();
  });
  document.addEventListener('focusin', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const tipped = target?.matches('.node, .bc, [data-tip-text]') === true ? target : null;
    if (tipped !== null) showTip(tipped, true);
    if (target?.matches('.node') === true) lightOnly(target);
  });
  document.addEventListener('focusout', settle);
  document.addEventListener('scroll', hideTip, true);
  document.addEventListener('click', hideTip);
  addEventListener('hashchange', settle);
  document.addEventListener('roadmap:swap', settle);
  restChain();
  // In the capture phase, so an Escape that shuts a tooltip stops there and does not also shut the task.
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || tipTarget === null) return;
      hideTip();
      event.stopPropagation();
    },
    true,
  );

  const scales = new Map<string, number>();
  let pan: { canvas: HTMLElement; x: number; y: number; left: number; top: number } | null = null;
  document.addEventListener('mousedown', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const canvas = target?.closest<HTMLElement>('.canvas');
    if (event.button !== 0 || canvas === null || canvas === undefined) return;
    if (target?.closest('.node, .pile, .bcard, a, button') !== null) return;
    pan = { canvas, x: event.clientX, y: event.clientY, left: canvas.scrollLeft, top: canvas.scrollTop };
    canvas.classList.add('panning');
    event.preventDefault();
  });
  document.addEventListener('mousemove', (event) => {
    if (pan === null) return;
    pan.canvas.scrollLeft = pan.left - (event.clientX - pan.x);
    pan.canvas.scrollTop = pan.top - (event.clientY - pan.y);
  });
  document.addEventListener('mouseup', () => {
    pan?.canvas.classList.remove('panning');
    pan = null;
  });
  document.addEventListener(
    'wheel',
    (event) => {
      const canvas = event.target instanceof Element ? event.target.closest<HTMLElement>('.canvas') : null;
      const svg = canvas?.querySelector<SVGSVGElement>('svg.tgraph');
      if (!(event.metaKey || event.ctrlKey) || svg === null || svg === undefined) return;
      event.preventDefault();
      const step = event.deltaY < 0 ? 1.1 : 1 / 1.1;
      const scale = Math.min(2.5, Math.max(0.3, Number(svg.dataset['scale'] ?? '1') * step));
      scales.set(svg.dataset['graph'] ?? '', scale);
      zoom(svg, scale);
    },
    { passive: false },
  );
  // A live update draws each graph anew at its own size, so the zoom the reader chose is put back on it.
  document.addEventListener('roadmap:swap', () => {
    for (const svg of viewer.all<SVGSVGElement>('svg.tgraph')) {
      const scale = scales.get(svg.dataset['graph'] ?? '');
      if (scale !== undefined) zoom(svg, scale);
    }
  });
  document.addEventListener('keydown', markZoom);
  document.addEventListener('keyup', markZoom);
}

/** Each function of this file, in the order it declares them. */
export const POINTER_FUNCTIONS = [readTipTarget, clearChain, markZoom, zoom, runPointer];

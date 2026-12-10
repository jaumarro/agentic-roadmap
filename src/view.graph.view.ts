import {
  CARD_HEIGHT_PX,
  CARD_WIDTH_PX,
  placeBlocks,
  placeTasks,
  routeLinks,
  type Lane,
  type Link,
  type PlacedLane,
  type Point,
  type Spread,
} from './view.layout.service.ts';
import type { TaskState } from './state.service.ts';
import {
  countTasks,
  escape,
  isFinished,
  readLook,
  readShare,
  readModifier,
  renderDot,
  renderStar,
} from './view.markup.view.ts';
import type { View, ViewTask } from './view.service.ts';

const DOT_PX = 26;
const META_STATES: TaskState[] = ['started', 'ready', 'waiting'];
// Past this a label runs into the next column; the tooltip and the panel keep the whole title.
const TITLE_MAX = 26;

function shorten(title: string): string {
  if (title.length <= TITLE_MAX) return title;
  const cut = title.slice(0, TITLE_MAX);
  const space = title[TITLE_MAX] === ' ' ? TITLE_MAX : cut.lastIndexOf(' ');
  const words = space > TITLE_MAX / 2 ? cut.slice(0, space) : cut;
  return `${words.replace(/[,;:.]$/, '')}…`;
}

function readCurve(from: Point, to: Point): string {
  const middle = (from.x + to.x) / 2;
  return `M${from.x} ${from.y}C${middle} ${from.y} ${middle} ${to.y} ${to.x} ${to.y}`;
}

/** A line of the task graph: what it joins, how it looks, and the link the layout routes. */
type Wire = { kind: string; marker: string; from: string; to: string; link: Link };

// How much of each leg a turn rounds off.
const CORNER_PX = 7;

function stepToward(from: Point, to: Point): Point {
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const share = Math.min(CORNER_PX, length / 2) / Math.max(1, length);
  return { x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
}

/** A route as a path: straight legs between its corners, each turn rounded. */
function drawRoute(corners: Point[]): string {
  const moves = corners.map((corner, at) => {
    const before = corners[at - 1];
    const after = corners[at + 1];
    if (before === undefined) return `M${corner.x} ${corner.y}`;
    if (after === undefined) return `L${corner.x} ${corner.y}`;
    const enter = stepToward(corner, before);
    const leave = stepToward(corner, after);
    return `L${enter.x} ${enter.y}Q${corner.x} ${corner.y} ${leave.x} ${leave.y}`;
  });
  return moves.join('');
}

/** A route as one curve between its two ends, whatever corners it has between. */
function drawCurve(corners: Point[]): string {
  const start = corners[0];
  const end = corners.at(-1);
  return start === undefined || end === undefined ? '' : readCurve(start, end);
}

/** Whether `task` requires a done task of `block`, which is what a pile's line to it stands for. */
function isFedBy(task: ViewTask | undefined, block: string, byId: Map<string, ViewTask>): boolean {
  const required = task?.requires.flatMap((id) => byId.get(id) ?? []) ?? [];
  return required.some((each) => each.block === block && each.state === 'done');
}

function renderMarkers(prefix: string): string {
  const marker = (id: string, kind: string) =>
    `<marker id="${escape(prefix)}-${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 1 10 5 0 9z" class="arrow-${kind}"/></marker>`;
  return `<defs>${marker('a', 'plain')}${marker('c', 'critical')}</defs>`;
}

function renderNode(task: ViewTask, at: Point): string {
  const star = task.focus === null ? '' : `<tspan class="star-t" dx="5">★${task.focus}</tspan>`;
  const label = `${task.id}, ${task.title}, ${readLook(task)}`;
  return `<g class="node${readModifier('is-next', task.next)}" data-task="${escape(task.id)}" data-state="${task.state}" tabindex="0" role="button" aria-label="${escape(label)}" transform="translate(${at.x} ${at.y})">
<circle class="halo" r="22"/><circle class="ring" r="18.5"/><g class="pop"><g transform="translate(${-DOT_PX / 2} ${-DOT_PX / 2})">${renderDot(task, DOT_PX)}</g></g>
<text class="nid" y="-25" text-anchor="middle">${escape(task.id)}${star}</text><text class="ntitle" y="33" text-anchor="middle">${escape(shorten(task.title))}</text></g>`;
}

function renderPile(lane: PlacedLane, at: Point, home: string | null): string {
  const count = `${lane.done} done in ${escape(lane.key)}`;
  // On the block's own page the pile cannot open the page it is already on.
  const link =
    lane.key === home
      ? `data-tip-text="${count}. All shows them."`
      : `data-href="#/block/${escape(lane.key)}" role="link" data-tip-text="${count}. Open the block to see them."`;
  return `<g class="pile" data-pile="${escape(lane.key)}" ${link} tabindex="0" aria-label="${count}" transform="translate(${at.x} ${at.y})"><circle r="22"/><text class="pilen" y="2" text-anchor="middle">${lane.done}</text><text class="pilel" y="14" text-anchor="middle">done</text></g>`;
}

/** Where a task graph sits, and how it spreads its tasks. */
export type GraphPlace = {
  /** What its marker ids start with, so two graphs on one page do not share them. */
  prefix: string;
  /** The block whose page the graph is on; null on the plan's. */
  home?: string | null;
  spread?: Spread;
};

/**
 * The tasks of `lanes` as dots in columns, a lane per block, with their requirements as arrows and done tasks piled.
 * By wave it draws the tasks left; by step it can draw the done ones as dots too.
 */
export function renderTaskGraph(
  view: View,
  lanes: Lane[],
  { prefix, home = null, spread = 'wave' }: GraphPlace,
): string {
  const layout = placeTasks(lanes, spread);
  const byId = new Map(view.tasks.map((task) => [task.id, task]));
  const shown = (id: string) => layout.tasks.get(id);

  const headers = layout.columns.map(
    (column) =>
      `<text class="colh" x="${column.x}" y="28" text-anchor="middle">${escape(column.label.toUpperCase())}</text>`,
  );
  const laneMarks = layout.lanes.map(
    (lane) =>
      `<g class="lane"><line x1="16" x2="${layout.width - 16}" y1="${lane.top}" y2="${lane.top}"/><text class="laneh" x="20" y="${lane.top + 20}">${escape(lane.key)}</text><text class="lanen" x="20" y="${lane.top + 36}">${escape(shorten(lane.label))}</text></g>`,
  );
  const bareMarks = layout.lanes.flatMap((lane) =>
    lane.bare === null
      ? []
      : [`<text class="lanee" x="${lane.bare.x}" y="${lane.bare.y + 4}" text-anchor="middle">no tasks yet</text>`],
  );

  const taskWires = view.edges.flatMap((edge): Wire[] => {
    const from = shown(edge.from);
    const to = shown(edge.to);
    if (from === undefined || to === undefined) return [];
    const look = edge.critical ? { kind: 'edge is-critical', marker: 'c' } : { kind: 'edge', marker: 'a' };
    return [{ ...look, from: edge.from, to: edge.to, link: { from, to, reach: 15, trunk: edge.from } }];
  });
  const pileWires = layout.lanes.flatMap((lane): Wire[] => {
    const pile = lane.pile;
    if (pile === null) return [];
    const trunk = `pile:${lane.key}`;
    return [...layout.tasks]
      .filter(([id]) => isFedBy(byId.get(id), lane.key, byId))
      .map(([id, to]) => ({
        kind: 'edge pile-edge',
        marker: 'a',
        from: trunk,
        to: id,
        link: { from: pile, to, reach: 24, trunk },
      }));
  });
  const wires = [...taskWires, ...pileWires];
  const routes = routeLinks(
    wires.map((wire) => wire.link),
    [...layout.tasks.values()],
  );
  const drawWire = (wire: Wire, path: string): string =>
    `<path class="${wire.kind}" data-from="${escape(wire.from)}" data-to="${escape(wire.to)}" d="${path}" marker-end="url(#${escape(prefix)}-${wire.marker})"/>`;
  // Each line twice, as a curve and at right angles between the same two ends: the reader picks, the style shows one.
  const free = wires.map((wire, at) => drawWire(wire, drawCurve(routes[at] ?? [])));
  const square = wires.map((wire, at) => drawWire(wire, drawRoute(routes[at] ?? [])));
  const piles = layout.lanes.flatMap((lane) => (lane.pile === null ? [] : [renderPile(lane, lane.pile, home)]));
  const nodes = [...layout.tasks].flatMap(([id, at]) => {
    const task = byId.get(id);
    return task === undefined ? [] : [renderNode(task, at)];
  });
  return `<svg class="tgraph" role="group" aria-label="Tasks by ${spread}, with what each requires" data-graph="${escape(prefix)}" width="${layout.width}" height="${layout.height}" viewBox="0 0 ${layout.width} ${layout.height}" data-width="${layout.width}" data-height="${layout.height}">${renderMarkers(prefix)}${headers.join('')}${laneMarks.join('')}${bareMarks.join('')}<g class="edges is-free">${free.join('')}</g><g class="edges is-square">${square.join('')}</g>${piles.join('')}${nodes.join('')}</svg>`;
}

/** The blocks as cards, in columns by the chain of blocks each waits on, with an arrow for each wait. */
export function renderBlockGraph(view: View): string {
  const layout = placeBlocks(view.blocks);
  const order = new Map(view.blocks.map((block, at) => [block.code, at]));
  const edges = view.blocks.flatMap((block) =>
    block.waitsOn.flatMap((code) => {
      const from = layout.blocks.get(code);
      const to = layout.blocks.get(block.code);
      if (from === undefined || to === undefined) return [];
      const back = (order.get(code) ?? 0) > (order.get(block.code) ?? 0);
      const start = { x: from.x + CARD_WIDTH_PX, y: from.y + CARD_HEIGHT_PX / 2 };
      const end = { x: to.x - 6, y: to.y + CARD_HEIGHT_PX / 2 };
      return [
        `<path class="edge${readModifier('is-back', back)}" data-from="${escape(code)}" data-to="${escape(block.code)}" d="${readCurve(start, end)}" marker-end="url(#blocks-a)"/>`,
      ];
    }),
  );
  const cards = view.blocks.flatMap((block) => {
    const at = layout.blocks.get(block.code);
    if (at === undefined) return [];
    const total = countTasks(block.counts);
    const share = readShare(block.counts);
    const next = block.next === null ? '' : `<span class="bnext">next <b>${escape(block.next)}</b></span>`;
    const meta = META_STATES.filter((state) => block.counts[state] > 0)
      .map((state) => `<span class="t-${state}">${block.counts[state]} ${state}</span>`)
      .join('');
    return [
      `<a class="bcard${readModifier('is-done', isFinished(block.counts))}" href="#/block/${escape(block.code)}" data-block="${escape(block.code)}" style="left:${at.x}px;top:${at.y}px"><span class="bh"><code>${escape(block.code)}</code>${renderStar(block.focus)}<span class="bcount">${block.counts.done}/${total}</span></span><span class="bname">${escape(block.name)}</span><span class="mini"><b style="width:${share}%"></b></span><span class="bmeta">${meta}${next}</span></a>`,
    ];
  });
  return `<div class="bgraph" style="width:${layout.width}px;height:${layout.height}px"><svg width="${layout.width}" height="${layout.height}">${renderMarkers('blocks')}<g class="edges">${edges.join('')}</g></svg>${cards.join('')}</div>`;
}

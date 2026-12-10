import type { ViewBlock, ViewTask } from './view.service.ts';

/** A row of the graph: one block's tasks, or the tasks outside it that it waits on; `done` of them sit in a pile. */
export type Lane = { key: string; label: string; tasks: ViewTask[]; done: number };

/** A position in the graph's own pixels, before any zoom. */
export type Point = { x: number; y: number };

/**
 * A lane where it sits: its top and height, its pile's centre when it has done tasks, and where to say it has no tasks
 * when it has none, done or left.
 */
export type PlacedLane = {
  key: string;
  label: string;
  top: number;
  height: number;
  pile: Point | null;
  done: number;
  bare: Point | null;
};

/** Where the task graph puts everything; tasks map to their dot's centre. */
export type TaskLayout = {
  width: number;
  height: number;
  /** One column per wave or step, after a column of done piles when any lane has one. */
  columns: { label: string; x: number }[];
  lanes: PlacedLane[];
  tasks: Map<string, Point>;
};

/** A wave's width: room for a 26 character title under its dot. */
export const COLUMN_PX = 210;
/** A stacked task's height: its id above the dot and its title below. */
export const ROW_PX = 92;
const LABELS_PX = 110;
const FIRST_COLUMN_X = LABELS_PX + COLUMN_PX / 2;
const HEADER_PX = 56;
const END_PX = 40;

/**
 * What a column of the task graph stands for: a wave of the tasks left, or a step along the chains of requirements,
 * which done tasks have too.
 */
export type Spread = 'wave' | 'step';

function readColumn(task: ViewTask, spread: Spread): number {
  return spread === 'wave' ? (task.wave ?? 0) : task.depth;
}

/** The tasks of one lane that share a column, top to bottom. */
type Stack = { column: number; top: number; x: number; tasks: ViewTask[] };

function placeStack(stack: Stack, points: Map<string, Point>): void {
  stack.tasks.forEach((task, row) => points.set(task.id, { x: stack.x, y: stack.top + ROW_PX * (row + 0.5) }));
}

/**
 * Orders each stack by where its tasks' neighbours sit, so a line runs level where it can and fewer lines cross: a
 * task goes to the mean height of what it requires, sweeping right, then of what it unblocks, sweeping back. Three
 * sweeps settle a plan's graph; the lanes and the columns never change, only the order within a stack.
 */
function untangle(stacks: Stack[], points: Map<string, Point>): void {
  for (const stack of stacks) placeStack(stack, points);
  const rightward = stacks.toSorted((a, b) => a.column - b.column);
  for (const stack of rightward) settle(stack, points, (task) => task.requires);
  for (const stack of rightward.toReversed()) settle(stack, points, (task) => task.unblocks);
  for (const stack of rightward) settle(stack, points, (task) => task.requires);
}

/** Reorders one stack by the mean height of each task's placed neighbours; a task with none keeps its height. */
function settle(stack: Stack, points: Map<string, Point>, readNeighbours: (task: ViewTask) => string[]): void {
  const readAim = (task: ViewTask): number => {
    const heights = readNeighbours(task).flatMap((id) => points.get(id)?.y ?? []);
    if (heights.length === 0) return points.get(task.id)?.y ?? 0;
    return heights.reduce((sum, y) => sum + y, 0) / heights.length;
  };
  const aims = new Map(stack.tasks.map((task) => [task.id, readAim(task)]));
  stack.tasks = stack.tasks.toSorted((a, b) => (aims.get(a.id) ?? 0) - (aims.get(b.id) ?? 0));
  placeStack(stack, points);
}

/** Each lane's tasks in columns by `spread`, tasks of one column stacked; a lane is as tall as its tallest stack. */
export function placeTasks(lanes: Lane[], spread: Spread = 'wave'): TaskLayout {
  const piles = lanes.some((lane) => lane.done > 0);
  const waves = [...new Set(lanes.flatMap((lane) => lane.tasks.map((task) => readColumn(task, spread))))].toSorted(
    (a, b) => a - b,
  );
  const labels = [...(piles ? ['done'] : []), ...waves.map((wave) => `${spread} ${wave}`)];
  const columns = labels.map((label, at) => ({ label, x: LABELS_PX + COLUMN_PX * (at + 0.5) }));
  const firstWave = piles ? 1 : 0;
  const columnOf = (wave: number) => firstWave + waves.indexOf(wave);

  const tasks = new Map<string, Point>();
  const placed: PlacedLane[] = [];
  const stacks: Stack[] = [];
  let top = HEADER_PX;
  for (const lane of lanes) {
    const own = new Map<number, ViewTask[]>();
    for (const task of lane.tasks) {
      const column = columnOf(readColumn(task, spread));
      own.set(column, [...(own.get(column) ?? []), task]);
    }
    for (const [column, stacked] of own) stacks.push({ column, top, x: columns[column]?.x ?? 0, tasks: stacked });
    const height = ROW_PX * Math.max(1, ...[...own.values()].map((stacked) => stacked.length));
    const pile = lane.done > 0 ? { x: columns[0]?.x ?? 0, y: top + ROW_PX / 2 } : null;
    const isBare = lane.tasks.length === 0 && lane.done === 0;
    const bare = isBare ? { x: columns[firstWave]?.x ?? FIRST_COLUMN_X, y: top + ROW_PX / 2 } : null;
    placed.push({ key: lane.key, label: lane.label, top, height, pile, done: lane.done, bare });
    top += height;
  }
  untangle(stacks, tasks);
  return {
    // A graph of bare lanes alone has no column, and still needs one's width to say so in.
    width: LABELS_PX + COLUMN_PX * Math.max(1, columns.length) + END_PX,
    height: top + END_PX,
    columns,
    lanes: placed,
    tasks,
  };
}

/**
 * A line to draw between two dots, by their centres. `reach` is how far from its centre the line leaves the first, and
 * the lines that share a `trunk`, as those out of one task, run together until they part.
 */
export type Link = { from: Point; to: Point; reach: number; trunk: string };

// How far before a dot's centre a line stops, leaving room for its arrowhead.
const ARROW_PX = 18;
// Trunks in one gap sit this far apart, closer when the gap holds more than fit.
const TRUNK_GAP_PX = 6;
const TRUNK_SPAN_PX = 48;

type Gap = { x: number; trunks: string[] };

function readGapAfter(dot: Point): number {
  return dot.x + COLUMN_PX / 2;
}

function readGapBefore(dot: Point): number {
  return dot.x - COLUMN_PX / 2;
}

/** The gaps between columns that `links` run down, each with the trunks it holds, top first. */
function readGaps(links: Link[]): Gap[] {
  const height = new Map(links.map((link) => [link.trunk, link.from.y]));
  const held = new Map<number, Set<string>>();
  for (const link of links) {
    for (const x of new Set([readGapAfter(link.from), readGapBefore(link.to)]))
      held.set(x, (held.get(x) ?? new Set()).add(link.trunk));
  }
  return [...held].map(([x, trunks]) => ({
    x,
    trunks: [...trunks].toSorted((a, b) => (height.get(a) ?? 0) - (height.get(b) ?? 0)),
  }));
}

/** How far off its gap's middle a trunk runs, so two trunks in one gap never lie on each other. */
function readShift(gaps: Gap[], x: number, trunk: string): number {
  const trunks = gaps.find((gap) => gap.x === x)?.trunks ?? [];
  const step = Math.min(TRUNK_GAP_PX, TRUNK_SPAN_PX / Math.max(1, trunks.length));
  return (trunks.indexOf(trunk) - (trunks.length - 1) / 2) * step;
}

/**
 * The corners of each link, start to end, in the order given. A line runs level, drops down the gap between two
 * columns and runs level again, so it only ever turns at right angles. One that passes over other columns travels
 * between two rows, where no dot or title sits, rather than through the dots in its way.
 */
export function routeLinks(links: Link[], dots: Point[]): Point[][] {
  const gaps = readGaps(links);
  return links.map((link) => {
    const start = { x: link.from.x + link.reach, y: link.from.y };
    const end = { x: link.to.x - ARROW_PX, y: link.to.y };
    const out = readGapAfter(link.from) + readShift(gaps, readGapAfter(link.from), link.trunk);
    const adjacent = readGapAfter(link.from) === readGapBefore(link.to);
    const blocked = dots.some((dot) => dot.y === start.y && dot.x > link.from.x && dot.x < link.to.x);
    if (link.from.y === link.to.y && !blocked) return [start, end];
    if (adjacent) return [start, { x: out, y: start.y }, { x: out, y: end.y }, end];
    const into = readGapBefore(link.to) + readShift(gaps, readGapBefore(link.to), link.trunk);
    const side = link.to.y < link.from.y ? -1 : 1;
    const between = link.from.y + (side * ROW_PX) / 2 + readShift(gaps, readGapAfter(link.from), link.trunk) / 2;
    return [start, { x: out, y: start.y }, { x: out, y: between }, { x: into, y: between }, { x: into, y: end.y }, end];
  });
}

/** Where the block graph puts each card: its top left corner. */
export type BlockLayout = { width: number; height: number; blocks: Map<string, Point> };

/** A block card's width, which the style gives it too and the arrows aim at. */
export const CARD_WIDTH_PX = 236;
/** A block card's height, which the style gives it too and the arrows aim at. */
export const CARD_HEIGHT_PX = 84;
const CARD_COLUMN_PX = 300;
const CARD_ROW_PX = 112;
const CARD_MARGIN_PX = 28;

/**
 * The blocks in columns by how long a chain of earlier blocks each waits on, in plan order within a column. Only waits
 * on blocks earlier in the plan count: blocks can wait on each other both ways through different tasks, and a wait on a
 * later block is what check calls backward.
 */
export function placeBlocks(blocks: ViewBlock[]): BlockLayout {
  const order = new Map(blocks.map((block, at) => [block.code, at]));
  const depth = new Map<string, number>();
  for (const block of blocks) {
    const own = order.get(block.code) ?? 0;
    const before = block.waitsOn.filter((code) => (order.get(code) ?? own) < own);
    depth.set(block.code, Math.max(-1, ...before.map((code) => depth.get(code) ?? 0)) + 1);
  }
  const readDepth = (code: string): number => depth.get(code) ?? 0;
  const rows = new Map<number, number>();
  const placed = new Map<string, Point>();
  for (const block of blocks) {
    const column = readDepth(block.code);
    const row = rows.get(column) ?? 0;
    rows.set(column, row + 1);
    placed.set(block.code, { x: CARD_MARGIN_PX + CARD_COLUMN_PX * column, y: CARD_MARGIN_PX + CARD_ROW_PX * row });
  }
  const columns = Math.max(0, ...depth.values()) + 1;
  const tallest = Math.max(0, ...rows.values());
  return {
    width: CARD_MARGIN_PX * 2 + CARD_COLUMN_PX * (columns - 1) + CARD_WIDTH_PX,
    height: CARD_MARGIN_PX * 2 + CARD_ROW_PX * Math.max(0, tallest - 1) + CARD_HEIGHT_PX,
    blocks: placed,
  };
}

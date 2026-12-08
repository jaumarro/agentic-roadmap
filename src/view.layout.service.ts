import type { ViewBlock, ViewTask } from './view.service.ts';

/** A row of the graph: one block's tasks, or the tasks outside it that it waits on; `done` of them sit in a pile. */
export type Lane = { key: string; label: string; tasks: ViewTask[]; done: number };

/** A position in the graph's own pixels, before any zoom. */
export type Point = { x: number; y: number };

/** A lane where it sits: its top and height, and its pile's centre when it has done tasks. */
export type PlacedLane = { key: string; label: string; top: number; height: number; pile: Point | null; done: number };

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

/** Each lane's tasks in columns by `spread`, tasks of one column stacked; a lane is as tall as its tallest stack. */
export function placeTasks(lanes: Lane[], spread: Spread = 'wave'): TaskLayout {
  const piles = lanes.some((lane) => lane.done > 0);
  const waves = [...new Set(lanes.flatMap((lane) => lane.tasks.map((task) => readColumn(task, spread))))].toSorted(
    (a, b) => a - b,
  );
  const labels = [...(piles ? ['done'] : []), ...waves.map((wave) => `${spread} ${wave}`)];
  const columns = labels.map((label, at) => ({ label, x: LABELS_PX + COLUMN_PX * (at + 0.5) }));
  const columnOf = (wave: number) => (piles ? 1 : 0) + waves.indexOf(wave);

  const tasks = new Map<string, Point>();
  const placed: PlacedLane[] = [];
  let top = HEADER_PX;
  for (const lane of lanes) {
    const stacks = new Map<number, number>();
    for (const task of lane.tasks) {
      const column = columnOf(readColumn(task, spread));
      const row = stacks.get(column) ?? 0;
      stacks.set(column, row + 1);
      tasks.set(task.id, { x: columns[column]?.x ?? 0, y: top + ROW_PX * (row + 0.5) });
    }
    const height = ROW_PX * Math.max(1, ...stacks.values());
    const pile = lane.done > 0 ? { x: columns[0]?.x ?? 0, y: top + ROW_PX / 2 } : null;
    placed.push({ key: lane.key, label: lane.label, top, height, pile, done: lane.done });
    top += height;
  }
  return {
    width: LABELS_PX + COLUMN_PX * columns.length + END_PX,
    height: top + END_PX,
    columns,
    lanes: placed,
    tasks,
  };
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

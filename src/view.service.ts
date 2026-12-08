import { analyze, weigh } from './roadmap.analysis.service.ts';
import { listFree } from './free.service.ts';
import { namesTask } from './next.service.ts';
import { listRows, type Row } from './query.service.ts';
import type { Chapter, Roadmap, Task } from './roadmap.model.ts';
import type { TaskState } from './state.service.ts';
import { readViewHealth, type ViewHealth } from './view.health.service.ts';

/** A task as the viewer shows it: its row, what it says, and where it sits among the others. */
export type ViewTask = Row & {
  doneWhen: string;
  lines: number | 'doc';
  commit: string | null;
  ref: string | null;
  branches: string[];
  requires: string[];
  unblocks: string[];
  /** The task next hands out. */
  next: boolean;
  /** Its place in the focus, from 1, when the focus names it by id. */
  focus: number | null;
  /** How long the longest chain of requirements up to it is, itself included; a done task has one, where it has no wave. */
  depth: number;
};

/** A block as its card, its sidebar row and its page show it. */
export type ViewBlock = {
  code: string;
  name: string;
  intro: string | null;
  /** The chapter it belongs to; null on a plan with no chapters, or for a parallel track. */
  chapter: string | null;
  track: boolean;
  /** Its place in the focus, from 1, when the focus names it by code. */
  focus: number | null;
  counts: Record<TaskState, number>;
  /** The first of its tasks free would hand out; on an unfocused track, which free skips, its first ready task. */
  next: string | null;
  /** The other blocks its tasks left still need a task of, in plan order: a requirement already done is no wait. */
  waitsOn: string[];
};

/** A requirement as an arrow from it to what needs it; critical when a delay to it moves the end of the plan. */
export type ViewEdge = { from: string; to: string; critical: boolean };

/** Everything the page draws, read once per render so every view of it agrees. */
export type View = {
  blocks: ViewBlock[];
  tasks: ViewTask[];
  edges: ViewEdge[];
  chapters: Chapter[];
  focus: string[];
  counts: Record<TaskState, number>;
  /** The tasks free to take, in the order next hands them out. */
  free: string[];
  health: ViewHealth;
};

function countStates(rows: Row[]): Record<TaskState, number> {
  const counts = { done: 0, started: 0, ready: 0, waiting: 0 };
  for (const row of rows) counts[row.state] += 1;
  return counts;
}

function readFocusRank(focus: string[], entry: string): number | null {
  const at = focus.indexOf(entry);
  return at === -1 ? null : at + 1;
}

/**
 * The edges among tasks not done that a delay would carry to the end of the plan: both ends on the critical path, and
 * the second starting the moment the first ends. Two critical tasks can share an edge that is not on the path.
 */
function readCriticalEdges(roadmap: Roadmap): Set<string> {
  const shape = analyze(roadmap);
  const byId = new Map(shape.order.map((task) => [task.id, task]));
  const critical = new Set<string>();
  for (const task of shape.order) {
    const end = shape.tasks.get(task.id);
    if (end?.float !== 0) continue;
    for (const id of task.requires) {
      const start = shape.tasks.get(id);
      const required = byId.get(id);
      if (start?.float !== 0 || required === undefined) continue;
      if (start.earliestStart + weigh(required) === end.earliestStart) critical.add(`${id}>${task.id}`);
    }
  }
  return critical;
}

function readDepths(tasks: Task[]): Map<string, number> {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const depths = new Map<string, number>();
  // A requirement met again while its own depth is being read is a cycle, which check refuses: it counts as no chain.
  const reading = new Set<string>();
  const read = (id: string): number => {
    const known = depths.get(id);
    const task = byId.get(id);
    if (known !== undefined) return known;
    if (task === undefined || reading.has(id)) return 0;
    reading.add(id);
    const depth = 1 + Math.max(0, ...task.requires.map(read));
    reading.delete(id);
    depths.set(id, depth);
    return depth;
  };
  for (const task of tasks) read(task.id);
  return depths;
}

/**
 * Everything the viewer draws, read from the plan, the repo's branches and the lines each closing commit added, by sha.
 */
export function readView(roadmap: Roadmap, branches: string[], added: Map<string, number> = new Map()): View {
  const rows = listRows(roadmap, branches, {});
  const rowOf = new Map(rows.map((row) => [row.id, row]));
  const focus = roadmap.focus ?? [];
  const free = listFree(roadmap, branches).map((task) => task.id);
  const critical = readCriticalEdges(roadmap);
  const all = roadmap.blocks.flatMap((block) => block.tasks);
  const depths = readDepths(all);
  const blockOf = new Map(roadmap.blocks.flatMap((block) => block.tasks.map((task) => [task.id, block.code])));

  const tasks = all.flatMap((task): ViewTask[] => {
    const row = rowOf.get(task.id);
    if (row === undefined) return [];
    return [
      {
        ...row,
        doneWhen: task.doneWhen,
        lines: task.lines,
        commit: task.commit ?? null,
        ref: task.ref ?? null,
        branches: branches.filter((branch) => namesTask(branch, task.id)),
        requires: task.requires.filter((id) => rowOf.has(id)),
        unblocks: all.filter((each) => each.requires.includes(task.id)).map((each) => each.id),
        next: free[0] === task.id,
        focus: readFocusRank(focus, task.id),
        depth: depths.get(task.id) ?? 1,
      },
    ];
  });
  const edges = tasks.flatMap((task) =>
    task.requires.map((id) => ({ from: id, to: task.id, critical: critical.has(`${id}>${task.id}`) })),
  );

  const chapterOf = new Map(
    (roadmap.chapters ?? []).flatMap((chapter) => chapter.blocks.map((code) => [code, chapter.name])),
  );
  const hasChapters = (roadmap.chapters ?? []).length > 0;
  const done = new Set(all.filter((task) => task.commit !== undefined).map((task) => task.id));
  const blocks = roadmap.blocks.map((block) => {
    const own = rows.filter((row) => row.block === block.code);
    const left = block.tasks.filter((task) => !done.has(task.id));
    const awaited = left.flatMap((task) => task.requires).filter((id) => !done.has(id));
    const required = new Set(awaited.map((id) => blockOf.get(id)));
    return {
      code: block.code,
      name: block.name,
      intro: block.intro ?? null,
      chapter: chapterOf.get(block.code) ?? null,
      track: hasChapters && !chapterOf.has(block.code),
      focus: readFocusRank(focus, block.code),
      counts: countStates(own),
      next: free.find((id) => blockOf.get(id) === block.code) ?? own.find((row) => row.state === 'ready')?.id ?? null,
      waitsOn: roadmap.blocks.map((each) => each.code).filter((code) => code !== block.code && required.has(code)),
    };
  });

  return {
    blocks,
    tasks,
    edges,
    chapters: roadmap.chapters ?? [],
    focus,
    counts: countStates(rows),
    free,
    health: readViewHealth(roadmap, added),
  };
}

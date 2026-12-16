import { checkChapters, readChapterOf } from './chapters.service.ts';
import { readDoneIds, ROADMAP_DIR, type Block, type Roadmap, type Task } from './roadmap.model.ts';

function countBy(values: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

function readRepeated(values: string[]): [string, number][] {
  return [...countBy(values)].filter(([, count]) => count > 1);
}

/** Each cycle once, as the path that closes it, walking the requirements depth first in the plan's order. */
function findCycles(tasks: Task[]): string[][] {
  const requires = new Map(tasks.map((task) => [task.id, task.requires]));
  const done = new Set<string>();
  const cycles: string[][] = [];
  const visit = (id: string, path: string[]) => {
    const at = path.indexOf(id);
    if (at !== -1) {
      cycles.push([...path.slice(at), id]);
      return;
    }
    if (done.has(id) || !requires.has(id)) return;
    for (const required of requires.get(id) ?? []) visit(required, [...path, id]);
    done.add(id);
  };
  for (const task of tasks) visit(task.id, []);
  return cycles;
}

/** Each block once, as first listed: a block listed twice is one problem, not every one of its tasks twice. */
function readBlocksOnce(roadmap: Roadmap): Roadmap['blocks'] {
  return roadmap.blocks.filter((block, at) => roadmap.blocks.findIndex((each) => each.code === block.code) === at);
}

/** What makes a plan unsound, as data; `describeProblem` puts one in words. */
export type Problem =
  | { kind: 'repeated-block'; block: string }
  | { kind: 'unknown-focus'; entry: string }
  | { kind: 'outside-block'; task: string; block: string }
  | { kind: 'repeated-id'; id: string; count: number }
  | { kind: 'unknown-requirement'; task: string; requires: string }
  | { kind: 'confirmed-not-required'; task: string; confirmed: string }
  | { kind: 'unknown-chapter-block'; block: string }
  | { kind: 'block-in-chapters'; block: string }
  | { kind: 'later-requirement'; task: string; requires: string; from: 'chapter' | 'track' }
  | { kind: 'cycle'; tasks: string[] }
  | { kind: 'missing-commit'; task: string; commit: string }
  | { kind: 'stale-markdown'; path: string };

/** A problem in words a person can act on. */
export function describeProblem(problem: Problem): string {
  switch (problem.kind) {
    case 'repeated-block':
      return `block ${problem.block} is listed twice`;
    case 'unknown-focus':
      return `the focus names ${problem.entry}, which is no block or task`;
    case 'outside-block':
      return `${problem.task} sits in block ${problem.block}`;
    case 'repeated-id':
      return `${problem.id} is given to ${problem.count} tasks`;
    case 'unknown-requirement':
      return `${problem.task} requires ${problem.requires}, which no task has`;
    case 'confirmed-not-required':
      return `${problem.task} confirms ${problem.confirmed}, which it does not require`;
    case 'unknown-chapter-block':
      return `a chapter names block ${problem.block}, which the plan does not list`;
    case 'block-in-chapters':
      return `block ${problem.block} is in more than one chapter`;
    case 'later-requirement': {
      const where = problem.from === 'track' ? 'a parallel track' : 'a later chapter';
      return `${problem.task} requires ${problem.requires}, from ${where}`;
    }
    case 'cycle':
      return `a cycle: ${problem.tasks.join(' → ')}`;
    case 'missing-commit':
      return `${problem.task} cites ${problem.commit}, which this repo does not have`;
    case 'stale-markdown':
      return `${problem.path} does not match ${ROADMAP_DIR}/: edit the YAML, not the Markdown, then run render`;
  }
  return problem satisfies never;
}

/** What makes the plan unsound on its own, without git. */
export function checkRoadmap(roadmap: Roadmap): Problem[] {
  const blocks = readBlocksOnce(roadmap);
  const tasks = blocks.flatMap((block) => block.tasks);
  const ids = new Set(tasks.map((task) => task.id));
  const outside = blocks.flatMap((block) =>
    block.tasks
      .filter((task) => !task.id.startsWith(`${block.code}.`))
      .map((task): Problem => ({ kind: 'outside-block', task: task.id, block: block.code })),
  );
  const unknown = tasks.flatMap((task) =>
    task.requires
      .filter((id) => !ids.has(id))
      .map((id): Problem => ({ kind: 'unknown-requirement', task: task.id, requires: id })),
  );
  // A requirement dropped later would leave its confirmation behind, to hide the question if it came back.
  const stray = tasks.flatMap((task) =>
    (task.confirmed ?? [])
      .filter((id) => !task.requires.includes(id))
      .map((id): Problem => ({ kind: 'confirmed-not-required', task: task.id, confirmed: id })),
  );
  const codes = new Set(blocks.map((block) => block.code));
  const unfocused = (roadmap.focus ?? []).filter((entry) => !codes.has(entry) && !ids.has(entry));
  return [
    ...readRepeated(roadmap.blocks.map((block) => block.code)).map(([block]): Problem => ({
      kind: 'repeated-block',
      block,
    })),
    ...unfocused.map((entry): Problem => ({ kind: 'unknown-focus', entry })),
    ...outside,
    ...readRepeated(tasks.map((task) => task.id)).map(([id, count]): Problem => ({ kind: 'repeated-id', id, count })),
    ...unknown,
    ...stray,
    ...checkChapters(roadmap, tasks),
    ...findCycles(tasks).map((cycle): Problem => ({ kind: 'cycle', tasks: cycle })),
  ];
}

/** The plan's problems in words, as the CLI prints them. */
export function describeProblems(roadmap: Roadmap): string[] {
  return checkRoadmap(roadmap).map(describeProblem);
}

// A small block is normal, so only an empty one or one too big to read warns unless roadmap.yaml says otherwise.
const BLOCK_SIZE: [number, number] = [1, 25];

function countTasks(count: number): string {
  return count === 1 ? '1 task' : `${count} tasks`;
}
const MAX_CHAIN = 5;
const MAX_BLOCKS_WAITED_ON = 3;

/** The longest run of pending tasks inside one block that ends at `id`. */
function readChain(id: string, byId: Map<string, Task>, chains: Map<string, number>): number {
  const known = chains.get(id);
  if (known !== undefined) return known;
  const task = byId.get(id);
  if (task === undefined || task.commit !== undefined) return 0;
  // A cycle, which check reports on its own, must end the walk rather than the stack: one met again counts as nothing.
  chains.set(id, 0);
  const code = id.split('.')[0];
  const inBlock = task.requires.filter((need) => need.split('.')[0] === code);
  const chain = 1 + Math.max(0, ...inBlock.map((need) => readChain(need, byId, chains)));
  chains.set(id, chain);
  return chain;
}

/** The other blocks of its own chapter that a block's pending tasks wait on; any block when there are no chapters. */
function readBlocksWaitedOn(block: Block, chapterOf: Map<string, number | null> | null): string[] {
  const own = chapterOf?.get(block.code);
  const needed = block.tasks
    .filter((task) => task.commit === undefined)
    .flatMap((task) => task.requires.map((id) => id.split('.')[0] ?? id))
    .filter((code) => code !== block.code && (chapterOf === null || chapterOf.get(code) === own));
  return [...new Set(needed)];
}

function warnOnSize(code: string, size: number, [min, max]: [number, number]): string[] {
  const tasks = countTasks(size);
  if (size > max) return [`${code} has ${tasks}, over ${max} (warnings.blockSize): split it into smaller blocks`];
  if (size < min)
    return [`${code} has ${tasks}, under ${min} (warnings.blockSize): add tasks, or merge it into another block`];
  return [];
}

function warnOnWaits(code: string, waitedOn: string[], max: number): string[] {
  if (waitedOn.length <= max) return [];
  const listed = waitedOn.join(', ');
  return [
    `${code} waits on ${waitedOn.length} blocks, over ${max} (warnings.blocksWaitedOn): ${listed}; split it so each part waits on fewer`,
  ];
}

/**
 * What makes a sound plan harder to work in parallel, without failing check: a block too small or too big, a long
 * chain of pending tasks inside a block, and a block waiting on many blocks of its chapter. Each says the limit it
 * passed, the setting that holds it, and what to do.
 */
export function warnRoadmap(roadmap: Roadmap): string[] {
  const blockSize = roadmap.warnings?.blockSize ?? BLOCK_SIZE;
  const maxChain = roadmap.warnings?.chain ?? MAX_CHAIN;
  const maxWaitedOn = roadmap.warnings?.blocksWaitedOn ?? MAX_BLOCKS_WAITED_ON;
  const blocks = readBlocksOnce(roadmap);
  const chapterOf = readChapterOf(roadmap);
  const byId = new Map(blocks.flatMap((block) => block.tasks).map((task) => [task.id, task]));
  const chains = new Map<string, number>();
  const perBlock = blocks.flatMap((block) => [
    ...warnOnSize(block.code, block.tasks.length, blockSize),
    ...warnOnWaits(block.code, readBlocksWaitedOn(block, chapterOf), maxWaitedOn),
  ]);
  const longChains = [...byId.keys()].flatMap((id) => {
    const chain = readChain(id, byId, chains);
    return chain > maxChain
      ? [
          `${id} ends a chain of ${chain} pending tasks, over ${maxChain} (warnings.chain): one session works it at a time; drop the requirements it does not need`,
        ]
      : [];
  });
  const doneFocus = listDoneFocus(roadmap).map(
    (entry) => `the focus names ${entry}, which is done: set it again with focus, or focus --clear`,
  );
  return [...perBlock, ...longChains, ...doneFocus];
}

/**
 * The focus entries with no work left: a done task, or a block whose tasks are all done. The focus is kept as written,
 * since a close that rewrote it would make two branches closing focused tasks conflict on roadmap.yaml.
 */
export function listDoneFocus(roadmap: Roadmap): string[] {
  const done = readDoneIds(roadmap);
  const blocks = readBlocksOnce(roadmap);
  return (roadmap.focus ?? []).filter((entry) => {
    const block = blocks.find((each) => each.code === entry);
    // A block with no tasks yet is focused for the tasks to come.
    if (block !== undefined) return block.tasks.length > 0 && block.tasks.every((task) => done.has(task.id));
    return done.has(entry);
  });
}

/** The done tasks whose commit `hasCommit` does not find. */
export function findMissingCommits(roadmap: Roadmap, hasCommit: (sha: string) => boolean): Problem[] {
  return readBlocksOnce(roadmap)
    .flatMap((block) => block.tasks)
    .flatMap((task): Problem[] =>
      task.commit === undefined || hasCommit(task.commit)
        ? []
        : [{ kind: 'missing-commit', task: task.id, commit: task.commit }],
    );
}

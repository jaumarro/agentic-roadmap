#!/usr/bin/env node
import { readFileSync, realpathSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readNextId } from './task.id.policy.ts';
import { addTask } from './task.add.writer.ts';
import { type Command, readCommand, readHelp, USAGE } from './args.parser.ts';
import { readPlanTable } from './plan-table.parser.ts';
import { addRows } from './task.batch.writer.ts';
import {
  checkRoadmap,
  describeProblem,
  describeProblems,
  findMissingCommits,
  listDoneFocus,
  warnRoadmap,
} from './check.service.ts';
import { countTasks, renderComparison, renderDelta, renderHealth } from './health.view.ts';
import { compareHealth } from './health.compare.service.ts';
import { closeTask } from './task.close.writer.ts';
import { dropTask } from './task.drop.writer.ts';
import { changeRequires } from './task.requires.writer.ts';
import { splitTask } from './task.split.writer.ts';
import {
  listAllBranches,
  isShallow,
  readKnownCommits,
  readBase,
  readLastWorkCommit,
  readAddedByCommit,
  readAddedLines,
  readCommonDir,
  readInWorktrees,
  readOnBranches,
  readStaged,
  resolveCommit,
} from './git.adapter.ts';
import { renderMermaid } from './graph.mermaid.view.ts';
import { readGraph } from './graph.service.ts';
import { installHook } from './hook.installer.ts';
import { withLock } from './lock.adapter.ts';
import { setFocus } from './focus.writer.ts';
import { listFree, listInProgress } from './free.service.ts';
import { measureEstimates } from './health.estimates.service.ts';
import { measureHealth } from './health.service.ts';
import { simulateSessions } from './health.sessions.service.ts';
import { installMergeDriver, runMergeDriver } from './merge-driver.installer.ts';
import { addBlock, addBlockUndoably } from './block.writer.ts';
import { readChapterOf } from './chapters.service.ts';
import { installSkill } from './skill.installer.ts';
import { listRows, measureProgress, sortByWave, STATES } from './query.service.ts';
import { checkMarkdown, syncMarkdown, writeMarkdown } from './markdown.writer.ts';
import { ROADMAP_DIR, RoadmapError, type Roadmap } from './roadmap.model.ts';
import { findRoot, initRoadmap, readRoadmap } from './roadmap.repository.ts';
import { readStagedRoadmap, readRoadmapAt } from './roadmap.git.repository.ts';
import { describeTask, explainWait, readStates, type TaskState } from './state.service.ts';
import { renderPage, renderProblemPage } from './view.page.view.ts';
import { openBrowser, serveOnFirstFree } from './view.server.adapter.ts';
import { readView } from './view.service.ts';
import {
  describeNothingReady,
  renderFree,
  renderInProgress,
  renderList,
  renderProgress,
  renderShown,
  renderWaves,
  renderWhy,
} from './terminal.view.ts';

function readVersion(): string {
  const manifest: unknown = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const version = manifest !== null && typeof manifest === 'object' && 'version' in manifest ? manifest.version : '';
  return String(version);
}

// The plan has to be on the base branch before a task's branch can mark anything started.
const AFTER_INIT = `Start a block with add-block ABC "Its name", give it tasks with add, then commit roadmap/ on your base branch,
as «docs: start the roadmap». Each task then gets its own branch from there, named after it, as abc-1/short-slug.
The example block GET walks you through it; delete it, and GET from roadmap.yaml, once its two tasks are done.
`;

/** What a command reads from and writes to: where it runs, its environment, its answer, and its errors. */
export type Io = {
  cwd: string;
  env: Record<string, string | undefined>;
  out: (text: string) => void;
  err: (text: string) => void;
};

function readLines(value: string | undefined, flag = '--lines'): number | 'doc' {
  if (value === 'doc') return value;
  const lines = Number(value);
  if (value === undefined || !Number.isInteger(lines) || lines <= 0) {
    throw new RoadmapError(`${flag} is a positive whole number, or doc.`);
  }
  return lines;
}

/** Keeps the Markdown current after a change already written; if it can't, says so, as a retry would repeat the change. */
function syncAfterChange(root: string, roadmap: Roadmap, done: string): void {
  try {
    syncMarkdown(root, roadmap);
  } catch (error) {
    if (!(error instanceof RoadmapError)) throw error;
    throw new RoadmapError(
      `${done} ${error.message} Fix that and run render; the change is made, so do not repeat it.`,
    );
  }
}

/** Block `code`'s file as every branch has it committed and every other worktree has it, committed or not. */
function readElsewhere(root: string, code: string, branches: string[]): string[] {
  const path = `${ROADMAP_DIR}/${code}.yaml`;
  // `./` reads a branch's file from the roadmap's folder, not the repo's top, as when roadmap/ sits in a subfolder.
  return [...readOnBranches(root, `./${path}`, branches), ...readInWorktrees(root, path)];
}

/** What holds the ids block `code` has given out: its file elsewhere, and the lines its history ever added. */
function readTaken(root: string, code: string, branches: string[]): string[] {
  return [...readElsewhere(root, code, branches), readAddedLines(root, `${ROADMAP_DIR}/${code}.yaml`)];
}

/** Adds a plan's table of tasks in one go; `-` reads the plan from stdin. */
function addFrom(root: string, from: string, out: Io['out']): void {
  let text: string;
  try {
    text = readFileSync(from === '-' ? 0 : from, 'utf8');
  } catch {
    throw new RoadmapError(`Could not read ${from}.`);
  }
  const rows = readPlanTable(text);
  const roadmap = readSoundRoadmap(root);
  const branches = listAllBranches(root);
  const added = addRows(root, roadmap, rows, (code) => readTaken(root, code, branches));
  const after = readRoadmap(root);
  const count = countTasks(added.length);
  syncAfterChange(root, after, `Added ${count}.`);
  out(`Added ${count}:\n${added.map((each) => `  ${each.id} · ${each.title}\n`).join('')}`);
  out(renderDelta(compareHealth('before', measureHealth(roadmap), measureHealth(after))));
}

/** Adds a task with the id the tool picks; the plan is checked with it before anything is written. */
/** What to tell of a block no chapter holds, which next and free pass over; nothing of any other. */
function describeChapterless(roadmap: Roadmap, code: string): string {
  if (readChapterOf(roadmap)?.get(code) !== null) return '';
  return `${code} is in no chapter, so next and free leave it out: add it to one in roadmap.yaml, or focus it.\n`;
}

/** The plan with block `code` started under `name`, and how to take the block out again. */
function startBlock(root: string, roadmap: Roadmap, code: string, name: string): { plan: Roadmap; undo: () => void } {
  if (roadmap.blocks.some((block) => block.code === code)) {
    throw new RoadmapError(`The plan already has ${code}: leave --new-block out to add to it.`);
  }
  const readOthers = () => readElsewhere(root, code, listAllBranches(root));
  const undo = addBlockUndoably(root, roadmap, code, name.trim(), readOthers);
  return { plan: readRoadmap(root), undo };
}

function add(root: string, command: Command, out: Io['out']): void {
  if (command.from !== undefined) {
    if (command.operands.length > 0) throw new RoadmapError('add takes a block and a title, or --from, not both.');
    if (command.newBlock !== undefined) {
      throw new RoadmapError('--new-block goes with a block and a title, not with --from.');
    }
    addFrom(root, command.from, out);
    return;
  }
  const [code, title] = command.operands;
  if (code === undefined || title === undefined || title.trim() === '') {
    throw new RoadmapError('Say the block and the title: add <BLOCK> <TITLE>.');
  }
  if (command.doneWhen === undefined || command.doneWhen.trim() === '') {
    throw new RoadmapError('Say when it is done: --done-when TEXT, checkable by a command, a test or a screen.');
  }
  const lines = readLines(command.lines);
  const required = readIds(command.requires);
  if (command.ref?.trim() === '') throw new RoadmapError('--ref needs text: a link, or a section of a document.');
  const ref = command.ref === undefined ? {} : { ref: command.ref.trim() };
  const before = readSoundRoadmap(root);
  const isNew = !before.blocks.some((block) => block.code === code);
  if (isNew && command.newBlock === undefined) {
    throw new RoadmapError(`No block ${code} in this roadmap: start it here with --new-block "Its name".`);
  }
  const started = command.newBlock === undefined ? undefined : startBlock(root, before, code, command.newBlock);
  const roadmap = started?.plan ?? before;
  const task = { title: title.trim(), requires: required, doneWhen: command.doneWhen.trim(), lines, ...ref };
  let id: string;
  try {
    id = readNextId(roadmap, code, readTaken(root, code, listAllBranches(root)));
    addTask(root, roadmap, code, id, task);
  } catch (error) {
    started?.undo();
    throw error;
  }
  const added = readRoadmap(root);
  syncAfterChange(root, added, `Added ${id}.`);
  if (started !== undefined) out(`Started ${code} in ${ROADMAP_DIR}/${code}.yaml.\n`);
  out(`Added ${id} · ${title.trim()} to ${ROADMAP_DIR}/${code}.yaml.\n`);
  if (started !== undefined) out(describeChapterless(added, code));
  out(renderDelta(compareHealth('before', measureHealth(before), measureHealth(added))));
}

function readIds(given: string | undefined): string[] {
  return (given ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

/** Adds and drops requirements of a task; the plan is checked with the change before anything is written. */
function requires(root: string, command: Command, out: Io['out']): void {
  const id = readTaskId(command);
  const added = readIds(command.add);
  const dropped = readIds(command.drop);
  if (added.length === 0 && dropped.length === 0) {
    throw new RoadmapError('Say what changes: requires <ID> --add ID,ID, --drop ID,ID, or both.');
  }
  const roadmap = readSoundRoadmap(root);
  const left = changeRequires(root, roadmap, id, added, dropped);
  const after = readRoadmap(root);
  const shown = left.length === 0 ? 'nothing' : left.join(', ');
  syncAfterChange(root, after, `${id} now requires ${shown}.`);
  out(`${id} now requires ${shown}. Commit it as «docs: plan ${id}».\n`);
  out(renderDelta(compareHealth('before', measureHealth(roadmap), measureHealth(after))));
}

function readSize(lines: number | 'doc'): string {
  return lines === 'doc' ? 'a document' : `~${lines} lines`;
}

/** Splits a task in two with the id the tool picks for the second part; the plan is checked with it first. */
function split(root: string, command: Command, out: Io['out']): void {
  const [id, title] = command.operands;
  if (id === undefined || title === undefined || title.trim() === '') {
    throw new RoadmapError('Say the task and the second part: split <ID> <TITLE> --done-when TEXT --lines N|doc.');
  }
  if (command.doneWhen === undefined || command.doneWhen.trim() === '') {
    throw new RoadmapError('Say when the second part is done: --done-when TEXT.');
  }
  const part = { title: title.trim(), doneWhen: command.doneWhen.trim(), lines: readLines(command.lines) };
  const keep = command.keep === undefined ? undefined : readLines(command.keep, '--keep');
  const roadmap = readSoundRoadmap(root);
  // The block comes from the plan, not from the id as typed, which names the files read for the next free id.
  const code = roadmap.blocks.find((block) => block.tasks.some((task) => task.id === id))?.code;
  if (code === undefined) throw new RoadmapError(`No task ${id} in this roadmap.`);
  const secondId = readNextId(roadmap, code, readTaken(root, code, listAllBranches(root)));
  const done = splitTask(root, roadmap, id, secondId, part, keep);
  const after = readRoadmap(root);
  syncAfterChange(root, after, `Split ${id} into ${id} and ${secondId}.`);
  const kept = readSize(done.first.lines);
  out(`Split ${id}: it keeps ${kept}, and ${secondId} · ${part.title}, after it, is ${readSize(part.lines)}.\n`);
  if (done.moved.length > 0) out(`What waited on ${id} now waits on ${secondId}: ${done.moved.join(', ')}.\n`);
  out(`Review ${id}'s «Done when» in ${ROADMAP_DIR}/${code}.yaml, then commit it as «docs: plan ${id}».\n`);
  out(renderDelta(compareHealth('before', measureHealth(roadmap), measureHealth(after))));
}

/** Removes a task left to do that nothing requires; the plan is checked without it before anything is written. */
function drop(root: string, command: Command, out: Io['out']): void {
  const id = readTaskId(command);
  const roadmap = readSoundRoadmap(root);
  const { task, block } = dropTask(root, roadmap, id);
  const after = readRoadmap(root);
  syncAfterChange(root, after, `Dropped ${id}.`);
  out(`Dropped ${id} · ${task.title} from ${ROADMAP_DIR}/${block}.yaml. Commit it as «docs: drop ${id}».\n`);
  out(renderDelta(compareHealth('before', measureHealth(roadmap), measureHealth(after))));
}

/** The commits the plan's tasks were closed with, which its estimates are told by. */
function listClosing(roadmap: Roadmap): string[] {
  return roadmap.blocks.flatMap((block) => block.tasks.flatMap((task) => task.commit ?? []));
}

/** The plan's health; with `--strict`, a plan with any problem fails, for a check to gate on. */
function health(root: string, command: Command, out: Io['out']): number {
  if (command.sessions !== undefined && command.against !== undefined) {
    throw new RoadmapError('health takes --sessions or --against, not both.');
  }
  const count = command.sessions === undefined ? undefined : Number(command.sessions);
  if (count !== undefined && (!Number.isInteger(count) || count <= 0)) {
    throw new RoadmapError('--sessions is a positive whole number of sessions.');
  }
  const roadmap = readSoundRoadmap(root);
  const measured = measureHealth(roadmap);
  if (command.against !== undefined) {
    const before = measureHealth(readRoadmapAt(root, command.against));
    const comparison = compareHealth(command.against, before, measured);
    out(command.json ? `${JSON.stringify(comparison, null, 2)}\n` : renderComparison(comparison));
    return command.strict && comparison.worse.length > 0 ? 1 : 0;
  }
  const estimates = measureEstimates(roadmap, readAddedByCommit(root, listClosing(roadmap)));
  const sessions = count === undefined ? undefined : simulateSessions(roadmap, count);
  const data = { ...measured, estimates, ...(sessions === undefined ? {} : { sessions }) };
  out(command.json ? `${JSON.stringify(data, null, 2)}\n` : renderHealth(measured, sessions, estimates));
  return command.strict && measured.problems.length > 0 ? 1 : 0;
}

function isState(value: string): value is TaskState {
  return STATES.some((state) => state === value);
}

function list(root: string, command: Command, out: Io['out']): void {
  const { block, state } = command;
  if (state !== undefined && !isState(state)) throw new RoadmapError(`--state is one of ${STATES.join(', ')}.`);
  const roadmap = readSoundRoadmap(root);
  if (block !== undefined && !roadmap.blocks.some((each) => each.code === block)) {
    throw new RoadmapError(`No block ${block} in this roadmap.`);
  }
  if (command.by !== undefined && command.by !== 'block' && command.by !== 'wave') {
    throw new RoadmapError('--by is block or wave.');
  }
  const all = listRows(roadmap, listAllBranches(root), { block, state });
  const byWave = command.by === 'wave';
  const rows = byWave ? sortByWave(all, roadmap.focus ?? []) : all;
  if (command.json) {
    out(`${JSON.stringify(rows, null, 2)}\n`);
    return;
  }
  out(byWave ? renderWaves(rows) : renderList(roadmap, rows));
}

/** The dependency graph, as Mermaid for a person or a renderer and as JSON for an agent. */
function graph(root: string, command: Command, out: Io['out']): number {
  if (command.mermaid && command.json) throw new RoadmapError('graph takes --mermaid or --json, not both.');
  const roadmap = readSoundRoadmap(root);
  const shown = readGraph(roadmap, listAllBranches(root), command.all);
  out(command.json ? `${JSON.stringify(shown, null, 2)}\n` : renderMermaid(roadmap, shown));
  return 0;
}

// A port few other tools take by default.
const VIEW_PORT = 4747;
// How many ports from there view tries, so a second roadmap's viewer finds the next one free.
const VIEW_PORTS_TRIED = 20;

function readPort(given: string | undefined): number | undefined {
  if (given === undefined) return undefined;
  const port = Number(given);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new RoadmapError('--port is a whole number from 1 to 65535.');
  return port;
}

function describePorts(ports: number[]): string {
  const [first] = ports;
  const last = ports.at(-1);
  return ports.length === 1 ? `Port ${first} is` : `Ports ${first} to ${last} are`;
}

/** The plan in the browser: printed once with --html, else served on this machine and followed as it changes. */
function view(root: string, command: Command, io: Io): void {
  const name = basename(root);
  // A commit's lines never change, so a served page asks git again only when the plan's closing commits do.
  let known = { shas: '', added: new Map<string, number>() };
  const readAdded = (roadmap: Roadmap): Map<string, number> => {
    const closing = listClosing(roadmap);
    const shas = closing.join(' ');
    if (shas !== known.shas) known = { shas, added: readAddedByCommit(root, closing) };
    return known.added;
  };
  const read = () => {
    const roadmap = readSoundRoadmap(root);
    return readView(roadmap, listAllBranches(root), readAdded(roadmap));
  };
  if (command.html) {
    if (command.open || command.port !== undefined)
      throw new RoadmapError('view --html prints the page and serves nothing, so it takes neither --open nor --port.');
    io.out(renderPage(read(), { name, nonce: '', live: false }));
    return;
  }
  // What is wrong with the plan, when check refuses it or it cannot be read: the page shows that in place of the plan.
  const readProblems = (): string[] => {
    try {
      return describeProblems(readRoadmap(root));
    } catch (error) {
      if (!(error instanceof RoadmapError)) throw error;
      return [error.message];
    }
  };
  const draw = (nonce: string): string => {
    const problems = readProblems();
    const meta = { name, nonce, live: true };
    return problems.length > 0 ? renderProblemPage(problems, meta) : renderPage(read(), meta);
  };
  const source = {
    render: draw,
    read: () => draw(''),
    report: (reason: string) => io.err(`${reason}\n`),
  };
  const given = readPort(command.port);
  const ports = given === undefined ? Array.from({ length: VIEW_PORTS_TRIED }, (_, at) => VIEW_PORT + at) : [given];
  const start = async (): Promise<string> => {
    const server = await serveOnFirstFree(source, ports);
    if (server === null) throw new RoadmapError(`${describePorts(ports)} taken; pass another with --port.`);
    return server.url;
  };
  start().then(
    (url) => {
      io.out(
        `Viewing ${name}'s roadmap at ${url}\nIt follows the plan and the branches as they change; Ctrl-C stops it.\n`,
      );
      if (command.open) openBrowser(url);
    },
    (error: unknown) => {
      const refused = error instanceof Error && 'code' in error && error.code === 'EACCES';
      const raw = error instanceof Error ? error.message : String(error);
      const reason = refused ? `This user may not listen on port ${ports[0]}; pass another with --port.` : raw;
      io.err(`${reason}\n`);
      process.exitCode = 1;
    },
  );
}

function readTaskId(command: Command): string {
  const [id] = command.operands;
  if (id === undefined) throw new RoadmapError(`Say which task: ${command.name ?? ''} <ID>.`);
  return id;
}

function show(root: string, command: Command, out: Io['out']): void {
  const id = readTaskId(command);
  const shown = describeTask(readSoundRoadmap(root), listAllBranches(root), id);
  if (shown === null) throw new RoadmapError(`No task ${id} in this roadmap.`);
  out(command.json ? `${JSON.stringify(shown, null, 2)}\n` : renderShown(shown));
}

function why(root: string, command: Command, out: Io['out']): void {
  const id = readTaskId(command);
  const roadmap = readSoundRoadmap(root);
  const branches = listAllBranches(root);
  const state = readStates(roadmap, branches).get(id);
  if (state === undefined) throw new RoadmapError(`No task ${id} in this roadmap.`);
  const waitsOn = explainWait(roadmap, branches, id);
  out(command.json ? `${JSON.stringify({ id, state, waitsOn }, null, 2)}\n` : renderWhy(id, state, waitsOn));
}

function listProblems(problems: string[]): string {
  return problems.map((problem) => `  ${problem}\n`).join('');
}

/** The plan read under `root`, refused with its problems when it is not sound. */
function readSoundRoadmap(root: string): Roadmap {
  const roadmap = readRoadmap(root);
  const problems = describeProblems(roadmap);
  if (problems.length > 0) {
    throw new RoadmapError(`The plan has problems; fix them first:\n${listProblems(problems).trimEnd()}`);
  }
  return roadmap;
}

/** The task to take, never one a branch already started, then the others ready and those in progress. */
function next(root: string, command: Command, out: Io['out']): void {
  const roadmap = readSoundRoadmap(root);
  const branches = listAllBranches(root);
  const [first, ...rest] = listFree(roadmap, branches);
  const inProgress = listInProgress(roadmap, branches);
  if (command.json) {
    out(`${JSON.stringify({ next: first ?? null, ready: rest, inProgress }, null, 2)}\n`);
    return;
  }
  if (first === undefined) {
    out(`${describeNothingReady(roadmap)}\n${renderInProgress(inProgress)}`);
    return;
  }
  out(`Next: ${first.id} · ${first.title}\n  Done when: ${first.doneWhen}\n`);
  out(`  Start it on a branch named ${first.branchPrefix}…\n`);
  if (rest.length > 0) out(`\nAlso ready:\n${rest.map((task) => `  ${task.id} · ${task.title}\n`).join('')}`);
  out(renderInProgress(inProgress));
}

/** The first N free tasks, one per session; three unless told. */
function free(root: string, command: Command, out: Io['out']): void {
  const [given] = command.operands;
  const count = given === undefined ? 3 : Number(given);
  if (!Number.isInteger(count) || count <= 0) throw new RoadmapError('free takes a positive whole number of tasks.');
  const roadmap = readSoundRoadmap(root);
  const tasks = listFree(roadmap, listAllBranches(root));
  if (command.json) {
    out(`${JSON.stringify(tasks.slice(0, count), null, 2)}\n`);
    return;
  }
  out(renderFree(tasks, count, measureHealth(roadmap).width));
}

/** Sets the focus, or clears it; read without the sound check, so a focus gone stale can still be replaced. */
function focus(root: string, command: Command, out: Io['out']): void {
  if (command.clear && command.operands.length > 0) throw new RoadmapError('focus takes blocks and tasks, or --clear.');
  if (!command.clear && command.operands.length === 0) {
    throw new RoadmapError('Say what to take first: focus <CODE|ID>..., or focus --clear.');
  }
  setFocus(root, readRoadmap(root), command.operands);
  syncAfterChange(root, readRoadmap(root), 'Changed the focus.');
  const said = command.clear ? 'Cleared the focus' : `The focus is ${command.operands.join(', ')}`;
  out(`${said}. Commit ${ROADMAP_DIR}/roadmap.yaml as «docs: focus the plan».\n`);
}

function close(root: string, command: Command, out: Io['out']): void {
  const [id] = command.operands;
  if (id === undefined) throw new RoadmapError('Say which task to close: close <ID>.');
  if (command.commit === '') throw new RoadmapError('--commit needs a commit.');
  const roadmap = readSoundRoadmap(root);
  // The task comes first: a missing one is the error to give, not the commit that would have closed it.
  if (!roadmap.blocks.some((block) => block.tasks.some((task) => task.id === id))) {
    throw new RoadmapError(`No task ${id} in this roadmap.`);
  }
  const { base } = roadmap;
  // A base that names nothing would leave close no bound, free to take another task's work.
  if (base !== undefined && resolveCommit(root, base) === null) {
    throw new RoadmapError(`base: ${base} in roadmap.yaml names no branch here.`);
  }
  // With no base to bound it, the search would reach back into history older than the task.
  if (command.commit === undefined && readBase(root, base) === null) {
    throw new RoadmapError(
      'close cannot tell which branch tasks start from: set base: in roadmap.yaml, or pass --commit.',
    );
  }
  const task = roadmap.blocks.flatMap((block) => block.tasks).find((each) => each.id === id);
  const revision = command.commit ?? readLastWorkCommit(root, id, base, task?.lines === 'doc');
  if (revision === null) throw new RoadmapError('No commit to close it with: commit the work first, or pass --commit.');
  // A branch, a tag or HEAD is written as the commit it names today, which a later move cannot change.
  const sha = resolveCommit(root, revision);
  if (sha === null) throw new RoadmapError(`This repo has no commit ${revision}.`);
  const code = closeTask(root, roadmap, id, sha, command.commit !== undefined);
  const after = readRoadmap(root);
  syncAfterChange(root, after, `Closed ${id} with ${sha}.`);
  if (task?.commit === undefined) {
    out(`Closed ${id} with ${sha} in roadmap/${code}.yaml. Commit it as «docs: close ${id}».\n`);
  } else {
    out(`${id} was done with ${task.commit}; it is now done with ${sha} in roadmap/${code}.yaml.\n`);
  }
  const finished = listDoneFocus(after).filter((entry) => entry === id || entry === code);
  if (finished.length > 0) {
    out(`The focus still names ${finished.join(' and ')}, now done: set it again with focus, or focus --clear.\n`);
  }
}

function check(root: string, command: Command, out: Io['out']): number {
  const roadmap = command.staged ? readStagedRoadmap(root) : readRoadmap(root);
  const readMarkdown = command.staged ? readStaged : undefined;
  const cited = roadmap.blocks.flatMap((block) => block.tasks.flatMap((task) => (task.commit ? [task.commit] : [])));
  const known = readKnownCommits(root, cited);
  const missing = findMissingCommits(roadmap, (sha) => known.has(sha));
  // A shallow clone, as CI checks out, lacks old history: a commit it cannot see may well exist.
  const shallow = missing.length > 0 && isShallow(root);
  const unseen = shallow ? [`this clone is shallow, so ${missing.length} cited commits went unchecked`] : [];
  const problems = [
    ...checkRoadmap(roadmap),
    ...(shallow ? [] : missing),
    ...checkMarkdown(root, roadmap, readMarkdown),
  ];
  const warnings = [...unseen, ...warnRoadmap(roadmap)];
  const sound = problems.length === 0;
  if (command.json) {
    out(`${JSON.stringify({ sound, problems, warnings }, null, 2)}\n`);
    return sound ? 0 : 1;
  }
  const described = problems.map(describeProblem);
  out(sound ? 'The plan is sound.\n' : `The plan has problems:\n${listProblems(described)}`);
  if (warnings.length > 0) out(`Warnings, which do not fail it:\n${listProblems(warnings)}`);
  return sound ? 0 : 1;
}

/** Runs `work`, which reads the plan and writes it, as one step for every session sharing the repo; outside one, none is. */
function withPlanLock<T>(root: string, work: () => T): T {
  const gitDir = readCommonDir(root);
  return gitDir === null ? work() : withLock(gitDir, work);
}

/** Runs one command with `args`; the exit code it ends with. */
export function run(args: string[], io: Io): number {
  try {
    const command = readCommand(args, io.env);
    const given = command.root === undefined ? undefined : resolve(io.cwd, command.root);
    const root = () => findRoot(io.cwd, given);
    if (command.version) {
      io.out(`${readVersion()}\n`);
      return 0;
    }
    if (command.help) {
      io.out(readHelp(command.name));
      return 0;
    }
    switch (command.name) {
      case 'init':
        io.out(`Started a roadmap in ${initRoadmap(given ?? io.cwd)}.\n${AFTER_INIT}`);
        return 0;
      case 'next':
        next(root(), command, io.out);
        return 0;
      case 'free':
        free(root(), command, io.out);
        return 0;
      case 'focus': {
        const at = root();
        withPlanLock(at, () => focus(at, command, io.out));
        return 0;
      }
      case 'close': {
        const at = root();
        withPlanLock(at, () => close(at, command, io.out));
        return 0;
      }
      case 'check':
        return check(root(), command, io.out);
      case 'render': {
        const at = root();
        io.out(`Wrote ${writeMarkdown(at, readSoundRoadmap(at))}.\n`);
        return 0;
      }
      case 'status': {
        const progress = measureProgress(readSoundRoadmap(root()));
        io.out(command.json ? `${JSON.stringify(progress, null, 2)}\n` : renderProgress(progress));
        return 0;
      }
      case 'show':
        show(root(), command, io.out);
        return 0;
      case 'why':
        why(root(), command, io.out);
        return 0;
      case 'list':
        list(root(), command, io.out);
        return 0;
      case 'graph':
        return graph(root(), command, io.out);
      case 'view':
        view(root(), command, io);
        return 0;
      case 'install-hook':
        io.out(`Commits that touch the plan now run check --staged first; the hook is ${installHook(root())}.\n`);
        return 0;
      case 'install-merge-driver':
        io.out(`git now merges roadmap/*.yaml task by task; the attribute is in ${installMergeDriver(root())}.\n`);
        return 0;
      case 'install-skill':
        io.out(`Installed the roadmap-workflow skill in ${installSkill(root())}.\n`);
        return 0;
      case 'merge-block': {
        // Git runs this itself, with the three versions' paths: see install-merge-driver.
        const [base = '', ours = '', theirs = ''] = command.operands;
        const result = runMergeDriver(base, ours, theirs);
        if (!result.merged) io.err(`agentic-roadmap could not merge it: ${result.why}.\n`);
        return result.merged ? 0 : 1;
      }
      case 'add': {
        // A plan's path is from where the command runs, as the shell completed it, not from the roadmap.
        const from = command.from === undefined || command.from === '-' ? command.from : resolve(io.cwd, command.from);
        const at = root();
        withPlanLock(at, () => add(at, { ...command, from }, io.out));
        return 0;
      }
      case 'add-block': {
        const [code = '', name = ''] = command.operands;
        if (command.operands.length < 2) throw new RoadmapError('Say the block: add-block <CODE> <NAME>.');
        const at = root();
        const { file, after } = withPlanLock(at, () => {
          const readOthers = () => readElsewhere(at, code, listAllBranches(at));
          const written = addBlock(at, readRoadmap(at), code, name.trim(), readOthers);
          const plan = readRoadmap(at);
          syncAfterChange(at, plan, `Started ${code}.`);
          return { file: written, after: plan };
        });
        io.out(
          `Started ${code} in ${file}. Add its tasks with add ${code} "…", then commit it as «docs: plan ${code}».\n`,
        );
        io.out(describeChapterless(after, code));
        return 0;
      }
      case 'requires': {
        const at = root();
        withPlanLock(at, () => requires(at, command, io.out));
        return 0;
      }
      case 'split': {
        const at = root();
        withPlanLock(at, () => split(at, command, io.out));
        return 0;
      }
      case 'drop': {
        const at = root();
        withPlanLock(at, () => drop(at, command, io.out));
        return 0;
      }
      case 'health':
        return health(root(), command, io.out);
      case undefined:
        io.out(USAGE);
        return 0;
      case 'help':
        io.out(readHelp(command.operands[0]));
        return 0;
      default:
        io.err(`Unknown command: ${command.name}\n${USAGE}`);
        return 1;
    }
  } catch (error) {
    if (!(error instanceof RoadmapError)) throw error;
    io.err(`${error.message}\n`);
    return 1;
  }
}

/** Whether this file is the one node was started with: through a symlink too, as package managers install binaries. */
function isEntryPoint(): boolean {
  const started = process.argv[1];
  return started !== undefined && realpathSync(started) === realpathSync(fileURLToPath(import.meta.url));
}

if (isEntryPoint()) {
  // A reader that stops early, as `| head -1`, closes the pipe: what is left unread is not a failure.
  process.stdout.on('error', (error: NodeJS.ErrnoException) => {
    if (error.code !== 'EPIPE') throw error;
    process.exit(process.exitCode ?? 0);
  });
  const io: Io = {
    cwd: process.cwd(),
    env: process.env,
    out: (text) => process.stdout.write(text),
    err: (text) => process.stderr.write(text),
  };
  process.exitCode = run(process.argv.slice(2), io);
}

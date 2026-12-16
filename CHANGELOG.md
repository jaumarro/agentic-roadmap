# Changelog

Each version's changes, newest first. The version follows [semver](https://semver.org): while it is 0.x, a minor
version may break the YAML, a command or its `--json` output, and a patch never does.

## Unreleased

- `view` keeps the open task's chain lit in the graph, what it waits on and what waits on it, until the task is shut.
  Hovering another task lights that one's chain while the pointer stays on it.

## 0.9.1

- `check`'s warnings, in its output and in `check --json`'s `warnings`, are reworded to say the limit each passed, the
  `warnings.*` setting that holds it, and what to do: `SCH waits on TLG, CLN, IDN, AUD` now reads
  `SCH waits on 4 blocks, over 3 (warnings.blocksWaitedOn): TLG, CLN, IDN, AUD; split it so each part waits on fewer`.
- `view` marks each notice by how serious it is: a `check` error stays red with a warning sign, a `health` problem is
  amber, and a `check` warning is grey with an info sign. The header's count takes the mark of the most serious, so a
  plan with only warnings no longer shows a red alert.

## 0.9.0

- `add <BLOCK> <TITLE> … --new-block NAME` starts a block the plan does not have and adds its first task in one
  command. It is refused for a block the plan has, and a task that is refused leaves no block behind. `add` to a block
  that is missing now says so with the flag to pass.
- `view` keeps a lane in the plan's graph for a block with no tasks yet, marked «no tasks yet», so a block just started
  shows before its first task. A plan of such blocks alone draws them, where it said every task was done.

## 0.8.0

- `view [--port N] [--open] [--html]` serves the plan as a page on this machine: each block's tasks as dots in waves
  with the critical path lit, the blocks as cards, a board and a sortable table, and a panel per task with the command
  that moves it on. The graph piles the done tasks, or under All draws every task as a dot. A Health page shows what
  `health` measures and what it and `check` warn of, with a callout on the block or the task each is about; a plan
  `check` refuses shows its errors in place of the plan. Open pages follow the plan and the branches as they change.
  `--html` prints one static page.
- A command that writes the plan keeps a file's Windows line endings, and the lines of a folded scalar (`>-`) it did
  not change.
- `health` says how far estimates fell from the work: an `Estimates` line, and `estimates` in `health --json`, compare
  each closed task's `lines` with the lines its commit added, over the plan and by block. The library exports
  `measureEstimates`.
- `add` and `split` never give out an ID the block's git history once held: a task deleted from the plan keeps its ID
  from coming back.
- Works on git older than 2.31: `add` takes its lock and `install-hook` finds the repo without `--path-format`.
- `health`'s Width line and `add --from` count one task as "1 task".
- `drop <ID>` removes a task left to do from the plan; it refuses a done task, one other tasks require, naming them,
  and one the focus names.
- `view`'s Health page gives the estimates `health` prints: the plan's ratio of lines added over lines estimated and
  each block's, or one line saying there is nothing to compare.

## 0.7.1

- A bottleneck within the size cap reads shorter, as "LOG.4 blocks 60 % of the rest of the work while it waits, within
  the size cap: see the questions above".

## 0.7.0

- Breaking: in `health --json`, a bottleneck's `large` is true only over the size cap, where it was over half of it.
  A bottleneck within the cap is no longer told "split it": its problem points at the dependency questions when one
  asks about it, which `asked` says. When the plan is a queue, such a bottleneck is not reported, as the queue problem
  already covers it.
- `health` shows up to five dependency questions, where it showed three, and says how many more `--json` lists.
- `health --sessions N` says about how many sessions reach the critical path, as "~6 reach it" or "~4 are enough", and
  `--json` gives it as `enough`. Its line is reworded, and idle reads the same in both forms, as "idle 20 %".

## 0.6.0

- `requires <ID> --add ID,ID --drop ID,ID` adds and drops requirements of a task, keeping the file's comments. It
  refuses a change that leaves the plan unsound and ends with the health delta.
- `split <ID> <TITLE> --done-when TEXT --lines N|doc` splits a pending task in two. The ID stays with the first part,
  the second comes after it with a new ID, and every task that required the original now requires the second.
- `health --sessions N` adds how long N sessions take to work the plan and how much of that time they sit idle, as a
  line of text and as `sessions` in `--json`. The library exports it as `simulateSessions`.

## 0.5.0

- `list --by wave` shows each task's slack, as `(slack ~70 lines)`: the lines of work it can slip by without the plan
  taking longer. `list --json` gives it as `slack`.
- `health` asks about the requirements whose absence would shorten the critical path, as "Does LOG.4 need LOG.3?", the
  three largest in the text and all of them as `savings` in `health --json`. It edits nothing, and they are not
  problems. A task's new `confirmed:` list answers yes for good: `health` stops asking about a requirement in it, and
  `check` fails on a confirmed ID the task does not require.
- `health` reports a waiting bottleneck only on the critical path or with slack under a tenth of it, and advises a
  split only for a task over half the size cap. Each bottleneck carries its `slack`, and the problem says whether it is
  `large`.
- `check` warns by default only of an empty block or one over 25 tasks; a small block no longer warns. Set
  `warnings.blockSize: [5, 25]` for the old limits.
- `health` no longer prints "Across blocks": the figure gave nothing to act on. `health --json` keeps
  `crossBlockShare`.
- The health problem for a requirement on a later block says that `check` does not fail on it.
- Breaking: a task's `ref` is a link in the Markdown copy when it is an `http(s)` address or a path to a file from the
  folder holding `roadmap/`, rewritten to open from where the copy sits. On a plan with refs and a Markdown copy,
  `check` fails after the upgrade until `render` is run once.
- `health` no longer misses a waiting bottleneck on the critical path when three tasks with slack block more work.

## 0.4.0

- `warnings.taskSize` in `roadmap.yaml` sets the size above which `health` calls a task oversized, 150 lines unless
  set. The oversized problem carries its `cap` in `health --json`.
- A task can say where it is specified: `ref:` in the YAML, `add --ref TEXT`, or a `Ref` column in the `add --from`
  table. `show` prints it, `show --json` gives `ref`, and the Markdown copy adds a Ref column to blocks that use it.
- The block-size warning and the oversized problem name the setting that changes them, as `(warnings.blockSize)`.
  A script matching those messages word for word needs updating.

## 0.3.2

- `check` warns when the focus names a done task or a block whose tasks are all done, and `close` says so when it
  finishes one. The focus itself is left as written.

## 0.3.1

- Reorganize the README around setup and daily use, with workflow, YAML format and library API guides included in the
  package. Expand the CLI reference with commands, defaults and health metric definitions.
- Rewrite the agent skill with explicit task, closing, collaboration and planning steps. Clarify that task queries do
  not reserve work, focus is shared configuration, and remote branches must be exchanged between clones. Bulk imports
  use `add --from`, or a one-off script only when the old plan's IDs must be kept. Run `install-skill` again to refresh a copy.
- Clarify JSON compatibility while 0.x and the difference between a commit existing and remaining on the base branch.

## 0.3.0

- `import { readRoadmap, readStates, listFree, ... } from 'agentic-roadmap'` reads a plan from code, with its types:
  each function gives what a command's `--json` gives. The library only reads, and runs no git: writing stays the
  CLI's. `checkRoadmap` gives each problem as data, as `{ kind: 'cycle', tasks }`, and `describeProblem` in words.
- `check --json` gives `{ sound, problems, warnings }`, each problem as data.
- `add-block <CODE> <NAME>` starts a block with no tasks, after the others in `roadmap.yaml`.
- Breaking: a task's title and «Done when», and a block's or chapter's name, are one line. A plan holding a line break
  in one is refused: it could forge a line of output or a heading in the Markdown. A `>` scalar ends in one; use `>-`.
- `close` and `focus` take the lock `add` takes, so commands run at once on one checkout lose nothing, and the plan's
  files are replaced whole, so no command reads one half written.
- `add` and `add --from` refuse text the plan could not read back, which used to stop every later command.
- `add-block` refuses a code another branch or worktree started, and `ROADMAP`, whose file is `roadmap.yaml` where case
  does not count.
- `add`, `close`, `focus`, `add-block` and `install-merge-driver` refuse to write through a symlink, which a repo can
  commit to point outside it.
- The merge driver merges `roadmap.yaml` too, its `blocks` as a set, so two branches can each start a block. Run
  `install-merge-driver` again: it takes out the `roadmap/roadmap.yaml merge=text` rule from `.gitattributes`.
- A command that changed the plan but could not write the Markdown says the change is made, so it isn't repeated.
- `add --from` puts back what it wrote when a later block cannot be written, and a file that cannot be written reads as
  a message, not a stack trace.
- `health --against` and `add`'s delta name only the requirements a change brought in: dropping a redundant one is no
  longer a new problem.
- `init`'s example block ends in a task that can be closed: taking and closing the first real task, not deleting the
  block it sits in.
- Breaking: one name per concept in the JSON. In `next` and `free`, `branch` is now `branchPrefix`, as it is only the
  start of a branch's name. In `show`, `startedOn` is now `branches`, as in `next`'s `inProgress`, and `block` is the
  block's code, with its name in `blockName`.
- Breaking: `health --json` gives each problem as data, as `{ kind: 'oversized', task, lines }`, not in words, and all of
  them, not the first five. `describeHealthProblem` gives the words.
- Breaking: `health --against --json` names the figures in `worse` by their keys, as `criticalPath`, not by their
  labels.
- Breaking: a command refuses an option it does not take. `check --json` used to print prose, and `status --block`
  to list every block.
- Only the package's root is importable: a path into `dist/`, as `agentic-roadmap/dist/source.js`, no longer resolves.

## 0.2.1

Security fixes for a plan written by someone else, as in a pull request. A plan that relied on either refusal below was
already unsafe to run, so they ship as a patch.

- `markdown:` in `roadmap.yaml` must be a path inside the repo: one with `..` or an absolute one is refused. Before,
  `close`, `add`, `focus` and `render` wrote the Markdown wherever it pointed.
- The Markdown and `install-skill` no longer write through a symlink, or through a folder that links out of the repo.
- Text in the plan may not hold control characters other than tabs and line breaks, so a title cannot send escape
  sequences to the terminal.
- A YAML file that expands aliases without end is refused as a plan error, naming the file, instead of crashing.

## 0.2.0

- `close <ID> --commit <SHA>` records a done task's commit again, as after a rebase rewrote it. Without `--commit`, a
  done task is still refused, and the error says to pass it.
- A title or option value that starts with a dash and holds a space, as `add EXP "--where compares"`, is read as text,
  not as an unknown option.

## 0.1.0

The first release.

- The plan as YAML in `roadmap/`, one file per block, with `init` to start one.
- `next` and `free` hand out the task the most work waits on, after your `focus`; a branch named after a task marks it
  started.
- `close` writes a task's commit, picked from the commits its branch made since its base.
- `add` gives each task an id no branch, worktree or fetched clone holds, and `add --from` adds a plan's whole
  `<!-- roadmap -->` table, or none of it.
- `check` and `health` keep the plan sound and measure its shape; `list --by wave` and `graph` show what can run in
  parallel.
- `install-skill`, `install-hook` and `install-merge-driver` set a repo up for agents and parallel sessions.

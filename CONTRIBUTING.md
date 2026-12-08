# Contributing

Fixes, features, docs and bug reports are welcome. For anything larger than a fix, open an issue first, so the shape
is agreed before the code is written. A vulnerability goes to [SECURITY.md](SECURITY.md), not to an issue.

## Set up

You need Git, Node 22 or newer (the tests run the TypeScript source directly) and [pnpm](https://pnpm.io) 11.

```bash
git clone https://github.com/jaumarro/agentic-roadmap.git
cd agentic-roadmap
pnpm install
```

`pnpm install` also builds `dist/`. To run your working copy as the command, build and call it:

```bash
pnpm build
node dist/cli.js next
```

## The checks

A pull request passes these four, which are what CI runs:

```bash
pnpm typecheck
pnpm lint
pnpm format:check
pnpm test
```

`pnpm format` fixes the formatting. No `any`, no disabled lint or type rule, and no `--no-verify`: if a check is wrong,
say so in the pull request instead.

## Where code goes

`src/` is flat, and each file is named `subject.kind.ts`: the subject as the command line names it (`health`,
`task.close`), then what kind of code it is.

| Kind                                                           | Holds                                       |
| -------------------------------------------------------------- | ------------------------------------------- |
| `.model`                                                       | the plan's types and their validation       |
| `.service`, `.policy`, `.parser`, `.view`                      | rules, decisions, text in, text out: no I/O |
| `.repository`, `.writer`, `.adapter`, `.installer`, `.locator` | reading and writing the plan, Git, the disk |

The first two rows never import `node:fs`, `node:child_process` or a kind from the third, so they are tested with
plain data. `cli.ts` reads the command line and wires the rest; `index.ts` is the library. A test sits next to its
file, as `health.service.test.ts`, and one that drives a whole command is `<subject>.cli.test.ts`.
`src/layout.test.ts` fails on a name or an import that breaks this, and its message says which.

## What every change carries

- **Its tests.** A fix comes with the test that failed before it.
- **Its docs.** [README.md](README.md), [docs/cli.md](docs/cli.md) and [skill/SKILL.md](skill/SKILL.md) say what the
  code does, in the same pull request.
- **A line in [CHANGELOG.md](CHANGELOG.md)**, under `## Unreleased`, when a user would notice the change.
- **No breaking change by accident.** The YAML format, the commands and their `--json` output are the public
  interface. Within a version, `--json` fields are only added. A change that breaks any of them is marked «Breaking:»
  in the changelog and waits for a minor version.
- **Nothing that trusts a plan.** A plan may come from someone else's pull request: nothing in it is run, written
  outside the repo, or printed raw to a terminal. [SECURITY.md](SECURITY.md) lists what must stay true.

## Commits and pull requests

[Conventional commits](https://www.conventionalcommits.org), one logical change each, title under 72 characters:
`feat:` or `fix:` for the code, `test:` for its tests, `docs:` for docs. Small pull requests are reviewed sooner; past
a few hundred lines, split it.

Pull requests are merged by rebase, so the history on `main` is your commits as you wrote them.

## The plan

The project plans itself with its own tool: the tasks are in [roadmap/](roadmap), and `node dist/cli.js next` names
the one to take. You do not need a task to contribute. If you take one:

1. Branch from `main` as the task's ID and a slug: `oss-8/drop` for `OSS.8`.
2. Make its `doneWhen` true, with tests.
3. Run `node dist/cli.js close OSS.8` and commit the result as `docs: close OSS.8`.

[docs/workflow.md](docs/workflow.md) explains the rest.

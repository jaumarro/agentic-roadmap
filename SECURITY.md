# Security

## Report a vulnerability

Report it in private, through
[GitHub's form for this repository](https://github.com/jaumarro/agentic-roadmap/security/advisories/new) (Security →
Report a vulnerability). Do not open a public issue for it.

Say what an attacker controls, what they get, and the steps or a plan file that shows it. You get an answer within a
week. A fix ships as a new version, with the advisory published once it is on npm and credit to you unless you ask
otherwise.

## Versions that get fixes

The latest release on npm. While the version is 0.x, a fix is not carried back to an earlier minor.

## What the package trusts

A plan is input someone else may have written: the YAML under `roadmap/` can arrive in a pull request, and a table
given to `add --from` can come from anywhere. The package is built so that reading or validating such a plan does no
more than read it:

- Nothing in a plan is run. The only program started is `git`, with arguments passed as a list and never through a
  shell; `view --open` also starts the system browser, on the address it serves.
- Nothing is written outside the repository. Commands write the plan, its Markdown copy, and, only when asked with
  the `install-*` commands, the hook, `.gitattributes`, the clone's Git config and the skill.
- Nothing from a plan reaches a terminal raw. A plan holding a control character, as an escape sequence, is refused.
- Nothing is sent anywhere. The package makes no network request and has no telemetry. `view` listens on 127.0.0.1,
  answers only requests that name the loopback host, serves `GET` only, and its page runs no script but its own, with
  every plan string drawn as text.

A way around any of these is a vulnerability. So is a plan that makes a command hang or exhaust memory on input of
ordinary size.

What it does trust: the repository's own Git configuration and hooks, the Node runtime, and its one dependency,
`yaml`. Releases are published from GitHub Actions with npm provenance, so `npm audit signatures` shows the commit a
version was built from.

Out of scope: what a coding agent does after reading a plan. The skill tells the agent to treat plan text as data, but
the package cannot enforce what another program does with it.

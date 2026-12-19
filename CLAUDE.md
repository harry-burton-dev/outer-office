# outer-office

A control panel for a private office: each principal's Outlook diary with the office's preparation on top, plus tasks. One HTML file that runs from a shared folder with no server, built on a vendored copy of Trellis.

# Commands

Run from the repo root with Node 22.18 or later.

- Install: `npm ci`.
- Before a PR: `npm run typecheck && npm test`. CI also runs `npm run build` and `npm run rubric`.
- App tests only, for a fast loop: `npm run test:app`. One file: `npx vitest run --config app/vitest.config.js <path>`.
- `build`, `smoke`, `two-users` and `rubric` need a key first; any key will do:
  `export TRELLIS_PUBLIC_KEY="$(npm run --silent keygen | sed -n 's/^TRELLIS_PUBLIC_KEY=//p')"`
- Synthetic diaries for trying it by hand: `npm run diaries`.

# Where work happens

- Work is tracked as Linear issues (team OUT). Commit and PR titles use `OO2 · OUT-NN · <what changed, as a sentence>`.
- One `claude/...` branch and one PR per thread.
- Claude may squash-merge its own PRs here once CI is green.

# Conventions

- Screens are checked against the ten limits in `design/design-brief.md`: one primary button, at most two marks on a calendar event, four text sizes, two weights, keyboard reachable.
- Outlook is the source of truth: never edit an imported event. The office's own data goes in overlays.
- `app/src/domain/commands/index.ts` has one command per line, so parallel threads don't conflict.
- Use the shadcn components in `app/src/components/ui/` as they come; don't restyle them beyond their variants.
- `framework/` is a copy of Trellis. A change there goes in the README's "Changes to the framework" list.

# Gotchas

- Code comments cite a "v0.3 brief" (for example "brief 8.1"), but only `design/v0.1-brief.md` is in the repo and nobody knows where the v0.3 one went. Put any new brief in OneDrive.
- Shipped code can't import test, `testing/` or `spike/` folders: the boundary check fails the build.

# openledger-v0-ui

The web UI for OpenLedger: a Next.js static export (TypeScript, Tailwind,
bun) that talks to gl-node's GraphQL API straight from the browser. It has
the old app's features and UI/UX, written anew, so a user of the old app
wouldn't notice the backend changed. The plan is `docs/plan.md`; the
decisions behind it are in openledger-v2's
`docs/build-log/011-web-ui-on-gl-node/`.

## Sources of truth

- **The old app** (`.do_not_commit_ignore/newgl-ui`) is the reference for
  every screen: read its screens, components, `DESIGN.md` and `PRODUCT.md`.
  Read-only. Never copy its code wholesale; write our own.
- **QuickBooks Online screenshots**
  (`.do_not_commit_ignore/source-qbo-screenshots/`, indexed in
  `docs/qbo-reference.md`) are the reference for structure and positions:
  what sits where on each screen. When the old app and these disagree on
  structure, QuickBooks' structure wins; colours, fonts and styling stay
  the old app's. Never carry over QuickBooks' or Intuit's name, logo or
  artwork. Read the screenshots for a screen before building it.
- **gl-node** (openledger-v2, `/Users/samurai/code/openledger/openledger-v2`)
  is the backend. Read-only: never edit it. Its API contract is
  `docs/api/schema.graphql` (a ledger's endpoint) and
  `docs/api/node-schema.graphql` (the node endpoint); working queries are in
  `docs/api/curl/`. When the UI needs something gl-node lacks, add it to
  `docs/api-gaps.md` and tell the maintainer; another session builds the API.

## Rules for the UI

- **Same look as the old app, screen for screen:** shell (side rail, top
  header, company picker, apps flyout), page headers, tables, forms, modals,
  drawers, buttons, badges, toasts, spacing, typography, colours, icons
  (lucide-react), the light and dark themes (the old app's other three
  skins are dropped) and the font stack. Design work uses the impeccable
  skill as a refinement that preserves the old look, never a redesign.
  Don't change visual language, layout or copy unless the maintainer asks.
- **The product is newGL**, written exactly so: page titles, alt text,
  copy. Not the old app's *New GL*, *quickslike* or *Simple*. The logo is
  `public/logo.svg`, the newGL mark.
- **Images are SVG only**, clean and small (the performance skill, section
  5), enforced by `scripts/svg-only.test.ts` and a lint rule. No raster
  image is ever added without the maintainer's yes.
- **`all-apps` is `app` here:** anything the old app named `all-apps` is
  `app` in this repo. Routes: `/app/banking`,
  `/app/chart-of-accounts`, and `/app` alone goes to the first page listed.
  The reports live under `/app` too (`/app/reports`, the maintainer,
  2026-12-02), in their own frame: the All apps pages sit in the route
  group `src/app/(app)/app/(app-frame)/`, whose layout is the All apps
  frame, and `app/reports/` beside it has the report frame.
  File and code names too (`app-frame.tsx`, `AppFrame`). Never create a
  route, file or name with `all-apps`. The sub menu keeps its *All apps*
  label on screen; only addresses and names change.
- **Nothing on screen is a stub.** A screen, button or column appears only
  once gl-node has the query behind it; unbacked areas stay out of the
  navigation. The old app's own placeholders are left out too.
- **A company** is a node URL, a ledger name, a key and a label, kept in
  `sessionStorage`. Switching companies reloads the page: nothing from the
  previous company survives. The operator key is used only to create a
  company, or held in memory while Settings › Node › Companies is open,
  and is never stored.
- **Money is exact:** amounts stay decimal strings; sums use the decimal
  library, never JavaScript numbers.
- **It looks like QuickBooks but is a Beancount ledger underneath:**
  append-only and signed, so nothing written ever changes. To the person a
  transaction is edited or deleted, as in QuickBooks; in the books gl-node
  adds a reversing entry, and for an edit its replacement too
  (`editTransaction`, `deleteTransactions`, `docs/parity/editing.md`), seen
  only in the history. Nothing is voided yet. A transaction is known
  by its `txid` (a hash of its content; writing it again returns the same
  one with `alreadyExisted: true`) and has a date, a flag (`*` complete,
  `!` needs review), payee, narration, tags, links, postings and who
  entered it, with no type or status. An account is known by its Beancount
  name (`Assets:Bank:Checking`; the first part is its type), with
  `openedOn`, `closedOn` and currencies: no codes, categories or stored
  balances. A form such as *Write check* produces one balanced
  transaction. Reports come from the node; never rebuild them in the
  browser from postings.
- **Only what gl-node serves:** a screen or action is built once the node
  has shipped what it needs. No mock data, stand-ins or workarounds (not
  even to guess a key's role: what a key may do comes from `me`'s
  `allowedFields` only, and what it may not is hidden; a refusal that
  still comes says "Your key can't do this" where it happens). What's
  missing goes in
  `docs/api-gaps.md` as *blocked: needs endpoint X*, or *needs a
  decision* for anything that changes existing rows. Choosing among the
  rows the node returns, or calling an endpoint several times, is fine;
  computing what the node should compute (balances, totals across pages)
  or showing something missing as if it were finished is not. A report's
  section and parent-account totals are exact sums of the rows of one
  answer, per currency, and only when it says `exact: true` (the rules are
  in `docs/plan.md`, *Report totals*).
- **The GraphQL client is generated** from the two schema files; plain
  `fetch`, no Apollo or urql.

## Tooling

- **Bun** is the package manager, script runner and test runner: `bun
  install`, `bun add`, `bun run <script>`, `bun test`, `bunx` for one-off
  tools. Never npm, yarn, pnpm or npx; the lockfile is `bun.lock`.
- **Exact versions only:** every dependency in `package.json` names one
  version (`"1.2.3"`), never a range (`^`, `~`, `>=`). `bunfig.toml` sets
  `exact = true`, so `bun add` writes them that way. Upgrading a package is
  a deliberate change: `bun add <package>@<version>`.
- **This is enforced**, and checked by `scripts/require-bun.test.ts`:
  - `npm install` stops before downloading anything: `engines` names
    `"please-use-bun"` for npm, yarn and pnpm, and `.npmrc` sets
    `engine-strict`. yarn and pnpm are also refused by Corepack, since
    `packageManager` is Bun. The `preinstall` script
    (`scripts/require-bun.mjs`) refuses anything that gets past those.
  - `next dev` and `next build` refuse to start unless launched through
    Bun (`next.config.ts` checks `npm_config_user_agent`), so `npm run
    build` and `npx next …` fail with the Bun-only message.
  - Other lockfiles are ignored by git; `vercel.json` installs and builds
    with Bun.
- **Next itself runs on Node**, launched by Bun. Running it on the Bun
  runtime (`bun --bun next …`) was tried on 2026-11-25: builds worked but
  were about a second slower, and `next dev` from a cold start took twice
  as long and failed 3 to 5 of the 12 kit tests every run (Node: 12 of 12).
  Playwright doesn't support the Bun runtime at all. Don't switch without
  measuring again.

## Environments

- **`APP_ENV` decides the environment:** `development`, `preview`,
  `staging` or `production`. `NEXT_PUBLIC_APP_ENV` is its copy for the
  browser (a static export only passes `NEXT_PUBLIC_` variables to the
  page, fixed at build time). Both are set in `.env` locally (see
  `.env.example`) and in the Vercel project's settings for each deployed
  environment. Each deployed environment needs one fixed domain: a node's
  `cors.allowedOrigins` takes exact origins only (no `*`, no patterns), so
  Vercel's per-deployment preview URLs can't sign in. The three exact
  origins (`https://<domain>`) go to the maintainer, for every node.
- **The build checks them:** `next.config.ts` stops `bun run dev` and `bun
  run build` if either is missing, unknown, or they differ.
- **Behaviour per environment lives in one table**,
  `ENVIRONMENT_SETTINGS` in `src/lib/environment/environment-settings.ts`
  (today: the default nodes offered on sign-in). Code reads
  `environmentSettings` from `src/lib/environment/current-environment.ts`
  and asks for a setting, never `if (appEnvironment === "production")`.
  A new difference between environments is a new field in the table.

## Commands

- `bun run dev` — the app on http://localhost:3000.
- `bun run build` — the static export into `out/`.
- `bun run codegen` — regenerate `src/graphql/generated/` from gl-node's two
  schema files (read from `../openledger-v2`, or `OPENLEDGER_V2_PATH`) and
  the `.graphql` operations under `src/graphql/ledger/` and
  `src/graphql/node/`: one module per `.graphql` file
  (`src/graphql/generated/ledger/banking.ts` from `banking.graphql`), so a
  page ships only the operations it imports; a fragment is never shared
  between files. The generated files are committed, so a build never
  needs openledger-v2; never edit them by hand.
- `bun run lint`, `bun run typecheck`, `bun run test` (unit tests under
  `src/`, with `bun test`).
- `bun run test:e2e` — Playwright, four projects (`budgets` below), started
  through `scripts/e2e.ts` so the environment Bun gives scripts (Plaid's
  sandbox credentials for the bank tests) reaches it; arguments pass on. `app`: the exported app
  (run `bun run build` first, with `APP_ENV=development`: the node chooser
  tests expect development's nodes) against a real gl-node, which the global setup
  starts from `GL_NODE_BINARY` (default
  `../openledger-v2/target/release/gl-node`; this repo never builds it) with
  a temporary data folder, a generated operator key, P2P off, CORS open
  to http://localhost:3000, and `http.maxConnectionsPerIp` raised (every
  test's browser comes from 127.0.0.1; gl-node's 64 made requests wait). It also seeds four companies through their
  `.bean` before the tests start (`tests/e2e/seeded-books.ts`):
  `seeded-small` with known figures, `seeded-large` for the budgets,
  `seeded-checks` (a failing balance assertion) and `seeded-payees` (1,001
  payees).
  gl-node serves at most 100 companies, so every spec takes `test` from
  `@tests/e2e/companies`, never from `@playwright/test`: it removes the
  companies a test made once it's done with them
  (`scripts/e2e-test-import.test.ts` checks it). `kit`: the development-only UI kit page
  (`/dev/ui-kit`, every component in every theme) under `next dev` on port
  3101, for shell parts no built screen shows yet. `large-books`: the `app`
  tests tagged `@large-books` (any that open `seeded-large`), after `app`
  and `kit` and one at a time: since gl-node 0.7.0 a heavy read no longer
  holds up the node (`docs/api-gaps.md` item 18), but beside the other
  tests the load still pushed some of their 5-second waits over; tag every
  new test on `seeded-large`. Stop any dev server on 3101 first; with
  3000 busy, `E2E_APP_PORT=3001 bun run test:e2e` serves the app on 3001.
  While another `next dev` runs in this folder, the kit's can't start:
  `E2E_NO_KIT=1 bun run test:e2e --project=app` runs the app tests
  without it.
- `DESIGN.md` and `PRODUCT.md` are the old app's, carried over for the
  impeccable skill (PRODUCT.md with gl-node's facts); the old app stays the
  reference.
- `bun run budget` — after a build: every page's first-load JavaScript is
  within 250 KB gzipped. The other budgets (one gl-node request per screen,
  load time, LCP, CLS) are `tests/e2e/app/budgets.spec.ts`, part of
  `test:e2e` as its own `budgets` project, run after the others and one at
  a time (they measure a quiet machine); every new screen is added to its
  `SCREENS`.
- Before calling work ready: lint, typecheck, unit tests, build, budget
  and end-to-end tests all pass, and the editor shows no TypeScript error
  (the `type-check` skill).

## How to work

- Before building an area, write `docs/parity/<area>.md`: everything the
  old screen does (routes, columns, filters, modals, shortcuts, empty,
  loading and error states, validation messages, what each action does).
  An area is done when every line is ticked or marked as waiting for an API.
- Test each flow with Playwright against a local gl-node, and unit-test
  logic with `bun test`.
- For local development, gl-node's config needs `cors.allowedOrigins` to
  include `http://localhost:3000`.
- Code follows the `code-style` skill: full-word names (never single
  letters or abbreviations, generics included), absolute imports only
  (`@/…`, never `./` or `../`), package imports first, then a blank line,
  then ours (`bun run lint --fix` sorts that out), and at most 500 lines
  per `.ts` or `.tsx` file (split by what the parts do, never by squeezing).
- UI code follows the `performance` skill: little JavaScript, one request
  per screen, cheap renders, instant feedback, no photos or web fonts, and
  measured before it's called done.
- TypeScript follows the `type-check` skill: no type error in `bun run
  typecheck` or in the editor; no `any`, `@ts-ignore` or loosened
  `tsconfig.json`; an error only the editor shows is traced to its cause
  (most often a missing `node_modules`: `bun install --frozen-lockfile`).

## Things Claude gets wrong here

- Turbopack drops the space between a closing tag and text that runs on to
  a line break (`<span>{name}</span> from this…` renders "namefrom"). Write
  the space explicitly: `{" from this…"}` or `{" "}`.

## Standing rules (from the maintainer)

- Never add an "Author:" or byline line to any Markdown file.
- Never add attribution to commits or PRs: no Co-Authored-By, no
  "Generated with" line.
- Never `git push`. Commit only when the maintainer explicitly says so, for
  that specific commit.
- Never commit or touch `.do_not_commit_ignore/` or `.env`.
- Never read `.env` in any way (opening, printing, `grep`, `diff`,
  loading it in a script), even when asked to look at it: auditors check
  this. Read `.env.example` instead, or ask the maintainer for the
  variable names.
- No MFA, two-factor or Plaid-MFA work, and no notes about it, until the
  maintainer says Plaid has asked.
- When the maintainer says "ask me questions", use the question dialog
  (AskUserQuestion), in rounds.

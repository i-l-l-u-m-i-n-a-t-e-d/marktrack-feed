@AGENTS.md

# Palimpsest

One shared, text-only feed. Any signed-in person can edit any post; every change is signed and reversible.

## Commands

- `docker compose up -d` starts Postgres on `localhost:54329`. `npm run db:migrate`, then `npm run db:seed`.
- `npm run dev`, `npm run build`, `npm run start`. Screenshots and E2E run against the production build: the dev server is slow in Codespaces.
- Before every commit: `npm run lint && npm run typecheck && npm test`. Before a push: `npm run test:e2e` against a fresh build.
- `npm run db:restore` empties the database and brings the demo content back.

## Rules

- **Remote databases** are reached only through `scripts/with-target.mjs`, which reads `.env.<target>-admin`. Never put their addresses in a file Next loads by itself (`.env`, `.env.local`, `.env.production*`). Never migrate, seed or restore production without the owner's consent.
- **Deploys.** Production builds only when the commit message contains the deploy marker (see `scripts/netlify-ignore.sh`). Do not write the marker for any other reason.
- **Commits** are authored by the repository owner with a noreply address, without `Co-Authored-By` lines. Merge to `main` locally, not with GitHub's button.
- **Every write** goes through `src/lib/api.ts` (origin, session, limits, errors) and a service in `src/lib/{posts,comments,reactions}`. Text always passes `checkMarkdown` on the server, not only in the editor.
- **Better Auth** answers on three paths only: sign in, sign up, sign out. The demo passwords are public, so no route may reveal or change an account or its sessions.
- Neon is far from the browser: keep queries few, run them together, and change the screen before the server answers.
- Everything users see, code, comments and commits are in plain English.

# Palimpsest

One shared page, and everyone holds the pen. Palimpsest is a text-only feed where any signed-in person can edit any
post. Every change is a new version, signed by whoever made it, and any version can come back.

## Try it

**<https://marktrack-feed.netlify.app>**

Reading needs no account. To write, pick **Log in** and use one of the demo buttons, or type:

| Account | Email | Password |
|---|---|---|
| Hannah Greer | `hannah@palimpsest.local` | `palimpsest-demo` |
| David Okafor | `david@palimpsest.local` | `palimpsest-demo` |

A good first minute: open the newest post, fix its typo ("The are shimmed"), look at **History**, then undo it.
Open the same post as David in a second browser and edit the same line to see how a conflict is settled.

## What it does

- **Posts** in Markdown, without images, checked in the editor and again on the server.
- **Editing by anyone.** Two people editing at once never overwrite each other: changes to different paragraphs are
  merged, and when both touched the same lines the second person chooses. Unsaved text survives a reload or a lost session.
- **History** with a word-by-word comparison of any two versions, notes about what changed, and one-click restore.
- **Trash** instead of deleting. Anyone can restore a post with its comments and history.
- **Comments** in threads, on the version they were written about.
- **Reactions** that say something: *exemplary*, *well-sourced*, *changed my mind*, *new angle*, *needs edit*. They stay
  with the version they were given to, so praise for v2 does not silently move to v5.
- **Profiles** with posts, edits, comments and a year of activity.
- **Keyboard**: `?` lists the shortcuts, `Ctrl`/`⌘` + `K` finds any command or post.

## How it is built

Next.js 16 (App Router, Cache Components), React 19, Tailwind 4, Base UI, TanStack Query, Drizzle, Better Auth, Neon
Postgres, Netlify.

| Where | What |
|---|---|
| `src/lib/posts/service.ts` | Creating, editing, restoring. Each write locks the post, checks the version it was based on and saves the new one in the same transaction |
| `src/lib/diff/` | Word-level comparison and three-way merge |
| `src/lib/markdown/policy.ts` | What a text may contain. Used by the editor, the API and the seed |
| `src/lib/api.ts` | The one path every write takes: origin, session, limits, errors |
| `src/app/api/auth/[...all]/route.ts` | Only sign in, sign up and sign out are reachable, because the demo passwords are public |
| `src/lib/actions/`, `src/components/workshop/Commands.tsx` | One list of actions behind the shortcuts and the palette |
| `data/seed/`, `scripts/` | The demo texts and the scripts that build, check, seed and restore them |

## Run it

Needs Node 24 and Docker.

```bash
npm ci
docker compose up -d
npm run db:migrate
npm run db:seed
npm run dev
```

No secrets are needed locally. Tests: `npm test` for logic, `npm run build && npm run test:e2e` for the whole app in a
browser, including accessibility checks in both themes. `npm run db:restore` puts the demo content back.

## The demo content

The texts are real. They were written, edited and discussed by contributors to Stack Exchange (CC BY-SA) and by 18F
(CC0), and every post links to its source. The nine accounts are fictional. See
[data/seed/LICENSE.md](data/seed/LICENSE.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

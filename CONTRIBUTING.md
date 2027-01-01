# Contributing

How the code is organised, how to run all of it, and what to check before a pull request. What Sketchbook does is in
the [README](README.md).

## Stack

- **Next.js 16** (App Router) · **TypeScript** · **Tailwind CSS**
- **p5.js**, **GSAP**, and **Three.js** rendering engines
- **Prisma + PostgreSQL** for persistence
- **BullMQ + Redis** for background job processing
- **MinIO** for S3-compatible video/image storage
- **Playwright** for headless recording

## Run everything

The studio alone needs only `npm ci` and `npm run dev` ([README](README.md#run-it-yourself)). Saving drafts on a server
and recording videos there also need PostgreSQL, Redis and MinIO, which run in Docker.

The setup script prepares it all:

```bash
./setup.sh
```

This creates `.env` from `.env.example`, starts Docker services (Redis, MinIO, PostgreSQL), installs npm packages, and runs DB migrations.

### Development

**Native (recommended for Apple Silicon):**
```bash
docker-compose up -d redis minio postgres
npm run dev
```

**Full Docker:**
```bash
make app-dev
```

App runs at `http://localhost:3000`.

### Production

```bash
make app-prod
```

## Services

| Service | URL |
|---|---|
| App | http://localhost:3000 |
| MinIO Console | http://localhost:9001 |
| PostgreSQL | localhost:5432 |
| Redis | localhost:6379 |

## Key Environment Variables

See `.env.example` for the full list. The main ones:

```bash
APP_PORT=3000
DATABASE_URL=postgresql://...
REDIS_URL=redis://localhost:6379
S3_ENDPOINT=http://localhost:9000
S3_PUBLIC_ENDPOINT=http://localhost:9000   # must be browser-accessible
S3_BUCKET=recordings
BACKEND_RECORDING=true
```

> **Docker note:** `NEXT_PUBLIC_*` variables are baked in at build time. Set `BACKEND_RECORDING`, `NOTIFICATIONS`, `INTERACTION_BINDINGS`, and `NEXT_PUBLIC_*` vars as build args in CI/CD, not just runtime env vars.

### Feature flags

Optional features, each gated by an env var (mapped to a `NEXT_PUBLIC_*` build
flag in `next.config.ts`). All default **off** — set the var to `true` to enable.

| Var | Enables |
|---|---|
| `NOTIFICATIONS` | Push notifications |
| `INTERACTION_BINDINGS` | **Interaction bindings plugin** — the per-field modulation pastilles + the Interaction settings panel on every sketch (webcam, mic, orbit, perlin noise, gyroscope…). Off by default because it boots interaction handlers and samples channels every frame; turn it on to bind parameters to live inputs. |

```bash
INTERACTION_BINDINGS=true   # in .env / .env.local, then restart the dev server
```

## Checks

What CI runs (the Node of `.nvmrc`, 24 — `engines` keeps the floor at 22 — in four parallel jobs), and what to run before opening a pull request:

```bash
npm run check               # lint + typecheck + test
npm run build               # compiles every sketch route — catches broken imports the tests cannot
```

`npm run lint:fix` is the formatter (Biome, which is also the linter). A new or renamed sketch needs `npm run sketch:meta:write` to regenerate the catalogue; the pre-commit hook does it for you when a sketch is staged.

`npm run watch` is the dev server plus the catalogue's watcher: use it while you write a sketch, so that it appears in
the gallery as soon as it is saved.

## Write a sketch

A sketch is a folder under `src/sketches/<engine>/sketches/<family>/<name>/`: `index.js` draws, `options.ts` declares
the controls, `sketch.json` describes it. The form is built from `options.ts`. The
[sketch creation guide](docs/SKETCH_CREATION_GUIDE.md) goes through it step by step.

## Useful Commands

```bash
make help                   # list all make targets
npx prisma migrate dev      # create & apply a migration
npx prisma studio           # open Prisma Studio
make dc-down                # stop all Docker services
make clean                  # stop services and remove volumes
```

## Project Structure

```
src/
├── app/              # Next.js pages, API routes, server actions
├── components/       # React components (the studio lives in ClientProcessingSketch/)
├── engines/          # The SketchEngine contract and the p5 / GSAP / Three.js engines
├── sketches/         # The sketches themselves, per engine (p5/, gsap/, threejs/) + metadata.json
├── generated/        # Generated sketch registries and Prisma client — never hand-edit
├── lib/              # Core logic: recording, export, assets, progression, connections
├── services/         # BullMQ queue/worker and web-push
├── hooks/ utils/ types/
prisma/               # DB schema & migrations
public/assets/        # Fonts, images, libraries
scripts/              # Build & dev scripts (sketch catalogue, bench, VAPID keys); mcp/ is the MCP server
docs/memory/          # Maintained project memory: decisions, traps, conventions
```

Security note: no route is authenticated. Anything with `BACKEND_RECORDING=true` exposes the recording API to whoever can reach the host — see `docs/memory/security.md` before deploying it publicly.

## The README's pictures

`scripts/readme-pictures.mjs` draws the files of `.github/readme/` from the published studio and the gallery's own
previews. Run it again after a change to the interface, look at the result, and commit the files:

```bash
node scripts/readme-pictures.mjs            # everything, or: wall, demo, shots
```

It needs ffmpeg, cwebp, img2webp and a Chromium (`PW_CHROMIUM` points to one when Playwright's is not installed).

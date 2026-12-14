# Deploy — event-driven redeploy

How a release ends up running on the NAS, instantly and without polling
Docker Hub. (The public front no longer goes through here: it is a static
export Cloudflare deploys on every push to `main` — `docs/memory/deployment.md`,
"The front is static".)

```
Run workflow (on a tag vX.Y.Z or main) ─▶ docker-build.yml ─▶ build + push image to GHCR
                                                             └▶ POST /v1/update ─▶ Watchtower (on the NAS)
                                                                                   └▶ re-pull image + recreate app
```

No push and no release builds an image any more (2026-11-20: no server runs it).
"Run workflow" on *Build & Push Docker Image*, with a release tag picked in its
menu, builds `:X.Y.Z`, `:X.Y` and `:latest`; on `main` it builds `:main` and
`:latest`.

Two moving parts replace the old "Watchtower polls Docker Hub every minute":

- **Registry:** images are published to **GHCR** (`ghcr.io/costardrouge/p5-templates`)
  with moving `:main` / `:latest` tags plus immutable `:X.Y.Z`, `:X.Y` and `:sha-<short>`
  tags for rollbacks.
  No Docker Hub pull rate-limit.
- **Trigger:** **Watchtower in HTTP API mode** — it waits for an authenticated
  POST instead of polling. The build calls it the moment the image is pushed.

> The original `containrrr/watchtower` image was archived in Dec 2025. Use the
> maintained `nickfedor/watchtower` fork (already set in
> [`watchtower.compose.yml`](./watchtower.compose.yml)).

---

## 0. Run the recording backend on your own machine

The public site (Cloudflare) has no backend. To record on a server — for you
alone, on your machine or your LAN — run the full image with the `backend`
profile and open the studio **that container serves**, not `p5.steeve.website`.
No Watchtower, no tunnel: sections 1–5 below are only for a NAS that should
redeploy itself.

1. **An image.** Either pull the published one (GHCR, public) — run *Build &
   Push Docker Image* by hand first if you want today's `main` rather than the
   last build — or build it from this checkout with `docker compose build`
   (`BACKEND_RECORDING=true` in `.env`, so the studio shows the server actions).
2. **A `.env`** next to `docker-compose.yml` (start from `.env.example`). What
   matters: `BACKEND_RECORDING=true`; `S3_BUCKET`, `S3_ACCESS_KEY`,
   `S3_SECRET_KEY` (they also become MinIO's root user); `POSTGRES_DB`,
   `POSTGRES_USER`, `POSTGRES_PASSWORD`; optionally `APP_IMAGE` to pin a release
   (`ghcr.io/costardrouge/p5-templates:1.4.0`) and `S3_PUBLIC_ENDPOINT` to the
   address your browser reaches MinIO at (`http://<machine>:9000`), which the
   download links are signed for.
3. **Start it:** `docker compose --profile backend up -d` (or
   `make dc-up-backend`). The app waits for the three services, applies the
   migrations, then serves on `:3000`. The bucket is created on the first
   write; nothing to do in MinIO's console.
4. **Check it:** `curl http://<machine>:3000/api/health` answers
   `"backend": { "ready": true, "database": "ok", "redis": "ok", "storage": "ok" }`.
   Any `down` names the service to look at (`docker compose logs <service>`).
   Then record something from the studio's Export menu and watch
   `/recordings`.

Rendering is software WebGL (SwiftShader) whatever the machine:
`src/utils/createBrowserPage.ts` forces it. A 2D sketch records fine; a shader
sketch takes about a second a frame at half size (`docs/memory/recording.md`).
Using a GPU means changing those flags and passing `/dev/dri` to the app
container — not done yet.

Every API route is unauthenticated (`docs/memory/security.md`): keep `:3000`,
`:9000` and the database ports on your machine or LAN, never on the internet.

---

## 1. Make the GHCR image pullable from the NAS

Pick one:

- **Public package (simplest):** GitHub → your profile → **Packages** →
  `p5-templates` → **Package settings** → **Change visibility** → **Public**.
- **Private package:** on the NAS, `docker login ghcr.io -u CostardRouge`
  (paste a PAT with `read:packages`), then uncomment the `config.json` volume in
  `watchtower.compose.yml`.

Point the app stack at the published image:

```yaml
# in the app stack's docker-compose.yml
image: ghcr.io/costardrouge/p5-templates:main
```

(`APP_IMAGE` can override this to pin a `sha-<short>` tag for a rollback.)

## 2. Deploy Watchtower as its own stack on the NAS

```sh
# pick a long random token
export WATCHTOWER_TOKEN=$(openssl rand -hex 32)

docker compose -f deploy/watchtower.compose.yml up -d
```

(In Portainer: new stack, paste `watchtower.compose.yml`, set `WATCHTOWER_TOKEN`
as a stack environment variable.)

## 3. Make the API reachable from GitHub Actions

GitHub's runners are on the public internet and need to reach Watchtower's
`:8080` on your NAS. **Never expose `:8080` raw to the internet** — the bearer
token is the only auth, so wrap it. Options, best first:

| Option | How | Open ports? |
|---|---|---|
| **Cloudflare Tunnel** | `cloudflared` on the NAS → `https://watchtower.yourdomain.com` → `localhost:8080` | None |
| **Tailscale** | Runner joins your tailnet (`tailscale/github-action`), hits the NAS's tailnet IP | None (private) |
| **Reverse proxy + DDNS** | Traefik/Caddy/NPM terminates TLS in front of `:8080` | 443 |

### Cloudflare Tunnel (chosen)

Prereq: a domain on Cloudflare (the free plan is enough).

**Already running `cloudflared`** for other services? Just add one Public
Hostname route to your existing tunnel (step 2 below) — nothing else to deploy.

**Otherwise, run it next to Watchtower** so it reaches the API over the internal
compose network — then you can even drop the host `8080` mapping from
`watchtower.compose.yml` entirely. Add to that stack:

```yaml
  cloudflared:
    image: cloudflare/cloudflared:latest
    restart: unless-stopped
    command: tunnel run
    environment:
      TUNNEL_TOKEN: ${CF_TUNNEL_TOKEN:?set from the Cloudflare dashboard}
```

In the **Cloudflare Zero Trust dashboard → Networks → Tunnels**:

1. **Create a tunnel** → copy its token into `CF_TUNNEL_TOKEN`.
2. Add a **Public Hostname**: `watchtower.yourdomain.com` → service
   `http://watchtower:8080` (same compose network; use `http://localhost:8080`
   if `cloudflared` runs directly on the host). Cloudflare creates the DNS record
   and terminates TLS automatically.

`DEPLOY_WEBHOOK_URL` is then
`https://watchtower.yourdomain.com/v1/update?image=ghcr.io/costardrouge/p5-templates`.

Optional extra hardening: put a Zero Trust **Access** service-token policy in
front of the hostname — though the bearer token already gates `/v1/update`.

> For Tailscale instead, the workflow needs an extra step to join the tailnet
> before the curl — ask and it can be added.

## 4. Wire the secrets in GitHub

Repo → **Settings → Secrets and variables → Actions → New repository secret**:

| Secret | Value |
|---|---|
| `DEPLOY_WEBHOOK_URL` | `https://watchtower.yourdomain.com/v1/update?image=ghcr.io/costardrouge/p5-templates` |
| `DEPLOY_WEBHOOK_TOKEN` | the same `WATCHTOWER_TOKEN` as on the NAS |

Until `DEPLOY_WEBHOOK_URL` is set, the build still publishes the image — only
the redeploy step is skipped (so nothing breaks while you wire this up).

The `?image=...` filter makes the trigger touch only the app, never the other
services.

## 5. Test

```sh
# from anywhere with the token — should return 200 and recreate the app
curl -fsS -X POST \
  -H "Authorization: Bearer $WATCHTOWER_TOKEN" \
  "https://watchtower.yourdomain.com/v1/update?image=ghcr.io/costardrouge/p5-templates"

# watch it work
docker logs -f watchtower
```

Then push a trivial change to `main` and confirm the app container is recreated
within a minute of the build finishing.

---

## Why not …?

- **Portainer stack webhooks** — a Portainer **Business** feature, not in CE.
- **A hand-rolled webhook receiver** (a container with the docker socket that
  re-pulls on POST) — that is exactly what Watchtower's HTTP API already is, with
  cleanup, label-scoping and a polling fallback included. No custom code to keep
  alive.
- **Polling Docker Hub** (the old setup) — laggy, and the free tier's
  100–200 pulls/6h rate-limit silently throttles frequent polls.

# Driving Sketchbook from Claude (MCP)

Two MCP servers, for two situations: one drives a studio **tab you have open** (any deployment, static ones included, nothing to install but one file), the other works **headless** against a server and records videos without a browser.

## An open studio tab — no repository needed

Every deployment serves the relay as `/mcp/sketchbook-studio-mcp.mjs`: one file, Node ≥ 18, no dependencies. Download it once and register it:

```bash
curl -fsSLo ~/.sketchbook-studio-mcp.mjs https://p5.steeve.website/mcp/sketchbook-studio-mcp.mjs
claude mcp add sketchbook-studio -- node ~/.sketchbook-studio-mcp.mjs
```

The studio menu's **Agent setup guide** walks through all of this — per AI app, with the connection's live state and example prompts. With Claude Desktop there is nothing to type: download `https://p5.steeve.website/mcp/sketchbook-studio.mcpb` and open it — Claude Desktop installs it from a dialog.

Then open any sketch, and in the studio menu choose **Connect an agent** (the menu button gets a green dot). The agent now drives that tab — what it does shows up live, lands in the undo history, and is saved with the piece like a click. The relay listens on `127.0.0.1:7982` only and answers loopback pages and the official site; for a self-hosted copy add its origin with `SKETCHBOOK_ORIGINS=https://your.host`. `--port` changes the port, `--out DIR` where exports land (default `~/Movies/Sketchbook`). Two MCP apps at once (Claude Desktop and Claude Code) share it: the second relay finds the port taken and follows the first — same tab, same output folder — and takes the port over when the first one quits.

Tools: `sketchbook_studio_status`, `sketchbook_studio_commands` (every command with its JSON Schema and whether it can run now) and `sketchbook_studio_run` (`{ command, params }`). The commands:

- **sketch** — `sketches.list`, `studio.open`, `studio.status`, `sketch.describe` / `sketch.set` / `sketch.reset` / `sketch.randomize`, `canvas.set` (size, framerate, duration), `document.get`, `history.undo` / `history.redo`
- **slides** — `slides.list` / `add` / `duplicate` / `remove` / `move` / `select` / `rename`
- **content** — `content.kinds` / `list` / `add` / `update` / `remove` / `duplicate` / `move` / `toggle` / `place` (by the item's visible centre) / `select`, and `content.hudFor` (a HUD widget bound to a sketch control)
- **media** — `assets.add` (base64 or a URL) / `assets.list` / `assets.remove`
- **look and export** — `playback.play` / `pause` / `seek`, `studio.snapshot` (a picture the agent sees), `export.variants` / `add` / `update` / `remove` / `run` / `status` / `cancel` (the Export dialog's own list and runner; files are written by the relay)

A value outside its control's range is refused, never clamped. Decisions and traps: [`docs/memory/agent-commands.md`](memory/agent-commands.md).

## Headless, against a server

`scripts/mcp/sketchbook-mcp.ts` is an MCP server over stdio: Claude (or any MCP client) can list the sketches, read their parameters, compose a whole piece (text, images, sound, slides) as a draft, **render frames and look at them**, record the MP4 and fetch it. It drives a running Sketchbook over its public routes and renders single frames itself in headless Chromium, so start the app first (`npm run dev`, or point it at a deployment). Node ≥ 22.18 runs it straight from TypeScript.

```bash
claude mcp add sketchbook -- node "$PWD/scripts/mcp/sketchbook-mcp.ts"

# against another server, with frames and videos written somewhere you choose
claude mcp add \
  --env SKETCHBOOK_URL=https://p5.steeve.website \
  --env SKETCHBOOK_OUTPUT_DIR="$HOME/Movies/sketchbook" \
  sketchbook -- node "$PWD/scripts/mcp/sketchbook-mcp.ts"
```

Three tools, the same three as Atelier's: `sketchbook_status`, `sketchbook_commands` (every command with its JSON Schema and whether it can run now) and `sketchbook_run` (`{ command, params }`). The commands: `sketches.list` / `sketches.describe` (a sketch's parameters as a schema), `options.schema` (the rest of a piece: size, clock, text/image/HUD content items, slides), `render.frame` and `render.stills` (pictures the agent sees, saved full size), `drafts.create` / `drafts.update` / `drafts.get` / `drafts.copy` (a whole piece with uploaded images, video and sound, stored on the server like the studio's Save draft), `render.video`, `jobs.wait` / `jobs.result` / `jobs.list` / `jobs.cancel`, `app.status`. A parameter outside its control's range is refused, never clamped. Drafts and videos need the recording infra (`docker-compose up -d redis minio postgres`); frames of a sketch do not. `PW_CHROMIUM` points it at a Chromium binary when Playwright's own is not installed. Decisions and traps: [`docs/memory/agent-commands.md`](memory/agent-commands.md).

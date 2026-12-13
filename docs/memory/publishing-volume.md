# Publishing in volume — lab 11 and his answers

Read before designing anything that raises how much is posted, writes words for a post, or changes what an agent may do alone on the Plan. What exists is in `publishing.md`, `campaigns.md`, `statistics.md`, `recap.md`; this file is the direction he gave.

## Lab 11 (2026-12-07/08): eight pages, nothing built but the recap sketch

His ask: publish in volume, morning / noon / evening depending on the network, weeks ahead, driven through Claude and the MCP, with storytelling, and never looking made by a robot. The evaluation and its views are published pages, not code: hub https://claude.ai/artifact/Dfh8jfTrHdJ9TGcRsPundY (verdict, plan, links to the retrospective read from git, eight recap formats, a recap composer by series, nine requests to Claude with their command chains, three week views, a volume simulator, voice). **The finding that frames everything**: favourites and new sketches hold about ten distinct pieces a week under the 8-week gap, not 21; volume has to come from ONE piece declined (Reel, its story, a still, a crop, a line), never from pieces made to fill slots.

## His answers (2026-12-09, verbatim sense)

- **Networks**: Instagram first, then Threads; TikTok is secondary (he will set it so). He did not know what a «daily ceiling» meant — no per-network number was given: propose one, do not assume one.
- **Language**: English only for captions («peut-être une partie en français, mais je pense que non»).
- **Words**: both — Claude may PROPOSE words, and his own phrases are used. Proposing is not approving: `publish.approve` and the Plan's stamp stay his.
- **Variants**: a variant may be a post of its own.
- **2026-12-13 — X and Bluesky stay OFF** (no slot, no route by default; their clients stay in the code) **and the same sketch comes back after 8 weeks** (the Plan's `DEFAULT_GAP_WEEKS`, now his word, not a default). His stated goal the same day: «gonfler le compte et l'automatiser un maximum».
- **Origin notes**: from him, from the repository and through the MCP, sometimes written on the spot while he supervises one publication. So notes are optional and occasional: a post must stand without one.
- **What an agent may do alone**: pin, create a campaign, launch the renders of an APPROVED week. Nothing here lifts the rule that only he approves, accepts a variation or publishes now.
- **His time**: «le moins possible» — 30 minutes at most, perhaps 30 minutes for the whole MONTH, under 10 minutes a week.

## What the time budget decides (my reading, not his words)

Ten minutes a week cannot read twenty captions nor approve thirty sends one by one. So: (1) the unit he approves is the PIECE with everything it becomes, and the gesture is a week or a month at once; (2) the default words must need no reading — a template per kind of post filled with facts and HIS phrases — and Claude-proposed words are kept for the few posts that tell a story, where he is looking anyway; (3) a monthly session fits what exists (the Plan spans five weeks, Postiz is read eight ahead); (4) rendering cannot wait for him to keep a tab open through it, which moves «a machine that renders without him» up the list. None of this is built.

## Not decided

A number of posts per day per network (the canvas of 2026-12-13, https://claude.ai/artifact/537H1m7UBwTWRppcTJmXCB, screen 4, PROPOSES Instagram 1, Threads 2, TikTok following Instagram — not his answer); whether a month is approved in one gesture or week by week; where a note written through the MCP is kept (a browser store does not reach a cloud session, `sketch.json` is public and a contract with steevepommier.com — `sketches.md`).

## What the networks reward and allow, read 2026-12-13 (web research, not measured on his accounts)

A sourced report was handed to him (`Bonnes pratiques réseaux 2026`, deep-research, four researchers; not committed). What changes the plan, each to re-check before building on it:
- **TikTok through Postiz is PRIVATE until his own TikTok app passes TikTok's audit**: an unaudited Content Posting API client can only post `SELF_ONLY` to a private account (developers.tiktok.com, «Get started»). The alternative is the inbox upload (a draft he finishes in the app within 24 h). So «TikTok follows Instagram» is not automatable today: audit, inbox, or pause TikTok.
- **His Instagram (2026-12-13, his words): a BUSINESS account with more than 4,000 followers** — so Trial Reels are open to him now, and the growth benchmark that fits is the 1–5 k bucket (~+22 % a year in 2025), soon 5–10 k (~+20 %).
- **Trial Reels**: need a professional account with 1,000+ followers; a vendor study (Zernio, 2026-12-01, ~2.7 M posts, biased) measured ~−78 % views for Trial Reels published by API against in-app. Start them in the app, not from the Plan.
- **Instagram hashtags are capped at 5 per post since Dec 2025** and Mosseri says they do not add reach; `HASHTAG_CAP.instagram` in `pills.ts` is still 30 — lower it. Keywords in the first line and alt text matter more (public creator posts are indexed by Google since July 2025).
- **AI labels apply to realistic AI imagery only; stylised digital art is exempt** (Instagram 2026-12-02, TikTok). Never set `is_ai_generated` / `is_made_with_ai` / `is_aigc`; `client.ts` already sends `video_made_with_ai: false` and X `made_with_ai: false`. No network requires disclosing an AI-assisted caption.
- **Frequency and time**: Instagram 3–5 posts a week and never an empty week (Buffer, 2.1 M posts); Threads weekday mornings best, evenings worst (Buffer 2026-02-04) — the canvas's 18:40 Threads slot is the weak one; TikTok 2–5 a week, timing studies disagree.
- **Originality** (Instagram since 2026-04-30, TikTok guidelines 2026-09-24) only demotes accounts that mostly repost OTHERS' work; upload the master render to TikTok, never an Instagram download, and never pad a short loop to 60 s.
- **API reach**: no official penalty; the only large study is a vendor's (≈ −9 % Instagram feed, −11 % TikTok under 1 k followers). Replying to comments correlates with +42 % engagement on Threads (Buffer) — the one human gesture worth his minutes. Realistic growth for a 1–5 k Instagram account: ~+20–40 % followers a year (Socialinsider, brand data).


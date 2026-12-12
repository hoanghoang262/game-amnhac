# Roadmap — Vở Nhạc Sáng Tạo (vonhac)

| Node | Goal | Status |
|---|---|---|
| N1 | Foundation: scaffold, theme, audio, 3-octave piano, music logic + tests | done, reviewed |
| N2 | Notebook composer v1 (3 levels), playback sync, pages, print, info | done, reviewed |
| N3 | Redesign v2 (docs/redesign-v2.md + Addendum A): minimal text, layers, build-your-own staff, pencil-case tray, collapsible piano, hoa lá cành, piano optimisation, QoL utilities, Playwright e2e suite | done (art round + behaviour fixes); final re-verify running |
| N4 | Restructure into clean Bun workspace monorepo like ~/ielst-v2: apps/web, apps/api, packages/contracts, packages/core, architecture.yml + dependency-cruiser, AGENTS.md, docs/frontend/DESIGN.md. No behaviour change; e2e must stay green | done (Bun workspaces, FSD web, dependency-cruiser guards, 177 unit + 40 e2e green, screenshots docs/screens/n4-*) |
| N5 | Bút vẽ + stickers (Addendum B) and AI magic wand (web) + apps/api /api/doodle proxy to qwen4-35b-a3b | after N4 |
| N6 | Deploy via nestops: design commit adds LXC 30023 `vonhac` (dmz), backup job, then route vonhac.hoangnh.online after health is green; firewall line on 30010 allowing CT 30023 → the AI gateway CT, port 4000 (owner approved 2026-12-11) | done via P2 (CT 30023, route c967157c, `deploy/`); the 30010 → :4000 AI flow waits for N5 |
| N7 | Song import MVP (offline): MusicXML/MIDI/ABC import, kid simplifier (C major, C4–G5 white keys, quantise, phrases, per-grade), teacher review editor, boards: play-along on rainbow piano (wait mode), Lớp 1 bead chart, phrase jigsaw; 5–10 public-domain folk songs | after N6 |
| N8 | Server audio transcription on RTX 2080 Ti (vocal separation → SOME/Basic Pitch/VocalParse → Beat This → MusicXML) after a 20-song benchmark; uploads private per teacher, deleted after processing | later |
| N9 | OMR from sheet photos (Audiveris as separate AGPL service; LLM only for title/lyrics text) | later |

Research notes: song→board study (2026-12-11) concluded symbolic import first; audio = draft for teacher correction; vision LLMs must not decide notes; never generate songs from a name.


## v4 classroom tool (docs/design/classroom-tool.md, approved 2026-12-11) — CURRENT FOCUS
Owner re-scoped: teacher-first tool on the teacher's machine/TV, no login. The v3 platform below is parked (code kept, not routed).
| Node | Goal | Status |
|---|---|---|
| M1 | Score model v3 (sixteenth ticks, keys, pickup, ties, lyrics ×3, rhythm rows ×3, ≤32 bars), timeline, beat-aligned layout | done, reviewed |
| A1 | Band audio: 7 synthesized percussion voices, 4 melody timbres, multi-track live player | done, reviewed |
| U1 | Classroom screen replacing the notebook at `/` (offline file + site) | built; in review |
| E1 | Examples (folk/public-domain + textbook-style rhythm), ship to vonhac.hoangnh.online, push to github.com/hoanghoang262/game-amnhac | examples done (9 "Bài mẫu" in Thư viện, credits in ☰ Thông tin; `features/library/examples.ts`); perf test calibrated; ship + push next |
| later | Song import (name/image/MusicXML → score), repeats with endings, Curwen hand signs, optional student join by QR | |

## v3 platform (docs/platform-design.md, approved 2026-12-11)
| Node | Goal | Status |
|---|---|---|
| P0a | Icon set package `@vonhac/ui-icons` (~55 hand-drawn SVG icons, contract docs/contracts/icons.md) + gallery | done, reviewed |
| P0b | Clickable prototype of teacher / student / TV shells at apps/web/proto.html (mock data, BroadcastChannel live) | done, reviewed — awaiting owner review |
| C0 | API contracts in packages/contracts + docs/contracts/api.md (VonhacApi, parsers, public live view) | done, reviewed |
| P1 | Real shells on contracts (student join/pick/picture code/home, teacher classes + real QR + print cards, TV, /thiet-ke), mock + http adapters, platform build | done, reviewed |
| P2 | Backend base (apps/api, SQLite, identity: Cloudflare Access + student sessions, classroom) + deploy LXC 30023 (plan: docs/deploy.md) | code done, reviewed; CT 30023 created (nestd commit e5cefb58); app live at vonhac.hoangnh.online (route c967157c); teacher area closed until nestd path-scoped Access + teacher emails |
| P3 | Assignments: templates, submit, grade, student home | |
| P4 | TV lessons: steps, SSE, live control | |
| P5 | Drawing, stickers, AI magic wand | |
| P6 | Song library: import, simplify, teacher review; play-along + phrase order | |
| P7 | Offline package export for the Sở | |

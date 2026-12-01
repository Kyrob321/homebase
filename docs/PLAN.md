# Homebase build plan (living notes)

Decisions and status for the next phase of Homebase. Any Claude session working on this repo
should read this first and update it at each checkpoint.

## Pages
- Round 1 ideas: https://claude.ai/artifact/4MtvXRoYezJmHVHxYuSPUD (owner-only)
- Build plan: https://claude.ai/artifact/9FbH76ysJpKbUXLHwt9Uyu (owner-only)

## Picked (round 1)
Find that scene · Ask your feed · Macro ring on Home · Game-day mode · Save for later, everywhere ·
Private lane · Weekly Arcade game

## Decisions
- Scheduled Claude tasks (Claude plan usage, no API tokens) do judgment work; GitHub Actions does fetching.
- Private lane: the phone makes its own key pair and keeps the private key on the device
  (passcode = app lock). Only the public key is uploaded, via an owner-only GitHub request like
  "Add channel". Writers encrypt with the public key. New phone = "Pair this phone" again.
- Plain copy of private data lives in the private repo Kyrob321/homebase-private (created).
- Macro ring refreshes at 10am, 3pm and 9pm (America/Los_Angeles). Source: the user's Claude Sheet
  "Food & Macro Tracker", Targets tab rows 11-15 (calories, protein, carbs, fat, added sugar:
  target, eaten today, left, %).
- Find that scene: titles and descriptions first. Free transcript routes that imitate YouTube's own
  apps are not used. Decide later whether to add an official transcript service.
- Ask your feed: about 1 question a week, answered by Claude from the history archive and the
  private repo.
- Weekly game: the user pitches a short idea any time; Claude builds it; it arrives Friday
  afternoon for the weekend. Keep or Trash in the Arcade. Games are simple, original, with upgrades
  and endless levels, in the vein of needle-in-a-haystack or moon-cleaning games; sometimes themed
  on things the user likes (football, The Office, Psych). If no pitch, Claude picks a theme.

## Build order and status
0. Trial run: done. Food Tracker read works (Claude Docs connector). Transcript scraping: not used.
1. Free wins: done. Game-day mode, Save for later, history archive (archive/YYYY-MM.json, committed daily).
2. Private lane: done. On-device keys (js/private.js), pairing via "Pair phone" request, scripts/seal.mjs.
3. Macro ring: done in the app; scheduled Claude task follows docs/tasks/macro-ring.md.
4. Find that scene: done (Watch → Find that scene; titles, descriptions, chapter times). Ask your feed:
   copy-a-question button; Claude reads archive/ and Kyrob321/homebase-private.
5. Weekly game: done. First game arcade/fumble-finder; Friday task follows docs/tasks/weekly-game.md;
   Keep/Trash/Game idea requests handled by scripts/request.mjs.

## Status notes (Dec 1)
- Scheduled tasks created from a Claude Code session start without GitHub access or connectors, so
  "Homebase macro ring" and "Homebase weekly game" are PAUSED. To run them, edit them on claude.ai:
  attach Kyrob321/homebase (+ Kyrob321/homebase-private for macros), the Claude Docs connector (macros),
  and the "Homebase" environment (allows kenney.nl, opengameart.org, quaternius.com); then turn them on.
- Weekly builds also obey config/arcade.json "autoBuild" (Arcade switch). Currently off.
- Game quality standard: docs/tasks/weekly-game.md; shared kit arcade/_kit/kit.js; assets via
  scripts/assets/kenney.sh and scripts/assets/render-sprite.py (Blender as bpy).

## Church side (replacing Blue Letter Bible), started Dec 1
- Round 1 ideas page: https://claude.ai/artifact/JbUaXB2ydvfL69YpgdM6rL (owner-only). Waiting on picks.
- Locked in (Dec 1): Gladstone campus; KJV translation (offline); service Sunday 10:00 (church mode on around then).
- Round 1 picks (all Yes): Sunday brief, Next-passage finder, Five-day lead-up, Church mode, Instant verse jump,
  Notes that stick to verses, Hold to compare, Tap a word for Greek/Hebrew, Cross-references, Classic commentaries,
  Offline search, Every New Life sermon by passage, Monday recap card, Sunday morning lock.
- Rule: no AI, fully offline, no data use (Bible packs download once on Wi-Fi; only a tiny weekly church update).
- Build plan: https://claude.ai/artifact/XaQ4iYNE3ETbaaTGAZ9rkK — phases: 1 Bible core, 2 study tools, 3 New Life week.
  Answers: weekly update automatic; Matthew Henry Concise; all three phases.
- Built Dec 1 (all three phases):
  - bible/ data from scripts/bible/fetch.sh + build.mjs (KJV+Strong's, BSB, WEB, Strong's lexicon, OpenBible xrefs, MHC).
    334 files, 23 MB raw (~7 MB gzipped); saved on the phone with "Save for offline" (cache bible-v1, manifest version).
  - js/bible.js (data, refs, search, notes, church mode, Sunday lock), js/views/bible.js (pages), js/views/church.js (cards).
  - Routes: #/bible, #/bible/B/C(/V), #/bible/search/<q>, #/bible/notes, #/bible/sermons. Bible is under More.
  - Sunday lock default Sun 9:50-11:45: only Bible pages open (arcade too). "End now" lifts it for the day.
  - scripts/church.mjs: Gladstone podcast RSS (300 sermons; JSON backfill once), live link gladstone.online.church,
    next passage = livestream title (none on online.church) or the chapter-by-chapter pattern (labelled "likely").
  - The "watch only" week was replaced by checking the first real sync output (it was right).
- Facts: New Life Church (newlifenw.com) has West Linn, Oregon City, Gladstone and Wilsonville campuses;
  sermons are posted after the service with passage, pastor, audio, video and a talk sheet; series "One Story".
  newlifenw.com is blocked from Claude's sandbox but reachable from GitHub Actions.
- Free offline text: BSB (public domain since 2023), KJV, WEB. Original-language data: STEPBible (CC BY 4.0).
  NIV/ESV can't be bundled. Notes and prayers belong in the Private lane; church audio/talk sheets are linked, not copied.

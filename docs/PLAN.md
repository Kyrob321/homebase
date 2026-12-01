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
0. Trial run: Food Tracker read works (Claude Docs connector). Transcript scraping: not used.
1. Free wins: Game-day mode, Save for later, history archive. NEXT
2. Private lane: on-device keys, pairing request, Unlock screen, private repo sync.
3. Macro ring: scheduled Claude task 3x/day writes encrypted totals.
4. Find that scene (titles/descriptions) + Ask your feed.
5. Weekly game: pitch box, Friday build task, Keep/Trash.

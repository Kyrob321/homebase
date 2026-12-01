# Homebase

Personal media hub for iPhone: Seahawks, Oregon Ducks and Trail Blazers scores and news, The Babylon Bee, new podcast episodes, a private daily snap, your X archive, and an Arcade with Dingerverse and Blacktop Blitz.

Works offline. Whenever the phone has signal it saves the latest copy; with no signal you see the last sync.

## How it works
- **GitHub Actions** (`.github/workflows/site.yml`) runs every hour for free: fetches ESPN, the Bee's RSS feed and podcast feeds, copies in the latest games, and publishes to GitHub Pages. No AI or API keys.
- **The app** is a home-screen web app. A service worker keeps the app, data, images and games on the phone.
- **Settings** live on the phone. Tap the sliders icon to tune content. Tap the Homebase logo 7 times for Developer mode (theme, sync, Spotify, storage, backup).

## Change what it follows
- Teams: `config/teams.json` (ESPN team ids)
- Podcasts: `config/podcasts.json`, e.g. `{ "search": "Show Name" }`
- Article feeds: `config/feeds.json`

## Install on iPhone
Open https://kyrob321.github.io/homebase/ in Safari → Share → Add to Home Screen.

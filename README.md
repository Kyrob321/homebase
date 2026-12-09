# Homebase

Personal media hub for iPhone. Home is one finite feed of everything new: posts from X accounts you pick, videos from YouTube creators you follow, The Babylon Bee, NFL news, and Seahawks / Oregon Ducks / Trail Blazers news and games. Each kind of content also has its own page (Sports, Watch, X, The Bee, Listen, Daily snap, X archive) and each game has its own page in the Arcade (Dingerverse, Blacktop Blitz). Every list ends with a "You're out of ___" card instead of scrolling forever.

Works offline. Whenever the phone has signal it saves the latest copy; with no signal you see the last sync.

## How it works
- **GitHub Actions** (`.github/workflows/site.yml`) runs every hour for free: fetches ESPN, the Bee's RSS feed and podcast feeds, copies in the latest games, and publishes to GitHub Pages. No AI or API keys.
- **The app** is a home-screen web app. A service worker keeps the app, data, images and games on the phone. When a newer game version is published, the Arcade replaces the phone's copy by itself (on open, and before you play).
- **Settings** live on the phone. Tap the sliders icon to tune content. Tap the Homebase logo 7 times for Developer mode (theme, sync, Spotify, storage, backup).

## Clean video and post filtering
- Videos play inside Homebase with YouTube's suggestions turned off; when a video ends the player is removed before YouTube's suggestion grid appears.
- Clean mode word list, Hide Shorts, and a thumbnail check (a small image model that runs on GitHub's computer during sync, no AI service) hide revealing or suggestive videos and X images. Adjust in Tune.
- "For you" suggestions come only from the topics in `config/youtube.json`, each built from a few hand-picked channels (no key needed). A topic can optionally use YouTube search instead (SafeSearch strict) with a `YOUTUBE_API_KEY` secret.

## Optional keys (repository secrets)
| Secret | What it turns on | Cost |
|---|---|---|
| `YOUTUBE_API_KEY` | Optional search-based "For you" topics (not needed by default) | Free (Google Cloud, YouTube Data API v3) |
| `X_BEARER_TOKEN` | Posts from X accounts in `config/x.json` | X charges for API use |
| `VAPID_PRIVATE_KEY` + `PUSH_SUBSCRIPTIONS` | Phone alerts for new videos | Free |

## Change what it follows
- YouTube creators and suggestion topics: `config/youtube.json`
- X accounts: `config/x.json`
- Teams: `config/teams.json` (ESPN team ids)
- Podcasts: `config/podcasts.json`, e.g. `{ "search": "Show Name" }`
- Article feeds: `config/feeds.json`

## Install on iPhone
Open https://kyrob321.github.io/homebase/ in Safari → Share → Add to Home Screen.

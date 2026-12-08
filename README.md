# FoMuse — Native iOS Client for Wajo Fo (Unsigned IPA via GitHub Actions)

Standalone React Native / Expo iOS app adapted from `rrs301/muse-ai-mobile-app-clone` (MIT) and wired **directly** to your Wajo Fo account (`agent.api.wajo.ai`, `user.api.wajo.ai`, `login.wajo.ai`) — zero external backend, zero Supabase, zero OpenAI/Composio keys required.

## Features
- **Native OAuth2 PKCE Sign-In** (`login.wajo.ai` → `wajo://auth` → `/auth/native-redeem` + auto-refresh) + manual token fallback if the official Wajo app owns `wajo://`.
- **Live NDJSON Chat Streaming** (`POST /v1/sessions/{sessionId}:run`, live `textDelta`, tool-call pills, `:stop` abort button, full `/events` history).
- **Multi-Bot Teammates** in the Sidebar: create custom Fo personas with their own role prompt and dedicated Fo session.
- **Feed, Ideas, Tasks & Tools Tabs** wired live to `/v1/artifacts`, `/v1/sessions:recent`, `/v1/attention:mine`, `/v1/users/fompts:feed`, `/v1/tasks:mine`, `/v1/oauth/providers`, `/v1/users/me/oauth/grants`, and `/v1/mcp-servers`.
- **Automated Unsigned `.ipa` Build** via `.github/workflows/build-ios-ipa.yml` (ready for SideStore / AltStore / TrollStore / Sideloadly).

## Deploy to GitHub & Build Your `.ipa`

```bash
cd fo-muse-ios
git init
git add .
git commit -m "Initial FoMuse iOS app"
git branch -M main
git remote add origin https://github.com/<DEIN-USER>/fo-muse-ios.git
git push -u origin main
```

Then open your repository on GitHub → **Actions** → **Build Unsigned iOS IPA** → download the **`FoMuse-unsigned-ipa`** artifact and install it via SideStore / AltStore / Sideloadly.

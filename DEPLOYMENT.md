# Deployment Guide

This document describes how to deploy Riichi Tracker to production on Cloudflare.

## Overview

Riichi Tracker deploys to two Cloudflare services:

1. **Cloudflare Pages** - Hosts the static PWA (HTML, CSS, JS, assets)
2. **Cloudflare Workers + Durable Objects** - Runs the Room server WebSocket handler

## Prerequisites

- Cloudflare account with access to your domain
- `wrangler` CLI installed (`npm install -g wrangler`)
- GitHub repository forked from `Blxckmage/mochiten`
- Domain pointed to Cloudflare nameservers

## Part 1: Set Up Cloudflare Pages

### 1a. Connect GitHub Repository

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com)
2. Select your account → Pages
3. Click "Create a project" → "Connect to Git"
4. Authorize GitHub and select your `mochiten` fork
5. Click "Begin setup"

### 1b. Configure Build Settings

**Project name:** `mochiten` (or your preferred name)

**Build command:** `npm run build`

**Build output directory:** `dist`

**Root directory:** `/` (leave default)

**Environment variables:**
- None required for deployment (all are runtime defaults)

### 1c. Configure Custom Domain (Fork Only)

If you're deploying a fork:

1. After Pages project is created, go to "Custom domains"
2. Add your custom domain (e.g., `riichi.yourfork.dev`)
3. **Do NOT publish the upstream CNAME** (`riichi.onecomp.one`)
4. Use only your fork's custom domain

If upstream maintainer is deploying:
- May use `riichi.onecomp.one` or similar upstream domain
- Forks should use distinct domain to avoid conflicts

### 1d. Deploy

Pages automatically deploys on push to `main` branch. Manual deploy:

```bash
# Build locally
npm run build

# Or trigger rebuild in Cloudflare Pages dashboard:
# Dashboard → Pages → mochiten → Deployments → Retry deployment
```

## Part 2: Deploy Room Server (Cloudflare Workers + Durable Objects)

### 2a. Authenticate with Cloudflare

```bash
wrangler login
```

This opens a browser to authorize your Cloudflare account.

### 2b. Create KV Namespace for Rate Limiting

```bash
# Production namespace
wrangler kv:namespace create "RATE_LIMIT"

# Preview namespace (for local testing)
wrangler kv:namespace create "RATE_LIMIT" --preview
```

This outputs namespace IDs. Update `wrangler.jsonc`:

```jsonc
"kv_namespaces": [
  { 
    "binding": "RATE_LIMIT", 
    "id": "YOUR_PRODUCTION_ID",
    "preview_id": "YOUR_PREVIEW_ID"
  }
]
```

### 2c. Deploy Worker

```bash
# Deploy to production
wrangler deploy

# Or dry-run to preview
wrangler deploy --dry-run
```

This deploys:
- Worker script (WebSocket handler at `https://your-worker.workers.dev`)
- Durable Objects class (Room)
- KV namespace (rate limiting)

### 2d. Configure Custom Domain for Worker

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com) → Workers & Pages → mochiten-rooms
2. Click "Settings" → "Domains & Routes"
3. Add route: `example.com/rooms/*` → `mochiten-rooms` service

This routes all `/rooms/*` requests through your deployed Worker.

## Part 3: Connect Frontend to Room Server

The frontend client automatically discovers the Room server:

**Default behavior:**
- Same origin (hostname): Uses `window.location.origin`
- Example: `https://example.com/rooms/ABCDEF/ws`

**Environment variable override (optional):**
Create `.env` with:
```
VITE_ROOM_SERVER_URL=https://rooms.example.com
```

Then build: `npm run build`

## Configuration Summary

| Component | Location | Config File | Notes |
|-----------|----------|-------------|-------|
| PWA Frontend | Cloudflare Pages | `.github/workflows/build.yaml` | Auto-deploys on push to main |
| Room Server | Cloudflare Workers | `wrangler.jsonc` | Manual: `wrangler deploy` |
| Rate Limiting KV | Cloudflare KV | `wrangler.jsonc` | Created via `wrangler kv:namespace create` |
| Custom Domain | Cloudflare DNS | Dashboard → Pages/Workers | Configure per-service |
| Protocol Version | Code | `shared/room.ts` | `ROOM_PROTOCOL_VERSION = 3` |

## Testing Multi-Device Connectivity

1. Deploy frontend to your domain
2. Deploy Worker to `/rooms/*` route
3. Create a new Room from phone #1
4. Join Room from phone #2 (separate network)
5. Verify real-time sync:
   - Player joins → SeatLobby updates on all devices
   - Seat assignment changes → all devices see updated state
   - Pen holder starts game → Compass appears on all devices

## Rate Limiting

Room creation is limited to **10 rooms per IP per hour**.

**Limits:**
- Max 10 room creations per client IP
- Sliding window: 1 hour
- Tracking via Cloudflare KV

**Response on rate limit:**
```json
{
  "error": "Rate limit exceeded. Max 10 rooms per hour."
}
```

HTTP Status: `429 Too Many Requests`

## Protocol Version Validation

Clients with unknown protocol version are rejected:

**Server error response:**
```json
{
  "t": "error",
  "code": "protocol-mismatch"
}
```

Current protocol version: **3**

Clients must match `ROOM_PROTOCOL_VERSION` in `shared/room.ts`.

## AGPL-3.0 Compliance

Deployed app displays:
- **GitHub source link** in top-right corner (GitHub icon)
- **AGPL-3.0 License link** in footer

Both link to `https://github.com/Blxckmage/mochiten`.

**Required for:** Any modifications or distributions must maintain source link and license.

## Troubleshooting

### Worker not receiving WebSocket connections
- Verify custom domain route: `example.com/rooms/*` → `mochiten-rooms`
- Check Worker logs: Dashboard → Workers → mochiten-rooms → Logs
- Verify KV namespace ID matches `wrangler.jsonc`

### Rate limit always triggered
- Check KV namespace is created and bound correctly
- Verify `CF-Connecting-IP` header is passed through (Cloudflare default)

### Protocol mismatch errors from clients
- Ensure frontend and Worker are deployed from same commit
- Check `ROOM_PROTOCOL_VERSION` in both `shared/room.ts` and compiled Worker

### Pages build fails
- Verify Node 26+ is selected in build settings
- Check `npm run build` works locally: `npm ci && npm run build`
- Review build logs in Cloudflare Pages dashboard

## Deployment Checklist

- [ ] Cloudflare account created and domain configured
- [ ] GitHub repository connected to Cloudflare Pages
- [ ] Pages build settings configured (build command, output directory)
- [ ] Custom domain set for Pages (fork or upstream)
- [ ] KV namespace created for rate limiting
- [ ] `wrangler.jsonc` updated with KV namespace IDs
- [ ] Worker deployed via `wrangler deploy`
- [ ] Custom domain route added to Worker (`/rooms/*`)
- [ ] Frontend environment variables configured (if needed)
- [ ] Multi-device connectivity tested
- [ ] AGPL source link verified in deployed app
- [ ] Rate limiting tested (create 10+ rooms from same IP)
- [ ] Protocol validation tested (old client version rejected)

## Next Steps

After deployment, see **Issue #1** for live game sync features.

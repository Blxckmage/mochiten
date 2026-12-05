# Deployment Checklist - Riichi Tracker to Cloudflare

Follow these steps to deploy to production. Full details in `DEPLOYMENT.md`.

## Stage 1: Cloudflare Account Setup ✓
- [ ] Create Cloudflare account: https://dash.cloudflare.com/sign-up
- [ ] Add your domain to Cloudflare
- [ ] Update domain nameservers to Cloudflare (nameserver list provided by Cloudflare)
- [ ] Wait for nameserver propagation (usually 5-30 min)

## Stage 2: Connect GitHub to Cloudflare Pages ✓
- [ ] Go to: https://dash.cloudflare.com → Pages
- [ ] Click "Create a project" → "Connect to Git"
- [ ] Authorize GitHub account
- [ ] Select your `mochiten` fork
- [ ] Click "Begin setup"

## Stage 3: Configure Pages Build Settings ✓
- [ ] In Pages project Settings → Builds & deployments
- [ ] **Build command:** `npm run build`
- [ ] **Build output directory:** `dist`
- [ ] **Node.js version:** 26 (or latest)
- [ ] Click "Save"

## Stage 4: Add Custom Domain to Pages ✓
- [ ] In Pages project → Custom domains
- [ ] Click "Set up a custom domain"
- [ ] Enter your domain (e.g., `riichi.yourfork.dev`)
- [ ] Follow DNS configuration prompts
- [ ] **IMPORTANT FOR FORKS:** Do NOT use `riichi.onecomp.one`

## Stage 5: Create KV Namespace for Rate Limiting ✓
Option A - Via Dashboard:
- [ ] Go to: https://dash.cloudflare.com → Workers & Pages → KV
- [ ] Click "Create a namespace"
- [ ] Name: `RATE_LIMIT`
- [ ] Copy namespace ID
- [ ] Create preview namespace: `RATE_LIMIT_preview`
- [ ] Copy preview ID

Option B - Via wrangler CLI:
```bash
wrangler kv:namespace create RATE_LIMIT
wrangler kv:namespace create RATE_LIMIT --preview
```

- [ ] Update `wrangler.jsonc` with namespace IDs:
```jsonc
"kv_namespaces": [
  {
    "binding": "RATE_LIMIT",
    "id": "YOUR_PRODUCTION_ID",
    "preview_id": "YOUR_PREVIEW_ID"
  }
]
```

## Stage 6: Deploy Room Server ✓
```bash
# Install wrangler (if not already installed)
npm install -g wrangler

# Authenticate with Cloudflare (opens browser)
wrangler login

# Deploy the Worker
wrangler deploy
```

- [ ] `wrangler login` succeeds
- [ ] `wrangler deploy` succeeds (shows Worker URL)

## Stage 7: Configure Worker Custom Domain Route ✓
- [ ] Go to: https://dash.cloudflare.com → Workers & Pages → mochiten-rooms
- [ ] Click Settings → Domains & Routes
- [ ] Add route:
  - **Pattern:** `yourdomain.com/rooms/*`
  - **Service:** `mochiten-rooms`
- [ ] Click "Save"

## Stage 8: Verify Deployment ✓

### Test PWA Frontend:
- [ ] Open `https://yourdomain.com`
- [ ] Verify Riichi Tracker loads
- [ ] Verify GitHub icon in top-right (links to source)
- [ ] Verify AGPL footer at bottom (links to license)

### Test Room Creation:
- [ ] Click "New Room"
- [ ] Verify room code appears
- [ ] Verify room code is copyable

### Test Multi-Device Sync (if available):
- [ ] Device #1: Create a room, join as player 1
- [ ] Device #2: Join room from code
- [ ] Verify Device #2 shows player 1 joined in real-time
- [ ] Device #1: Select a seat (e.g., East)
- [ ] Verify Device #2 updates immediately with seat assignment
- [ ] Device #2: Select a seat (e.g., South)
- [ ] Verify Device #1 updates immediately
- [ ] Continue until all 4 seats filled
- [ ] Verify "Start Game" button appears on Device #1 (Pen holder)
- [ ] Click "Start Game"
- [ ] Verify Compass game screen appears on both devices

### Test Rate Limiting (optional):
```bash
# Try creating 11+ rooms from same IP in quick succession
# Request #11 should return: HTTP 429 with rate limit error
for i in {1..12}; do
  curl -X POST https://yourdomain.com/rooms \
    -H "Content-Type: application/json" \
    -d '{"tiles":"","discard":"","wind":"1","round":0,"honourmeld":false,"builtInYakus":true,"customYakus":false}'
done
```

- [ ] Requests 1-10: HTTP 200 (success)
- [ ] Request 11+: HTTP 429 (rate limited)

### Test Protocol Validation (optional):
Connect an old client with protocol version != 3:
- [ ] Should receive error: `{ t: "error", code: "protocol-mismatch" }`

## Troubleshooting

**Pages build failing:**
- Check build logs in Dashboard → Pages → mochiten → Deployments
- Verify `npm run build` works locally
- Ensure Node 26+ is selected in build settings

**Worker not responding:**
- Check Worker logs: Dashboard → Workers → mochiten-rooms → Logs
- Verify custom domain route is configured correctly
- Verify KV namespace ID in `wrangler.jsonc` matches created namespace

**WebSocket connection errors:**
- Verify `/rooms/*` route is configured in Worker
- Check Cloudflare firewall rules (may need to allow WebSocket upgrade)

**Rate limiting always triggered:**
- Verify KV namespace is created and bound
- Check that `CF-Connecting-IP` header is passed through (should be automatic)

**AGPL link not visible:**
- Check HTML footer in browser (F12 → Elements)
- Verify `src/pages/Home.tsx` has footer component
- Rebuild and redeploy if needed

## Post-Deployment

1. **Monitor:** Check Cloudflare dashboard for errors/logs
2. **Test:** Have real users test from multiple networks
3. **Celebrate:** You've shipped Riichi Tracker! 🎉

## Support

For detailed deployment guide, see: `DEPLOYMENT.md`
For troubleshooting: See DEPLOYMENT.md "Troubleshooting" section

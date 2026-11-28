# Room server runs on Cloudflare Durable Objects

The app is a static PWA, but a Room needs one serialized writer and must survive a server restart mid-hanchan. We decided on one Durable Object per Room, with its own storage and WebSocket connections.

We rejected a Node + `ws` service in the existing `compose.yml`: it keeps one deploy target and no vendor, but we would own uptime, restarts, snapshots, and expiry for an app used a few evenings a month. We rejected Firebase/Supabase realtime: it adds a vendor realtime layer without the per-room serialization primitive that makes the Pen cheap.

Consequences: the app deploys in two places (static host and Worker), and local development needs `wrangler`. The client speaks a plain WebSocket protocol, so the server can be re-hosted later without touching the UI.

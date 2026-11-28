# Shared rooms are server-authoritative with a single-writer pen

Several phones share one compass, and two people can reach for it at the same moment. We decided the room server owns the Game document and exactly one Client — the Pen holder — may change it; everyone else is a Viewer. Every write carries the current Version and is rejected if stale.

We rejected CRDT/merge because a scoring tap is an intent ("Seat 2 declares riichi", "Seat 3 wins 12000"), not concurrent text editing; merging two intents silently double-counts. We rejected last-write-wins for the same reason: it drops a player's win without telling anyone.

Consequences: a dead phone can hold the Pen until it expires, and a Viewer is blocked from acting until it takes over. That friction is the point — it is what makes "prevent" real rather than hoped for.

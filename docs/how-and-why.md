# Crowley's QoL: How and Why

The main doc is kept outside the repo. This file holds change log rows written while it was out of reach. Copy them into the main doc.

## Change log

| Version | Change | Why |
|---|---|---|
| unreleased (after 0.5.0) | `targetUuids()` in `cunning-strike.js` reads `target.token` from `message.system.targets` and resolves it with `tokenDocument()`. | dnd5e 6 saves targets as `{ token, actor, name, ac }` descriptors with no `uuid` field, so the fallback to the damage message's saved targets always returned nothing. `attackTargets()` in `weapon-masteries.js` already did it this way. |

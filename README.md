# Arcadia's Network System — SillyTavern Extension

Prototype v0.2.1 with **Selective World Event Sync** for the active SillyTavern chat.

## Event rules
Arcadia Network is deliberately **not** a combat/activity log.

- Ordinary monsters (including slimes), routine combat, routine dialogue, player actions, inventory changes, and level-ups are never published automatically.
- A `boss_defeated` event is allowed only after a clearly established boss has actually been defeated. The player's identity should remain undisclosed unless the story explicitly makes it public.
- `party_request` is for an adventurers/NPC recruiting companions for a specific outing.
- `help_request` is for an adventurer/NPC in immediate trouble asking for help.
- `rumor` and `world_news` are reserved for meaningful public developments.
- Random adventurer events should be occasional, location-appropriate, and not forced into every AI reply.
- Events have stable IDs and statuses: `open`, `in_progress`, `completed`, `failed`, or `expired`. Updates must reuse the original event ID.
- Feed entries are scoped to the active SillyTavern chat.

## AI instruction
Open Arcadia Network > Settings > Copy instruction and add it to the Arcadia RPG system prompt or an always-active Lorebook entry. The AI must emit structured HTML comment markers for qualifying events. If no qualifying event occurs, it must emit no marker.

Example new party request:

```html
<!-- ARCADIA_EVENT {"action":"create","event_id":"maria-red-worm-hunt","kind":"party_request","author":"Maria","level":8,"location":"Earl Village Gate","title":"Looking for a hunting party","text":"I'm looking for adventurers to hunt red worms with me. I'm level 8. Meet me at the gate if you're interested.","status":"open"} -->
```

Example update when that event is actually completed:

```html
<!-- ARCADIA_EVENT {"action":"update","event_id":"maria-red-worm-hunt","status":"completed","text":"The red worm hunt is over. Thank you to everyone who joined."} -->
```

Allowed kinds: `boss_defeated`, `party_request`, `help_request`, `rumor`, `world_news`.

## Install / update
1. Upload the four files (`manifest.json`, `index.js`, `style.css`, `README.md`) to the repository root, replacing the previous versions.
2. Update the existing extension from its Git repository URL in SillyTavern, or reinstall it if the updater is unavailable.
3. Reload SillyTavern.
4. Open Arcadia Network > Settings, enable Story Sync, and copy the instruction into the RPG system prompt or an always-active Lorebook entry.

## Limitations
The extension does not generate NPC events by itself and does not run an additional AI call. The connected chat model must create plausible events and emit markers. Event outcomes and consequences remain the responsibility of the RPG prompt/game rules. Runtime behavior must be tested in the user's SillyTavern build.

Data is stored in the current SillyTavern user's extension settings. No Arcadia Network data is sent to an external service by this extension.

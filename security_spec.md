# Security Spec — Legal World Online Presence, Avatar Shop, Combat, Admin & Chat

## 1. Data Invariants
- `/players/{playerId}`:
  - Keyed by valid Firebase Auth UID (`^[a-zA-Z0-9_\-]+$`, 1–128 chars). Zero PII.
  - `isAdmin` strictly equals verified email match `azulferry8@gmail.com` (`email_verified == true`).
  - `displayName` strictly 3–20 chars matching `^[a-zA-Z0-9_]+$`.
  - `equipped` is a map containing only valid slot keys (`shirt`, `pants`, `shoes`, `wings`, `cap`, `backpack`, `head`, `bracelets`, `necklace`, `mask`, `helmet`, `weapon`), each a string max 40 chars.
  - `hp` is bounded `0..100`; `kills`/`deaths`/`trophies` bounded `0..100000`; `level` bounded `1..999`; `exp` bounded `0..999999`.
  - `list` queries are strictly scoped to `resource.data.online == true || isAdmin()`.
  - Verified admin may update `['level', 'exp', 'trophies', 'updatedAt']` or `['commandsEnabled', 'updatedAt']` on any player record. Non-admins cannot modify `commandsEnabled` and can only initialize it to `false`.
  - `invisible` optional boolean toggled by the player when executing `/invisible`.
- `/robuxDrops/{dropId}`:
  - Strictly created by verified `isAdmin()` only (`issuedBy == request.auth.uid`, `count` bounded `1..30`, `valuePerCoin` bounded `1..100`, `createdAt == request.time`). Readable by verified players so everyone sees the sky rain. Immutable (`allow update: if false`); delete restricted to `isAdmin()`.
- `/wallets/{playerId}`:
  - Owner-private (read/write only by owner or verified admin).
  - On `create` by non-admin: `robux` MUST equal `0` and `purchasedItems` MUST be empty (`size() == 0`).
  - Verified admin may `create` or `update` a player's wallet to grant Robux (`0..999999`) or items (`<= 100`).
  - On `update` by owner:
    - Purchase action: `robux` decreases (stays `>= 0`) and `purchasedItems` grows by 1 item (max 100).
    - Earn reward action: `robux` increases by at most `+100` per write and `purchasedItems` is unchanged.
- `/combatHits/{hitId}`:
  - Immutable (`allow update: if false`).
  - `attackerUid == request.auth.uid`, `targetUid != request.auth.uid`, `damage` bounded `1..100`, `createdAt == request.time`.
  - `list`/`get` restricted to attacker, target, or admin.
- `/combatKills/{killId}`:
  - Victim-created (`victimUid == request.auth.uid`, `killerUid != request.auth.uid`, `claimed == false`, `createdAt == request.time`).
  - Only `killerUid` can transition `claimed` from `false` to `true` (prevents double bounty claims).
  - `list`/`get` restricted to killer, victim, or admin.
- `/adminActions/{actionId}`:
  - `kill` and `grant_level` strictly created by verified `isAdmin()` only.
  - `expulse` created by verified `isAdmin()` or a verified player whose `/players/{uid}.commandsEnabled == true` (cannot target admin).
  - `get`/`list`/`delete` restricted to `targetUid == request.auth.uid || isAdmin()`. Immutable (`allow update: if false`).
- `/serverAlerts/{alertId}`:
  - Global marquee alert readable by verified users (`allow get, list: if isVerified()`).
  - Created only by verified `isAdmin()` or a verified player with `commandsEnabled == true`, with `message` `1..140` chars and `createdAt == request.time`.
  - Immutable (`allow update: if false`); delete restricted to `isAdmin()`.
- `/chatMessages/{messageId}`:
  - Public in-game room chat readable by verified users (`allow get, list: if isVerified()`).
  - Created only by verified users with `uid == request.auth.uid`, `isAdmin == isAdmin()`, valid username, `level` `1..999`, `text` `1..140` chars, `createdAt == request.time`.
  - Immutable (`allow update: if false`); moderation delete restricted to `isAdmin()`.

## 2. The "Dirty Dozen" Rejected Payloads
1. Unauthenticated read/write/list on any collection.
2. Unverified Google account (`email_verified: false`) attempting any write or admin action.
3. Non-admin setting `isAdmin: true` on `/players/{uid}` or `/chatMessages/{id}`.
4. Non-admin creating an `/adminActions` kill or level-grant command.
5. Non-admin updating another player's `level`, `exp`, or `robux`.
6. Creating `/wallets/{uid}` as non-admin with `robux: 9999` instead of `0`.
7. Non-admin updating `/wallets/{uid}` to mint `+50000` Robux in one write.
8. Reading another player's private `/wallets/{otherUid}`.
9. Shadow field injection in any collection (`hasAll` + `hasOnly`).
10. Sending a `/combatHits` event with `damage: 9999`, self-targeting, or forged `createdAt`.
11. Sending a `/chatMessages` payload longer than 140 chars, empty, or spoofing `uid`/`isAdmin`.
12. Editing or deleting another player's chat message as a non-admin.

## 3. Red Team Audit Summary
- **Identity & Role Spoofing**: Blocked on all 6 collections via strict `isOwner()`, `isAdmin()` (`email_verified == true && email == 'azulferry8@gmail.com'`), and `uid == request.auth.uid`.
- **Shadow Fields & Value Poisoning**: Blocked by `hasAll` + `hasOnly`, explicit map slot checks, string size caps, and numeric bounds.
- **Economy & Progression Safety**: Note that for public production scale, currency earning, level progression, and purchases should eventually be moved to server-side Cloud Functions so trusted clients cannot replay `+100` Robux earns or increment local EXP.
- **Admin Actions Isolation**: Regular players cannot list or forge admin actions; only the verified admin can issue them and only the target or admin can read/consume them.
- **Chat Integrity**: Bounded message size (`1..140`), server timestamp check, immutable edits, and admin-only deletion.

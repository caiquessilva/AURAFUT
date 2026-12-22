# Security Specification — ArenaFC

## 1. Data Invariants
1. **User & PII Isolation**: A user's email and notification opt-ins live exclusively in `/users/{uid}/private/info` and are readable/writable only by `request.auth.uid == uid`.
2. **Team Ownership & Atomic Binding**: Every team in `/teams/{teamId}` must have `ownerId == request.auth.uid` on creation, and `ownerId` is immutable. Creating a team atomically binds `/users/{uid}.teamId == teamId` via `getAfter()`.
3. **Championship Integrity**: Championships in `/championships/{champId}` are owned by `organizerId == request.auth.uid` (verified against an existing team). Teams can only join when `status == 'open'`, `teamIds.size() < maxTeams`, and the caller's own `teamId` from `/users/{uid}` is appended. Finished championships are terminally locked against updates.
4. **Match Master Gate**: Matches under `/championships/{champId}/matches/{matchId}` require the parent championship to exist and be owned by `organizerId == request.auth.uid`. Finished matches are terminally locked.
5. **Notification Isolation**: Notifications in `/notifications/{notifId}` enforce `senderUid == request.auth.uid` on creation and allow read/update(`read`)/delete strictly for `resource.data.recipientUid == request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Identity Spoofing (Team)**: Authenticated User B attempts to create `/teams/team_x` with `ownerId: "user_A"`. Expected: `PERMISSION_DENIED`.
2. **Shadow Field Injection (UserPublic)**: User A updates `/users/user_A` adding `{ isAdmin: true }`. Expected: `PERMISSION_DENIED`.
3. **PII Blanket Read**: User B attempts `get` on `/users/user_A/private/info`. Expected: `PERMISSION_DENIED`.
4. **Path Poisoning (ID Overflow)**: User A tries `get` or `create` on `/teams/` with a 300-char invalid ID containing `$` and spaces. Expected: `PERMISSION_DENIED`.
5. **Orphaned Team Write**: User A tries creating `/teams/t1` without atomically updating `/users/user_A.teamId` to `t1`. Expected: `PERMISSION_DENIED`.
6. **Unauthorized Team Edit**: User B attempts to update `bio` or `availability` on User A's team. Expected: `PERMISSION_DENIED`.
7. **Championship Capacity Bypass**: User B attempts to join a championship where `teamIds.size() == maxTeams`. Expected: `PERMISSION_DENIED`.
8. **Foreign Team Injection**: User B attempts to join a championship using User A's `teamId` instead of their own. Expected: `PERMISSION_DENIED`.
9. **Terminal State Mutation (Championship)**: Organizer tries updating `name` or `status` of a championship already in `status: 'finished'`. Expected: `PERMISSION_DENIED`.
10. **Match Score Tampering**: Non-organizer attempts to update `homeScore` on `/championships/{c}/matches/{m}`. Expected: `PERMISSION_DENIED`.
11. **Timestamp Forgery**: User A attempts creating a team with a backdated `createdAt` not equal to `request.time`. Expected: `PERMISSION_DENIED`.
12. **Notification Cross-Read / List Scraping**: User B queries `/notifications` without scoping `recipientUid == user_B` or reads User A's notification. Expected: `PERMISSION_DENIED`.

# District travel quests and collectible stickers

## Scope
- District detail pages now contain a checklist with three district-specific activities. All 64 districts are covered (192 tasks, English and Bengali). Individual tourist attraction detail pages are unchanged.
- Each district has one distinct, photo-based collectible sticker, made from the existing curated district cover in a new transparent WebP design. The credits manifest is in public/images/district-stickers/credits.json; see existing photo credits for the source images.
- Checkbox changes are saved to the signed-in user's SQLite record. Only the server can complete the district quest. Checking everything is required before a visit can be marked and the sticker collected. Completion is permanent and idempotent for this version; repeated requests cannot award another sticker.
- The district tracker and map now lead to district pages rather than directly toggling a visit.
- The dashboard displays the sticker book with division and collection-status filters, progress, unlock dates and links to the quests.
- Old visited district IDs and passport history are preserved. Legacy visits do not automatically earn the new sticker: complete the new checklist to earn it.
- Checklists are self-reported, not GPS verification. Activities should be undertaken only where safely and legally accessible. No XP, rankings or tourist-attraction visit flags are added.

## Install
Use the updated files against the main branch that already contains the backend and trip-planner updates. Back up the SQLite database before upgrading. Stop the running server, extract the contents of the update ZIP into the project root, and replace matching project files. Do not overwrite your .env, database, or unrelated changes.

Run:

```bash
npm run db:setup
npm run dev
```

The schema adds one optional JSON field to User. Existing records are preserved; old rows with a null value are normalized to empty quest progress when loaded. No new npm dependency is required. Do not commit .env or SQLite files.

## API
- GET /api/districts/:id (and GET /api/districts?id=...) includes a district quest with task identifiers, bilingual text and the sticker URL.
- PATCH /api/user/district-quests/:id with { "taskId": "...", "checked": true } saves one task state. Invalid tasks/types are rejected, completed quests cannot be edited.
- POST /api/user/visited-districts/:id now requires all tasks complete. Returns 409 if incomplete, otherwise returns visited district IDs, passport history, quest progress and a newlyEarned boolean.
- GET /api/auth/me returns the user's persisted districtQuestProgress.

## Verification
`npm test` (49 tests), `npm run lint`, `npm run test:backend` and `npm run build` passed. Backend integration covers authorization, invalid task IDs, incomplete check-in rejection, task unchecking, one-time sticker unlock, account separation and persistence across restart. An old-schema test database with a pre-existing user and visit was also upgraded without deleting its visit/stamp.

The unrelated pre-existing `npm run test:integration` currently fails on stale attraction photo-path expectations (it expects only /public/images/places/, while the existing catalogue already uses /public/images/admin-import/). Browser UI automation could not be completed because the installed Chromium wrapper points to a missing browser binary. The build compiles, and the sticker contact sheet was visually inspected. Test the checklist and dashboard in your local browser before deployment.

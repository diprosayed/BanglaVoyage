# Personal travel journal

Open **My Journey → Travel journal**. A memory records its own district, date,
title, notes, optional actual expenses in whole BDT, and optional 1–5 rating.
Save the memory, then attach up to three personal photos. Search by title, notes,
or district or filter by district. Edit and remove memories and photos at any
time. Recorded expenses are totals for entries with an expense, not estimates;
journal entries do not grant quest completion or passport stickers.

- All APIs require a logged-in user. Every query scopes the entry/photo to that
  user (even when the requesting account is an administrator).
- Photos are privately stored as SQLite BLOBs, not in public images. The browser
  resizes/re-encodes JPEG/PNG/WebP to JPEG up to 1600px, stripping embedded EXIF
  metadata from the uploaded copy. API limits: 2 MiB per photo, 3 photos per
  entry, 60 MiB per account, 200 entries per account.
- New Prisma tables have cascading deletes and no mandatory changes to existing
  rows. The existing `npm run dev` / `npm start` database setup creates them.
  Back up the SQLite database before updating production. For durable journals,
  the deployed Express server needs its own persistent SQLite volume (including
  backups); a static Vercel frontend alone cannot store these entries. Photos and
  journals are not copied into Git or public catalogue exports.
- The existing host/database operator still has access to the database;
  journal data is not end-to-end encrypted.
- OpenAPI details: `/api/docs`, Travel journal tag.
- Run `npm run lint`, `npm test`, `npm run build`, and
  `npm run test:backend` to verify the update.

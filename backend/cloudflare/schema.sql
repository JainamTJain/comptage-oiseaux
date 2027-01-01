-- Comptage Djoudj, team version: the D1 database (free plan). Run once in the D1 console, or with
--   npx wrangler d1 execute comptage-db --local --file=schema.sql      (local tests)
-- Every statement is safe to run twice.
-- Since 1 January 2027 the Worker adds missing columns and tables itself when it starts (ensureSchema in worker.js),
-- so the ALTER TABLE lines below are only needed if you want to run them by hand; running them twice fails harmlessly.
-- Databases made before 26 December 2026 need, once: ALTER TABLE records ADD COLUMN excluded INTEGER NOT NULL DEFAULT 0;
--                                                  ALTER TABLE records ADD COLUMN excluded_by TEXT NOT NULL DEFAULT '';
-- Databases made before 1 January 2027 need, once (captain validation of photos):
--   ALTER TABLE sessions ADD COLUMN review TEXT NOT NULL DEFAULT '';
--   ALTER TABLE sessions ADD COLUMN review_by TEXT NOT NULL DEFAULT '';
--   ALTER TABLE sessions ADD COLUMN review_at TEXT NOT NULL DEFAULT '';
--   ALTER TABLE sessions ADD COLUMN review_reason TEXT NOT NULL DEFAULT '';
--   ALTER TABLE sessions ADD COLUMN review_note TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS users (
  code         TEXT PRIMARY KEY,           -- login, e.g. DJ-07 (not secret)
  name         TEXT NOT NULL DEFAULT '',
  role         TEXT NOT NULL CHECK (role IN ('admin','colonel','captain','ranger')),
  sector       TEXT NOT NULL DEFAULT '',   -- captains and rangers belong to one sector
  line         TEXT NOT NULL DEFAULT '',   -- the line of sight this eco guard follows (lines.id), set by the captain
  pass_hash    TEXT NOT NULL,              -- PBKDF2-SHA-256, hex
  salt         TEXT NOT NULL,              -- 16 random bytes, hex
  must_change  INTEGER NOT NULL DEFAULT 1, -- 1 until the person chooses their own passcode
  active       INTEGER NOT NULL DEFAULT 1,
  fail_count   INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0, -- ms since 1970
  created_by   TEXT NOT NULL DEFAULT '',
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tokens (
  token_hash TEXT PRIMARY KEY,             -- SHA-256 of the token; the token itself is never stored
  code       TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS tokens_code ON tokens(code);

CREATE TABLE IF NOT EXISTS sectors (
  id        TEXT PRIMARY KEY,              -- short id, e.g. S1
  name      TEXT NOT NULL,
  site_code TEXT NOT NULL DEFAULT '',      -- IWC site code once the DPN shares it
  notes     TEXT NOT NULL DEFAULT '',
  active    INTEGER NOT NULL DEFAULT 1,
  sort      INTEGER NOT NULL DEFAULT 0,
  geo       TEXT NOT NULL DEFAULT '',      -- JSON {area: [[lon, lat], ...]}, drawn by the colonel or an administrator
  lines_ver INTEGER NOT NULL DEFAULT 0     -- incremented on every save of this sector's lines (two managers, 409)
);

CREATE TABLE IF NOT EXISTS lines (         -- lines of sight: what one eco guard covers (src/geo.js)
  id         TEXT PRIMARY KEY,             -- e.g. S1-L2
  sector     TEXT NOT NULL,
  name       TEXT NOT NULL DEFAULT '',
  path       TEXT NOT NULL DEFAULT '[]',   -- JSON [[lon, lat], ...]: the path followed, or one point for a fixed post
  side       TEXT NOT NULL DEFAULT 'both', -- both | left | right of the direction of travel
  reach      INTEGER NOT NULL DEFAULT 200, -- metres seen from the path
  fan        TEXT NOT NULL DEFAULT '',     -- fixed post: JSON [from, to] bearings in degrees, clockwise from north
  notes      TEXT NOT NULL DEFAULT '',
  active     INTEGER NOT NULL DEFAULT 1,
  sort       INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS lines_history ( -- previous versions of a sector's lines, kept on every save
  id      TEXT PRIMARY KEY,
  sector  TEXT NOT NULL,
  at      TEXT NOT NULL,
  by      TEXT NOT NULL,                  -- who saved the version that replaced this one
  version INTEGER NOT NULL,               -- the version being replaced
  lines   TEXT NOT NULL DEFAULT '[]'      -- JSON of the lines as they were
);
CREATE INDEX IF NOT EXISTS lines_history_sec ON lines_history(sector, at);

CREATE TABLE IF NOT EXISTS sessions (      -- one dotted photo (one or more species)
  id           TEXT PRIMARY KEY,
  code         TEXT NOT NULL,              -- who dotted it
  sector       TEXT NOT NULL DEFAULT '',
  day          TEXT NOT NULL,              -- YYYY-MM-DD of the count
  at           TEXT NOT NULL DEFAULT '',   -- when it was saved on the phone
  received     TEXT NOT NULL,
  species      TEXT NOT NULL DEFAULT '[]', -- JSON list of species codes
  counts       TEXT NOT NULL DEFAULT '{}', -- JSON {code: count}
  total        INTEGER NOT NULL DEFAULT 0,
  dots_n       INTEGER NOT NULL DEFAULT 0,
  secs         INTEGER NOT NULL DEFAULT 0,
  mode         TEXT NOT NULL DEFAULT '',
  eye          INTEGER,
  complete     TEXT NOT NULL DEFAULT '',   -- JSON promised area
  dots         TEXT NOT NULL DEFAULT '[]', -- JSON [[x,y,code],...]
  meta         TEXT NOT NULL DEFAULT '{}', -- the rest of the phone's record
  photo_key    TEXT NOT NULL DEFAULT '',
  photo_bytes  INTEGER NOT NULL DEFAULT 0,
  photo_pruned INTEGER NOT NULL DEFAULT 0,
  review       TEXT NOT NULL DEFAULT '',   -- '' waiting | ok | no (left out of the sheets) | back (returned to its author)
  review_by    TEXT NOT NULL DEFAULT '',
  review_at    TEXT NOT NULL DEFAULT '',
  review_reason TEXT NOT NULL DEFAULT '',  -- missed | species | blurry | double | other
  review_note  TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS sessions_day ON sessions(day, sector);
CREATE INDEX IF NOT EXISTS sessions_code ON sessions(code, day);

CREATE TABLE IF NOT EXISTS records (       -- the numbers that go into the IWC sheet
  id       TEXT PRIMARY KEY,
  code     TEXT NOT NULL,
  sector   TEXT NOT NULL DEFAULT '',
  day      TEXT NOT NULL,
  at       TEXT NOT NULL DEFAULT '',
  received TEXT NOT NULL,
  sp       TEXT NOT NULL,
  count    INTEGER NOT NULL,
  quality  INTEGER NOT NULL DEFAULT 0,
  source   TEXT NOT NULL DEFAULT '',       -- photo | block | tally
  photo_id TEXT,
  eye      INTEGER,
  visit    TEXT NOT NULL DEFAULT '{}',
  excluded INTEGER NOT NULL DEFAULT 0,     -- 1: a reviewer decided this counts birds already counted (possible double count)
  excluded_by TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS records_day ON records(day, sector);
CREATE INDEX IF NOT EXISTS records_code ON records(code, day);

CREATE TABLE IF NOT EXISTS audit (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  at     TEXT NOT NULL,
  actor  TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS events (      -- what happened, for the phone's "Nouveautés" card
  id        TEXT PRIMARY KEY,
  at        TEXT NOT NULL,
  sector    TEXT NOT NULL DEFAULT '',
  code_from TEXT NOT NULL DEFAULT '',
  code_to   TEXT NOT NULL DEFAULT '',     -- the person this event is addressed to, if any
  kind      TEXT NOT NULL,                -- photo | hand | review | line | assign | account | sector | submission | changed
  ref       TEXT NOT NULL DEFAULT '',     -- session id, record id, line id, account code, submission id
  data      TEXT NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS events_at ON events(at);
CREATE INDEX IF NOT EXISTS events_sector ON events(sector, at);
CREATE INDEX IF NOT EXISTS events_to ON events(code_to, at);

CREATE TABLE IF NOT EXISTS submissions ( -- a sheet handed to Wetlands (or DPN, for a monthly count)
  id          TEXT PRIMARY KEY,
  kind        TEXT NOT NULL,              -- jan | month
  period      TEXT NOT NULL,              -- 2027-01 for the IWC, YYYY-MM for a monthly count
  from_day    TEXT NOT NULL,
  to_day      TEXT NOT NULL,
  by          TEXT NOT NULL,
  at          TEXT NOT NULL,
  totals      TEXT NOT NULL DEFAULT '{}', -- official and dots totals, and the source used per sector
  rows        INTEGER NOT NULL DEFAULT 0,
  notes       TEXT NOT NULL DEFAULT '',
  sheet_sha256 TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS submissions_at ON submissions(at);

CREATE TABLE IF NOT EXISTS usage (       -- how the app is used: screens, steps, errors. Never photo content or typed text.
  id      TEXT PRIMARY KEY,
  code    TEXT NOT NULL,
  sector  TEXT NOT NULL DEFAULT '',
  at      TEXT NOT NULL,
  kind    TEXT NOT NULL,
  screen  TEXT NOT NULL DEFAULT '',
  data    TEXT NOT NULL DEFAULT '{}',
  version TEXT NOT NULL DEFAULT '',
  phone   TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS usage_code ON usage(code, at);

-- The 7 counting sectors, as placeholders until the DPN shares their official names and IWC site codes.
INSERT OR IGNORE INTO sectors (id, name, sort) VALUES
  ('S1','Secteur 1',1),('S2','Secteur 2',2),('S3','Secteur 3',3),('S4','Secteur 4',4),
  ('S5','Secteur 5',5),('S6','Secteur 6',6),('S7','Secteur 7',7);

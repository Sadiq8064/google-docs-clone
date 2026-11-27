-- ============================================================
--  MiniDocs database schema (Cloudflare D1 = SQLite)
-- ============================================================

-- Table 1: users
-- The email id itself is the PRIMARY KEY (no separate user id).
DROP TABLE IF EXISTS users;
CREATE TABLE users (
  email      TEXT PRIMARY KEY,          -- "sadiq@gmail.com"
  password   TEXT NOT NULL,             -- stored as a SHA-256 hash, never plain text
  note_ids   TEXT NOT NULL DEFAULT '[]',-- list of note ids this user created, e.g. ["n_ab12","n_cd34"]
  created_at TEXT NOT NULL              -- when the account was made
);

-- Table 2: notes
-- Every note has its own random unique id, which is the PRIMARY KEY.
DROP TABLE IF EXISTS notes;
CREATE TABLE notes (
  note_id    TEXT PRIMARY KEY,          -- "n_8f2k1a9x"  (random + unique)
  title      TEXT NOT NULL,             -- compulsory
  content    TEXT NOT NULL DEFAULT '',  -- optional, can be an empty string
  email      TEXT NOT NULL,             -- which user created this note
  created_at TEXT NOT NULL,             -- set once, never changes again
  updated_at TEXT NOT NULL              -- changes whenever the note is edited
);

-- An index so that "give me all notes of this user, newest first" stays fast.
CREATE INDEX idx_notes_email_updated ON notes (email, updated_at DESC);

-- Table 3: rate_limits
-- This is how we stop somebody from spamming our API (for example guessing
-- passwords again and again). We simply COUNT the requests.
-- One row = one "who", for example  "auth:sadiq@gmail.com"  or  "api:49.37.2.8"
DROP TABLE IF EXISTS rate_limits;
CREATE TABLE rate_limits (
  rl_key       TEXT PRIMARY KEY,   -- who we are counting
  hits         INTEGER NOT NULL,   -- how many requests they made in this window
  window_start INTEGER NOT NULL    -- when the 60 second window started (ms)
);

-- Want to watch rate limiting work? Run this while using the app:
--   SELECT * FROM rate_limits;

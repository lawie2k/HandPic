-- ============================================================
-- HandPic Supabase (PostgreSQL) Database Setup
-- Run this SQL in the Supabase SQL Editor (Dashboard → SQL Editor).
--
-- This creates the tables needed by the HandPic API.
-- Images are stored in Supabase Storage (bucket: captured-images),
-- so captured_images only holds a path reference, not the data.
-- ============================================================

-- ------------------------------------------------------------
-- Table: users
-- One user can have many captured images and many sessions.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  user_id   INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username  VARCHAR(100) NOT NULL UNIQUE,
  password  VARCHAR(255) NOT NULL  -- bcrypt hash
);

-- ------------------------------------------------------------
-- Table: sessions
-- Relationship: users (1) -> sessions (many)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
  session_id    INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id       INT NOT NULL REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE,
  date_created  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions (user_id);

-- ------------------------------------------------------------
-- Table: captured_images
-- Relationship: users (1) -> captured_images (many)
-- image_path stores the path in Supabase Storage bucket.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS captured_images (
  image_id    INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     INT NOT NULL REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE,
  image_path  TEXT NOT NULL,
  timestamp   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_captured_images_user_id ON captured_images (user_id);
CREATE INDEX IF NOT EXISTS idx_captured_images_timestamp ON captured_images (timestamp);

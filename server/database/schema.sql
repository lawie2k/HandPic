-- ============================================================
-- HandPic MySQL Database Setup
-- Run this file once to create the full database and tables.
--
-- Example (command line):
--   mysql -u root -p < database/schema.sql
--
-- Or in MySQL Workbench: open this file and execute all.
-- ============================================================

-- Create database
CREATE DATABASE IF NOT EXISTS school_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE school_db;

-- ------------------------------------------------------------
-- Table: users
-- One user can have many captured images and many sessions.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  user_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username  VARCHAR(100) NOT NULL,
  password  VARCHAR(255) NOT NULL COMMENT 'Required; bcrypt hash',
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_users_username (username)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- Table: sessions
-- Relationship: users (1) -> sessions (many)
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS sessions (
  session_id    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id       INT UNSIGNED NOT NULL,
  date_created  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (session_id),
  KEY idx_sessions_user_id (user_id),
  CONSTRAINT fk_sessions_user
    FOREIGN KEY (user_id) REFERENCES users (user_id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- Table: captured_images
-- Relationship: users (1) -> captured_images (many)
-- image_data stores base64 PNG data URL from the app.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS captured_images (
  image_id    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     INT UNSIGNED NOT NULL,
  image_data  LONGTEXT NOT NULL,
  timestamp   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (image_id),
  KEY idx_captured_images_user_id (user_id),
  KEY idx_captured_images_timestamp (timestamp),
  CONSTRAINT fk_captured_images_user
    FOREIGN KEY (user_id) REFERENCES users (user_id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- Optional: verify tables were created
SHOW TABLES;

-- If you already created the database with optional password, run this once:
-- ALTER TABLE users MODIFY password VARCHAR(255) NOT NULL;

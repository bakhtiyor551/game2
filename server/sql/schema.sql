-- Street Empire — MySQL schema (Stage 1 skeleton)
-- Engine: InnoDB / utf8mb4

CREATE DATABASE IF NOT EXISTS street_empire
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE street_empire;

CREATE TABLE IF NOT EXISTS users (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  display_name  VARCHAR(64) NOT NULL,
  role          ENUM('player','mod','admin') NOT NULL DEFAULT 'player',
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS characters (
  id           BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id      BIGINT UNSIGNED NOT NULL,
  name         VARCHAR(32) NOT NULL,
  money        INT NOT NULL DEFAULT 500,
  health       SMALLINT NOT NULL DEFAULT 100,
  pos_x        FLOAT NOT NULL DEFAULT 0,
  pos_y        FLOAT NOT NULL DEFAULT 1,
  pos_z        FLOAT NOT NULL DEFAULT 0,
  rotation_y   FLOAT NOT NULL DEFAULT 0,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_characters_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS items (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code        VARCHAR(64) NOT NULL UNIQUE,
  name        VARCHAR(128) NOT NULL,
  category    ENUM('item','clothing','key','document','money','weapon') NOT NULL DEFAULT 'item',
  stackable   TINYINT(1) NOT NULL DEFAULT 1,
  max_stack   INT NOT NULL DEFAULT 99
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inventory (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  character_id  BIGINT UNSIGNED NOT NULL,
  item_id       INT UNSIGNED NOT NULL,
  quantity      INT NOT NULL DEFAULT 1,
  meta_json     JSON NULL,
  CONSTRAINT fk_inv_char FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
  CONSTRAINT fk_inv_item FOREIGN KEY (item_id) REFERENCES items(id),
  UNIQUE KEY uq_char_item (character_id, item_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS vehicles (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  character_id  BIGINT UNSIGNED NULL,
  model_code    VARCHAR(64) NOT NULL,
  plate         VARCHAR(16) NOT NULL,
  pos_x         FLOAT NOT NULL DEFAULT 0,
  pos_y         FLOAT NOT NULL DEFAULT 0,
  pos_z         FLOAT NOT NULL DEFAULT 0,
  rotation_y    FLOAT NOT NULL DEFAULT 0,
  fuel          FLOAT NOT NULL DEFAULT 100,
  health        FLOAT NOT NULL DEFAULT 100,
  garage_id     BIGINT UNSIGNED NULL,
  CONSTRAINT fk_veh_char FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS houses (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code          VARCHAR(64) NOT NULL UNIQUE,
  price         INT NOT NULL,
  owner_char_id BIGINT UNSIGNED NULL,
  pos_x         FLOAT NOT NULL,
  pos_y         FLOAT NOT NULL,
  pos_z         FLOAT NOT NULL,
  CONSTRAINT fk_house_owner FOREIGN KEY (owner_char_id) REFERENCES characters(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS businesses (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code          VARCHAR(64) NOT NULL UNIQUE,
  type          VARCHAR(64) NOT NULL,
  price         INT NOT NULL,
  income_hour   INT NOT NULL DEFAULT 0,
  owner_char_id BIGINT UNSIGNED NULL,
  CONSTRAINT fk_biz_owner FOREIGN KEY (owner_char_id) REFERENCES characters(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS missions (
  id          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code        VARCHAR(64) NOT NULL UNIQUE,
  title       VARCHAR(128) NOT NULL,
  type        ENUM('main','side','random') NOT NULL DEFAULT 'side',
  reward_money INT NOT NULL DEFAULT 0,
  payload_json JSON NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS mission_progress (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  character_id  BIGINT UNSIGNED NOT NULL,
  mission_id    INT UNSIGNED NOT NULL,
  status        ENUM('locked','active','completed','failed') NOT NULL DEFAULT 'locked',
  progress_json JSON NULL,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_mp_char FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
  CONSTRAINT fk_mp_mission FOREIGN KEY (mission_id) REFERENCES missions(id),
  UNIQUE KEY uq_char_mission (character_id, mission_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS npc (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code         VARCHAR(64) NOT NULL UNIQUE,
  name         VARCHAR(64) NOT NULL,
  role         VARCHAR(64) NOT NULL DEFAULT 'civilian',
  schedule_json JSON NULL,
  home_x       FLOAT NOT NULL DEFAULT 0,
  home_y       FLOAT NOT NULL DEFAULT 0,
  home_z       FLOAT NOT NULL DEFAULT 0
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS gangs (
  id     INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code   VARCHAR(64) NOT NULL UNIQUE,
  name   VARCHAR(64) NOT NULL,
  color  CHAR(7) NOT NULL DEFAULT '#ffffff'
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS police (
  id              BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  character_id    BIGINT UNSIGNED NOT NULL UNIQUE,
  wanted_level    TINYINT UNSIGNED NOT NULL DEFAULT 0,
  fines_total     INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_police_char FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS economy (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  key_name   VARCHAR(64) NOT NULL UNIQUE,
  value_num  DECIMAL(18,2) NULL,
  value_json JSON NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS bank_accounts (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  character_id  BIGINT UNSIGNED NOT NULL UNIQUE,
  balance       BIGINT NOT NULL DEFAULT 0,
  credit_limit  INT NOT NULL DEFAULT 0,
  CONSTRAINT fk_bank_char FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS garages (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code          VARCHAR(64) NOT NULL UNIQUE,
  capacity      TINYINT UNSIGNED NOT NULL DEFAULT 4,
  owner_char_id BIGINT UNSIGNED NULL,
  pos_x         FLOAT NOT NULL,
  pos_y         FLOAT NOT NULL,
  pos_z         FLOAT NOT NULL,
  CONSTRAINT fk_garage_owner FOREIGN KEY (owner_char_id) REFERENCES characters(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS world_objects (
  id          BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  chunk_id    VARCHAR(32) NOT NULL,
  object_code VARCHAR(64) NOT NULL,
  pos_x       FLOAT NOT NULL,
  pos_y       FLOAT NOT NULL,
  pos_z       FLOAT NOT NULL,
  rotation_y  FLOAT NOT NULL DEFAULT 0,
  meta_json   JSON NULL,
  KEY idx_chunk (chunk_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS save_data (
  id            BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  character_id  BIGINT UNSIGNED NOT NULL,
  slot_name     VARCHAR(32) NOT NULL DEFAULT 'cloud',
  payload_json  JSON NOT NULL,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_save_char FOREIGN KEY (character_id) REFERENCES characters(id) ON DELETE CASCADE,
  UNIQUE KEY uq_char_slot (character_id, slot_name)
) ENGINE=InnoDB;

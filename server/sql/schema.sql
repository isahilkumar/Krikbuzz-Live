-- Krikbuzz Live - MySQL 8 Schema
CREATE DATABASE IF NOT EXISTS krikbuzz_live
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE krikbuzz_live;

-- Users with role-based access control (fan | admin)
CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(36) PRIMARY KEY,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(120) NOT NULL,
  role ENUM('fan', 'admin') NOT NULL DEFAULT 'fan',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Matches metadata & live snapshot pointer
CREATE TABLE IF NOT EXISTS matches (
  id VARCHAR(64) PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  team_a VARCHAR(80) NOT NULL,
  team_a_short VARCHAR(10) NOT NULL,
  team_b VARCHAR(80) NOT NULL,
  team_b_short VARCHAR(10) NOT NULL,
  venue VARCHAR(160) NOT NULL,
  format VARCHAR(20) NOT NULL DEFAULT 'T20',
  overs_per_innings INT NOT NULL DEFAULT 20,
  status ENUM('live', 'upcoming', 'completed') NOT NULL DEFAULT 'live',
  current_cycle INT NOT NULL DEFAULT 1,
  last_seq INT NOT NULL DEFAULT 0,
  toss_summary VARCHAR(200) DEFAULT NULL,
  state_json JSON DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Append-only sequenced ball-by-ball ledger (never loses a ball on reconnect)
CREATE TABLE IF NOT EXISTS balls (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  match_id VARCHAR(64) NOT NULL,
  match_cycle INT NOT NULL DEFAULT 1,
  seq INT NOT NULL,
  innings TINYINT NOT NULL,
  over_num INT NOT NULL,
  ball_in_over TINYINT NOT NULL,
  display_over VARCHAR(12) NOT NULL,
  legal_ball TINYINT(1) NOT NULL DEFAULT 1,
  runs INT NOT NULL DEFAULT 0,
  batsman_runs INT NOT NULL DEFAULT 0,
  extras INT NOT NULL DEFAULT 0,
  extra_type ENUM('wide', 'noball', 'bye', 'legbye') DEFAULT NULL,
  is_wicket TINYINT(1) NOT NULL DEFAULT 0,
  dismissal_type VARCHAR(40) DEFAULT NULL,
  dismissed_batter VARCHAR(80) DEFAULT NULL,
  batsman VARCHAR(80) NOT NULL,
  non_striker VARCHAR(80) NOT NULL,
  bowler VARCHAR(80) NOT NULL,
  batting_team VARCHAR(10) NOT NULL,
  bowling_team VARCHAR(10) NOT NULL,
  total_runs INT NOT NULL,
  wickets INT NOT NULL,
  legal_balls INT NOT NULL,
  run_rate DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  target INT DEFAULT NULL,
  commentary TEXT DEFAULT NULL,
  commentary_source VARCHAR(24) DEFAULT NULL,
  score_json JSON NOT NULL,
  created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_match_seq (match_id, seq),
  INDEX idx_balls_replay (match_id, seq),
  INDEX idx_balls_cycle_innings (match_id, match_cycle, innings, over_num),
  CONSTRAINT fk_balls_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Over bucket predictions: locked when over starts, 1 per user per innings/over
CREATE TABLE IF NOT EXISTS predictions (
  id VARCHAR(36) PRIMARY KEY,
  match_id VARCHAR(64) NOT NULL,
  match_cycle INT NOT NULL DEFAULT 1,
  user_id VARCHAR(36) NOT NULL,
  innings TINYINT NOT NULL,
  over_num INT NOT NULL,
  bucket ENUM('0-5', '6-10', '11+') NOT NULL,
  actual_runs INT DEFAULT NULL,
  actual_bucket ENUM('0-5', '6-10', '11+') DEFAULT NULL,
  points INT DEFAULT NULL,
  status ENUM('pending', 'scored') NOT NULL DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  scored_at TIMESTAMP NULL DEFAULT NULL,
  UNIQUE KEY uq_user_over_prediction (match_id, match_cycle, user_id, innings, over_num),
  INDEX idx_predictions_pending (match_id, match_cycle, status, innings, over_num),
  INDEX idx_predictions_leaderboard (match_id, status, user_id),
  CONSTRAINT fk_pred_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
  CONSTRAINT fk_pred_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Live fan chat messages (only moderation-approved messages are persisted)
CREATE TABLE IF NOT EXISTS chat_messages (
  id VARCHAR(36) PRIMARY KEY,
  match_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  user_name VARCHAR(120) NOT NULL,
  user_role ENUM('fan', 'admin') NOT NULL DEFAULT 'fan',
  text VARCHAR(500) NOT NULL,
  moderation_status ENUM('approved') NOT NULL DEFAULT 'approved',
  created_at TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_chat_match_time (match_id, created_at),
  CONSTRAINT fk_chat_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE,
  CONSTRAINT fk_chat_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- G2: AI-generated innings summaries (3 highlights at the end of each innings)
CREATE TABLE IF NOT EXISTS innings_summaries (
  id VARCHAR(36) PRIMARY KEY,
  match_id VARCHAR(64) NOT NULL,
  match_cycle INT NOT NULL DEFAULT 1,
  innings TINYINT NOT NULL,
  batting_team VARCHAR(80) NOT NULL,
  summary_text TEXT NOT NULL,
  highlights_json JSON NOT NULL,
  source VARCHAR(24) NOT NULL DEFAULT 'grounded',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_match_cycle_innings_summary (match_id, match_cycle, innings),
  CONSTRAINT fk_summary_match FOREIGN KEY (match_id) REFERENCES matches(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

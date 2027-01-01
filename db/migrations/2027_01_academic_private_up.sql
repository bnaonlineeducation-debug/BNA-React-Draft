-- Private data only. Never import paid corpus into Git or dist.
-- Execute manually in a separately backed-up staging DB before release.
CREATE TABLE IF NOT EXISTS academic_items (
 item_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 grade TINYINT UNSIGNED NOT NULL, subject VARCHAR(32) NOT NULL,
 chapter VARCHAR(160) NOT NULL DEFAULT '', slo VARCHAR(160) NOT NULL DEFAULT '',
 kind ENUM('mcq','crq','erq') NOT NULL,
 stem TEXT NOT NULL, options_json LONGTEXT NOT NULL,
 answer_json LONGTEXT NOT NULL, source_json LONGTEXT NOT NULL,
 presentation_json LONGTEXT NOT NULL,
 exact_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 academic_review ENUM('verified','held') NOT NULL DEFAULT 'held',
 presentation_review ENUM('verified','held') NOT NULL DEFAULT 'held',
 approval_state ENUM('pending','approved','revoked') NOT NULL DEFAULT 'pending',
 approved_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
 approved_by VARCHAR(128) NULL, approved_at DATETIME NULL,
 release_state ENUM('locked','released') NOT NULL DEFAULT 'locked',
 INDEX academic_scope (grade,subject,release_state,approval_state),
 INDEX academic_exact (grade,subject,exact_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS academic_assets (
 item_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 asset_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 mime ENUM('image/png','image/jpeg','image/webp') NOT NULL,
 sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 content MEDIUMBLOB NOT NULL,
 PRIMARY KEY(item_id,version,asset_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS academic_attempts (
 token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 user_id BIGINT UNSIGNED NOT NULL,
 item_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 class_code VARCHAR(128) NOT NULL,
 expires_at DATETIME NOT NULL,
 submitted_at DATETIME NULL, submission_json LONGTEXT NULL,
 INDEX academic_attempt_owner (user_id,expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

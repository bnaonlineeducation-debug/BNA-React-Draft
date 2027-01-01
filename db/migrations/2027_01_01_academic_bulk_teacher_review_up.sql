-- Explicit staging migration after backup; no data import, approval or release.
-- InnoDB required for all-or-none transaction with academic_items.
CREATE TABLE IF NOT EXISTS academic_bulk_review_events (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 manifest_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 manifest_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 action ENUM('approve','release') NOT NULL,
 teacher_user_id BIGINT UNSIGNED NOT NULL,
 teacher_account_id VARCHAR(128) NOT NULL,
 class_code VARCHAR(128) NOT NULL,
 item_count INT UNSIGNED NOT NULL,
 attestation VARCHAR(512) NOT NULL,
 confirmation VARCHAR(128) NOT NULL,
 created_at DATETIME NOT NULL,
 UNIQUE KEY exact_manifest_action (manifest_hash,action)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

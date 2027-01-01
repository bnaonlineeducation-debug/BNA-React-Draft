-- Manual isolated migration only. All gates start OFF; do not copy student data or auto-create consent.
CREATE TABLE IF NOT EXISTS academic_tutor_consents (
 user_id BIGINT UNSIGNED NOT NULL,
 class_code VARCHAR(128) NOT NULL,
 enrollment_id BIGINT UNSIGNED NOT NULL,
 consent_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 evidence_ref VARCHAR(96) NOT NULL, evidence_date DATE NOT NULL,
 pilot_enabled TINYINT(1) NOT NULL DEFAULT 0,
 age_band ENUM('13-17','adult') NOT NULL,
 age_verified_at DATETIME NOT NULL,
 guardian_verified_at DATETIME NULL,
 guardian_evidence_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
 reviewer_user_id BIGINT UNSIGNED NOT NULL,
 consent_verified_at DATETIME NOT NULL,
 expires_at DATETIME NOT NULL,
 revoked_at DATETIME NULL,
 disclosure_version VARCHAR(64) NULL,
 disclosure_ack_at DATETIME NULL,
 PRIMARY KEY(user_id,class_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS academic_tutor_conversations (
 id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 user_id BIGINT UNSIGNED NOT NULL,
 class_code VARCHAR(128) NOT NULL,
 title VARCHAR(120) NOT NULL DEFAULT 'New conversation',
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 lease_token CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
 lease_expires_at DATETIME NULL,
 UNIQUE KEY owner_conversation (user_id,class_code,id), KEY owner_recent(user_id,class_code,updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS academic_tutor_turns (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 conversation_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 role ENUM('user','assistant') NOT NULL,
 text VARCHAR(1600) NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 KEY conversation_recent(conversation_id,id),
 CONSTRAINT academic_tutor_conversation_fk FOREIGN KEY(conversation_id) REFERENCES academic_tutor_conversations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS academic_tutor_daily_usage (
 user_id BIGINT UNSIGNED NOT NULL, usage_day DATE NOT NULL, turns INT UNSIGNED NOT NULL DEFAULT 0,
 PRIMARY KEY(user_id,usage_day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS academic_tutor_monthly_budget (
 usage_month CHAR(7) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 reserved_micro_usd BIGINT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS academic_tutor_safety_events (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT UNSIGNED NOT NULL,
 event_type ENUM('privacy','high-risk','moderation','unsafe-output','provider-unavailable') NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 KEY owner_time(user_id,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- Durable user/class/attempt binding, not cascading with conversation deletion/reset.
CREATE TABLE IF NOT EXISTS academic_tutor_practice_locks (
 attempt_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 user_id BIGINT UNSIGNED NOT NULL, class_code VARCHAR(128) NOT NULL,
 conversation_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, revealed_at DATETIME NULL,
 KEY owner_active(user_id,revealed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Owner-authorized pilot membership only; no automatic insert or student-facing write.
CREATE TABLE IF NOT EXISTS academic_tutor_pilot (
 student_user_id BIGINT UNSIGNED NOT NULL, class_code VARCHAR(128) NOT NULL,
 enabled TINYINT(1) NOT NULL DEFAULT 0, enabled_by_user_id BIGINT UNSIGNED NOT NULL,
 enabled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(student_user_id,class_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS academic_tutor_consent_events (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, user_id BIGINT UNSIGNED NOT NULL, class_code VARCHAR(128) NOT NULL,
 actor_user_id BIGINT UNSIGNED NOT NULL, action ENUM('record','revoke','disclose') NOT NULL,
 prior_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL, new_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
 enrollment_id BIGINT UNSIGNED NULL, age_band ENUM('13-17','adult') NULL, evidence_ref VARCHAR(96) NULL,
 evidence_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL, evidence_date DATE NULL, expires_at DATETIME NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, KEY consent_owner_recent(user_id,class_code,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

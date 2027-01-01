-- DRAFT: empty additive tables, isolated staging only; no existing database rows changed.
-- Public skill label must be teacher-verified against existing approved assessed catalogue row.
CREATE TABLE IF NOT EXISTS academic_generated_practice_slo_labels (
 grade TINYINT UNSIGNED NOT NULL, subject VARCHAR(32) NOT NULL,
 slo_code VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 syllabus_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 source_page INT UNSIGNED NOT NULL, skill_label VARCHAR(400) NOT NULL,
 verified_by_user_id BIGINT UNSIGNED NOT NULL, verified_at DATETIME NOT NULL,
 revoked_at DATETIME NULL, PRIMARY KEY(grade,subject,slo_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS academic_generated_practice_budget (
 budget_day DATE PRIMARY KEY, reserved_micro_usd BIGINT UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS academic_generated_practice_requests (
 request_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 class_code VARCHAR(128) NOT NULL, teacher_user_id BIGINT UNSIGNED NOT NULL,
 budget_day DATE NOT NULL, reserved_micro_usd BIGINT UNSIGNED NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS academic_generated_practice_drafts (
 version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 request_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
 class_code VARCHAR(128) NOT NULL, created_by_user_id BIGINT UNSIGNED NOT NULL,
 draft_json LONGTEXT NOT NULL, review_status ENUM('pending-teacher-review','teacher-reviewed-not-released','rejected') NOT NULL DEFAULT 'pending-teacher-review',
 reviewed_by_user_id BIGINT UNSIGNED NULL, reviewed_at DATETIME NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX generated_practice_class(class_code,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS academic_generated_practice_stems (
 fingerprint CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 draft_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 INDEX generated_practice_stem_version(draft_version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- No student linkage, release or grading columns. No seeding, no live migration.

-- DRAFT: apply only to isolated backed-up staging DB after actual schema review.
-- Empty additive tables; no changes to existing students, classes, marks or content.
CREATE TABLE IF NOT EXISTS academic_learning_plan_pilot (
 student_user_id BIGINT UNSIGNED NOT NULL, class_code VARCHAR(128) NOT NULL,
 enabled TINYINT(1) NOT NULL DEFAULT 0, enabled_by_user_id BIGINT UNSIGNED NOT NULL,
 enabled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(student_user_id,class_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS academic_learning_plan_heads (
 student_user_id BIGINT UNSIGNED NOT NULL, class_code VARCHAR(128) NOT NULL,
 active_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
 pending_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
 last_decision_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
 opted_out TINYINT(1) NOT NULL DEFAULT 0,
 updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 PRIMARY KEY(student_user_id,class_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS academic_learning_plan_versions (
 version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
 student_user_id BIGINT UNSIGNED NOT NULL, class_code VARCHAR(128) NOT NULL,
 proposal_json LONGTEXT NOT NULL,
 status ENUM('pending','active','rejected','withdrawn','superseded') NOT NULL DEFAULT 'pending',
 selected_code ENUM('A','B','C') NULL,
 teacher_feedback VARCHAR(500) NULL,
 decision_by_user_id BIGINT UNSIGNED NULL,
 decided_at DATETIME NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX learning_plan_owner(student_user_id,class_code,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS academic_learning_plan_events (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 student_user_id BIGINT UNSIGNED NOT NULL, class_code VARCHAR(128) NOT NULL,
 actor_user_id BIGINT UNSIGNED NOT NULL,
 action ENUM('propose','approve','reject','withdraw','supersede') NOT NULL,
 version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 selected_code ENUM('A','B','C') NULL, attested TINYINT(1) NOT NULL DEFAULT 0,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY learning_plan_event_once(version,action),
 INDEX learning_plan_audit(student_user_id,class_code,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS academic_learning_checkins (
 student_user_id BIGINT UNSIGNED NOT NULL, class_code VARCHAR(128) NOT NULL,
 event_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 event_kind ENUM('absence','low-score') NOT NULL,
 category ENUM('schedule','topic-difficulty','access-to-resources','need-teacher-help','prefer-not-to-say','other') NOT NULL,
 private_note VARCHAR(300) NOT NULL DEFAULT '',
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(student_user_id,class_code,event_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Only separately teacher-reviewed official assessed SLO catalogue entries.
CREATE TABLE IF NOT EXISTS academic_learning_slo_catalog (
 grade TINYINT UNSIGNED NOT NULL, subject VARCHAR(32) NOT NULL,
 slo_code VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 syllabus_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 source_page INT UNSIGNED NOT NULL, verified_by_user_id BIGINT UNSIGNED NOT NULL,
 verified_at DATETIME NOT NULL, revoked_at DATETIME NULL,
 PRIMARY KEY(grade,subject,slo_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Explicit mapping of a whole teacher-graded test to ONE assessed SLO.
-- No row unless independently verified and attested by assigned teacher.
-- Multi-SLO totals cannot provide per-SLO mastery evidence.
CREATE TABLE IF NOT EXISTS academic_learning_assessed_test_map (
 class_code VARCHAR(128) NOT NULL, assessment_id BIGINT UNSIGNED NOT NULL,
 grade TINYINT UNSIGNED NOT NULL, subject VARCHAR(32) NOT NULL,
 slo_code VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 canonical_test_id VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 expected_title_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 expected_total_marks DECIMAL(11,3) NOT NULL, expected_assessment_date DATE NOT NULL,
 material_origin ENUM('existing_teacher','teacher_reviewed_generated') NOT NULL,
 verified_by_user_id BIGINT UNSIGNED NOT NULL, verified_at DATETIME NOT NULL,
 revoked_at DATETIME NULL,
 PRIMARY KEY(class_code,assessment_id),
 INDEX learning_slo_assessed(class_code,slo_code,canonical_test_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

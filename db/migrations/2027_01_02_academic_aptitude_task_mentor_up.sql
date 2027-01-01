-- Additive isolated-only draft. No seed, no live writes, no core schema change.
CREATE TABLE IF NOT EXISTS academic_aptitude_day_plans (
 class_code VARCHAR(128) NOT NULL, plan_day DATE NOT NULL,
 version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 task_ids_json LONGTEXT NOT NULL, priorities_json LONGTEXT NOT NULL,
 approved_by_user_id BIGINT UNSIGNED NOT NULL, approved_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(class_code,plan_day)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS academic_aptitude_question_reviews (
 class_code VARCHAR(128) NOT NULL, task_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 question_id BIGINT UNSIGNED NOT NULL, source_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, solution_text TEXT NOT NULL,
 allow_model TINYINT(1) NOT NULL DEFAULT 0, reviewed_by_user_id BIGINT UNSIGNED NOT NULL,
 reviewed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, revoked_at DATETIME NULL,
 PRIMARY KEY(class_code,task_id,question_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS academic_aptitude_review_events (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY, class_code VARCHAR(128) NOT NULL,
 kind ENUM('day-plan','question-review') NOT NULL, actor_user_id BIGINT UNSIGNED NOT NULL,
 target_ref VARCHAR(128) NOT NULL, prior_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
 new_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, payload_json LONGTEXT NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, KEY aptitude_audit_scope(class_code,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- One optional AI guidance per student and exact reviewed question version; no retries or generated grades.
CREATE TABLE IF NOT EXISTS academic_aptitude_explanation_requests (
 user_id BIGINT UNSIGNED NOT NULL, class_code VARCHAR(128) NOT NULL,
 task_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, question_id BIGINT UNSIGNED NOT NULL,
 review_version CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 status ENUM('pending','completed','failed') NOT NULL DEFAULT 'pending', response_text TEXT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(user_id,class_code,task_id,question_id,review_version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

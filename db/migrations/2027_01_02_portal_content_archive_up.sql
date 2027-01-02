-- Additive migration; existing rows and dependent records are untouched.
-- Apply to staging first. No archive is created by the migration.
CREATE TABLE IF NOT EXISTS portal_content_archives (
  content_kind ENUM('test','quiz','assignment','resource') NOT NULL,
  content_id BIGINT UNSIGNED NOT NULL,
  class_code VARCHAR(40) NOT NULL,
  archived_by VARCHAR(40) NOT NULL,
  archived_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  restored_by VARCHAR(40) NULL,
  restored_at DATETIME NULL,
  PRIMARY KEY(content_kind,content_id),
  KEY portal_archive_class_lookup(class_code,restored_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

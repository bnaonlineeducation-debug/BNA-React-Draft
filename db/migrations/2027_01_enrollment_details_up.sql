-- MANUAL REVIEW ONLY. Do not run automatically or against production before approval.
-- Before applying, a DBA must confirm the schema using only metadata, not student rows:
-- SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS
-- WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'enrollments';
-- If enrollment_details_json already exists, STOP and inspect its compatible type;
-- otherwise execute this one additive nullable column change. No historical backfill.
ALTER TABLE enrollments ADD COLUMN enrollment_details_json LONGTEXT NULL
  COMMENT 'Whitelisted private admission form detail JSON; no raw attachment data';

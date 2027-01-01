# Rollback (non-destructive default)

1. Stop accepting new enrollment submissions temporarily if reverting server code; the previous fresh-schema handler silently discarded fields. Preserve current rows, references and protected file records.
2. Revert **application code** from this patch only. Keep `enrollment_details_json` in the database. The old code ignores it, and data can be recovered once the corrected mapper is restored.
3. Do not drop the column as a routine rollback. Dropping would delete newly stored admission details. A separately authorized DBA may consider dropping it only after a verified protected backup, no new records using the column, and explicit owner approval; this is outside the present task.
4. No UPDATE, INSERT, backfill, email resend, approval, or BNA ID issuance is part of this migration.

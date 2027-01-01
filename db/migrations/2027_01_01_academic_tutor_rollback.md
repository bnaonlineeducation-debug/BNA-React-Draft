# Tutor migration isolation and rollback

Manual additive schema only, no changes to existing tables, student releases or enrollments. Take a scoped schema snapshot and verify database identity. No synthetic/user data copied. Keep `BNA_STUDENT_TUTOR_ENABLED` and `BNA_STUDENT_TUTOR_SAFETY_READY` absent/off until independent safety, legal, guardian-consent, provider and budget verification. No code automatically applies schema or consent.

On rollback set the two Tutor flags false first and restore prior application code. Existing academic-practice/reveal flags and data remain separate and unchanged. Leave tutor tables private by default to preserve evidence; never drop consent, chat, safety or budget records without the owner's explicit retention/privacy decision, and take a scoped backup if removal is approved. Use staging synthetic identities only. Consent evidence is a digest/reference to separately retained restricted signed guardian evidence, not a signature or personal document stored in this schema. Reviewer must independently verify age/permission; unknown and under-13 records are not allowed. No API accepts student self-declaration of age or guardian consent.

Keep `BNA_STUDENT_TUTOR_MINOR_ZDR_VERIFIED=false`; preserve active attempt/reveal locks until approved retention/rollback. No core data modifications.

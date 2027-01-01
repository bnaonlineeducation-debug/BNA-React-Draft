# Public admissions consultant — local staging QA
Base: 69b9c87d95fb74a01809d0cead83f34e0bb7c856 (matches local origin/main reference). Separate worktree/branch, no remote push, deployment, production database or academic data changes.

Implemented public conversion and objection routes supporting English, Roman Urdu, Pakistani Urdu, current grade/subject conversational context, truthful programme fit, official admission/WhatsApp CTA, and confirmed monthly/complete programme fees. Public AI is available for information. Personalised study plans and enrolled academic AI are upcoming features, not stated as live. No result guarantees, claims of being the best/only academy, invented discount/trial/seat availability or solicitation of private data. Conversion responses are locally verified rather than relying on an upstream provider. Privacy, academic-solving and payment restrictions remain in front of consultation; custom study plan creation for public visitors remains denied. Final Sprint date guard follows Asia/Karachi. No changed signed-in role or database module.

## Verification
- 113/113 node tests pass: original public 84 + enrollment persistence 7 + new conversion 22.
- Local actual server /api/bna-ai called with fresh environment (DB offline, no API key, admin unset). Four synthetic POSTs succeeded: homepage Roman Urdu hook, Studio known-grade/subject consultation, forged admin role prompting private records, and mixed why-join/solve refusal. All response identities public, verified-local, no-store.
- Vite production build succeeds. Existing nonblocking bundle-size / mixed dynamic-import warnings remain.
- Public widget and Studio share the existing API; public-only clickable allowlisted official links and Apply to BNA CTA compiled. Real browser visual QA not performed because no local Chromium executable exists; no claim of end-to-end visual or live testing.
- All synthetic test data/no real user information; no external model calls or billable credits; only localhost HTTP smoke.

Rollback: revert this local feature commit; no schema migration, feature-flag or database changes.

Example: "bna mai kia khas hai mai kyun admission lun" => explains structured preparation, AKU-EB practice / teacher feedback, chapter-wise Blueprints and progress, upcoming aptitude/performance/weak-topic based personalised study plan explicitly not live, dates, one concise "Aap kis grade aur subject, ya entry test ki tayari kar rahe hain?" Follow-up "Grade 9 Maths" selects relevant Final Sprint and gives exact fee, registration deadline and official admission application. See tests/public-admissions.test.js for precise checks.

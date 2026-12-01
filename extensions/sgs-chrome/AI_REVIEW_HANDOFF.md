# AI handoff: SGS Chrome score-transfer review

Continue the existing implementation; do not rebuild it from scratch.

## Project context
- Repository: https://github.com/dks019733-ship-it/qr-exam-checker-shader-hero
- Work branch: `feature/sgs-chrome-extension`
- Draft PR: https://github.com/dks019733-ship-it/qr-exam-checker-shader-hero/pull/60
- Production web app: https://ngankhongkhru.vercel.app/
- Target: SGS in Google Chrome on Windows.
- Extension source: `extensions/sgs-chrome/`
- Gradebook integration: `components/sgs-score-prep.tsx`
- Unit tests: `tests/sgs-transfer.test.mjs`

## Non-negotiable constraints
1. Preserve existing gradebook calculations, filters, student ordering, and TSV clipboard workflow.
2. Do not merge or deploy until required CI and live SGS integration tests pass.
3. Do not create paid services, subscriptions, API usage, staging databases, or infrastructure.
4. Never request/store SGS credentials. Use the teacher's existing signed-in Chrome session.
5. Teacher must explicitly choose the SGS table, identity type, identity column, destination score column, and score group.
6. Never click Save/Submit or claim server persistence from DOM input values.
7. Stop on any ambiguity, duplicate/missing identifiers, missing/non-editable cells, changed rows, or unexpected page structure.
8. Preserve working code and fix root causes only.

## Current implementation
- Web app exports versioned JSON with class, period, exactly one selected subject, studentNo/rollNo/name, and three score groups. Export is disabled for “all subjects”; changing subject or period clears prior group selections.
- Popup accepts JSON and injects scripts only into the SGS host path.
- Content script discovers visible tables with editable inputs; teacher explicitly chooses the table.
- Teacher chooses whether the identity column contains student number or roll number, then chooses that exact column.
- Matching is exact against the selected column only. There is no arbitrary-cell scan and no silent fallback.
- Teacher explicitly chooses destination input column and score group; table, identity, destination, and score-group selectors have no preselected operational defaults.
- Review panel shows matched students and old/new values; all payload students must map uniquely before apply is enabled.
- Before writing, the extension checks page URL, table/row/input connectivity, identifier-cell value, and original score value.
- It dispatches input/change/blur events and verifies only the current browser input values. SGS server persistence remains unverified.
- Tests cover normalization, explicit-column matching, duplicates, missing identifiers, payload period/schema, score bounds, and manifest scope.

## Required work before merge
1. Review the complete PR diff against current `main`.
2. Run `npm ci`, `npm run test:sgs-transfer`, `npx tsc --noEmit`, and `npm run build`, plus all CI regression tests. Record exact results.
3. Inspect the real SGS score-entry DOM in a teacher-controlled test session. Do not request credentials. If needed, request only a sanitized screenshot/DOM snapshot with student data redacted.
4. Verify row/header structure, multiple tables, merged cells, hidden rows, identifier values, destination inputs, Thai digits, and leading zeroes.
5. Confirm the exact input/change/blur events that trigger autosave. Use a non-production/test class only.
6. Verify persisted values survive refresh/reopen. If there is no safe test class, do not test against real student grades.
7. Do not merge if live DOM/autosave behavior is unknown. Keep this as assisted form filling and state the limitation.
8. Update PR with test evidence, known issues, and installation instructions.

## Expected handoff report
- Files changed and rationale.
- Exact test commands and pass/fail results.
- Live SGS integration evidence without personal data.
- Autosave persistence evidence after reload.
- Security/failure-mode review.
- Known issues and recommendation: pass / conditional / fail.

If live SGS DOM or a safe test class is unavailable, do not invent selectors or claim integration success. Leave PR #60 Draft and specify exactly what evidence is still missing.
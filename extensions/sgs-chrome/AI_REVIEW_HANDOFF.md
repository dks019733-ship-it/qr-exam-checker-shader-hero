# AI handoff: SGS Chrome score-transfer review

Continue the existing implementation; do not rebuild it from scratch.

## Project context
- Repository: https://github.com/dks019733-ship-it/qr-exam-checker-shader-hero
- Work branch: \`feature/sgs-chrome-extension\`
- Draft PR: https://github.com/dks019733-ship-it/qr-exam-checker-shader-hero/pull/60
- Production web app: https://ngankhongkhru.vercel.app/
- Target: SGS in Google Chrome on Windows.
- Extension source: \`extensions/sgs-chrome/\`
- Gradebook integration: \`components/sgs-score-prep.tsx\`
- Unit tests: \`tests/sgs-transfer.test.mjs\`

## User-approved workflow
1. Teacher selects the class, period, subject, and score group in the gradebook.
2. Gradebook copies a TSV containing a header plus student name and score.
3. Teacher opens the matching SGS score-entry page, clicks the first student's input in the intended destination score column, and presses Ctrl+V.
4. Extension identifies the table and destination column from that clicked cell, matches all students by exact normalized name, shows old/new values, and asks for confirmation.

No JSON import, extension popup, student-ID-column selection, or manual table selector is part of this UX. Do not reintroduce those steps without asking the user.

## Non-negotiable constraints
1. Preserve existing gradebook calculations, filters, student ordering, and TSV clipboard workflow.
2. Do not merge or deploy until required CI and live SGS integration tests pass.
3. Do not create paid services, subscriptions, API usage, staging databases, or infrastructure.
4. Never request/store SGS credentials. Use the teacher's existing signed-in Chrome session.
5. The teacher explicitly chooses the destination by clicking the first editable score cell in the desired column.
6. Match names exactly after Unicode normalization and whitespace normalization. No fuzzy matching, guessing, or fallback.
7. Stop on duplicate/missing/extra names, blank roster rows, count mismatches, disabled/non-editable cells, merged cells, irregular table structure, or stale DOM values.
8. Never click Save/Submit or claim server persistence from DOM input values.
9. Preserve working code and fix root causes only.

## Current implementation
- Gradebook copies one selected score group as a TSV with \`ชื่อนักเรียน\` and \`คะแนน\` headers.
- Manifest V3 has no extension permissions and scopes its content script to \`https://sgs.bopp-obec.info/sgs/*\`.
- \`transfer-core.js\` normalizes names and performs strict one-to-one name matching; it also retains identifier/payload helpers for regression coverage.
- \`content.js\` intercepts TSV paste only when focus is inside an SGS table, requires the first visible student row, detects one exact name column, and maps scores by name rather than row order.
- All visible data rows in the table body are considered, including rows whose score inputs are disabled. The script fails closed on merged cells, irregular column counts, missing/extra/duplicate names, and non-editable destination cells.
- Review panel shows old/new values and requires explicit teacher confirmation.
- Before writing, the script revalidates page URL, table/row identity and order, names, destination cells, and original score values.
- It dispatches input/change/blur events sequentially and stops with a warning if SGS replaces the DOM mid-transfer; some earlier rows may already have changed. It verifies only current browser input values. SGS server persistence remains unverified.
- No credentials are stored, no Save/Submit action is invoked, and no production deployment is included.

## Required work before merge
1. Review the complete PR diff against current \`main\`.
2. Run \`npm ci\`, \`npm run test:sgs-transfer\`, \`npx tsc --noEmit\`, and \`npm run build\`, plus all CI regression tests. Record exact results.
3. Inspect the real SGS score-entry DOM in a teacher-controlled session. Do not request credentials. If needed, request only a sanitized screenshot/DOM snapshot with student names, IDs, and scores redacted.
4. Verify the table's body rows, multiple tables, hidden rows, disabled fields, merged headers/cells, Thai names, whitespace differences, and leading zeroes where relevant.
5. Confirm the exact input/change/blur events that trigger autosave. Use a non-production/test class only.
6. Verify persisted values survive refresh/reopen. If there is no safe test class, do not test against real student grades.
7. Do not merge if live DOM/autosave behavior is unknown. Keep this PR Draft and state the missing evidence.
8. Update PR description with test evidence, known issues, and installation instructions.

## Independent AI review request
Review the latest branch implementation independently, especially:
- whether table row discovery can include headers/totals or miss disabled student rows;
- whether merged/hidden/duplicate roster structures fail closed;
- whether name matching can ever map one student to another;
- whether confirmation-time revalidation is sufficient to avoid stale writes;
- whether clipboard interception can accidentally fall through to native paste;
- whether browser input events are likely to trigger SGS autosave, without claiming persistence unless tested.

Do not change architecture or add features without evidence. Report findings by severity with file/line references and concrete reproduction cases. Do not merge or deploy.

## Expected handoff report
- Files changed and rationale.
- Exact test commands and pass/fail results.
- Live SGS integration evidence without personal data.
- Autosave persistence evidence after reload.
- Security/failure-mode review.
- Known issues and recommendation: pass / conditional / fail.

If live SGS DOM or a safe test class is unavailable, do not invent selectors or claim integration success. Leave PR #60 Draft and specify exactly what evidence is still missing.

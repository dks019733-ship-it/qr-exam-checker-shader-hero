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
- Mock page: \`components/sgs-mock-lab.tsx\`, route \`app/(dashboard)/dashboard/gradebook/sgs/mock/page.tsx\`
- Unit tests: \`tests/sgs-transfer.test.mjs\`

## User-approved workflow
1. Teacher selects the class, period, subject, and score group in the gradebook.
2. Gradebook copies a TSV containing a header plus student name and score.
3. Teacher opens the matching SGS score-entry page, clicks the first student's input in the intended destination score column, and presses Ctrl+V.
4. Extension identifies the table and destination column from that clicked cell, matches all students by exact normalized name, shows old/new values, and asks for confirmation.

No JSON import, extension popup, student-ID-column selection, or manual table selector is part of this UX. Do not reintroduce those steps without asking the user.

## Mock SGS Test Lab
- Owner-only route: `/dashboard/gradebook/sgs/mock`. The server calls NextAuth `auth()` and returns 404 unless the normalized signed-in Google email exactly matches the project owner's allowlisted account. The navigation link is conditionally rendered only when the server passes `canAccessTestLab=true`. Keep both protections; client-side link hiding alone is not access control.
- It uses eight synthetic names and sample scores only; it does not fetch student data or call any score-writing API.
- The normal fixture deliberately shuffles row order to verify exact-name matching instead of positional matching.
- Failure scenarios: duplicate target name, missing roster row, unexpected name, blank name, disabled score input, and merged cell.
- Mock input changes exist only in the page DOM and reset on refresh; no database or SGS server persistence is involved.
- The extension manifest allows only the real SGS URL pattern and one exact Vercel Preview origin/path for this Mock Lab. Do not broaden the host permission to all `*.vercel.app` or all websites.
- If the Preview alias changes, update manifest, core allowlist, tests, and documentation together.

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

## Current verification state (2026-12-03)
- The application code and tests were validated at code commit `60cd64c75f9bfb7d04b2c0df33250a1f4d6d1777`; later branch updates only corrected documentation and did not change executable code. Check the PR page for the current branch head.
- Guardian CI run `47035180023`, attempt 2, passed, including SGS transfer tests and Production build.
- Vercel Preview for the latest head is READY. The owner-only Mock Lab can be opened on Preview after signing in with the allowlisted owner Google account.
- Real SGS DOM and server-side persistence remain unverified because SGS is not currently available for a safe live test. Keep the PR Draft and do not merge until that verification is completed.

## Required work before merge
1. Review the complete PR diff against current \`main\`.
2. Run \`npm ci\`, \`npm run test:sgs-transfer\`, \`npx tsc --noEmit\`, and \`npm run build\`, plus all CI regression tests. Record exact results.
3. Test the Mock Lab on the Preview URL using Chrome with the unpacked extension. Verify normal transfer and every failure scenario.
4. Inspect the real SGS score-entry DOM in a teacher-controlled session only after SGS is open. Do not request credentials. If needed, request only a sanitized screenshot/DOM snapshot with student names, IDs, and scores redacted.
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
- Mock Lab test evidence for normal and failure scenarios.
- Live SGS integration evidence without personal data.
- Autosave persistence evidence after reload.
- Security/failure-mode review.
- Known issues and recommendation: pass / conditional / fail.

If live SGS DOM or a safe test class is unavailable, do not invent selectors or claim integration success. Leave PR #60 Draft and specify exactly what evidence is still missing.

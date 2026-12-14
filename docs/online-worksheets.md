# Online Worksheet Workflow

## Source of truth and revision history

- A student's current typed answers are stored in `Submission.response`.
- Every successful submit or resubmit also creates an immutable `SubmissionRevision` row in the same database transaction.
- Each revision snapshots the answer JSON, worksheet content, student name/number, classroom, subject, title, topic, and submission timestamp. A later profile or worksheet edit therefore cannot change the identity or content of an earlier submission.
- `SubmissionRevision.pdfStatus` tracks the PDF job independently for each revision: `PENDING`, `PROCESSING`, `READY`, or `FAILED`.
- `Submission.worksheetPdfStatus` and `worksheetPdfRevision` are a mirror of the current revision for list views. Historical retry state lives on `SubmissionRevision`.

## PDF generation and Google Drive

- PDF generation is scheduled with Next.js `after()` only after the database transaction has committed. The submit API returns the saved submission immediately instead of waiting for Google Drive. A Drive outage never rolls back or deletes the student's saved answers.
- The PDF is generated server-side with the bundled TH SarabunPSK regular and bold fonts, then uploaded to the existing teacher Drive folder helper.
- Folder hierarchy follows the existing storage convention: subject code → grade level → classroom → student number.
- Each PDF has a revision number in its filename and a `SubmissionFile` row linked to both the submission and its immutable revision. Earlier versions are not overwritten.
- If PDF generation fails, the revision remains saved with `pdfStatus = FAILED`. The student can retry that exact revision from the student portal. A retry remains possible after the teacher has returned or reviewed the work.
- The Drive upload is verified before the database file record is committed. If verification or the database transaction fails, the uploaded Drive file is deleted where possible.

## Gradebook rules

| Worksheet state | Gradebook display |
| --- | --- |
| No submission | ยังไม่ส่ง |
| Submitted, not reviewed | ส่งแล้ว |
| Returned for revision | ส่งกลับแก้ไข |
| Reviewed and approved | Score only, e.g. 8/10 |

A worksheet score is visible only when the submission has the explicit `REVIEWED` state and a linked approved score. Manual score entry is rejected before review, and CSV grade imports reject worksheet columns. A returned worksheet must not retain or display a stale approved score: the return action clears the linked grade score, resubmission clears it again defensively, and the gradebook suppresses stale scores unless the submission is `REVIEWED`.

## Important endpoints

- `POST /api/student/assignments/:assignmentId/worksheet` — validates and saves typed answers plus an immutable revision, schedules the PDF snapshot in the background, and returns without waiting for Drive.
- `POST /api/student/assignments/:assignmentId/worksheet/pdf` — retries PDF generation for the requested revision (or the latest revision when omitted).
- `GET /api/student/assignments` — returns the student's own submission, revision status, PDF files, and current gradebook score.
- `GET /api/assignments/:id/submissions` — teacher-scoped review data, including revision statuses and files.
- `PUT /api/assignments/:id/submissions/:submissionId` — teacher review/return actions; returning work clears its linked worksheet score.
- `POST /api/assignments/:id/line-notify` — sends the assignment link to LINE-linked students in the assignment classroom.
- `GET/POST /api/student/line-link` — checks LINE binding status and creates a one-time student linking code.

## Deployment and test order

1. Validate Prisma schema and migrations against a disposable PostgreSQL service in GitHub Actions; do not create a paid database branch or additional hosted resource.
2. Do not run write tests or migrations from Vercel Preview while its database variables point to the shared Production database. Use mocks and disposable CI PostgreSQL for automated tests.
3. After a separately approved maintenance window and verified backup, apply migrations to the target database; never run `db push` as a shortcut.
4. Test the application using existing free-tier resources and read-only smoke checks where isolation is unavailable. Do not upload test artifacts into real classroom Drive folders.
5. Test student submit, background PDF generation, opening the PDF, teacher return, student resubmit, PDF revision 2, teacher approval, gradebook score, and Drive failure recovery.
6. Only after CI, migration validation, E2E, security, and runtime checks pass should the PR be considered for merge. Production merge/deploy requires explicit project-owner approval.

## Student link distribution

- A student generates a random one-time code while authenticated with the existing student account. Only a SHA-256 hash is stored, and the code expires after 10 minutes.
- The student sends `ผูกบัญชี <code>` to the LINE OA in a private chat. The signed webhook binds the LINE User ID to that exact student record. A unique constraint prevents one LINE account from linking to multiple students.
- Teachers can copy the classroom-specific assignment URL or push the same URL through LINE OA. The URL contains only the assignment ID; the student must still authenticate with the existing student login. The student API derives identity and classroom from the signed session token, never from URL parameters.
- LINE delivery is best-effort. The teacher UI reports sent/failed/unlinked counts; students who have not linked LINE can still use the copied link.

## Security boundaries

- Student endpoints use the student token and scope assignments/submissions to the token's classroom and student ID.
- Student PDF retry accepts only a revision belonging to that student's submission.
- Teacher review and download routes continue to scope access to the assignment owner.
- Do not expose Google Drive tokens, service-role keys, or database connection strings in logs or API responses.

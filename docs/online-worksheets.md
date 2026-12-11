# Online Worksheet Workflow

## Source of truth and revision history

- A student's current typed answers are stored in `Submission.response`.
- Every successful submit or resubmit also creates an immutable `SubmissionRevision` row in the same database transaction.
- Each revision snapshots the answer JSON, worksheet content, student name/number, classroom, subject, title, topic, and submission timestamp. A later profile or worksheet edit therefore cannot change the identity or content of an earlier submission.
- `SubmissionRevision.pdfStatus` tracks the PDF job independently for each revision: `PENDING`, `PROCESSING`, `READY`, or `FAILED`.
- `Submission.worksheetPdfStatus` and `worksheetPdfRevision` are a mirror of the current revision for list views. Historical retry state lives on `SubmissionRevision`.

## PDF generation and Google Drive

- PDF generation happens only after the database transaction has committed. A Drive outage never rolls back or deletes the student's saved answers.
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

- `POST /api/student/assignments/:assignmentId/worksheet` — validates and saves typed answers plus an immutable revision, then attempts the PDF snapshot.
- `POST /api/student/assignments/:assignmentId/worksheet/pdf` — retries PDF generation for the requested revision (or the latest revision when omitted).
- `GET /api/student/assignments` — returns the student's own submission, revision status, PDF files, and current gradebook score.
- `GET /api/assignments/:id/submissions` — teacher-scoped review data, including revision statuses and files.
- `PUT /api/assignments/:id/submissions/:submissionId` — teacher review/return actions; returning work clears its linked worksheet score.

## Deployment and test order

1. Point the Vercel Preview branch at an isolated Supabase development branch. Do not run the worksheet migrations against the shared Production database.
2. Apply Prisma migrations to the isolated database.
3. Sign in to the Preview app as a teacher with the existing Google Drive connection and create a worksheet for a real course/class combination.
4. Test student submit, PDF generation, opening the PDF, teacher return, student resubmit, PDF revision 2, teacher approval, and the gradebook score.
5. Test a forced Drive failure and confirm the database answer/revision remains saved and can be retried.
6. Only after CI, migration validation, E2E, security, and Preview checks pass should the PR be considered for merge. Production merge/deploy requires explicit project-owner approval.

## Security boundaries

- Student endpoints use the student token and scope assignments/submissions to the token's classroom and student ID.
- Student PDF retry accepts only a revision belonging to that student's submission.
- Teacher review and download routes continue to scope access to the assignment owner.
- Do not expose Google Drive tokens, service-role keys, or database connection strings in logs or API responses.

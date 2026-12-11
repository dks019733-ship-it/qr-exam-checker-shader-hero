# Worksheet E2E Test Plan

Run against an isolated Preview database and a teacher account with the existing Google Drive connection. Do not use production student records.

| ID | Actor | Scenario | Expected result |
| --- | --- | --- | --- |
| W01 | Teacher | Open AI worksheet creation and choose a subject code | Only the teacher's assigned subjects are listed; subject name is canonical |
| W02 | Teacher | Choose a subject with classes at multiple levels | Grade choices match the selected subject's classrooms |
| W03 | Teacher | Generate 5, 10, and 20 questions | Exactly the selected number of response items across exactly five template sections |
| W04 | Teacher | Generate a worksheet and inspect DOCX/print preview | A4 layout, TH SarabunPSK, student identity line, and five supplied-template sections |
| W05 | Teacher | Assign worksheet to a matching course and grade | Assignment is created and linked to the existing grade column |
| W06 | Teacher | Try to assign it to a different course or grade | API rejects the mismatch; no partial assignment or grade column is created |
| W07 | Student | Open the assignment in the correct classroom | Only that student's worksheet and saved answers are returned |
| W08 | Student | Submit complete typed answers | Database submission and immutable revision 1 are committed before PDF generation |
| W09 | Student | Submit missing/extra answer keys or submit twice | Invalid payload is rejected; duplicate submit cannot create a second revision |
| W10 | Student | Open the revision 1 PDF | PDF is readable, has embedded TH SarabunPSK, and is stored in the existing subject/grade/class/number Drive folder |
| W11 | Teacher | Return revision 1 for correction | Status becomes RETURNED; score is cleared and gradebook shows ส่งกลับแก้ไข |
| W12 | Student | Retry PDF for revision 1 after a simulated Drive failure | The exact revision 1 response is used; no current response is substituted |
| W13 | Student | Edit and resubmit returned work | Revision 2 is created; revision 1 and its PDF/file remain unchanged |
| W14 | Student | Open revision history | Both revisions and their individual PDF statuses are visible |
| W15 | Teacher | Review and approve revision 2 | Gradebook displays only the approved score (e.g. 8/10) |
| W16 | Student | Retry a failed historical PDF after review | Retry remains scoped to the student's own revision and does not alter the approved score |
| W17 | Student | Request another student's submission/revision or another classroom's assignment | API returns 404/403; no response, revision, or file metadata leaks |
| W18 | Teacher | Request another teacher's submission or file | Owner authorization rejects access |
| W19 | Regression | Generate a non-worksheet AI document and use ordinary assignment flow | Existing non-worksheet format and assignment behavior remain unchanged |

## Evidence to retain

- GitHub Actions run and deployment commit SHA.
- Prisma migration result on the isolated database.
- Redacted API status/response evidence for submit, return, resubmit, and approval.
- Drive folder/file IDs and PDF metadata (never OAuth tokens).
- Screenshots of student revision history and teacher gradebook state.
- Known issues and the exact Preview build SHA used for the test.

# SGS Score Transfer (Chrome / Windows)

A free, unpacked Chrome Manifest V3 extension for assisted transfer from the online gradebook to the teacher's currently signed-in SGS page.

## Install for development

1. Download or clone this repository.
2. Open `chrome://extensions` in Google Chrome.
3. Enable **Developer mode**.
4. Select **Load unpacked** and choose `extensions/sgs-chrome`.
5. Open the SGS score-entry page and keep the teacher's normal SGS session active.

## Teacher workflow

1. In the gradebook's SGS score preparation page, select the class, period, and exactly one subject (not “all subjects”), then prepare the three score groups. Changing subject or period clears prior group selections.
2. Select **ส่งข้อมูลให้ส่วนขยาย SGS**. This copies a versioned JSON payload to the clipboard.
3. Open the SGS score-entry page in the active Chrome tab.
4. Open the extension, paste the JSON payload, and select **ตรวจสอบตาราง SGS**.
5. Select the correct SGS table.
6. Select whether the SGS identity column contains **student number** or **roll number**, then select that exact identity column.
7. Select the destination score column and one of the three score groups.
8. Review the sample identifiers, every matched student, and each old/new value. Any missing, duplicate, ambiguous, or non-editable row blocks the entire operation.
9. Confirm only after checking class, subject, period, identity column, destination column, and all values.

## Safety boundaries

- The extension runs only on `https://sgs.bopp-obec.info/sgs/*`.
- It uses the teacher's existing browser session; it does not collect or store SGS credentials.
- Matching uses only the identity column and identifier type explicitly selected by the teacher. It does not scan arbitrary cells or silently fall back to another identifier.
- Thai and Arabic-Indic digits are normalized; leading zeroes are preserved.
- Duplicate IDs, missing matches, repeated target rows, changed cells, and non-editable destination fields block entry.
- Before writing, the extension checks that the page, row, identifier cell, and original score value have not changed since review.
- It writes only to visible, enabled input/textarea controls in the selected table column.
- It dispatches input/change/blur events. Whether these events trigger SGS autosave must be verified against the live SGS page.
- It never clicks a Save/Submit button and never claims server-side persistence.
- After entry, the teacher must wait for SGS autosave and verify persistence by refreshing/reopening the score page.
- The SGS page's exact DOM and autosave behavior have not yet been validated against a live teacher session. Until that test is complete, treat this as a guarded prototype, not production-verified automation.

## Tests

Run `npm run test:sgs-transfer`.

The test suite covers identifier normalization, explicit identity-column matching, duplicate/missing identifiers, payload schema/period, score bounds, and manifest scope.
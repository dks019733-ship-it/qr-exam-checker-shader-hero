# AI Review Handoff — Homepage Reference Port

## Review objective
Independently review PR #62 as a senior Next.js / application-security / frontend engineer. Do not modify files, merge, or deploy to Production. The System Owner retains final approval.

## Source of truth
- Latest user-provided reference: `ngankhongkhru_deep_forest_green_edition.html`
- Repository copy: `public/homepage-reference.html`
- The reference HTML is intentionally kept as the source for its exact layout, typography, glass-folder interactions, dark mode, theme transition, and brightness control.

## Implementation
- `app/page.tsx`: retains the real NextAuth Google sign-in Server Action, feature availability snapshot, announcement banner, owner check, and sign-out component.
- `components/homepage-workspace.tsx`: hosts the supplied HTML in an iframe with an opaque-origin sandbox (`allow-scripts allow-forms`), bridges height/theme/brightness/auth/navigation messages, and validates internal destinations before navigating or submitting sign-in.
- `public/homepage-reference.html`: the supplied visual reference, with demo-only credential/student modals removed and buttons bridged to real app authentication/routes.
- Student actions navigate to `/student`.
- Homepage tool actions map to existing `/dashboard/*` routes. The supplied reference lists 10 tools; no database/API/schema changes are intended.
- Feature availability is passed from the server and reflected in the tool directory.
- The preview console is sample-only. Score confirmation and QR scan messages explicitly state that no real score is persisted.

## Required review checks
1. **Sandbox and messaging**
   - Verify the iframe remains opaque-origin (do not add `allow-same-origin`).
   - Verify the parent accepts messages only from the exact iframe WindowProxy and opaque origin.
   - Verify the child accepts initialization only from its parent and the parent origin derived from the referrer.
   - Check that untrusted message payloads cannot cause external navigation, arbitrary form submission, or route traversal.
2. **Authentication**
   - Verify the hidden server-action form is the only OAuth entry point.
   - Verify redirect targets are restricted to `/`, `/student`, or `/dashboard/*`.
   - Verify sign-out remains the existing server-backed component and is not replaced with a fake client action.
3. **Data integrity**
   - Confirm sample scores, student names, scan states, and AI text never call a persistence API.
   - Confirm no credentials or student lookup data are sent to the parent.
4. **Feature behavior**
   - Verify every tool route exists and feature-availability status is mapped correctly.
   - Verify owner-only System Guardian content remains server-authorized.
   - Verify the student portal opens the real `/student` route.
5. **Dark mode and brightness**
   - Verify system-preference initialization, persisted theme/brightness through the parent, theme transition, slider bounds, presets, and reduced-motion fallback.
6. **Accessibility and responsive behavior**
   - Keyboard navigation, focus visibility, labels, modal behavior, reduced motion, mobile menu, tablet/desktop layout, and no nested-scroll/height clipping.
7. **External dependencies and performance**
   - Assess the Tailwind CDN and Google Fonts loaded by the reference HTML, their CSP implications, cache behavior, and impact on first render.
   - Confirm iframe height reporting does not cause resize loops or excessive layout shift.

## Known limitations at handoff
- The supplied HTML loads Tailwind CSS from its CDN and Google Fonts externally, as authored in the reference. Review whether a local compiled stylesheet is required before Production.
- The static HTML is isolated in an iframe for fidelity; a later production-hardening pass may convert it to first-class React components if the owner requests it.
- Latest tested source head at handoff: `c25ba453d8ddb9fc656d43a13a59ee06c393b005`.
- Vercel Preview deployment for that head: READY; combined Vercel status: success.
- Guardian PR checks run #499 completed successfully: Prisma validation/migration checks, TypeScript, Guardian/OMR/attendance/concurrency/spreadsheet/Storage regression tests, and Production build all passed.
- Browser-level interaction and responsive checks are still required. A successful build alone is not sufficient.

## Required reviewer output
- Findings grouped by Critical / High / Medium / Low with file and line references.
- Any security, auth, route, availability, accessibility, responsive, or performance defects.
- Clear verdict: Approve, Approve with conditions, or Request changes.
- Do not modify files, merge, or promote to Production.

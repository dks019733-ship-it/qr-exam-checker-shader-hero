# AI Review Handoff — Homepage Deep Forest Workspace

## Review objective
Review PR #62 as an independent senior Next.js / React / TypeScript engineer. Do not merge or deploy to Production. The System Owner must explicitly approve any public rollout.

## Scope
- `app/page.tsx`
- `components/homepage-workspace.tsx`
- Supplied design reference: `ngankhongkhru_deep_forest_green_edition (1).html` (uploaded separately in the project conversation)

## Intended behavior
1. Rebuild the homepage using the Deep Forest Green visual direction: navigation, hero, interactive preview, workflow, searchable/category-filtered tools, privacy section, footer.
2. Preserve the existing Google OAuth server action, sign-out flow, student portal route, feature availability status, and owner-only System Guardian panel.
3. Preserve existing application routes and the actual 11-tool catalog from the current app. Do not copy mock login, mock student lookup, synthetic score persistence, or other demo-only behaviors from the standalone HTML.
4. The hero preview must remain illustrative and visibly labeled as sample/synthetic data.
5. Search, category filters, preview tabs, folder detail expansion, mobile navigation, and Ctrl/Cmd+K search focus should work client-side.
6. No database, API, schema, or real student data changes are intended.

## Required independent review
- TypeScript correctness and Next.js 15 App Router Server/Client Component boundary.
- Server Action passed to a Client Component and used as a form action.
- Authentication, sign-in, sign-out, and owner-only System Guardian behavior are preserved.
- Every tool link maps to an existing route; feature statuses are rendered correctly.
- No accidental exposure of real student information or fake claims that sample preview data is live.
- Accessibility: semantic headings, keyboard operation, focus visibility, labels, aria state, and reduced-motion considerations.
- Responsive behavior at narrow mobile, tablet, laptop, and wide desktop breakpoints.
- Performance: avoid unnecessary client bundle weight, excessive rerenders, and layout shift.
- Security: no client-side authorization assumptions; no secrets or sensitive data passed to the client.
- Regression risks against the existing homepage and site announcement banner.

## Validation status at handoff
- Vercel Preview deployment for head SHA `025633ba2643c0281270454d9091d665394554e9` reached READY.
- GitHub combined commit status for that SHA reported Vercel: success.
- No GitHub Actions workflow runs were returned for the commit.
- Automated build completion does not replace browser-level responsive and interaction testing.
- Manual browser verification is still required.

## Required reviewer output
Return:
1. Findings grouped by Critical / High / Medium / Low, with file and line references.
2. Any TypeScript/build/runtime issues.
3. Any accessibility or responsive defects.
4. Any behavior regression or mismatch with the intended behavior.
5. A clear verdict: Approve, Approve with conditions, or Request changes.
6. Do not modify files or merge the PR unless the System Owner separately authorizes it.

# Sprint 1 acceptance

**Verification date:** 2026-11-30  
**Environment:** Existing backend at `http://localhost:8080`, frontend at `http://localhost:5173`, demo sessions issued by the API. No credentials or session IDs are recorded here.

## Acceptance matrix

The table below is the current evidence snapshot. It supersedes earlier task-log summaries in `docs/PROJECT_STATUS.md` and `docs/CURRENT_TASK.md`. `PASS WITH SCOPE LIMIT` means the tested UI behavior passed, while the named unavailable scenario remains explicitly unverified.

| Requirement | Task mapping | Result | Evidence / remaining work |
|---|---|---|---|
| `GET /api/dashboard/today` for all nine roles | `SPRINT1-BACKEND-2026-11-30`; `SPRINT1-ACCEPTANCE-POST-GRANT-2026-11-30` | PASS | HTTP 200 for all nine roles. Effective date and scope rendered from API; unavailable cards remain absent/null and zero remains visible. |
| Waiting documents and Today detail lists, counts, deduplication | `SPRINT1-BACKEND-2026-11-30` | PASS | Lists returned 200 where authorized; card totals matched corresponding authorized list totals; approval-request total remained distinct from document total. `page_size=1` returned distinct IDs across pages. |
| Pending-signature authorization | `SPRINT1-BACKEND-2026-11-30`; `SPRINT1-ACCEPTANCE-POST-GRANT-2026-11-30` | PASS | PCT/TP/PTP returned 200. All six specialist roles returned expected 403 under existing permission rules. |
| `GET /api/dashboard/waiting-documents` | `SPRINT1-BACKEND-2026-11-30` | PASS | HTTP 200 for all nine roles; totals ranged from zero to two in the live dataset. |
| `GET /api/documents/:id` visibility and metadata | `SPRINT1-BACKEND-2026-11-30`; `SPRINT1-ACCEPTANCE-POST-GRANT-2026-11-30` | PASS | Confidential document 6 returned 200 for CV_NV and 403 for CV_YT; metadata had no download links. PCT opened a needs-direction document. |
| Notifications list, unread total, recipient isolation, mark-one-read | `SPRINT1-BACKEND-2026-11-30`; `SPRINT1-FRONTEND-2026-11-30` | PASS | HTTP 200 for all roles; unread total independent of page size. Another recipient's mark-read returned 404. CV_VHXH notification 16 was marked read and repeated PATCH calls were idempotent. |
| Positive mark-all-read and idempotence | `SPRINT1-BACKEND-2026-11-30`; `SPRINT1-FRONTEND-2026-11-30`; current acceptance | PASS | Designated CV_GD had ID 14 unread and ID 15 read (unread 1). UI mark-all changed ID 14 to read and unread to zero. Repeated authenticated call returned 200, `updated_count=0`, `unread_total=0`. PCT IDs 1 and 2 remained unread (total 2). |
| Task filtering, detail, pagination, and back context | `SPRINT1-BACKEND-2026-11-30`; `SPRINT1-FRONTEND-2026-11-30` | PASS | Temporary UI page size 1: pages returned distinct task IDs 1, 2, 15, total 3; Previous returned to page 2. Detail/back preserved page and filters. `IN_PROGRESS` total was 1; `NEW` returned empty total 0. Task 1 allowed CV_YT and denied CV_NV (403). |
| Progress validation and row-version conflict | `SPRINT1-BACKEND-2026-11-30`; `SPRINT1-ACCEPTANCE-POST-GRANT-2026-11-30` | PASS | Progress 101 returned 400 without changing the task. UI saved `NV000001` from 40% to 41%; a separate session changed it to 42%; stale save returned 409 and recovery reloaded 42%. |
| Authentication, session changes, and protected state clearing | `SPRINT1-FRONTEND-2026-11-30`; `SPRINT1-ACCEPTANCE-POST-GRANT-2026-11-30` | PASS | Root redirect, login/logout, demo role/account selection, session restore, invalid/expired session return to login; missing/invalid bearer returned 401. |
| Delayed stale response and overlapping account-switch controls | `SPRINT1-FRONTEND-2026-11-30`; current acceptance | PASS | Held CV_GD Today response, selected PCT through the demo account chooser (`POST /api/auth/demo-login`, which selects a different account), then released the old response; UI remained PCT with current scope/data. Switch controls were disabled while the account change was pending. This is separate from the same-account role switch below. |
| Same-account `/api/auth/switch-role`, protected refresh, unassigned-role denial | `SPRINT1-BACKEND-2026-11-30`; `SPRINT1-FRONTEND-2026-11-30`; current acceptance | PASS | `GET /api/auth/demo-accounts` showed `cv.vhxh`, user 7, assigned roles CV_VHXH (role 7, default) and CV_DTTG (role 9). UI demo-login initialized a session as user 7/CV_VHXH; `/api/auth/me` returned both available roles. Selecting CV_DTTG invoked `POST /api/auth/switch-role` and returned 200 with the same session, user_id 7, and active_role CV_DTTG; a subsequent `/api/auth/me` confirmed it. The protected Today API returned 200 before and after, and the UI updated its active-role label after the refresh. Switching to unassigned role_id 2 returned 403 FORBIDDEN; `/api/auth/me` still showed user 7/CV_DTTG. The test session was logged out with HTTP 200. |
| Browser pagination and notification load-more | `SPRINT1-FRONTEND-2026-11-30`; current acceptance | PASS | Temporary UI page size 1 used real API data; task Next/Previous, detail/back, filters, empty results, and notification load-more passed. Notification pages returned distinct IDs 13 then 12 with total 3. Restored `PAGE_SIZE` to 20. |
| Fresh-user SQL permission setup | `SQL-APP-PERMISSIONS-SETUP-2026-11-30` | STATIC REVIEW ONLY | Script has 32 object-level GRANT statements and 38 effective-permission checks based on backend-direct calls and object types. Not executed; fresh-user SQL setup is not live verified. |
| Full end-to-end acceptance | All Sprint 1 tasks | NOT COMPLETE | Live execution of the fresh-user permissions script remains unverified. Hoang's final acceptance is pending. |

## Live API results by role

All Today, waiting-document, needs-direction, and notification list requests returned HTTP 200 for each role. Pending signatures returned 200 for PCT/TP/PTP and expected 403 for specialists.

| Role | Waiting total | Pending signatures | Needs-direction total | Notifications total / unread |
|---|---:|---:|---:|---:|
| PCT | 0 | 1 document / 1 request | 1 | 2 / 2 |
| TP | 0 | 1 document / 1 request | 1 | 3 / 2 |
| PTP | 0 | 1 document / 1 request | 0 | 3 / 2 |
| CV_NV | 2 | 403 expected | 0 | 3 / 2 |
| CV_YT | 1 | 403 expected | 0 | 3 / 2 |
| CV_GD | 1 | 403 expected | 0 | 2 / 0 after mark-all |
| CV_VHXH | 1 | 403 expected | 0 | 1 / 0 after the demo notification was read |
| CV_KHCN | 0 | 403 expected | 0 | 1 / 0 |
| CV_DTTG | 0 | 403 expected | 0 | 2 / 2 |

The role-specific totals are a snapshot of the live demo dataset after the acceptance actions described below. Role switching changed only the test session's active role, not the user's assigned-role rows.

## Same-account role-switch evidence

- The API-provided demo-account assignments identified `user_id=7`, username `cv.vhxh`, with role 7 `CV_VHXH` (default) and role 9 `CV_DTTG` (assigned, non-default).
- The app's demo account chooser first called `POST /api/auth/demo-login` to initialize the CV_VHXH session. This selected the user; it was not treated as the role switch.
- `/api/auth/me` before switching: HTTP 200, user ID 7, active role CV_VHXH, available roles CV_VHXH and CV_DTTG.
- Selecting CV_DTTG in the account's role menu called `POST /api/auth/switch-role`: HTTP 200, user ID remained 7, active role changed to CV_DTTG, available roles remained the same, and the response retained the same session ID. `/api/auth/me` after switching confirmed user ID 7 and CV_DTTG.
- Protected `GET /api/dashboard/today` returned HTTP 200 before and after the switch; the UI refreshed and displayed the CV_DTTG role. Both roles returned `scope=PERSONAL` and effective date `2026-11-30`.
- Attempting role_id 2 (TP, not assigned to user 7) through `/api/auth/switch-role` returned HTTP 403 `FORBIDDEN`; a following `/api/auth/me` still showed user ID 7 and CV_DTTG.
- The test session was logged out successfully (HTTP 200). Normal authentication session/audit records were written; no user-role assignment, business, schema, seed, or permission data was changed.

## Data changed during verification

- Demo task `NV000001` (`task_id=1`) changed from 40% to 41% through the UI and then to 42% through a separate authenticated session to exercise stale `row_ver` recovery. Two task-history updates were added; current progress is 42%.
- Demo notification ID 16 (“Dự thảo bị trả lại”) for CV_VHXH changed from unread to read through the UI. Repeated mark-read calls were idempotent.
- Designated demo recipient CV_GD's notification ID 14 changed from unread to read through the UI mark-all action; ID 15 was already read. Unread changed from 1 to 0. A repeated operation returned `updated_count=0`; PCT IDs 1 and 2 remained unread.
- The role-switch check created and logged out a test authentication session, changing normal session/audit records only. No user-role assignment, document, task, schema, seed, or permission data was changed. The permissions script was not executed.

## Automated and live verification

- `backend`: `npm test` — PASS, 23/23. These tests use mocked SQL and do not by themselves prove database behavior.
- `frontend`: `npm run build` — PASS; Vite generated the root entry, Sprint 1 demo, and connection-check pages.
- Live HTTP checks used API-issued demo sessions through the existing backend and its configured SQL principal. This verified the API queries against the live database after the grants were applied.
- Browser checks used the integrated page at `http://localhost:5173/`, including delayed-response protection, page-size-1 pagination, and positive mark-all. The temporary page-size edit was restored to 20. No direct SQL catalog query or schema/seed script was run during this acceptance.
- Hoang confirmed the object-level grants were applied in SSMS and 12 `HAS_PERMS_BY_NAME` checks returned 1; that permission confirmation is separate from the successful API responses.
- `database/05_app_permissions.sql` was statically reviewed only: 32 GRANT statements and 38 effective-permission checks. Existing live API success does not verify fresh-user setup; no SQL setup script was run.

## Reproducible setup and demo

1. Configure the root `.env` for a development SQL Server without committing it.
2. In SSMS, on a disposable development database only, apply `database/01_schema.sql`, `database/02_programmability.sql`, and `database/03_seed_data.sql` in order. **The schema script drops/recreates tables.**
3. Have the DBA create/map the application's SQL login and database user. Set the single `@AppDatabaseUser` configuration value in `database/05_app_permissions.sql`, then run that script manually in SSMS as a database administrator. Confirm every effective-permission check in the script returns 1; the list is based on required operations and is not a fixed count. Do not grant broad roles or remove DENY rules; follow [README.md](../README.md) for the full setup sequence.
4. Start the backend and frontend in separate PowerShell windows:

   ```powershell
   Set-Location .\backend
   npm ci
   npm run dev
   ```

   ```powershell
   Set-Location .\frontend
   npm ci
   npm run dev
   ```

5. Open `http://localhost:5173/`; the app is also directly available at `/sprint-1-demo.html`. The separate connection check is `/connection-check.html`.
6. Demo sequence: select PCT to view Today and open the pending-signature/direction flows; select CV_NV to inspect its authorized waiting list and read-only document metadata; select CV_YT to inspect task filters and detail/back behavior; open notifications to inspect recipient data and unread totals. CV_GD notifications have already been marked read during this acceptance.
7. Task `NV000001` is currently at 42% after this acceptance run. Treat it as read-only unless deliberately repeating an authorized demo progress update and recording the resulting history change. The CV_VHXH notification ID 16 is already read.

## Remaining acceptance gaps

- Run `database/05_app_permissions.sql` against an isolated fresh database/user after DBA approval to validate the full baseline; do not run it against the current database as part of this acceptance.
- Obtain Hoang's final acceptance. Sprint 1 is not declared complete by this report.

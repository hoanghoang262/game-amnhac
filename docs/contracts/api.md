# API contract (node C0)

Package `@vonhac/contracts` (ring 0: pure, hand-written validators, no schema lib). Spec: `docs/platform-design.md`.
Both web adapters (mock, http) and `apps/api` implement `VonhacApi` (`routes.ts`).

Conventions: timestamps are **UTC ISO-8601 strings ending in `Z`** (`2026-12-11T08:00:00Z`; offsets such as `+07:00` are rejected, `assignmentPhase` relies on it); ids are opaque strings (no whitespace, max 100);
every body has `parseX(data): Parsed<X>` (`{ok:true,value}|{ok:false,error}`), never throws, and strips unknown fields (the one exception: an embedded stored page is kept as the original object, see Decisions). Text fields are trimmed; whitespace-only counts as empty.
**Id security:** every id (student, class, session, submission, TV code excluded) must be generated server-side from a CSPRNG with at least 96 bits, never sequential. Class codes and TV codes are short and public by design, so the API must rate-limit `join`, `pick` and TV subscribe.
Errors: non-2xx body is `{ error: { code, message } }` (`ApiError`); adapters reject with `ApiCallError(code)`.
Codes -> HTTP: invalid-request 400, unauthenticated 401, bad-picture-code 401, forbidden 403, not-found 404, class-code-unknown 404, conflict 409, class-full 409, assignment-closed 409, session-ended 409, rate-limited 429, internal 500.

## Endpoints

| Method | Path (`ROUTES.*`) | Request | Response |
|---|---|---|---|
| GET | `/api/health` | | `HealthResponse` |
| POST | `/api/doodle` | placeholder (path const `DOODLE_PATH` only) | |
| **Teacher** (`/api/gv/*`, Cloudflare Access) | | | |
| GET | `/api/gv/me` | | `TeacherMe` |
| GET / POST | `/api/gv/classes` | `CreateClassRequest` | `ClassList` / `ClassSummary` |
| GET / PATCH / DELETE | `/api/gv/classes/:classId` | `UpdateClassRequest` | `ClassDetail` / `ClassSummary` / 204 (end-of-year deletion: class, students, submissions) |
| POST | `/api/gv/classes/:classId/roster` | `PasteRosterRequest` (`{text}` xor `{names}`) | `PasteRosterResponse` |
| PATCH / DELETE | `/api/gv/classes/:classId/students/:studentId` | `UpdateStudentRequest` | `Student` / 204 |
| GET / POST | `/api/gv/assignments[?classId=]` | `CreateAssignmentRequest` | `AssignmentList` / `Assignment` |
| GET / PATCH / DELETE | `/api/gv/assignments/:assignmentId` | `UpdateAssignmentRequest` | `Assignment` / 204 |
| GET | `/api/gv/assignments/:assignmentId/submissions` | | `SubmissionRowList` (one row per student) |
| POST | `/api/gv/submissions/:submissionId/grade` | `GradeRequest` (all fields optional; `{}` = mark seen) | `Submission` (status becomes `da-xem`) |
| POST / DELETE | `/api/gv/classes/:classId/students/:studentId/picture-code` | | `PictureCodeResponse` (code shown once, only a hash is stored) / 204 |
| GET / POST | `/api/gv/lessons` | `LessonInput` | `LessonList` / `Lesson` |
| GET / PUT / DELETE | `/api/gv/lessons/:lessonId` | `LessonInput` | `Lesson` / 204 |
| POST | `/api/gv/lessons/:lessonId/live` | `StartLiveRequest` | `LiveSession` |
| GET | `/api/gv/live/:liveId` | | `LiveSession` |
| POST | `/api/gv/live/:liveId/command` | `LiveCommand` | `LiveSession` (new state) |
| GET | `/api/gv/songs` | | `SongList` |
| **Student** (`/api/hs/*`, signed cookie) | | | |
| POST | `/api/hs/join` (no cookie yet) | `JoinClassRequest` | `JoinClassResponse` |
| POST | `/api/hs/pick` (sets cookie) | `PickStudentRequest` (`code` + `studentId` + `pictureCode?`; server checks the student belongs to the class of `code`) | `PickStudentResponse` |
| GET | `/api/hs/me` | | `StudentSession` |
| POST | `/api/hs/logout` | | `LogoutResponse` |
| GET | `/api/hs/assignments` | | `StudentAssignmentList` (cards, published only) |
| GET | `/api/hs/assignments/:assignmentId` | | `StudentAssignmentDetail` |
| PUT | `/api/hs/assignments/:assignmentId/submission` | `SubmitRequest` | `StudentSubmission` (no `suggestedStars`; resubmit allowed until graded) |
| GET | `/api/hs/live` | | `StudentLiveResponse` (`live: null` if none) |
| **Live SSE** (`/api/live/*`) | | | |
| GET (SSE) | `/api/live/tv/:tvCode/events` (public) | | `LiveEvent` stream |
| GET (SSE) | `/api/live/hs/events` (student cookie) | | `LiveEvent` stream |

The public streams carry only `PublicLiveSession` in their `state` events (`toPublicSession(session, className)`: no teacher `note`, no `lessonId`/`classId`; it carries the class display name `className` for the TV's "Chào lớp" step). `LiveCommand` includes `giao-bai {assignmentId}` (push work to students; event `giao-bai`).

`VonhacApi.subscribeTv` / `subscribeStudentLive` take an optional `onStatus('open'|'closed')`: `closed` is reported when the stream is closed for good (unknown TV code answers 404, finished lesson), so the TV can say "not found" at once instead of waiting.

SSE: each message is `data: <json LiveEvent>`. `seq` starts at 1 with a `state` snapshot (always the first event after connecting) and +1 per event; a gap means reconnect.
Teacher panel sends commands through `/api/gv/live/:id/command` and may listen on the TV channel by `tvCode`.

## Types by module (file in `packages/contracts/src`)

- `catalogue.ts`: `ANIMAL_IDS` (meo ca ong oc chim buom), `COLOR_IDS` (cam luc ngoc duong tim hong tram, index-aligned with `--avatar-ring-0..6`), Vietnamese label maps, `nextAvatar(taken)`, `allocateAvatars`, `avatarAt`, `MAX_CLASS_SIZE = 42`.
- `roster.ts`: `splitRosterText`, `planRoster(existing, names) -> {toCreate, skipped}`, `normalizeName`.
- `catalogue.ts` also has `STICKER_IDS` (ngoi-sao bong-hoa chim-non not-nhac cau-vong trai-tim) used by `GradeRequest`, `Submission` and `StudentAssignmentCard`.
- `identity.ts`: `TeacherMe`, `StudentSession`, `JoinClassRequest/Response`, `PickStudentRequest/Response`, `LogoutResponse`.
- `classroom.ts`: `ClassSummary`, `Student`, `StudentRef`, `ClassDetail` (`Student.hasPictureCode`), `PictureCodeResponse`, `Create/UpdateClassRequest`, `PasteRosterRequest/Response`, `UpdateStudentRequest`.
- `assignment.ts`: `TEMPLATE_IDS` + `TEMPLATES` (labels, grades), `Assignment`, `AssignmentContent` (`blank | page | song`), `Create/UpdateAssignmentRequest`, `Submission`, `StudentSubmission`, `SubmissionRow`, `SubmissionRowList`, `GradeRequest`, `StudentAssignmentCard/Detail`, `SubmitRequest`, `assignmentPhase`, `defaultLevelForGrade`.
- `lesson.ts`: `LessonStep` union on `type` (chao-lop, dan-lon, bai-hat, thu-thach, bai-hay, thi-dua, dong-ho), `STEP_LABELS`, `Lesson`, `LessonInput`.
- `live.ts`: `LiveSession` (teacher), `PublicLiveSession` / `PublicLessonStep` / `toPublicSession` (TV and students), `LiveCommand`, `LiveEvent`, `TEAM_IDS` + labels, `Spotlight`, `StudentLiveView`, and the shared pure reducers `applyCommand` / `applyEvent`.
- `song.ts`: `SongSummary`. `routes.ts`: `ROUTES`, `routePath`, `ApiError`, `ApiCallError`, list wrappers, `VonhacApi`.

## Decisions

- Stored page inside assignments, submissions and spotlight is validated with `parseStoredPage` (current or older format) and kept as the original object, so it is the one exception to "strips unknown fields"; consumers run `parsePage` in core for level rules.
- `dueAt` is `string | null` (null = no deadline). Assignments carry `published` (draft = `nhap`); `assignmentPhase(a, nowIso)` derives nhap / mo / het-han because contracts has no clock.
- `Submission.status` is only `da-nop | da-xem`; `chua-lam` exists for students with no submission and appears in `SubmissionRow` and `StudentAssignmentCard`. `suggestedStars` is only a label; `stars` is set solely by `GradeRequest`; students never receive `suggestedStars` (`StudentSubmission`). A grade with no stars still marks the work `da-xem`. There is no audio comment yet (no upload endpoint).
- The picture code lives only on the server (hashed). The teacher issues or resets it via `picture-code` (returned once); `Student.hasPictureCode` says whether one is set; `StudentRef` (child-facing) exposes neither. Contracts only validate the 4-animal answer.
- `LiveSession` carries `steps` (a snapshot of the lesson). The public TV and students get `PublicLiveSession` built by `toPublicSession`: steps without teacher `note`, no lesson/class ids, plus `className` (display name only). `Spotlight` carries the page because the TV has no other way to read it.
- Avatar sequence uses `(k % 6, k % 7)`: 6 and 7 are coprime, so all 42 pairs are visited once, deterministic, first free slot wins (holes from deleted students are reused).

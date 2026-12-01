# HTTP API

Use `http://localhost:3000` with the local development settings. In production, call the API through the authenticated workspace proxy. Application JSON requests use `Content-Type: application/json`. The API rejects unknown request fields. Workspace identity is available at `GET /api/auth/me`.

## Preview and submit

| Method and route | Purpose |
| --- | --- |
| `GET /api/workspace/projects` | List project IDs, titles, and member issue keys. |
| `GET /api/analysis/templates` | Read the profile catalog and supported analysis modes. |
| `POST /api/analysis/templates/applicability` | Check a template against the selected work. |
| `POST /api/analysis/documentation-sources/inspect` | Classify a documentation link for attachment to a source. |
| `POST /api/analysis/sessions/pipeline-draft` | Preview the graph with a partially configured request. |
| `POST /api/analysis/sessions/preflight` | Check a proposed run for duplicates and overlapping scopes. |
| `POST /api/analysis/sessions` | Create the session and enqueue it for processing. |

A creation request accepts one to twelve `trackerReferences`. Each entry supplies a `reference` and an `includeChildTasks` boolean. Use `documentationBindings` for source URLs tied to a specific reference. The available modes are `requirements_review`, `test_cases_only`, and `requirements_review_and_test_cases`. Set `language` to `en` or `ru`.

When a client retries the same submission after a network failure, reuse its `idempotencyKey`. Give a separate intentional run a fresh key. [Request fields](../src/core/module-ai/sessions/dto/create-analysis-session/create-analysis-session.dto.ts)

## Follow a run

Set `session_id` to the UUID returned at creation. These commands read status, subscribe to progress, and fetch the completed result.

```sh
session_id='<session UUID>'
session_url="http://localhost:3000/api/analysis/sessions/$session_id"
curl --fail-with-body "$session_url"
curl --no-buffer --fail-with-body "$session_url/events/stream?afterSequence=0"
curl --fail-with-body "$session_url/result"
```

The event stream is long-lived. Use another terminal for the result request or press Ctrl+C to close the stream. To reconnect, pass the last event sequence as `afterSequence` or send it in `Last-Event-ID`. Keep events ordered and deduplicate by sequence. A session can finish with warnings, so check its status and warning list alongside the result.

| Method and route under `/api/analysis` | Response or action |
| --- | --- |
| `GET /sessions/active` | Active jobs for the requesting workspace identity. |
| `GET /sessions/{id}/workflow` | Current pipeline graph. |
| `POST /sessions/{id}/cancel` | Request cancellation of an active session. |
| `POST /sessions/{id}/retry` | Create a new session from a failed run. Supply `{}` for all original references. |
| `GET /sessions/{id}/review-report.pdf` | Download the generated requirements report. |
| `GET /sessions/{id}/review-feedback` | Read feedback on findings and questions. |
| `PUT /sessions/{id}/review-feedback/{itemId}` | Record feedback for one item. |
| `GET /sessions/{id}/test-cases` | Read editable cases and their current revision. |
| `PUT /sessions/{id}/test-cases` | Replace the set using its expected revision. |
| `PUT` or `DELETE /sessions/{id}/test-cases/{caseId}` | Update or remove one case with a revision check. |
| `GET /history?limit=20` | Read a page of run history. Supply the returned cursor for the next page. |

## Remote runs

A server-side integration can call `POST /api/analysis/remote-runs` with a predefined `scenarioId`, `trackerReference`, and an optional `idempotencyKey`. The built-in scenarios cover early requirements checks, requirements audits, test-case generation, and combined audits with cases. Each lists its allowed overrides. Configure `SOVA_REMOTE_RUN_TOKEN` and supply it as a bearer token or in `X-Sova-Remote-Run-Token`. Remote runs are created under the configured service identity. [Scenario definitions](../src/core/module-ai/remote-runs/constants/) · [Run request](../src/core/module-ai/remote-runs/dto/create-analysis-remote-run/create-analysis-remote-run.dto.ts)

[Workspace catalog and publication](workspace.md) · [Operational diagnostics](operations.md) · [Visual trace endpoints](visual-evidence.md)

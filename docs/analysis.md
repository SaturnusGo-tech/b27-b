# Analysis sessions

A session records the requested sources, mode, language, profile, and result. A scope is the part of a run associated with one source reference and its supporting documents. A job is a worker's unit of execution. The UI can reopen a session while the job is queued or running because its state and event history live in PostgreSQL.

## Execution

```mermaid
sequenceDiagram
    participant C as Client
    participant A as API
    participant D as PostgreSQL
    participant W as Worker
    participant M as OpenRouter
    C->>A: Check proposed scopes
    A-->>C: Applicable profile and preflight result
    C->>A: Submit a session
    A->>D: Persist session and enqueue work
    A-->>C: Return session ID
    W->>D: Claim an available job
    W->>M: Send context for the requested artifacts
    M-->>W: Return model output
    W->>D: Save progress and generated artifacts
    C->>A: Read the result for the session ID
    A-->>C: Return artifacts and source references
```

Preflight identifies exact active duplicates and scope overlaps. Clients can inspect its allowed and blocked scope IDs before creating a session. The worker claims eligible jobs using PostgreSQL row locks, records its lease, and increments the attempt count. Expired leases are eligible for recovery. Scope-step checkpoints store completed steps for workflows with checkpointing enabled. [Preflight logic](../src/core/module-ai/sessions/services/analysis-session-preflight/analysis-session-preflight.service.ts) · [Queue queries](../src/core/module-ai/execution/sql/analysis-jobs/queue/analysis-jobs-queue.sql.ts) · [Checkpoint schema](../migrations/postgres/0010_analysis_scope_step_checkpoints.sql)

## Models and tools

The text transport sends requests to OpenRouter's chat completions endpoint. Sova keeps model-selection IDs in its saved requests and maps them to provider-qualified IDs at the HTTP boundary. For example, the application selection `gpt-5.4` maps to `openai/gpt-5.4`. Automatic selection uses role-specific candidate lists for tasks such as review and test-case generation. Image interpretation has its own model setting. [Model mapping](../src/core/module-ai/analysis/constants/ai-completions/ai-completions.constants.ts) · [Vision configuration](visual-evidence.md)

The agent tool manifest lists the providers available for reading sources and publishing results. The staging manifest enables workspace issue, document, and test-case operations, with separate read and publication entries. The runtime also checks the session's requested publication options. The design-board and browser-inspection provider entries are disabled in the supplied manifest. [Manifest](../config/sova-agent-tools.staging.yml) · [Agent module](../src/core/module-ai/agent/)

## Interpreting a result

| Field | What to look for |
| --- | --- |
| `mode`, `scopes`, `generatedAt` | Which artifacts were requested, which issues the run covered, and when the result was produced. |
| `sourceIndex` | The source material associated with the result. Use it with an item's source IDs when inspecting evidence. |
| `requirementsReview` | Summary, questions, and findings covering risks, ambiguities, contradictions, gaps, dependencies, testability, and critical checks. A finding includes severity, impact, suggested action, and evidence references. |
| `testCases` | Cases with objectives, preconditions, steps, expected results, priority, type, and source IDs. |
| `documentation` and publication receipts | Documentation artifacts and the outcome of requested publication. Consult the receipt before following a published link. |

Read per-scope results when comparing several source issues. A mode can omit an artifact entirely. A completed session with warnings may still contain usable artifacts. User feedback is stored separately from generated findings. Editable test cases carry a revision so a stale client cannot overwrite a concurrent edit. [Result contract](../src/core/module-ai/analysis/types/analysis-result/analysis-result.types.ts) · [HTTP routes](api.md)

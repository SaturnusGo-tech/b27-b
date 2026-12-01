# Workspace sources and publication

A workspace catalog groups issues by project. The built-in sample includes issue `SOVA-1` and project reference `project:demo`. Use an issue key for a focused review or choose a project to analyze the issues in its catalog entry. `GET /api/workspace/projects` lists the available projects.

## Supply your own project

Define a catalog containing a `projects` array and an `issues` array. Each project lists its member issue keys. Give every listed issue a matching key and the requirements you want to analyze. The loader validates unique project IDs and issue keys and checks parent and linked-issue references. An issue can include status, parent key, typed links, and comments alongside its summary and description. [Catalog schema](../src/sub-modules/workspace/workspace-catalog.service.ts)

```json
{
  "projects": [
    {"id": "checkout", "title": "Checkout", "issueKeys": ["SHOP-1"]}
  ],
  "issues": [
    {
      "key": "SHOP-1",
      "summary": "Show the delivery date before checkout",
      "description": "The order summary shows a delivery date before the customer confirms payment."
    }
  ]
}
```

Save the JSON as a file, then set `SOVA_WORKSPACE_CATALOG` to its pathname in both the API and worker environments. Use an absolute path accessible to both processes. When using containers, mount the file at the configured path. Restart both after changing the catalog and read `GET /api/workspace/projects` to verify the project is available. In the UI use `SHOP-1` for one issue or `project:checkout` for the project.

## From sources to artifacts

```mermaid
flowchart TD
  P[Project reference] --> I[Issue keys]
  I --> S[Analysis scope]
  D[Supporting documentation] --> S
  S --> R[Requirements review]
  S --> T[Generated test cases]
  R --> E[Source references and findings]
  T --> C[Revisioned editable cases]
  R --> A[Workspace publication]
  T --> A
  A --> DB[(PostgreSQL)]
```

A documentation binding pairs an HTTPS `documentationUrl` with the `trackerReference` it supports. Use that association when reviewing evidence across several scopes. A combined analysis can produce both findings and test cases. Session results remain reachable from the session ID. When publication is requested and succeeds, use the returned workspace links to read the exported records. [HTTP API](api.md)

## Read workspace records

Document and test-case exports are enabled by default. Set `SOVA_DOCUMENT_EXPORT_ENABLED` or `SOVA_TEST_EXPORT_ENABLED` to `false` to disable the corresponding publication at the workspace level. Publishing a full generated document requires the session's write consent and a destination under a configured root. Requirements reviews also save a separate QA summary preview by default. Set `SOVA_DOCUMENT_SUMMARY_ENABLED=false` to disable that automatic preview, or use `SOVA_DOCUMENT_SUMMARY_ROOT` to choose its root. `SOVA_DOCUMENT_ROOTS` accepts a comma-separated list and defaults to `docs`. `SOVA_TEST_EXPORT_LIMIT` defaults to 100 cases per publication.

| Route | Record |
| --- | --- |
| `GET /api/workspace/projects/{id}` | A project and its issue keys. |
| `GET /api/workspace/issues/{key}` | A source issue snapshot or an exported result issue. |
| `GET /api/workspace/sessions/{id}/exports` | List the owner's exports for one session, including resource kind, title and URL. |
| `GET /api/workspace/exports/{id}` | The owner's published artifact. Documents download as Markdown. Test cases and issue payloads download as JSON. |

The storage key combines the owner, artifact kind, and resource key. Export IDs in a session's links are sufficient for navigation, but the requesting user still needs access to the record. [Workspace routes](../src/sub-modules/workspace/workspace.controller.ts) · [Export storage](../src/sub-modules/workspace/workspace-exports.service.ts)

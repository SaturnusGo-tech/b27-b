# Backend documentation

Start with the [local setup and command reference](../README.md). Once the API answers `GET /api/auth/me`, you can use the sample workspace or connect your own project catalog.

| Guide | Covers |
| --- | --- |
| [Analysis sessions](analysis.md) | Work queue, model selection, tool manifest, and artifact contracts. |
| [Workspace](workspace.md) | Issue references, project catalogs, source context, and local publication. |
| [HTTP API](api.md) | Pipeline previews, sessions, progress events, reports, feedback, and remote runs. |
| [Operations](operations.md) | Database migrations, configuration, worker processes, containers, tests, and diagnostics. |
| [Visual evidence](visual-evidence.md) | Image interpretation, visual assets, and browser trace. |

Source code is divided between [analysis and test management](../src/core/), [source and event modules](../src/sub-modules/), and [shared infrastructure](../src/shared/). The [application module](../src/app/app.module.ts) wires these services together.

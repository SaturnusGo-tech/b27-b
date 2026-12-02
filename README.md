# Sova backend

Sova turns issues and their supporting documents into a requirements review, a set of test cases, or both. A reviewer can trace a finding to its evidence, give feedback, and download the review as a PDF. The backend owns the work queue, runs the analysis through OpenRouter, and stores sessions and published artifacts in PostgreSQL. [Companion UI](https://github.com/SaturnusGo-tech/b27-u)

```mermaid
flowchart LR
  UI[Sova UI or API client] --> API[NestJS API]
  API --> DB[(PostgreSQL)]
  DB -->|Queued job| W[Analysis worker]
  C[Workspace issues and source documents] --> W
  W -->|Text and optional images| M[OpenRouter]
  M -->|Model output| W
  W -->|Results and progress events| DB
  API -->|Session status, event stream, PDF| UI
```

## Run locally

Use Node.js 22.5 or later in the 22.x line, npm, Docker with Compose, and an OpenRouter API key. Run the commands from the repository root.

```sh
npm ci
cp .env.example .env
```

Set `OPENROUTER_API_KEY` in `.env` to your own key. Use the local database settings from the example for the Compose database. The worker is enabled in the API process by default, so the following commands start both the HTTP service and job processing.

```sh
docker compose up -d --wait postgres
npm run migrate
npm run start:dev
```

From a second terminal, verify the workspace and list the available projects.

```sh
curl --fail-with-body http://localhost:3000/api/auth/me
curl --fail-with-body http://localhost:3000/api/workspace/projects
```

Start the companion UI on port 5001 or submit the sample issue directly. This POST starts model-backed work and can consume OpenRouter credits. Keep the returned `sessionId` to follow the run.

```sh
curl --fail-with-body http://localhost:3000/api/analysis/sessions \
  -H 'Content-Type: application/json' \
  -d '{"trackerReferences":[{"reference":"SOVA-1","includeChildTasks":false}],"mode":"requirements_review","language":"en"}'
```

To stop the development server, press Ctrl+C. Use `docker compose stop postgres` to stop the local database and retain its data.

## Commands

| Command | When to use it |
| --- | --- |
| `npm ci` | Install the exact package versions in the lockfile, including development tools. |
| `npm run build` | Compile the application from TypeScript to `dist/`. |
| `npm run migrate` | Apply pending PostgreSQL migrations from a source checkout. Requires a running database and its connection settings. |
| `npm run migrate:prod` | Apply the same migrations using compiled JavaScript. Build first and keep `migrations/postgres/` in the working directory. |
| `npm run start:dev` | Run the HTTP API from TypeScript with Node's file watcher. |
| `npm start` (`npm run start`) | Run the compiled HTTP API. Build and migrate first. |
| `npm run start:worker:dev` | Run a separate worker from TypeScript with file watching. |
| `npm run start:worker` | Run a compiled worker process against the same database as the API. |
| `npm test` (`npm run test`) | Run the Jest suite serially. Add `-- <pattern>` to select matching test files. |
| `npm run test:ci` | Run the serial Jest suite with coverage collection disabled. |
| `npm run visual-trace:mark-robot-profile` | Create the actor marker in the profile directory named by `VISUAL_TRACE_ROBOT_BROWSER_USER_DATA_DIR`. |
| `npm run visual-trace:prepare-robot-profile` | Open the dedicated browser profile in a graphical session and check that the configured page is accessible. |

For PDF report downloads and the optional browser trace, install the Chromium version matched to the lockfile with `npx playwright install chromium`, or set `VISUAL_TRACE_CHROMIUM_EXECUTABLE_PATH` to an installed Chromium executable. For browser trace, set the profile directory as well. Run the preparation step in a graphical session with the UI running.

```sh
npx playwright install chromium
export VISUAL_TRACE_ROBOT_BROWSER_USER_DATA_DIR="$PWD/tmp/sova-browser-profile"
npm run visual-trace:mark-robot-profile
npm run visual-trace:prepare-robot-profile
```

For a release build, run `npm run build`, then `npm run migrate:prod`, then `npm start`. To process jobs separately, run `ANALYSIS_WORKER_ENABLED=false npm start` and `ANALYSIS_WORKER_ENABLED=true npm run start:worker` in separate terminals. For the staging tool manifest, configure a database reachable from the container and run `docker compose -f deploy/docker-compose.agent-tools.staging.yml up --build -d`. See the deployment guide for the required environment.

Run `npm run` for the script names in the installed checkout. [Deployment and worker examples](docs/operations.md) · [Visual trace setup](docs/visual-evidence.md)

## Analysis profiles

The built-in catalog contains four user-selectable profiles. Two cover every analysis mode. The completeness profile requires a review, and the test coverage profile requires test cases. Those rules determine how many profiles are available for a given run. [Template definitions](src/core/module-ai/templates/constants/analysis-template-catalog/analysis-template-catalog.constants.ts)

```mermaid
xychart-beta
    title "Selectable profiles by analysis mode"
    x-axis ["Review only", "Review and cases", "Cases only"]
    y-axis "Profiles" 0 --> 4
    bar [3, 4, 3]
```

## Where to go next

| Guide | Use it to |
| --- | --- |
| [Analysis sessions](docs/analysis.md) | Understand scope selection, model routing, jobs, and the fields in a result. |
| [HTTP API](docs/api.md) | Preview a workflow, start a session, follow progress, and retrieve results. |
| [Workspace inputs and publication](docs/workspace.md) | Supply your own issues and understand where artifacts are stored. |
| [Deployment and configuration](docs/operations.md) | Run the release build, split out workers, configure credentials, and diagnose a stalled run. |
| [Visual evidence](docs/visual-evidence.md) | Configure image analysis and browser trace independently. |

## Contact

For questions about SOVA, integrations, or consulting, contact Mercury Rucks at [mercury@saturnusgo.com](mailto:mercury@saturnusgo.com).

## License

Copyright (c) 2026 Mercury Rucks. Licensed under the [MIT License](LICENSE).

# Deployment and operations

## Configuration

The API and standalone worker read environment variables at startup. Keep the same database, workspace identity, model credentials, and catalog settings across processes. The [environment example](../.env.example) covers local startup. Additional execution and storage limits are defined in [application configuration](../src/shared/config/services/app-config/app-config.service.ts).

| Setting | Purpose |
| --- | --- |
| `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DATABASE`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Database connection. The default port is 5432. |
| `POSTGRES_SSL`, `POSTGRES_SSL_REJECT_UNAUTHORIZED` | Enable TLS and control certificate verification. |
| `PORT`, `SOVA_WEB_APP_BASE_URL` | HTTP listener and the user-facing UI address used for links. |
| `OPENROUTER_API_KEY` | Server-side key for OpenRouter model requests. |
| `SOVA_ACCESS_TOKEN` | Backend credential supplied by a trusted authentication proxy. Required for production. |
| `SOVA_WORKSPACE_USER_ID`, `SOVA_WORKSPACE_NAME` | Fallback development identity, service-run identity, and workspace display name. |
| `SOVA_WORKSPACE_CATALOG` | Local project and issue catalog. See the [catalog format](workspace.md). |
| `ANALYSIS_WORKER_ENABLED`, `ANALYSIS_WORKER_CONCURRENCY` | Enable processing in this process and set its concurrent job limit. |
| `CORS_ALLOW_ORIGINS` | Comma-separated browser origins allowed for cross-origin API access. |
| `SOVA_INTERNAL_METRICS_TOKEN`, `SOVA_REMOTE_RUN_TOKEN` | Separate credentials for metrics and remote-run creation. Production startup requires the metrics credential. |
| `VLM_ENABLED`, `OPENROUTER_VISION_MODEL` | Enable image interpretation and select a vision-capable model. |
| `VISUAL_TRACE_ENABLED` | Enable browser trace for sessions. |

## Release build and worker

Run one migration process per rollout. The runner sorts the numbered SQL files, applies each pending file in its own transaction, and records its name and SHA-256 checksum. Changing previously applied SQL causes a checksum failure. Add new migrations for subsequent schema changes. [Migration runner](../src/shared/persistence/postgres/scripts/run-postgres-migrations.ts)

```sh
npm ci
npm run test:ci
npm run build
npm run migrate:prod
npm start
```

For a separate worker, start these commands in different processes with the same environment. The worker has no HTTP listener. The same split works with `start:dev` and `start:worker:dev` during development.

```sh
ANALYSIS_WORKER_ENABLED=false npm start
```

```sh
ANALYSIS_WORKER_ENABLED=true npm run start:worker
```

The worker claims jobs from PostgreSQL, refreshes their leases while they run, and periodically recovers stale jobs. A deployment with workers disabled on every process will accept requests and leave jobs queued. [Worker implementation](../src/core/module-ai/execution/services/analysis-job-worker/analysis-job-worker.service.ts)

## Container deployment

The [Containerfile](../Containerfile) builds the application with development dependencies, then copies the compiled application, migrations, and production dependencies into a runtime image running as the `node` user. The runtime image includes the matching Playwright Chromium build and its system libraries for PDF rendering. The [Compose file](../compose.yaml) provides PostgreSQL for development.

Build the image, connect it to a network that can reach your production PostgreSQL host, and prepare a deployment environment file. The example assumes a Docker network named `sova-network` and a server-only environment file named `.env.production.local`. Set `POSTGRES_HOST` to a host reachable from that network and provide the production workspace credential.

```sh
docker build -f Containerfile -t sova-backend:local .
docker run --rm --network sova-network --env-file .env.production.local \
  sova-backend:local npm run migrate:prod
docker run --rm --network sova-network --env-file .env.production.local \
  -p 127.0.0.1:3000:3000 sova-backend:local
```

Route the UI and API through a proxy that first authenticates the end user. For workspace requests, the proxy must overwrite incoming identity headers, send `Authorization: Bearer <workspace token>`, and set `X-Sova-User` to the stable ID of the authenticated user. This ID determines access to that user's sessions and history. Configure the proxy to forward streaming responses. Store PostgreSQL data on persistent storage. If image evidence is enabled, persist its asset directory and make it available to the processes that write and serve it.

## Staging manifest

The [staging Compose definition](../deploy/docker-compose.agent-tools.staging.yml) mounts the [agent tool manifest](../config/sova-agent-tools.staging.yml) and requires it at startup. Supply `.env` beside the root Compose file. Configure a PostgreSQL host reachable from inside this container, set production credentials and allowed origins, and migrate the database before starting the API. The staging definition deploys the backend only.

```sh
docker compose -f deploy/docker-compose.agent-tools.staging.yml build
docker compose -f deploy/docker-compose.agent-tools.staging.yml run --rm sova-backend npm run migrate:prod
docker compose -f deploy/docker-compose.agent-tools.staging.yml up -d
docker compose -f deploy/docker-compose.agent-tools.staging.yml logs -f sova-backend
docker compose -f deploy/docker-compose.agent-tools.staging.yml down
```

Set `SOVA_BACKEND_PORT` to change the published port and `SOVA_BACKEND_IMAGE` to change the image tag. For production, keep rate limiting enabled and use explicit public origins for any cross-origin clients. Same-origin deployments can leave the allowed-origins list empty.

## Checks and diagnosis

| Symptom | Check |
| --- | --- |
| Startup reports a missing setting | Compare the API environment against the example, including model credentials. Run migrations from the repository root. |
| Sessions remain queued | Confirm a process has `ANALYSIS_WORKER_ENABLED=true`, and that it points at the same database as the API. |
| A model call fails | Read `GET /api/analysis/problems` and `GET /api/analysis/problems/ai-provider-readiness`. The readiness probe uses an authenticated request to OpenRouter's `/key` endpoint. Also check model access, the provider account, and the worker environment. |
| The UI shows a profile error | Check the authenticated proxy and token supplied to the backend. |
| PDF download returns `ANALYSIS_REVIEW_REPORT_RENDER_FAILED` | Install the matching Chromium browser with `npx playwright install chromium` or supply `VISUAL_TRACE_CHROMIUM_EXECUTABLE_PATH`. On Linux ensure the browser's system libraries are installed. |
| Progress arrives only at the end | Check proxy buffering on `/events/stream` and confirm the API can read the persisted events. |

Prometheus text metrics are available at `GET /api/internal/metrics` with the configured metrics credential. Protect the route at the proxy. [Metrics controller](../src/shared/observability/controllers/metrics/metrics.controller.ts)

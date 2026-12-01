# Visual evidence

Image interpretation and browser trace serve different parts of a review. Image interpretation adds observations from a source image to the analysis context. Browser trace shows activity during a running session.

## Image interpretation

Set `VLM_ENABLED=true` to allow image analysis. The backend uses `OPENROUTER_API_KEY` and a vision-capable model selected with `OPENROUTER_VISION_MODEL`. The default model is `google/gemini-2.5-flash`. Model availability and access depend on the provider account. The defaults limit each image to 5 MiB and each request to four images. Set `VLM_MAX_IMAGE_BYTES`, `VLM_MAX_IMAGES_PER_REQUEST`, and `VLM_MAX_TOTAL_REQUEST_BYTES` to adjust those limits.

The backend can serve stored image evidence through `GET /api/analysis/vlm-assets/{sessionId}/{fileName}` after checking access to the session. The default local asset directory is `tmp/vlm-assets`. Persist it if users need evidence links to survive a container replacement. [Visual asset controller](../src/core/module-ai/vlm/controllers/vlm-visual-assets/vlm-visual-assets.controller.ts)

## Browser trace

Enable `VISUAL_TRACE_ENABLED` for a deployment with a Chromium runtime. Use a dedicated browser profile directory writable by the account running Sova. Run the preparation command in an environment with a graphical display. Keep the profile separate from personal browser data.

```sh
npx playwright install chromium
export VISUAL_TRACE_ROBOT_BROWSER_USER_DATA_DIR="$PWD/tmp/sova-browser-profile"
npm run visual-trace:mark-robot-profile
npm run visual-trace:prepare-robot-profile
```

To use an existing Chromium installation, set `VISUAL_TRACE_CHROMIUM_EXECUTABLE_PATH` to its executable. Set `VISUAL_TRACE_ROBOT_BROWSER_HEALTHCHECK_URL` to the workspace page that the profile should open.

For a session you can read, start a trace with `POST /api/analysis/sessions/{id}/visual-trace/start`. The trace snapshot reports its state. Request a short-lived stream path with `POST .../visual-trace/stream-token`, then open that path as a WebSocket. `GET .../visual-trace/frame` reads the current image when available. `POST .../visual-trace/stop` closes the trace. [Controller](../src/core/module-ai/sessions/controllers/analysis-visual-trace/analysis-visual-trace.controller.ts)

# Student mentor frontend QA
All fixtures are synthetic; do not point these tests at production.
- Frontend build: `npm run build`.
- Actual StudentPortal DOM test: `node tests/mentor-ui/portal-dom-test.cjs`. Requires temporary local test dependencies `jsdom` and `esbuild` (not runtime dependencies).
- Offline preview: build `tests/mentor-ui/demo` with Vite, inline the generated JS/CSS into the HTML after the root element. `PREVIEW_HTML=/path/to/preview.html node tests/mentor-ui/preview-dom-test.cjs` verifies the interactive preview with jsdom.
- Optional full browser QA: start local Vite on 127.0.0.1:4178 and use `node tests/mentor-ui/portal-e2e.mjs` with installed Playwright and Chromium. This environment lacked a browser binary; its download was denied, so actual pixels/mobile screenshot remain unverified here. DOM tests and build passed.
- The mentor uses the authenticated tutor scope/disclosure/conversation/message contract and existing submit/reveal endpoints. Conversation lists fetch metadata only; opening a historical thread is explicit and does not restore transient practice cards. No browser transcript persistence. All permissions, provider access, consent checks, answer gates, and retained conversation policy remain server-side.

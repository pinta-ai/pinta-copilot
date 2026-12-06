# Changelog

All notable changes to pinta-copilot are documented here.

## [0.12.3-rc.2] - 2026-12-06

### Changed

- Bundle Core `0.14.0-rc.1` (PTA-1030). A guarded span also carries the hook process's own
  cost when the guard result is attached: `pinta.hook.decision_ms` (ms since process
  start), `pinta.hook.cpu_ms` and `pinta.hook.max_rss_bytes`, so the Pinta Manager can
  report hook cost per tool call. The metadata-only retry copy keeps them. No change to
  decisions or to what is collected.

## [0.12.3-rc.1] - 2026-12-05

### Fixed

- Include the Manager's evaluation ID in before-tool and permission refusal
  messages so a refusal can be linked to its original audit evidence. Native
  and nested hook protocols retain their existing denial format; older
  Managers without an ID keep the existing message.
- Publish as a Stage candidate only. Policy decisions, output protection, and
  the catalog's stable selection remain unchanged.

## [0.12.1] - 2026-11-27

### Changed

- Stable release of `0.12.1-pta1010.1`. Bundles Core `0.11.1`, which is the same code as
  Core `0.11.1-pta1010.2`. No behavior change from the Stage candidate.

## [0.12.1-pta1010.1] - 2026-11-26

### Fixed

- Bundle Core `0.11.1-pta1010.1` for bounded Fetch-mode and CLI-option semantics
  and OpenAI-key token boundaries. Real passwords and unsupported cases remain
  protected; the Acorn MIT notice is included.
- Preserve returned-secret provenance across extension output and snake/camel
  CLI results, using the host's returned-text selector rather than diagnostics.
- Publish as a Stage candidate; existing stable selection and model attribution
  remain unchanged until an explicit compatible catalog approval is installed.

## [0.12.0] - 2026-10-19

### Added

- CLI tool rows can now carry `copilot.model` (PTA-776). The CLI sends the tool
  hooks neither `tool_use_id` nor `transcript_path`, so since 0.9.0 every CLI
  tool span (`PreToolUse`, `PostToolUse`, `PostToolUseFailure`,
  `PermissionRequest`) had no model: 0 of 23,911 stage rows over 14 days.
  The hook now identifies the call by what it is and looks it up in
  `$COPILOT_HOME/session-state/<session_id>/events.jsonl`: in the agent's LAST
  `assistant.message` on disk, the one `toolRequests` entry with the same tool
  name and the same arguments (hook `tool_name` / `tool_input`, or `toolName` /
  `toolArgs` parsed as JSON, key order ignored, "" read as `{}`) that has no
  `tool.execution_complete` yet. New `copilot.model_source` value:
  `transcript.assistant.message.unique_call`.
- The model stays empty, never borrowed, unless exactly one such request
  exists. It is empty when: two identical requests are pending (parallel
  calls); the matching response is not the last one on disk, or is followed by
  a `user.message`, an `abort`, a `session.model_change` or the agent's `assistant.turn_end` (an aborted
  call writes no `tool.execution_complete`, so a call the user abandoned must
  not lend its model to the repeat after `/model`); the tool or arguments
  differ; the request is a subagent's, after the hook's timestamp, or in
  another session; the response has no model; or a call ID is present but
  unusable.
- `/model` writes `session.model_change` (a persisted event) seconds before the
  next response, so a model switch closes the previous response even when the
  abort and the next user message have not reached the disk.
- Expect many empty `PreToolUse` rows (the first call of a batch most of all).
  The CLI writes the log with a ~100 ms debounce, so the response that requested
  the call is often not on disk yet when the first hook runs; the model is then
  empty rather than guessed. `PostToolUse` rows are more likely to be filled.
  How to measure after release: per `copilot.hook` and per `service.version`,
  the share of tool rows with `copilot.model_source =
  'transcript.assistant.message.unique_call'`.
- Format source: `@github/copilot` 1.0.49 only (`schemas/session-events.schema.json`
  and `app.js` of the npm tarball). The latest release, 1.0.98, is a native
  binary whose log format could not be read, and no live session was measured.
- `pinta.call_id` pairing for CLI calls without a host id: a start and its
  end carry one id (already on main, first release with this version).

## [0.11.1] - 2026-10-19

### Changed

- `@pinta-ai/core` 0.11.0 (PTA-735). 16,384바이트 이상 긴 입력은 guard 판정을 최대 3초 기다린다(요청 쪽만, 짧은 입력은 그대로). 이전에는 긴 명령의 판정이 마감에 걸려 판정 없이 통과할 수 있었다. 서버로 보낼 사본만 새 모양까지 가리고, guard 가 판정할 사본은 그대로 둔다.

## [0.11.0] - 2026-10-11

### Changed

- A denied successful tool output no longer ends in a fixed "withheld" line
  (PTA-695). The CLI/SDK/cloud `modifiedResult.textResultForLlm` now carries
  the policy's own `userMessage` plus the manager's evaluation id, a fixed
  recovery hint, and — when the manager answered `outputAction: "mask"` with
  `redactions` — the original output with each detected value replaced by
  `[REDACTED:<category>]`. The session continues with the masked text instead
  of losing the whole result. All of this is built by `@pinta-ai/core`
  `buildOutputDenial`, so the copy matches the other adaptors.
- `outputAction: "withhold"`, a mask whose values are not in the output, and a
  manager that sends neither field all withhold: notice plus the withhold hint,
  none of the output.
- VS Code Local still answers `continue: false`; its `stopReason` is now the
  notice (policy message + evaluation id) instead of a fixed sentence. The
  Local `PostToolUse` contract has no result-replacement channel, so masked
  output cannot be delivered there — documented limitation.
- `formatDeny` takes the guard result (`GuardDeny`) and reads
  `userMessage ?? reason` itself; the bare-string form still works for the
  before-tool gates. New `returnedText` reads the original text from
  `tool_result.text_result_for_llm` / `toolResult.textResultForLlm` /
  `tool_response`, stringifying a non-string result.
- Bundle `@pinta-ai/core` `^0.10.0` (`GuardResult.evaluationId` /
  `outputAction` / `redactions`, `buildOutputDenial`).

### Compatibility

- Manager < 0.1.16 sends no `outputAction`/`redactions`: every output DENY
  withholds, with the manager's `userMessage` as the notice (no evaluation id).
- The detected values arrive only in the synchronous loopback guard response;
  `attachGuard` does not copy them, so the queued span, the retry queue and
  stderr never carry them. The original redacted evidence stays on the span as
  before, with `pinta.guard.target = "tool_output"`.
- Before-tool/permission gating, internal tools, `PostToolUseFailure`
  (telemetry-only), ALLOW/REVIEW, fail-open, denial-before-telemetry ordering
  and the deferred-span queue are unchanged.

## [0.10.2] - 2026-09-30

### Fixed

- Bundle `@pinta-ai/core` `^0.9.2`, which limits attached short-password
  masking to mysql-family executables instead of ordinary `find -path` and
  `find -print` arguments (PTA-515). Guard/export ordering is unchanged.
- Emit top-level `permissionDecision` for native camelCase `preToolUse`.
  Copilot CLI 1.0.88 ignores the previous nested PascalCase envelope and
  executes the tool despite a guard DENY. Keep the nested `PreToolUse`
  contract and choose only from the explicit event/binding (PTA-591).
- Preserve the internal `ask_user` exemption for the documented PascalCase
  `AskUserQuestion` alias without exempting arbitrary case variants or MCP
  tool names (PTA-593).
- Add red-before-green hook and CJS/ESM subprocess regressions for both gaps.

### Compatibility

- Native failed-result protection remains unsupported: Copilot 1.0.88 ignores
  attempted stop/replacement output from `PostToolUseFailure`. Document this
  separately from ordinary nonzero shell exits, which use successful
  `PostToolUse` and its existing replacement gate (PTA-592).
- Existing REVIEW/disabled/fail-open behavior, successful-output replacement,
  original-span queueing and no-collector-IO-after-DENY guarantees remain.

## [0.10.1] - 2026-09-29

### Fixed

- Evaluate successful `PostToolUse` results with the same guard and original
  redaction-aware OTLP payload used for telemetry.
- Withhold denied CLI/SDK/cloud results using the supported `modifiedResult`
  contract; stop VS Code Local runs using `continue: false`. Native result
  shape takes precedence over environment-only surface detection.
- Use fixed English messages, never untrusted result text or guard reasons.
- Finish every decided DENY without network telemetry. Persist the original
  redacted span in the existing retry queue for the next eligible hook, so a
  delayed collector cannot cause the host to time out and discard the denial.
  This also protects existing before-tool and permission denials. Telemetry
  disabled/guard-only mode does not retain a queued span.
- Preserve original evidence and span identity, adding
  `pinta.guard.target = "tool_output"` rather than claiming that an already
  executed tool was prevented. Apply the existing payload redaction context
  equally to native `toolArgs`/`toolResult` casing.
- Add CJS/ESM native-stdin regressions and ordering/error-path coverage.

### Compatibility

- Requires the host's synchronous successful-output hook contract; completion
  before host timeout is still necessary. Before-tool/permission gating,
  internal tools, failed-tool telemetry, ALLOW/REVIEW and guard fail-open
  behavior remain unchanged. No policy thresholds change.
- A Local stop does not clear its transcript or make resume safe; start a new
  session. No persistent session quarantine or automatic context clearing is
  introduced.
- Denied-span backend visibility is deferred until a later telemetry hook;
  after a stopped run this may be a new session.
- Roll out the corresponding guard-runtime projection update to Manager and
  backend first, so native result casing and output-versus-execution outcomes
  are interpreted correctly.
## [0.10.0] - 2026-09-30

### Changed

- The guard timeout default is 100ms, up from 50ms (PTA-579). 50ms failed open
  on healthy calls — a fresh hook process's first fetch runs past it — and the
  gate then allowed the call with no verdict. `PINTA_GUARD_TIMEOUT_MS` still
  overrides it.
- With `@pinta-ai/core` 0.9.0 the effective timeout, env override included, is
  sent to the manager as `x-pinta-guard-budget-ms`. The manager bounds its own
  work (the backend package check) to 80% of that value instead of reading
  copilot's budget from a copy of the old default kept in its own repo, which
  gave up on the package check at 40ms whatever this adaptor waited.

## [0.9.0] - 2026-09-22

### Added

- Truthful `copilot.model` telemetry on CLI, editor and cloud hook paths:
  normalize explicit scalar/ID descriptors, omit placeholders and stringified
  objects/arrays, and retain source/provider evidence.
- Bounded, read-only model enrichment tied to the exact session, tool, optional
  turn and subagent. Fully observed startup selections are labeled separately;
  ID-less tool hooks and uncorrelated records remain model-less rather than
  borrowing a session's latest model.
- CJS/ESM loopback model and SDK-version smoke checks, enforced in PR CI.

### Compatibility

- Still requires Pinta Manager 0.1.11 or later. The OTLP guard payload, denial
  ordering, event counts and privacy redaction are unchanged; bundled
  `@pinta-ai/core` remains `^0.8.0`. No new required envelope fields.
- Selected/requested model evidence is not proof of provider response routing.

## [0.8.0] - 2026-09-20

### Changed

- The guard is asked about the span, not about a summary of it. Until now the
  `PreToolUse` gate assembled a five-field `GuardInput` (tool name, input, working
  directory, hook, session) beside the span that carried the same facts under
  `copilot.*`, and the two were free to drift — `cwd` (PTA-176) and the hook name
  (PTA-207) were on the span and missing from the summary. Now the span is built
  first, `POST /guard/evaluate` receives that OTLP payload unwrapped, the manager
  projects it through the same AgentEvent assembly the backend stores it with,
  and the verdict is attached to the same object before it is relayed — the span
  the manager judged is the span the backend stores, `spanId` included.
  Requires Pinta Manager 0.1.11 or later; an older manager answers `400` and the
  gate fails open (`pinta.guard.fail_open_reason: error`), a newer manager that
  refuses a body answers `410`, recorded as `refused`.
- `@pinta-ai/core` `^0.6.0` → `^0.8.0` (`evaluateGuard(payload)`, `attachGuard`).

## [0.7.0] - 2026-09-15

### Changed

- Version derived from one literal (`src/core/version.ts`); the build fails on drift.

## [0.5.1] - 2026-07-20

### Changed

- `@pinta-ai/core` bumped `^0.3.0` → `^0.5.0` (devDependency, bundled
  into `dist/` at build). Pulls in the oversized-flush fix (pinta-manager#180
  follow-up): the retry queue now flushes in 900 KiB chunks instead of one
  unbounded POST, spans are capped at 800 KiB at build time, and a payload
  that alone exceeds the POST budget is dropped with a diagnostic instead of
  poisoning every later flush. No adaptor source change was needed.

## [0.4.0] - 2026-07-12

### Changed

- **Shared core extraction.** The duplicated low-level utilities (otlp,
  transport, retry-queue, redact, guard, session trace) now come from the
  private `@pinta-ai/core` package; `src/core/*.ts` keeps only thin bindings
  plus the copilot-specific bits (event flattening, surface detection, the
  `envFilePath` override). Core is a devDependency, bundled into `dist/` by
  esbuild at build time, so npmjs consumers never need private-registry access
  and there is no runtime dependency on it.
- `@pinta-ai/core` bumped `^0.2.0` → `^0.3.0`. The upgrade is additive; no
  adaptor source change was needed.

### Added

- `pinta.client.rtt_ms` / `pinta.client.op` span attributes on guarded spans.
  `buildOtlpPayload` already forwards its `guard` result into core's
  `buildPayload`, and core `0.3.0` derives the client-call timing from the
  `GuardResult.clientRttMs` it now measures. The manager can only time its own
  handler, so `clientRttMs - durationMs` gives it the transport overhead.

### Fixed

- `package-lock.json` resolved `@pinta-ai/core` as a local link to
  `../pinta-core` while `package.json` declared a version range. `npm ci` did
  not error on the mismatch — it created a dangling symlink to a dev-machine-only
  path and the build then failed `TS2307: Cannot find module '@pinta-ai/core'`,
  breaking pr-validate, build-dist and publish. The lock now pins core's
  GitHub Packages tarball with its integrity hash.
- `npm publish` would have failed `ENEEDAUTH`: the committed `.npmrc` pointed
  npmjs auth at `${NPM_TOKEN}`, but no such secret exists, so it expanded to an
  empty token instead of falling through to OIDC trusted publishing. The npmjs
  `_authToken` line is gone and `setup-node`'s `registry-url` is back;
  `NODE_AUTH_TOKEN` is now scoped to the `npm ci` step so it is not sent to
  npmjs during publish.
- `npm` pinned to `11.18.0` in the publish workflow. `npm@latest` is now 12.x,
  which requires node >=22.22 and aborts the node-20 publish job with
  `EBADENGINE`.
- `tests/core/guard.test.ts` asserted the core `0.2.0` `GuardResult` shape with
  an exhaustive `toEqual` and broke once `clientRttMs` was added. It now matches
  that field by type, since it is a measured wall-clock rather than a value
  echoed from the response body.

## [0.2.0] - 2026-06-16

### Changed

- **GitHub org migration** `awarecorp` → `pinta-ai`. Repository/homepage/bugs
  URLs in `package.json` and the git remotes now point at
  `github.com/pinta-ai/pinta-copilot`; `repository.url` normalized to the
  `git+https://` form.
- Version bumped to `0.2.0` across `package.json`, `package-lock.json`, and
  the `SDK_VERSION` constant in `src/core/otlp.ts` (telemetry SDK version).

## [0.1.0] - 2026-06-09

Initial release. Forked from `pinta-cc` (Claude Code adapter); core layer
(otlp/transport/retry-queue/redact/guard) reused. Verified against real
GitHub Copilot CLI 1.0.49 + VS Code extension and a live Pinta Manager guard.
See [`DESIGNDOC.md`](./DESIGNDOC.md) for the full design.

### Added

- **GitHub Copilot adapter** covering two surfaces from one hook file —
  Copilot CLI and the VS Code extension (in-editor Copilot Chat). A single
  `~/.copilot/hooks/pinta-copilot.json` fires on both; **no VS Code setting
  required** (`chat.useClaudeHooks` default `false` works).
- **3-way event discriminator + env fallback** — resolves the hook name from
  `hook_event_name` / `hookEventName` / `hookName`, then `PINTA_COPILOT_EVENT`
  (CLI `permissionRequest` uses a camelCase `hookName` schema; CLI
  `subagentStart` ships no event-name field at all, so `install-hooks` stamps
  the event name into each hook entry's `env`).
- **Internal tools are telemetry-only** — `report_intent` / `ask_user` are
  never guarded (denying them would brick the turn); `PINTA_GUARD_TIMEOUT_MS`
  makes the guard client timeout configurable (default 50ms).
- **`doctor`** — read-only health check (hook file, env, endpoint, surface).
- **`DESIGNDOC.md`** — the as-built design document.
- **Surface detection** (`copilot.surface` = `cli` | `ext` | `cloud`) via
  `ELECTRON_RUN_AS_NODE` / `VSCODE_*` / `COPILOT_AGENT_*` — deliberately not
  `TERM_PROGRAM` (integrated-terminal CLI would misclassify).
- **Dual guard path** — `preToolUse` (all surfaces) + `permissionRequest`
  (CLI only); deny is emitted in each event's expected format with reason.
- **Always exit 0** — Copilot CLI `preToolUse` is fail-closed, so adapter
  crashes must never block tools / brick the agent.
- **Bronze flattening** into `copilot.*`, `ingest.type="copilot"`; both CLI and
  ext payload shapes pass through losslessly.
- **Config via env file** `~/.copilot/pinta-copilot.env` (unset-only load).
- **Per-turn ULID trace keyed by `session_id`** (concurrent CLI + ext safe).
- `tools/install-hooks` — writes/removes the user-level hook file with absolute
  paths.

### Changed from pinta-cc

- Span prefix `cc.*` → `copilot.*`; `ingest.type` `cc` → `copilot`;
  `service.name` `claude-code` → `copilot`.
- Plugin/marketplace channel removed (direct hook-file install only).
- Handlers consolidated into `index.ts`; config data dir anchored at
  `~/.copilot/pinta-copilot-data` (cwd-independent).

### Removed (pinta-cc / Claude residue)

- `env-bridge.ts` (`CLAUDE_PLUGIN_OPTION_*` → OTel bridge) — plugin-channel only,
  unused for direct install. Config now comes from the env file via
  **namespaced vars** `COPILOT_PLUGIN_OPTION_ENDPOINT` / `COPILOT_PLUGIN_OPTION_HEADERS`
  (so they don't collide with Copilot's native OTel `OTEL_EXPORTER_OTLP_*`, which
  remain a lower-priority fallback); the guard relay token is `PINTA_RELAY_TOKEN`.
- Dead `hasOtlpEndpoint()`, the `CLAUDE_PLUGIN_DATA` fallback, the unused
  `identity.ts` stub, and stale `[pinta-cc]` log branding / Claude-referencing
  comments.

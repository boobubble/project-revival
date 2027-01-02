# Preparation checks — 2027-01-02

## Rule and inspected paths

A generated reply is successful only after normal provider completion, validated safety/usage and authorized canonical delivery; incomplete/truncated streams must never become room messages.

- OpenAI and ScaleMax room requests: shared parseScaleMaxStream now requires exactly one choice, terminal finish_reason=stop and [DONE]; rejects length/filter/tool/unknown/missing termination, post-stop content and early EOF. Separate empty-choice usage chunks after stop remain allowed. generateRoomText buffers output and checks JSON/safety/usage before returning.
- The other shared stream entry scaleMaxStreamingRequest uses the same corrected parser. Its fixtures now include a real terminal reason. Consumers must exhaust the async iterator to certify completion; unreviewed deltas are not canonical room messages.
- AI Social nonstream generateText already requires stop/end_turn; scaleMaxStructured already requires stop. No unrelated provider-selection changes.
- Anthropic room generation and the existing article adapter require end_turn before accepting their respective result. No new fallback or provider calls introduced.
- processRoomBatch only forwards fully validated room output to service-only ai_room_finish. The prepared finish function rechecks room/profile/master/membership/moderation and uses chat_send_message. Worker posts an authenticated empty bounded tick; it never sends provider deltas or a user-chosen identity.
- Admin Activity now presents separate queue/generation/delivery values or Unavailable; no fabricated zero timings for missing data. Existing end-to-end summary refers to canonical database send completion, not browser display.
- Prepared queue_delay_ms is stamped at claim; provider_generation_ms is forwarded with validated output; delivery_ms and latency are stamped after canonical delivery. Older already-settled runs/messages are not modified; repeated finish is inert. Prepared baseline was not installed on any hosted target.

## Results this turn

- Focused stream/provider/SQL/admin/package tests: 7 files / 77 tests passed.
- Full regression suite: 156 files / 1,277 tests passed, workers capped at two.
- Local SQL tests use in-memory PGlite canonical fixtures. They are not a migrated isolated Supabase project or authenticated host acceptance.
- Latest platform TypeScript/build check: build OK after source changes. No additional production deployment/build acceptance is implied.
- Actual preview browser: admin sign-in gate; worker missing/invalid token ->401; existing scheduler secret passes authentication and missing live contracts yield sanitized503. No provider call or data write.
- Package source/docs/checksums inspected; CHECK_PACKAGE.py and SHA256SUMS validate review bytes only.

## Evidence not obtained

Real provider successes: zero. Real Hindi/English/Hinglish/personality judgments, actual provider token billing, hosted worker reconnect, real administrator saves, provisioning and measured p50/p95 are pending the prerequisites in PROCEDURE.md. No independent speed improvement claimed. No hosted migrations, provisioning, worker activation, production secret/settings changes or deployment were performed.

The live read-only catalog confirmed the eight ai_room public RPCs are absent and the direct canonical dependency functions exist. This does not certify the isolated target, which has not been supplied. The synthetic src/App.tsx diagnostic does not identify an existing project entry file; no replacement App was introduced.

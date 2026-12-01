## MODIFIED Requirements

### Requirement: The proxy SHALL enforce a configurable per-request size cap

The proxy SHALL reject any upstream body exceeding a per-request byte cap with `413`, where the cap defaults to 10 MB (10,000,000 bytes) and is overridable via `NEXT_PUBLIC_METADATA_MAX_CONTENT_SIZE`. The cap bounds the memory the function buffers. The override SHALL be validated as a positive integer at module load; a missing or malformed value (non-numeric, zero, negative, or `NaN`) SHALL fall back to the default and be logged, so a misconfigured env cannot silently disable the cap (fail open).

The cap MUST be enforced everywhere the size becomes knowable so no oversize body is fully buffered: the `Content-Length` pre-check, the streamed read (which aborts mid-stream when `Content-Length` is omitted or understated), and the `fetch()`-rejection path. The streamed read is the binding guarantee, because it bounds the buffer before any decode occurs. The decode-path size catches in `processors.ts` are a defensive backstop, exercised by unit tests but not reachable in the live pipeline (processors only decode the already-bounded buffer). A malformed `Content-Length` (parsing to `NaN`) SHALL be ignored by the pre-check and fall through to the streamed read.

#### Scenario: Declared Content-Length exceeds the cap

- **WHEN** an upstream declares a `Content-Length` larger than the effective cap
- **THEN** the proxy SHALL cancel the body and respond `413` without buffering it

#### Scenario: Server understates or omits Content-Length

- **WHEN** an upstream streams more than the cap with no (or an understated) `Content-Length`
- **THEN** the streamed read SHALL abort once the cap is crossed and the proxy SHALL respond `413`

#### Scenario: Cap overridden by environment

- **WHEN** `NEXT_PUBLIC_METADATA_MAX_CONTENT_SIZE` is set to a positive integer
- **THEN** that value SHALL be used as the cap

#### Scenario: Cap override is missing or malformed

- **WHEN** `NEXT_PUBLIC_METADATA_MAX_CONTENT_SIZE` is unset or not a positive integer (e.g. `abc`, `0`, `-1`)
- **THEN** the 10,000,000-byte default SHALL be used and a malformed value SHALL be logged, so the cap is never silently disabled

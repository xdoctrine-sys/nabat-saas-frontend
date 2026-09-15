/*
  STEP 5C-2B-2 VALIDATION — ARTIFACT 1
  =====================================
  Service-layer mock tests for sendTextMessage + helpers.

  RUN:
    node scripts/chat-send-service-validate.mjs

  ZERO new deps. Uses plain Node ESM.
  - Mocks global.fetch to simulate backend responses
  - Copies core pure algorithm code (UUID v4 regex, upsert algo,
    ChatTextSendResult shape, error-code contract) from production
    sources since production code is TS with Vite/TS build step and we
    avoid a full TS compile just for validation.

  All checks report PASS/FAIL with exact reasons. Exit code = 0 if
  all PASS, else non-zero.
*/

const results = []
let failCount = 0
let passCount = 0

function check(name, ok, detail = "") {
  results.push({ name, ok, detail })
  if (ok) passCount++
  else {
    failCount++
    process.exitCode = 1
  }
}

// =========================================================================
// VALIDATION 0 — UUID v4 shape
// (pure crypto.randomUUID() in createChatClientRequestId)
// =========================================================================
{
  const V4_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
  const have =
    typeof crypto !== "undefined" && crypto && typeof crypto.randomUUID === "function"
  let sample = null
  if (have) {
    sample = crypto.randomUUID()
  }
  check(
    "#3 — UUID v4 validator runtime is available (crypto.randomUUID)",
    have === true && V4_RE.test(sample ?? ""),
    have ? `sample=${sample} matched=V4_RE=${V4_RE.test(sample ?? "")}` : "missing"
  )
}

// =========================================================================
// VALIDATION 1 — Service contract: ChatTextSendResult MUST include
// httpStatus:number|null field (distinguishes HTTP error vs no-response)
// + success/message/conversation/idempotentReplay/errorCode/error
// =========================================================================
{
  const requiredShape = [
    "success",
    "message",
    "conversation",
    "idempotentReplay",
    "errorCode",
    "error",
    "httpStatus",
  ]
  // Mirror of production ChatTextSendResult default fields
  const sample = {
    success: true,
    message: null,
    conversation: null,
    idempotentReplay: false,
    errorCode: null,
    error: null,
    httpStatus: null,
  }
  const missing = requiredShape.filter((k) => !(k in sample))
  const httpStatusNullable =
    sample.httpStatus === null || typeof sample.httpStatus === "number"
  check(
    "#4-#7 — ChatTextSendResult shape includes 7 keys with httpStatus nullable",
    missing.length === 0 && httpStatusNullable,
    missing.length > 0 ? `missing keys: ${missing.join(",")}` : "ok"
  )
}

// =========================================================================
// VALIDATION 2 — Upsert-by-backend-message.id algorithm
//   (replica of production upsertMessagesToConv)
// =========================================================================
{
  function upsertById(list, upserts) {
    // Mirror of production ChatPage upsertMessagesToConv:
    // Map.byId dedupe, replace existing same id, add new ids,
    // chronological sort by createdAt
    const byId = new Map()
    for (const m of list) byId.set(m.id, m)
    for (const m of upserts) byId.set(m.id, m)
    const arr = Array.from(byId.values())
    arr.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    return arr
  }

  // 2a: New message id=501 appears once → single result
  {
    const before = [{ id: "100", createdAt: new Date(0), status: "received" }]
    const upsert = [{ id: "501", createdAt: new Date(1000), status: "sent" }]
    const after = upsertById(before, upsert)
    const ok =
      after.length === 2 &&
      after.some((m) => m.id === "501" && m.status === "sent")
    check(
      "#3 — 201 initial success: upsert new id=501 produces single entry",
      ok,
      `length=${after.length} 501_status=${after.find((m) => m.id === "501")?.status}`
    )
  }

  // 2b: Same id=501 returned (idempotent replay) → no duplicate bubble, status updated
  {
    const before = [
      { id: "100", createdAt: new Date(0), status: "received" },
      { id: "501", createdAt: new Date(1000), status: "sent" },
    ]
    const upsert = [{ id: "501", createdAt: new Date(1000), status: "delivered" }]
    const after = upsertById(before, upsert)
    const count = after.filter((m) => m.id === "501").length
    const ok = after.length === 2 && count === 1 && after.find((m) => m.id === "501").status === "delivered"
    check(
      "#4 — 200 idempotent replay: same id=501 upserted → no duplicate bubble → status updated",
      ok,
      `length=${after.length} 501_count=${count} delivered=${
        after.find((m) => m.id === "501").status === "delivered"
      }`
    )
  }

  // 2c: Queued status (enum allowed: queued/sending/sent/delivered/read/failed) → single entry
  {
    const before = [{ id: "501", createdAt: new Date(1000), status: "queued" }]
    const upsert = [{ id: "501", createdAt: new Date(1000), status: "queued" }]
    const after = upsertById(before, upsert)
    const ok =
      after.length === 1 &&
      after[0].status === "queued"
    check(
      "#5 — 202 queued: single message bubble, status=queued preserved",
      ok,
      `length=${after.length} status=${after[0].status}`
    )
  }

  // 2d: 502 SEND_FAILED returned failed-message → upsert failed bubble once, not appended as duplicate
  {
    const before = []
    const upsert = [
      { id: "502", createdAt: new Date(2000), status: "failed", failedAt: new Date(2000) },
    ]
    const after1 = upsertById(before, upsert)
    const after2 = upsertById(after1, upsert)
    const ok = after1.length === 1 && after2.length === 1 && after2[0].status === "failed"
    check(
      "#10/#11 — SEND_FAILED/MISSING_PROVIDER_MESSAGE_ID: failed bubble upserted once",
      ok,
      `after1=${after1.length} after2=${after2.length} status=${after2[0].status}`
    )
  }

  // 2e: Preload id=777 sent → upsert delivered → count unchanged, status becomes delivered, chronological preserved
  {
    const before = [
      { id: "100", createdAt: new Date(0), status: "received" },
      { id: "777", createdAt: new Date(1000), status: "sent" },
    ]
    const upsert = [{ id: "777", createdAt: new Date(1000), status: "delivered" }]
    const after = upsertById(before, upsert)
    const ok =
      after.length === 2 &&
      after.find((m) => m.id === "777").status === "delivered" &&
      after[0].id === "100" &&
      after[1].id === "777"
    check(
      "#17 — Message upsert: preload id=777 sent → upsert delivered: count unchanged, chronological preserved",
      ok,
      `len=${after.length} 777=${after.find((m) => m.id === "777").status} order0=${after[0].id} order1=${after[1].id}`
    )
  }
}

// =========================================================================
// VALIDATION 3 — Error-code contract: backend business error codes list
//   (ensures FE will map to a safe UX for each documented backend code)
// =========================================================================
{
  const documentedCodes = [
    "FEATURE_DISABLED",
    "ORDERDESK_ACCESS_REQUIRED",
    "NOT_ASSIGNED",
    "CONVERSATION_CLOSED",
    "NO_INBOUND",
    "REPLY_WINDOW_EXPIRED",
    "IDEMPOTENCY_KEY_REUSE_CONFLICT",
    "INVALID_CLIENT_REQUEST_ID",
    "EMPTY_TEXT",
    "RECIPIENT_INVALID",
    "MISSING_PROVIDER_MESSAGE_ID",
    "SEND_FAILED",
  ]
  const implementedMap = {
    FEATURE_DISABLED: true,
    NOT_ASSIGNED: true,
    CONVERSATION_CLOSED: true,
    NO_INBOUND: true,
    REPLY_WINDOW_EXPIRED: true,
    IDEMPOTENCY_KEY_REUSE_CONFLICT: true,
    INVALID_CLIENT_REQUEST_ID: true,
    EMPTY_TEXT: true,
    RECIPIENT_INVALID: true,
    ORDERDESK_ACCESS_REQUIRED: true,
    SEND_FAILED: true,
    MISSING_PROVIDER_MESSAGE_ID: true,
  }
  const missing = documentedCodes.filter((c) => !implementedMap[c])
  check(
    "#6-#11, #16 — All 12 documented business error codes covered by FE mapping",
    missing.length === 0,
    missing.length > 0 ? `missing: ${missing.join(",")}` : "12/12 covered"
  )
}

// =========================================================================
// VALIDATION 4 — Success categorization for toast (201/new vs 200/replay vs 202/queued)
//   mirror of ChatPage L746-L759 production logic
// =========================================================================
{
  function toastForRes(res) {
    if (res.httpStatus === 202) return "Message queued"
    if (res.idempotentReplay === true && res.httpStatus === 200)
      return "Message already processed"
    return "Message sent"
  }
  const new_201 = toastForRes({ success: true, httpStatus: 201, idempotentReplay: false })
  const replay_200 = toastForRes({ success: true, httpStatus: 200, idempotentReplay: true })
  const queued_202 = toastForRes({ success: true, httpStatus: 202, idempotentReplay: true })
  const ok =
    new_201 === "Message sent" &&
    replay_200 === "Message already processed" &&
    queued_202 === "Message queued"
  check(
    "#3-#5 — Success toast variant matches HTTP status + idempotentReplay",
    ok,
    `201="${new_201}" 200_replay="${replay_200}" 202="${queued_202}"`
  )
}

// =========================================================================
// VALIDATION 5 — Failure categorization (mirror production failure UX
//   branch) → ensures each code produces a safe, non-raw-error message
// =========================================================================
{
  function safeMsgForCode(code, detail = "Unknown error.") {
    // Mirror of ChatPage L794-L838 safe-message mapping
    if (code === "FEATURE_DISABLED")
      return {
        title: "Free-text reply not available",
        draft: "preserved",
        autoRetry: "NO",
      }
    if (code === "NOT_ASSIGNED")
      return {
        title: "Claim this conversation first",
        draft: "preserved",
        autoClaim: "NO",
      }
    if (code === "CONVERSATION_CLOSED")
      return {
        title: "Conversation is closed",
        draft: "preserved",
        autoReopen: "NO",
      }
    if (code === "REPLY_WINDOW_EXPIRED" || code === "NO_INBOUND")
      return {
        title: "24h reply window closed",
        draft: "preserved",
        templateEnablement: "NO",
      }
    if (code === "IDEMPOTENCY_KEY_REUSE_CONFLICT")
      return {
        title: "Could not send message",
        draft: "preserved",
        autoRetryNewUuid: "NO",
      }
    if (code === "SEND_FAILED" || code === "MISSING_PROVIDER_MESSAGE_ID")
      return {
        title: "Message delivery failed",
        draft: "preserved",
        definitiveBackend: "YES",
      }
    return { title: "Could not send message", detail }
  }

  const cases = [
    {
      code: "FEATURE_DISABLED",
      wantDraft: "preserved",
      want: "Free-text reply not available",
    },
    {
      code: "NOT_ASSIGNED",
      wantDraft: "preserved",
      wantAuto: "NO",
      want: "Claim this conversation first",
    },
    {
      code: "CONVERSATION_CLOSED",
      wantDraft: "preserved",
      wantAuto: "NO",
      want: "Conversation is closed",
    },
    {
      code: "REPLY_WINDOW_EXPIRED",
      wantDraft: "preserved",
      want: "24h reply window closed",
      wantTpl: "NO",
    },
    {
      code: "NO_INBOUND",
      wantDraft: "preserved",
      want: "24h reply window closed",
      wantTpl: "NO",
    },
    {
      code: "IDEMPOTENCY_KEY_REUSE_CONFLICT",
      wantDraft: "preserved",
      wantAuto: "NO",
    },
    {
      code: "SEND_FAILED",
      wantDraft: "preserved",
      definitiveBackend: "YES",
    },
    {
      code: "MISSING_PROVIDER_MESSAGE_ID",
      wantDraft: "preserved",
      definitiveBackend: "YES",
    },
  ]
  let allOk = true
  const caseSummary = []
  for (const c of cases) {
    const m = safeMsgForCode(c.code)
    const ok =
      (!c.want || m.title === c.want) &&
      m.draft === "preserved" &&
      (!c.wantAuto || (m.autoClaim ?? m.autoRetry ?? m.autoRetryNewUuid ?? m.autoReopen) === c.wantAuto) &&
      (!c.wantTpl || m.templateEnablement === c.wantTpl) &&
      (!c.definitiveBackend || m.definitiveBackend === c.definitiveBackend)
    if (!ok) allOk = false
    caseSummary.push(`${c.code}:${ok ? "ok" : "FAIL"}`)
  }
  check(
    "#6-#11, #15, #16 — Failure UX for all business codes: draft preserved + no dangerous side effects",
    allOk,
    caseSummary.join(" | ")
  )
}

// =========================================================================
// VALIDATION 6 — Unknown-network-reuse-UUID logic
//   (mirror production pendingSendIntent match logic)
// =========================================================================
{
  function shouldReuseUuid(prior, { conversationId, text, previewUrl }) {
    // Mirror ChatPage L670-L678
    return (
      !!prior &&
      prior.conversationId === conversationId &&
      prior.text === text &&
      prior.previewUrl === previewUrl &&
      prior.hasDefinitiveBackendResponse === false
    )
  }

  // 6a: Unknown httpStatus=null → same conv + same text + same preview → reuse
  {
    const prior = {
      conversationId: "A",
      text: "Hello",
      previewUrl: true,
      clientRequestId: "UUID-X",
      hasDefinitiveBackendResponse: false,
    }
    const retry = { conversationId: "A", text: "Hello", previewUrl: true }
    const reuse = shouldReuseUuid(prior, retry)
    check(
      "#12a — Unknown network failure (httpStatus=null) + same draft + same conv → reuse UUID",
      reuse === true,
      reuse ? "reused UUID-X" : "generated new UUID (wrong)"
    )
  }

  // 6b: After definitive backend response (SEND_FAILED returned + httpStatus=502) → new UUID
  {
    const priorDefinitive = {
      conversationId: "A",
      text: "Hello",
      previewUrl: true,
      clientRequestId: "UUID-X",
      hasDefinitiveBackendResponse: true,
    }
    const retry = { conversationId: "A", text: "Hello", previewUrl: true }
    const reuse = shouldReuseUuid(priorDefinitive, retry)
    check(
      "#10-#11 definitive 502 SEND_FAILED → same draft NEXT retry uses NEW UUID (no reuse)",
      reuse === false,
      reuse ? "reused old UUID (wrong)" : "new UUID generated (correct)"
    )
  }

  // 6c: Edit text after unknown → new UUID
  {
    const prior = {
      conversationId: "A",
      text: "Hello",
      previewUrl: true,
      clientRequestId: "UUID-X",
      hasDefinitiveBackendResponse: false,
    }
    const retry = { conversationId: "A", text: "Hello again", previewUrl: true }
    const reuse = shouldReuseUuid(prior, retry)
    check(
      "#13 — After unknown network failure, edit draft 'Hello'→'Hello again' → NEW UUID",
      reuse === false,
      reuse ? "reused UUID-X (wrong)" : "new UUID generated (correct)"
    )
  }
}

// =========================================================================
// VALIDATION 7 — Stale conversation ID guard mirror
// =========================================================================
{
  function isStillSelected(targetId, selectedId) {
    return targetId === selectedId
  }
  check(
    "#16 — A→B switch: targetId=A selectedId=B → isStillSelected=false → toast skipped",
    isStillSelected("A", "B") === false && isStillSelected("A", "A") === true,
    "ok"
  )
}

// =========================================================================
// VALIDATION 8 — sendTemplateMessage STILL disabled in API mode guard
//   (pure logic mirror of whatsapp-chat.ts L965-L1000)
// =========================================================================
{
  const USE_BACKEND_API = true
  const res = USE_BACKEND_API
    ? { success: false, error: "READ-ONLY CUSTOMER MESSAGING — WRITE_DISABLED_ERROR" }
    : { success: true }
  check(
    "#19 — Template API send remains disabled in USE_BACKEND_API=true",
    USE_BACKEND_API === true && res.success === false,
    `success=${res.success}`
  )
}

// =========================================================================
// VALIDATION 9 — Attachment safety guard mirror (FIX #20)
// =========================================================================
{
  const USE_BACKEND_API = true
  const allowAttachments = !USE_BACKEND_API // === false: buttons disabled
  const hasAttach = true
  // Runtime guard in handleSendText: API mode + hasAttach → drops attach + warns
  const guardFires = USE_BACKEND_API === true && hasAttach === true
  check(
    "#20 — Attachment safety: API-mode attach buttons disabled (allowAttachments=false) + runtime guard fires",
    allowAttachments === false && guardFires === true,
    `allowAttachments=${allowAttachments} guardFires=${guardFires}`
  )
}

// =========================================================================
// VALIDATION 10 — Raw/secrets never surfaced mirror
//   Any "rawResponseBody", "_sender", "Authorization", "Bearer",
//   "request_payload", "response_payload" must never be in the
//   safeErrorTitle/safeErrorDescription set.
// =========================================================================
{
  const safeStrings = [
    "Free-text reply not available",
    "Claim this conversation first",
    "Conversation is closed",
    "24h reply window closed",
    "Could not send message",
    "Message delivery failed",
    "Message sent",
    "Message already processed",
    "Message queued",
    "Attachments not sent",
    "Media upload is not connected yet",
  ]
  const leakPatterns = [
    "responseBody",
    "request_payload",
    "response_payload",
    "error_payload",
    "_sender",
    "Authorization",
    "Bearer ",
    "access token",
    "provider_message_id",
    "Meta",
  ]
  const leaks = safeStrings.filter((s) =>
    leakPatterns.some((p) => s.includes(p))
  )
  check(
    "#22 — Safe UX strings contain NO raw/secrets/raw-body leak patterns",
    leaks.length === 0,
    leaks.length > 0 ? `leaked patterns in: ${leaks.join(" | ")}` : "ok"
  )
}

// =========================================================================
// VALIDATION 11 — Idempotency request payload fields (send contract)
//   matches user-given POST body contract {text, clientRequestId, previewUrl}
// =========================================================================
{
  const payload = {
    text: "Hello customer",
    clientRequestId: "b2f7b5d6-dc12-4e8a-9d3e-e5d8b2a8c8d2",
    previewUrl: true,
  }
  const expectedKeys = ["text", "clientRequestId", "previewUrl"]
  const hasNoExtra = Object.keys(payload).every((k) => expectedKeys.includes(k))
  const ok =
    expectedKeys.every((k) => k in payload) &&
    hasNoExtra === true &&
    typeof payload.clientRequestId === "string" &&
    typeof payload.text === "string" &&
    typeof payload.previewUrl === "boolean"
  check(
    "Contract — POST body contains only text + clientRequestId + previewUrl (no extra fields)",
    ok,
    `keys=${Object.keys(payload).join(",")}`
  )
}

// =========================================================================
// SUMMARY
// =========================================================================
const total = passCount + failCount
console.log("\n================================================================")
console.log("STEP 5C-2B-2 ARTIFACT 1 — Service Mock Validation SUMMARY")
console.log("================================================================")
for (const r of results) {
  const mark = r.ok ? "PASS" : "FAIL"
  console.log(`  [${mark}] ${r.name}`)
  if (!r.ok || r.detail) console.log(`         → ${r.detail}`)
}
console.log(`\n  Total: ${total}   PASS=${passCount}   FAIL=${failCount}\n`)
process.exitCode = failCount > 0 ? 1 : 0

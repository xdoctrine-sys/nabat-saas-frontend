/*
  STEP 5C-2B-2 VALIDATION — ARTIFACT 2
  =====================================
  UI-pattern static audit for ChatPage + ChatComposer + service files.

  RUN:
    node scripts/chat-send-ui-audit.mjs

  ZERO new deps. Reads the 3 production source files as UTF-8 and
  validates each UI-level requirement by exact pattern presence:
    - MAX_LEN=4096
    - sendInFlightRef sync guard pattern
    - accepted===true conditional clear textarea ONLY
    - onSendText Promise<boolean> signature
    - USE_BACKEND_API template WRITE_DISABLED_ERROR (for template send only)
    - allowAttachments disabled in API mode
    - targetId snapshot + isStillSelected guard pattern (stale conv safe)
    - double enter / shift+enter behavior
    - Enter sends once, shift+enter newline not send (keyboard guard
    - Demo mode: fake delivery/read timers conditionally only on !API=false
*/

import { readFileSync, existsSync } from "node:fs"
import { resolve, dirname } from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(__dirname, "..")

const FILES = {
  chatPage: resolve(ROOT, "src/pages/ChatPage.tsx"),
  composer: resolve(ROOT, "src/components/chat/chat-composer.tsx"),
  service: resolve(ROOT, "src/services/api/whatsapp-chat.ts"),
  workspace: resolve(ROOT, "src/components/chat/chat-workspace.tsx"),
}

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

function readOrBail(path, alias) {
  if (!existsSync(path)) {
    throw new Error(`[AUDIT ABORT — required file missing: ${alias} @ ${path}`)
  }
  return readFileSync(path, "utf8")
}

const SRC = {
  chatPage: readOrBail(FILES.chatPage, "ChatPage.tsx"),
  composer: readOrBail(FILES.composer, "chat-composer.tsx"),
  service: readOrBail(FILES.service, "whatsapp-chat.ts"),
  workspace: readOrBail(FILES.workspace, "chat-workspace.tsx"),
}

// Regex helpers
function re(pattern, flags = "s") {
  return new RegExp(pattern, flags)
}
function has(src, p, flags) {
  return new RegExp(p, flags ?? "s").test(src)
}
function findAll(src, p, flags) {
  return Array.from(src.matchAll(new RegExp(p, flags ?? "gs")))
}

// =========================================================================
// AUDIT 1 — MAX_LEN === 4096 in composer
// =========================================================================
{
  const ok = has(SRC.composer, `const MAX_LEN = 4096`)
  const actual = findAll(SRC.composer, `const MAX_LEN = (\\d+)`)
  check(
    "#17 + checklist — Composer MAX_LEN === 4096 (matches Meta limit)",
    ok,
    `actual match=${actual[0]?.[1] ?? "not found"}`
  )
}

// =========================================================================
// AUDIT 2 — sendInFlightRef sync guard pattern (exact three stages:
//   const sendInFlightRef = React.useRef<boolean>(false)
//   if (sendInFlightRef.current === true) return false
//   sendInFlightRef.current = true; setSending(true)
//   finally { sendInFlightRef.current = false; setSending(false) }
// =========================================================================
{
  const declare = has(SRC.chatPage, `sendInFlightRef\\s*=\\s*React\\.useRef<boolean>\\(false\\)`)
  const guard = has(SRC.chatPage, `if\\s*\\(sendInFlightRef\\.current\\s*===\\s*true\\)\\s*\\{?\\s*return false`)
  const setTrue = has(SRC.chatPage, `sendInFlightRef\\.current\\s*=\\s*true`)
  const finTrue = has(SRC.chatPage, `setSending\\(true\\)`)
  const finReset = has(SRC.chatPage, `sendInFlightRef\\.current\\s*=\\s*false`)
  const finResetSending = has(
    SRC.chatPage,
    `sendInFlightRef\\.current\\s*=\\s*false[\\s\\S]{0,120}setSending\\(false\\)`
  )
  const ok = declare && guard && setTrue && finTrue && finReset && finResetSending
  check(
    "#14 checklist — Double-submit hard guard (sendInFlightRef 4-stage pattern: declare + guard + set true + finally reset",
    ok,
    `declare=${declare} guard=${guard} setTrue=${setTrue} finResetRef=${finReset} finResetSending=${finResetSending}`
  )
}

// =========================================================================
// AUDIT 3 — onSendText signature Promise<boolean> in composer
// =========================================================================
{
  const ok = has(
    SRC.composer,
    `onSendText:\\s*\\(text:\\s*string,\\s*attach\\?:\\s*WhatsAppConversationMedia\\[\\]\\)\\s*=>\\s*Promise<boolean>\\s*\\|\\s*boolean`
  )
  check(
    "Composer signature — onSendText typed Promise<boolean> \\| boolean",
    ok,
    ok ? "ok" : "signature not found"
  )
}

// =========================================================================
// AUDIT 4 — sendNow async + conditional clear only on accepted===true
// =========================================================================
{
  const asyncSend = has(SRC.composer, `async\\s+function\\s+sendNow\\s*\\(\\)`)
  const awaitSend = has(SRC.composer, `await\\s+onSendText\\(`)
  const acceptedBind = has(SRC.composer, `const accepted\\s*=\\s*await\\s+onSendText\\(`)
  const condClear = has(
    SRC.composer,
    `if\\s*\\(accepted\\s*===\\s*true\\)\\s*\\{\\s*setText\\(\\s*["']["']\\s*\\)`
  )
  const ok = asyncSend && awaitSend && acceptedBind && condClear
  check(
    "#3 + #4 checklist — sendNow async + accepted===true ONLY clears textarea",
    ok,
    `asyncFn=${asyncSend} awaitOnSend=${awaitSend} acceptedVar=${acceptedBind} if_accepted_true_clears=${condClear}`
  )
}

// =========================================================================
// AUDIT 5 — CUSTOMER_WRITE_BANNER gone / TEMPLATE_WRITE_BANNER only
//   (free-text block removed, only template+upload banner remains)
//   + no banner early-return inside handleSendText
// =========================================================================
{
  const customerBanner = has(SRC.chatPage, `CUSTOMER_WRITE_BANNER`)
  const templateBanner = has(SRC.chatPage, `TEMPLATE_WRITE_BANNER`)
  const alias = has(SRC.chatPage, `READ_ONLY_BANNER = TEMPLATE_WRITE_BANNER`)
  // Use bounded 2500-char window from start of handleSendText declaration
  // to avoid false-positive match into handleSendTemplateNow which appears
  // AFTER handleSendText in the same source file and DOES contain the banner guard.
  const sendTextStartIdx = SRC.chatPage.indexOf(`const handleSendText = React.useCallback(`)
  const sendTextEarlyWindow = sendTextStartIdx >= 0
    ? SRC.chatPage.slice(sendTextStartIdx, sendTextStartIdx + 2500)
    : ""
  const bannerGuardPatternRe =
    /if\s*\(\s*READ_ONLY_BANNER\s*\)[\s\S]{0,200}toast\([\s\S]{0,100}READ_ONLY_BANNER\.title/
  const bannerGuardInSendTextBody = bannerGuardPatternRe.test(sendTextEarlyWindow)
  const ok = !customerBanner && templateBanner && alias && !bannerGuardInSendTextBody
  check(
    "Banner #1 checklist — CUSTOMER_WRITE_BANNER removed for free-text; TEMPLATE_WRITE_BANNER alias READ_ONLY_BANNER scoped to template send only",
    ok,
    `customerBanner_exists=${customerBanner} templateBanner_exists=${templateBanner} alias=${alias} bannerGuardPatternInsideSendTextBody=${bannerGuardInSendTextBody}`
  )
}

// =========================================================================
// AUDIT 6 — pendingSendIntentRef + reuse UUID pattern (unknown network → same conv + same text + same preview + hasDefinitiveBackendResponse=false → reuse UUID)
// =========================================================================
{
  const declare = has(SRC.chatPage, `pendingSendIntentRef`)
  const priorMatch = has(
    SRC.chatPage,
    `prior\\.conversationId\\s*===\\s*targetId[\\s\\S]*?prior\\.text\\s*===\\s*trimmed[\\s\\S]*?prior\\.previewUrl\\s*===\\s*previewUrl[\\s\\S]*?prior\\.hasDefinitiveBackendResponse\\s*===\\s*false`
  )
  const reuse = has(SRC.chatPage, `clientRequestId\\s*=\\s*prior\\.clientRequestId`)
  const fresh = has(SRC.chatPage, `createChatClientRequestId\\(\\)`)
  const ok = declare && priorMatch && reuse && fresh
  check(
    "#12 + #13 checklist — pendingSendIntentRef 3-way: declare + match same-draft-unknown match → reuse; else fresh UUID",
    ok,
    `declare=${declare} priorMatch=${priorMatch} reuseU=${reuse} freshU=${fresh}`
  )
}

// =========================================================================
// AUDIT 7 — Stale conversation: targetId snapshot pre-await,
//   upsertMessagesToConv(targetId, ...) uses targetId not selectedId,
//   toast guards `isStillSelected = targetId === selectedId` for UI
// =========================================================================
{
  const snap = has(SRC.chatPage, `const targetId\\s*=\\s*currentConv\\.id`)
  const upsertUsesTarget = has(
    SRC.chatPage,
    `upsertMessagesToConv\\(\\s*targetId\\s*,[\\s\\S]*?\\)`
  )
  const convUpsertUsesTarget = has(
    SRC.chatPage,
    `upsertConversationFromMutation\\([\\s\\S]*?res\\.conversation`
  )
  const stillSel = has(
    SRC.chatPage,
    `isStillSelected\\s*=\\s*targetId\\s*===\\s*selectedId`
  )
  const guardedToast = has(SRC.chatPage, `if\\s*\\(isStillSelected\\)\\s*\\{?\\s*toast\\(`)
  const ok = snap && upsertUsesTarget && convUpsertUsesTarget && stillSel && guardedToast
  check(
    "#16 checklist — Stale conv response: targetId snapshot + cache writes by targetId + toast guarded isStillSelected",
    ok,
    `snapshot=${snap} msgUpsertTarget=${upsertUsesTarget} convUpsert=${convUpsertUsesTarget} stillSelDecl=${stillSel} toastGuarded=${guardedToast}`
  )
}

// =========================================================================
// AUDIT 8 — Upsert helper declared + send uses upsert not push for API send response
//   (pushMessagesToConv for demo/incoming unchanged)
// =========================================================================
{
  const upsertFn = has(SRC.chatPage, `function upsertMessagesToConv`)
  const upsertUsedSendSuccess = has(
    SRC.chatPage,
    `if\\s*\\(res\\.success\\)[\\s\\S]*?upsertMessagesToConv\\(\\s*targetId`
  )
  const upsertUsedSendFailedMsg = has(
    SRC.chatPage,
    `res\\.message\\s*&&\\s*res\\.message\\?\\.id[\\s\\S]*?upsertMessagesToConv\\(\\s*targetId`
  )
  const pushStillExists = has(SRC.chatPage, `pushMessagesToConv`)
  const ok = upsertFn && upsertUsedSendSuccess && upsertUsedSendFailedMsg && pushStillExists
  check(
    "#8 checklist — Upsert-by-id helper used for send success + failed message, pushMessagesToConv preserved for demo/incoming",
    ok,
    `helperDecl=${upsertFn} usedSuccess=${upsertUsedSendSuccess} usedFailedMsg=${upsertUsedSendFailedMsg} pushIntact=${pushStillExists}`
  )
}

// =========================================================================
// AUDIT 9 — Enter vs Shift+Enter: Enter triggers send, Shift+Enter does NOT trigger send
//   exact guard checks !e.shiftKey AND !e.nativeEvent.isComposing (IME guard)
// =========================================================================
{
  const enterMatch = findAll(
    SRC.composer,
    `e\\.key\\s*===\\s*["']Enter["'][\\s\\S]{0,120}!e\\.shiftKey[\\s\\S]{0,120}!e\\.nativeEvent\\.isComposing`
  )
  const preventDefault = has(SRC.composer, `e\\.preventDefault\\(\\)[\\s\\S]{0,200}sendNow\\(\\)`)
  const ok = enterMatch.length >= 1 && preventDefault
  check(
    "#15 checklist — Enter guard: !e.shiftKey && !IME → preventDefault → sendNow(). Shift+Enter newline (no send)",
    ok,
    `enterGuardMatches=${enterMatch.length} preventDefaultThenSend=${preventDefault}`
  )
}

// =========================================================================
// AUDIT 10 — sendTemplateMessage STILL returns WRITE_DISABLED_ERROR in API mode, ZERO HTTP
// =========================================================================
{
  const templateFn = findAll(SRC.service, `export async function sendTemplateMessage`)
  // Should contain two branches: !USE_BACKEND_API returns success demo; else returns WRITE_DISABLED_ERROR
  const apiBranchReturn = has(
    SRC.service,
    `return\\s*\\{\\s*success:\\s*false,\\s*error:\\s*WRITE_DISABLED_ERROR\\s*\\}`
  )
  const stillBanner = has(SRC.chatPage, `if\\s*\\(READ_ONLY_BANNER\\)[\\s\\S]*?toast\\(`)
  const ok = templateFn.length === 1 && apiBranchReturn && stillBanner
  check(
    "#2 + #19 checklist — Template send disabled: banner blocks UI; service returns WRITE_DISABLED_ERROR (ZERO HTTP in API mode)",
    ok,
    `templateFns=${templateFn.length} serviceReturnsDisabled=${apiBranchReturn} templateBannerGuard=${stillBanner}`
  )
}

// =========================================================================
// AUDIT 11 — Attachment safety (allowAttachments prop chain:
//   ChatPage → ChatWorkspace → ChatComposer. allowAttachments=!USE_BACKEND_API
// =========================================================================
{
  const chatPagePasses = findAll(
    SRC.chatPage,
    `allowAttachments=\\{!USE_BACKEND_API\\}`
  )
  const workspacePasses = has(
    SRC.workspace,
    `allowAttachments=\\{allowAttachments\\}`
  )
  const workspaceProp = has(
    SRC.workspace,
    `allowAttachments\\?:\\s*boolean`
  )
  const workspaceDefaultTrue = has(
    SRC.workspace,
    `allowAttachments\\s*=\\s*true`
  )
  const composerDisabled = has(
    SRC.composer, `allowAttachments\\?:\\s*boolean`)
  const composerDefault = has(
    SRC.composer,
    `allowAttachments\\s*=\\s*true`
  )
  const btnDisabledAttach = has(
    SRC.composer,
    `disabled=\\{disabled \\|\\| !allowAttachments\\}`
  )
  const addAttachGuard = has(
    SRC.composer, `if\\s*\\(!allowAttachments\\)\\s*return`)
  const warnPreviewBanner = has(
    SRC.composer,
    `Preview only — attachments are not sent with this message`
  )
  const runtimeGuard = has(
    SRC.chatPage,
    `USE_BACKEND_API\\s*&&\\s*hasAttach[\\s\\S]*?toast\\([\\s\\S]*?Attachments not sent`
  )
  const ok =
    chatPagePasses.length === 2 &&
    workspacePasses &&
    workspaceProp &&
    workspaceDefaultTrue &&
    composerDisabled &&
    composerDefault &&
    btnDisabledAttach &&
    addAttachGuard &&
    warnPreviewBanner &&
    runtimeGuard
  check(
    "#20 checklist — Attachment safety chain: allowAttachments prop passed through; buttons disabled in API mode; preview-only warn; runtime toast guard drops attachments + warns",
    ok,
    `chatPagePasses(x2)=${chatPagePasses.length} workspacePasses=${workspacePasses} workspaceDefaultTrue=${workspaceDefaultTrue} composerDefaultTrue=${composerDefault} btnDisabledOnAttach=${btnDisabledAttach} addAttachGuard=${addAttachGuard} previewWarn=${warnPreviewBanner} runtimeGuardToast=${runtimeGuard}`
  )
}

// =========================================================================
// AUDIT 12 — Demo mode fake delivery/read timer condition: only !USE_BACKEND_API
// =========================================================================
{
  const demoIf = has(
    SRC.chatPage,
    `if\\s*\\(\\s*!USE_BACKEND_API\\s*\\)[\\s\\S]*?setTimeout[\\s\\S]*?setTimeout`
  )
  const ok = demoIf
  check(
    "#21 checklist — Demo mode fake delivery/read timers fire only when !USE_BACKEND_API",
    ok,
    ok ? "guarded by !USE_BACKEND_API nested block" : "not found / wrong guard"
  )
}

// =========================================================================
// AUDIT 13 — httpStatus:number|null added to ChatTextSendResult interface in service
// =========================================================================
{
  const httpStatus = has(
    SRC.service,
    `httpStatus:\\s*number\\s*\\|\\s*null`
  )
  check(
    "#7 checklist — ChatTextSendResult.httpStatus field added (distinguishes HTTP error from network unknown)",
    httpStatus,
    httpStatus ? "field exists" : "field missing"
  )
}

// =========================================================================
// AUDIT 14 — Definitive backend response cleared pending intent:
//   SEND_FAILED/MISSING clears → pendingSendIntentRef.current = null
//   + business codes IDEMPOTENCY_KEY_REUSE_CONFLICT etc clears → null
// =========================================================================
{
  const sendFailedClear = has(
    SRC.chatPage,
    `SEND_FAILED[\\s\\S]*?MISSING_PROVIDER_MESSAGE_ID[\\s\\S]{0,200}pendingSendIntentRef\\.current\\s*=\\s*null`
  )
  const businessClear = has(
    SRC.chatPage,
    `IDEMPOTENCY_KEY_REUSE_CONFLICT[\\s\\S]*?INVALID_CLIENT_REQUEST_ID[\\s\\S]*?EMPTY_TEXT[\\s\\S]*?RECIPIENT_INVALID[\\s\\S]*?ORDERDESK_ACCESS_REQUIRED[\\s\\S]*?pendingSendIntentRef\\.current\\s*=\\s*null`
  )
  const featureDisabledClear = has(
    SRC.chatPage,
    `code\\s*===\\s*["']FEATURE_DISABLED["'][\\s\\S]{0,300}pendingSendIntentRef\\.current\\s*=\\s*null`
  )
  const ok = sendFailedClear && businessClear && featureDisabledClear
  check(
    "#10 + #11 + #16 — Definitive backend responses all clear pending unknown intent so retry gets fresh UUID",
    ok,
    `sendFailedClear=${sendFailedClear} businessCodesClear=${businessClear} featureDisabledClear=${featureDisabledClear}`
  )
}

// =========================================================================
// SUMMARY
// =========================================================================
const total = passCount + failCount
console.log("\n================================================================")
console.log("STEP 5C-2B-2 ARTIFACT 2 — UI Pattern Audit SUMMARY")
console.log("================================================================")
for (const r of results) {
  const mark = r.ok ? "PASS" : "FAIL"
  console.log(`  [${mark}] ${r.name}`)
  if (!r.ok || r.detail) console.log(`         → ${r.detail}`)
}
console.log(`\n  Total: ${total}   PASS=${passCount}   FAIL=${failCount}\n`)
process.exitCode = failCount > 0 ? 1 : 0

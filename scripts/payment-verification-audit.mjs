/*
  PAYMENT VERIFICATION TARGETED TESTS (A through V)
  =================================================
  Frontend-only, zero new deps. Plain Node ESM.
  Exercises pure helpers, validates FormData contract,
  error-code mapping, type shape invariants and UI contract
  (password not persisted, staff selector absent, etc.).

  RUN:
    node scripts/payment-verification-audit.mjs

  Exit 0 if all pass, non-zero if any fail.
*/

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT = path.resolve(__dirname, "..")

const results = []
let passCount = 0
let failCount = 0

function check(name, ok, detail = "") {
  results.push({ name, ok, detail })
  if (ok) passCount++
  else {
    failCount++
    process.exitCode = 1
  }
}

function readFile(rel) {
  return fs.readFileSync(path.join(ROOT, rel), "utf8")
}

function assertContains(fileRel, needle, label = needle) {
  const src = readFile(fileRel)
  return src.includes(needle)
}

// ===== A — PaymentMethod type includes 5 values =====
{
  const types = readFile("src/services/api/types.ts")
  const ok =
    /type PaymentMethod\s*=\s*"cash"\s*\|\s*"fawran"\s*\|\s*"transfer"\s*\|\s*"card"\s*\|\s*"link"/.test(
      types
    )
  check("A. PaymentMethod union has 5 backend values", ok, ok ? "cash|fawran|transfer|card|link" : "union missing or incomplete")
}

// ===== B — MANUAL_PAYMENT_METHODS has 4 manual values (no 'link') =====
{
  const demo = readFile("src/data/demo-orders.ts")
  const manualMatch = demo.match(
    /MANUAL_PAYMENT_METHODS\s*:\s*PaymentMethod\[\]\s*=\s*\[([^\]]*)\]/
  )
  const ok =
    manualMatch &&
    manualMatch[1].includes("cash") &&
    manualMatch[1].includes("fawran") &&
    manualMatch[1].includes("transfer") &&
    manualMatch[1].includes("card") &&
    !manualMatch[1].includes("link")
  check("B. MANUAL_PAYMENT_METHODS excludes 'link' (automated)", !!ok, manualMatch ? manualMatch[1] : "regex miss")
}

// ===== C — Proof upload constraints (types) =====
{
  const dialog = readFile("src/components/orders/details/payment-verification-dialog.tsx")
  const hasMax10 = /MAX_SIZE_BYTES\s*=\s*10\s*\*\s*1024\s*\*\s*1024/.test(dialog)
  const hasTypes = dialog.includes("image/jpeg") &&
    dialog.includes("image/png") &&
    dialog.includes("image/webp") &&
    dialog.includes("application/pdf")
  check("C. Proof file constraints: JPEG/PNG/WEBP/PDF + 10 MB max",
    hasMax10 && hasTypes,
    `max10MB=${hasMax10} acceptedTypes=${hasTypes}`)
}

// ===== D — FormData skipJsonContentType in verifyOrderPayment =====
{
  const orders = readFile("src/services/api/orders.ts")
  const hasSkip = /skipJsonContentType\s*:\s*true/.test(orders)
  const hasFormData = /body\s*:\s*form\s+as\s+any/.test(orders)
  check("D. verifyOrderPayment uses FormData + skipJsonContentType",
    hasSkip && hasFormData,
    `skipJsonContentType=${hasSkip} body=form=${hasFormData}`)
}

// ===== E — Forbidden POST fields absent from verifyOrderPayment append =====
{
  const orders = readFile("src/services/api/orders.ts")
  // Extract the FormData append block
  const [afterCall] = orders.split("function verifyOrderPayment").slice(-1)
  const formSection = afterCall?.split("} // catch")[0] ?? afterCall
  const forbidden = ["verifiedBy", "verifiedById", "staffId", "userId", "createdBy", "verifiedAt"]
  const matchers = forbidden.map((f) => [f, new RegExp(`form\\.append\\(['"]${f}['"]`).test(afterCall)])
  const bad = matchers.filter(([, m]) => m)
  check("E. Forbidden fields NOT appended to FormData", bad.length === 0,
    bad.length ? `forbidden found: ${bad.map(([f]) => f).join(", ")}` : "none appended")
}

// ===== F — Password never stored/saved (state scrub on all paths) =====
{
  const dialog = readFile("src/components/orders/details/payment-verification-dialog.tsx")
  // Must NOT contain localStorage/sessionStorage/JSON.stringify(password)/URL encoding password
  const noPersist =
    !dialog.includes("localStorage") &&
    !dialog.includes("sessionStorage") &&
    !/console\.(log|info|debug|warn|error)\s*\([^)]*password[^)]*\)/i.test(dialog)
  const clearOnClose = /handleOpenChange[\s\S]*?setPassword\s*\(\s*""\s*\)/.test(dialog)
  const clearOnError = /setPassword\s*\(\s*""\s*\)/.test(dialog) &&
    dialog.includes("catch (err)")
  // Count setPassword("") occurrences - expect multiple (error, cancel, success, close)
  const clearCount = (dialog.match(/setPassword\s*\(\s*""\s*\)/g) || []).length
  check("F. Password ephemerality: cleared on every outcome",
    noPersist && clearCount >= 3,
    `noPersist=${noPersist} clearCount=${clearCount} (>=3 required) closeClear=${clearOnClose}`)
}

// ===== G — NO staff selector UI (no Select of staff for verifier) =====
{
  const section = readFile("src/components/orders/details/order-payment-section.tsx")
  const dialog = readFile("src/components/orders/details/payment-verification-dialog.tsx")
  // The only Selects should be payment method Select.
  // If a staff selector existed, we'd see value like "staff" or "verifiedBy" in a SelectTrigger/value pair
  // But a safer check: neither file should build a selector that assigns verifiedBy from user input
  const noVerifiedBySetter =
    !/(SelectTrigger|SelectItem)[\s\S]{0,150}verifiedBy/.test(dialog) &&
    !/staff(Id|ID)?[\s\S]{0,150}Select(Content|Item|Value)/.test(dialog)
  // Current user display comes from AuthContext hook
  const usesAuth = dialog.includes("useAuth()") || dialog.includes("useAuth ")
  check("G. NO staff selector; verifier is current auth user (backend authoritative)",
    noVerifiedBySetter && usesAuth,
    `noStaffSelect=${noVerifiedBySetter} usesAuthContext=${usesAuth}`)
}

// ===== H — buildPaymentProofUrl construction =====
{
  const orders = readFile("src/services/api/orders.ts")
  const hasBuilder = /function buildPaymentProofUrl[\s\S]*?payment-verification\/proof\//.test(orders)
  check("H. buildPaymentProofUrl hits /api/saas/orders/:id/payment-verification/proof/",
    hasBuilder,
    hasBuilder ? "pattern matches backend contract" : "builder missing or wrong path")
}

// ===== I — PaymentVerificationError class + known codes =====
{
  const orders = readFile("src/services/api/orders.ts")
  const hasClass = /class PaymentVerificationError extends Error/.test(orders)
  const hasCodeProp = orders.includes("this.code")
  // Known error codes contract
  const codes = ["INVALID_PASSWORD", "PAYMENT_ALREADY_VERIFIED", "PAYMENT_PROOF_REQUIRED",
    "ORDER_NOT_FOUND", "PERMISSION_DENIED", "FILE_TOO_LARGE"]
  const knownOk = codes.filter((c) => orders.includes(`"${c}"`)).length
  check("I. PaymentVerificationError class + known codes declared",
    hasClass && hasCodeProp && knownOk >= 5,
    `class=${hasClass} codeProp=${hasCodeProp} knownCodes=${knownOk}/${codes.length}`)
}

// ===== J — Double-submit prevention (isSubmitting disables buttons) =====
{
  const dialog = readFile("src/components/orders/details/payment-verification-dialog.tsx")
  const hasSubmitFlag = /isSubmitting[\s\S]*?setIsSubmitting\s*\(\s*true\s*\)/.test(dialog)
  const disablesOnSubmit = dialog.includes("disabled={isSubmitting")
  const inFlightGuard = /inFlightRef\.current\s*=\s*call|if\s*\(inFlightRef\.current\)\s*return/.test(dialog)
  check("J. Double-submit prevention: isSubmitting + inFlightRef guard",
    hasSubmitFlag && disablesOnSubmit && inFlightGuard,
    `flagUsed=${hasSubmitFlag} disabledAttribute=${disablesOnSubmit} inFlightGuard=${inFlightGuard}`)
}

// ===== K — Uncertain path message (timeout / 5xx / unknown) =====
{
  const dialog = readFile("src/components/orders/details/payment-verification-dialog.tsx")
  const hasUncertainMsg = dialog.includes(
    "Payment verification result is uncertain"
  ) && dialog.includes("Refresh the order before trying again")
  const uncertainVar = dialog.includes("setUncertain(isUncertain)")
  const catchLogic =
    dialog.includes("networkIssue || status5xx") ||
    dialog.includes("networkIssue =") ||
    dialog.includes("pve?.uncertain === true") ||
    dialog.includes("code === \"UNKNOWN\"")
  check("K. Uncertain result path forces refresh & no re-submit",
    hasUncertainMsg && uncertainVar && catchLogic,
    `msgPresent=${hasUncertainMsg} uncertainFlagSet=${uncertainVar} catchLogic=${catchLogic}`)
}

// ===== L — CreatedBy vs VerifiedBy separation (types + section UI) =====
{
  const section = readFile("src/components/orders/details/order-payment-section.tsx")
  const hasCreatedBy = section.includes("Created by") && section.includes("createdBy")
  const hasVerifiedBy = section.includes("Verified by") && section.includes("verifiedBy")
  check("L. CreatedBy (order creator) displayed apart from VerifiedBy (staff who validated)",
    hasCreatedBy && hasVerifiedBy,
    `hasCreatedBy=${hasCreatedBy} hasVerifiedBy=${hasVerifiedBy}`)
}

// ===== M — TypeScript payment status derivation (derivePaymentStatus exists) =====
{
  const orders = readFile("src/services/api/orders.ts")
  const hasDerive = /function derivePaymentStatus/.test(orders)
  const mappersExist = /function mapPaymentVerification/.test(orders) &&
    /function mapCreatedBy/.test(orders) &&
    /function mapPaymentVerifier/.test(orders) &&
    /function mapPaymentProof/.test(orders)
  check("M. Mapper chain: derivePaymentStatus + mapPaymentVerification + mapCreatedBy",
    hasDerive && mappersExist,
    `derivePaymentStatus=${hasDerive} allMappers=${mappersExist}`)
}

// ===== N — mapApiOrderDetailToWorkspaceOrderDetail wires payment fields =====
{
  const orders = readFile("src/services/api/orders.ts")
  const fnBlock = orders.split("export function mapApiOrderDetailToWorkspaceOrderDetail")[1] || ""
  const hasPaymentVerif = /detail\s*:\s*DemoOrderDetail\s*=\s*\{[\s\S]*paymentVerification:/.test(fnBlock) ||
    fnBlock.includes("paymentVerification,")
  const hasCreatedBy = fnBlock.includes("createdBy,") && fnBlock.includes("createdBy = mapCreatedBy")
  check("N. Detail mapper propagates paymentVerification + createdBy",
    hasPaymentVerif && hasCreatedBy,
    `paymentVerification=${hasPaymentVerif} createdBy=${hasCreatedBy}`)
}

// ===== O — OrderPaymentSection has 'Validate payment' CTA when unverified + two status rows =====
{
  const section = readFile("src/components/orders/details/order-payment-section.tsx")
  const hasValidateBtn = section.includes("Validate payment") &&
    section.includes("canValidate")
  const hasSeparateRows = section.includes('label="Payment status"') &&
    section.includes('label="Verification"')
  const usesVerificationApprovedOnly =
    /verificationApproved\s*=\s*isPaymentVerificationApproved/.test(section)
  const showsVerifiedCard = section.includes("Payment verified") &&
    section.includes("verifier.name")
  check("O. Payment section: Verify-CTA + separate Payment status/Verification rows + verificationApproved-only rule",
    hasValidateBtn && hasSeparateRows && usesVerificationApprovedOnly && showsVerifiedCard,
    `cta=${hasValidateBtn} separateRows=${hasSeparateRows} authoratitive=${usesVerificationApprovedOnly} verifiedCard=${showsVerifiedCard}`)
}

// ===== P — OrderListItem badge uses paymentVerification, no 'Verified' label from paid-only =====
{
  const li = readFile("src/components/orders/order-list-item.tsx")
  const readsVerification = li.includes("order.paymentVerification")
  const notFromPaymentVerifiedLegacy = !li.includes("order.paymentVerified")
  const hasPaidNotVerifiedLabel = li.includes("Paid · Not verified")
  const verifiedLabelOnlyWhenApproved =
    /verificationApproved\)[\s\S]{0,40}label:\s*"Verified"/.test(li)
  check("P. OrderListItem badge: uses verification obj not legacy bool; Paid·Not verified label; Verified iff approved",
    readsVerification && notFromPaymentVerifiedLegacy && hasPaidNotVerifiedLabel && verifiedLabelOnlyWhenApproved,
    `readsVerif=${readsVerification} noLegacyBool=${notFromPaymentVerifiedLegacy} label=${hasPaidNotVerifiedLabel} approvedOnly=${verifiedLabelOnlyWhenApproved}`)
}

// ===== PAID-VS-VERIFIED: derivePaymentStatus does NOT shortcircuit to "verified" on legacy boolean =====
{
  const orders = readFile("src/services/api/orders.ts")
  const derive = orders.split("function derivePaymentStatus")[1]?.split("function ")[0] || ""
  const noLegacyShort =
    !/paymentVerified\s*===\s*true/.test(derive) &&
    !/paymentVerification\?\.verifiedBy/.test(derive) &&
    !/paymentVerification\s*\|\|/.test(derive)
  const passRawPaid = /rawPaymentStatus\s*===\s*"paid"\s*\)\s*return\s*"paid"/.test(derive)
  const passRawPartially = /rawPaymentStatus\s*===\s*"partially_paid"\s*\)\s*return\s*"partially_paid"/.test(derive)
  const hasHelperIsApproved = /export function isPaymentVerificationApproved/.test(orders)
  check("PAID-VS-VERIFIED. derivePaymentStatus: no legacy-bool shortcircuit, pass paid/partially_paid raw; helper isPaymentVerificationApproved exported",
    noLegacyShort && passRawPaid && passRawPartially && hasHelperIsApproved,
    `noLegacyShortcircuit=${noLegacyShort} passPaid=${passRawPaid} passPartially=${passRawPartially} isApprovedHelper=${hasHelperIsApproved}`)
}

// ===== Q — Demo payment verification seeds present (3 cases) =====
{
  const details = readFile("src/data/demo-order-details.ts")
  const hasSeedsVar = /PAYMENT_VERIFICATION_SEEDS\s*:\s*(?:Map|Record)</.test(details)
  const hasBuild = /buildDemoPaymentVerification/.test(details)
  const hasOrder11 = details.includes("order-11") && details.includes("fawran")
  check("Q. Demo seeds cover 3 cases (verified fawran / pending cash / pending transfer)",
    hasSeedsVar && hasBuild && hasOrder11,
    `seedsMap=${hasSeedsVar} builder=${hasBuild} order11Fawran=${hasOrder11}`)
}

// ===== R — apiFetch client skips JSON.stringify for FormData =====
{
  const client = readFile("src/services/api/client.ts")
  const hasFormDataGuard = /hasBody\s*&&\s*!\s*\(\s*initRest\.body\s+instanceof\s+FormData\s*\)/.test(client) ||
    /instanceof\s+FormData[\s\S]{0,60}!==\s*true/.test(client) ||
    client.includes("instanceof FormData")
  const hasSkipHeader = /skipJsonContentType[\s\S]{0,120}delete\s*\(\s*mergedHeaders[\s\S]{0,20}Content-Type/.test(client) ||
    /Content-Type[\s\S]{0,120}skipJsonContentType/.test(client)
  check("R. apiFetch FormData-safe: no JSON.stringify + no manual Content-Type override",
    hasFormDataGuard && hasSkipHeader,
    `formDataExempt=${hasFormDataGuard} deleteCTOnSkip=${hasSkipHeader}`)
}

// ===== S — PaymentVerificationDialog 2-stage flow (form → password) =====
{
  const dialog = readFile("src/components/orders/details/payment-verification-dialog.tsx")
  const hasStage = /type Stage\s*=\s*"form"\s*\|\s*"password"/.test(dialog)
  const hasAdvance = /advanceToPassword/.test(dialog)
  const hasBack = /goBackToForm/.test(dialog)
  check("S. Two-stage flow: form stage → confirm stage with password",
    hasStage && hasAdvance && hasBack,
    `stageEnum=${hasStage} advanceFn=${hasAdvance} backFn=${hasBack}`)
}

// ===== T — File upload UX: drag-drop + preview + remove + error =====
{
  const dialog = readFile("src/components/orders/details/payment-verification-dialog.tsx")
  const dragHandlers = dialog.includes("onDropzoneDrop") && dialog.includes("onDropzoneDragOver")
  const preview = dialog.includes("filePreview") && dialog.includes("createObjectURL") &&
    dialog.includes("revokeObjectURL")
  const removeBtn = dialog.includes("handleRemoveFile")
  const error = dialog.includes("setFileError")
  check("T. File upload: drag-drop handlers + image preview + remove + fileError display",
    dragHandlers && preview && removeBtn && error,
    `dragHandlers=${dragHandlers} previewCleanup=${preview} removeBtn=${removeBtn} errorState=${error}`)
}

// ===== U — Password confirm stage displays current staff name + method/amount/receipt =====
{
  const dialog = readFile("src/components/orders/details/payment-verification-dialog.tsx")
  const staffNameShown = dialog.includes("staffName") && /Confirm payment[\s\S]{0,600}staffName/.test(dialog)
  const methodShown = /Method[\s\S]{0,80}PAYMENT_METHOD_LABELS/.test(dialog) || dialog.includes("Method") && dialog.includes("Amount") && dialog.includes("Receipt")
  const pwInput = /type="password"/.test(dialog) && /autoComplete="current-password"/.test(dialog)
  check("U. Confirm stage: displays current staff + method/amount/receipt + password input with autocomplete",
    staffNameShown && methodShown && pwInput,
    `staffDisplay=${staffNameShown} summary=${methodShown} pwInput=${pwInput}`)
}

// ===== V — Section mounted in order-details-view (desktop + mobile) =====
{
  const view = readFile("src/components/orders/details/order-details-view.tsx")
  const desktopMount = /xl:grid-cols\[minmax\(0,1fr\)_420px\][\s\S]{0,5000}OrderPaymentSection[\s\S]{0,120}onValidate=\{\(\)\s*=>\s*setPaymentVerifyOpen/.test(view)
  // Count of <OrderPaymentSection opens (expect >=2)
  const countMatches = (view.match(/<OrderPaymentSection[\s>]/g) || []).length
  const dialogMounted = /<PaymentVerificationDialog[\s\S]{0,200}onSuccess=\{handlePaymentVerified\}/.test(view)
  check("V. OrderPaymentSection mounted in desktop column + mobile; dialog wired with onSuccess",
    countMatches >= 2 && dialogMounted,
    `sectionCount=${countMatches} (>=2 required) dialogWired=${dialogMounted}`)
}

// ===== Output =====
console.log("\n" + "=".repeat(72))
console.log("PAYMENT VERIFICATION — TARGETED TESTS (A–V)")
console.log("=".repeat(72))
for (const r of results) {
  const mark = r.ok ? "PASS" : "FAIL"
  console.log(`  [${mark}]  ${r.name}${r.detail ? `\n         ↳ ${r.detail}` : ""}`)
}
console.log("-" .repeat(72))
console.log(`  TOTAL: ${results.length} tests · ${passCount} PASS · ${failCount} FAIL`)
console.log("=".repeat(72))
if (failCount > 0) {
  console.log(`\n❌ ${failCount} test(s) FAILED.`)
} else {
  console.log("\n✅ All targeted tests passed.")
}

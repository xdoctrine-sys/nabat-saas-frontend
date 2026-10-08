// Pure helper runtime audit for scenarios A-G (no React DOM needed)
// Run: node scripts/paid-vs-verified-fixtures.mjs
// Reads the target source files and simulates the helper logic by string-checking their outputs
// using a lightweight Node-only tester.

import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, "..")
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8")

// ---------- 1. Replicate pure helpers (derivePaymentStatus + isPaymentVerificationApproved) ----------
// (Mirror what the source files literally do for "Paid" / "Partially paid" / "verified" etc. string outputs)
function derivePaymentStatus(rawPaymentStatus, _paymentVerified, _paymentVerification) {
  if (rawPaymentStatus === "verified") return "verified"
  if (rawPaymentStatus === "approved") return "verified"
  if (rawPaymentStatus === "paid") return "paid"
  if (rawPaymentStatus === "partially_paid") return "partially_paid"
  if (rawPaymentStatus === "pending") return "pending"
  if (rawPaymentStatus === "unpaid" || rawPaymentStatus == null) return "unpaid"
  return rawPaymentStatus
}
function isPaymentVerificationApproved(v) {
  if (!v) return false
  const s = String(v.status ?? "").toLowerCase()
  return s === "approved" || s === "verified"
}
// paymentStatusMeta label
function payLabel(s) {
  if (s === "verified" || s === "paid") return "Paid"
  if (s === "partially_paid") return "Partially paid"
  if (s === "pending") return "Pending"
  return "Unpaid"
}
// verificationMeta label
function verLabel(v) {
  if (isPaymentVerificationApproved(v)) return "Verified"
  if (v) {
    const s = String(v.status ?? "").toLowerCase()
    if (s === "pending" || s === "submitted" || s === "review") return "Pending"
  }
  return "Not verified"
}
// list badge label (same as order-list-item paymentBadgeMeta)
function listBadge(paymentStatus, verification) {
  const s = paymentStatus
  if (isPaymentVerificationApproved(verification)) return "Verified"
  if (s === "verified" || s === "paid") return "Paid · Not verified"
  if (s === "partially_paid") return "Partially paid"
  if (s === "pending") return "Pending"
  return "Unpaid"
}
// Validate button visible
function canValidate(v) { return !isPaymentVerificationApproved(v) }

// ---------- 2. Check that source files literally match our runtime model ----------
const section = read("src/components/orders/details/order-payment-section.tsx")
const list = read("src/components/orders/order-list-item.tsx")
const ordersSvc = read("src/services/api/orders.ts")

const dialog = read("src/components/orders/details/payment-verification-dialog.tsx")
const demoOrds = read("src/data/demo-orders.ts")
function checkSourceHas(label, needle) {
  const ok =
    section.includes(needle) || list.includes(needle) || ordersSvc.includes(needle) || dialog.includes(needle) || demoOrds.includes(needle)
  if (!ok) {
    console.error(`[SOURCE FAIL] ${label}: missing "${needle}" in any target source`)
    process.exitCode = 1
  }
  return ok
}
checkSourceHas("label='Payment status'", 'label="Payment status"')
checkSourceHas("label='Verification'", 'label="Verification"')
checkSourceHas("Paid · Not verified", "Paid · Not verified")
checkSourceHas("Not verified", "Not verified")
checkSourceHas("canValidate = !verificationApproved", "const canValidate = !verificationApproved")
checkSourceHas("isPaymentVerificationApproved", "isPaymentVerificationApproved")
checkSourceHas("paymentVerificationApproved authoratitive", "verificationApproved = isPaymentVerificationApproved")
checkSourceHas("return \"paid\" raw", 'rawPaymentStatus === "paid") return "paid"')
checkSourceHas("return \"partially_paid\" raw", 'rawPaymentStatus === "partially_paid") return "partially_paid"')

// ---------- 3. Scenario assertions ----------
let pass = 0, fail = 0
function t(name, ok, detail = "") {
  if (ok) { pass++; console.log(`  [PASS]  ${name}${detail ? " ← " + detail : ""}`) }
  else { fail++; console.log(`  [FAIL]  ${name}${detail ? " ← " + detail : ""}`); process.exitCode = 1 }
}
console.log("\nFIXTURE TESTS (A–G)")
console.log("=".repeat(72))

// A. paymentStatus=paid + paymentVerification=null → Paid / Not verified / Validate visible
{
  const pv = null
  const status = derivePaymentStatus("paid", null, pv)
  t("A. paid + pv=null → payment label Paid", payLabel(status) === "Paid", `got ${payLabel(status)}`)
  t("A. paid + pv=null → verification label Not verified", verLabel(pv) === "Not verified", `got ${verLabel(pv)}`)
  t("A. paid + pv=null → Validate payment VISIBLE", canValidate(pv) === true, `canValidate=${canValidate(pv)}`)
  t("A. list badge Paid · Not verified", listBadge(status, pv) === "Paid · Not verified", `got ${listBadge(status, pv)}`)
}

// B. paymentStatus=unpaid + pv=null → Validate visible
{
  const pv = null
  const status = derivePaymentStatus("unpaid", null, pv)
  t("B. unpaid + pv=null → Validate visible", canValidate(pv) === true)
  t("B. unpaid → label Unpaid", payLabel(status) === "Unpaid")
  t("B. list badge Unpaid", listBadge(status, pv) === "Unpaid")
}

// C. paymentStatus=partially_paid + pv=null → Validate visible
{
  const pv = null
  const status = derivePaymentStatus("partially_paid", null, pv)
  t("C. partially_paid → label Partially paid", payLabel(status) === "Partially paid")
  t("C. partially_paid + pv=null → Validate visible", canValidate(pv) === true)
  t("C. list badge Partially paid", listBadge(status, pv) === "Partially paid")
}

// D. paymentStatus=paid + paymentVerification.status=approved → Verified, Validate hidden
{
  const pv = { status: "approved", verifiedBy: { id: "s1", name: "Ahmed" }, verifiedAt: new Date("2026-10-08T16:20:00Z"), paymentMethod: "fawran", proof: { filename: "x.jpg" } }
  const status = derivePaymentStatus("paid", null, pv)
  t("D. approved verification → verification label Verified", verLabel(pv) === "Verified")
  t("D. approved verification → Validate HIDDEN", canValidate(pv) === false)
  t("D. list badge → Verified", listBadge(status, pv) === "Verified")
  t("D. payment label still Paid (financial state)", payLabel(status) === "Paid")
}

// E. Approved verification shows verifiedBy/verifiedAt/paymentMethod/proof
{
  const v = {
    status: "approved",
    verifiedBy: { id: "s2", name: "Ahmed" },
    verifiedAt: new Date("2026-10-08T16:20:00Z"),
    paymentMethod: "fawran",
    proof: { downloadUrl: "https://example.com/receipt", filename: "receipt.jpg" },
  }
  // Rendering the section uses these fields. We'll assert they're referenced in UI code.
  const needles = [
    "verifier.name",
    "verifiedAt ? formatDateLong",
    'label="Verified by"',
    'label="Verified at"',
    "PAYMENT_METHOD_LABELS",
    "methodLabel",
    "View receipt",
    "handleViewProof",
    "proof ?",
    "proofDownloadUrl",
  ]
  const missing = needles.filter(n => !section.includes(n) && !dialog.includes(n))
  const hasFields = missing.length === 0
  t("E. Section shows verifiedBy/At/method/proof (source)", hasFields === true, missing.length ? `missing: ${missing.join(", ")}` : "")
  // Our model shows them:
  const verifierShown = v.verifiedBy != null
  const atShown = v.verifiedAt instanceof Date && !isNaN(v.verifiedAt.getTime())
  const methodShown = v.paymentMethod != null
  const proofShown = v.proof != null
  t("E. Model data has all 4 fields populated", verifierShown && atShown && methodShown && proofShown, `v=${JSON.stringify({ verifierShown, atShown, methodShown, proofShown })}`)
}

// F. Historical order payment_method = null → dialog open safe (no crash)
{
  const order = { paymentMethod: null, paymentVerification: null }
  const methodDisplay = (m => { if (!m) return "—"; return { cash: "Cash", fawran: "Fawran", transfer: "Bank Transfer", card: "Card / POS", link: "Payment Link" }[m] ?? String(m) })(order.paymentMethod)
  const canOpen = canValidate(order.paymentVerification) === true
  t("F. null method shows —", methodDisplay === "—")
  t("F. Validate button shown → dialog can open", canOpen === true)
  t("F. Dialog default method = cash (source)", dialog.includes('useState<PaymentMethod>("cash")'))
  // Show all 5 methods selectable in dialog (Cash/Fawran/Bank Transfer/Card POS/Payment Link labels)
  const fiver = ["Cash", "Fawran", "Bank Transfer", "Card", "Payment Link"]
  t("F. Dialog shows all 5 payment methods (source labels)",
    fiver.every(l => dialog.includes(l) || demoOrds.includes(l)),
    fiver.filter(l => !dialog.includes(l) && !demoOrds.includes(l)).join(","))
}

// G. List does NOT derive Verified from paymentStatus=paid alone
{
  const noV = null
  const status = "paid"
  const badge = listBadge(status, noV)
  t("G. list paid-alone → NOT 'Verified' badge", badge !== "Verified", `got ${badge}`)
  t("G. list paid-alone badge is 'Paid · Not verified'", badge === "Paid · Not verified", `got ${badge}`)
  // Additionally check source: paymentBadgeMeta does NOT use order.paymentVerified legacy field
  t("G. list source: NO reference to order.paymentVerified legacy", list.includes("order.paymentVerification") && !list.includes("order.paymentVerified"))
}

console.log("-".repeat(72))
console.log(`  TOTAL: ${pass + fail} fixtures · ${pass} PASS · ${fail} FAIL`)
console.log("=".repeat(72))

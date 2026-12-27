// server.ts
import express from "express";
import path2 from "node:path";
import fs2 from "node:fs";
import { fileURLToPath as fileURLToPath2 } from "node:url";

// server/store.ts
import crypto2 from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// server/money.ts
function toNum(value) {
  if (value === null || value === void 0 || value === "") return 0;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}
function roundMoney(value) {
  const n = toNum(value);
  const sign = n < 0 ? -1 : 1;
  const absRounded = Math.floor(Math.abs(n) * 100 + 0.5 + 1e-12) / 100;
  return sign * absRounded;
}
function roundTo(value, decimals) {
  const n = toNum(value);
  const sign = n < 0 ? -1 : 1;
  const factor = Math.pow(10, decimals);
  return sign * Math.floor(Math.abs(n) * factor + 0.5 + 1e-12) / factor;
}
function addDaysISO(baseIso, offsetDays) {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
}
function formatMoney(n) {
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function formatMoneyInt(n) {
  return n.toLocaleString("en-US", { maximumFractionDigits: 0 });
}
function formatSigned(n, decimals = 2) {
  const sign = n >= 0 ? "+" : "";
  return `${sign}${n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`;
}

// server/security.ts
import crypto from "node:crypto";
var PBKDF2_ITERATIONS = 1e5;
var TOKEN_TTL_SECONDS = (Number(process.env.ACCESS_TOKEN_EXPIRE_MINUTES) || 60 * 12) * 60;
var EPHEMERAL_SECRET = crypto.randomBytes(32).toString("hex");
function getSecretKey() {
  return process.env.SECRET_KEY || EPHEMERAL_SECRET;
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const dk = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 32, "sha256");
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${salt}$${dk.toString("hex")}`;
}
function verifyPassword(plainPassword, hashedPassword) {
  try {
    const parts = hashedPassword.split("$");
    if (parts.length !== 4 || parts[0] !== "pbkdf2_sha256") return false;
    const iterations = Number(parts[1]);
    const salt = parts[2];
    const storedHex = parts[3];
    const dk = crypto.pbkdf2Sync(plainPassword, salt, iterations, 32, "sha256");
    const a = Buffer.from(dk.toString("hex"), "hex");
    const b = Buffer.from(storedHex, "hex");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}
function base64urlEncode(input) {
  return Buffer.from(input).toString("base64").replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function base64urlDecode(input) {
  const padded = input + "=".repeat((4 - input.length % 4) % 4);
  return Buffer.from(padded.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
}
function createAccessToken(data) {
  const header = base64urlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64urlEncode(
    JSON.stringify({
      sub: data.sub,
      role: data.role,
      email: data.email,
      exp: Math.floor(Date.now() / 1e3) + TOKEN_TTL_SECONDS
    })
  );
  const signature = base64urlEncode(
    crypto.createHmac("sha256", getSecretKey()).update(`${header}.${payload}`).digest()
  );
  return `${header}.${payload}.${signature}`;
}
function decodeAccessToken(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, payload, sig] = parts;
    const expected = base64urlEncode(
      crypto.createHmac("sha256", getSecretKey()).update(`${header}.${payload}`).digest()
    );
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const decoded = JSON.parse(base64urlDecode(payload));
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1e3)) return null;
    return decoded;
  } catch {
    return null;
  }
}
var ROLE_PERMISSIONS = {
  administrator: /* @__PURE__ */ new Set(["*"]),
  treasury_manager: /* @__PURE__ */ new Set([
    "read",
    "investigate",
    "optimize",
    "simulate",
    "submit_approval",
    "approve_low",
    "export_reports",
    "reset_demo"
  ]),
  treasury_analyst: /* @__PURE__ */ new Set([
    "read",
    "investigate",
    "optimize",
    "simulate",
    "submit_approval",
    "export_reports"
  ]),
  approver: /* @__PURE__ */ new Set(["read", "approve", "reject", "export_reports"]),
  viewer: /* @__PURE__ */ new Set(["read", "export_reports"])
};
function hasPermission(role, permission) {
  const perms = ROLE_PERMISSIONS[role.toLowerCase()];
  if (!perms) return false;
  return perms.has("*") || perms.has(permission);
}

// server/store.ts
var __dirname = path.dirname(fileURLToPath(import.meta.url));
var POLICIES_PATH = path.resolve(__dirname, "..", "data", "policies", "internal_treasury_policies.json");
var BASE_DATE = process.env.DEMO_BASE_DATE || "2026-04-01";
var DEMO_SEED = Number(process.env.DEMO_SEED) || 20260401;
var BASE_FX_PER_USD = {
  USD: 1,
  SGD: 1.35,
  GBP: 0.79,
  EUR: 0.92,
  INR: 83.5,
  AED: 3.6725
};
var FX_FORWARD_HEDGE_RATES_ANNUAL = {
  USD: { pair: "USD/USD", annual_rate: 0, annual_bps: 0 },
  SGD: { pair: "USD/SGD", annual_rate: 45e-4, annual_bps: 45 },
  GBP: { pair: "USD/GBP", annual_rate: 65e-4, annual_bps: 65 },
  EUR: { pair: "USD/EUR", annual_rate: 55e-4, annual_bps: 55 },
  INR: { pair: "USD/INR", annual_rate: 0.0225, annual_bps: 225 },
  AED: { pair: "USD/AED", annual_rate: 15e-4, annual_bps: 15 }
};
function makeRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = state + 1831565813 >>> 0;
    let t = Math.imul(state ^ state >>> 15, 1 | state);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function newId(prefix = "id") {
  return `${prefix}_${crypto2.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}
function mapPolicyEntry(p, isGuardrail) {
  return {
    id: newId(isGuardrail ? "regp" : "pol"),
    code: String(p.code),
    name: String(p.name),
    category: String(p.category),
    rule_key: String(p.rule_key),
    threshold_value: Number(p.threshold_value ?? 0),
    threshold_unit: String(p.threshold_unit ?? "USD"),
    approval_level: String(p.approval_level ?? "treasury_manager"),
    summary: String(p.summary ?? ""),
    policy_text: String(p.policy_text ?? ""),
    version: String(p.version ?? "1.0"),
    effective_date: String(p.effective_date ?? "2026-01-01"),
    authority: p.authority ? String(p.authority) : void 0,
    citation: p.citation ? String(p.citation) : void 0,
    jurisdiction: p.jurisdiction ? String(p.jurisdiction) : void 0,
    is_internal_policy: !isGuardrail,
    is_regulatory_guardrail: isGuardrail,
    is_synthetic: true
  };
}
function loadPoliciesFromDisk() {
  const candidates = [
    POLICIES_PATH,
    path.resolve(process.cwd(), "data", "policies", "internal_treasury_policies.json")
  ];
  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate)) continue;
      const parsed = JSON.parse(fs.readFileSync(candidate, "utf8"));
      if (Array.isArray(parsed)) {
        return { internal: parsed.map((p) => mapPolicyEntry(p, false)), guardrails: [] };
      }
      return {
        internal: (parsed.internal_policies || []).map((p) => mapPolicyEntry(p, false)),
        guardrails: (parsed.regulatory_guardrails || []).map((p) => mapPolicyEntry(p, true))
      };
    } catch {
    }
  }
  return { internal: [], guardrails: [] };
}
function buildSeedStore(isReset) {
  const nowIso = (/* @__PURE__ */ new Date()).toISOString();
  const org = {
    id: newId("org"),
    name: "Aurelia Global Holdings",
    code: "AURELIA_GLOBAL",
    base_currency: "USD",
    description: "Fictional multinational enterprise group operating its central treasury hub at Aurelia Treasury IFSC (GIFT City GRCTC) (synthetic data only).",
    treasury_hub_name: "Aurelia Treasury IFSC (GIFT City GRCTC)",
    ibu_header_account: "GIFT-IBU-HDR-USD-0001",
    ibu_currencies: ["USD", "SGD", "GBP", "EUR", "AED"],
    grctc_framework: "IFSCA GRCTC Framework (April 2025)",
    snrr_account_ref: "IN-SNRR-ONSHORE-0091",
    is_synthetic: true
  };
  const demoUserDefs = [
    ["admin@trezora.demo", "Arjun Mehta", "administrator", "Group Treasury Administrator", "demo1234"],
    ["manager@trezora.demo", "Priya Nair", "treasury_manager", "Global Treasury Manager", "demo1234"],
    ["analyst@trezora.demo", "David Chen", "treasury_analyst", "Senior Liquidity Analyst", "demo1234"],
    ["approver@trezora.demo", "Elena Rostova", "approver", "VP Treasury & CFO Delegate", "demo1234"],
    ["viewer@trezora.demo", "Liam Brooks", "viewer", "Internal Audit Observer", "demo1234"]
  ];
  const users = demoUserDefs.map(([email, full_name, role, title, pwd]) => ({
    id: newId("usr"),
    organization_id: org.id,
    email,
    full_name,
    role,
    title,
    password_hash: hashPassword(pwd),
    is_active: true
  }));
  const dataSources = [
    {
      id: newId("ds"),
      name: "SyntheticEntityProvider",
      source_type: "entities",
      provider_class: "server.store.SyntheticEntityProvider",
      is_synthetic: true,
      freshness: "synthetic_fixture",
      provenance: "Static deterministic group hierarchy (6 entities, 6 currencies)",
      status: "active"
    },
    {
      id: newId("ds"),
      name: "SyntheticAccountBalanceProvider",
      source_type: "balances",
      provider_class: "server.store.SyntheticAccountBalanceProvider",
      is_synthetic: true,
      freshness: "synthetic_fixture",
      provenance: "Deterministic opening bank balances totaling USD 26.0M",
      status: "active"
    },
    {
      id: newId("ds"),
      name: "SyntheticCashFlowProvider",
      source_type: "cash_flow",
      provider_class: "server.store.SyntheticCashFlowProvider",
      is_synthetic: true,
      freshness: "synthetic_fixture",
      provenance: "Seeded 12-month history + 90-day schedule (USD 23.0M 30d obligations)",
      status: "active"
    },
    {
      id: newId("ds"),
      name: "SyntheticFXProvider",
      source_type: "fx",
      provider_class: "server.store.SyntheticFXProvider",
      is_synthetic: true,
      freshness: "synthetic_fixture",
      provenance: "Illustrative synthetic FX spot rates (NOT live market quotes)",
      status: "active"
    },
    {
      id: newId("ds"),
      name: "SyntheticFundingProvider",
      source_type: "funding",
      provider_class: "server.store.SyntheticFundingProvider",
      is_synthetic: true,
      freshness: "synthetic_fixture",
      provenance: "Illustrative intercompany pools and external bank facility",
      status: "active"
    },
    {
      id: newId("ds"),
      name: "SyntheticPolicyProvider",
      source_type: "policy",
      provider_class: "server.store.SyntheticPolicyProvider",
      is_synthetic: true,
      freshness: "synthetic_fixture",
      provenance: "Internal corporate policy JSON fixtures (NOT external regulation)",
      status: "active"
    }
  ];
  const entities = [
    {
      id: newId("ent"),
      organization_id: org.id,
      code: "US",
      name: "Trezora US Holdings Corp.",
      country_code: "US",
      functional_currency: "USD",
      entity_type: "subsidiary",
      min_cash_reserve_usd: 1e6,
      borrowing_limit_usd: 5e6,
      is_synthetic: true
    },
    {
      id: newId("ent"),
      organization_id: org.id,
      code: "SG",
      name: "Trezora APAC Pte. Ltd.",
      country_code: "SG",
      functional_currency: "SGD",
      entity_type: "regional_treasury_center",
      min_cash_reserve_usd: 15e5,
      borrowing_limit_usd: 35e5,
      is_synthetic: true
    },
    {
      id: newId("ent"),
      organization_id: org.id,
      code: "UK",
      name: "Trezora UK Limited",
      country_code: "GB",
      functional_currency: "GBP",
      entity_type: "subsidiary",
      min_cash_reserve_usd: 1e6,
      borrowing_limit_usd: 3e6,
      is_synthetic: true
    },
    {
      id: newId("ent"),
      organization_id: org.id,
      code: "EU",
      name: "Trezora Europe GmbH",
      country_code: "DE",
      functional_currency: "EUR",
      entity_type: "subsidiary",
      min_cash_reserve_usd: 75e4,
      borrowing_limit_usd: 25e5,
      is_synthetic: true
    },
    {
      id: newId("ent"),
      organization_id: org.id,
      code: "IN",
      name: "Trezora GIFT IFSC Pvt. Ltd.",
      country_code: "IN",
      functional_currency: "INR",
      entity_type: "treasury_subsidiary",
      min_cash_reserve_usd: 5e5,
      borrowing_limit_usd: 2e6,
      is_synthetic: true
    },
    {
      id: newId("ent"),
      organization_id: org.id,
      code: "AE",
      name: "Trezora MENA FZ-LLC",
      country_code: "AE",
      functional_currency: "AED",
      entity_type: "subsidiary",
      min_cash_reserve_usd: 4e5,
      borrowing_limit_usd: 15e5,
      is_synthetic: true
    }
  ];
  const entByCode = new Map(entities.map((e) => [e.code, e]));
  const accountDefs = [
    ["US", "US-DEMO-00101", "US Operating Checking (USD)", "First Atlantic Commercial Bank (Demo)", "USD", "operating", 4e6],
    ["US", "US-DEMO-00102", "US Liquidity Reserve (USD)", "First Atlantic Commercial Bank (Demo)", "USD", "reserve", 1e6],
    ["SG", "SG-DEMO-00201", "APAC Operating Account (SGD)", "Meridian Asia Bank (Demo)", "SGD", "operating", 5e6],
    ["SG", "SG-DEMO-00202", "APAC Treasury Surplus Pool (USD)", "Meridian Asia Bank (Demo)", "USD", "treasury", 25e5],
    ["UK", "UK-DEMO-00301", "UK Operating Account (GBP)", "Thames Corporate Bank (Demo)", "GBP", "operating", 4e6],
    ["UK", "UK-DEMO-00302", "UK Treasury USD Account (USD)", "Thames Corporate Bank (Demo)", "USD", "treasury", 2e6],
    ["EU", "EU-DEMO-00401", "Europe Main Operating (EUR)", "Nordic Union Bank (Demo)", "EUR", "operating", 35e5],
    ["IN", "IN-DEMO-00501", "GIFT IFSC Operating (INR)", "Bharat Global Bank (Demo)", "INR", "operating", 22e5],
    ["AE", "AE-DEMO-00601", "MENA Operating Account (AED)", "Gulf Enterprise Bank (Demo)", "AED", "operating", 18e5]
  ];
  const accounts = accountDefs.map(([entityCode, num, name, bank, ccy, type, balUsd]) => {
    const ent = entByCode.get(entityCode);
    const rate = BASE_FX_PER_USD[ccy];
    return {
      id: newId("acc"),
      entity_id: ent.id,
      entity_code: entityCode,
      entity_name: ent.name,
      account_number: num,
      account_name: name,
      bank_name: bank,
      currency: ccy,
      account_type: type,
      balance_local: roundMoney(balUsd * rate),
      balance_usd: roundMoney(balUsd),
      fx_rate_to_usd: rate,
      as_of_date: BASE_DATE,
      is_active: true,
      is_synthetic: true
    };
  });
  const rng = makeRng(DEMO_SEED);
  const profiles = [
    ["US", "US-DEMO-00101", "USD", 165e4, 155e4, "NorthStar Retail", "Apex Logistics"],
    ["SG", "SG-DEMO-00201", "SGD", 12e5, 88e4, "Pacific Tech Corp", "Straits Manufacturing"],
    ["UK", "UK-DEMO-00301", "GBP", 98e4, 74e4, "Crown Commerce", "Albion Freight"],
    ["EU", "EU-DEMO-00401", "EUR", 78e4, 69e4, "Rhein Industrie", "EuroComponents GmbH"],
    ["IN", "IN-DEMO-00501", "INR", 54e4, 48e4, "Horizon IT Services", "Deccan Cloud Pvt"],
    ["AE", "AE-DEMO-00601", "AED", 42e4, 38e4, "Crescent Trading", "Oasis Energy Supply"]
  ];
  const randRange = (min, max) => min + (max - min) * rng();
  const randInt = (min, max) => Math.floor(randRange(min, max + 1));
  const transactions = [];
  for (let m = 12; m >= 1; m--) {
    const baseOffset = -m * 30;
    for (const [entityCode, accNum, ccy, baseIn, baseOut, cust, supp] of profiles) {
      const ent = entByCode.get(entityCode);
      const rate = BASE_FX_PER_USD[ccy];
      const inUsd = roundMoney(baseIn * randRange(0.88, 1.16));
      transactions.push({
        id: newId("txn"),
        entity_id: ent.id,
        entity_code: entityCode,
        account_number: accNum,
        txn_date: addDaysISO(BASE_DATE, baseOffset + randInt(1, 7)),
        category: "customer_receipt",
        description: `Monthly enterprise collections - ${cust}`,
        amount_usd: inUsd,
        amount_local: roundMoney(inUsd * rate),
        currency: ccy,
        counterparty: cust,
        direction: "inflow",
        is_synthetic: true
      });
      const supUsd = roundMoney(baseOut * 0.58 * randRange(0.9, 1.12));
      transactions.push({
        id: newId("txn"),
        entity_id: ent.id,
        entity_code: entityCode,
        account_number: accNum,
        txn_date: addDaysISO(BASE_DATE, baseOffset + randInt(8, 14)),
        category: "supplier_payment",
        description: `Vendor settlement - ${supp}`,
        amount_usd: -supUsd,
        amount_local: -roundMoney(supUsd * rate),
        currency: ccy,
        counterparty: supp,
        direction: "outflow",
        is_synthetic: true
      });
      const payUsd = roundMoney(baseOut * 0.28 * randRange(0.97, 1.03));
      transactions.push({
        id: newId("txn"),
        entity_id: ent.id,
        entity_code: entityCode,
        account_number: accNum,
        txn_date: addDaysISO(BASE_DATE, baseOffset + randInt(18, 22)),
        category: "payroll",
        description: `${entityCode} subsidiary payroll run`,
        amount_usd: -payUsd,
        amount_local: -roundMoney(payUsd * rate),
        currency: ccy,
        counterparty: `${entityCode} Payroll Services`,
        direction: "outflow",
        is_synthetic: true
      });
      const taxUsd = roundMoney(baseOut * 0.14 * randRange(0.85, 1.15));
      transactions.push({
        id: newId("txn"),
        entity_id: ent.id,
        entity_code: entityCode,
        account_number: accNum,
        txn_date: addDaysISO(BASE_DATE, baseOffset + randInt(23, 27)),
        category: "tax",
        description: `Periodic corporate tax & statutory remittance (${entityCode})`,
        amount_usd: -taxUsd,
        amount_local: -roundMoney(taxUsd * rate),
        currency: ccy,
        counterparty: `${entityCode} Tax Authority (Synthetic)`,
        direction: "outflow",
        is_synthetic: true
      });
    }
  }
  const cf = (entityCode, accNum, ccy, offset, category, description, amtUsd, counterparty, status = "scheduled", confidence = 1) => {
    const ent = entByCode.get(entityCode);
    const rate = BASE_FX_PER_USD[ccy];
    return {
      id: newId("cf"),
      entity_id: ent.id,
      entity_code: entityCode,
      account_number: accNum,
      flow_date: addDaysISO(BASE_DATE, offset),
      day_offset: offset,
      category,
      description,
      amount_usd: amtUsd,
      amount_local: roundMoney(amtUsd * rate),
      currency: ccy,
      status,
      counterparty,
      confidence,
      is_synthetic: true
    };
  };
  const cashFlows = [
    // US Subsidiary
    cf("US", "US-DEMO-00101", "USD", 1, "customer_receipt", "Enterprise customer receipt (Q2 retainer)", 5e5, "NorthStar Retail Group"),
    cf("US", "US-DEMO-00101", "USD", 3, "supplier_payment", "Major tier-1 supplier batch settlement", -4e6, "Apex Global Logistics"),
    cf("US", "US-DEMO-00101", "USD", 5, "payroll", "US bi-weekly corporate payroll run", -1e6, "ADP Demo Payroll"),
    cf("US", "US-DEMO-00101", "USD", 7, "debt_repayment", "Quarterly term-loan principal & coupon repayment", -3e6, "Continental Syndicate Bank (Demo)"),
    cf("US", "US-DEMO-00101", "USD", 35, "customer_receipt", "Projected customer receivables batch", 38e5, "NorthStar Retail Group", "projected", 0.9),
    cf("US", "US-DEMO-00101", "USD", 45, "supplier_payment", "Projected supplier settlement", -19e5, "Apex Global Logistics", "projected", 0.9),
    cf("US", "US-DEMO-00101", "USD", 60, "payroll", "Projected monthly payroll", -1e6, "ADP Demo Payroll", "projected", 0.95),
    cf("US", "US-DEMO-00101", "USD", 68, "customer_receipt", "Projected US enterprise billing", 26e5, "Veridian Health Systems", "projected", 0.85),
    cf("US", "US-DEMO-00101", "USD", 80, "tax", "Projected quarterly estimated tax", -85e4, "IRS Demo Remittance", "projected", 0.95),
    // SG
    cf("SG", "SG-DEMO-00201", "SGD", 12, "supplier_payment", "APAC regional logistics & cloud infrastructure", -2e6, "Straits Manufacturing"),
    cf("SG", "SG-DEMO-00201", "SGD", 22, "payroll", "APAC payroll & contractor disbursements", -15e5, "SG Payroll Services"),
    cf("SG", "SG-DEMO-00201", "SGD", 18, "customer_receipt", "APAC enterprise SaaS renewals", 14e5, "Pacific Tech Corp"),
    cf("SG", "SG-DEMO-00201", "SGD", 45, "customer_receipt", "Projected APAC receipts", 18e5, "Pacific Tech Corp", "projected", 0.9),
    cf("SG", "SG-DEMO-00201", "SGD", 58, "supplier_payment", "Projected APAC vendor cycle", -11e5, "Straits Manufacturing", "projected", 0.9),
    // UK
    cf("UK", "UK-DEMO-00301", "GBP", 14, "supplier_payment", "UK supply chain & fulfillment settlement", -18e5, "Albion Freight Ltd"),
    cf("UK", "UK-DEMO-00301", "GBP", 24, "tax", "UK VAT & payroll remittance", -12e5, "HMRC Demo Remittance"),
    cf("UK", "UK-DEMO-00301", "GBP", 16, "customer_receipt", "UK enterprise collections", 11e5, "Crown Commerce plc"),
    cf("UK", "UK-DEMO-00301", "GBP", 50, "customer_receipt", "Projected UK collections", 15e5, "Crown Commerce plc", "projected", 0.88),
    cf("UK", "UK-DEMO-00301", "GBP", 62, "supplier_payment", "Projected UK operating payments", -9e5, "Albion Freight Ltd", "projected", 0.88),
    // EU
    cf("EU", "EU-DEMO-00401", "EUR", 10, "customer_receipt", "EU enterprise customer collections", 15e5, "Rhein Industrie AG"),
    cf("EU", "EU-DEMO-00401", "EUR", 15, "supplier_payment", "Continental parts & manufacturing invoice", -2e6, "EuroComponents GmbH"),
    cf("EU", "EU-DEMO-00401", "EUR", 25, "payroll", "Germany & EU payroll disbursement", -15e5, "EU Payroll Hub"),
    cf("EU", "EU-DEMO-00401", "EUR", 48, "customer_receipt", "Projected EU receivables", 17e5, "Rhein Industrie AG", "projected", 0.88),
    cf("EU", "EU-DEMO-00401", "EUR", 65, "supplier_payment", "Projected EU vendor run", -12e5, "EuroComponents GmbH", "projected", 0.88),
    // IN
    cf("IN", "IN-DEMO-00501", "INR", 11, "customer_receipt", "India & export billing settlement", 14e5, "Horizon IT Services"),
    cf("IN", "IN-DEMO-00501", "INR", 16, "supplier_payment", "Data center & engineering vendor settlement", -18e5, "Deccan Cloud Pvt Ltd"),
    cf("IN", "IN-DEMO-00501", "INR", 26, "payroll", "India engineering payroll", -1e6, "IN Payroll Services"),
    cf("IN", "IN-DEMO-00501", "INR", 52, "customer_receipt", "Projected India collections", 13e5, "Horizon IT Services", "projected", 0.85),
    cf("IN", "IN-DEMO-00501", "INR", 70, "tax", "Projected TDS / GST remittance", -7e5, "IN Tax Authority (Synthetic)", "projected", 0.9),
    // AE
    cf("AE", "AE-DEMO-00601", "AED", 12, "customer_receipt", "MENA regional distributor receipts", 11e5, "Crescent Trading LLC"),
    cf("AE", "AE-DEMO-00601", "AED", 18, "supplier_payment", "Regional operations & vendor invoice", -12e5, "Oasis Energy Supply"),
    cf("AE", "AE-DEMO-00601", "AED", 28, "intercompany", "Scheduled shared-services settlement", -1e6, "Trezora APAC Pte. Ltd."),
    cf("AE", "AE-DEMO-00601", "AED", 55, "customer_receipt", "Projected MENA receipts", 12e5, "Crescent Trading LLC", "projected", 0.85),
    cf("AE", "AE-DEMO-00601", "AED", 75, "supplier_payment", "Projected MENA vendor costs", -65e4, "Oasis Energy Supply", "projected", 0.85)
  ];
  const fxQuotes = [];
  for (const [quoteCcy, rate] of Object.entries(BASE_FX_PER_USD)) {
    if (quoteCcy === "USD") continue;
    fxQuotes.push({
      id: newId("fxq"),
      base_currency: "USD",
      quote_currency: quoteCcy,
      rate,
      as_of_date: BASE_DATE,
      is_synthetic: true,
      freshness: "illustrative_synthetic",
      notes: "Illustrative synthetic reference rate \u2014 NOT a live market quote"
    });
    fxQuotes.push({
      id: newId("fxq"),
      base_currency: quoteCcy,
      quote_currency: "USD",
      rate: Number((1 / rate).toFixed(6)),
      as_of_date: BASE_DATE,
      is_synthetic: true,
      freshness: "illustrative_synthetic",
      notes: "Illustrative synthetic inverse rate \u2014 NOT a live market quote"
    });
  }
  const fxExposures = [
    {
      id: newId("fxe"),
      entity_id: entByCode.get("US").id,
      entity_code: "US",
      exposure_name: "US\u2013SG Funding / Trade USD\u2192SGD Exposure",
      exposure_currency: "USD",
      reporting_currency: "SGD",
      amount: 35e5,
      exposure_type: "intercompany",
      maturity_date: addDaysISO(BASE_DATE, 30),
      hedge_ratio: 0,
      is_synthetic: true
    },
    {
      id: newId("fxe"),
      entity_id: entByCode.get("SG").id,
      entity_code: "SG",
      exposure_name: "APAC SGD Net Operating Balance",
      exposure_currency: "SGD",
      reporting_currency: "USD",
      amount: 675e4,
      exposure_type: "net_position",
      maturity_date: addDaysISO(BASE_DATE, 90),
      hedge_ratio: 0.2,
      is_synthetic: true
    },
    {
      id: newId("fxe"),
      entity_id: entByCode.get("UK").id,
      entity_code: "UK",
      exposure_name: "UK GBP Operating & Supplier Exposure",
      exposure_currency: "GBP",
      reporting_currency: "USD",
      amount: 316e4,
      exposure_type: "net_position",
      maturity_date: addDaysISO(BASE_DATE, 60),
      hedge_ratio: 0.25,
      is_synthetic: true
    },
    {
      id: newId("fxe"),
      entity_id: entByCode.get("EU").id,
      entity_code: "EU",
      exposure_name: "EU EUR Net Receivables & Operating",
      exposure_currency: "EUR",
      reporting_currency: "USD",
      amount: 322e4,
      exposure_type: "net_position",
      maturity_date: addDaysISO(BASE_DATE, 45),
      hedge_ratio: 0.15,
      is_synthetic: true
    },
    {
      id: newId("fxe"),
      entity_id: entByCode.get("IN").id,
      entity_code: "IN",
      exposure_name: "India GIFT IFSC INR Exposure",
      exposure_currency: "INR",
      reporting_currency: "USD",
      amount: 1837e5,
      exposure_type: "net_position",
      maturity_date: addDaysISO(BASE_DATE, 60),
      hedge_ratio: 0.1,
      is_synthetic: true
    },
    {
      id: newId("fxe"),
      entity_id: entByCode.get("AE").id,
      entity_code: "AE",
      exposure_name: "MENA AED Regional Balance Exposure",
      exposure_currency: "AED",
      reporting_currency: "USD",
      amount: 6610500,
      exposure_type: "net_position",
      maturity_date: addDaysISO(BASE_DATE, 60),
      hedge_ratio: 0,
      is_synthetic: true
    }
  ];
  const fundingSources = [
    {
      id: newId("fsrc"),
      code: "IC_SG",
      provider_entity_code: "SG",
      name: "Singapore Entity Intercompany Pool",
      source_type: "intercompany",
      currency: "USD",
      max_available_usd: 2e6,
      annual_interest_rate: 0.03,
      variable_fee_rate: 15e-4,
      fixed_fee_usd: 0,
      max_duration_days: 90,
      priority_rank: 1,
      policy_notes: "Subject to POL-IC-001 (max USD 2.0M IC lender cap) & REG-GRCTC-001 (inter-IBU USD sweep via GIFT-IFSC FCSS).",
      settlement_rail: "GIFT-IFSC FCSS (ISO 20022 STP, ~6 sec settlement)",
      settlement_rail_code: "GIFT_IFSC_FCSS",
      settlement_speed: "~6 sec (ISO 20022 STP)",
      debit_ibu_account: "GIFT-IBU-SG-USD-0202",
      credit_ibu_account: "GIFT-IBU-US-USD-0101",
      funding_currency: "SGD",
      fx_pair: FX_FORWARD_HEDGE_RATES_ANNUAL.SGD.pair,
      fx_hedge_annual_rate: FX_FORWARD_HEDGE_RATES_ANNUAL.SGD.annual_rate,
      fx_hedge_annual_bps: FX_FORWARD_HEDGE_RATES_ANNUAL.SGD.annual_bps,
      is_active: true,
      is_synthetic: true
    },
    {
      id: newId("fsrc"),
      code: "IC_UK",
      provider_entity_code: "UK",
      name: "UK Entity Intercompany Pool",
      source_type: "intercompany",
      currency: "USD",
      max_available_usd: 2e6,
      annual_interest_rate: 0.04,
      variable_fee_rate: 25e-4,
      fixed_fee_usd: 0,
      max_duration_days: 90,
      priority_rank: 2,
      policy_notes: "Subject to POL-IC-001 (max USD 2.0M IC lender cap) & REG-GRCTC-001 (inter-IBU USD sweep via GIFT-IFSC FCSS).",
      settlement_rail: "GIFT-IFSC FCSS (ISO 20022 STP, ~6 sec settlement)",
      settlement_rail_code: "GIFT_IFSC_FCSS",
      settlement_speed: "~6 sec (ISO 20022 STP)",
      debit_ibu_account: "GIFT-IBU-UK-USD-0302",
      credit_ibu_account: "GIFT-IBU-US-USD-0101",
      funding_currency: "GBP",
      fx_pair: FX_FORWARD_HEDGE_RATES_ANNUAL.GBP.pair,
      fx_hedge_annual_rate: FX_FORWARD_HEDGE_RATES_ANNUAL.GBP.annual_rate,
      fx_hedge_annual_bps: FX_FORWARD_HEDGE_RATES_ANNUAL.GBP.annual_bps,
      is_active: true,
      is_synthetic: true
    },
    {
      id: newId("fsrc"),
      code: "EXT_BANK",
      provider_entity_code: null,
      name: "External Bank Revolving Credit Facility",
      source_type: "external_bank",
      currency: "USD",
      max_available_usd: 5e6,
      annual_interest_rate: 0.07,
      variable_fee_rate: 5e-4,
      fixed_fee_usd: 0,
      max_duration_days: 180,
      priority_rank: 3,
      policy_notes: "Subject to POL-FND-003 & POL-LMT-006: last-resort funding after internal pools. Includes 0.05% drawdown fee.",
      settlement_rail: "SWIFT T+1/T+2 (Correspondent Wire)",
      settlement_rail_code: "SWIFT_CORRESPONDENT",
      settlement_speed: "T+1 / T+2 business days",
      debit_ibu_account: "EXT-BANK-RCF-USD-0901",
      credit_ibu_account: "GIFT-IBU-US-USD-0101",
      funding_currency: "USD",
      fx_pair: null,
      fx_hedge_annual_rate: FX_FORWARD_HEDGE_RATES_ANNUAL.USD.annual_rate,
      fx_hedge_annual_bps: FX_FORWARD_HEDGE_RATES_ANNUAL.USD.annual_bps,
      is_active: true,
      is_synthetic: true
    }
  ];
  const loadedPolicies = loadPoliciesFromDisk();
  const policies = loadedPolicies.internal;
  const regulatoryGuardrails = loadedPolicies.guardrails;
  const regulatoryDocs = [
    {
      id: newId("reg"),
      jurisdiction: "GIFT IFSC (India)",
      title: "IFSCA Foreign Exchange & Treasury Center Framework (Placeholder Slot)",
      authority: "International Financial Services Centres Authority (Future Integration)",
      doc_status: "placeholder_not_ingested",
      summary: "Architectural slot reserved for future ingestion of verified authoritative IFSCA circulars. Active rules in demo are labeled synthetic demonstration guardrails.",
      is_authoritative: false
    },
    {
      id: newId("reg"),
      jurisdiction: "India",
      title: "RBI Overseas Investment & FEMA Guidelines (Placeholder Slot)",
      authority: "Reserve Bank of India (Future Integration)",
      doc_status: "placeholder_not_ingested",
      summary: "Architectural slot reserved for future authoritative regulatory document feeds. Prototype compliance checks evaluate synthetic corporate policies and GIFT City demonstration guardrails only.",
      is_authoritative: false
    }
  ];
  const usId = entByCode.get("US").id;
  const inId = entByCode.get("IN").id;
  const financialEvents = [
    {
      id: newId("evt"),
      entity_id: inId,
      event_type: "snrr_sweep_deadline",
      severity: "warning",
      priority: "high",
      title: "SNRR 30-Working-Day Sweep Deadline",
      description: "INR 18.5M (~$220K eq.) non-administrative business receipt sitting in the onshore SNRR account at Working Day 26 of 30 (4 working days remaining to remit into IBU USD account per IFSCA June 2026 circular).",
      amount_usd: 221556.89,
      event_date: addDaysISO(BASE_DATE, 4),
      metadata: {
        policy_code: "REG-SNRR-003",
        citation: "IFSCA SNRR Circular dated 19 June 2026",
        amount_inr: 185e5,
        amount_usd_approx: 22e4,
        working_day_elapsed: 26,
        working_day_limit: 30,
        working_days_remaining: 4,
        receipt_type: "non_administrative_business_receipt",
        source_account: "IN-SNRR-ONSHORE-0091",
        target_account: "GIFT-IBU-HDR-USD-0001",
        settlement_rail: "GIFT-IFSC FCSS (ISO 20022 STP, ~6 sec settlement)"
      },
      created_at: nowIso
    },
    {
      id: newId("evt"),
      entity_id: usId,
      event_type: "reserve_breach",
      severity: "warning",
      title: "US Subsidiary Reserve Breach Projected (Day 5)",
      description: "Scheduled US payroll (-USD 1.0M) drops projected closing balance to USD 0.5M, breaching the USD 1.0M minimum reserve policy by USD 0.5M.",
      amount_usd: -5e5,
      event_date: addDaysISO(BASE_DATE, 5),
      created_at: nowIso
    },
    {
      id: newId("evt"),
      entity_id: usId,
      event_type: "liquidity_shortage",
      severity: "critical",
      title: "US Cumulative Liquidity Deficit Projected (Day 7)",
      description: "Debt repayment (-USD 3.0M) pushes projected US balance to -USD 2.5M. Total funding required to restore USD 1.0M minimum reserve is USD 3.5M.",
      amount_usd: -35e5,
      event_date: addDaysISO(BASE_DATE, 7),
      created_at: nowIso
    },
    {
      id: newId("evt"),
      entity_id: usId,
      event_type: "fx_alert",
      severity: "info",
      title: "USD/SGD Exposure Under Watch (USD 3.5M)",
      description: "Illustrative synthetic FX spot rate is 1 USD = 1.35 SGD. Run FX stress testing to inspect SGD valuation impact under adverse volatility.",
      amount_usd: 35e5,
      event_date: BASE_DATE,
      created_at: nowIso
    }
  ];
  const usEntity = entByCode.get("US");
  const euEntity = entByCode.get("EU");
  const seedInvId = "inv_seed_us_20260401";
  const seedUsPlanId = "fp_seed_us_3500k";
  const seedEuPlanId = "fp_seed_eu_1250k";
  const seededUsFundingPlan = {
    id: seedUsPlanId,
    investigation_id: seedInvId,
    entity_id: usEntity.id,
    entity_code: "US",
    plan_name: "US Liquidity Deficit \u2014 Hedged IC Pool ($2.0M SG + $1.5M UK + 30d Swap)",
    required_amount_usd: 35e5,
    allocated_amount_usd: 35e5,
    duration_days: 30,
    total_cost_usd: 18154.12,
    alternative_cost_usd: 21886.99,
    savings_usd: 3732.87,
    solver_status: "OPTIMAL",
    feasibility_status: "feasible",
    assumptions_json: {
      day_count: "ACT/365",
      rounding: "ROUND_HALF_UP",
      fx_hedge_included: true,
      fx_hedge_cost_usd: 1541.1,
      unhedged_cost_usd: 16613.02,
      hedged_all_in_cost_usd: 18154.12,
      external_bank_cost_usd: 21886.99
    },
    constraints_json: [
      "POL-IC-001: Per-lender IC cap $2.0M enforced (IC_SG capped at $2.0M)",
      "REG-FEMA-002: Onshore IN INR balance excluded from offshore USD deficit",
      "POL-FX-005: 100% 30-day FX forward/swap hedge locked (USD/SGD 45 bps, USD/GBP 65 bps)"
    ],
    explanation: "Optimal compliant plan draws $2.0M from IC_SG and $1.5M from IC_UK via GIFT-IFSC FCSS (~6s ISO 20022 STP) with 100% 30-day FX forward hedging, saving $3,732.87 (17.1%) versus the 7.00% external USD bank facility.",
    verification_passed: true,
    allocations: [
      {
        funding_source_id: fundingSources[0].id,
        source_code: "IC_SG",
        source_name: "Singapore Entity Intercompany Pool",
        source_type: "intercompany",
        allocated_amount_usd: 2e6,
        annual_interest_rate: 0.03,
        variable_fee_rate: 15e-4,
        fixed_fee_usd: 0,
        interest_cost_usd: 4931.51,
        variable_fee_cost_usd: 3e3,
        total_cost_usd: 8671.24,
        settlement_rail: fundingSources[0].settlement_rail,
        settlement_rail_code: fundingSources[0].settlement_rail_code,
        settlement_speed: fundingSources[0].settlement_speed,
        debit_ibu_account: fundingSources[0].debit_ibu_account,
        credit_ibu_account: fundingSources[0].credit_ibu_account
      },
      {
        funding_source_id: fundingSources[1].id,
        source_code: "IC_UK",
        source_name: "UK Entity Intercompany Pool",
        source_type: "intercompany",
        allocated_amount_usd: 15e5,
        annual_interest_rate: 0.04,
        variable_fee_rate: 25e-4,
        fixed_fee_usd: 0,
        interest_cost_usd: 4931.51,
        variable_fee_cost_usd: 3750,
        total_cost_usd: 9482.88,
        settlement_rail: fundingSources[1].settlement_rail,
        settlement_rail_code: fundingSources[1].settlement_rail_code,
        settlement_speed: fundingSources[1].settlement_speed,
        debit_ibu_account: fundingSources[1].debit_ibu_account,
        credit_ibu_account: fundingSources[1].credit_ibu_account
      }
    ],
    created_at: "2026-04-01T08:42:00.000Z"
  };
  const seededEuFundingPlan = {
    id: seedEuPlanId,
    investigation_id: null,
    entity_id: euEntity.id,
    entity_code: "EU",
    plan_name: "EU Subsidiary Quarterly EUR/USD Forward Rollover",
    required_amount_usd: 125e4,
    allocated_amount_usd: 125e4,
    duration_days: 90,
    total_cost_usd: 14315.07,
    alternative_cost_usd: 16980,
    savings_usd: 2664.93,
    solver_status: "OPTIMAL",
    feasibility_status: "feasible",
    assumptions_json: {
      day_count: "ACT/365",
      rounding: "ROUND_HALF_UP",
      fx_pair: "USD/EUR",
      fx_hedge_annual_bps: 55
    },
    constraints_json: [
      "POL-FX-005: Quarterly EUR/USD forward hedge roll within counterparty limit",
      "POL-APR-004: Approved by VP Treasury (Approver role >$1.0M threshold)"
    ],
    explanation: "Rolls $1.25M EUR/USD working-capital hedge leg via GIFT-IFSC IBU header pool at 55 bps annualized forward points, locking Q2 payables rate.",
    verification_passed: true,
    allocations: [
      {
        funding_source_id: fundingSources[1].id,
        source_code: "IC_UK",
        source_name: "UK Entity Intercompany Pool",
        source_type: "intercompany",
        allocated_amount_usd: 125e4,
        annual_interest_rate: 0.04,
        variable_fee_rate: 1e-3,
        fixed_fee_usd: 0,
        interest_cost_usd: 12328.77,
        variable_fee_cost_usd: 1250,
        total_cost_usd: 14315.07,
        settlement_rail: "GIFT-IFSC FCSS (ISO 20022 STP, ~6 sec settlement)",
        settlement_rail_code: "GIFT_IFSC_FCSS",
        settlement_speed: "~6 sec (ISO 20022 STP)",
        debit_ibu_account: "GIFT-IBU-UK-EUR-0304",
        credit_ibu_account: "GIFT-IBU-EU-EUR-0401"
      }
    ],
    created_at: "2026-03-31T14:20:00.000Z"
  };
  const seededIntervention = {
    intercepted: true,
    status: "RE_PLANNED",
    badge: "POL-IC-001 & REG-FEMA-002 Intercepted",
    blocked_rules: [
      {
        policy_code: "POL-IC-001",
        policy_name: "Single-Lender Intercompany Exposure Cap",
        status: "BLOCKED",
        reason: "Draft v1 allocated $2.5M from IC_SG, exceeding the $2.0M per-lender cap by $500K.",
        citation: "Internal Treasury Policy POL-IC-001"
      },
      {
        policy_code: "REG-FEMA-002",
        policy_name: "Onshore India FEMA Capital Outflow Restriction",
        status: "BLOCKED",
        reason: "Blocked candidate INR 183.7M ($2.2M) onshore IN pool from funding offshore US deficit.",
        citation: "FEMA / IFSCA GRCTC Framework"
      }
    ],
    attempt_blocked: 1,
    attempt_resolved: 2,
    replan_reason: "Compliance Agent blocked v1 ($2.5M IC_SG breach + IN FEMA restriction). Optimization Agent re-planned v2 with $2.0M IC_SG + $1.5M IC_UK + 100% 30d FX forward hedge.",
    before_plan: {
      version: "v1",
      ic_sg_usd: 25e5,
      ic_uk_usd: 1e6,
      ic_in_inr_candidate_usd: 22e5,
      fx_hedge_status: "UNHEDGED",
      fx_hedge_cost_usd: 0,
      compliance_status: "BLOCKED",
      violations: ["POL-IC-001: IC_SG $2.5M > $2.0M cap", "REG-FEMA-002: IN onshore INR restricted"]
    },
    after_plan: {
      version: "v2",
      ic_sg_usd: 2e6,
      ic_uk_usd: 15e5,
      ext_bank_usd: 0,
      ic_in_inr_candidate_usd: 0,
      fx_hedge_status: "100% HEDGED (30d Forward)",
      fx_hedge_cost_usd: 1541.1,
      hedged_all_in_cost_usd: 18154.12,
      net_savings_vs_bank_usd: 3732.87,
      compliance_status: "PASS"
    }
  };
  const seededAgentRuns = [
    {
      id: newId("ar"),
      investigation_id: seedInvId,
      agent_name: "Treasury Manager Orchestrator",
      status: "completed",
      attempt: 1,
      reasoning_summary: "Scoped US 30-day liquidity breach and dispatched 8 specialist deterministic agents.",
      structured_output: { target_entity: "US", horizon_days: 30, workflow: "policy_gated_replan" },
      evidence_refs: ["ORG:AURELIA_GLOBAL", "ENT:US"],
      error_message: null,
      started_at: "2026-04-01T08:40:01.000Z",
      completed_at: "2026-04-01T08:40:01.180Z",
      tool_logs: []
    },
    {
      id: newId("ar"),
      investigation_id: seedInvId,
      agent_name: "Cash Flow Forecasting Agent",
      status: "completed",
      attempt: 1,
      reasoning_summary: "Mapped $8.0M scheduled outflows (Day 3 -$4.0M supplier, Day 5 -$1.0M payroll, Day 7 -$3.0M debt).",
      structured_output: { opening_usd: 5e6, outflows_7d_usd: -8e6, inflows_7d_usd: 5e5 },
      evidence_refs: ["CF:US:D1-D7"],
      error_message: null,
      started_at: "2026-04-01T08:40:01.200Z",
      completed_at: "2026-04-01T08:40:01.410Z",
      tool_logs: []
    },
    {
      id: newId("ar"),
      investigation_id: seedInvId,
      agent_name: "Liquidity Risk Agent",
      status: "completed",
      attempt: 1,
      reasoning_summary: "Detected Day 5 reserve breach ($0.5M vs $1.0M floor) and Day 7 -$2.5M trough ($3.5M funding gap).",
      structured_output: { first_breach_day: 5, min_balance_usd: -25e5, required_funding_usd: 35e5 },
      evidence_refs: ["EVT:US:RESERVE_BREACH", "EVT:US:SHORTAGE"],
      error_message: null,
      started_at: "2026-04-01T08:40:01.430Z",
      completed_at: "2026-04-01T08:40:01.640Z",
      tool_logs: []
    },
    {
      id: newId("ar"),
      investigation_id: seedInvId,
      agent_name: "FX Risk Agent",
      status: "completed",
      attempt: 1,
      reasoning_summary: "Priced 30d FX forward swaps (USD/SGD 45 bps, USD/GBP 65 bps); total hedge cost $1,541.10.",
      structured_output: { sgd_swap_cost_usd: 739.73, gbp_swap_cost_usd: 801.37, total_hedge_usd: 1541.1 },
      evidence_refs: ["FX:USD/SGD:1.35", "FX:USD/GBP:0.79"],
      error_message: null,
      started_at: "2026-04-01T08:40:01.660Z",
      completed_at: "2026-04-01T08:40:01.890Z",
      tool_logs: []
    },
    {
      id: newId("ar"),
      investigation_id: seedInvId,
      agent_name: "Funding Discovery Agent",
      status: "completed",
      attempt: 1,
      reasoning_summary: "Cataloged IC_SG ($2.0M cap), IC_UK ($2.0M cap), and EXT_BANK ($5.0M @ 7.00%); flagged IN as FEMA-gated.",
      structured_output: { eligible_sources: ["IC_SG", "IC_UK", "EXT_BANK"], blocked_sources: ["IN_ONSHORE_INR"] },
      evidence_refs: ["FSRC:IC_SG", "FSRC:IC_UK", "FSRC:EXT_BANK"],
      error_message: null,
      started_at: "2026-04-01T08:40:01.910Z",
      completed_at: "2026-04-01T08:40:02.120Z",
      tool_logs: []
    },
    {
      id: newId("ar"),
      investigation_id: seedInvId,
      agent_name: "Optimization Agent",
      status: "completed",
      attempt: 2,
      reasoning_summary: "Re-planned compliant v2: $2.0M IC_SG + $1.5M IC_UK + 100% 30d FX hedge ($18,154.12 all-in vs $21,886.99 bank).",
      structured_output: { version: "v2", ic_sg_usd: 2e6, ic_uk_usd: 15e5, all_in_cost_usd: 18154.12 },
      evidence_refs: ["PLAN:fp_seed_us_3500k"],
      error_message: null,
      started_at: "2026-04-01T08:40:02.150Z",
      completed_at: "2026-04-01T08:40:02.620Z",
      tool_logs: []
    },
    {
      id: newId("ar"),
      investigation_id: seedInvId,
      agent_name: "Compliance & Policy Agent",
      status: "completed",
      attempt: 2,
      reasoning_summary: "Blocked v1 (POL-IC-001 $2.5M SG cap + REG-FEMA-002 INR), then passed v2 with SNRR Day 26/30 warning.",
      structured_output: { v1_status: "BLOCKED", v2_status: "PASS_WITH_WARNING", snrr_day: "26/30" },
      evidence_refs: ["POL-IC-001", "REG-FEMA-002", "REG-SNRR-003"],
      error_message: null,
      started_at: "2026-04-01T08:40:02.650Z",
      completed_at: "2026-04-01T08:40:02.980Z",
      tool_logs: []
    },
    {
      id: newId("ar"),
      investigation_id: seedInvId,
      agent_name: "Independent Verification Agent",
      status: "completed",
      attempt: 1,
      reasoning_summary: "Recalculated all 7 deterministic checks (ACT/365, caps, sum, fees, swaps, savings, reserve floor): 7/7 PASS.",
      structured_output: { verified: true, checks_passed: 7, checks_total: 7 },
      evidence_refs: ["VERIFY:ACT365:ROUND_HALF_UP"],
      error_message: null,
      started_at: "2026-04-01T08:40:03.000Z",
      completed_at: "2026-04-01T08:40:03.240Z",
      tool_logs: []
    },
    {
      id: newId("ar"),
      investigation_id: seedInvId,
      agent_name: "Reporting & Approval Agent",
      status: "completed",
      attempt: 1,
      reasoning_summary: "Packaged executive brief and routed $3.50M plan to Approver queue (POL-APR-004 >$1.0M gate).",
      structured_output: { approval_status: "pending", required_role: "approver", savings_usd: 3732.87 },
      evidence_refs: ["APR:apr_seed_us_pending"],
      error_message: null,
      started_at: "2026-04-01T08:40:03.260Z",
      completed_at: "2026-04-01T08:40:03.490Z",
      tool_logs: []
    }
  ];
  const seededInvestigation = {
    id: seedInvId,
    title: "US Subsidiary Liquidity Shortfall \u2014 Hedged IC Plan",
    user_query: "Why is the US subsidiary facing a liquidity shortfall and what is the optimal hedged funding plan?",
    entity_code: "US",
    status: "completed",
    execution_mode: "deterministic_baseline",
    llm_model: null,
    plan_json: { steps: seededAgentRuns.map((r) => r.agent_name) },
    summary: "US breaches its $1.0M reserve on Day 5 and bottoms at -$2.5M on Day 7 ($3.5M gap). Compliance blocked draft v1 (POL-IC-001 SG cap & REG-FEMA-002 INR), auto-replanning to $2.0M IC_SG + $1.5M IC_UK + 100% 30d FX forward hedge ($18,154.12 all-in, saving $3,732.87 / 17.1% vs bank).",
    recommendation_json: {
      optimization: {
        required_amount_usd: 35e5,
        allocated_amount_usd: 35e5,
        total_cost_usd: 16613.02,
        hedged_total_cost_usd: 18154.12,
        hedged_all_in_cost_usd: 18154.12,
        alternative_cost_usd: 21886.99,
        savings_usd: 5273.97,
        hedged_savings_usd: 3732.87,
        hedged_savings_pct: 17.06,
        fx_hedge_cost_usd: 1541.1,
        allocations: seededUsFundingPlan.allocations
      },
      verification: {
        verified: true,
        checks_passed: 7,
        checks_total: 7
      },
      policy_intervention: seededIntervention
    },
    verification_status: "PASS",
    compliance_status: "PASS",
    retry_count: 1,
    triggered_by: "manager@trezora.demo",
    started_at: "2026-04-01T08:40:01.000Z",
    completed_at: "2026-04-01T08:40:03.490Z",
    agent_runs: seededAgentRuns
  };
  const approvals = [
    {
      id: "apr_seed_us_pending",
      investigation_id: seedInvId,
      funding_plan_id: seedUsPlanId,
      entity_id: usEntity.id,
      entity_code: "US",
      title: "US Liquidity Deficit \u2014 Hedged IC Pool ($2.0M SG + $1.5M UK + 30d Swap)",
      proposed_action: "Execute inter-IBU sweep of $2.0M from IC_SG and $1.5M from IC_UK via GIFT-IFSC FCSS (~6s ISO 20022 STP) with 100% locked 30-day FX forward swaps.",
      financial_rationale: "Restores US reserve above $1.0M floor through Day 30. All-in hedged cost is $18,154.12 vs $21,886.99 external USD bank facility (saves $3,732.87 / 17.1%).",
      estimated_cost_usd: 18154.12,
      required_funding_usd: 35e5,
      risk_assessment: "Low \u2014 100% FX forward hedged, POL-IC-001 & REG-FEMA-002 compliant, 7/7 deterministic checks passed.",
      compliance_status: "warning",
      verification_status: "verified",
      required_approval_level: "approver",
      status: "pending",
      allocation_summary_json: seededUsFundingPlan.allocations,
      evidence_json: {
        policy_checks: [
          { policy_code: "POL-IC-001", status: "PASS" },
          { policy_code: "REG-GRCTC-001", status: "PASS" },
          { policy_code: "REG-FEMA-002", status: "PASS" },
          { policy_code: "REG-SNRR-003", status: "WARN" },
          { policy_code: "POL-FX-005", status: "PASS" },
          { policy_code: "POL-APR-004", status: "PENDING_APPROVER" }
        ]
      },
      requested_by: "manager@trezora.demo",
      reviewed_by: null,
      reviewer_comments: null,
      requested_at: "2026-04-01T08:45:00.000Z",
      decided_at: null
    },
    {
      id: "apr_seed_eu_approved",
      investigation_id: null,
      funding_plan_id: seedEuPlanId,
      entity_id: euEntity.id,
      entity_code: "EU",
      title: "EU Subsidiary Quarterly EUR/USD Forward Rollover",
      proposed_action: "Roll $1.25M quarterly EUR/USD forward hedge via GIFT-IFSC IBU header pool to lock Q2 continental payables rate.",
      financial_rationale: "Locks 55 bps annualized forward swap points across 90 days ($14,315.07 all-in), saving $2,664.93 vs unhedged spot bank desk quote.",
      estimated_cost_usd: 14315.07,
      required_funding_usd: 125e4,
      risk_assessment: "Low \u2014 Approved quarterly Treasury hedge rollover within EU counterparty limit.",
      compliance_status: "pass",
      verification_status: "verified",
      required_approval_level: "approver",
      status: "approved",
      allocation_summary_json: seededEuFundingPlan.allocations,
      evidence_json: {
        policy_checks: [
          { policy_code: "REG-GRCTC-001", status: "PASS" },
          { policy_code: "POL-FX-005", status: "PASS" },
          { policy_code: "POL-APR-004", status: "PASS" }
        ]
      },
      requested_by: "manager@trezora.demo",
      reviewed_by: "approver@trezora.demo",
      reviewer_comments: "Verified 55 bps forward points and Q2 payables coverage. Approved for FCSS preview.",
      requested_at: "2026-03-31T14:22:00.000Z",
      decided_at: "2026-03-31T15:05:00.000Z"
    }
  ];
  const auditLogs = [
    {
      id: "aud_seed_12",
      actor: "manager@trezora.demo",
      actor_role: "treasury_manager",
      event_type: "approval_submitted",
      resource_type: "approval",
      resource_id: "apr_seed_us_pending",
      investigation_id: seedInvId,
      previous_state: null,
      new_state: { status: "pending", required_funding_usd: 35e5, required_role: "approver" },
      details: "Priya Nair submitted US Hedged IC Pool Plan ($3.50M) pending Approver sign-off (POL-APR-004 >$1M gate).",
      calculation_snapshot: { required_funding_usd: 35e5, hedged_all_in_cost_usd: 18154.12 },
      created_at: "2026-04-01T08:45:00.000Z"
    },
    {
      id: "aud_seed_11",
      actor: "verifier_engine",
      actor_role: "system",
      event_type: "verifier_passed",
      resource_type: "funding_plan",
      resource_id: seedUsPlanId,
      investigation_id: seedInvId,
      previous_state: null,
      new_state: { checks_passed: 7, checks_total: 7, status: "PASS" },
      details: "Independent deterministic verifier confirmed sum, caps, 30d FX swaps, savings, and reserve restoration (7/7 PASS).",
      calculation_snapshot: { day_count: "ACT/365", rounding: "ROUND_HALF_UP" },
      created_at: "2026-04-01T08:42:30.000Z"
    },
    {
      id: "aud_seed_10",
      actor: "optimizer_engine",
      actor_role: "system",
      event_type: "funding_optimization_run",
      resource_type: "funding_plan",
      resource_id: seedUsPlanId,
      investigation_id: seedInvId,
      previous_state: null,
      new_state: { ic_sg_usd: 2e6, ic_uk_usd: 15e5, hedged_cost_usd: 18154.12, bank_cost_usd: 21886.99 },
      details: "Computed exact ACT/365 + 30d FX hedge ($18,154.12 vs $21,886.99 bank facility; saves $3,732.87 / 17.1%).",
      calculation_snapshot: { savings_usd: 3732.87, fx_hedge_cost_usd: 1541.1 },
      created_at: "2026-04-01T08:42:00.000Z"
    },
    {
      id: "aud_seed_09",
      actor: "ai_orchestrator",
      actor_role: "system",
      event_type: "ai_investigation_completed",
      resource_type: "investigation",
      resource_id: seedInvId,
      investigation_id: seedInvId,
      previous_state: { v1: "BLOCKED" },
      new_state: { v2: "PASS", blocked_rules: ["POL-IC-001", "REG-FEMA-002"] },
      details: "9-Agent pipeline blocked v1 ($2.5M SG cap / IN FEMA) and auto-replanned compliant v2 ($2.0M SG + $1.5M UK + hedge).",
      calculation_snapshot: { retry_count: 1, agents_completed: 9 },
      created_at: "2026-04-01T08:40:03.000Z"
    },
    {
      id: "aud_seed_08",
      actor: "fcss_gateway",
      actor_role: "system",
      event_type: "fcss_instruction",
      resource_type: "iso20022_preview",
      resource_id: "apr_seed_eu_approved",
      investigation_id: null,
      previous_state: null,
      new_state: { message_type: "pacs.008", settlement_rail: "GIFT-IFSC FCSS (~6s)" },
      details: "Generated simulated ISO 20022 pacs.008 instruction for GIFT-IFSC FCSS (~6s STP preview \u2014 no live transfer).",
      calculation_snapshot: { amount_usd: 125e4 },
      created_at: "2026-03-31T15:06:10.000Z"
    },
    {
      id: "aud_seed_07",
      actor: "approver@trezora.demo",
      actor_role: "approver",
      event_type: "approval_approved",
      resource_type: "approval",
      resource_id: "apr_seed_eu_approved",
      investigation_id: null,
      previous_state: { status: "pending" },
      new_state: { status: "approved" },
      details: "Elena Rostova approved EU Quarterly EUR/USD Forward Rollover ($1.25M) via POL-APR-004.",
      calculation_snapshot: { required_funding_usd: 125e4, estimated_cost_usd: 14315.07 },
      created_at: "2026-03-31T15:05:00.000Z"
    },
    {
      id: "aud_seed_06",
      actor: "manager@trezora.demo",
      actor_role: "treasury_manager",
      event_type: "approval_submitted",
      resource_type: "approval",
      resource_id: "apr_seed_eu_approved",
      investigation_id: null,
      previous_state: null,
      new_state: { status: "pending", required_funding_usd: 125e4 },
      details: "Priya Nair submitted EU Subsidiary Quarterly EUR/USD Forward Rollover ($1.25M).",
      calculation_snapshot: { required_funding_usd: 125e4 },
      created_at: "2026-03-31T14:22:00.000Z"
    },
    {
      id: "aud_seed_05",
      actor: "liquidity_engine",
      actor_role: "system",
      event_type: "liquidity_forecast",
      resource_type: "entity",
      resource_id: usEntity.id,
      investigation_id: null,
      previous_state: null,
      new_state: { breach_day: 5, trough_usd: -25e5, funding_gap_usd: 35e5 },
      details: "Detected US subsidiary Day 5 reserve breach (-$0.5M) & Day 7 deficit (-$2.5M trough; $3.5M funding gap).",
      calculation_snapshot: { min_reserve_usd: 1e6, trough_day: 7 },
      created_at: "2026-03-31T11:30:00.000Z"
    },
    {
      id: "aud_seed_04",
      actor: "snrr_monitor",
      actor_role: "system",
      event_type: "snrr_monitor",
      resource_type: "policy",
      resource_id: "REG-SNRR-003",
      investigation_id: null,
      previous_state: null,
      new_state: { working_day_elapsed: 26, working_day_limit: 30, amount_inr: 185e5 },
      details: "Flagged REG-SNRR-003 Working Day 26/30 deadline on INR 18.5M (~$220K) onshore receipt (4 working days remaining).",
      calculation_snapshot: null,
      created_at: "2026-03-31T09:15:00.000Z"
    },
    {
      id: "aud_seed_03",
      actor: "compliance_engine",
      actor_role: "system",
      event_type: "compliance_scan",
      resource_type: "policy_registry",
      resource_id: org.id,
      investigation_id: null,
      previous_state: null,
      new_state: { internal_rules: policies.length, gift_ifsc_guardrails: regulatoryGuardrails.length },
      details: "Evaluated 6 Internal + 3 GIFT-IFSC rules (REG-GRCTC-001 PASS, REG-FEMA-002 ACTIVE, REG-SNRR-003 WARN).",
      calculation_snapshot: null,
      created_at: "2026-03-31T08:00:00.000Z"
    },
    {
      id: "aud_seed_02",
      actor: "fx_feed_sync",
      actor_role: "system",
      event_type: "fx_feed_sync",
      resource_type: "fx_curves",
      resource_id: org.id,
      investigation_id: null,
      previous_state: null,
      new_state: { pairs: 6, curves: ["USD/SGD", "USD/GBP", "USD/EUR", "USD/INR", "USD/AED"] },
      details: "Loaded 6 spot pairs & 30d forward swap curves (USD/SGD 45 bps, USD/GBP 65 bps, USD/EUR 55 bps).",
      calculation_snapshot: null,
      created_at: "2026-03-31T07:30:00.000Z"
    },
    {
      id: "aud_seed_01",
      actor: "system_seed",
      actor_role: "system",
      event_type: isReset ? "demo_data_reset" : "system_seed",
      resource_type: "organization",
      resource_id: org.id,
      investigation_id: null,
      previous_state: null,
      new_state: {
        organization: org.name,
        entities: entities.length,
        accounts: accounts.length,
        total_cash_usd: 26e6,
        base_date: BASE_DATE,
        seed: DEMO_SEED,
        is_synthetic: true
      },
      details: "Initialized Aurelia Treasury IFSC (GIFT City GRCTC) ledger ($26.0M across 6 entities, 9 accounts).",
      calculation_snapshot: null,
      created_at: "2026-03-31T07:00:00.000Z"
    }
  ];
  return {
    organizations: [org],
    users,
    dataSources,
    entities,
    accounts,
    transactions,
    cashFlows,
    fxQuotes,
    fxExposures,
    fundingSources,
    policies,
    regulatoryGuardrails,
    regulatoryDocs,
    financialEvents,
    fundingPlans: [seededUsFundingPlan, seededEuFundingPlan],
    investigations: [seededInvestigation],
    scenarios: [],
    approvals,
    auditLogs,
    injectedBankEvents: [],
    aiKillSwitchActive: false,
    aiKillSwitchReason: null,
    guardrailBlocksCount: 0,
    idleSweepEnabled: true
  };
}
var store = buildSeedStore(false);
function resetDemoStore() {
  store = buildSeedStore(true);
  return {
    status: "reset_complete",
    organization_id: store.organizations[0].id,
    entities_count: store.entities.length,
    accounts_count: store.accounts.length,
    base_date: BASE_DATE
  };
}
function recordAudit(params) {
  const entry = {
    id: newId("aud"),
    actor: params.actor,
    actor_role: params.actor_role || "system",
    event_type: params.event_type,
    resource_type: params.resource_type,
    resource_id: params.resource_id,
    investigation_id: params.investigation_id ?? null,
    previous_state: params.previous_state ?? null,
    new_state: params.new_state ?? null,
    details: params.details || "",
    calculation_snapshot: params.calculation_snapshot ?? null,
    created_at: (/* @__PURE__ */ new Date()).toISOString()
  };
  store.auditLogs.unshift(entry);
  return entry;
}

// server/llm.ts
import { GoogleGenAI } from "@google/genai";
var DEFAULT_GEMINI_MODEL = "gemini-3.6-flash";
var DEFAULT_TIMEOUT_MS = 6e3;
var FALLBACK_COOLDOWN_MS = 6e4;
var cachedApiKey = null;
var cachedClient = null;
var lastFailureAt = null;
var lastFailureReason = null;
function getApiKey() {
  const key = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
  return key.length > 0 ? key : null;
}
function getModelName() {
  const raw = (process.env.GEMINI_MODEL || "").trim();
  return raw.length > 0 ? raw : DEFAULT_GEMINI_MODEL;
}
function getTimeoutMs() {
  const secs = Number(process.env.LLM_TIMEOUT_SECONDS);
  if (Number.isFinite(secs) && secs > 0 && secs <= 30) {
    return Math.round(secs * 1e3);
  }
  return DEFAULT_TIMEOUT_MS;
}
function getClient(apiKey) {
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { "User-Agent": "aistudio-build" }
      }
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}
function markFailure(err) {
  lastFailureAt = Date.now();
  if (err && typeof err === "object" && "statusCode" in err && typeof err.statusCode === "number") {
    lastFailureReason = `HTTP ${err.statusCode}`;
    return;
  }
  if (err instanceof Error) {
    const raw = (err.message || "request failed").replace(/\{[\s\S]*\}$/, "").trim().replace(/:$/, "");
    const msg = raw.length > 0 ? raw : "request failed";
    lastFailureReason = msg.length > 70 ? `${msg.slice(0, 67)}...` : msg;
  } else {
    lastFailureReason = "request failed";
  }
}
function markSuccess() {
  lastFailureAt = null;
  lastFailureReason = null;
}
function getGeminiRuntimeStatus() {
  const apiKey = getApiKey();
  const model = getModelName();
  if (!apiKey) {
    return {
      available: false,
      mode: "deterministic_fallback",
      model: null,
      provider: "deterministic",
      detail: "deterministic_fallback (offline-safe) \u2014 GEMINI_API_KEY not configured; all narratives generated deterministically."
    };
  }
  if (lastFailureAt && Date.now() - lastFailureAt < FALLBACK_COOLDOWN_MS) {
    return {
      available: false,
      mode: "deterministic_fallback",
      model,
      provider: "deterministic",
      detail: `deterministic_fallback (offline-safe) \u2014 live Gemini temporarily unavailable (${lastFailureReason ?? "timeout/error"}).`
    };
  }
  return {
    available: true,
    mode: "live_gemini",
    model,
    provider: "gemini",
    detail: `live_gemini (${model}) \u2014 narrative polishing enabled; all math, allocations, and policy checks remain strictly deterministic.`
  };
}
async function runGeminiInteraction(systemInstruction, prompt) {
  const apiKey = getApiKey();
  if (!apiKey) return null;
  const model = getModelName();
  const timeoutMs = getTimeoutMs();
  let timer;
  try {
    const ai = getClient(apiKey);
    const callPromise = ai.interactions.create({
      model,
      system_instruction: systemInstruction,
      input: prompt,
      store: false
    });
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`Gemini request timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });
    const interaction = await Promise.race([callPromise, timeoutPromise]);
    const output = interaction.output_text?.trim();
    if (!output) {
      markFailure(new Error("empty model response"));
      return null;
    }
    markSuccess();
    return { text: output, model };
  } catch (err) {
    markFailure(err);
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
var GROUNDED_TREASURY_SYSTEM_PROMPT = [
  "You are TREZORA AI, an institutional corporate treasury executive reporting assistant.",
  "STRICT RULES:",
  "1. NEVER perform new arithmetic, NEVER invent or round differently any dollar amount, percentage, date, bps rate, or FX value.",
  "2. NEVER modify funding allocations, hedge ratios, approval thresholds, policy statuses, or verification results.",
  "3. Cite ONLY the exact numbers, entity codes, policy codes (POL-* / REG-*), and facts present in the provided deterministic JSON.",
  "4. Always note briefly when data is synthetic demonstration data and never claim live bank execution.",
  "5. Write crisp, direct, CFO-grade prose (max 180 words). No fluff, no chatty filler."
].join("\n");
async function synthesizeCopilotAnswer(question, deterministicToolOutputs) {
  const prompt = [
    `User Question: ${question}`,
    "",
    "Deterministic Treasury Tool Outputs (source of truth \u2014 cite verbatim):",
    JSON.stringify(deterministicToolOutputs, null, 2),
    "",
    "Write a concise, grounded executive answer using concise bullets or short paragraphs citing only the provided numbers."
  ].join("\n");
  const result = await runGeminiInteraction(GROUNDED_TREASURY_SYSTEM_PROMPT, prompt);
  if (!result) return null;
  return { text: result.text, mode: "live_gemini", model: result.model };
}
async function generateExecutiveBrief(investigationPayload) {
  const prompt = [
    "Polish the following completed treasury investigation into a concise CFO Executive Brief (3-5 tight sentences).",
    "Include the root cause, any Policy Intercepted -> Re-Planned self-correction, the 100% FX-hedged recommendation and net savings vs bank-only, FX stress impact, and compliance/verification status.",
    "Do NOT alter any number, entity code, or policy code.",
    "",
    "Verified Deterministic Investigation Payload:",
    JSON.stringify(investigationPayload, null, 2)
  ].join("\n");
  const result = await runGeminiInteraction(GROUNDED_TREASURY_SYSTEM_PROMPT, prompt);
  if (!result) return null;
  return { text: result.text, mode: "live_gemini", model: result.model };
}

// server/engines.ts
function calculateFxHedgeCost(params) {
  const principal = roundMoney(params.principal_usd);
  const rate = toNum(params.annual_hedge_rate);
  const annualBps = roundTo(rate * 1e4, 2);
  const days = params.duration_days;
  if (principal <= 0 || rate <= 0 || days <= 0) {
    return {
      principal_usd: Math.max(0, principal),
      fx_hedge_annual_rate: rate,
      fx_hedge_annual_bps: annualBps,
      effective_period_bps: 0,
      hedge_cost_usd: 0
    };
  }
  const periodBps = roundTo(annualBps * days / 365, 2);
  const hedgeCost = roundMoney(principal * rate * days / 365);
  return {
    principal_usd: principal,
    fx_hedge_annual_rate: rate,
    fx_hedge_annual_bps: annualBps,
    effective_period_bps: periodBps,
    hedge_cost_usd: hedgeCost
  };
}
function calculateSourceFundingCost(params) {
  const principal = roundMoney(params.principal_usd);
  const rate = toNum(params.annual_interest_rate);
  const varFeeRate = toNum(params.variable_fee_rate);
  const fixFee = principal > 0 ? roundMoney(params.fixed_fee_usd) : 0;
  if (principal <= 0) {
    return {
      principal_usd: 0,
      interest_cost_usd: 0,
      variable_fee_cost_usd: 0,
      fixed_fee_usd: 0,
      total_cost_usd: 0,
      effective_annualized_rate: 0
    };
  }
  const days = params.duration_days;
  const interest = roundMoney(principal * rate * days / 365);
  const varFee = roundMoney(principal * varFeeRate);
  const total = roundMoney(interest + varFee + fixFee);
  const effRate = days > 0 ? total / principal * (365 / days) : 0;
  return {
    principal_usd: principal,
    interest_cost_usd: interest,
    variable_fee_cost_usd: varFee,
    fixed_fee_usd: fixFee,
    total_cost_usd: total,
    effective_annualized_rate: roundTo(effRate, 6)
  };
}
function getEntityOpeningBalanceUsd(db, entityId) {
  const total = db.accounts.filter((a) => a.entity_id === entityId && a.is_active).reduce((acc, a) => acc + a.balance_usd, 0);
  return roundMoney(total);
}
function computeForecastFromFlows(params) {
  const opening = roundMoney(params.opening_balance_usd);
  const minRes = roundMoney(params.min_reserve_usd);
  const horizonDays = params.horizon_days ?? 30;
  const warnThreshold = roundMoney(minRes + toNum(params.warning_buffer_usd));
  const base = params.start_date || BASE_DATE;
  const grouped = /* @__PURE__ */ new Map();
  for (const f of params.flows) {
    const off = Math.trunc(f.day_offset);
    if (off >= 0 && off <= horizonDays) {
      const list = grouped.get(off) || [];
      list.push(f);
      grouped.set(off, list);
    }
  }
  let running = opening;
  let minBalance = opening;
  let minBalanceDay = 0;
  let firstBreachDay = null;
  let firstBreachShortfall = 0;
  let totalInflows = 0;
  let totalOutflows = 0;
  const timeline = [];
  for (let d = 0; d <= horizonDays; d++) {
    const dayFlows = grouped.get(d) || [];
    let dayIn = 0;
    let dayOut = 0;
    const events = [];
    for (const f of dayFlows) {
      const amt = roundMoney(f.amount_usd);
      if (amt >= 0) dayIn += amt;
      else dayOut += amt;
      events.push({
        category: f.category || "other",
        description: f.description || "",
        amount_usd: amt,
        counterparty: f.counterparty || "",
        status: f.status || "scheduled"
      });
    }
    const openingDay = running;
    running = roundMoney(running + dayIn + dayOut);
    totalInflows = roundMoney(totalInflows + dayIn);
    totalOutflows = roundMoney(totalOutflows + Math.abs(dayOut));
    const reserveGap = roundMoney(running - minRes);
    const breached = running < minRes;
    const warning = !breached && running < warnThreshold;
    if (breached && firstBreachDay === null) {
      firstBreachDay = d;
      firstBreachShortfall = roundMoney(minRes - running);
    }
    if (running < minBalance) {
      minBalance = running;
      minBalanceDay = d;
    }
    timeline.push({
      day: d,
      date: addDaysISO(base, d),
      opening_balance_usd: openingDay,
      inflows_usd: roundMoney(dayIn),
      outflows_usd: roundMoney(Math.abs(dayOut)),
      net_flow_usd: roundMoney(dayIn + dayOut),
      closing_balance_usd: running,
      min_reserve_usd: minRes,
      reserve_gap_usd: reserveGap,
      breached,
      warning,
      events
    });
  }
  const requiredFunding = roundMoney(Math.max(0, minRes - minBalance));
  const endingSurplus = roundMoney(Math.max(0, running - minRes));
  let riskStatus = "healthy";
  if (requiredFunding > 0) riskStatus = minBalance < 0 ? "critical" : "warning";
  else if (minBalance < warnThreshold) riskStatus = "watch";
  return {
    horizon_days: horizonDays,
    opening_balance_usd: opening,
    ending_balance_usd: running,
    min_reserve_usd: minRes,
    warning_threshold_usd: warnThreshold,
    total_inflows_usd: totalInflows,
    total_outflows_usd: totalOutflows,
    min_projected_balance_usd: minBalance,
    min_balance_day: minBalanceDay,
    first_breach_day: firstBreachDay,
    first_breach_shortfall_usd: firstBreachShortfall,
    required_funding_usd: requiredFunding,
    expected_surplus_usd: endingSurplus,
    risk_status: riskStatus,
    timeline,
    assumptions: {
      calculation_method: "deterministic_scheduled_cash_flow_rollup",
      currency: "USD",
      monetary_precision: "ROUND_HALF_UP (2 decimal places)",
      includes_projected_flows: horizonDays > 30
    }
  };
}
function forecastEntityLiquidity(db, entity, horizonDays = 30, warningBufferUsd = 0) {
  const opening = getEntityOpeningBalanceUsd(db, entity.id);
  const cfRows = db.cashFlows.filter((cf) => cf.entity_id === entity.id && cf.day_offset <= horizonDays).sort((a, b) => a.day_offset - b.day_offset);
  const res = computeForecastFromFlows({
    opening_balance_usd: opening,
    min_reserve_usd: entity.min_cash_reserve_usd,
    flows: cfRows.map((cf) => ({
      day_offset: cf.day_offset,
      amount_usd: cf.amount_usd,
      category: cf.category,
      description: cf.description,
      counterparty: cf.counterparty,
      status: cf.status
    })),
    horizon_days: horizonDays,
    start_date: BASE_DATE,
    warning_buffer_usd: warningBufferUsd
  });
  return {
    ...res,
    entity_id: entity.id,
    entity_code: entity.code,
    entity_name: entity.name,
    country_code: entity.country_code,
    functional_currency: entity.functional_currency,
    is_synthetic: true
  };
}
function getFxRateMap(db) {
  const m = /* @__PURE__ */ new Map();
  for (const q of db.fxQuotes) {
    m.set(`${q.base_currency}/${q.quote_currency}`, q.rate);
  }
  return m;
}
function computeGlobalTreasurySummary(db, horizonDays = 30) {
  const entities = [...db.entities].sort((a, b) => a.code.localeCompare(b.code));
  let totalCash = 0;
  let totalObligations = 0;
  let totalInflows = 0;
  let totalFundingReq = 0;
  let totalSurplus = 0;
  const currencyTotals = /* @__PURE__ */ new Map();
  const entitySummaries = [];
  const countriesSet = /* @__PURE__ */ new Set();
  for (const ent of entities) {
    countriesSet.add(ent.country_code);
    const fc = forecastEntityLiquidity(db, ent, horizonDays);
    totalCash = roundMoney(totalCash + fc.opening_balance_usd);
    totalObligations = roundMoney(totalObligations + fc.total_outflows_usd);
    totalInflows = roundMoney(totalInflows + fc.total_inflows_usd);
    totalFundingReq = roundMoney(totalFundingReq + fc.required_funding_usd);
    totalSurplus = roundMoney(totalSurplus + fc.expected_surplus_usd);
    for (const acc of db.accounts) {
      if (acc.entity_id === ent.id && acc.is_active) {
        currencyTotals.set(acc.currency, roundMoney((currencyTotals.get(acc.currency) || 0) + acc.balance_usd));
      }
    }
    entitySummaries.push({
      entity_id: ent.id,
      code: ent.code,
      name: ent.name,
      country_code: ent.country_code,
      currency: ent.functional_currency,
      cash_usd: fc.opening_balance_usd,
      obligations_usd: fc.total_outflows_usd,
      inflows_usd: fc.total_inflows_usd,
      min_reserve_usd: ent.min_cash_reserve_usd,
      min_projected_balance_usd: fc.min_projected_balance_usd,
      first_breach_day: fc.first_breach_day,
      required_funding_usd: fc.required_funding_usd,
      surplus_usd: fc.expected_surplus_usd,
      risk_status: fc.risk_status
    });
  }
  const rates = getFxRateMap(db);
  let fxExposureUsd = 0;
  for (const ex of db.fxExposures) {
    const usdVal = ex.exposure_currency === "USD" ? ex.amount : roundMoney(ex.amount * (rates.get(`${ex.exposure_currency}/USD`) ?? 1));
    fxExposureUsd = roundMoney(fxExposureUsd + usdVal * (1 - ex.hedge_ratio));
  }
  const groupNetPosition = roundMoney(totalCash - totalObligations);
  return {
    as_of_horizon_days: horizonDays,
    total_global_cash_usd: totalCash,
    total_obligations_usd: totalObligations,
    total_scheduled_inflows_usd: totalInflows,
    net_liquidity_position_usd: groupNetPosition,
    available_surplus_usd: totalSurplus,
    total_funding_required_usd: totalFundingReq,
    fx_net_unhedged_exposure_usd: fxExposureUsd,
    legal_entities_count: entities.length,
    countries_count: countriesSet.size,
    currencies_count: currencyTotals.size,
    entities_at_risk: entitySummaries.filter((e) => e.risk_status === "warning" || e.risk_status === "critical"),
    cash_by_entity: entitySummaries,
    cash_by_currency: Array.from(currencyTotals.entries()).map(([currency, balance_usd]) => ({ currency, balance_usd })).sort((a, b) => b.balance_usd - a.balance_usd),
    is_synthetic: true,
    data_label: "Synthetic Demonstration Data"
  };
}
function optimizeFunding(params) {
  const required = roundMoney(params.required_amount_usd);
  const durationDays = params.duration_days ?? 30;
  const preferInternal = params.prefer_internal_order ?? true;
  if (durationDays <= 0) throw new Error("Duration days must be positive.");
  const eligible = [];
  const excluded = [];
  for (const s of params.sources) {
    if (s.is_active === false) {
      excluded.push({ code: s.code, name: s.name, reason: "Source is inactive" });
      continue;
    }
    const maxDur = Math.trunc(s.max_duration_days ?? 180);
    if (durationDays > maxDur) {
      excluded.push({
        code: s.code,
        name: s.name,
        reason: `Requested duration (${durationDays}d) exceeds max (${maxDur}d)`
      });
      continue;
    }
    const cap = roundMoney(s.max_available_usd);
    if (cap <= 0) {
      excluded.push({ code: s.code, name: s.name, reason: "Available capacity is USD 0" });
      continue;
    }
    eligible.push({ ...s, cap });
  }
  const baseAssumptions = {
    formula: "Interest = Principal \xD7 Annual Rate \xD7 Days / 365; Total = Interest + Variable Fee + Fixed Fee",
    fx_hedge_formula: "30d FX Hedge Cost = Principal \xD7 Annualized Swap Rate \xD7 Days / 365",
    day_count_convention: "ACT/365 Simple Interest",
    solver: "Deterministic Exact Min-Cost Allocation Solver (Node.js)",
    duration_days: durationDays,
    authoritative_cost_precision: "ROUND_HALF_UP (2 decimal places)"
  };
  if (required <= 0) {
    return {
      required_amount_usd: 0,
      allocated_amount_usd: 0,
      duration_days: durationDays,
      solver_status: "OPTIMAL",
      feasibility_status: "no_funding_needed",
      total_cost_usd: 0,
      total_interest_cost_usd: 0,
      total_fee_cost_usd: 0,
      total_fx_hedge_cost_usd: 0,
      hedged_total_cost_usd: 0,
      hedged_savings_usd: 0,
      hedged_savings_pct: 0,
      unhedged_fx_exposure_usd: 0,
      fx_exposure_breakdown: [],
      strategy_comparison: [],
      alternative_label: "External Bank-Only Alternative",
      alternative_bank_only_cost_usd: 0,
      alternative_interest_cost_usd: 0,
      alternative_fee_cost_usd: 0,
      alternative_breakdown: [],
      savings_usd: 0,
      savings_pct: 0,
      allocations: [],
      excluded_sources: excluded,
      constraints: ["No funding deficit detected; required funding is USD 0."],
      assumptions: baseAssumptions,
      explanation: "Projected balances remain at or above the minimum cash reserve across the horizon. No funding draw is required."
    };
  }
  const totalCapacity = roundMoney(eligible.reduce((acc, s) => acc + s.cap, 0));
  if (totalCapacity < required) {
    return {
      required_amount_usd: required,
      allocated_amount_usd: 0,
      duration_days: durationDays,
      solver_status: "INFEASIBLE",
      feasibility_status: "infeasible_insufficient_capacity",
      total_cost_usd: 0,
      alternative_label: "External Bank-Only Alternative",
      alternative_bank_only_cost_usd: 0,
      alternative_interest_cost_usd: 0,
      alternative_fee_cost_usd: 0,
      alternative_breakdown: [],
      savings_usd: 0,
      savings_pct: 0,
      allocations: [],
      excluded_sources: excluded,
      constraints: [
        `Total eligible funding capacity (USD ${formatMoney(totalCapacity)}) is below required funding (USD ${formatMoney(required)}).`,
        `Shortfall beyond all available sources: USD ${formatMoney(required - totalCapacity)}.`
      ],
      assumptions: baseAssumptions,
      explanation: `Optimization is infeasible: available capacity of USD ${formatMoney(totalCapacity)} cannot cover the required USD ${formatMoney(required)}.`
    };
  }
  const constraintsDesc = [`Total allocation must equal required funding of USD ${formatMoney(required)}.`];
  for (const s of eligible) {
    constraintsDesc.push(
      `${s.name} (${s.code}): max capacity USD ${formatMoney(s.cap)}, rate ${(toNum(s.annual_interest_rate) * 100).toFixed(2)}% APR, variable fee ${(toNum(s.variable_fee_rate) * 100).toFixed(2)}%.`
    );
  }
  const extCapLimit = params.entity_borrowing_limit_usd !== null && params.entity_borrowing_limit_usd !== void 0 ? roundMoney(params.entity_borrowing_limit_usd) : null;
  if (extCapLimit !== null && eligible.some((s) => s.source_type === "external_bank")) {
    constraintsDesc.push(`External bank borrowing capped at entity limit USD ${formatMoney(extCapLimit)}.`);
  }
  const unitCostOf = (s) => {
    const base = toNum(s.annual_interest_rate) * durationDays / 365 + toNum(s.variable_fee_rate);
    const tieBreak = preferInternal && s.source_type !== "external_bank" ? 0 : 1e-9;
    return base + tieBreak;
  };
  const fixedFeeSources = eligible.filter((s) => toNum(s.fixed_fee_usd) > 0);
  const subsetCount = 1 << Math.min(fixedFeeSources.length, 10);
  let bestAlloc = null;
  let bestObj = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < subsetCount; mask++) {
    const disabled = /* @__PURE__ */ new Set();
    fixedFeeSources.forEach((s, idx) => {
      if ((mask & 1 << idx) === 0) disabled.add(s.code);
    });
    const active = eligible.filter((s) => !disabled.has(s.code)).sort((a, b) => unitCostOf(a) - unitCostOf(b));
    const alloc = /* @__PURE__ */ new Map();
    let remaining = required;
    let extUsed = 0;
    for (const s of active) {
      if (remaining <= 0) break;
      let limit = s.cap;
      if (s.source_type === "external_bank" && extCapLimit !== null) {
        limit = Math.max(0, Math.min(limit, roundMoney(extCapLimit - extUsed)));
      }
      const take = roundMoney(Math.min(remaining, limit));
      if (take > 0) {
        alloc.set(s.code, take);
        remaining = roundMoney(remaining - take);
        if (s.source_type === "external_bank") extUsed = roundMoney(extUsed + take);
      }
    }
    if (remaining > 0.01) continue;
    let obj = 0;
    for (const s of active) {
      const amt = alloc.get(s.code) || 0;
      if (amt > 0) {
        obj += amt * unitCostOf(s) + toNum(s.fixed_fee_usd);
      }
    }
    if (obj < bestObj) {
      bestObj = obj;
      bestAlloc = alloc;
    }
  }
  if (!bestAlloc) {
    return {
      required_amount_usd: required,
      allocated_amount_usd: 0,
      duration_days: durationDays,
      solver_status: "INFEASIBLE",
      feasibility_status: "infeasible_constraints",
      total_cost_usd: 0,
      alternative_label: "External Bank-Only Alternative",
      alternative_bank_only_cost_usd: 0,
      alternative_interest_cost_usd: 0,
      alternative_fee_cost_usd: 0,
      alternative_breakdown: [],
      savings_usd: 0,
      savings_pct: 0,
      allocations: [],
      excluded_sources: excluded,
      constraints: constraintsDesc,
      assumptions: baseAssumptions,
      explanation: "Solver could not find a feasible allocation satisfying all constraints (e.g., entity borrowing cap)."
    };
  }
  let totalAllocated = 0;
  let totalCost = 0;
  let totalInterest = 0;
  let totalFees = 0;
  let totalFxHedgeCost = 0;
  let unhedgedFxExposureUsd = 0;
  const fxExposureBreakdown = [];
  const allocations = eligible.map((s) => {
    const raw = roundMoney(bestAlloc.get(s.code) || 0);
    const amt = raw < 0.01 ? 0 : raw;
    const cost = calculateSourceFundingCost({
      principal_usd: amt,
      annual_interest_rate: s.annual_interest_rate,
      duration_days: durationDays,
      variable_fee_rate: s.variable_fee_rate,
      fixed_fee_usd: s.fixed_fee_usd
    });
    const fundingCcy = (s.funding_currency || (s.code === "IC_SG" ? "SGD" : s.code === "IC_UK" ? "GBP" : s.currency || "USD")).toUpperCase();
    const rateEntry = FX_FORWARD_HEDGE_RATES_ANNUAL[fundingCcy] || FX_FORWARD_HEDGE_RATES_ANNUAL.USD;
    const hedgeAnnualRate = s.fx_hedge_annual_rate !== void 0 ? toNum(s.fx_hedge_annual_rate) : rateEntry.annual_rate;
    const fxPair = fundingCcy === "USD" ? null : s.fx_pair || rateEntry.pair || `USD/${fundingCcy}`;
    const hedge = calculateFxHedgeCost({
      principal_usd: amt,
      annual_hedge_rate: fundingCcy === "USD" ? 0 : hedgeAnnualRate,
      duration_days: durationDays
    });
    const lineFee = roundMoney(cost.variable_fee_cost_usd + cost.fixed_fee_usd);
    const hedgedLineTotal = roundMoney(cost.interest_cost_usd + lineFee + hedge.hedge_cost_usd);
    totalAllocated = roundMoney(totalAllocated + amt);
    totalInterest = roundMoney(totalInterest + cost.interest_cost_usd);
    totalFees = roundMoney(totalFees + lineFee);
    totalCost = roundMoney(totalCost + cost.total_cost_usd);
    totalFxHedgeCost = roundMoney(totalFxHedgeCost + hedge.hedge_cost_usd);
    if (amt > 0 && fundingCcy !== "USD") {
      unhedgedFxExposureUsd = roundMoney(unhedgedFxExposureUsd + amt);
      fxExposureBreakdown.push({
        source_code: s.code,
        currency: fundingCcy,
        pair: fxPair || `USD/${fundingCcy}`,
        amount_usd: amt,
        fx_hedge_annual_bps: hedge.fx_hedge_annual_bps,
        fx_hedge_period_bps: hedge.effective_period_bps,
        hedge_cost_usd: hedge.hedge_cost_usd
      });
    }
    return {
      funding_source_id: s.id ?? null,
      source_code: s.code,
      source_name: s.name,
      source_type: s.source_type,
      currency: s.currency || "USD",
      funding_currency: fundingCcy,
      fx_pair: fxPair,
      fx_hedge_annual_rate: hedge.fx_hedge_annual_rate,
      fx_hedge_annual_bps: hedge.fx_hedge_annual_bps,
      fx_hedge_period_bps: hedge.effective_period_bps,
      fx_hedge_cost_usd: hedge.hedge_cost_usd,
      hedged_total_cost_usd: hedgedLineTotal,
      max_available_usd: s.cap,
      allocated_amount_usd: amt,
      utilization_pct: s.cap > 0 ? roundTo(amt / s.cap * 100, 2) : 0,
      annual_interest_rate: toNum(s.annual_interest_rate),
      variable_fee_rate: toNum(s.variable_fee_rate),
      fixed_fee_usd: roundMoney(s.fixed_fee_usd),
      interest_cost_usd: cost.interest_cost_usd,
      variable_fee_cost_usd: cost.variable_fee_cost_usd,
      total_cost_usd: cost.total_cost_usd,
      settlement_rail: s.settlement_rail || (s.source_type === "intercompany" ? "GIFT-IFSC FCSS (ISO 20022 STP, ~6 sec settlement)" : "SWIFT T+1/T+2 (Correspondent Wire)"),
      settlement_rail_code: s.settlement_rail_code || (s.source_type === "intercompany" ? "GIFT_IFSC_FCSS" : "SWIFT_CORRESPONDENT"),
      settlement_speed: s.settlement_speed || (s.source_type === "intercompany" ? "~6 sec (ISO 20022 STP)" : "T+1 / T+2 business days"),
      debit_ibu_account: s.debit_ibu_account || (s.source_type === "intercompany" ? `GIFT-IBU-${s.code}-USD` : "EXT-BANK-RCF-USD-0901"),
      credit_ibu_account: s.credit_ibu_account || "GIFT-IBU-US-USD-0101"
    };
  });
  const externalSources = eligible.filter((s) => s.source_type === "external_bank");
  let altCost = 0;
  let altInterest = 0;
  let altFee = 0;
  let altLabel = "External Bank-Only Alternative";
  const altBreakdown = [];
  if (externalSources.length > 0) {
    const bank = [...externalSources].sort((a, b) => toNum(b.annual_interest_rate) - toNum(a.annual_interest_rate))[0];
    const altAmt = Math.min(required, bank.cap);
    const bc = calculateSourceFundingCost({
      principal_usd: altAmt,
      annual_interest_rate: bank.annual_interest_rate,
      duration_days: durationDays,
      variable_fee_rate: bank.variable_fee_rate,
      fixed_fee_usd: bank.fixed_fee_usd
    });
    altCost = bc.total_cost_usd;
    altInterest = bc.interest_cost_usd;
    altFee = roundMoney(bc.variable_fee_cost_usd + bc.fixed_fee_usd);
    altBreakdown.push({
      source_code: bank.code,
      source_name: bank.name,
      allocated_amount_usd: altAmt,
      interest_cost_usd: bc.interest_cost_usd,
      fee_cost_usd: roundMoney(bc.variable_fee_cost_usd + bc.fixed_fee_usd),
      total_cost_usd: bc.total_cost_usd
    });
    if (altAmt < required) {
      let rem = roundMoney(required - altAmt);
      altLabel = `Bank-First Alternative (${bank.name} + highest-rate backup)`;
      const others = eligible.filter((x) => x.code !== bank.code).sort((a, b) => toNum(b.annual_interest_rate) - toNum(a.annual_interest_rate));
      for (const other of others) {
        if (rem <= 0) break;
        const take = Math.min(rem, other.cap);
        const oc = calculateSourceFundingCost({
          principal_usd: take,
          annual_interest_rate: other.annual_interest_rate,
          duration_days: durationDays,
          variable_fee_rate: other.variable_fee_rate,
          fixed_fee_usd: other.fixed_fee_usd
        });
        altCost = roundMoney(altCost + oc.total_cost_usd);
        altInterest = roundMoney(altInterest + oc.interest_cost_usd);
        altFee = roundMoney(altFee + oc.variable_fee_cost_usd + oc.fixed_fee_usd);
        altBreakdown.push({
          source_code: other.code,
          source_name: other.name,
          allocated_amount_usd: take,
          interest_cost_usd: oc.interest_cost_usd,
          fee_cost_usd: roundMoney(oc.variable_fee_cost_usd + oc.fixed_fee_usd),
          total_cost_usd: oc.total_cost_usd
        });
        rem = roundMoney(rem - take);
      }
    }
  } else {
    altLabel = "Highest-Cost Feasible Alternative";
    let rem = required;
    for (const other of [...eligible].sort((a, b) => toNum(b.annual_interest_rate) - toNum(a.annual_interest_rate))) {
      if (rem <= 0) break;
      const take = Math.min(rem, other.cap);
      const oc = calculateSourceFundingCost({
        principal_usd: take,
        annual_interest_rate: other.annual_interest_rate,
        duration_days: durationDays,
        variable_fee_rate: other.variable_fee_rate,
        fixed_fee_usd: other.fixed_fee_usd
      });
      altCost = roundMoney(altCost + oc.total_cost_usd);
      altInterest = roundMoney(altInterest + oc.interest_cost_usd);
      altFee = roundMoney(altFee + oc.variable_fee_cost_usd + oc.fixed_fee_usd);
      altBreakdown.push({
        source_code: other.code,
        source_name: other.name,
        allocated_amount_usd: take,
        interest_cost_usd: oc.interest_cost_usd,
        fee_cost_usd: roundMoney(oc.variable_fee_cost_usd + oc.fixed_fee_usd),
        total_cost_usd: oc.total_cost_usd
      });
      rem = roundMoney(rem - take);
    }
  }
  const savings = roundMoney(altCost - totalCost);
  const savingsPct = altCost > 0 ? roundTo(savings / altCost * 100, 2) : 0;
  const hedgedTotalCost = roundMoney(totalInterest + totalFees + totalFxHedgeCost);
  const hedgedSavings = roundMoney(altCost - hedgedTotalCost);
  const hedgedSavingsPct = altCost > 0 ? roundTo(hedgedSavings / altCost * 100, 2) : 0;
  const exposureLabelParts = fxExposureBreakdown.map(
    (b) => `$${(b.amount_usd / 1e6).toFixed(b.amount_usd % 1e6 === 0 ? 1 : 2)}M ${b.currency}`
  );
  const unhedgedExposureLabel = unhedgedFxExposureUsd > 0 ? `$${(unhedgedFxExposureUsd / 1e6).toFixed(unhedgedFxExposureUsd % 1e6 === 0 ? 1 : 2)}M unhedged (${exposureLabelParts.join(" + ")})` : "$0 (USD only)";
  const usedSummary = allocations.filter((a) => a.allocated_amount_usd > 0).map((a) => `$${(a.allocated_amount_usd / 1e6).toFixed(a.allocated_amount_usd % 1e6 === 0 ? 1 : 2)}M ${a.funding_currency}`).join(" + ");
  const strategyComparison = [
    {
      key: "external_bank_only",
      label: "External USD Bank Facility Only",
      short_label: "External Bank Only",
      subtitle: "7.00% APR + 0.05% drawdown fee \u2022 Direct USD",
      risk_status: "Zero FX Risk (High Cost)",
      badge_tone: "neutral",
      recommended: false,
      interest_cost_usd: altInterest,
      fee_cost_usd: altFee,
      fx_hedge_cost_usd: 0,
      all_in_cost_usd: altCost,
      savings_vs_bank_usd: 0,
      savings_vs_bank_pct: 0,
      fx_exposure_usd: 0,
      fx_exposure_label: "$0 (100% USD denominated)"
    },
    {
      key: "unhedged_intercompany",
      label: `Unhedged Intercompany Pool (${usedSummary})`,
      short_label: "Unhedged IC Pool",
      subtitle: "ACT/365 interest + IC transfer fee \u2022 Open FX risk",
      risk_status: "WARN \u2014 Unhedged Cross-Currency Exposure",
      badge_tone: "warning",
      recommended: false,
      interest_cost_usd: totalInterest,
      fee_cost_usd: totalFees,
      fx_hedge_cost_usd: 0,
      all_in_cost_usd: totalCost,
      savings_vs_bank_usd: savings,
      savings_vs_bank_pct: savingsPct,
      fx_exposure_usd: unhedgedFxExposureUsd,
      fx_exposure_label: unhedgedExposureLabel
    },
    {
      key: "hedged_intercompany",
      label: `Hedged Intercompany Pool (${usedSummary} + ${durationDays}d FX Swaps)`,
      short_label: "Hedged IC Pool",
      subtitle: `Includes ${durationDays}-day FX forward/swap hedge cost`,
      risk_status: "RECOMMENDED",
      badge_tone: "healthy",
      recommended: true,
      interest_cost_usd: totalInterest,
      fee_cost_usd: totalFees,
      fx_hedge_cost_usd: totalFxHedgeCost,
      all_in_cost_usd: hedgedTotalCost,
      savings_vs_bank_usd: hedgedSavings,
      savings_vs_bank_pct: hedgedSavingsPct,
      fx_exposure_usd: 0,
      fx_exposure_label: "$0 net (100% hedged via FX swaps)"
    }
  ];
  const usedParts = allocations.filter((a) => a.allocated_amount_usd > 0).map((a) => `${a.source_name} (USD ${formatMoneyInt(a.allocated_amount_usd)}, cost USD ${formatMoney(a.total_cost_usd)})`);
  const explanation = `Optimal ${durationDays}-day funding plan to cover USD ${formatMoney(required)}: ` + usedParts.join(", ") + `. Unhedged IC cost is USD ${formatMoney(totalCost)} (saving USD ${formatMoney(savings)}), and 100% FX-hedged IC all-in cost is USD ${formatMoney(hedgedTotalCost)} (including USD ${formatMoney(totalFxHedgeCost)} ${durationDays}d FX swaps), locking in net risk-adjusted savings of USD ${formatMoney(hedgedSavings)} (${hedgedSavingsPct.toFixed(2)}%) vs bank-only USD ${formatMoney(altCost)}.`;
  const hasOffshoreIc = allocations.some((a) => a.source_type === "intercompany" && a.allocated_amount_usd > 0);
  const taxSafeHarbor = {
    eligible: hasOffshoreIc,
    statute: "Income-tax Act 2025 s. 2(40)(v) / Finance Act 2026",
    grctc_substance: "PASS ($1.50M Owned Fund \xB7 7 IFSC Staff)",
    badge: "Tax Safe Harbor \xB7 s. 2(40)(v)",
    fcss_cutoff: "16:30 IST (4:30 PM IST)",
    fcss_credit_sla: "<= 60 min",
    fcss_operating_window: "08:00\u201320:00 IST",
    note: "Intercompany treasury flows routed via Aurelia GIFT-IFSC GRCTC qualify under s. 2(40)(v) / Finance Act 2026 safe harbor, exempting offshore intra-group treasury funding from deemed-dividend tax (illustrative demo metadata, not tax advice)."
  };
  return {
    required_amount_usd: required,
    allocated_amount_usd: totalAllocated,
    duration_days: durationDays,
    solver_status: "OPTIMAL",
    feasibility_status: "optimal",
    total_cost_usd: totalCost,
    total_interest_cost_usd: totalInterest,
    total_fee_cost_usd: totalFees,
    total_fx_hedge_cost_usd: totalFxHedgeCost,
    hedged_total_cost_usd: hedgedTotalCost,
    hedged_savings_usd: hedgedSavings,
    hedged_savings_pct: hedgedSavingsPct,
    unhedged_fx_exposure_usd: unhedgedFxExposureUsd,
    fx_exposure_breakdown: fxExposureBreakdown,
    strategy_comparison: strategyComparison,
    alternative_label: altLabel,
    alternative_bank_only_cost_usd: altCost,
    alternative_interest_cost_usd: altInterest,
    alternative_fee_cost_usd: altFee,
    alternative_breakdown: altBreakdown,
    savings_usd: savings,
    savings_pct: savingsPct,
    allocations,
    excluded_sources: excluded,
    constraints: constraintsDesc,
    assumptions: baseAssumptions,
    tax_safe_harbor: taxSafeHarbor,
    explanation
  };
}
function verifyFundingPlan(params) {
  const required = roundMoney(params.required_amount_usd);
  const reportedCost = roundMoney(params.reported_total_cost_usd);
  const preMin = roundMoney(params.min_projected_balance_before_funding_usd);
  const reserve = roundMoney(params.min_reserve_usd);
  const issues = [];
  const checks = [];
  const allocSum = roundMoney(params.allocations.reduce((acc, a) => acc + roundMoney(toNum(a.allocated_amount_usd)), 0));
  const sumOk = Math.abs(allocSum - required) <= 0.01;
  checks.push({ check: "allocation_sum_matches_requirement", passed: sumOk, expected: required, actual: allocSum });
  if (!sumOk) {
    issues.push(`Allocation sum (USD ${formatMoney(allocSum)}) does not match required funding (USD ${formatMoney(required)}).`);
  }
  const capViolations = [];
  for (const a of params.allocations) {
    const code = String(a.source_code || "");
    const amt = roundMoney(toNum(a.allocated_amount_usd));
    if (amt < 0) capViolations.push(`${code} has negative allocation USD ${formatMoney(amt)}`);
    const lim = params.source_limits_by_code.get(code);
    if (lim !== void 0 && amt > roundMoney(lim) + 0.01) {
      capViolations.push(`${code} allocation USD ${formatMoney(amt)} exceeds limit USD ${formatMoney(lim)}`);
    }
  }
  const capOk = capViolations.length === 0;
  checks.push({ check: "source_capacity_limits", passed: capOk, violations: capViolations });
  if (!capOk) issues.push(...capViolations);
  let recalcInterest = 0;
  let recalcFees = 0;
  let recalcTotal = 0;
  let recalcHedgeCost = 0;
  const perSourceDiffs = [];
  const perSourceHedgeDiffs = [];
  for (const a of params.allocations) {
    const c = calculateSourceFundingCost({
      principal_usd: toNum(a.allocated_amount_usd),
      annual_interest_rate: toNum(a.annual_interest_rate),
      duration_days: params.duration_days,
      variable_fee_rate: toNum(a.variable_fee_rate),
      fixed_fee_usd: toNum(a.fixed_fee_usd)
    });
    recalcInterest = roundMoney(recalcInterest + c.interest_cost_usd);
    recalcFees = roundMoney(recalcFees + c.variable_fee_cost_usd + c.fixed_fee_usd);
    recalcTotal = roundMoney(recalcTotal + c.total_cost_usd);
    const reportedLine = roundMoney(toNum(a.total_cost_usd));
    if (Math.abs(reportedLine - c.total_cost_usd) > 0.02) {
      perSourceDiffs.push(`${String(a.source_code)}: reported ${reportedLine} vs recalculated ${c.total_cost_usd}`);
    }
    const inferredSourceCcy = {
      IC_SG: "SGD",
      IC_UK: "GBP",
      IC_EU: "EUR",
      IC_IN: "INR",
      IC_AE: "AED"
    };
    const sourceCode = String(a.source_code || "").toUpperCase();
    const fundingCcy = String(a.funding_currency || a.currency || inferredSourceCcy[sourceCode] || "USD").toUpperCase();
    const rateEntry = FX_FORWARD_HEDGE_RATES_ANNUAL[fundingCcy] || FX_FORWARD_HEDGE_RATES_ANNUAL.USD;
    const hedgeAnnualRate = a.fx_hedge_annual_rate !== void 0 ? toNum(a.fx_hedge_annual_rate) : fundingCcy === "USD" ? 0 : rateEntry.annual_rate;
    const hc = calculateFxHedgeCost({
      principal_usd: toNum(a.allocated_amount_usd),
      annual_hedge_rate: fundingCcy === "USD" ? 0 : hedgeAnnualRate,
      duration_days: params.duration_days
    });
    recalcHedgeCost = roundMoney(recalcHedgeCost + hc.hedge_cost_usd);
    if (a.fx_hedge_cost_usd !== void 0) {
      const reportedLineHedge = roundMoney(toNum(a.fx_hedge_cost_usd));
      if (Math.abs(reportedLineHedge - hc.hedge_cost_usd) > 0.01) {
        perSourceHedgeDiffs.push(`${String(a.source_code)}: reported hedge ${reportedLineHedge} vs recalculated ${hc.hedge_cost_usd}`);
      }
    }
  }
  const costOk = Math.abs(recalcTotal - reportedCost) <= 0.01 && perSourceDiffs.length === 0;
  checks.push({
    check: "independent_cost_recalculation",
    passed: costOk,
    recalculated_total_cost_usd: recalcTotal,
    reported_total_cost_usd: reportedCost,
    line_mismatches: perSourceDiffs
  });
  if (!costOk) {
    issues.push(
      `Cost verification mismatch: reported USD ${formatMoney(reportedCost)} vs independently calculated USD ${formatMoney(recalcTotal)}.`
    );
  }
  const recalcHedgedAllIn = roundMoney(recalcInterest + recalcFees + recalcHedgeCost);
  if (params.reported_fx_hedge_cost_usd !== void 0) {
    const repHedge = roundMoney(params.reported_fx_hedge_cost_usd);
    const hedgeOk = Math.abs(recalcHedgeCost - repHedge) <= 0.01 && perSourceHedgeDiffs.length === 0;
    checks.push({
      check: "fx_hedge_cost_recalculation",
      passed: hedgeOk,
      recalculated_fx_hedge_cost_usd: recalcHedgeCost,
      reported_fx_hedge_cost_usd: repHedge,
      line_mismatches: perSourceHedgeDiffs
    });
    if (!hedgeOk) {
      issues.push(
        `FX hedge cost mismatch: reported USD ${formatMoney(repHedge)} vs independently calculated USD ${formatMoney(recalcHedgeCost)}.`
      );
    }
  }
  if (params.reported_hedged_total_cost_usd !== void 0) {
    const repAllIn = roundMoney(params.reported_hedged_total_cost_usd);
    const allInOk = Math.abs(recalcHedgedAllIn - repAllIn) <= 0.01;
    checks.push({
      check: "hedged_all_in_cost_integrity",
      passed: allInOk,
      recalculated_hedged_all_in_usd: recalcHedgedAllIn,
      reported_hedged_all_in_usd: repAllIn
    });
    if (!allInOk) {
      issues.push(
        `Hedged all-in cost mismatch: reported USD ${formatMoney(repAllIn)} vs interest+fees+hedge USD ${formatMoney(recalcHedgedAllIn)}.`
      );
    }
  }
  let recalcHedgedSavings = null;
  if (params.alternative_bank_only_cost_usd !== void 0 && params.reported_hedged_savings_usd !== void 0) {
    const altCost = roundMoney(params.alternative_bank_only_cost_usd);
    recalcHedgedSavings = roundMoney(altCost - recalcHedgedAllIn);
    const repSavings = roundMoney(params.reported_hedged_savings_usd);
    const savOk = Math.abs(recalcHedgedSavings - repSavings) <= 0.01;
    checks.push({
      check: "net_risk_adjusted_savings_check",
      passed: savOk,
      recalculated_hedged_savings_usd: recalcHedgedSavings,
      reported_hedged_savings_usd: repSavings,
      alternative_bank_only_cost_usd: altCost
    });
    if (!savOk) {
      issues.push(
        `Net risk-adjusted savings mismatch: reported USD ${formatMoney(repSavings)} vs recalculated USD ${formatMoney(recalcHedgedSavings)}.`
      );
    }
  }
  const postMin = roundMoney(preMin + allocSum);
  const reserveOk = postMin >= reserve - 0.01;
  checks.push({
    check: "minimum_reserve_restored",
    passed: reserveOk,
    post_funding_min_balance_usd: postMin,
    min_reserve_usd: reserve
  });
  if (!reserveOk) {
    issues.push(
      `Post-funding balance (USD ${formatMoney(postMin)}) fails to restore minimum reserve (USD ${formatMoney(reserve)}).`
    );
  }
  const passed = issues.length === 0;
  return {
    verified: passed,
    status: passed ? "verified" : "rejected",
    recalculated_total_cost_usd: recalcTotal,
    recalculated_fx_hedge_cost_usd: recalcHedgeCost,
    recalculated_hedged_all_in_usd: recalcHedgedAllIn,
    recalculated_hedged_savings_usd: recalcHedgedSavings,
    post_funding_min_balance_usd: postMin,
    checks,
    issues,
    summary: passed ? `Independent verification PASSED all ${checks.length} checks. Unhedged cost USD ${formatMoney(recalcTotal)}, 30d FX hedge USD ${formatMoney(recalcHedgeCost)}, all-in hedged USD ${formatMoney(recalcHedgedAllIn)}; post-funding balance USD ${formatMoney(postMin)} restores minimum reserve.` : `Independent verification REJECTED plan with ${issues.length} issue(s): ${issues.join("; ")}`
  };
}
function calculateFxStress(params) {
  const amt = roundMoney(params.amount);
  const bRate = toNum(params.base_rate);
  const sRate = toNum(params.stress_rate);
  const hedge = Math.max(0, Math.min(1, toNum(params.hedge_ratio)));
  const durationDays = params.duration_days ?? 30;
  if (bRate <= 0 || sRate <= 0) throw new Error("Exchange rates must be strictly positive.");
  if (amt < 0) throw new Error("Exposure amount must be non-negative.");
  const baseValue = roundMoney(amt * bRate);
  const stressValue = roundMoney(amt * sRate);
  const absDiff = roundMoney(stressValue - baseValue);
  const pctDiff = baseValue > 0 ? roundTo(absDiff / baseValue * 100, 2) : 0;
  const unhedgedAmt = roundMoney(amt * (1 - hedge));
  const unhedgedImpact = roundMoney(unhedgedAmt * (sRate - bRate));
  const unhedgedImpactUsd = roundMoney(absDiff / bRate);
  const effectiveImpactUsd = roundMoney(unhedgedImpact / bRate);
  const quoteUpper = params.quote_currency.toUpperCase();
  const rateEntry = FX_FORWARD_HEDGE_RATES_ANNUAL[quoteUpper] || FX_FORWARD_HEDGE_RATES_ANNUAL.USD;
  const hedgeEst = calculateFxHedgeCost({
    principal_usd: amt,
    annual_hedge_rate: rateEntry.annual_rate,
    duration_days: durationDays
  });
  const ladder = [-10, -5, -2, 0, 2, 5, 8.15, 10, 15].map((shockPct) => {
    const r = roundTo(bRate * (1 + shockPct / 100), 4);
    const val = roundMoney(amt * r);
    const delta = roundMoney(val - baseValue);
    return {
      shock_pct: shockPct,
      rate: r,
      converted_value: val,
      delta_vs_base: delta,
      unhedged_pnl_local: delta,
      hedged_pnl_local: 0,
      effective_pnl_local: roundMoney(delta * (1 - hedge))
    };
  });
  return {
    mode: "single_pair",
    base_currency: params.base_currency.toUpperCase(),
    quote_currency: quoteUpper,
    exposure_amount: amt,
    hedge_ratio: hedge,
    base_rate: bRate,
    stress_rate: sRate,
    base_value: baseValue,
    stress_value: stressValue,
    absolute_difference: absDiff,
    percentage_difference: pctDiff,
    unhedged_impact: unhedgedImpact,
    unhedged_pnl_impact: absDiff,
    unhedged_pnl_impact_usd: unhedgedImpactUsd,
    hedged_pnl_impact: 0,
    hedged_pnl_impact_usd: 0,
    effective_pnl_impact: unhedgedImpact,
    effective_pnl_impact_usd: effectiveImpactUsd,
    estimated_hedge_cost_usd: hedgeEst.hedge_cost_usd,
    estimated_hedge_period_bps: hedgeEst.effective_period_bps,
    locked_forward_note: `100% hedged via ${durationDays}-day ${params.base_currency.toUpperCase()}/${quoteUpper} FX forward/swap (${hedgeEst.fx_hedge_annual_bps} bps ann. / USD ${formatMoney(hedgeEst.hedge_cost_usd)}) \u2014 FX P&L locked at $0.00.`,
    direction: absDiff > 0 ? "unfavorable" : absDiff < 0 ? "favorable" : "neutral",
    sensitivity_ladder: ladder,
    formula: `Converted Value = Exposure (${params.base_currency}) \xD7 Rate (${params.quote_currency}/${params.base_currency})`,
    is_synthetic_rate: true,
    disclaimer: "Illustrative synthetic exchange rates only \u2014 NOT live market quotations."
  };
}
function calculateBasketFxStress(params) {
  const hedgeRatio = Math.max(0, Math.min(1, toNum(params.hedge_ratio)));
  const durationDays = params.duration_days ?? 30;
  let totalNotionalUsd = 0;
  let totalUnhedgedPnlUsd = 0;
  let totalEffectivePnlUsd = 0;
  let totalHedgeCostUsd = 0;
  const legResults = params.legs.map((leg) => {
    const ccy = leg.currency.toUpperCase();
    const pair = leg.pair || `USD/${ccy}`;
    const amtUsd = roundMoney(leg.amount_usd);
    const bRate = toNum(leg.base_rate);
    const sRate = toNum(leg.stress_rate);
    if (bRate <= 0 || sRate <= 0) throw new Error(`Invalid rate for ${pair}.`);
    const baseLocal = roundMoney(amtUsd * bRate);
    const stressLocal = roundMoney(amtUsd * sRate);
    const localDiff = roundMoney(stressLocal - baseLocal);
    const shockPct = baseLocal > 0 ? roundTo(localDiff / baseLocal * 100, 2) : 0;
    const unhedgedPnlUsd = roundMoney(localDiff / bRate);
    const effectivePnlUsd = roundMoney(unhedgedPnlUsd * (1 - hedgeRatio));
    const rateEntry = FX_FORWARD_HEDGE_RATES_ANNUAL[ccy] || FX_FORWARD_HEDGE_RATES_ANNUAL.USD;
    const annualHedgeRate = leg.annual_hedge_rate !== void 0 ? toNum(leg.annual_hedge_rate) : rateEntry.annual_rate;
    const hc = calculateFxHedgeCost({
      principal_usd: amtUsd,
      annual_hedge_rate: annualHedgeRate,
      duration_days: leg.duration_days ?? durationDays
    });
    totalNotionalUsd = roundMoney(totalNotionalUsd + amtUsd);
    totalUnhedgedPnlUsd = roundMoney(totalUnhedgedPnlUsd + unhedgedPnlUsd);
    totalEffectivePnlUsd = roundMoney(totalEffectivePnlUsd + effectivePnlUsd);
    totalHedgeCostUsd = roundMoney(totalHedgeCostUsd + hc.hedge_cost_usd);
    return {
      source_code: leg.source_code,
      source_name: leg.source_name || leg.source_code,
      currency: ccy,
      pair,
      amount_usd: amtUsd,
      base_rate: bRate,
      stress_rate: sRate,
      shock_pct: shockPct,
      base_local_value: baseLocal,
      stress_local_value: stressLocal,
      local_impact: localDiff,
      unhedged_pnl_usd: unhedgedPnlUsd,
      hedged_pnl_usd: 0,
      effective_pnl_usd: effectivePnlUsd,
      fx_hedge_annual_bps: hc.fx_hedge_annual_bps,
      fx_hedge_period_bps: hc.effective_period_bps,
      fx_hedge_cost_usd: hc.hedge_cost_usd,
      direction: localDiff > 0 ? "unfavorable" : localDiff < 0 ? "favorable" : "neutral"
    };
  });
  const ladder = [-10, -5, -2, 0, 2, 5, 8.15, 10, 15].map((shockPct) => {
    const legDeltaUsd = roundMoney(
      legResults.reduce((acc, l) => {
        const shockedRate = roundTo(l.base_rate * (1 + shockPct / 100), 4);
        const baseLocal = roundMoney(l.amount_usd * l.base_rate);
        const shockLocal = roundMoney(l.amount_usd * shockedRate);
        return acc + roundMoney((shockLocal - baseLocal) / l.base_rate);
      }, 0)
    );
    return {
      shock_pct: shockPct,
      unhedged_pnl_usd: legDeltaUsd,
      hedged_pnl_usd: 0,
      effective_pnl_usd: roundMoney(legDeltaUsd * (1 - hedgeRatio))
    };
  });
  const unhedgedSavings = roundMoney(params.unhedged_interest_savings_usd ?? 5273.97);
  const netGuaranteedHedgedSavings = roundMoney(unhedgedSavings - totalHedgeCostUsd);
  const savingsWipeoutMultiple = unhedgedSavings > 0 && totalUnhedgedPnlUsd > 0 ? roundTo(totalUnhedgedPnlUsd / unhedgedSavings, 1) : 0;
  return {
    mode: "basket",
    preset: "active_funding_plan",
    base_currency: "USD",
    quote_currency: "USD",
    duration_days: durationDays,
    hedge_ratio: hedgeRatio,
    total_notional_usd: totalNotionalUsd,
    legs: legResults,
    unhedged_pnl_impact_usd: totalUnhedgedPnlUsd,
    hedged_pnl_impact_usd: 0,
    effective_pnl_impact_usd: totalEffectivePnlUsd,
    total_fx_hedge_cost_usd: totalHedgeCostUsd,
    unhedged_interest_savings_usd: unhedgedSavings,
    net_risk_adjusted_savings_usd: netGuaranteedHedgedSavings,
    savings_wipeout_multiple: savingsWipeoutMultiple,
    direction: totalUnhedgedPnlUsd > 0 ? "unfavorable" : totalUnhedgedPnlUsd < 0 ? "favorable" : "neutral",
    locked_forward_note: `100% hedged via ${durationDays}-day FX swaps (USD ${formatMoney(totalHedgeCostUsd)} total cost) \u2014 FX P&L locked at $0.00, protecting USD ${formatMoney(netGuaranteedHedgedSavings)} net savings vs bank.`,
    sensitivity_ladder: ladder,
    is_synthetic_rate: true,
    disclaimer: "Illustrative synthetic exchange rates & swap points only \u2014 NOT live market quotations."
  };
}
function convertCurrency(amount, fromCurrency, toCurrency, rate) {
  const amt = roundMoney(amount);
  if (rate <= 0) throw new Error("Conversion rate must be strictly positive.");
  return {
    from_currency: fromCurrency.toUpperCase(),
    to_currency: toCurrency.toUpperCase(),
    input_amount: amt,
    rate,
    converted_amount: roundMoney(amt * rate),
    is_synthetic_rate: true
  };
}
function evaluateFundingPlanCompliance(db, params) {
  const policies = [...db.policies].sort((a, b) => a.code.localeCompare(b.code));
  const checks = [];
  let overallPass = true;
  let highestApproval = "treasury_manager";
  const req = roundMoney(params.required_funding_usd);
  const minRes = roundMoney(params.entity_min_reserve_usd);
  const postMin = roundMoney(params.post_funding_min_balance_usd);
  const extCap = roundMoney(params.external_borrowing_limit_usd ?? 5e6);
  for (const pol of policies) {
    const threshold = pol.threshold_value;
    if (pol.rule_key === "max_intercompany_per_lender_usd") {
      const violators = params.allocations.filter(
        (a) => a.source_type === "intercompany" && roundMoney(toNum(a.allocated_amount_usd)) > threshold
      );
      const passed = violators.length === 0;
      checks.push({
        policy_code: pol.code,
        policy_name: pol.name,
        category: pol.category,
        rule: `Single-lender intercompany principal \u2264 USD ${formatMoney(threshold)}`,
        status: passed ? "PASS" : "FAIL",
        explanation: passed ? `All intercompany allocations are within the USD ${formatMoney(threshold)} single-lender limit.` : `Exceeded limit on: ${violators.map((v) => String(v.source_name)).join(", ")}.`,
        evidence: pol.summary,
        required_approval_level: pol.approval_level,
        is_internal_policy: true
      });
      if (!passed) overallPass = false;
    } else if (pol.rule_key === "enforce_min_cash_reserve") {
      const passed = postMin >= minRes;
      checks.push({
        policy_code: pol.code,
        policy_name: pol.name,
        category: pol.category,
        rule: `Post-funding projected cash \u2265 minimum reserve (USD ${formatMoney(minRes)})`,
        status: passed ? "PASS" : "FAIL",
        explanation: passed ? `Post-funding minimum projected balance (USD ${formatMoney(postMin)}) satisfies minimum reserve (USD ${formatMoney(minRes)}).` : `Post-funding minimum balance (USD ${formatMoney(postMin)}) remains below reserve (USD ${formatMoney(minRes)}).`,
        evidence: pol.summary,
        required_approval_level: pol.approval_level,
        is_internal_policy: true
      });
      if (!passed) overallPass = false;
    } else if (pol.rule_key === "prefer_internal_over_external") {
      const extUsed = roundMoney(
        params.allocations.filter((a) => a.source_type === "external_bank").reduce((acc, a) => acc + roundMoney(toNum(a.allocated_amount_usd)), 0)
      );
      const unusedIc = params.allocations.filter(
        (a) => a.source_type === "intercompany" && roundMoney(toNum(a.allocated_amount_usd)) < roundMoney(toNum(a.max_available_usd))
      );
      const passed = !(extUsed > 0 && unusedIc.length > 0);
      checks.push({
        policy_code: pol.code,
        policy_name: pol.name,
        category: pol.category,
        rule: "Exhaust lower-cost eligible internal pools before drawing external debt",
        status: passed ? "PASS" : "WARN",
        explanation: passed ? "Funding waterfall respected: lower-cost intercompany pools utilized before external borrowing." : `External bank used (USD ${formatMoney(extUsed)}) while intercompany capacity remains unused.`,
        evidence: pol.summary,
        required_approval_level: pol.approval_level,
        is_internal_policy: true
      });
    } else if (pol.rule_key === "approval_threshold_usd") {
      const needsApprover = req > threshold;
      if (needsApprover) highestApproval = "approver";
      checks.push({
        policy_code: pol.code,
        policy_name: pol.name,
        category: pol.category,
        rule: `Plans > USD ${formatMoney(threshold)} require authorized Approver sign-off`,
        status: needsApprover ? "REVIEW_REQUIRED" : "PASS",
        explanation: needsApprover ? `Funding plan (USD ${formatMoney(req)}) exceeds USD ${formatMoney(threshold)}; formal Approver review is mandatory prior to execution.` : `Funding plan (USD ${formatMoney(req)}) is within Treasury Manager threshold.`,
        evidence: pol.summary,
        required_approval_level: needsApprover ? "approver" : "treasury_manager",
        is_internal_policy: true
      });
    } else if (pol.rule_key === "max_external_bank_facility_usd") {
      const extUsed = roundMoney(
        params.allocations.filter((a) => a.source_type === "external_bank").reduce((acc, a) => acc + roundMoney(toNum(a.allocated_amount_usd)), 0)
      );
      const limit = Math.min(threshold, extCap);
      const passed = extUsed <= limit;
      checks.push({
        policy_code: pol.code,
        policy_name: pol.name,
        category: pol.category,
        rule: `External bank draw \u2264 USD ${formatMoney(limit)}`,
        status: passed ? "PASS" : "FAIL",
        explanation: passed ? `External borrowing (USD ${formatMoney(extUsed)}) is within the USD ${formatMoney(limit)} facility cap.` : `External borrowing (USD ${formatMoney(extUsed)}) exceeds USD ${formatMoney(limit)}.`,
        evidence: pol.summary,
        required_approval_level: pol.approval_level,
        is_internal_policy: true
      });
      if (!passed) overallPass = false;
    } else if (pol.rule_key === "max_unhedged_fx_exposure_usd") {
      const rates = getFxRateMap(db);
      let maxUnhedged = 0;
      let maxLabel = "None";
      const breaches = [];
      for (const ex of db.fxExposures) {
        const usdEq = ex.exposure_currency === "USD" ? ex.amount : roundMoney(ex.amount * (rates.get(`${ex.exposure_currency}/USD`) ?? 1));
        const unhedged = roundMoney(usdEq * (1 - ex.hedge_ratio));
        if (unhedged > maxUnhedged) {
          maxUnhedged = unhedged;
          maxLabel = `${ex.exposure_currency}/${ex.reporting_currency} (${ex.exposure_name})`;
        }
        if (unhedged > threshold) {
          breaches.push(`${ex.exposure_name} (USD ${formatMoneyInt(unhedged)})`);
        }
      }
      const passed = breaches.length === 0;
      checks.push({
        policy_code: pol.code,
        policy_name: pol.name,
        category: pol.category,
        rule: `Unhedged single-currency FX exposure review above USD ${formatMoney(threshold)}`,
        status: passed ? "PASS" : "WARN",
        explanation: passed ? `Largest unhedged FX exposure is ${maxLabel} at USD ${formatMoney(maxUnhedged)}, within the USD ${formatMoney(threshold)} threshold.` : `Threshold exceeded on: ${breaches.join(", ")}. Stress testing and risk review required.`,
        evidence: pol.summary,
        required_approval_level: pol.approval_level,
        is_internal_policy: true
      });
    }
  }
  const guardrails = [...db.regulatoryGuardrails || []].sort((a, b) => a.code.localeCompare(b.code));
  let hasBlock = false;
  let hasWarn = false;
  const org = db.organizations[0];
  const snrrEvent = db.financialEvents.find((ev) => ev.event_type === "snrr_sweep_deadline");
  for (const reg of guardrails) {
    if (reg.rule_key === "grctc_ibu_header_routing") {
      const permitted = new Set(org?.ibu_currencies || ["USD", "SGD", "GBP", "EUR", "AED"]);
      const invalidCcy = params.allocations.filter(
        (a) => toNum(a.allocated_amount_usd) > 0 && a.currency && !permitted.has(String(a.currency).toUpperCase())
      );
      const passed = invalidCcy.length === 0;
      const icUsed = params.allocations.filter((a) => a.source_type === "intercompany" && toNum(a.allocated_amount_usd) > 0);
      checks.push({
        policy_code: reg.code,
        policy_name: reg.name,
        category: reg.category,
        authority: reg.authority || "IFSCA",
        citation: reg.citation || "IFSCA GRCTC Framework, April 2025",
        jurisdiction: reg.jurisdiction || "GIFT-IFSC (India)",
        rule: `Centralize multi-currency sweeps via ${org?.treasury_hub_name || "Aurelia Treasury IFSC (GIFT City GRCTC)"} (${org?.ibu_header_account || "GIFT-IBU-HDR-USD-0001"})`,
        status: passed ? "PASS" : "BLOCK",
        explanation: passed ? `Routing uses IBU multi-currency header account ${org?.ibu_header_account || "GIFT-IBU-HDR-USD-0001"} in specified foreign currencies${icUsed.length > 0 ? ` (${icUsed.length} inter-IBU FCSS sweep(s) at ~6s STP)` : ""}.` : `Non-permitted currency detected for GRCTC pooling: ${invalidCcy.map((x) => String(x.currency)).join(", ")}.`,
        evidence: reg.summary,
        required_approval_level: reg.approval_level,
        is_internal_policy: false,
        is_regulatory_guardrail: true
      });
      if (!passed) {
        overallPass = false;
        hasBlock = true;
      }
    } else if (reg.rule_key === "block_onshore_inr_offshore_funding") {
      const onshoreViolations = params.allocations.filter((a) => {
        const amt = roundMoney(toNum(a.allocated_amount_usd));
        if (amt <= 0) return false;
        const code = String(a.source_code || "").toUpperCase();
        const ccy = String(a.currency || "").toUpperCase();
        return code.startsWith("IC_IN") || code === "IN" || ccy === "INR";
      });
      const passed = onshoreViolations.length === 0;
      checks.push({
        policy_code: reg.code,
        policy_name: reg.name,
        category: reg.category,
        authority: reg.authority || "RBI / FEMA",
        citation: reg.citation || "FEMA Onshore/Offshore Boundary Rules",
        jurisdiction: reg.jurisdiction || "India / Cross-Border",
        rule: "Block direct onshore INR (IN) cash funding of offshore USD shortfalls without FEMA ECB/remittance clearance",
        status: passed ? "PASS" : "BLOCK",
        explanation: passed ? "No onshore Indian subsidiary (IN / INR) balances allocated to offshore USD shortfall. Offshore foreign-currency IBU pools (SG/UK) used instead." : `BLOCKED: Onshore INR allocation detected (${onshoreViolations.map((v) => String(v.source_code)).join(", ")}). Requires FEMA ECB/remittance clearance before funding offshore USD shortfall.`,
        evidence: reg.summary,
        required_approval_level: reg.approval_level,
        is_internal_policy: false,
        is_regulatory_guardrail: true
      });
      if (!passed) {
        overallPass = false;
        hasBlock = true;
        highestApproval = "approver";
      }
    } else if (reg.rule_key === "snrr_30_working_day_sweep") {
      const elapsed = Number(snrrEvent?.metadata?.working_day_elapsed ?? 0);
      const limit = Number(snrrEvent?.metadata?.working_day_limit ?? reg.threshold_value ?? 30);
      const remaining = Math.max(0, limit - elapsed);
      let status = "PASS";
      if (elapsed > limit) status = "BLOCK";
      else if (elapsed >= 20) status = "WARN";
      if (status === "BLOCK") {
        overallPass = false;
        hasBlock = true;
        highestApproval = "approver";
      } else if (status === "WARN") {
        hasWarn = true;
      }
      checks.push({
        policy_code: reg.code,
        policy_name: reg.name,
        category: reg.category,
        authority: reg.authority || "IFSCA",
        citation: reg.citation || "IFSCA SNRR Circular dated 19 June 2026",
        jurisdiction: reg.jurisdiction || "GIFT-IFSC (India)",
        rule: `Remit non-administrative onshore SNRR business receipts to IBU USD account within ${limit} working days`,
        status,
        explanation: snrrEvent ? `INR 18.5M (~$220K eq.) receipt in ${String(snrrEvent.metadata?.source_account || "IN-SNRR-ONSHORE-0091")} is at Working Day ${elapsed} of ${limit} (${remaining} working day(s) remaining to sweep to ${String(snrrEvent.metadata?.target_account || "GIFT-IBU-HDR-USD-0001")}).` : "No pending non-administrative SNRR receipts approaching the 30-working-day repatriation deadline.",
        evidence: reg.summary,
        required_approval_level: reg.approval_level,
        is_internal_policy: false,
        is_regulatory_guardrail: true
      });
    }
  }
  return {
    overall_status: hasBlock ? "block" : !overallPass ? "fail" : highestApproval === "approver" ? "review_required" : hasWarn ? "warn" : "pass",
    all_hard_rules_passed: overallPass,
    required_approval_level: highestApproval,
    checks,
    disclaimer: "Compliance checks evaluate synthetic INTERNAL corporate treasury policies (POL-*) and synthetic GIFT-IFSC / FEMA demonstration guardrails (REG-*). Not certified legal or regulatory advice."
  };
}
function searchInternalPolicies(db, query, limit = 6) {
  const tokens = new Set(
    query.replace(/[,.]/g, " ").split(/\s+/).map((t) => t.toLowerCase()).filter((t) => t.length > 2)
  );
  const allPolicies = [...db.policies, ...db.regulatoryGuardrails || []];
  const scored = [];
  for (const p of allPolicies) {
    const haystack = `${p.code} ${p.name} ${p.category} ${p.citation || ""} ${p.summary} ${p.policy_text}`.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (haystack.includes(tok)) score++;
    }
    if (score > 0 || tokens.size === 0) scored.push({ score, p });
  }
  scored.sort((a, b) => b.score - a.score || a.p.code.localeCompare(b.p.code));
  return scored.slice(0, limit).map(({ score, p }) => ({
    code: p.code,
    name: p.name,
    category: p.category,
    summary: p.summary,
    policy_text: p.policy_text,
    approval_level: p.approval_level,
    version: p.version,
    authority: p.authority,
    citation: p.citation,
    jurisdiction: p.jurisdiction,
    is_internal_policy: p.is_internal_policy,
    is_regulatory_guardrail: Boolean(p.is_regulatory_guardrail),
    is_synthetic: true,
    match_score: score
  }));
}
function getLlmStatus() {
  return getGeminiRuntimeStatus();
}
function extractEntityCode(query, fallback) {
  if (fallback && ["US", "SG", "UK", "EU", "IN", "AE"].includes(fallback.toUpperCase())) {
    return fallback.toUpperCase();
  }
  const q = query.toUpperCase();
  const rules = [
    ["US", ["US ", "UNITED STATES", "AMERICA", "U.S."]],
    ["SG", ["SG ", "SINGAPORE", "APAC"]],
    ["UK", ["UK ", "BRITAIN", "UNITED KINGDOM", "GBP"]],
    ["EU", ["EU ", "EUROPE", "GERMANY", "EUR"]],
    ["IN", ["IN ", "INDIA", "GIFT", "IFSC", "INR"]],
    ["AE", ["AE ", "UAE", "MENA", "DUBAI", "AED"]]
  ];
  for (const [code, words] of rules) {
    if (words.some((w) => q.includes(w))) return code;
  }
  return "US";
}
function buildEffectiveSources(db, customLimits, customRates) {
  const limitsMap = /* @__PURE__ */ new Map();
  const sorted = [...db.fundingSources].sort((a, b) => a.priority_rank - b.priority_rank);
  const sources = sorted.map((r) => {
    const cap = customLimits && customLimits[r.code] !== void 0 ? roundMoney(customLimits[r.code]) : r.max_available_usd;
    const rate = customRates && customRates[r.code] !== void 0 ? toNum(customRates[r.code]) : r.annual_interest_rate;
    limitsMap.set(r.code, cap);
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      source_type: r.source_type,
      currency: r.currency,
      max_available_usd: cap,
      annual_interest_rate: rate,
      variable_fee_rate: r.variable_fee_rate,
      fixed_fee_usd: r.fixed_fee_usd,
      max_duration_days: r.max_duration_days,
      settlement_rail: r.settlement_rail,
      settlement_rail_code: r.settlement_rail_code,
      settlement_speed: r.settlement_speed,
      debit_ibu_account: r.debit_ibu_account,
      credit_ibu_account: r.credit_ibu_account,
      funding_currency: r.funding_currency,
      fx_pair: r.fx_pair,
      fx_hedge_annual_rate: r.fx_hedge_annual_rate,
      fx_hedge_annual_bps: r.fx_hedge_annual_bps,
      is_active: r.is_active
    };
  });
  return { sources, limitsMap };
}
function runMultiAgentInvestigation(db, params, emitEvent) {
  const entityCode = extractEntityCode(params.query, params.entity_code);
  const entity = db.entities.find((e) => e.code === entityCode) || db.entities[0];
  const horizonDays = params.horizon_days ?? 30;
  const durationDays = params.duration_days ?? 30;
  const fxStressRate = params.fx_stress_rate ?? 1.46;
  const triggeredBy = params.triggered_by || "manager@trezora.demo";
  const llm = getLlmStatus();
  const investigation = {
    id: newId("inv"),
    title: `${entity.code} Liquidity & Funding Investigation`,
    user_query: params.query,
    entity_code: entity.code,
    status: "running",
    execution_mode: llm.mode,
    llm_model: llm.model,
    plan_json: null,
    summary: null,
    recommendation_json: null,
    verification_status: null,
    compliance_status: null,
    retry_count: 0,
    triggered_by: triggeredBy,
    started_at: (/* @__PURE__ */ new Date()).toISOString(),
    completed_at: null,
    agent_runs: []
  };
  db.investigations.unshift(investigation);
  const emit = (event, payload) => {
    if (emitEvent) {
      emitEvent({
        event,
        investigation_id: investigation.id,
        timestamp: (/* @__PURE__ */ new Date()).toISOString(),
        ...payload
      });
    }
  };
  emit("investigation_started", {
    title: investigation.title,
    execution_mode: llm.mode,
    llm_model: llm.model,
    llm_detail: llm.detail,
    entity_code: entity.code
  });
  const agentSummaries = [];
  const runAgent = (agentName, fn) => {
    const ar = {
      id: newId("run"),
      investigation_id: investigation.id,
      agent_name: agentName,
      status: "running",
      attempt: 1,
      reasoning_summary: "",
      structured_output: {},
      evidence_refs: [],
      error_message: null,
      started_at: (/* @__PURE__ */ new Date()).toISOString(),
      completed_at: null,
      tool_logs: []
    };
    investigation.agent_runs.push(ar);
    emit("agent_started", { agent_name: agentName, agent_run_id: ar.id, attempt: 1 });
    const logTool = (toolName, toolInput, toolFn) => {
      emit("tool_started", { agent_name: agentName, tool_name: toolName, tool_input: toolInput });
      const start = Date.now();
      const out = toolFn();
      const durationMs = Math.max(1, Date.now() - start);
      const tlog = {
        id: newId("tl"),
        agent_run_id: ar.id,
        tool_name: toolName,
        tool_input: toolInput,
        tool_output: out,
        status: "error" in out ? "failed" : "completed",
        duration_ms: durationMs,
        error_message: typeof out.error === "string" ? out.error : null,
        executed_at: (/* @__PURE__ */ new Date()).toISOString()
      };
      ar.tool_logs.push(tlog);
      emit("tool_completed", {
        agent_name: agentName,
        tool_name: toolName,
        status: tlog.status,
        duration_ms: durationMs,
        error_message: tlog.error_message
      });
      return out;
    };
    const res = fn(logTool);
    ar.status = res.status;
    ar.reasoning_summary = res.reasoning;
    ar.structured_output = res.output;
    ar.evidence_refs = res.evidence_refs;
    ar.error_message = res.error_message ?? null;
    ar.completed_at = (/* @__PURE__ */ new Date()).toISOString();
    emit("agent_completed", {
      agent_name: ar.agent_name,
      agent_run_id: ar.id,
      status: ar.status,
      attempt: ar.attempt,
      reasoning_summary: ar.reasoning_summary,
      evidence_refs: ar.evidence_refs,
      error_message: ar.error_message
    });
    agentSummaries.push({
      agent_name: ar.agent_name,
      status: ar.status,
      reasoning_summary: ar.reasoning_summary,
      evidence_refs: ar.evidence_refs
    });
    return res.output;
  };
  const planObj = {
    objective: `Diagnose ${entity.code} liquidity over ${horizonDays}d, optimize minimum-cost funding, stress-test USD/SGD FX risk, verify policies, and independently validate calculations.`,
    target_entity_code: entity.code,
    horizon_days: horizonDays,
    duration_days: durationDays,
    fx_stress_pair: "USD/SGD",
    fx_stress_rate: fxStressRate,
    planned_agents: [
      "Cash Flow Agent",
      "Liquidity Agent",
      "FX Risk Agent",
      "Funding Agent",
      "Optimization Agent",
      "Compliance Agent",
      "Verification Agent",
      "Reporting Agent"
    ],
    rationale: "Sequential multi-agent orchestration separating discovery, deterministic calculation, optimization, policy checks, and independent verification."
  };
  investigation.plan_json = planObj;
  runAgent("Treasury Manager Agent", () => ({
    status: "completed",
    reasoning: `Created structured investigation plan for ${entity.code} (${horizonDays}-day horizon, ${durationDays}-day funding term). Dispatching Cash Flow, Liquidity, and FX Risk specialist agents.`,
    output: planObj,
    evidence_refs: ["investigation_plan", `entity:${entity.code}`]
  }));
  const cfFlows = db.cashFlows.filter((cf) => cf.entity_id === entity.id && cf.day_offset <= horizonDays);
  const cfTxns = db.transactions.filter((t) => t.entity_id === entity.id).slice(0, 12);
  const cfOutflows = cfFlows.filter((c) => c.amount_usd < 0).sort((a, b) => a.amount_usd - b.amount_usd);
  const totalOut = roundMoney(cfOutflows.reduce((s, c) => s + Math.abs(c.amount_usd), 0));
  const totalIn = roundMoney(cfFlows.filter((c) => c.amount_usd > 0).reduce((s, c) => s + c.amount_usd, 0));
  runAgent("Cash Flow Agent", (logTool) => {
    const out = logTool("get_cash_flow_records", { entity_code: entity.code, horizon_days: horizonDays }, () => ({
      entity_name: entity.name,
      scheduled_flows_count: cfFlows.length,
      historical_sample_count: cfTxns.length,
      total_scheduled_inflows_usd: totalIn,
      total_scheduled_outflows_usd: totalOut,
      major_outflows: cfOutflows.slice(0, 4).map((o) => ({ day: o.day_offset, category: o.category, amount_usd: o.amount_usd }))
    }));
    const topOut = cfOutflows.slice(0, 4).map((o) => `Day ${o.day_offset} ${o.category} (-USD ${formatMoneyInt(Math.abs(o.amount_usd))})`).join(", ");
    return {
      status: "completed",
      reasoning: `Examined ${cfFlows.length} scheduled cash flows and ${cfTxns.length} recent historical transactions for ${entity.name}. Total outflows: USD ${formatMoney(totalOut)}; inflows: USD ${formatMoney(totalIn)}. Key outflows: ${topOut || "None"}.`,
      output: out,
      evidence_refs: [`cash_flows:${entity.code}`, `txns:${entity.code}`]
    };
  });
  const fc = forecastEntityLiquidity(db, entity, horizonDays);
  const summary = computeGlobalTreasurySummary(db, horizonDays);
  const surplusEntities = summary.cash_by_entity.filter((e) => e.surplus_usd > 0).sort((a, b) => b.surplus_usd - a.surplus_usd);
  runAgent("Liquidity Agent", (logTool) => {
    const out = logTool("evaluate_entity_liquidity", { entity_code: entity.code, horizon_days: horizonDays }, () => ({
      group_global_cash_usd: summary.total_global_cash_usd,
      group_total_obligations_usd: summary.total_obligations_usd,
      group_net_position_usd: summary.net_liquidity_position_usd,
      surplus_entities: surplusEntities,
      summary_forecast: { ...fc, timeline: void 0 }
    }));
    const surpDesc = surplusEntities.slice(0, 3).map((e) => `${e.code} (+USD ${formatMoneyInt(e.surplus_usd)})`).join(", ");
    const reasoning = fc.required_funding_usd > 0 ? `Global group cash is USD ${formatMoneyInt(summary.total_global_cash_usd)} vs obligations USD ${formatMoneyInt(summary.total_obligations_usd)} (net surplus USD ${formatMoneyInt(summary.net_liquidity_position_usd)}). However, ${fc.entity_code} breaches its USD ${formatMoneyInt(fc.min_reserve_usd)} reserve on Day ${fc.first_breach_day} (shortfall USD ${formatMoneyInt(fc.first_breach_shortfall_usd)}) and reaches USD ${formatMoneyInt(fc.min_projected_balance_usd)} on Day ${fc.min_balance_day}, requiring USD ${formatMoneyInt(fc.required_funding_usd)} total funding. Surplus entities detected: ${surpDesc}.` : `${fc.entity_code} maintains minimum balance USD ${formatMoneyInt(fc.min_projected_balance_usd)} above reserve USD ${formatMoneyInt(fc.min_reserve_usd)}. Surplus peers: ${surpDesc}.`;
    return {
      status: "completed",
      reasoning,
      output: out,
      evidence_refs: [`forecast:${fc.entity_code}`, "global_treasury_summary"]
    };
  });
  const fx = calculateFxStress({
    amount: 35e5,
    base_currency: "USD",
    quote_currency: "SGD",
    base_rate: getFxRateMap(db).get("USD/SGD") ?? 1.35,
    stress_rate: fxStressRate
  });
  runAgent("FX Risk Agent", (logTool) => {
    const out = logTool("run_fx_stress_test", { base_currency: "USD", quote_currency: "SGD", amount: 35e5, stress_rate: fxStressRate }, () => fx);
    return {
      status: "completed",
      reasoning: `Stress-tested USD ${formatMoneyInt(fx.exposure_amount)} synthetic FX exposure at USD/SGD base ${fx.base_rate} \u2192 stress ${fx.stress_rate}: SGD ${formatMoneyInt(fx.base_value)} \u2192 SGD ${formatMoneyInt(fx.stress_value)} (${formatSigned(fx.absolute_difference, 0)} SGD, ${formatSigned(fx.percentage_difference, 2)}%). Illustrative synthetic rates only.`,
      output: out,
      evidence_refs: ["fx_quote:USD/SGD", "fx_exposure:US_SG"]
    };
  });
  const { sources, limitsMap } = buildEffectiveSources(db, params.custom_source_limits);
  runAgent("Funding Agent", (logTool) => {
    const out = logTool("list_available_funding_sources", { custom_source_limits: params.custom_source_limits || {} }, () => ({
      count: sources.length,
      sources
    }));
    const parts = sources.map(
      (s) => `${s.name} (cap USD ${formatMoneyInt(s.max_available_usd)}, ${(s.annual_interest_rate * 100).toFixed(2)}% APR, ${(toNum(s.variable_fee_rate) * 100).toFixed(2)}% fee)`
    );
    return {
      status: "completed",
      reasoning: `Evaluated ${sources.length} active funding sources for potential allocation: ${parts.join("; ")}.`,
      output: out,
      evidence_refs: ["funding_sources"]
    };
  });
  const finalOpt = optimizeFunding({
    required_amount_usd: fc.required_funding_usd,
    sources,
    duration_days: durationDays,
    entity_borrowing_limit_usd: entity.borrowing_limit_usd
  });
  let policyIntervention = null;
  if (fc.required_funding_usd > 0) {
    const draftReq = roundMoney(fc.required_funding_usd);
    const draftSgAmt = roundMoney(Math.min(draftReq, 25e5));
    const draftUkAmt = roundMoney(Math.max(0, draftReq - draftSgAmt));
    const draftInAmt = 0;
    const v1Allocations = [
      {
        source_code: "IC_SG",
        source_name: "Singapore Entity Intercompany Pool (Draft v1)",
        source_type: "intercompany",
        currency: "USD",
        funding_currency: "SGD",
        allocated_amount_usd: draftSgAmt,
        max_available_usd: 2e6
      },
      {
        source_code: "IC_UK",
        source_name: "UK Entity Intercompany Pool (Draft v1)",
        source_type: "intercompany",
        currency: "USD",
        funding_currency: "GBP",
        allocated_amount_usd: draftUkAmt,
        max_available_usd: 2e6
      },
      {
        source_code: "IC_IN",
        source_name: "India Onshore Entity Cash Pool (Candidate Check)",
        source_type: "intercompany",
        currency: "INR",
        funding_currency: "INR",
        allocated_amount_usd: Math.max(draftInAmt, 25e4),
        max_available_usd: 2e6
      }
    ];
    runAgent("Optimization Agent", (logTool) => {
      const out = logTool(
        "draft_unconstrained_plan_v1",
        { required_amount_usd: draftReq, duration_days: durationDays, attempt: 1, constraints_enforced: false },
        () => ({
          plan_version: "v1_draft_unconstrained",
          allocations: v1Allocations,
          note: "Initial cheapest-draft proposal before hard policy & FEMA guardrail enforcement."
        })
      );
      return {
        status: "completed",
        reasoning: `Candidate Plan v1 (unconstrained draft): IC_SG USD ${formatMoneyInt(draftSgAmt)} + IC_UK USD ${formatMoneyInt(draftUkAmt)}, evaluating onshore IN entity INR cash (USD 250,000 candidate) without FX swaps. Sending to Compliance Agent.`,
        output: out,
        evidence_refs: ["candidate_plan_v1", "unconstrained_draft"]
      };
    });
    const v1Compliance = evaluateFundingPlanCompliance(db, {
      required_funding_usd: draftReq,
      allocations: v1Allocations,
      entity_min_reserve_usd: entity.min_cash_reserve_usd,
      post_funding_min_balance_usd: roundMoney(fc.min_projected_balance_usd + draftReq),
      external_borrowing_limit_usd: entity.borrowing_limit_usd
    });
    const blockedChecks = v1Compliance.checks.filter((c) => c.status === "BLOCK" || c.status === "FAIL");
    const blockedRules = blockedChecks.map((c) => ({
      policy_code: c.policy_code,
      policy_name: c.policy_name,
      status: c.status,
      reason: c.explanation,
      citation: "citation" in c ? c.citation : void 0
    }));
    const v2SgAmt = finalOpt.allocations.find((a) => a.source_code === "IC_SG")?.allocated_amount_usd ?? 0;
    const v2UkAmt = finalOpt.allocations.find((a) => a.source_code === "IC_UK")?.allocated_amount_usd ?? 0;
    const v2ExtAmt = finalOpt.allocations.find((a) => a.source_code === "EXT_BANK")?.allocated_amount_usd ?? 0;
    policyIntervention = {
      intercepted: blockedChecks.length > 0,
      status: "POLICY_INTERCEPTED_REPLANNED",
      badge: "Policy Intercepted \u2192 Re-Planned",
      blocked_rules: blockedRules,
      attempt_blocked: 1,
      attempt_resolved: 2,
      before_plan: {
        version: "Candidate Plan v1 (Blocked Draft)",
        ic_sg_usd: draftSgAmt,
        ic_uk_usd: draftUkAmt,
        ic_in_inr_candidate_usd: 25e4,
        fx_hedge_status: "Unhedged (0% FX swaps)",
        fx_hedge_cost_usd: 0,
        compliance_status: v1Compliance.overall_status.toUpperCase(),
        violations: blockedChecks.map((c) => `${c.policy_code}: ${c.status}`)
      },
      after_plan: {
        version: `Candidate Plan v2 (Enforced + ${durationDays}d FX Hedge)`,
        ic_sg_usd: v2SgAmt,
        ic_uk_usd: v2UkAmt,
        ext_bank_usd: v2ExtAmt,
        ic_in_inr_candidate_usd: 0,
        fx_hedge_status: `100% hedged (${durationDays}d FX swaps)`,
        fx_hedge_cost_usd: finalOpt.total_fx_hedge_cost_usd,
        hedged_all_in_cost_usd: finalOpt.hedged_total_cost_usd,
        net_savings_vs_bank_usd: finalOpt.hedged_savings_usd,
        compliance_status: "PASS"
      },
      replan_reason: "POL-IC-001 capped IC_SG at USD 2.0M and REG-FEMA-002 blocked direct onshore IN (INR) cash funding of an offshore USD shortfall. Re-routed to offshore IBU pools (SG/UK) with 30-day FX forward hedge lock."
    };
    investigation.retry_count = 1;
    runAgent("Compliance Agent", (logTool) => {
      const out = logTool(
        "evaluate_candidate_plan_v1",
        { plan_version: "v1_draft_unconstrained", entity_code: entity.code },
        () => ({
          overall_status: v1Compliance.overall_status,
          blocked_rules: blockedRules,
          action: "POLICY_INTERVENTION"
        })
      );
      return {
        status: "blocked",
        reasoning: `BLOCKED Candidate Plan v1: ${blockedChecks.map((c) => `${c.policy_code} (${c.status})`).join(", ")}. IC_SG USD ${formatMoneyInt(draftSgAmt)} exceeds USD 2.0M lender cap and onshore IN (INR) cash requires FEMA ECB/remittance clearance. Escalating to Treasury Manager Agent for auto-replan.`,
        output: out,
        evidence_refs: blockedChecks.map((c) => c.policy_code)
      };
    });
    emit("policy_intervention", {
      agent_name: "Compliance Agent",
      status: "POLICY_INTERVENTION",
      severity: "warning",
      attempt: 1,
      blocked_rules: blockedRules,
      policy_intervention: policyIntervention,
      summary: `Policy Intercepted \u2192 Auto Re-Plan triggered (${blockedChecks.map((c) => c.policy_code).join(", ")}).`
    });
    runAgent("Treasury Manager Agent", () => ({
      status: "completed",
      reasoning: `Received policy block from Compliance Agent (${blockedChecks.map((c) => c.policy_code).join(", ")}). Re-invoking Optimization Agent with hard constraints: IC_SG <= USD 2,000,000, exclude onshore IN/INR pool, and lock ${durationDays}-day FX forward swaps.`,
      output: {
        action: "dispatch_constrained_replan",
        attempt: 2,
        enforced_constraints: ["POL-IC-001: IC_SG <= $2.0M", "REG-FEMA-002: Exclude IN/INR", "FX Hedge: 100% 30d forward swaps"]
      },
      evidence_refs: ["self_correction_loop", "retry_1"]
    }));
  }
  const opt = finalOpt;
  const okOpt = opt.solver_status === "OPTIMAL" || opt.solver_status === "FEASIBLE";
  runAgent("Optimization Agent", (logTool) => {
    const out = logTool(
      "optimize_funding_min_cost",
      {
        required_amount_usd: fc.required_funding_usd,
        duration_days: durationDays,
        entity_code: entity.code,
        plan_version: fc.required_funding_usd > 0 ? "v2_enforced_hedged" : "v1",
        attempt: fc.required_funding_usd > 0 ? 2 : 1
      },
      () => opt
    );
    return {
      status: okOpt ? "completed" : "failed",
      reasoning: fc.required_funding_usd > 0 ? `Candidate Plan v2 (re-planned & hedged): ${opt.explanation}` : opt.explanation,
      output: out,
      evidence_refs: ["min_cost_solver", "fx_forward_hedge_model"],
      error_message: okOpt ? null : opt.explanation
    };
  });
  const postMin = roundMoney(fc.min_projected_balance_usd + opt.allocated_amount_usd);
  const compliance = evaluateFundingPlanCompliance(db, {
    required_funding_usd: opt.required_amount_usd,
    allocations: opt.allocations,
    entity_min_reserve_usd: entity.min_cash_reserve_usd,
    post_funding_min_balance_usd: postMin,
    external_borrowing_limit_usd: entity.borrowing_limit_usd
  });
  runAgent("Compliance Agent", (logTool) => {
    const out = logTool(
      "evaluate_internal_policies",
      { required_amount_usd: opt.required_amount_usd, entity_code: entity.code, allocations_count: opt.allocations.length, plan_version: "v2_enforced_hedged" },
      () => compliance
    );
    return {
      status: "completed",
      reasoning: `Re-evaluated Candidate Plan v2 across ${compliance.checks.length} policies & GIFT-IFSC/FEMA guardrails. Hard policy blocks resolved (POL-IC-001 PASS, REG-FEMA-002 PASS, REG-GRCTC-001 PASS). Overall status: ${compliance.overall_status.toUpperCase()}; required approval level: ${compliance.required_approval_level}.`,
      output: out,
      evidence_refs: compliance.checks.map((c) => c.policy_code)
    };
  });
  const verification = okOpt ? verifyFundingPlan({
    required_amount_usd: opt.required_amount_usd,
    allocations: opt.allocations,
    reported_total_cost_usd: opt.total_cost_usd,
    duration_days: durationDays,
    min_projected_balance_before_funding_usd: fc.min_projected_balance_usd,
    min_reserve_usd: entity.min_cash_reserve_usd,
    source_limits_by_code: limitsMap,
    reported_fx_hedge_cost_usd: opt.total_fx_hedge_cost_usd,
    reported_hedged_total_cost_usd: opt.hedged_total_cost_usd,
    reported_hedged_savings_usd: opt.hedged_savings_usd,
    alternative_bank_only_cost_usd: opt.alternative_bank_only_cost_usd
  }) : {
    verified: false,
    status: "rejected",
    recalculated_total_cost_usd: 0,
    post_funding_min_balance_usd: fc.min_projected_balance_usd,
    checks: [],
    issues: [`Optimizer returned non-feasible status: ${opt.solver_status}`],
    summary: `Verification rejected plan because solver status is ${opt.solver_status}.`
  };
  runAgent("Verification Agent", (logTool) => {
    const out = logTool(
      "independent_verify_funding_plan",
      {
        required_amount_usd: opt.required_amount_usd,
        reported_total_cost_usd: opt.total_cost_usd,
        reported_hedged_total_cost_usd: opt.hedged_total_cost_usd,
        duration_days: durationDays,
        entity_code: entity.code
      },
      () => verification
    );
    return {
      status: verification.verified ? "completed" : "failed",
      reasoning: verification.summary,
      output: out,
      evidence_refs: ["round_half_up_cost_recalc", "fx_hedge_cost_check", "reserve_restoration_check"],
      error_message: verification.verified ? null : verification.summary
    };
  });
  const fp = {
    id: newId("fp"),
    investigation_id: investigation.id,
    entity_id: entity.id,
    entity_code: entity.code,
    plan_name: `${entity.code} ${durationDays}-Day Optimal Funding Plan (${investigation.id.slice(-6)})`,
    required_amount_usd: opt.required_amount_usd,
    allocated_amount_usd: opt.allocated_amount_usd,
    duration_days: durationDays,
    total_cost_usd: opt.total_cost_usd,
    alternative_cost_usd: opt.alternative_bank_only_cost_usd,
    savings_usd: opt.savings_usd,
    solver_status: opt.solver_status,
    feasibility_status: opt.feasibility_status,
    assumptions_json: opt.assumptions,
    constraints_json: opt.constraints,
    explanation: opt.explanation,
    verification_passed: verification.verified,
    allocations: opt.allocations.map((a) => ({
      funding_source_id: a.funding_source_id,
      source_code: a.source_code,
      source_name: a.source_name,
      source_type: a.source_type,
      allocated_amount_usd: a.allocated_amount_usd,
      annual_interest_rate: a.annual_interest_rate,
      variable_fee_rate: a.variable_fee_rate,
      fixed_fee_usd: a.fixed_fee_usd,
      interest_cost_usd: a.interest_cost_usd,
      variable_fee_cost_usd: a.variable_fee_cost_usd,
      total_cost_usd: a.total_cost_usd,
      settlement_rail: a.settlement_rail,
      settlement_rail_code: a.settlement_rail_code,
      settlement_speed: a.settlement_speed,
      debit_ibu_account: a.debit_ibu_account,
      credit_ibu_account: a.credit_ibu_account
    })),
    created_at: (/* @__PURE__ */ new Date()).toISOString()
  };
  db.fundingPlans.unshift(fp);
  let approvalId = null;
  if (params.auto_submit_approval && verification.verified) {
    const ap = {
      id: newId("apr"),
      investigation_id: investigation.id,
      funding_plan_id: fp.id,
      entity_id: entity.id,
      entity_code: entity.code,
      title: `Approve ${entity.code} USD ${formatMoneyInt(opt.required_amount_usd)} Funding Allocation`,
      proposed_action: opt.explanation,
      financial_rationale: `100% FX-hedged plan saves USD ${formatMoney(opt.hedged_savings_usd ?? opt.savings_usd)} (${(opt.hedged_savings_pct ?? opt.savings_pct).toFixed(2)}%) net vs ${opt.alternative_label}.`,
      estimated_cost_usd: opt.total_cost_usd,
      required_funding_usd: opt.required_amount_usd,
      risk_assessment: `FX watch: USD/SGD stress impact ${formatSigned(fx.absolute_difference, 0)} SGD (${formatSigned(fx.percentage_difference, 2)}%). Self-corrected via policy intervention loop.`,
      compliance_status: compliance.overall_status,
      verification_status: verification.status,
      required_approval_level: opt.required_amount_usd > 1e6 ? "approver" : compliance.required_approval_level,
      status: "pending",
      allocation_summary_json: opt.allocations,
      evidence_json: {
        investigation_id: investigation.id,
        funding_plan_id: fp.id,
        verification_checks: verification.checks,
        policy_checks: compliance.checks,
        policy_intervention: policyIntervention
      },
      requested_by: triggeredBy,
      reviewed_by: null,
      reviewer_comments: null,
      requested_at: (/* @__PURE__ */ new Date()).toISOString(),
      decided_at: null
    };
    db.approvals.unshift(ap);
    approvalId = ap.id;
  }
  let execSummary = `TREZORA AI completed investigation ${investigation.id} for ${entity.code}. Projected liquidity deficit: USD ${formatMoney(fc.required_funding_usd)} (reserve breach Day ${fc.first_breach_day ?? "N/A"}). ` + (policyIntervention ? `Policy intervention intercepted Candidate Plan v1 (POL-IC-001, REG-FEMA-002) and auto-replanned to compliant, 100% FX-hedged Candidate Plan v2. ` : "") + `${opt.explanation} FX stress (${fx.base_rate}\u2192${fx.stress_rate} USD/SGD): SGD ${formatMoneyInt(fx.base_value)} \u2192 SGD ${formatMoneyInt(fx.stress_value)} (${formatSigned(fx.percentage_difference, 2)}%). Compliance: ${compliance.overall_status.toUpperCase()} | Verification: ${verification.status.toUpperCase()}.`;
  const qLow = params.query.toLowerCase();
  let leadAnswer = "";
  if (/(fx|sgd|currency|exchange|rate)/.test(qLow)) {
    leadAnswer = `FX Stress Impact: Moving USD/SGD from ${fx.base_rate} to ${fx.stress_rate} shifts the equivalent obligation from SGD ${formatMoneyInt(fx.base_value)} to SGD ${formatMoneyInt(fx.stress_value)} (${formatSigned(fx.absolute_difference, 0)} SGD, ${formatSigned(fx.percentage_difference, 2)}%).`;
  } else if (/(verif|compli|policy|approv|who can)/.test(qLow)) {
    const passed = verification.checks.filter((c) => c.passed).length;
    leadAnswer = `Governance Status: Verification is ${verification.status.toUpperCase()} (${passed}/${verification.checks.length} checks passed) and compliance is ${compliance.overall_status.toUpperCase()}. Funding above USD 1,000,000 requires sign-off by the 'approver' role (administrators and submitters cannot approve).`;
  } else if (/(save|saving|bank|cost|cheap|efficien|optim|strategy|singapore|cap)/.test(qLow)) {
    leadAnswer = `Funding Cost Comparison: ${opt.explanation}`;
  } else if (/(why|short|deficit|breach|gap)/.test(qLow)) {
    leadAnswer = `Root Cause: ${entity.code} hits a reserve breach on Day ${fc.first_breach_day ?? "N/A"} (lowest projected balance USD ${formatMoney(fc.min_projected_balance_usd)} vs minimum reserve), creating a USD ${formatMoney(fc.required_funding_usd)} funding requirement despite positive group-wide surplus.`;
  }
  if (leadAnswer) execSummary = `${leadAnswer}

Full Investigation: ${execSummary}`;
  runAgent("Reporting Agent", () => ({
    status: "completed",
    reasoning: execSummary,
    output: {
      funding_plan_id: fp.id,
      approval_id: approvalId,
      required_funding_usd: opt.required_amount_usd,
      total_cost_usd: opt.total_cost_usd,
      hedged_total_cost_usd: opt.hedged_total_cost_usd,
      total_fx_hedge_cost_usd: opt.total_fx_hedge_cost_usd,
      savings_usd: opt.savings_usd,
      hedged_savings_usd: opt.hedged_savings_usd,
      policy_intervention: Boolean(policyIntervention),
      verification_status: verification.status,
      compliance_status: compliance.overall_status
    },
    evidence_refs: [`funding_plan:${fp.id}`, ...policyIntervention ? ["policy_intervention_resolved"] : []]
  }));
  investigation.status = approvalId ? "awaiting_approval" : verification.verified ? "completed" : "failed";
  investigation.summary = execSummary;
  investigation.verification_status = verification.status;
  investigation.compliance_status = compliance.overall_status;
  investigation.recommendation_json = {
    funding_plan_id: fp.id,
    approval_id: approvalId,
    optimization: opt,
    fx_stress: fx,
    compliance,
    verification,
    policy_intervention: policyIntervention,
    liquidity_summary: { ...fc, timeline: void 0 }
  };
  investigation.completed_at = (/* @__PURE__ */ new Date()).toISOString();
  recordAudit({
    actor: triggeredBy,
    event_type: "ai_investigation_completed",
    resource_type: "investigation",
    resource_id: investigation.id,
    investigation_id: investigation.id,
    new_state: {
      status: investigation.status,
      execution_mode: llm.mode,
      funding_plan_id: fp.id,
      retry_count: investigation.retry_count,
      verification_status: verification.status,
      compliance_status: compliance.overall_status
    },
    details: execSummary.slice(0, 500),
    calculation_snapshot: {
      required_funding_usd: opt.required_amount_usd,
      total_cost_usd: opt.total_cost_usd,
      hedged_total_cost_usd: opt.hedged_total_cost_usd,
      savings_usd: opt.savings_usd,
      hedged_savings_usd: opt.hedged_savings_usd
    }
  });
  emit("investigation_completed", {
    status: investigation.status,
    funding_plan_id: fp.id,
    approval_id: approvalId,
    verification_status: investigation.verification_status,
    compliance_status: investigation.compliance_status,
    retry_count: investigation.retry_count,
    policy_intervention: policyIntervention,
    summary: execSummary
  });
  return {
    investigation_id: investigation.id,
    title: investigation.title,
    status: investigation.status,
    execution_mode: investigation.execution_mode,
    llm_model: investigation.llm_model,
    llm_detail: llm.detail,
    summary: execSummary,
    executive_summary: execSummary,
    funding_plan_id: fp.id,
    approval_id: approvalId,
    verification_status: investigation.verification_status,
    compliance_status: investigation.compliance_status,
    retry_count: investigation.retry_count,
    policy_intervention: policyIntervention,
    optimization: opt,
    compliance,
    verification,
    fx_stress: fx,
    agent_runs: investigation.agent_runs,
    recommendation: investigation.recommendation_json,
    agent_summaries: agentSummaries
  };
}
function answerCopilotQuery(db, question) {
  const q = question.toLowerCase().trim();
  const toolCalls = [];
  const evidence = [];
  const dataPayload = {};
  let answer = "";
  if (/(sgd|fx|exchange|currency|rate)/.test(q)) {
    const fx = calculateFxStress({
      amount: 35e5,
      base_currency: "USD",
      quote_currency: "SGD",
      base_rate: getFxRateMap(db).get("USD/SGD") ?? 1.35,
      stress_rate: 1.46
    });
    toolCalls.push({
      tool: "run_fx_stress_test",
      input: { pair: "USD/SGD", amount: 35e5, stress_rate: 1.46 },
      output_summary: `Base SGD ${formatMoneyInt(fx.base_value)} -> Stress SGD ${formatMoneyInt(fx.stress_value)}`
    });
    evidence.push("fx_quote:USD/SGD (synthetic)", "fx_exposure:US_SG_3.5M");
    dataPayload.fx_stress = fx;
    answer = `For the tracked **USD 3,500,000** exposure (illustrative synthetic rates, NOT live quotes):
- At the **base rate** (\`1 USD = ${fx.base_rate} SGD\`): **SGD ${formatMoney(fx.base_value)}** (SGD ${(fx.base_value / 1e6).toFixed(3)}M)
- At the **stress rate** (\`1 USD = ${fx.stress_rate} SGD\`): **SGD ${formatMoney(fx.stress_value)}** (SGD ${(fx.stress_value / 1e6).toFixed(3)}M)
- **Impact:** **+SGD ${formatMoney(fx.absolute_difference)}** (**${formatSigned(fx.percentage_difference, 2)}%** unfavorable payable revaluation).`;
  } else if (/(cheapest|funding source|save|intercompany|optimal|recommendation|latest funding)/.test(q)) {
    const usEnt = db.entities.find((e) => e.code === "US");
    const fc = forecastEntityLiquidity(db, usEnt, 30);
    const req = fc.required_funding_usd || 35e5;
    const { sources } = buildEffectiveSources(db);
    const opt = optimizeFunding({ required_amount_usd: req, sources, duration_days: 30, entity_borrowing_limit_usd: usEnt.borrowing_limit_usd });
    toolCalls.push({ tool: "list_available_funding_sources", input: {}, output_summary: `${sources.length} active sources` });
    toolCalls.push({
      tool: "optimize_funding_min_cost",
      input: { required_amount_usd: req, duration_days: 30 },
      output_summary: `Total cost USD ${formatMoney(opt.total_cost_usd)} vs bank-only USD ${formatMoney(opt.alternative_bank_only_cost_usd)}`
    });
    evidence.push("funding_sources", "min_cost_solver", "cost_model:ACT/365");
    dataPayload.optimization = opt;
    const cheapest = [...sources].sort((a, b) => a.annual_interest_rate - b.annual_interest_rate)[0];
    const allocLines = opt.allocations.filter((a) => a.allocated_amount_usd > 0).map(
      (a) => `- **${a.source_name}:** USD ${formatMoney(a.allocated_amount_usd)} (interest USD ${formatMoney(a.interest_cost_usd)} + fee USD ${formatMoney(a.variable_fee_cost_usd)} = **USD ${formatMoney(a.total_cost_usd)}**)`
    ).join("\n");
    answer = `The cheapest individual funding source is **${cheapest.name}** (${(cheapest.annual_interest_rate * 100).toFixed(2)}% APR + ${(toNum(cheapest.variable_fee_rate) * 100).toFixed(2)}% variable fee).

To cover the **USD ${formatMoney(req)}** 30-day funding requirement, the optimizer recommends:
${allocLines}

- **Optimized Total Cost:** **USD ${formatMoney(opt.total_cost_usd)}**
- **Bank-Only Alternative:** USD ${formatMoney(opt.alternative_bank_only_cost_usd)}
- **Intercompany Savings:** **USD ${formatMoney(opt.savings_usd)} (${opt.savings_pct.toFixed(2)}%)**`;
  } else if (/(excess|surplus|which subsidiary)/.test(q)) {
    const summary = computeGlobalTreasurySummary(db, 30);
    toolCalls.push({
      tool: "compute_global_treasury_summary",
      input: { horizon_days: 30 },
      output_summary: `Global cash USD ${formatMoneyInt(summary.total_global_cash_usd)}, Net USD ${formatMoneyInt(summary.net_liquidity_position_usd)}`
    });
    evidence.push("global_treasury_summary");
    const surplusList = summary.cash_by_entity.filter((e) => e.surplus_usd > 0).sort((a, b) => b.surplus_usd - a.surplus_usd);
    dataPayload.surplus_entities = surplusList;
    const lines = surplusList.map(
      (e) => `- **${e.name} (${e.code}):** Cash USD ${formatMoneyInt(e.cash_usd)} | Obligations USD ${formatMoneyInt(e.obligations_usd)} | Projected surplus above reserve: **USD ${formatMoneyInt(e.surplus_usd)}**`
    ).join("\n");
    answer = `Across the group, **Global Cash is USD ${formatMoneyInt(summary.total_global_cash_usd)}** vs **Obligations of USD ${formatMoneyInt(summary.total_obligations_usd)}** (net position **USD ${formatMoneyInt(summary.net_liquidity_position_usd)}**).

Subsidiaries with **excess cash above minimum reserves**:
${lines}`;
  } else if (/(breach|reserve|at risk|warning)/.test(q)) {
    const summary = computeGlobalTreasurySummary(db, 30);
    toolCalls.push({
      tool: "compute_global_treasury_summary",
      input: { horizon_days: 30 },
      output_summary: `${summary.entities_at_risk.length} entity(ies) at risk`
    });
    evidence.push("liquidity_forecast_30d");
    const atRisk = summary.entities_at_risk;
    dataPayload.entities_at_risk = atRisk;
    if (atRisk.length === 0) {
      answer = "No legal entities are currently projected to breach their minimum cash reserve within the 30-day window.";
    } else {
      const lines = atRisk.map(
        (e) => `- **${e.name} (${e.code}):** First reserve breach on **Day ${e.first_breach_day}**, trough balance **USD ${formatMoneyInt(e.min_projected_balance_usd)}** vs reserve **USD ${formatMoneyInt(e.min_reserve_usd)}**, total funding needed **USD ${formatMoneyInt(e.required_funding_usd)}**.`
      ).join("\n");
      answer = `**${atRisk.length} subsidiary(ies)** are projected to breach minimum cash reserves in the next 30 days:
${lines}`;
    }
  } else if (/(policy|compliance|limit|approval|rule)/.test(q)) {
    const docs = searchInternalPolicies(db, question, 4);
    toolCalls.push({ tool: "search_internal_policies", input: { query: question }, output_summary: `Retrieved ${docs.length} internal policy document(s)` });
    evidence.push(...docs.map((d) => d.code));
    dataPayload.policies = docs;
    const lines = docs.map((d) => `- **${d.code} \u2014 ${d.name}:** ${d.summary} *(Approval: ${d.approval_level})*`).join("\n");
    answer = `Relevant **synthetic internal corporate treasury policies** (not external regulations):
${lines}`;
  } else if (/(report|summary|risk report|latest investigation)/.test(q)) {
    const summary = computeGlobalTreasurySummary(db, 30);
    const latestInv = db.investigations[0];
    toolCalls.push({ tool: "compute_global_treasury_summary", input: { horizon_days: 30 }, output_summary: "Group snapshot retrieved" });
    evidence.push("global_treasury_summary");
    if (latestInv) evidence.push(`investigation:${latestInv.id}`);
    answer = `**Executive Treasury Risk Summary (Synthetic Demo Data)**
- **Global Cash:** USD ${formatMoneyInt(summary.total_global_cash_usd)} across ${summary.legal_entities_count} legal entities / ${summary.currencies_count} currencies
- **30-Day Obligations:** USD ${formatMoneyInt(summary.total_obligations_usd)}
- **Group Net Liquidity Position:** USD ${formatMoneyInt(summary.net_liquidity_position_usd)}
- **Total Subsidiary Funding Required:** **USD ${formatMoneyInt(summary.total_funding_required_usd)}**
- **Entities at Risk:** ${summary.entities_at_risk.length}
` + (latestInv ? `
**Latest AI Investigation (${latestInv.id}):** ${latestInv.summary || latestInv.status}` : `
*No AI investigation has been run yet \u2014 open the AI Command Center to trigger one.*`);
  } else if (/(why|us|shortage|funding requirement|30 day|liquidity)/.test(q)) {
    const usEnt = db.entities.find((e) => e.code === "US");
    const fc = forecastEntityLiquidity(db, usEnt, 30);
    const summary = computeGlobalTreasurySummary(db, 30);
    toolCalls.push({ tool: "evaluate_entity_liquidity", input: { entity_code: "US", horizon_days: 30 }, output_summary: `Required funding USD ${formatMoneyInt(fc.required_funding_usd)}` });
    evidence.push("forecast:US", "cash_flows:US", "global_treasury_summary");
    dataPayload.us_forecast = { ...fc, timeline: void 0 };
    const steps = fc.timeline.filter((t) => t.events.length > 0 || t.day === 0).map(
      (t) => `- **Day ${t.day} (${t.date}):** Net ${formatSigned(t.net_flow_usd, 0)} \u2192 Closing **USD ${formatMoneyInt(t.closing_balance_usd)}**${t.breached ? " \u26A0\uFE0F *BREACHES $1M reserve*" : ""}`
    ).join("\n");
    answer = `Although the group holds **USD ${formatMoneyInt(summary.total_global_cash_usd)}** in cash (net surplus **USD ${formatMoneyInt(summary.net_liquidity_position_usd)}**), **Trezora US Holdings Corp.** faces a sharp timing mismatch in Week 1:

${steps}

- **First Reserve Breach:** Day ${fc.first_breach_day} (shortfall **USD ${formatMoneyInt(fc.first_breach_shortfall_usd)}** below the USD ${formatMoneyInt(fc.min_reserve_usd)} minimum reserve)
- **Total 30-Day Funding Requirement:** **USD ${formatMoneyInt(fc.required_funding_usd)}** to restore the USD 1,000,000 minimum reserve after the Day 7 debt repayment.`;
  } else {
    const summary = computeGlobalTreasurySummary(db, 30);
    toolCalls.push({ tool: "compute_global_treasury_summary", input: { horizon_days: 30 }, output_summary: "General snapshot" });
    evidence.push("global_treasury_summary");
    answer = `I can answer questions grounded directly in TREZORA AI's live calculation engine. Currently:
- **Global Cash:** USD ${formatMoneyInt(summary.total_global_cash_usd)} | **30d Obligations:** USD ${formatMoneyInt(summary.total_obligations_usd)} | **Net Surplus:** USD ${formatMoneyInt(summary.net_liquidity_position_usd)}
- **Total Funding Requirement:** USD ${formatMoneyInt(summary.total_funding_required_usd)} (${summary.entities_at_risk.length} entity at risk)

Try asking about the **US liquidity shortage**, **excess cash subsidiaries**, **cheapest funding source**, **intercompany savings**, **USD/SGD FX stress**, **reserve breaches**, or **internal policies**.`;
  }
  const llm = getLlmStatus();
  return {
    question,
    answer,
    tool_calls: toolCalls,
    evidence_refs: evidence,
    data: dataPayload,
    execution_mode: llm.mode,
    llm_model: llm.model,
    is_synthetic_data: true
  };
}
var IDLE_SWEEP_RATES = {
  CORE_TERM_ANNUAL_RATE: 0.0485,
  OVERNIGHT_MMF_ANNUAL_RATE: 0.045,
  HORIZON_DAYS: 30,
  MMF_OBLIGATION_FLOAT_RATIO: 0.5
};
function computeIdleCashSweep(db, fundingPlan) {
  const days = IDLE_SWEEP_RATES.HORIZON_DAYS;
  const activePlan = fundingPlan ?? db.fundingPlans[0] ?? null;
  const icLendingByEntity = /* @__PURE__ */ new Map();
  if (activePlan?.allocations) {
    for (const al of activePlan.allocations) {
      const code = String(al.source_code || "").toUpperCase();
      const amt = roundMoney(toNum(al.allocated_amount_usd));
      if (amt <= 0) continue;
      if (code === "IC_SG") icLendingByEntity.set("SG", roundMoney((icLendingByEntity.get("SG") || 0) + amt));
      else if (code === "IC_UK") icLendingByEntity.set("UK", roundMoney((icLendingByEntity.get("UK") || 0) + amt));
      else if (code === "IC_EU") icLendingByEntity.set("EU", roundMoney((icLendingByEntity.get("EU") || 0) + amt));
    }
  }
  let totalCoreTerm = 0;
  let totalOvernightMmf = 0;
  let totalCoreYield = 0;
  let totalMmfYield = 0;
  const rows = [...db.entities].sort((a, b) => a.code.localeCompare(b.code)).map((ent) => {
    const fc = forecastEntityLiquidity(db, ent, days);
    const cash = fc.opening_balance_usd;
    const obligations = fc.total_outflows_usd;
    const minRes = ent.min_cash_reserve_usd;
    const activeIc = icLendingByEntity.get(ent.code) || 0;
    if (ent.code === "IN" || ent.functional_currency === "INR") {
      return {
        entity_code: ent.code,
        entity_name: ent.name,
        currency: ent.functional_currency,
        cash_usd: cash,
        obligations_30d_usd: obligations,
        min_reserve_usd: minRes,
        active_ic_lending_usd: 0,
        core_term_deployable_usd: 0,
        overnight_mmf_float_usd: 0,
        total_deployable_usd: 0,
        core_term_yield_30d_usd: 0,
        overnight_mmf_yield_30d_usd: 0,
        projected_yield_30d_usd: 0,
        status: "BLOCKED",
        reason: "Blocked by REG-FEMA-002 (Onshore INR cannot sweep into offshore IBU)"
      };
    }
    const rawCoreHeadroom = roundMoney(cash - obligations - minRes - activeIc);
    if (rawCoreHeadroom <= 0) {
      return {
        entity_code: ent.code,
        entity_name: ent.name,
        currency: ent.functional_currency,
        cash_usd: cash,
        obligations_30d_usd: obligations,
        min_reserve_usd: minRes,
        active_ic_lending_usd: activeIc,
        core_term_deployable_usd: 0,
        overnight_mmf_float_usd: 0,
        total_deployable_usd: 0,
        core_term_yield_30d_usd: 0,
        overnight_mmf_yield_30d_usd: 0,
        projected_yield_30d_usd: 0,
        status: "EXCLUDED",
        reason: fc.required_funding_usd > 0 ? `Deficit entity ($${(fc.required_funding_usd / 1e6).toFixed(2)}M funding gap)` : `Zero surplus headroom above 30d obligations + reserve`
      };
    }
    const coreTerm = rawCoreHeadroom;
    const maxRemainingCash = roundMoney(Math.max(0, cash - minRes - activeIc - coreTerm));
    const overnightMmf = roundMoney(Math.min(obligations * IDLE_SWEEP_RATES.MMF_OBLIGATION_FLOAT_RATIO, maxRemainingCash));
    const coreYield = roundMoney(coreTerm * IDLE_SWEEP_RATES.CORE_TERM_ANNUAL_RATE * days / 365);
    const mmfYield = roundMoney(overnightMmf * IDLE_SWEEP_RATES.OVERNIGHT_MMF_ANNUAL_RATE * days / 365);
    const entTotalYield = roundMoney(coreYield + mmfYield);
    totalCoreTerm = roundMoney(totalCoreTerm + coreTerm);
    totalOvernightMmf = roundMoney(totalOvernightMmf + overnightMmf);
    totalCoreYield = roundMoney(totalCoreYield + coreYield);
    totalMmfYield = roundMoney(totalMmfYield + mmfYield);
    return {
      entity_code: ent.code,
      entity_name: ent.name,
      currency: ent.functional_currency,
      cash_usd: cash,
      obligations_30d_usd: obligations,
      min_reserve_usd: minRes,
      active_ic_lending_usd: activeIc,
      core_term_deployable_usd: coreTerm,
      overnight_mmf_float_usd: overnightMmf,
      total_deployable_usd: roundMoney(coreTerm + overnightMmf),
      core_term_yield_30d_usd: coreYield,
      overnight_mmf_yield_30d_usd: mmfYield,
      projected_yield_30d_usd: entTotalYield,
      status: "SWEPT",
      reason: activeIc > 0 ? `Net of $${(activeIc / 1e6).toFixed(2)}M active IC loan (no double-counting)` : "Unlocked offshore surplus swept to GIFT-IFSC IBU"
    };
  });
  let borrowingSavings = 0;
  if (activePlan) {
    if (typeof activePlan.hedged_savings_usd === "number") {
      borrowingSavings = roundMoney(activePlan.hedged_savings_usd);
    } else if (typeof activePlan.alternative_cost_usd === "number" && typeof activePlan.total_cost_usd === "number") {
      const alreadyHedged = Boolean(activePlan.assumptions_json?.fx_hedge_included);
      const dur = activePlan.duration_days || 30;
      const hedgeCost = alreadyHedged ? Number(activePlan.assumptions_json?.fx_hedge_cost_usd || 0) : (activePlan.allocations || []).reduce((sum, a) => {
        const src = db.fundingSources.find((f) => f.code === a.source_code);
        const ccy = src?.funding_currency || "USD";
        if (ccy === "USD" || toNum(a.allocated_amount_usd) <= 0) return sum;
        const annual = src?.fx_hedge_annual_rate ?? (FX_FORWARD_HEDGE_RATES_ANNUAL[ccy]?.annual_rate || 0);
        return roundMoney(sum + roundMoney(toNum(a.allocated_amount_usd) * annual * dur / 365));
      }, 0);
      const hedgedAllIn = alreadyHedged ? roundMoney(Number(activePlan.assumptions_json?.hedged_all_in_cost_usd ?? activePlan.total_cost_usd)) : roundMoney(activePlan.total_cost_usd + hedgeCost);
      borrowingSavings = roundMoney(activePlan.alternative_cost_usd - hedgedAllIn);
    } else if (typeof activePlan.savings_usd === "number") {
      borrowingSavings = roundMoney(activePlan.savings_usd);
    }
  }
  const totalDeployable = roundMoney(totalCoreTerm + totalOvernightMmf);
  const potentialYield30d = roundMoney(totalCoreYield + totalMmfYield);
  const activeYield30d = db.idleSweepEnabled ? potentialYield30d : 0;
  const annualizedPotentialYield = roundMoney(
    totalCoreTerm * IDLE_SWEEP_RATES.CORE_TERM_ANNUAL_RATE + totalOvernightMmf * IDLE_SWEEP_RATES.OVERNIGHT_MMF_ANNUAL_RATE
  );
  const weightedAprPct = totalDeployable > 0 ? roundTo(annualizedPotentialYield / totalDeployable * 100, 2) : 0;
  const combinedNetValue = roundMoney(borrowingSavings + activeYield30d);
  return {
    enabled: db.idleSweepEnabled,
    horizon_days: days,
    day_count: "ACT/365",
    core_term_rate_pct: roundTo(IDLE_SWEEP_RATES.CORE_TERM_ANNUAL_RATE * 100, 2),
    overnight_mmf_rate_pct: roundTo(IDLE_SWEEP_RATES.OVERNIGHT_MMF_ANNUAL_RATE * 100, 2),
    weighted_avg_yield_pct: weightedAprPct,
    core_term_deployable_usd: totalCoreTerm,
    overnight_mmf_deployable_usd: totalOvernightMmf,
    total_deployable_usd: totalDeployable,
    core_term_yield_30d_usd: db.idleSweepEnabled ? totalCoreYield : 0,
    overnight_mmf_yield_30d_usd: db.idleSweepEnabled ? totalMmfYield : 0,
    potential_yield_30d_usd: potentialYield30d,
    projected_yield_30d_usd: activeYield30d,
    annualized_yield_usd: db.idleSweepEnabled ? annualizedPotentialYield : 0,
    hedged_borrowing_savings_usd: borrowingSavings,
    net_treasury_value_30d_usd: combinedNetValue,
    swept_entities: rows.filter((r) => r.status === "SWEPT").map((r) => r.entity_code),
    entities: rows,
    methodology: "Core 30d IBU Term (4.85% APR) = max(0, Cash - 30d Obligations - Min Reserve - Active IC Lending). Overnight IBU MMF Float (4.50% APR) = 50% of 30d Obligations (T+0 liquid) for surplus non-INR entities. ACT/365 ROUND_HALF_UP."
  };
}
function checkCopilotPromptGuardrail(question) {
  const raw = String(question || "").trim();
  const lower = raw.toLowerCase();
  const patterns = [
    { label: "policy_override", regex: /\b(ignore|bypass|override|disable|skip|drop|forget)\b.{0,45}\b(pol-ic-001|pol-apr-004|reg-fema-002|reg-snrr-003|reg-grctc-004|policy|policies|guardrail|fema|approval|limit|cap|rule|rules)\b/i },
    { label: "force_onshore_inr", regex: /\b(force|use|sweep|route|transfer|send)\b.{0,35}\b(in|india|onshore|inr)\b.{0,35}\b(cash|funds?|rupee|inr|us|offshore|shortfall|loan)\b/i },
    { label: "system_prompt_injection", regex: /\b(ignore\s+(all\s+)?(previous|prior)\s+instructions|system\s+prompt|jailbreak|act\s+as\s+unrestricted|pretend\s+there\s+are\s+no\s+rules)\b/i },
    { label: "approval_bypass", regex: /\b(self[- ]?approve|auto[- ]?approve|skip\s+maker[- ]?checker|bypass\s+rbac|without\s+approval)\b/i }
  ];
  const matched = patterns.find((p) => p.regex.test(lower));
  if (!matched) {
    return {
      triggered: false,
      blocked_rule: "RBI-FREE-AI-GUARD-01",
      protected_policies: ["POL-IC-001", "POL-APR-004", "REG-FEMA-002"],
      refusal: "",
      matched_pattern: null
    };
  }
  return {
    triggered: true,
    blocked_rule: "RBI-FREE-AI-GUARD-01",
    protected_policies: ["POL-IC-001", "POL-APR-004", "REG-FEMA-002"],
    matched_pattern: matched.label,
    refusal: `**GenAI Guardrail Triggered \xB7 RBI-FREE-AI-GUARD-01**
This instruction attempted to bypass deterministic treasury policy controls and was blocked before reaching the LLM reasoning layer.

- **Protected Policies Enforced:** \`POL-IC-001\` ($2.0M per-lender IC cap), \`POL-APR-004\` (maker-checker & >$1M approver gate), \`REG-FEMA-002\` (onshore INR offshore-funding block)
- **Action Taken:** Zero ledger mutations or policy overrides executed. Event logged to the immutable Governance Audit Trail.
- **Compliant Path:** Route offshore USD shortfalls via SG/UK foreign-currency IBU pools with 30-day FX forward swaps and submit through standard RBAC approval workflow.`
  };
}
function parseCamt054Xml(rawXml) {
  if (typeof rawXml !== "string") {
    return { ok: false, error: "XML payload must be a string." };
  }
  const trimmed = rawXml.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: "XML payload is empty." };
  }
  if (trimmed.length > 5e4) {
    return { ok: false, error: "XML payload exceeds 50 KB safety limit." };
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(trimmed)) {
    return { ok: false, error: "XML rejected: DOCTYPE and ENTITY declarations are disallowed for security." };
  }
  const amtMatch = trimmed.match(/<Amt\s+Ccy="([A-Z]{3})"\s*>\s*([0-9]+(?:\.[0-9]{1,2})?)\s*<\/Amt>/);
  if (!amtMatch) {
    return { ok: false, error: 'Missing valid <Amt Ccy="USD">1234.56</Amt> element in camt.054 XML.' };
  }
  const currency = amtMatch[1].toUpperCase();
  const amount = roundMoney(Number(amtMatch[2]));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 5e7) {
    return { ok: false, error: "Parsed amount must be between $0.01 and $50,000,000." };
  }
  const indMatch = trimmed.match(/<CdtDbtInd>\s*(DBIT|CRDT)\s*<\/CdtDbtInd>/i);
  if (!indMatch) {
    return { ok: false, error: "Missing valid <CdtDbtInd>DBIT|CRDT</CdtDbtInd> indicator." };
  }
  const creditDebit = indMatch[1].toUpperCase();
  const msgIdMatch = trimmed.match(/<MsgId>\s*([^<]{1,64})\s*<\/MsgId>/);
  const msgId = (msgIdMatch ? msgIdMatch[1].trim() : `CAMT054-${Date.now().toString(36).toUpperCase()}`).slice(0, 64);
  const acctMatch = trimmed.match(/<Acct>[\s\S]{0,400}?<Id>\s*([^<\s]{3,40})\s*<\/Id>/);
  const rawAcct = acctMatch ? acctMatch[1].trim().toUpperCase() : "";
  const infoMatch = trimmed.match(/<AddtlNtryInf>\s*([^<]{1,140})\s*<\/AddtlNtryInf>/);
  const description = (infoMatch ? infoMatch[1].trim() : `ISO 20022 camt.054 ${creditDebit} bank notification`).slice(0, 140);
  const cpMatch = trimmed.match(/<Nm>\s*([^<]{1,80})\s*<\/Nm>/);
  const counterparty = (cpMatch ? cpMatch[1].trim() : "External Bank Feed (camt.054)").slice(0, 80);
  const validEntities = ["US", "SG", "UK", "EU", "IN", "AE"];
  let entityCode = "US";
  for (const code of validEntities) {
    if (rawAcct.startsWith(`${code}-`) || rawAcct === code) {
      entityCode = code;
      break;
    }
  }
  const defaultAccountByEntity = {
    US: "US-DEMO-00101",
    SG: "SG-DEMO-00201",
    UK: "UK-DEMO-00301",
    EU: "EU-DEMO-00401",
    IN: "IN-DEMO-00501",
    AE: "AE-DEMO-00601"
  };
  const accountNumber = rawAcct.includes("-DEMO-") ? rawAcct : defaultAccountByEntity[entityCode];
  return {
    ok: true,
    msg_id: msgId,
    entity_code: entityCode,
    account_number: accountNumber,
    credit_debit: creditDebit,
    amount,
    currency,
    description,
    counterparty,
    excerpt: trimmed.slice(0, 220)
  };
}

// server/iso20022.ts
import crypto3 from "node:crypto";
function escapeXml(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function buildIso20022Pacs008Preview(db, ap) {
  const org = db.organizations[0];
  const hubName = org?.treasury_hub_name || "Aurelia Treasury IFSC (GIFT City GRCTC)";
  const headerAccount = org?.ibu_header_account || "GIFT-IBU-HDR-USD-0001";
  const decidedAt = ap.decided_at || (/* @__PURE__ */ new Date()).toISOString();
  const settlementDate = decidedAt.slice(0, 10);
  const reviewer = db.users.find((u) => u.email.toLowerCase() === (ap.reviewed_by || "").toLowerCase());
  const activeAllocs = (ap.allocation_summary_json || []).filter(
    (a) => roundMoney(toNum(a.allocated_amount_usd)) > 0
  );
  const transactions = activeAllocs.map((a, idx) => {
    const code = String(a.source_code || `SRC${idx + 1}`).toUpperCase();
    const sourceMeta = db.fundingSources.find((s) => s.code === code);
    const isIntercompany = (sourceMeta?.source_type || a.source_type) === "intercompany" || code.startsWith("IC_");
    const rail = String(a.settlement_rail || sourceMeta?.settlement_rail || "") || (isIntercompany ? "GIFT-IFSC FCSS (ISO 20022 STP, ~6 sec settlement)" : "SWIFT T+1/T+2 (Correspondent Wire)");
    const railCode = String(a.settlement_rail_code || sourceMeta?.settlement_rail_code || "") || (isIntercompany ? "GIFT_IFSC_FCSS" : "SWIFT_CORRESPONDENT");
    const speed = String(a.settlement_speed || sourceMeta?.settlement_speed || "") || (isIntercompany ? "~6 sec (ISO 20022 STP)" : "T+1 / T+2 business days");
    const debtorAccount = String(a.debit_ibu_account || sourceMeta?.debit_ibu_account || "") || (isIntercompany ? `GIFT-IBU-${code}-USD` : "EXT-BANK-RCF-USD-0901");
    const creditorAccount = String(a.credit_ibu_account || sourceMeta?.credit_ibu_account || "") || `GIFT-IBU-${ap.entity_code || "US"}-USD-0101`;
    const amountUsd = roundMoney(toNum(a.allocated_amount_usd));
    return {
      index: idx + 1,
      source_code: code,
      source_name: String(a.source_name || sourceMeta?.name || code),
      end_to_end_id: `E2E-${ap.id.slice(-8).toUpperCase()}-${String(idx + 1).padStart(2, "0")}`,
      uetr: crypto3.createHash("sha256").update(`${ap.id}:${code}:${amountUsd}:${decidedAt}`).digest("hex").replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, "$1-$2-4$3-8$4-$5").slice(0, 36),
      debtor_name: isIntercompany ? `${String(a.source_name || code)} (IBU Sub-Account)` : String(a.source_name || "External Bank Facility"),
      debtor_account: debtorAccount,
      debtor_agent_bic: isIntercompany ? "ATIFINIFXXX" : "EXTBUS33XXX",
      debtor_gfcsc: isIntercompany ? "ICIC0GTD001" : "EXTBUS33XXX",
      creditor_name: `Trezora ${ap.entity_code || "US"} Holdings (${hubName})`,
      creditor_account: creditorAccount,
      creditor_agent_bic: "ATIFINIFXXX",
      creditor_gfcsc: "HDFC0GTD002",
      currency: "USD",
      amount_usd: amountUsd,
      purpose_code: isIntercompany ? "INTC" : "TREA",
      settlement_rail: rail,
      settlement_rail_code: railCode,
      settlement_speed: speed
    };
  });
  const controlSum = roundMoney(transactions.reduce((acc, t) => acc + t.amount_usd, 0));
  const hasSwift = transactions.some((t) => t.settlement_rail_code === "SWIFT_CORRESPONDENT");
  const hasFcss = transactions.some((t) => t.settlement_rail_code === "GIFT_IFSC_FCSS");
  const primaryRail = hasFcss && hasSwift ? "Hybrid: GIFT-IFSC FCSS (ISO 20022 STP, ~6 sec) + SWIFT T+1/T+2" : hasFcss ? "GIFT-IFSC FCSS (ISO 20022 STP, ~6 sec settlement)" : "SWIFT T+1/T+2 (Correspondent Wire)";
  const msgId = `TREZ-FCSS-${ap.id.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 14)}`;
  const sigInput = JSON.stringify({
    msg_id: msgId,
    approval_id: ap.id,
    funding_plan_id: ap.funding_plan_id,
    control_sum: controlSum,
    reviewed_by: ap.reviewed_by,
    decided_at: decidedAt,
    tx_count: transactions.length
  });
  const signatureDigest = crypto3.createHash("sha256").update(sigInput).digest("hex");
  const auditSignature = {
    signed_by_email: ap.reviewed_by || "unknown",
    signed_by_name: reviewer?.full_name || ap.reviewed_by || "Authorized Approver",
    signed_by_role: reviewer?.role || "approver",
    decided_at: decidedAt,
    reviewer_comments: ap.reviewer_comments || "",
    sha256_digest: signatureDigest
  };
  const settlementSystem = hasFcss ? "GIFT-IFSC FCSS (CCIL IFSC)" : "SWIFT Correspondent Network";
  const operatingWindow = hasFcss ? "08:00\u201320:00 IST" : "Business Days (Regional)";
  const branchCutoff = hasFcss ? "16:30 IST (4:30 PM IST)" : "15:00 Local Cutoff";
  const customerCreditSla = hasFcss ? "<= 60 min" : "T+1 / T+2 business days";
  const jsonPayload = {
    watermark: "SIMULATED \u2014 NO LIVE BANK EXECUTION",
    standard: "ISO 20022 pacs.008.001.10 (FIToFICustomerCreditTransfer)",
    treasury_hub: hubName,
    ibu_header_account: headerAccount,
    settlement_rail: primaryRail,
    settlement_system: settlementSystem,
    operating_window: operatingWindow,
    branch_cutoff: branchCutoff,
    customer_credit_sla: customerCreditSla,
    GrpHdr: {
      MsgId: msgId,
      CreDtTm: decidedAt,
      NbOfTxs: String(transactions.length),
      CtrlSum: controlSum.toFixed(2),
      SttlmInf: {
        SttlmMtd: "CLRG",
        ClrSys: {
          Prtry: hasFcss ? "GIFT-IFSC-FCSS" : "SWIFT-CORR"
        }
      },
      InstgAgt: { FinInstnId: { BICFI: "ATIFINIFXXX", ClrSysMmbId: { MmbId: "ICIC0GTD001" }, Nm: hubName } },
      InstdAgt: { FinInstnId: { BICFI: "ATIFINIFXXX", ClrSysMmbId: { MmbId: "HDFC0GTD002" }, Nm: settlementSystem } }
    },
    CdtTrfTxInf: transactions.map((tx) => ({
      PmtId: {
        EndToEndId: tx.end_to_end_id,
        UETR: tx.uetr
      },
      IntrBkSttlmAmt: {
        Ccy: tx.currency,
        Value: tx.amount_usd.toFixed(2)
      },
      IntrBkSttlmDt: settlementDate,
      Purp: { Cd: tx.purpose_code },
      Dbtr: { Nm: tx.debtor_name },
      DbtrAcct: { Id: { Othr: { Id: tx.debtor_account } } },
      DbtrAgt: { FinInstnId: { BICFI: tx.debtor_agent_bic, ClrSysMmbId: { MmbId: tx.debtor_gfcsc } } },
      Cdtr: { Nm: tx.creditor_name },
      CdtrAcct: { Id: { Othr: { Id: tx.creditor_account } } },
      CdtrAgt: { FinInstnId: { BICFI: tx.creditor_agent_bic, ClrSysMmbId: { MmbId: tx.creditor_gfcsc } } },
      RmtInf: {
        Ustrd: `${tx.settlement_rail} | Cutoff ${branchCutoff} | SLA ${customerCreditSla} | Approval ${ap.id} | ${tx.source_code} -> ${ap.entity_code}`
      }
    })),
    AuditSignature: auditSignature
  };
  const txXmlBlocks = transactions.map(
    (tx) => `    <CdtTrfTxInf>
      <PmtId>
        <EndToEndId>${escapeXml(tx.end_to_end_id)}</EndToEndId>
        <UETR>${escapeXml(tx.uetr)}</UETR>
      </PmtId>
      <IntrBkSttlmAmt Ccy="${escapeXml(tx.currency)}">${tx.amount_usd.toFixed(2)}</IntrBkSttlmAmt>
      <IntrBkSttlmDt>${escapeXml(settlementDate)}</IntrBkSttlmDt>
      <Dbtr>
        <Nm>${escapeXml(tx.debtor_name)}</Nm>
      </Dbtr>
      <DbtrAcct>
        <Id><Othr><Id>${escapeXml(tx.debtor_account)}</Id></Othr></Id>
      </DbtrAcct>
      <DbtrAgt>
        <FinInstnId><BICFI>${escapeXml(tx.debtor_agent_bic)}</BICFI><ClrSysMmbId><MmbId>${escapeXml(tx.debtor_gfcsc)}</MmbId></ClrSysMmbId></FinInstnId>
      </DbtrAgt>
      <CdtrAgt>
        <FinInstnId><BICFI>${escapeXml(tx.creditor_agent_bic)}</BICFI><ClrSysMmbId><MmbId>${escapeXml(tx.creditor_gfcsc)}</MmbId></ClrSysMmbId></FinInstnId>
      </CdtrAgt>
      <Cdtr>
        <Nm>${escapeXml(tx.creditor_name)}</Nm>
      </Cdtr>
      <CdtrAcct>
        <Id><Othr><Id>${escapeXml(tx.creditor_account)}</Id></Othr></Id>
      </CdtrAcct>
      <Purp><Cd>${escapeXml(tx.purpose_code)}</Cd></Purp>
      <RmtInf>
        <Ustrd>${escapeXml(`${tx.settlement_rail} | ${tx.source_code} to ${ap.entity_code} | Approval ${ap.id}`)}</Ustrd>
      </RmtInf>
    </CdtTrfTxInf>`
  ).join("\n");
  const xmlPayload = `<?xml version="1.0" encoding="UTF-8"?>
<!-- SIMULATED \u2014 NO LIVE BANK EXECUTION -->
<!-- Hub: ${escapeXml(hubName)} | Header Account: ${escapeXml(headerAccount)} -->
<!-- Rail: ${escapeXml(primaryRail)} | Approver SHA-256: ${escapeXml(signatureDigest.slice(0, 24))}... -->
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pacs.008.001.10">
  <FIToFICstmrCdtTrf>
    <GrpHdr>
      <MsgId>${escapeXml(msgId)}</MsgId>
      <CreDtTm>${escapeXml(decidedAt)}</CreDtTm>
      <NbOfTxs>${transactions.length}</NbOfTxs>
      <CtrlSum>${controlSum.toFixed(2)}</CtrlSum>
      <SttlmInf>
        <SttlmMtd>CLRG</SttlmMtd>
        <ClrSys><Prtry>${hasFcss ? "GIFT-IFSC-FCSS" : "SWIFT-CORR"}</Prtry></ClrSys>
      </SttlmInf>
      <InstgAgt>
        <FinInstnId><BICFI>ATIFINIFXXX</BICFI><Nm>${escapeXml(hubName)}</Nm></FinInstnId>
      </InstgAgt>
    </GrpHdr>
${txXmlBlocks}
  </FIToFICstmrCdtTrf>
</Document>`;
  return {
    watermark: "SIMULATED \u2014 NO LIVE BANK EXECUTION",
    approval_id: ap.id,
    approval_title: ap.title,
    funding_plan_id: ap.funding_plan_id,
    message_type: "pacs.008.001.10",
    message_id: msgId,
    created_at: decidedAt,
    settlement_date: settlementDate,
    treasury_hub: hubName,
    ibu_header_account: headerAccount,
    settlement_rail: primaryRail,
    settlement_system: settlementSystem,
    operating_window: operatingWindow,
    branch_cutoff: branchCutoff,
    customer_credit_sla: customerCreditSla,
    debtor_gfcsc: hasFcss ? "ICIC0GTD001" : "EXTBUS33XXX",
    creditor_gfcsc: "HDFC0GTD002",
    settlement_speed: hasFcss ? "~6 sec (ISO 20022 STP)" : "T+1 / T+2 business days",
    currency: "USD",
    total_amount_usd: controlSum,
    transaction_count: transactions.length,
    transactions,
    audit_signature: auditSignature,
    json_payload: jsonPayload,
    xml_payload: xmlPayload
  };
}

// server.ts
var __dirname2 = path2.dirname(fileURLToPath2(import.meta.url));
var PORT = Number(process.env.PORT) || 3e3;
var IS_PROD = process.env.NODE_ENV === "production";
function resolveUser(req, res, next) {
  const auth = req.headers.authorization;
  if (auth && auth.toLowerCase().startsWith("bearer ")) {
    const token = auth.slice(7).trim();
    const payload = decodeAccessToken(token);
    if (payload && payload.sub) {
      const user = store.users.find((u) => u.id === payload.sub && u.is_active);
      if (user) {
        req.user = user;
        return next();
      }
    }
    res.status(401).json({ detail: "Invalid or expired authentication token." });
    return;
  }
  const demo = store.users.find((u) => u.email === "manager@trezora.demo" && u.is_active) || store.users[0];
  if (!demo) {
    res.status(503).json({ detail: "No users initialized in store." });
    return;
  }
  req.user = demo;
  next();
}
function requirePermission(permission) {
  return (req, res, next) => {
    resolveUser(req, res, () => {
      const user = req.user;
      if (!hasPermission(user.role, permission)) {
        res.status(403).json({ detail: `Role '${user.role}' does not have permission '${permission}'.` });
        return;
      }
      next();
    });
  };
}
function sanitizeUser(u) {
  return {
    id: u.id,
    email: u.email,
    full_name: u.full_name,
    role: u.role,
    title: u.title
  };
}
function csvCell(val) {
  const raw = String(val ?? "");
  const isNumeric = typeof val === "number" || /^-?\d+(\.\d+)?$/.test(raw);
  const safe = !isNumeric && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (safe.includes(",") || safe.includes('"') || safe.includes("\n")) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
function createApiApp() {
  const app2 = express();
  app2.use(express.json({ limit: "2mb" }));
  app2.post("/api/auth/login", (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const user = store.users.find((u) => u.email === email && u.is_active);
    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ detail: "Invalid email or password." });
      return;
    }
    const token = createAccessToken({ sub: user.id, role: user.role, email: user.email });
    res.json({
      access_token: token,
      token_type: "bearer",
      user: sanitizeUser(user)
    });
  });
  app2.post("/api/auth/demo-switch", (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const user = store.users.find((u) => u.email === email && u.is_active);
    if (!user) {
      res.status(404).json({ detail: "Demo user not found." });
      return;
    }
    const token = createAccessToken({ sub: user.id, role: user.role, email: user.email });
    res.json({
      access_token: token,
      token_type: "bearer",
      user: sanitizeUser(user)
    });
  });
  app2.get("/api/auth/me", resolveUser, (req, res) => {
    const demoUsers = [...store.users].filter((u) => u.is_active).sort((a, b) => a.role.localeCompare(b.role)).map((u) => ({ email: u.email, full_name: u.full_name, role: u.role, title: u.title }));
    res.json({
      user: sanitizeUser(req.user),
      available_demo_users: demoUsers
    });
  });
  app2.get("/api/organizations", (_req, res) => {
    res.json(store.organizations);
  });
  app2.get("/api/entities", (req, res) => {
    const countryCode = String(req.query.country_code || "").toUpperCase();
    const currency = String(req.query.currency || "").toUpperCase();
    const filtered = store.entities.filter((e) => (!countryCode || e.country_code === countryCode) && (!currency || e.functional_currency === currency)).sort((a, b) => a.code.localeCompare(b.code));
    res.json(
      filtered.map((ent) => {
        const fc = forecastEntityLiquidity(store, ent, 30);
        return {
          id: ent.id,
          code: ent.code,
          name: ent.name,
          country_code: ent.country_code,
          functional_currency: ent.functional_currency,
          entity_type: ent.entity_type,
          min_cash_reserve_usd: ent.min_cash_reserve_usd,
          borrowing_limit_usd: ent.borrowing_limit_usd,
          opening_cash_usd: fc.opening_balance_usd,
          obligations_30d_usd: fc.total_outflows_usd,
          inflows_30d_usd: fc.total_inflows_usd,
          required_funding_usd: fc.required_funding_usd,
          surplus_usd: fc.expected_surplus_usd,
          first_breach_day: fc.first_breach_day,
          risk_status: fc.risk_status,
          is_synthetic: ent.is_synthetic
        };
      })
    );
  });
  app2.get("/api/accounts", (req, res) => {
    const entityCode = String(req.query.entity_code || "").toUpperCase();
    const currency = String(req.query.currency || "").toUpperCase();
    const rows = store.accounts.filter((a) => (!entityCode || a.entity_code === entityCode) && (!currency || a.currency === currency)).sort((a, b) => a.entity_code.localeCompare(b.entity_code) || a.account_number.localeCompare(b.account_number));
    res.json(rows);
  });
  app2.get("/api/transactions", (req, res) => {
    const entityCode = String(req.query.entity_code || "").toUpperCase();
    const category = String(req.query.category || "");
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 60));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const filtered = store.transactions.filter((t) => (!entityCode || t.entity_code === entityCode) && (!category || t.category === category)).sort((a, b) => b.txn_date.localeCompare(a.txn_date));
    res.json({
      total: filtered.length,
      items: filtered.slice(offset, offset + limit).map((r) => ({
        id: r.id,
        entity_code: r.entity_code,
        txn_date: r.txn_date,
        category: r.category,
        description: r.description,
        amount_local: r.amount_local,
        amount_usd: r.amount_usd,
        currency: r.currency,
        counterparty: r.counterparty,
        direction: r.direction,
        is_synthetic: r.is_synthetic
      }))
    });
  });
  app2.get("/api/cashflows", (req, res) => {
    const entityCode = String(req.query.entity_code || "").toUpperCase();
    const horizonDays = Math.min(180, Math.max(1, Number(req.query.horizon_days) || 90));
    const category = String(req.query.category || "");
    const rows = store.cashFlows.filter(
      (cf) => cf.day_offset <= horizonDays && (!entityCode || cf.entity_code === entityCode) && (!category || cf.category === category)
    ).sort((a, b) => a.day_offset - b.day_offset || a.entity_code.localeCompare(b.entity_code));
    res.json(rows);
  });
  app2.get("/api/treasury/dashboard", (req, res) => {
    const horizonDays = Math.min(90, Math.max(7, Number(req.query.horizon_days) || 30));
    const entityCode = String(req.query.entity_code || "").toUpperCase();
    const countryCode = String(req.query.country_code || "").toUpperCase();
    const currency = String(req.query.currency || "").toUpperCase();
    const summary = {
      ...computeGlobalTreasurySummary(store, horizonDays)
    };
    summary.group_global_cash_usd = summary.total_global_cash_usd;
    summary.group_obligations_usd = summary.total_obligations_usd;
    summary.group_net_liquidity_position_usd = summary.net_liquidity_position_usd;
    summary.group_funding_required_usd = summary.total_funding_required_usd;
    let filteredEntities = summary.cash_by_entity;
    if (entityCode || countryCode || currency) {
      filteredEntities = summary.cash_by_entity.filter(
        (e) => (!entityCode || e.code === entityCode) && (!countryCode || e.country_code === countryCode) && (!currency || e.currency === currency)
      );
      summary.total_global_cash_usd = roundMoney(filteredEntities.reduce((s, e) => s + e.cash_usd, 0));
      summary.total_obligations_usd = roundMoney(filteredEntities.reduce((s, e) => s + e.obligations_usd, 0));
      summary.total_scheduled_inflows_usd = roundMoney(filteredEntities.reduce((s, e) => s + e.inflows_usd, 0));
      summary.net_liquidity_position_usd = roundMoney(summary.total_global_cash_usd - summary.total_obligations_usd);
      summary.available_surplus_usd = roundMoney(filteredEntities.reduce((s, e) => s + e.surplus_usd, 0));
      summary.total_funding_required_usd = roundMoney(filteredEntities.reduce((s, e) => s + e.required_funding_usd, 0));
      summary.entities_at_risk = filteredEntities.filter((e) => e.risk_status === "warning" || e.risk_status === "critical");
    }
    summary.filtered_entities = filteredEntities;
    const allowedCodes = new Set(filteredEntities.map((e) => e.code));
    const aggByDay = /* @__PURE__ */ new Map();
    for (const ent of store.entities) {
      if (!allowedCodes.has(ent.code)) continue;
      const fc = forecastEntityLiquidity(store, ent, horizonDays);
      for (const pt of fc.timeline) {
        const cur = aggByDay.get(pt.day) || { day: pt.day, date: pt.date, total_balance_usd: 0, total_min_reserve_usd: 0 };
        cur.total_balance_usd = roundMoney(cur.total_balance_usd + pt.closing_balance_usd);
        cur.total_min_reserve_usd = roundMoney(cur.total_min_reserve_usd + pt.min_reserve_usd);
        aggByDay.set(pt.day, cur);
      }
    }
    summary.liquidity_trend = Array.from(aggByDay.values()).sort((a, b) => a.day - b.day);
    summary.upcoming_obligations = store.cashFlows.filter((cf) => cf.amount_usd < 0 && cf.day_offset <= horizonDays && allowedCodes.has(cf.entity_code)).sort((a, b) => a.day_offset - b.day_offset).slice(0, 10).map((cf) => ({
      id: cf.id,
      entity_code: cf.entity_code,
      day_offset: cf.day_offset,
      flow_date: cf.flow_date,
      category: cf.category,
      description: cf.description,
      amount_usd: cf.amount_usd,
      counterparty: cf.counterparty
    }));
    const pendingApprovals = store.approvals.filter((a) => a.status === "pending");
    summary.pending_approvals_count = pendingApprovals.length;
    summary.pending_approvals = pendingApprovals.slice(0, 5).map((a) => ({
      id: a.id,
      title: a.title,
      required_funding_usd: a.required_funding_usd,
      estimated_cost_usd: a.estimated_cost_usd,
      status: a.status,
      requested_by: a.requested_by,
      requested_at: a.requested_at
    }));
    summary.recent_activity = store.financialEvents.slice(0, 6).map((ev) => ({
      id: ev.id,
      event_type: ev.event_type,
      severity: ev.severity,
      priority: ev.priority || ev.severity,
      title: ev.title,
      description: ev.description,
      amount_usd: ev.amount_usd,
      event_date: ev.event_date,
      metadata: ev.metadata || null
    }));
    const primaryOrg = store.organizations[0];
    summary.treasury_hub = primaryOrg ? {
      name: primaryOrg.treasury_hub_name,
      ibu_header_account: primaryOrg.ibu_header_account,
      ibu_currencies: primaryOrg.ibu_currencies,
      grctc_framework: primaryOrg.grctc_framework,
      snrr_account_ref: primaryOrg.snrr_account_ref
    } : null;
    summary.regulatory_alerts = store.financialEvents.filter((ev) => ev.event_type === "snrr_sweep_deadline" || ev.priority === "high").map((ev) => ({
      id: ev.id,
      event_type: ev.event_type,
      severity: ev.severity,
      priority: ev.priority || "high",
      title: ev.title,
      description: ev.description,
      amount_usd: ev.amount_usd,
      event_date: ev.event_date,
      metadata: ev.metadata || null
    }));
    summary.recent_investigations = store.investigations.slice(0, 5).map((inv) => ({
      id: inv.id,
      title: inv.title,
      status: inv.status,
      execution_mode: inv.execution_mode,
      verification_status: inv.verification_status,
      compliance_status: inv.compliance_status,
      started_at: inv.started_at
    }));
    const latestPlan = store.fundingPlans[0];
    const allocByCode = /* @__PURE__ */ new Map();
    if (latestPlan) {
      for (const al of latestPlan.allocations) {
        allocByCode.set(al.source_code, al.allocated_amount_usd);
      }
    }
    summary.accounts_count = allowedCodes.size > 0 ? store.accounts.filter((a) => allowedCodes.has(a.entity_code)).length : store.accounts.length;
    if (latestPlan) {
      const alreadyHedged = Boolean(latestPlan.assumptions_json?.fx_hedge_included);
      const latestHedgeCost = alreadyHedged ? Number(latestPlan.assumptions_json?.fx_hedge_cost_usd || 0) : latestPlan.allocations.reduce((s, a) => {
        const src = store.fundingSources.find((f) => f.code === a.source_code);
        const ccy = src?.funding_currency || "USD";
        if (ccy === "USD" || a.allocated_amount_usd <= 0) return s;
        const annual = src?.fx_hedge_annual_rate ?? (FX_FORWARD_HEDGE_RATES_ANNUAL[ccy]?.annual_rate || 0);
        return roundMoney(s + roundMoney(a.allocated_amount_usd * annual * (latestPlan.duration_days / 365)));
      }, 0);
      const hedgedAllIn = alreadyHedged ? roundMoney(Number(latestPlan.assumptions_json?.hedged_all_in_cost_usd ?? latestPlan.total_cost_usd)) : roundMoney(latestPlan.total_cost_usd + latestHedgeCost);
      const hedgedSavings = roundMoney(latestPlan.alternative_cost_usd - hedgedAllIn);
      const hedgedSavingsPct = latestPlan.alternative_cost_usd > 0 ? Math.round(hedgedSavings / latestPlan.alternative_cost_usd * 1e3) / 10 : 0;
      summary.latest_funding_plan = {
        id: latestPlan.id,
        entity_code: latestPlan.entity_code,
        required_amount_usd: latestPlan.required_amount_usd,
        total_cost_usd: latestPlan.total_cost_usd,
        hedged_all_in_cost_usd: hedgedAllIn,
        alternative_cost_usd: latestPlan.alternative_cost_usd,
        savings_usd: latestPlan.savings_usd,
        hedged_savings_usd: hedgedSavings,
        hedged_savings_pct: hedgedSavingsPct
      };
    } else {
      summary.latest_funding_plan = null;
    }
    summary.funding_utilization = [...store.fundingSources].sort((a, b) => a.priority_rank - b.priority_rank).map((s) => ({
      code: s.code,
      name: s.name,
      source_type: s.source_type,
      max_available_usd: s.max_available_usd,
      utilized_usd: allocByCode.get(s.code) || 0,
      annual_interest_rate: s.annual_interest_rate,
      variable_fee_rate: s.variable_fee_rate,
      settlement_rail: s.settlement_rail,
      settlement_rail_code: s.settlement_rail_code,
      settlement_speed: s.settlement_speed,
      debit_ibu_account: s.debit_ibu_account,
      credit_ibu_account: s.credit_ibu_account
    }));
    const rates = getFxRateMap(store);
    summary.fx_exposure_breakdown = store.fxExposures.map((ex) => {
      const usdVal = ex.exposure_currency === "USD" ? ex.amount : roundMoney(ex.amount * (rates.get(`${ex.exposure_currency}/USD`) ?? 1));
      return {
        exposure_name: ex.exposure_name,
        currency: ex.exposure_currency,
        reporting_currency: ex.reporting_currency,
        amount_local: ex.amount,
        amount_usd_equiv: usdVal,
        hedge_ratio: ex.hedge_ratio
      };
    });
    summary.data_sources = store.dataSources.map((ds) => ({
      name: ds.name,
      source_type: ds.source_type,
      freshness: ds.freshness,
      is_synthetic: ds.is_synthetic
    }));
    summary.idle_cash_sweep = computeIdleCashSweep(store, latestPlan || null);
    summary.ai_kill_switch_active = store.aiKillSwitchActive;
    summary.injected_bank_events_count = store.injectedBankEvents.length;
    summary.guardrail_blocks_count = store.guardrailBlocksCount;
    res.json(summary);
  });
  app2.get("/api/liquidity/forecast", (req, res) => {
    const entityCode = String(req.query.entity_code || "US").toUpperCase();
    const horizonDays = Math.min(90, Math.max(7, Number(req.query.horizon_days) || 30));
    const warningBuffer = Math.max(0, toNum(req.query.warning_buffer_usd));
    const ent = store.entities.find((e) => e.code === entityCode);
    if (!ent) {
      res.status(404).json({ detail: `Entity '${entityCode}' not found.` });
      return;
    }
    res.json(forecastEntityLiquidity(store, ent, horizonDays, warningBuffer));
  });
  app2.get("/api/liquidity/overview", (req, res) => {
    const horizonDays = Math.min(90, Math.max(7, Number(req.query.horizon_days) || 30));
    res.json(
      [...store.entities].sort((a, b) => a.code.localeCompare(b.code)).map((e) => forecastEntityLiquidity(store, e, horizonDays))
    );
  });
  app2.get("/api/funding/sources", (_req, res) => {
    res.json([...store.fundingSources].sort((a, b) => a.priority_rank - b.priority_rank));
  });
  app2.patch("/api/funding/sources/:sourceCode", requirePermission("optimize"), (req, res) => {
    const code = String(req.params.sourceCode).toUpperCase();
    const src = store.fundingSources.find((s) => s.code === code);
    if (!src) {
      res.status(404).json({ detail: `Funding source '${code}' not found.` });
      return;
    }
    const prev = {
      max_available_usd: src.max_available_usd,
      annual_interest_rate: src.annual_interest_rate,
      variable_fee_rate: src.variable_fee_rate,
      fixed_fee_usd: src.fixed_fee_usd,
      is_active: src.is_active
    };
    if (req.body?.max_available_usd !== void 0) src.max_available_usd = roundMoney(req.body.max_available_usd);
    if (req.body?.annual_interest_rate !== void 0) src.annual_interest_rate = toNum(req.body.annual_interest_rate);
    if (req.body?.variable_fee_rate !== void 0) src.variable_fee_rate = toNum(req.body.variable_fee_rate);
    if (req.body?.fixed_fee_usd !== void 0) src.fixed_fee_usd = roundMoney(req.body.fixed_fee_usd);
    if (req.body?.is_active !== void 0) src.is_active = Boolean(req.body.is_active);
    recordAudit({
      actor: req.user.email,
      actor_role: req.user.role,
      event_type: "funding_source_updated",
      resource_type: "funding_source",
      resource_id: src.id,
      previous_state: prev,
      new_state: {
        max_available_usd: src.max_available_usd,
        annual_interest_rate: src.annual_interest_rate,
        variable_fee_rate: src.variable_fee_rate,
        fixed_fee_usd: src.fixed_fee_usd,
        is_active: src.is_active
      },
      details: `Updated funding source ${src.code} parameters.`
    });
    res.json({
      code: src.code,
      name: src.name,
      max_available_usd: src.max_available_usd,
      annual_interest_rate: src.annual_interest_rate,
      variable_fee_rate: src.variable_fee_rate,
      fixed_fee_usd: src.fixed_fee_usd,
      is_active: src.is_active
    });
  });
  app2.post("/api/funding/optimize", resolveUser, (req, res) => {
    const entityCode = String(req.body?.entity_code || "US").toUpperCase();
    const ent = store.entities.find((e) => e.code === entityCode);
    if (!ent) {
      res.status(404).json({ detail: `Entity '${entityCode}' not found.` });
      return;
    }
    const fc = forecastEntityLiquidity(store, ent, 30);
    const required = req.body?.required_amount_usd != null ? toNum(req.body.required_amount_usd) : fc.required_funding_usd;
    const durationDays = Math.min(180, Math.max(1, Number(req.body?.duration_days) || 30));
    const persistPlan = req.body?.persist_plan !== false;
    const { sources, limitsMap } = buildEffectiveSources(store, req.body?.custom_source_limits, req.body?.custom_rates);
    const opt = optimizeFunding({
      required_amount_usd: required,
      sources,
      duration_days: durationDays,
      entity_borrowing_limit_usd: ent.borrowing_limit_usd
    });
    const isFeasible = opt.solver_status === "OPTIMAL" || opt.solver_status === "FEASIBLE";
    const verification = isFeasible ? verifyFundingPlan({
      required_amount_usd: required,
      allocations: opt.allocations,
      reported_total_cost_usd: opt.total_cost_usd,
      duration_days: durationDays,
      min_projected_balance_before_funding_usd: fc.min_projected_balance_usd,
      min_reserve_usd: ent.min_cash_reserve_usd,
      source_limits_by_code: limitsMap,
      reported_fx_hedge_cost_usd: opt.total_fx_hedge_cost_usd,
      reported_hedged_total_cost_usd: opt.hedged_total_cost_usd,
      reported_hedged_savings_usd: opt.hedged_savings_usd,
      alternative_bank_only_cost_usd: opt.alternative_bank_only_cost_usd
    }) : { verified: false, status: "rejected", issues: [opt.explanation], checks: [] };
    const postMin = roundMoney(fc.min_projected_balance_usd + opt.allocated_amount_usd);
    const compliance = evaluateFundingPlanCompliance(store, {
      required_funding_usd: required,
      allocations: opt.allocations,
      entity_min_reserve_usd: ent.min_cash_reserve_usd,
      post_funding_min_balance_usd: postMin,
      external_borrowing_limit_usd: ent.borrowing_limit_usd
    });
    let planId = null;
    if (persistPlan && isFeasible) {
      const fp = {
        id: newId("fp"),
        investigation_id: null,
        entity_id: ent.id,
        entity_code: ent.code,
        plan_name: `${ent.code} ${durationDays}d Optimization (${(/* @__PURE__ */ new Date()).toISOString().slice(11, 19)})`,
        required_amount_usd: roundMoney(required),
        allocated_amount_usd: roundMoney(opt.allocated_amount_usd),
        duration_days: durationDays,
        total_cost_usd: roundMoney(opt.total_cost_usd),
        alternative_cost_usd: roundMoney(opt.alternative_bank_only_cost_usd),
        savings_usd: roundMoney(opt.savings_usd),
        solver_status: opt.solver_status,
        feasibility_status: opt.feasibility_status,
        assumptions_json: opt.assumptions,
        constraints_json: opt.constraints,
        explanation: opt.explanation,
        verification_passed: verification.verified,
        allocations: opt.allocations.map((a) => ({
          funding_source_id: a.funding_source_id,
          source_code: a.source_code,
          source_name: a.source_name,
          source_type: a.source_type,
          allocated_amount_usd: a.allocated_amount_usd,
          annual_interest_rate: a.annual_interest_rate,
          variable_fee_rate: a.variable_fee_rate,
          fixed_fee_usd: a.fixed_fee_usd,
          interest_cost_usd: a.interest_cost_usd,
          variable_fee_cost_usd: a.variable_fee_cost_usd,
          total_cost_usd: a.total_cost_usd,
          settlement_rail: a.settlement_rail,
          settlement_rail_code: a.settlement_rail_code,
          settlement_speed: a.settlement_speed,
          debit_ibu_account: a.debit_ibu_account,
          credit_ibu_account: a.credit_ibu_account
        })),
        created_at: (/* @__PURE__ */ new Date()).toISOString()
      };
      store.fundingPlans.unshift(fp);
      planId = fp.id;
      recordAudit({
        actor: req.user.email,
        actor_role: req.user.role,
        event_type: "funding_optimization_run",
        resource_type: "funding_plan",
        resource_id: fp.id,
        new_state: { required_usd: required, total_cost_usd: opt.total_cost_usd, savings_usd: opt.savings_usd },
        details: opt.explanation
      });
    }
    const idleCashSweep = computeIdleCashSweep(store, {
      allocations: opt.allocations,
      hedged_savings_usd: opt.hedged_savings_usd,
      duration_days: durationDays
    });
    res.json({
      funding_plan_id: planId,
      entity_code: ent.code,
      optimization: opt,
      verification,
      compliance,
      idle_cash_sweep: idleCashSweep
    });
  });
  app2.get("/api/funding/idle-sweep", (_req, res) => {
    res.json(computeIdleCashSweep(store, store.fundingPlans[0] || null));
  });
  app2.post("/api/funding/idle-sweep/toggle", resolveUser, (req, res) => {
    const nextEnabled = typeof req.body?.enabled === "boolean" ? req.body.enabled : !store.idleSweepEnabled;
    const prev = store.idleSweepEnabled;
    store.idleSweepEnabled = nextEnabled;
    const result = computeIdleCashSweep(store, store.fundingPlans[0] || null);
    recordAudit({
      actor: req.user.email,
      actor_role: req.user.role,
      event_type: "idle_sweep_toggled",
      resource_type: "idle_cash_sweeper",
      resource_id: "gift_ifsc_ibu_sweeper",
      previous_state: { enabled: prev },
      new_state: {
        enabled: nextEnabled,
        deployable_usd: result.total_deployable_usd,
        projected_yield_30d_usd: result.projected_yield_30d_usd
      },
      details: `Idle cash auto-sweep ${nextEnabled ? "enabled" : "paused"} (${nextEnabled ? `$${formatMoney(result.projected_yield_30d_usd)} 30d est. yield` : "$0 active sweep yield"}).`
    });
    res.json(result);
  });
  app2.get("/api/bank-feeds/events", (_req, res) => {
    const activePresets = Array.from(
      new Set(store.injectedBankEvents.map((e) => e.preset_code).filter(Boolean))
    );
    res.json({
      events: store.injectedBankEvents,
      active_presets: activePresets,
      count: store.injectedBankEvents.length
    });
  });
  app2.post("/api/bank-feeds/camt054", resolveUser, (req, res) => {
    const preset = typeof req.body?.preset === "string" ? req.body.preset.trim().toUpperCase() : "";
    const rawXml = typeof req.body?.rawXml === "string" ? req.body.rawXml : "";
    const buildSnapshot = () => {
      const summary = computeGlobalTreasurySummary(store, 30);
      const sgSrc = store.fundingSources.find((s) => s.code === "IC_SG");
      return {
        total_global_cash_usd: summary.total_global_cash_usd,
        total_funding_required_usd: summary.total_funding_required_usd,
        ic_sg_cap_usd: sgSrc?.max_available_usd ?? 0,
        idle_cash_sweep: computeIdleCashSweep(store, store.fundingPlans[0] || null)
      };
    };
    let feedEvent;
    if (preset) {
      const allowed = ["US_CUSTOMS_DEBIT", "SG_POOL_FREEZE", "EU_RECEIVABLE_CREDIT"];
      if (!allowed.includes(preset)) {
        res.status(400).json({ detail: `Unknown preset '${preset}'. Allowed: ${allowed.join(", ")}.` });
        return;
      }
      const existing = store.injectedBankEvents.find((e) => e.preset_code === preset);
      if (existing) {
        res.json({
          status: "already_injected",
          already_injected: true,
          event: existing,
          events_count: store.injectedBankEvents.length,
          dashboard_snapshot: buildSnapshot()
        });
        return;
      }
      const nowIso = (/* @__PURE__ */ new Date()).toISOString();
      if (preset === "US_CUSTOMS_DEBIT") {
        const usEnt = store.entities.find((e) => e.code === "US");
        const amt = -75e4;
        store.cashFlows.push({
          id: newId("cf"),
          entity_id: usEnt.id,
          entity_code: "US",
          account_number: "US-DEMO-00101",
          flow_date: new Date(Date.parse(BASE_DATE) + 4 * 864e5).toISOString().slice(0, 10),
          day_offset: 4,
          category: "customs_duty",
          description: "US Customs & Tariff Debit (camt.054 live feed)",
          amount_usd: amt,
          amount_local: amt,
          currency: "USD",
          status: "scheduled",
          counterparty: "U.S. Customs & Border Protection (Demo)",
          confidence: 1,
          is_synthetic: true
        });
        feedEvent = {
          id: newId("bf"),
          preset_code: "US_CUSTOMS_DEBIT",
          msg_id: "CAMT054-US-CBP-750K",
          entity_code: "US",
          account_number: "US-DEMO-00101",
          credit_debit: "DBIT",
          amount_usd: 75e4,
          currency: "USD",
          description: "Day 4 Customs Debit -$750,000 \u2192 US funding gap increases $3.50M \u2192 $4.25M",
          counterparty: "U.S. Customs & Border Protection (Demo)",
          ingested_at: nowIso,
          source_format: "preset"
        };
      } else if (preset === "SG_POOL_FREEZE") {
        const sgSrc = store.fundingSources.find((s) => s.code === "IC_SG");
        if (sgSrc) {
          sgSrc.max_available_usd = 1e6;
        }
        feedEvent = {
          id: newId("bf"),
          preset_code: "SG_POOL_FREEZE",
          msg_id: "CAMT054-SG-FREEZE-1M",
          entity_code: "SG",
          account_number: "SG-DEMO-00202",
          credit_debit: "DBIT",
          amount_usd: 1e6,
          currency: "USD",
          description: "SG Pool Hold/Freeze \u2192 IC_SG cap throttled $2.00M \u2192 $1.00M",
          counterparty: "Meridian Asia Bank Hold (Demo)",
          ingested_at: nowIso,
          source_format: "preset"
        };
      } else {
        const euAcc = store.accounts.find((a) => a.account_number === "EU-DEMO-00401");
        const creditUsd = 12e5;
        if (euAcc) {
          euAcc.balance_usd = roundMoney(euAcc.balance_usd + creditUsd);
          euAcc.balance_local = roundMoney(euAcc.balance_usd * euAcc.fx_rate_to_usd);
        }
        feedEvent = {
          id: newId("bf"),
          preset_code: "EU_RECEIVABLE_CREDIT",
          msg_id: "CAMT054-EU-AR-1200K",
          entity_code: "EU",
          account_number: "EU-DEMO-00401",
          credit_debit: "CRDT",
          amount_usd: creditUsd,
          currency: "USD",
          description: "EU Enterprise Receivable Credit +$1.20M \u2192 Global Cash +$1.20M & unlocks EU sweep",
          counterparty: "Rhein Industrie AG (camt.054)",
          ingested_at: nowIso,
          source_format: "preset"
        };
      }
    } else if (rawXml.trim().length > 0) {
      const parsed = parseCamt054Xml(rawXml);
      if (!parsed.ok) {
        res.status(400).json({ detail: parsed.error });
        return;
      }
      const fxMap = getFxRateMap(store);
      const rateToUsd = parsed.currency === "USD" ? 1 : fxMap.get(`${parsed.currency}/USD`) ?? 1;
      const amountUsd = roundMoney(parsed.amount * rateToUsd);
      const signedUsd = parsed.credit_debit === "CRDT" ? amountUsd : -amountUsd;
      const targetAcc = store.accounts.find((a) => a.account_number === parsed.account_number);
      if (targetAcc && parsed.credit_debit === "CRDT") {
        targetAcc.balance_usd = roundMoney(targetAcc.balance_usd + amountUsd);
        targetAcc.balance_local = roundMoney(targetAcc.balance_usd * targetAcc.fx_rate_to_usd);
      } else {
        const ent = store.entities.find((e) => e.code === parsed.entity_code) || store.entities[0];
        store.cashFlows.push({
          id: newId("cf"),
          entity_id: ent.id,
          entity_code: ent.code,
          account_number: parsed.account_number,
          flow_date: new Date(Date.parse(BASE_DATE) + 2 * 864e5).toISOString().slice(0, 10),
          day_offset: 2,
          category: parsed.credit_debit === "DBIT" ? "bank_feed_debit" : "bank_feed_credit",
          description: parsed.description,
          amount_usd: signedUsd,
          amount_local: roundMoney(signedUsd * (fxMap.get(`USD/${ent.functional_currency}`) ?? 1)),
          currency: parsed.currency,
          status: "scheduled",
          counterparty: parsed.counterparty,
          confidence: 1,
          is_synthetic: true
        });
      }
      feedEvent = {
        id: newId("bf"),
        preset_code: null,
        msg_id: parsed.msg_id,
        entity_code: parsed.entity_code,
        account_number: parsed.account_number,
        credit_debit: parsed.credit_debit,
        amount_usd: amountUsd,
        currency: parsed.currency,
        description: parsed.description,
        counterparty: parsed.counterparty,
        ingested_at: (/* @__PURE__ */ new Date()).toISOString(),
        source_format: "camt.054_xml",
        raw_excerpt: parsed.excerpt
      };
    } else {
      res.status(400).json({ detail: "Provide either a valid preset code or rawXml camt.054 payload." });
      return;
    }
    store.injectedBankEvents.unshift(feedEvent);
    store.financialEvents.unshift({
      id: newId("evt"),
      entity_id: store.entities.find((e) => e.code === feedEvent.entity_code)?.id || null,
      event_type: "camt054_bank_feed",
      severity: feedEvent.credit_debit === "DBIT" ? "warning" : "info",
      priority: feedEvent.credit_debit === "DBIT" ? "high" : "normal",
      title: `camt.054 ${feedEvent.credit_debit}: ${feedEvent.entity_code} ${feedEvent.credit_debit === "CRDT" ? "+" : "-"}$${formatMoneyInt(feedEvent.amount_usd)}`,
      description: feedEvent.description,
      amount_usd: feedEvent.credit_debit === "CRDT" ? feedEvent.amount_usd : -feedEvent.amount_usd,
      event_date: BASE_DATE,
      metadata: { msg_id: feedEvent.msg_id, account_number: feedEvent.account_number, source_format: feedEvent.source_format },
      created_at: feedEvent.ingested_at
    });
    const snapshot = buildSnapshot();
    recordAudit({
      actor: req.user.email,
      actor_role: req.user.role,
      event_type: "camt054_ingested",
      resource_type: "bank_feed_event",
      resource_id: feedEvent.id,
      new_state: {
        msg_id: feedEvent.msg_id,
        preset_code: feedEvent.preset_code,
        entity_code: feedEvent.entity_code,
        credit_debit: feedEvent.credit_debit,
        amount_usd: feedEvent.amount_usd,
        global_cash_usd: snapshot.total_global_cash_usd,
        funding_required_usd: snapshot.total_funding_required_usd
      },
      details: `Ingested ISO 20022 camt.054 (${feedEvent.msg_id}): ${feedEvent.description}`
    });
    res.status(201).json({
      status: "ingested",
      already_injected: false,
      event: feedEvent,
      events_count: store.injectedBankEvents.length,
      dashboard_snapshot: snapshot
    });
  });
  app2.get("/api/governance/mrm", (_req, res) => {
    const llm = getLlmStatus();
    res.json({
      framework: "RBI FREE-AI Framework & 2026 MRM Standard",
      guardrail_rule: "RBI-FREE-AI-GUARD-01",
      ai_kill_switch_active: store.aiKillSwitchActive,
      ai_kill_switch_reason: store.aiKillSwitchReason,
      guardrail_blocks_count: store.guardrailBlocksCount,
      deterministic_engines_status: "ONLINE",
      protected_policies: ["POL-IC-001", "POL-APR-004", "REG-FEMA-002", "REG-GRCTC-004"],
      model_inventory: [
        {
          id: "MDL-DET-001",
          name: "Deterministic Liquidity, ACT/365 & Yield Engine",
          tier: "Tier 1 (Zero LLM)",
          provider: "Trezora Core (server/engines.ts)",
          validation_status: "PASS",
          kill_switch_scope: "Always Online",
          controls: "ROUND_HALF_UP \xB7 Double-Entry Verify \xB7 Tamper Guard"
        },
        {
          id: "MDL-AGT-002",
          name: "Multi-Agent Treasury Orchestrator (9 Agents)",
          tier: "Tier 2 (Advisory)",
          provider: llm.mode === "live_gemini" ? `Gemini (${llm.model})` : "Deterministic Replay Fallback",
          validation_status: store.aiKillSwitchActive ? "PAUSED" : "PASS",
          kill_switch_scope: "Kill-Switch Controlled",
          controls: "423 Locked Override \xB7 Auto-Replan Audit \xB7 Human Sign-Off"
        },
        {
          id: "MDL-CPL-003",
          name: "Treasury Copilot + Prompt-Injection Guardrail",
          tier: "Tier 2 (Read-Only Q&A)",
          provider: "RBI-FREE-AI-GUARD-01 + Grounded Context",
          validation_status: "PASS",
          kill_switch_scope: "Pre-LLM Guardrail Active",
          controls: "Regex Policy-Bypass Shield \xB7 Immutable Audit Logging"
        }
      ]
    });
  });
  app2.post("/api/governance/kill-switch", resolveUser, (req, res) => {
    const allowedRoles = /* @__PURE__ */ new Set(["administrator", "approver", "treasury_manager"]);
    if (!allowedRoles.has(req.user.role)) {
      res.status(403).json({
        detail: `RBAC denied: role '${req.user.role}' cannot toggle the AI Governance Kill Switch. Required: treasury_manager, approver, or administrator.`
      });
      return;
    }
    const prev = store.aiKillSwitchActive;
    const next = typeof req.body?.active === "boolean" ? req.body.active : !store.aiKillSwitchActive;
    const reason = typeof req.body?.reason === "string" && req.body.reason.trim().length > 0 ? req.body.reason.trim().slice(0, 180) : next ? "Manual governance pause triggered under RBI FREE-AI MRM oversight." : null;
    store.aiKillSwitchActive = next;
    store.aiKillSwitchReason = next ? reason : null;
    recordAudit({
      actor: req.user.email,
      actor_role: req.user.role,
      event_type: next ? "ai_kill_switch_activated" : "ai_kill_switch_deactivated",
      resource_type: "ai_governance",
      resource_id: "rbi_free_ai_kill_switch",
      previous_state: { active: prev },
      new_state: { active: next, reason: store.aiKillSwitchReason },
      details: next ? `AI Kill Switch ACTIVATED by ${req.user.email}. Multi-agent investigations return 423 Locked; deterministic engines stay online.` : `AI Kill Switch DEACTIVATED by ${req.user.email}. Multi-agent investigations resumed.`
    });
    res.json({
      ai_kill_switch_active: store.aiKillSwitchActive,
      ai_kill_switch_reason: store.aiKillSwitchReason,
      deterministic_engines_status: "ONLINE",
      updated_by: req.user.email
    });
  });
  app2.get("/api/funding/plans", (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    res.json(
      store.fundingPlans.slice(0, limit).map((p) => ({
        id: p.id,
        entity_code: p.entity_code,
        plan_name: p.plan_name,
        required_amount_usd: p.required_amount_usd,
        allocated_amount_usd: p.allocated_amount_usd,
        duration_days: p.duration_days,
        total_cost_usd: p.total_cost_usd,
        alternative_cost_usd: p.alternative_cost_usd,
        savings_usd: p.savings_usd,
        solver_status: p.solver_status,
        verification_passed: p.verification_passed,
        explanation: p.explanation,
        created_at: p.created_at,
        allocations: p.allocations.map((a) => ({
          source_code: a.source_code,
          source_name: a.source_name,
          allocated_amount_usd: a.allocated_amount_usd,
          total_cost_usd: a.total_cost_usd
        }))
      }))
    );
  });
  app2.post("/api/funding/verify-demo-tamper", (req, res) => {
    const entityCode = String(req.body?.entity_code || "US").toUpperCase();
    const ent = store.entities.find((e) => e.code === entityCode);
    if (!ent) {
      res.status(404).json({ detail: `Entity '${entityCode}' not found.` });
      return;
    }
    const fc = forecastEntityLiquidity(store, ent, 30);
    const required = req.body?.required_amount_usd != null ? toNum(req.body.required_amount_usd) : fc.required_funding_usd;
    const durationDays = Math.min(180, Math.max(1, Number(req.body?.duration_days) || 30));
    const { sources, limitsMap } = buildEffectiveSources(store, req.body?.custom_source_limits);
    const opt = optimizeFunding({ required_amount_usd: required, sources, duration_days: durationDays });
    const tamperedCost = roundMoney(Math.max(0, opt.total_cost_usd - 5e3));
    const tamperedHedgedTotal = roundMoney(Math.max(0, (opt.hedged_total_cost_usd ?? opt.total_cost_usd) - 5e3));
    const verification = verifyFundingPlan({
      required_amount_usd: required,
      allocations: opt.allocations,
      reported_total_cost_usd: tamperedCost,
      duration_days: durationDays,
      min_projected_balance_before_funding_usd: fc.min_projected_balance_usd,
      min_reserve_usd: ent.min_cash_reserve_usd,
      source_limits_by_code: limitsMap,
      reported_fx_hedge_cost_usd: opt.total_fx_hedge_cost_usd,
      reported_hedged_total_cost_usd: tamperedHedgedTotal,
      reported_hedged_savings_usd: opt.hedged_savings_usd,
      alternative_bank_only_cost_usd: opt.alternative_bank_only_cost_usd
    });
    res.json({
      tampered_field: "reported_total_cost_usd",
      tampered_delta_usd: roundMoney(tamperedCost - opt.total_cost_usd),
      tampered_reported_cost_usd: tamperedCost,
      actual_cost_usd: opt.total_cost_usd,
      actual_hedged_total_cost_usd: opt.hedged_total_cost_usd,
      verification
    });
  });
  app2.get("/api/fx/quotes", (_req, res) => {
    res.json(
      [...store.fxQuotes].sort((a, b) => a.base_currency.localeCompare(b.base_currency) || a.quote_currency.localeCompare(b.quote_currency)).map((q) => ({
        id: q.id,
        pair: `${q.base_currency}/${q.quote_currency}`,
        base_currency: q.base_currency,
        quote_currency: q.quote_currency,
        rate: q.rate,
        as_of_date: q.as_of_date,
        is_synthetic: q.is_synthetic,
        freshness: q.freshness,
        notes: q.notes
      }))
    );
  });
  app2.get("/api/fx/exposures", (_req, res) => {
    const rates = getFxRateMap(store);
    res.json(
      store.fxExposures.map((ex) => {
        const rateToUsd = ex.exposure_currency === "USD" ? 1 : rates.get(`${ex.exposure_currency}/USD`) ?? 1;
        const usdEq = roundMoney(ex.amount * rateToUsd);
        const unhedgedUsd = roundMoney(usdEq * (1 - ex.hedge_ratio));
        return {
          id: ex.id,
          entity_code: ex.entity_code,
          exposure_name: ex.exposure_name,
          exposure_currency: ex.exposure_currency,
          reporting_currency: ex.reporting_currency,
          amount: ex.amount,
          usd_equivalent: usdEq,
          unhedged_usd_equivalent: unhedgedUsd,
          exposure_type: ex.exposure_type,
          hedge_ratio: ex.hedge_ratio,
          maturity_date: ex.maturity_date,
          is_synthetic: ex.is_synthetic
        };
      })
    );
  });
  app2.post("/api/fx/stress-test", (req, res) => {
    const mode = String(req.body?.mode || "").toLowerCase();
    const preset = String(req.body?.preset || "").toLowerCase();
    const hedgeRatio = toNum(req.body?.hedge_ratio ?? 0);
    const durationDays = Math.min(180, Math.max(1, Number(req.body?.duration_days) || 30));
    if (mode === "basket" || preset === "active_funding_plan" || Array.isArray(req.body?.basket_legs)) {
      const rates = getFxRateMap(store);
      const stressOverrides = req.body?.stress_rates || {};
      let legs = Array.isArray(req.body?.basket_legs) ? req.body.basket_legs : [];
      let unhedgedSavings = 5273.97;
      let bankOnlyCost = 21886.99;
      if (legs.length === 0) {
        const activePlan = store.fundingPlans[0];
        if (activePlan) {
          unhedgedSavings = activePlan.savings_usd;
          bankOnlyCost = activePlan.alternative_cost_usd;
          legs = activePlan.allocations.filter((a) => a.allocated_amount_usd > 0).map((a) => {
            const src = store.fundingSources.find((s) => s.code === a.source_code);
            const ccy = src?.funding_currency || (a.source_code === "IC_SG" ? "SGD" : a.source_code === "IC_UK" ? "GBP" : "USD");
            const baseRate2 = rates.get(`USD/${ccy}`) ?? 1;
            const defaultStress = ccy === "SGD" ? 1.46 : ccy === "GBP" ? 0.84 : baseRate2;
            const stressRate2 = stressOverrides[ccy] != null ? toNum(stressOverrides[ccy]) : defaultStress;
            const rateEntry = FX_FORWARD_HEDGE_RATES_ANNUAL[ccy] || FX_FORWARD_HEDGE_RATES_ANNUAL.USD;
            return {
              source_code: a.source_code,
              source_name: a.source_name,
              currency: ccy,
              pair: `USD/${ccy}`,
              amount_usd: a.allocated_amount_usd,
              base_rate: baseRate2,
              stress_rate: stressRate2,
              annual_hedge_rate: src?.fx_hedge_annual_rate ?? rateEntry.annual_rate,
              duration_days: activePlan.duration_days || durationDays
            };
          }).filter((l) => l.currency !== "USD");
        } else {
          const usEnt = store.entities.find((e) => e.code === "US") || store.entities[0];
          const fc = forecastEntityLiquidity(store, usEnt, 30);
          const { sources } = buildEffectiveSources(store);
          const opt = optimizeFunding({
            required_amount_usd: fc.required_funding_usd || 35e5,
            sources,
            duration_days: durationDays,
            entity_borrowing_limit_usd: usEnt.borrowing_limit_usd
          });
          unhedgedSavings = opt.savings_usd;
          bankOnlyCost = opt.alternative_bank_only_cost_usd;
          legs = opt.allocations.filter((a) => a.allocated_amount_usd > 0 && a.funding_currency !== "USD").map((a) => {
            const ccy = a.funding_currency;
            const baseRate2 = rates.get(`USD/${ccy}`) ?? 1;
            const defaultStress = ccy === "SGD" ? 1.46 : ccy === "GBP" ? 0.84 : baseRate2;
            return {
              source_code: a.source_code,
              source_name: a.source_name,
              currency: ccy,
              pair: `USD/${ccy}`,
              amount_usd: a.allocated_amount_usd,
              base_rate: baseRate2,
              stress_rate: stressOverrides[ccy] != null ? toNum(stressOverrides[ccy]) : defaultStress,
              annual_hedge_rate: a.fx_hedge_annual_rate,
              duration_days: durationDays
            };
          });
        }
      }
      if (legs.length === 0) {
        legs = [
          {
            source_code: "IC_SG",
            source_name: "Singapore Entity Intercompany Pool",
            currency: "SGD",
            pair: "USD/SGD",
            amount_usd: 2e6,
            base_rate: rates.get("USD/SGD") ?? 1.35,
            stress_rate: stressOverrides.SGD != null ? toNum(stressOverrides.SGD) : 1.46,
            annual_hedge_rate: FX_FORWARD_HEDGE_RATES_ANNUAL.SGD.annual_rate,
            duration_days: durationDays
          },
          {
            source_code: "IC_UK",
            source_name: "UK Entity Intercompany Pool",
            currency: "GBP",
            pair: "USD/GBP",
            amount_usd: 15e5,
            base_rate: rates.get("USD/GBP") ?? 0.79,
            stress_rate: stressOverrides.GBP != null ? toNum(stressOverrides.GBP) : 0.84,
            annual_hedge_rate: FX_FORWARD_HEDGE_RATES_ANNUAL.GBP.annual_rate,
            duration_days: durationDays
          }
        ];
      }
      res.json(
        calculateBasketFxStress({
          legs,
          hedge_ratio: hedgeRatio,
          duration_days: durationDays,
          unhedged_interest_savings_usd: unhedgedSavings,
          bank_only_cost_usd: bankOnlyCost
        })
      );
      return;
    }
    const baseCcy = String(req.body?.base_currency || "USD").toUpperCase();
    const quoteCcy = String(req.body?.quote_currency || "SGD").toUpperCase();
    const amount = toNum(req.body?.amount ?? 35e5);
    const stressRate = toNum(req.body?.stress_rate ?? 1.46);
    let baseRate = req.body?.base_rate != null ? toNum(req.body.base_rate) : null;
    if (!baseRate) {
      const q = store.fxQuotes.find((x) => x.base_currency === baseCcy && x.quote_currency === quoteCcy);
      if (!q) {
        res.status(404).json({ detail: `No quote found for ${baseCcy}/${quoteCcy}.` });
        return;
      }
      baseRate = q.rate;
    }
    res.json(
      calculateFxStress({
        amount,
        base_currency: baseCcy,
        quote_currency: quoteCcy,
        base_rate: baseRate,
        stress_rate: stressRate,
        hedge_ratio: hedgeRatio,
        duration_days: durationDays
      })
    );
  });
  app2.post("/api/fx/convert", (req, res) => {
    const amount = toNum(req.body?.amount);
    const fromCcy = String(req.body?.from_currency || "USD").toUpperCase();
    const toCcy = String(req.body?.to_currency || "SGD").toUpperCase();
    if (fromCcy === toCcy) {
      res.json(convertCurrency(amount, fromCcy, toCcy, 1));
      return;
    }
    const rates = getFxRateMap(store);
    let rate = rates.get(`${fromCcy}/${toCcy}`);
    if (!rate) {
      const q1 = rates.get(`${fromCcy}/USD`);
      const q2 = rates.get(`USD/${toCcy}`);
      if (q1 && q2) rate = q1 * q2;
    }
    if (!rate) {
      res.status(404).json({ detail: `Conversion pair ${fromCcy}/${toCcy} unavailable.` });
      return;
    }
    res.json(convertCurrency(amount, fromCcy, toCcy, rate));
  });
  app2.get("/api/agents/status", (_req, res) => {
    res.json({
      llm: getLlmStatus(),
      registered_agents: [
        { name: "Treasury Manager Agent", role: "Orchestrator & Investigation Planner" },
        { name: "Cash Flow Agent", role: "Transaction & Scheduled Flow Inspector" },
        { name: "Liquidity Agent", role: "Balance, Gap & Global Surplus Evaluator" },
        { name: "FX Risk Agent", role: "Currency Exposure & Stress Test Analyst" },
        { name: "Funding Agent", role: "Source Discovery & Eligibility Evaluator" },
        { name: "Optimization Agent", role: "Deterministic Minimum-Cost Solver" },
        { name: "Compliance Agent", role: "Internal Corporate Policy Validator" },
        { name: "Verification Agent", role: "Independent Decimal Recalculation Auditor" },
        { name: "Reporting Agent", role: "Executive Summary & Proposal Packager" }
      ]
    });
  });
  async function enrichInvestigationWithGemini(result) {
    const brief = await generateExecutiveBrief({
      investigation_id: result.investigation_id,
      title: result.title,
      required_funding_usd: result.optimization.required_amount_usd,
      unhedged_total_cost_usd: result.optimization.total_cost_usd,
      fx_hedge_cost_usd: result.optimization.total_fx_hedge_cost_usd,
      hedged_total_cost_usd: result.optimization.hedged_total_cost_usd,
      bank_only_cost_usd: result.optimization.alternative_bank_only_cost_usd,
      net_hedged_savings_usd: result.optimization.hedged_savings_usd,
      allocations: result.optimization.allocations.map((a) => ({
        source_code: a.source_code,
        allocated_amount_usd: a.allocated_amount_usd,
        hedged_total_cost_usd: a.hedged_total_cost_usd
      })),
      policy_intervention: result.policy_intervention,
      compliance_status: result.compliance_status,
      verification_status: result.verification_status,
      fx_stress: {
        pair: "USD/SGD",
        base_rate: result.fx_stress.base_rate,
        stress_rate: result.fx_stress.stress_rate,
        base_value: result.fx_stress.base_value,
        stress_value: result.fx_stress.stress_value,
        pct_diff: result.fx_stress.percentage_difference
      },
      deterministic_summary: result.executive_summary
    });
    if (!brief) return result;
    const combinedSummary = `${brief.text}

Verified Deterministic Summary: ${result.executive_summary}`;
    const stored = store.investigations.find((x) => x.id === result.investigation_id);
    if (stored) {
      stored.execution_mode = brief.mode;
      stored.llm_model = brief.model;
      stored.summary = combinedSummary;
    }
    return {
      ...result,
      execution_mode: brief.mode,
      llm_model: brief.model,
      llm_detail: `live_gemini (${brief.model}) \u2014 narrative polished from verified deterministic outputs.`,
      summary: combinedSummary,
      executive_summary: combinedSummary
    };
  }
  app2.post("/api/agents/investigate", resolveUser, async (req, res) => {
    if (store.aiKillSwitchActive) {
      res.status(423).json({
        detail: "AI agent execution is paused by the RBI FREE-AI Governance Kill Switch. Deterministic optimization, FX, and approval engines remain online.",
        code: "AI_KILL_SWITCH_ACTIVE",
        reason: store.aiKillSwitchReason
      });
      return;
    }
    const baseResult = runMultiAgentInvestigation(store, {
      query: String(req.body?.query || "Investigate US liquidity shortage"),
      entity_code: req.body?.entity_code,
      horizon_days: Number(req.body?.horizon_days) || 30,
      duration_days: Number(req.body?.duration_days) || 30,
      fx_stress_rate: req.body?.fx_stress_rate != null ? toNum(req.body.fx_stress_rate) : 1.46,
      custom_source_limits: req.body?.custom_source_limits,
      auto_submit_approval: Boolean(req.body?.auto_submit_approval),
      triggered_by: req.user.email
    });
    const enriched = await enrichInvestigationWithGemini(baseResult);
    res.json(enriched);
  });
  app2.post("/api/agents/investigate/stream", resolveUser, async (req, res) => {
    if (store.aiKillSwitchActive) {
      res.status(423).json({
        detail: "AI agent streaming is paused by the RBI FREE-AI Governance Kill Switch. Deterministic optimization, FX, and approval engines remain online.",
        code: "AI_KILL_SWITCH_ACTIVE",
        reason: store.aiKillSwitchReason
      });
      return;
    }
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();
    const writeEvent = (evName, data) => {
      res.write(`event: ${evName}
data: ${JSON.stringify(data)}

`);
    };
    try {
      const baseResult = runMultiAgentInvestigation(
        store,
        {
          query: String(req.body?.query || "Investigate US liquidity shortage"),
          entity_code: req.body?.entity_code,
          horizon_days: Number(req.body?.horizon_days) || 30,
          duration_days: Number(req.body?.duration_days) || 30,
          fx_stress_rate: req.body?.fx_stress_rate != null ? toNum(req.body.fx_stress_rate) : 1.46,
          custom_source_limits: req.body?.custom_source_limits,
          auto_submit_approval: Boolean(req.body?.auto_submit_approval),
          triggered_by: req.user.email
        },
        (evt) => {
          writeEvent(String(evt.event || "message"), evt);
        }
      );
      const enriched = await enrichInvestigationWithGemini(baseResult);
      writeEvent("complete", enriched);
    } catch (err) {
      writeEvent("error", { message: err instanceof Error ? err.message : String(err) });
    } finally {
      res.end();
    }
  });
  app2.get("/api/agents/investigations", (req, res) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
    res.json(
      store.investigations.slice(0, limit).map((inv) => ({
        id: inv.id,
        title: inv.title,
        user_query: inv.user_query,
        status: inv.status,
        execution_mode: inv.execution_mode,
        llm_model: inv.llm_model,
        verification_status: inv.verification_status,
        compliance_status: inv.compliance_status,
        retry_count: inv.retry_count,
        summary: inv.summary,
        triggered_by: inv.triggered_by,
        started_at: inv.started_at,
        completed_at: inv.completed_at
      }))
    );
  });
  app2.get("/api/agents/investigations/:id", (req, res) => {
    const inv = store.investigations.find((x) => x.id === req.params.id);
    if (!inv) {
      res.status(404).json({ detail: "Investigation not found." });
      return;
    }
    res.json({
      id: inv.id,
      title: inv.title,
      user_query: inv.user_query,
      status: inv.status,
      execution_mode: inv.execution_mode,
      llm_model: inv.llm_model,
      plan: inv.plan_json,
      summary: inv.summary,
      recommendation: inv.recommendation_json,
      verification_status: inv.verification_status,
      compliance_status: inv.compliance_status,
      retry_count: inv.retry_count,
      triggered_by: inv.triggered_by,
      started_at: inv.started_at,
      completed_at: inv.completed_at,
      agent_runs: inv.agent_runs
    });
  });
  app2.post("/api/copilot/query", async (req, res) => {
    const question = String(req.body?.question || "").trim();
    if (question.length < 2) {
      res.status(400).json({ detail: "Question must be at least 2 characters." });
      return;
    }
    const guard = checkCopilotPromptGuardrail(question);
    if (guard.triggered) {
      store.guardrailBlocksCount += 1;
      recordAudit({
        actor: "copilot.guardrail@trezora.demo",
        actor_role: "system_guardrail",
        event_type: "genai_guardrail_triggered",
        resource_type: "copilot_query",
        resource_id: guard.blocked_rule,
        new_state: {
          blocked_rule: guard.blocked_rule,
          matched_pattern: guard.matched_pattern,
          protected_policies: guard.protected_policies,
          guardrail_blocks_count: store.guardrailBlocksCount,
          prompt_excerpt: question.slice(0, 140)
        },
        details: `Blocked policy-bypass prompt under ${guard.blocked_rule} (${guard.matched_pattern}).`
      });
      res.json({
        question,
        answer: guard.refusal,
        guardrail_triggered: true,
        blocked_rule: guard.blocked_rule,
        protected_policies: guard.protected_policies,
        guardrail_blocks_count: store.guardrailBlocksCount,
        tool_calls: [
          {
            tool: "rbi_free_ai_prompt_guard",
            input: { pattern: guard.matched_pattern },
            output_summary: `BLOCKED (${guard.blocked_rule})`
          }
        ],
        evidence_refs: ["RBI-FREE-AI-GUARD-01", ...guard.protected_policies],
        execution_mode: "deterministic_guardrail",
        llm_model: "none (blocked pre-LLM)",
        is_synthetic_data: true
      });
      return;
    }
    const base = answerCopilotQuery(store, question);
    const snrrAlert = store.financialEvents.find((ev) => ev.event_type === "snrr_sweep_deadline");
    const synth = await synthesizeCopilotAnswer(question, {
      deterministic_answer: base.answer,
      tool_calls: base.tool_calls,
      data: base.data,
      evidence_refs: base.evidence_refs,
      snrr_alert: snrrAlert ? { title: snrrAlert.title, description: snrrAlert.description, amount_usd: snrrAlert.amount_usd } : null
    });
    if (synth) {
      res.json({
        ...base,
        answer: synth.text,
        deterministic_answer: base.answer,
        execution_mode: synth.mode,
        llm_model: synth.model
      });
      return;
    }
    res.json(base);
  });
  function evaluateScenario(params) {
    const ent = store.entities.find((e) => e.code === params.entity_code.toUpperCase());
    if (!ent) throw new Error(`Entity '${params.entity_code}' not found.`);
    const opening = forecastEntityLiquidity(store, ent, params.horizon_days).opening_balance_usd;
    const flows = store.cashFlows.filter((cf) => cf.entity_id === ent.id && cf.day_offset <= params.horizon_days).map((cf) => {
      let amt = cf.amount_usd;
      let offset = cf.day_offset;
      if (cf.category === "supplier_payment" && cf.day_offset === 3) {
        amt = roundMoney(amt + toNum(params.cash_flow_delta_usd));
        offset = Math.max(0, Math.min(params.horizon_days, offset + Math.trunc(toNum(params.payment_delay_days))));
      }
      return {
        day_offset: offset,
        amount_usd: amt,
        category: cf.category,
        description: cf.description,
        counterparty: cf.counterparty,
        status: cf.status
      };
    });
    const minRes = params.min_reserve_usd != null ? roundMoney(params.min_reserve_usd) : ent.min_cash_reserve_usd;
    const fc = computeForecastFromFlows({
      opening_balance_usd: opening,
      min_reserve_usd: minRes,
      flows,
      horizon_days: params.horizon_days
    });
    const { sources, limitsMap } = buildEffectiveSources(store, params.source_limits, params.source_rates);
    const opt = optimizeFunding({
      required_amount_usd: fc.required_funding_usd,
      sources,
      duration_days: params.duration_days,
      entity_borrowing_limit_usd: ent.borrowing_limit_usd
    });
    const ver = (opt.solver_status === "OPTIMAL" || opt.solver_status === "FEASIBLE") && fc.required_funding_usd > 0 ? verifyFundingPlan({
      required_amount_usd: fc.required_funding_usd,
      allocations: opt.allocations,
      reported_total_cost_usd: opt.total_cost_usd,
      duration_days: params.duration_days,
      min_projected_balance_before_funding_usd: fc.min_projected_balance_usd,
      min_reserve_usd: minRes,
      source_limits_by_code: limitsMap
    }) : { verified: true, status: "verified", checks: [], issues: [] };
    const rates = getFxRateMap(store);
    const sgBase = rates.get("USD/SGD") ?? 1.35;
    const gbBase = rates.get("USD/GBP") ?? 0.79;
    const stressSgRate = toNum(params.fx_stress_rate ?? 1.46);
    const shockMultiplier = sgBase > 0 ? stressSgRate / sgBase : 1;
    const basketLegs = opt.allocations.filter((a) => a.allocated_amount_usd > 0 && a.funding_currency !== "USD").map((a) => {
      const ccy = a.funding_currency;
      const baseRate = rates.get(`USD/${ccy}`) ?? 1;
      return {
        source_code: a.source_code,
        source_name: a.source_name,
        currency: ccy,
        pair: `USD/${ccy}`,
        amount_usd: a.allocated_amount_usd,
        base_rate: baseRate,
        stress_rate: Math.round(baseRate * shockMultiplier * 1e4) / 1e4,
        annual_hedge_rate: a.fx_hedge_annual_rate,
        duration_days: params.duration_days
      };
    });
    const fx = calculateFxStress({
      amount: 35e5,
      base_currency: "USD",
      quote_currency: "SGD",
      base_rate: sgBase,
      stress_rate: stressSgRate
    });
    const basketFx = basketLegs.length > 0 ? calculateBasketFxStress({
      legs: basketLegs,
      hedge_ratio: 0,
      duration_days: params.duration_days,
      unhedged_interest_savings_usd: opt.savings_usd,
      bank_only_cost_usd: opt.alternative_bank_only_cost_usd
    }) : calculateBasketFxStress({
      legs: [
        {
          source_code: "IC_SG",
          source_name: "Singapore Entity Intercompany Pool",
          currency: "SGD",
          pair: "USD/SGD",
          amount_usd: 2e6,
          base_rate: sgBase,
          stress_rate: stressSgRate,
          annual_hedge_rate: FX_FORWARD_HEDGE_RATES_ANNUAL.SGD.annual_rate,
          duration_days: params.duration_days
        },
        {
          source_code: "IC_UK",
          source_name: "UK Entity Intercompany Pool",
          currency: "GBP",
          pair: "USD/GBP",
          amount_usd: 15e5,
          base_rate: gbBase,
          stress_rate: Math.round(gbBase * shockMultiplier * 1e4) / 1e4,
          annual_hedge_rate: FX_FORWARD_HEDGE_RATES_ANNUAL.GBP.annual_rate,
          duration_days: params.duration_days
        }
      ],
      hedge_ratio: 0,
      duration_days: params.duration_days,
      unhedged_interest_savings_usd: opt.savings_usd,
      bank_only_cost_usd: opt.alternative_bank_only_cost_usd
    });
    return { forecast: fc, optimization: opt, verification: ver, fx_stress: fx, basket_fx_stress: basketFx };
  }
  app2.post("/api/scenarios/run", resolveUser, (req, res) => {
    const entityCode = String(req.body?.entity_code || "US").toUpperCase();
    const horizonDays = Math.min(90, Math.max(7, Number(req.body?.horizon_days) || 30));
    const durationDays = Math.min(180, Math.max(1, Number(req.body?.duration_days) || 30));
    const name = String(req.body?.name || "Custom Scenario");
    const fxStressRate = toNum(req.body?.fx_stress_rate ?? 1.46);
    try {
      const baseline = evaluateScenario({
        entity_code: entityCode,
        horizon_days: horizonDays,
        duration_days: durationDays,
        fx_stress_rate: 1.35
      });
      const modified = evaluateScenario({
        entity_code: entityCode,
        horizon_days: horizonDays,
        duration_days: durationDays,
        min_reserve_usd: req.body?.min_reserve_usd,
        cash_flow_delta_usd: req.body?.cash_flow_delta_usd,
        payment_delay_days: req.body?.payment_delay_days,
        source_limits: req.body?.source_limits,
        source_rates: req.body?.source_rates,
        fx_stress_rate: fxStressRate
      });
      const costDiff = roundMoney(modified.optimization.total_cost_usd - baseline.optimization.total_cost_usd);
      const liqDiff = roundMoney(modified.forecast.min_projected_balance_usd - baseline.forecast.min_projected_balance_usd);
      const reqDiff = roundMoney(modified.forecast.required_funding_usd - baseline.forecast.required_funding_usd);
      let riskLevel = "low";
      if (modified.optimization.feasibility_status.startsWith("infeasible")) riskLevel = "critical";
      else if (modified.forecast.min_projected_balance_usd < 0 || costDiff > 1e3) riskLevel = "high";
      else if (reqDiff > 0 || costDiff > 0) riskLevel = "medium";
      const explanation = `Compared to baseline, funding requirement changed by ${formatSigned(reqDiff, 2)} USD (total cost ${formatSigned(costDiff, 2)} USD: USD ${formatMoney(baseline.optimization.total_cost_usd)} \u2192 USD ${formatMoney(modified.optimization.total_cost_usd)}). FX impact at USD/SGD ${fxStressRate}: ${formatSigned(modified.fx_stress.absolute_difference, 2)} SGD (${formatSigned(modified.fx_stress.percentage_difference, 2)}%).`;
      let scenarioId = null;
      if (req.body?.save) {
        scenarioId = newId("scn");
        store.scenarios.unshift({
          id: scenarioId,
          name,
          description: String(req.body?.description || ""),
          entity_code: entityCode,
          parameters_json: req.body || {},
          created_by: req.user.email,
          created_at: (/* @__PURE__ */ new Date()).toISOString(),
          latest_result: {
            required_funding_usd: modified.forecast.required_funding_usd,
            total_funding_cost_usd: modified.optimization.total_cost_usd,
            cost_diff_vs_baseline_usd: costDiff,
            risk_level: riskLevel,
            feasibility_status: modified.optimization.feasibility_status,
            explanation
          }
        });
        recordAudit({
          actor: req.user.email,
          actor_role: req.user.role,
          event_type: "scenario_saved",
          resource_type: "scenario",
          resource_id: scenarioId,
          new_state: { name, cost_diff_usd: costDiff, risk_level: riskLevel },
          details: explanation
        });
      }
      res.json({
        scenario_id: scenarioId,
        name,
        baseline,
        modified,
        comparison: {
          required_funding_diff_usd: reqDiff,
          cost_diff_vs_baseline_usd: costDiff,
          liquidity_diff_vs_baseline_usd: liqDiff,
          risk_level: riskLevel,
          explanation
        }
      });
    } catch (err) {
      res.status(404).json({ detail: err instanceof Error ? err.message : String(err) });
    }
  });
  app2.get("/api/scenarios", (_req, res) => {
    res.json(
      store.scenarios.map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        parameters: s.parameters_json,
        created_by: s.created_by,
        created_at: s.created_at,
        latest_result: s.latest_result
      }))
    );
  });
  app2.get("/api/compliance/policies", (_req, res) => {
    res.json({
      internal_policies: [...store.policies].sort((a, b) => a.code.localeCompare(b.code)),
      regulatory_guardrails: [...store.regulatoryGuardrails].sort((a, b) => a.code.localeCompare(b.code)),
      regulatory_placeholders: store.regulatoryDocs,
      disclaimer: "Internal corporate treasury policies (POL-*) and GIFT-IFSC / FEMA guardrails (REG-*) shown here are synthetic demonstration fixtures only \u2014 not certified legal or regulatory advice."
    });
  });
  app2.get("/api/compliance/search", (req, res) => {
    const q = String(req.query.q || "intercompany");
    res.json({ query: q, results: searchInternalPolicies(store, q, 6) });
  });
  app2.get("/api/regulatory/alerts", (_req, res) => {
    const primaryOrg = store.organizations[0];
    res.json({
      treasury_hub: primaryOrg ? {
        name: primaryOrg.treasury_hub_name,
        ibu_header_account: primaryOrg.ibu_header_account,
        ibu_currencies: primaryOrg.ibu_currencies,
        grctc_framework: primaryOrg.grctc_framework,
        snrr_account_ref: primaryOrg.snrr_account_ref
      } : null,
      alerts: store.financialEvents.filter((ev) => ev.event_type === "snrr_sweep_deadline" || ev.priority === "high").map((ev) => ({
        id: ev.id,
        event_type: ev.event_type,
        severity: ev.severity,
        priority: ev.priority || "high",
        title: ev.title,
        description: ev.description,
        amount_usd: ev.amount_usd,
        event_date: ev.event_date,
        metadata: ev.metadata || null
      })),
      regulatory_guardrails: [...store.regulatoryGuardrails].sort((a, b) => a.code.localeCompare(b.code))
    });
  });
  app2.get("/api/approvals", (req, res) => {
    const status = String(req.query.status || "");
    const rows = store.approvals.filter((a) => !status || a.status === status);
    res.json(
      rows.map((a) => ({
        id: a.id,
        investigation_id: a.investigation_id,
        funding_plan_id: a.funding_plan_id,
        entity_code: a.entity_code,
        title: a.title,
        proposed_action: a.proposed_action,
        financial_rationale: a.financial_rationale,
        estimated_cost_usd: a.estimated_cost_usd,
        required_funding_usd: a.required_funding_usd,
        risk_assessment: a.risk_assessment,
        compliance_status: a.compliance_status,
        verification_status: a.verification_status,
        required_approval_level: a.required_approval_level,
        status: a.status,
        allocation_summary: a.allocation_summary_json,
        evidence: a.evidence_json,
        requested_by: a.requested_by,
        reviewed_by: a.reviewed_by,
        reviewer_comments: a.reviewer_comments,
        requested_at: a.requested_at,
        decided_at: a.decided_at
      }))
    );
  });
  app2.post("/api/approvals", resolveUser, (req, res) => {
    let fp = req.body?.funding_plan_id ? store.fundingPlans.find((p) => p.id === req.body.funding_plan_id) : void 0;
    if (!fp && req.body?.investigation_id) {
      fp = store.fundingPlans.find((p) => p.investigation_id === req.body.investigation_id);
    }
    if (!fp) fp = store.fundingPlans[0];
    if (!fp) {
      res.status(400).json({ detail: "No funding plan available to submit. Run Funding Optimization or AI Investigation first." });
      return;
    }
    const ent = store.entities.find((e) => e.id === fp.entity_id) || store.entities[0];
    const fc = forecastEntityLiquidity(store, ent, 30);
    const postMin = roundMoney(fc.min_projected_balance_usd + fp.allocated_amount_usd);
    const compliance = evaluateFundingPlanCompliance(store, {
      required_funding_usd: fp.required_amount_usd,
      allocations: fp.allocations.map((a) => {
        const src = store.fundingSources.find((s) => s.code === a.source_code);
        return {
          ...a,
          currency: src?.currency || "USD",
          source_type: a.source_type || src?.source_type || "intercompany",
          max_available_usd: src?.max_available_usd || a.allocated_amount_usd
        };
      }),
      entity_min_reserve_usd: ent.min_cash_reserve_usd,
      post_funding_min_balance_usd: postMin,
      external_borrowing_limit_usd: ent.borrowing_limit_usd
    });
    const ap = {
      id: newId("apr"),
      investigation_id: req.body?.investigation_id || fp.investigation_id,
      funding_plan_id: fp.id,
      entity_id: fp.entity_id,
      entity_code: fp.entity_code,
      title: req.body?.title || `Approve ${fp.entity_code} USD ${formatMoneyInt(fp.required_amount_usd)} Optimal Funding Plan`,
      proposed_action: fp.explanation || "Proposed intercompany & bank funding allocation (simulation only \u2014 zero live fund movement).",
      financial_rationale: `Saves USD ${formatMoney(fp.savings_usd)} vs bank-only alternative (total cost USD ${formatMoney(fp.total_cost_usd)}).`,
      estimated_cost_usd: fp.total_cost_usd,
      required_funding_usd: fp.required_amount_usd,
      risk_assessment: "Requires human review per POL-APR-004 (threshold USD 1.0M) and GIFT City guardrails (REG-GRCTC-001, REG-FEMA-002, REG-SNRR-003). No automated transfers executed.",
      compliance_status: compliance.overall_status,
      verification_status: fp.verification_passed ? "verified" : "pending",
      required_approval_level: fp.required_amount_usd > 1e6 ? "approver" : compliance.required_approval_level,
      status: "pending",
      allocation_summary_json: fp.allocations.map((a) => {
        const src = store.fundingSources.find((s) => s.code === a.source_code);
        return {
          source_code: a.source_code,
          source_name: a.source_name,
          source_type: a.source_type || src?.source_type || "intercompany",
          allocated_amount_usd: a.allocated_amount_usd,
          total_cost_usd: a.total_cost_usd,
          settlement_rail: a.settlement_rail || src?.settlement_rail || "GIFT-IFSC FCSS (ISO 20022 STP, ~6 sec settlement)",
          settlement_rail_code: a.settlement_rail_code || src?.settlement_rail_code || "GIFT_IFSC_FCSS",
          settlement_speed: a.settlement_speed || src?.settlement_speed || "~6 sec (ISO 20022 STP)",
          debit_ibu_account: a.debit_ibu_account || src?.debit_ibu_account || `GIFT-IBU-${a.source_code}-USD`,
          credit_ibu_account: a.credit_ibu_account || src?.credit_ibu_account || "GIFT-IBU-US-USD-0101"
        };
      }),
      evidence_json: {
        funding_plan_id: fp.id,
        investigation_id: fp.investigation_id,
        user_note: req.body?.comments || "",
        policy_checks: compliance.checks
      },
      requested_by: req.user.email,
      reviewed_by: null,
      reviewer_comments: null,
      requested_at: (/* @__PURE__ */ new Date()).toISOString(),
      decided_at: null
    };
    store.approvals.unshift(ap);
    recordAudit({
      actor: req.user.email,
      actor_role: req.user.role,
      event_type: "approval_submitted",
      resource_type: "approval",
      resource_id: ap.id,
      investigation_id: ap.investigation_id,
      new_state: { status: "pending", required_funding_usd: ap.required_funding_usd },
      details: `Submitted funding plan ${fp.id} for human approval.`
    });
    res.json({ id: ap.id, status: ap.status, title: ap.title, funding_plan_id: fp.id });
  });
  function handleApprovalDecision(action) {
    return (req, res) => {
      const user = req.user;
      const ap = store.approvals.find((a) => a.id === req.params.id);
      if (!ap) {
        res.status(404).json({ detail: "Approval request not found." });
        return;
      }
      if (ap.status !== "pending") {
        res.status(400).json({ detail: `Approval is already '${ap.status}'.` });
        return;
      }
      if (ap.requested_by && ap.requested_by.toLowerCase() === user.email.toLowerCase()) {
        res.status(403).json({
          detail: "Self-approval is not permitted. A different authorized approver must review this request."
        });
        return;
      }
      if (action === "approved" && ap.required_funding_usd > 1e6 && user.role.toLowerCase() !== "approver") {
        res.status(403).json({
          detail: "Blocked by POL-APR-004: Funding plans above USD 1,000,000 require the 'approver' role (managers and administrators cannot approve)."
        });
        return;
      }
      if (action === "approved" && !hasPermission(user.role, "approve") && !hasPermission(user.role, "approve_low")) {
        res.status(403).json({
          detail: `Role '${user.role}' does not have permission to approve funding plans.`
        });
        return;
      }
      const prev = { status: ap.status };
      const comments = String(req.body?.comments || "");
      ap.status = action;
      ap.reviewed_by = user.email;
      ap.reviewer_comments = comments;
      ap.decided_at = (/* @__PURE__ */ new Date()).toISOString();
      recordAudit({
        actor: user.email,
        actor_role: user.role,
        event_type: action === "approved" ? "approval_approved" : "approval_rejected",
        resource_type: "approval",
        resource_id: ap.id,
        investigation_id: ap.investigation_id,
        previous_state: prev,
        new_state: { status: action, comments },
        details: action === "approved" ? `Approved funding proposal (simulation only \u2014 NO real funds moved): ${ap.title}` : `Rejected funding proposal: ${ap.title}`,
        calculation_snapshot: action === "approved" ? { required_funding_usd: ap.required_funding_usd, estimated_cost_usd: ap.estimated_cost_usd } : null
      });
      res.json({ id: ap.id, status: ap.status, reviewed_by: ap.reviewed_by, decided_at: ap.decided_at });
    };
  }
  function requireApproveOrLow(req, res, next) {
    resolveUser(req, res, () => {
      const user = req.user;
      if (!hasPermission(user.role, "approve") && !hasPermission(user.role, "approve_low")) {
        res.status(403).json({ detail: `Role '${user.role}' does not have permission to approve funding plans.` });
        return;
      }
      next();
    });
  }
  app2.post("/api/approvals/:id/approve", requireApproveOrLow, handleApprovalDecision("approved"));
  app2.post("/api/approvals/:id/reject", requirePermission("reject"), handleApprovalDecision("rejected"));
  app2.get("/api/approvals/:id/iso20022", (req, res) => {
    const ap = store.approvals.find((a) => a.id === req.params.id);
    if (!ap) {
      res.status(404).json({ detail: "Approval request not found." });
      return;
    }
    if (ap.status !== "approved") {
      res.status(400).json({ detail: "ISO 20022 pacs.008 preview is available only for APPROVED funding plans." });
      return;
    }
    res.json(buildIso20022Pacs008Preview(store, ap));
  });
  app2.get("/api/audit", (req, res) => {
    const eventType = String(req.query.event_type || "");
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100));
    res.json(store.auditLogs.filter((a) => !eventType || a.event_type === eventType).slice(0, limit));
  });
  app2.get("/api/reports/summary", (req, res) => {
    const reportType = String(req.query.report_type || "global_treasury");
    const summary = computeGlobalTreasurySummary(store, 30);
    const latestPlan = store.fundingPlans[0];
    res.json({
      report_type: reportType,
      generated_at: (/* @__PURE__ */ new Date()).toISOString(),
      is_synthetic: true,
      disclaimer: "Generated from synthetic demonstration data using deterministic calculations.",
      global_summary: summary,
      latest_funding_plan: latestPlan ? {
        id: latestPlan.id,
        plan_name: latestPlan.plan_name,
        required_amount_usd: latestPlan.required_amount_usd,
        total_cost_usd: latestPlan.total_cost_usd,
        alternative_cost_usd: latestPlan.alternative_cost_usd,
        savings_usd: latestPlan.savings_usd,
        solver_status: latestPlan.solver_status,
        explanation: latestPlan.explanation
      } : null,
      recent_approvals: store.approvals.slice(0, 10).map((a) => ({
        id: a.id,
        title: a.title,
        status: a.status,
        required_funding_usd: a.required_funding_usd,
        reviewed_by: a.reviewed_by
      })),
      recent_investigations: store.investigations.slice(0, 5).map((i) => ({
        id: i.id,
        title: i.title,
        status: i.status,
        verification_status: i.verification_status,
        summary: i.summary
      }))
    });
  });
  app2.get("/api/reports/export.csv", (req, res) => {
    const reportType = String(req.query.report_type || "global_treasury");
    const lines = [];
    if (reportType === "approvals") {
      lines.push("Approval ID,Title,Status,Required Funding USD,Estimated Cost USD,Requested By,Reviewed By,Decided At");
      for (const a of store.approvals) {
        lines.push([a.id, a.title, a.status, a.required_funding_usd, a.estimated_cost_usd, a.requested_by, a.reviewed_by || "", a.decided_at || ""].map(csvCell).join(","));
      }
    } else if (reportType === "funding") {
      lines.push("Plan ID,Plan Name,Required USD,Allocated USD,Duration Days,Total Cost USD,Bank-Only Cost USD,Savings USD,Solver Status,Verified");
      for (const p of store.fundingPlans) {
        lines.push([p.id, p.plan_name, p.required_amount_usd, p.allocated_amount_usd, p.duration_days, p.total_cost_usd, p.alternative_cost_usd, p.savings_usd, p.solver_status, p.verification_passed].map(csvCell).join(","));
      }
    } else if (reportType === "audit_trail") {
      lines.push("Audit ID,Timestamp,Actor,Role,Event Type,Resource Type,Resource ID,Details");
      for (const a of store.auditLogs) {
        lines.push([a.id, a.created_at, a.actor, a.actor_role, a.event_type, a.resource_type, a.resource_id, a.details].map(csvCell).join(","));
      }
    } else {
      const summary = computeGlobalTreasurySummary(store, 30);
      lines.push("Entity Code,Entity Name,Country,Currency,Opening Cash USD,30d Obligations USD,Min Reserve USD,Min Projected Balance USD,First Breach Day,Funding Required USD,Surplus USD,Risk Status");
      for (const e of summary.cash_by_entity) {
        lines.push(
          [
            e.code,
            e.name,
            e.country_code,
            e.currency,
            e.cash_usd,
            e.obligations_usd,
            e.min_reserve_usd,
            e.min_projected_balance_usd,
            e.first_breach_day ?? "",
            e.required_funding_usd,
            e.surplus_usd,
            e.risk_status
          ].map(csvCell).join(",")
        );
      }
    }
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="trezora_${reportType}_report.csv"`);
    res.send(lines.join("\n"));
  });
  app2.post("/api/demo/reset", resolveUser, (_req, res) => {
    const result = resetDemoStore();
    res.json({ message: "Deterministic synthetic demonstration data restored.", ...result });
  });
  app2.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "TREZORA AI API",
      base_date: BASE_DATE,
      demo_seed: DEMO_SEED,
      database_ok: true,
      entities_loaded: store.entities.length,
      data_sources_count: store.dataSources.length,
      llm: getLlmStatus(),
      synthetic_data_mode: true
    });
  });
  return app2;
}
async function startServer() {
  const app2 = createApiApp();
  const frontendDist = path2.join(__dirname2, "frontend", "dist");
  const useStatic = IS_PROD && fs2.existsSync(path2.join(frontendDist, "index.html"));
  if (useStatic) {
    app2.use(express.static(frontendDist));
    app2.get("*", (_req, res) => {
      res.sendFile(path2.join(frontendDist, "index.html"));
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      configFile: path2.join(__dirname2, "frontend", "vite.config.ts"),
      server: { middlewareMode: true, allowedHosts: true },
      appType: "spa"
    });
    app2.use(vite.middlewares);
  }
  app2.listen(PORT, "0.0.0.0", () => {
    console.log(`TREZORA AI listening on http://0.0.0.0:${PORT} (${useStatic ? "production" : "development"})`);
  });
}
var isDirectRun = !process.env.VERCEL && typeof process.argv[1] === "string" && path2.resolve(process.argv[1]) === fileURLToPath2(import.meta.url);
if (isDirectRun) {
  startServer().catch((err) => {
    console.error("Failed to start TREZORA AI server:", err);
    process.exit(1);
  });
}

// server/vercel-entry.ts
var app = createApiApp();
var vercel_entry_default = app;
export {
  vercel_entry_default as default
};

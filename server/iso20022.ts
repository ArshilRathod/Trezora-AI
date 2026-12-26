import crypto from 'node:crypto'
import type { Approval, Store } from './store.ts'
import { roundMoney, toNum } from './money.ts'

function escapeXml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function buildIso20022Pacs008Preview(db: Store, ap: Approval) {
  const org = db.organizations[0]
  const hubName = org?.treasury_hub_name || 'Aurelia Treasury IFSC (GIFT City GRCTC)'
  const headerAccount = org?.ibu_header_account || 'GIFT-IBU-HDR-USD-0001'
  const decidedAt = ap.decided_at || new Date().toISOString()
  const settlementDate = decidedAt.slice(0, 10)
  const reviewer = db.users.find((u) => u.email.toLowerCase() === (ap.reviewed_by || '').toLowerCase())

  const activeAllocs = (ap.allocation_summary_json || []).filter(
    (a) => roundMoney(toNum(a.allocated_amount_usd as number)) > 0
  )

  const transactions = activeAllocs.map((a, idx) => {
    const code = String(a.source_code || `SRC${idx + 1}`).toUpperCase()
    const sourceMeta = db.fundingSources.find((s) => s.code === code)
    const isIntercompany = (sourceMeta?.source_type || a.source_type) === 'intercompany' || code.startsWith('IC_')
    const rail =
      String(a.settlement_rail || sourceMeta?.settlement_rail || '') ||
      (isIntercompany
        ? 'GIFT-IFSC FCSS (ISO 20022 STP, ~6 sec settlement)'
        : 'SWIFT T+1/T+2 (Correspondent Wire)')
    const railCode =
      String(a.settlement_rail_code || sourceMeta?.settlement_rail_code || '') ||
      (isIntercompany ? 'GIFT_IFSC_FCSS' : 'SWIFT_CORRESPONDENT')
    const speed =
      String(a.settlement_speed || sourceMeta?.settlement_speed || '') ||
      (isIntercompany ? '~6 sec (ISO 20022 STP)' : 'T+1 / T+2 business days')
    const debtorAccount =
      String(a.debit_ibu_account || sourceMeta?.debit_ibu_account || '') ||
      (isIntercompany ? `GIFT-IBU-${code}-USD` : 'EXT-BANK-RCF-USD-0901')
    const creditorAccount =
      String(a.credit_ibu_account || sourceMeta?.credit_ibu_account || '') ||
      `GIFT-IBU-${ap.entity_code || 'US'}-USD-0101`
    const amountUsd = roundMoney(toNum(a.allocated_amount_usd as number))

    return {
      index: idx + 1,
      source_code: code,
      source_name: String(a.source_name || sourceMeta?.name || code),
      end_to_end_id: `E2E-${ap.id.slice(-8).toUpperCase()}-${String(idx + 1).padStart(2, '0')}`,
      uetr: crypto
        .createHash('sha256')
        .update(`${ap.id}:${code}:${amountUsd}:${decidedAt}`)
        .digest('hex')
        .replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-4$3-8$4-$5')
        .slice(0, 36),
      debtor_name: isIntercompany ? `${String(a.source_name || code)} (IBU Sub-Account)` : String(a.source_name || 'External Bank Facility'),
      debtor_account: debtorAccount,
      debtor_agent_bic: isIntercompany ? 'ATIFINIFXXX' : 'EXTBUS33XXX',
      debtor_gfcsc: isIntercompany ? 'ICIC0GTD001' : 'EXTBUS33XXX',
      creditor_name: `Trezora ${ap.entity_code || 'US'} Holdings (${hubName})`,
      creditor_account: creditorAccount,
      creditor_agent_bic: 'ATIFINIFXXX',
      creditor_gfcsc: 'HDFC0GTD002',
      currency: 'USD',
      amount_usd: amountUsd,
      purpose_code: isIntercompany ? 'INTC' : 'TREA',
      settlement_rail: rail,
      settlement_rail_code: railCode,
      settlement_speed: speed,
    }
  })

  const controlSum = roundMoney(transactions.reduce((acc, t) => acc + t.amount_usd, 0))
  const hasSwift = transactions.some((t) => t.settlement_rail_code === 'SWIFT_CORRESPONDENT')
  const hasFcss = transactions.some((t) => t.settlement_rail_code === 'GIFT_IFSC_FCSS')
  const primaryRail =
    hasFcss && hasSwift
      ? 'Hybrid: GIFT-IFSC FCSS (ISO 20022 STP, ~6 sec) + SWIFT T+1/T+2'
      : hasFcss
        ? 'GIFT-IFSC FCSS (ISO 20022 STP, ~6 sec settlement)'
        : 'SWIFT T+1/T+2 (Correspondent Wire)'

  const msgId = `TREZ-FCSS-${ap.id.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 14)}`
  const sigInput = JSON.stringify({
    msg_id: msgId,
    approval_id: ap.id,
    funding_plan_id: ap.funding_plan_id,
    control_sum: controlSum,
    reviewed_by: ap.reviewed_by,
    decided_at: decidedAt,
    tx_count: transactions.length,
  })
  const signatureDigest = crypto.createHash('sha256').update(sigInput).digest('hex')

  const auditSignature = {
    signed_by_email: ap.reviewed_by || 'unknown',
    signed_by_name: reviewer?.full_name || ap.reviewed_by || 'Authorized Approver',
    signed_by_role: reviewer?.role || 'approver',
    decided_at: decidedAt,
    reviewer_comments: ap.reviewer_comments || '',
    sha256_digest: signatureDigest,
  }

  const settlementSystem = hasFcss ? 'GIFT-IFSC FCSS (CCIL IFSC)' : 'SWIFT Correspondent Network'
  const operatingWindow = hasFcss ? '08:00–20:00 IST' : 'Business Days (Regional)'
  const branchCutoff = hasFcss ? '16:30 IST (4:30 PM IST)' : '15:00 Local Cutoff'
  const customerCreditSla = hasFcss ? '<= 60 min' : 'T+1 / T+2 business days'

  const jsonPayload = {
    watermark: 'SIMULATED — NO LIVE BANK EXECUTION',
    standard: 'ISO 20022 pacs.008.001.10 (FIToFICustomerCreditTransfer)',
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
        SttlmMtd: 'CLRG',
        ClrSys: {
          Prtry: hasFcss ? 'GIFT-IFSC-FCSS' : 'SWIFT-CORR',
        },
      },
      InstgAgt: { FinInstnId: { BICFI: 'ATIFINIFXXX', ClrSysMmbId: { MmbId: 'ICIC0GTD001' }, Nm: hubName } },
      InstdAgt: { FinInstnId: { BICFI: 'ATIFINIFXXX', ClrSysMmbId: { MmbId: 'HDFC0GTD002' }, Nm: settlementSystem } },
    },
    CdtTrfTxInf: transactions.map((tx) => ({
      PmtId: {
        EndToEndId: tx.end_to_end_id,
        UETR: tx.uetr,
      },
      IntrBkSttlmAmt: {
        Ccy: tx.currency,
        Value: tx.amount_usd.toFixed(2),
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
        Ustrd: `${tx.settlement_rail} | Cutoff ${branchCutoff} | SLA ${customerCreditSla} | Approval ${ap.id} | ${tx.source_code} -> ${ap.entity_code}`,
      },
    })),
    AuditSignature: auditSignature,
  }

  const txXmlBlocks = transactions
    .map(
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
    )
    .join('\n')

  const xmlPayload = `<?xml version="1.0" encoding="UTF-8"?>
<!-- SIMULATED — NO LIVE BANK EXECUTION -->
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
        <ClrSys><Prtry>${hasFcss ? 'GIFT-IFSC-FCSS' : 'SWIFT-CORR'}</Prtry></ClrSys>
      </SttlmInf>
      <InstgAgt>
        <FinInstnId><BICFI>ATIFINIFXXX</BICFI><Nm>${escapeXml(hubName)}</Nm></FinInstnId>
      </InstgAgt>
    </GrpHdr>
${txXmlBlocks}
  </FIToFICstmrCdtTrf>
</Document>`

  return {
    watermark: 'SIMULATED — NO LIVE BANK EXECUTION',
    approval_id: ap.id,
    approval_title: ap.title,
    funding_plan_id: ap.funding_plan_id,
    message_type: 'pacs.008.001.10',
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
    debtor_gfcsc: hasFcss ? 'ICIC0GTD001' : 'EXTBUS33XXX',
    creditor_gfcsc: 'HDFC0GTD002',
    settlement_speed: hasFcss ? '~6 sec (ISO 20022 STP)' : 'T+1 / T+2 business days',
    currency: 'USD',
    total_amount_usd: controlSum,
    transaction_count: transactions.length,
    transactions,
    audit_signature: auditSignature,
    json_payload: jsonPayload,
    xml_payload: xmlPayload,
  }
}

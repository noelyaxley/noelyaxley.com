export interface AccountingLineItemV1 {
  description: string;
  quantity: 1;
  unitAmountMinor: number;
  accountCode: string;
  taxType?: string;
}

interface AccountingPayloadBaseV1 {
  version: 1;
  agreementId: string;
  obligationId?: string;
  subscriptionPeriodId?: string;
  currency: string;
  amountMinor: number;
  sourceProvider: "stripe";
  sourceObjectId: string;
}

export interface EnsureInvoiceV1 extends AccountingPayloadBaseV1 {
  action: "ENSURE_INVOICE";
  xeroContactId: string;
  invoiceDate: string;
  dueDate: string;
  lineAmountTypes: "INCLUSIVE" | "EXCLUSIVE" | "NO_TAX";
  lineItems: [AccountingLineItemV1];
}

export interface ApplyPaymentV1 extends AccountingPayloadBaseV1 {
  action: "APPLY_PAYMENT";
  xeroInvoiceId?: string;
  xeroContactId: string;
  stripePaymentIntentId?: string;
  stripeInvoiceId?: string;
  paidDate: string;
  clearingAccountId: string;
}

export type AccountingJobPayloadV1 = EnsureInvoiceV1 | ApplyPaymentV1;
export type AccountingJobState =
  | "PENDING" | "LEASED" | "RETRY" | "SUCCEEDED"
  | "DEAD_LETTER" | "RECONCILIATION_REQUIRED";

export interface ClaimedAccountingJob {
  id: string;
  action: AccountingJobPayloadV1["action"];
  payload: AccountingJobPayloadV1;
  attempts: number;
  dedupeKey: string;
}

export interface XeroAccountingJobStore {
  close?(): Promise<void>;
  claimNext(input: { leaseOwner: string; leaseMs: number }): Promise<ClaimedAccountingJob | null>;
  recordPartialResult(input: { jobId: string; leaseOwner: string; result: Record<string, unknown> }): Promise<void>;
  markSucceeded(input: { jobId: string; leaseOwner: string; result: Record<string, unknown> }): Promise<void>;
  markRetry(input: { jobId: string; leaseOwner: string; errorCode: string; errorText: string; nextAttemptAt: Date }): Promise<void>;
  markDeadLetter(input: { jobId: string; leaseOwner: string; errorCode: string; errorText: string }): Promise<void>;
  markReconciliationRequired(input: { jobId: string; leaseOwner: string; errorCode: string; errorText: string }): Promise<void>;
}

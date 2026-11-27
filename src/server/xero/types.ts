export type XeroLineAmountTypes = "INCLUSIVE" | "EXCLUSIVE" | "NO_TAX";

export interface XeroInvoiceLineV1 {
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

export interface EnsureInvoicePayloadV1 extends AccountingPayloadBaseV1 {
  action: "ENSURE_INVOICE";
  xeroContactId: string;
  invoiceDate: string;
  dueDate: string;
  lineAmountTypes: XeroLineAmountTypes;
  lineItems: XeroInvoiceLineV1[];
}

export interface ApplyPaymentPayloadV1 extends AccountingPayloadBaseV1 {
  action: "APPLY_PAYMENT";
  xeroInvoiceId: string;
  xeroContactId: string;
  paidDate: string;
  clearingAccountId: string;
  stripePaymentIntentId?: string;
  stripeInvoiceId?: string;
}

export type XeroAccountingPayloadV1 =
  | EnsureInvoicePayloadV1
  | ApplyPaymentPayloadV1;

export interface XeroAccountingJob {
  id: string;
  action: XeroAccountingPayloadV1["action"];
  dedupeKey: string;
  attempts: number;
  payload: XeroAccountingPayloadV1;
}

export interface XeroInvoiceResult {
  action: "ENSURE_INVOICE";
  xeroInvoiceId: string;
  xeroInvoiceNumber?: string;
  xeroReference: string;
  providerState: string;
  reused: boolean;
}

export interface XeroPaymentResult {
  action: "APPLY_PAYMENT";
  xeroInvoiceId: string;
  xeroPaymentId: string;
  xeroReference: string;
  providerState: string;
  reused: boolean;
}

export type XeroAccountingResult = XeroInvoiceResult | XeroPaymentResult;

export interface ClaimOptions {
  leaseOwner: string;
  leaseMs: number;
}

export interface JobIdentity {
  jobId: string;
  leaseOwner: string;
}

export interface JobFailure extends JobIdentity {
  errorCode: string;
  errorText: string;
}

export interface XeroAccountingJobStore {
  claimNext(options: ClaimOptions): Promise<XeroAccountingJob | null>;
  recordPartialResult(
    input: JobIdentity & { result: XeroAccountingResult },
  ): Promise<void>;
  markSucceeded(
    input: JobIdentity & { result: XeroAccountingResult },
  ): Promise<void>;
  markRetry(input: JobFailure & { nextAttemptAt: Date }): Promise<void>;
  markDeadLetter(input: JobFailure): Promise<void>;
  markReconciliationRequired(input: JobFailure): Promise<void>;
  close?(): Promise<void>;
}

export interface XeroApiClient {
  get(path: string, query?: URLSearchParams): Promise<unknown>;
  put(path: string, body: unknown, idempotencyKey: string): Promise<unknown>;
}

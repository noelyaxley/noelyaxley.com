export type AgreementKind = "FIXED_MILESTONE" | "WEEKLY";
export type TaxBasis = "GST_INCLUSIVE" | "GST_EXCLUSIVE" | "NO_GST";

export interface SellerSnapshot {
  legalName: string;
  tradingName?: string;
  abn?: string;
  statementDescriptor: string;
}

export interface AccountingSnapshot {
  xeroContactId: string;
  clearingAccountId: string;
  salesAccountCode: string;
  taxType?: string;
  lineAmountTypes: "INCLUSIVE" | "EXCLUSIVE" | "NO_TAX";
  dueDays: number;
}

export interface AgreementView {
  id: string;
  agreementNumber: string;
  version: number;
  kind: AgreementKind;
  status: string;
  seller: SellerSnapshot;
  clientLegalName: string;
  currency: string;
  taxBasis: TaxBasis;
  amountMinor: number;
  paymentDescription?: string;
  paymentState?: string;
  nextChargeAt?: string;
  termsUrl: string;
  privacyUrl: string;
  supportEmail: string;
  purpose: "PAYMENT" | "ACCEPTANCE";
  deliverableVersion?: string;
  acceptanceCriteria?: string[];
  evidenceReference?: string;
}

export interface IssueBase {
  agreementNumber: string;
  version: number;
  sellerConfigVersion: string;
  seller: SellerSnapshot;
  clientLegalName: string;
  clientEmail: string;
  signedDocumentHash: string;
  signedDocumentReference: string;
  acceptedAt: string;
  acceptedBy: string;
  currency: string;
  taxBasis: TaxBasis;
  totalMinor: number;
  accounting: AccountingSnapshot;
  termsUrl: string;
  privacyUrl: string;
  supportEmail: string;
  invitationExpiresAt: string;
}

export interface IssueFixedAgreement extends IssueBase {
  kind: "FIXED_MILESTONE";
  depositXeroInvoiceId: string;
  depositXeroInvoiceNumber: string;
  description: string;
}

export interface IssueWeeklyAgreement extends IssueBase {
  kind: "WEEKLY";
  weeklyAmountMinor: number;
  xeroLineAmountMinor: number;
  serviceWeekAnchorAt: string;
  description: string;
}

export type IssueAgreement = IssueFixedAgreement | IssueWeeklyAgreement;

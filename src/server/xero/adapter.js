import { createHash } from "node:crypto";
import { XeroContractError } from "./errors.js";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ACCOUNT_CODE = /^[A-Za-z0-9._-]{1,20}$/;
const ALLOWED_CURRENCY = "AUD";
const LINE_AMOUNT_TYPE = {
    INCLUSIVE: "Inclusive",
    EXCLUSIVE: "Exclusive",
    NO_TAX: "NoTax",
};
export class XeroAccountingAdapter {
    #client;
    #expectedClearingAccountId;
    constructor(client, options = {}) {
        this.#client = client;
        this.#expectedClearingAccountId = options.expectedClearingAccountId;
    }
    async process(job) {
        if (job.action !== job.payload.action) {
            throw new XeroContractError("xero_job_action_mismatch", "The accounting job action does not match its payload.");
        }
        if (job.payload.version !== 1) {
            throw new XeroContractError("xero_payload_version_unsupported", "The Xero accounting payload version is unsupported.");
        }
        if (job.payload.action === "ENSURE_INVOICE")
            return this.ensureInvoice(job.payload, job.dedupeKey);
        if (this.#expectedClearingAccountId && job.payload.clearingAccountId !== this.#expectedClearingAccountId) {
            throw new XeroContractError("xero_pinned_clearing_account_mismatch", "The accounting job does not use the approved production clearing account.");
        }
        return this.applyPayment(job.payload, job.dedupeKey);
    }
    async ensureInvoice(payload, dedupeKey) {
        validateBase(payload);
        requireUuid(payload.xeroContactId, "xero_contact_id_invalid");
        requireDate(payload.invoiceDate, "xero_invoice_date_invalid");
        requireDate(payload.dueDate, "xero_due_date_invalid");
        if (payload.dueDate < payload.invoiceDate) {
            throw new XeroContractError("xero_due_date_before_invoice_date", "The Xero invoice due date is before the invoice date.");
        }
        if (payload.lineItems.length === 0) {
            throw new XeroContractError("xero_invoice_lines_missing", "At least one approved Xero invoice line is required.");
        }
        for (const line of payload.lineItems) {
            if (line.quantity !== 1 ||
                !Number.isSafeInteger(line.unitAmountMinor) ||
                line.unitAmountMinor < 0 ||
                !line.description.trim() ||
                line.description.length > 4000 ||
                !ACCOUNT_CODE.test(line.accountCode) ||
                (line.taxType !== undefined && !line.taxType.trim())) {
                throw new XeroContractError("xero_invoice_line_invalid", "An approved Xero invoice line is invalid.");
            }
        }
        const reference = providerReference("invoice", dedupeKey);
        const existing = await this.#findInvoices(reference);
        if (existing.length > 1) {
            throw new XeroContractError("xero_duplicate_invoice_reference", "Multiple Xero invoices use the accounting job reference.");
        }
        if (existing.length === 1) {
            return invoiceResult(existing[0], payload, reference, true);
        }
        const response = await this.#client.put("/Invoices", {
            Invoices: [
                {
                    Type: "ACCREC",
                    Contact: { ContactID: payload.xeroContactId },
                    Date: payload.invoiceDate,
                    DueDate: payload.dueDate,
                    Reference: reference,
                    Status: "AUTHORISED",
                    LineAmountTypes: LINE_AMOUNT_TYPE[payload.lineAmountTypes],
                    CurrencyCode: payload.currency,
                    LineItems: payload.lineItems.map((line) => ({
                        Description: line.description,
                        Quantity: 1,
                        UnitAmount: minorToMajor(line.unitAmountMinor),
                        AccountCode: line.accountCode,
                        ...(line.taxType ? { TaxType: line.taxType } : {}),
                    })),
                },
            ],
        }, idempotencyKey("invoice", dedupeKey));
        const invoices = collection(response, "Invoices");
        if (invoices.length !== 1) {
            throw new XeroContractError("xero_invoice_response_invalid", "Xero did not return exactly one invoice.");
        }
        return invoiceResult(invoices[0], payload, reference, false);
    }
    async applyPayment(payload, dedupeKey) {
        validateBase(payload);
        requireUuid(payload.xeroInvoiceId, "xero_invoice_id_invalid");
        requireUuid(payload.xeroContactId, "xero_contact_id_invalid");
        requireUuid(payload.clearingAccountId, "xero_clearing_account_id_invalid");
        requireDate(payload.paidDate, "xero_payment_date_invalid");
        const reference = providerReference("payment", dedupeKey);
        const existing = await this.#findPayments(reference);
        if (existing.length > 1) {
            throw new XeroContractError("xero_duplicate_payment_reference", "Multiple Xero payments use the accounting job reference.");
        }
        if (existing.length === 1) {
            return paymentResult(existing[0], payload, reference, true);
        }
        await this.#preflightPaymentInvoice(payload);
        const response = await this.#client.put("/Payments", {
            Payments: [
                {
                    Invoice: { InvoiceID: payload.xeroInvoiceId },
                    Account: { AccountID: payload.clearingAccountId },
                    Date: payload.paidDate,
                    Amount: minorToMajor(payload.amountMinor),
                    Reference: reference,
                },
            ],
        }, idempotencyKey("payment", dedupeKey));
        const payments = collection(response, "Payments");
        if (payments.length !== 1) {
            throw new XeroContractError("xero_payment_response_invalid", "Xero did not return exactly one payment.");
        }
        return paymentResult(payments[0], payload, reference, false);
    }
    async #findInvoices(reference) {
        const query = new URLSearchParams({
            where: `Reference==\"${reference}\"`,
            summaryOnly: "true",
        });
        return collection(await this.#client.get("/Invoices", query), "Invoices")
            .filter((invoice) => recordString(invoice, "Reference") === reference);
    }
    async #findPayments(reference) {
        const query = new URLSearchParams({
            where: `Reference==\"${reference}\"`,
        });
        return collection(await this.#client.get("/Payments", query), "Payments")
            .filter((payment) => recordString(payment, "Reference") === reference);
    }
    async #preflightPaymentInvoice(payload) {
        const response = await this.#client.get(`/Invoices/${payload.xeroInvoiceId}`);
        const invoices = collection(response, "Invoices");
        if (invoices.length !== 1) {
            throw new XeroContractError("xero_payment_invoice_response_invalid", "Xero did not return exactly one invoice for payment preflight.");
        }
        const invoice = invoices[0];
        if (recordString(invoice, "InvoiceID") !== payload.xeroInvoiceId) {
            throw new XeroContractError("xero_payment_invoice_id_mismatch", "Xero returned a different invoice for payment preflight.");
        }
        if (recordString(invoice, "Type") !== "ACCREC") {
            throw new XeroContractError("xero_payment_invoice_type_mismatch", "The Xero payment target is not an accounts receivable invoice.");
        }
        if (recordString(invoice, "Status") !== "AUTHORISED") {
            throw new XeroContractError("xero_payment_invoice_state_mismatch", "The Xero payment target is not authorised and awaiting payment.");
        }
        if (!majorMatchesMinor(invoice.AmountDue, payload.amountMinor)) {
            throw new XeroContractError("xero_payment_invoice_outstanding_mismatch", "The Xero invoice outstanding amount differs from the internal gross amount.");
        }
        if (recordString(invoice, "CurrencyCode") !== payload.currency) {
            throw new XeroContractError("xero_payment_invoice_currency_mismatch", "The Xero invoice currency differs from the internal currency.");
        }
        if (invoice.Contact?.ContactID !== payload.xeroContactId) {
            throw new XeroContractError("xero_payment_invoice_contact_mismatch", "The Xero invoice belongs to a different Xero contact.");
        }
    }
}
function validateBase(payload) {
    if (payload.sourceProvider !== "stripe" || !payload.sourceObjectId.trim()) {
        throw new XeroContractError("xero_source_invalid", "The Xero job source is invalid.");
    }
    if (payload.currency !== ALLOWED_CURRENCY) {
        throw new XeroContractError("xero_currency_unsupported", "The Xero adapter only supports the approved AUD accounting configuration.");
    }
    if (!Number.isSafeInteger(payload.amountMinor) || payload.amountMinor <= 0) {
        throw new XeroContractError("xero_amount_invalid", "The Xero job amount must be a positive integer in minor units.");
    }
}
function invoiceResult(invoice, payload, reference, reused) {
    const invoiceId = requireRecordString(invoice, "InvoiceID", "xero_invoice_id_missing");
    requireUuid(invoiceId, "xero_invoice_id_invalid");
    const status = requireRecordString(invoice, "Status", "xero_invoice_status_missing");
    if (!new Set(["AUTHORISED", "PAID"]).has(status)) {
        throw new XeroContractError("xero_invoice_state_mismatch", "The matching Xero invoice is not authorised or paid.");
    }
    if (!majorMatchesMinor(invoice.Total, payload.amountMinor)) {
        throw new XeroContractError("xero_invoice_amount_mismatch", "The matching Xero invoice total differs from the internal gross amount.");
    }
    if (invoice.CurrencyCode !== payload.currency) {
        throw new XeroContractError("xero_invoice_currency_mismatch", "The matching Xero invoice currency differs from the internal currency.");
    }
    const contactId = invoice.Contact?.ContactID;
    if (contactId !== undefined && contactId !== payload.xeroContactId) {
        throw new XeroContractError("xero_invoice_contact_mismatch", "The matching Xero invoice belongs to a different Xero contact.");
    }
    return {
        action: "ENSURE_INVOICE",
        xeroInvoiceId: invoiceId,
        xeroInvoiceNumber: typeof invoice.InvoiceNumber === "string" ? invoice.InvoiceNumber : undefined,
        xeroReference: reference,
        providerState: status,
        reused,
    };
}
function paymentResult(payment, payload, reference, reused) {
    const paymentId = requireRecordString(payment, "PaymentID", "xero_payment_id_missing");
    requireUuid(paymentId, "xero_payment_id_invalid");
    const status = requireRecordString(payment, "Status", "xero_payment_status_missing");
    if (status !== "AUTHORISED") {
        throw new XeroContractError("xero_payment_state_mismatch", "The matching Xero payment is not authorised.");
    }
    if (!majorMatchesMinor(payment.Amount, payload.amountMinor)) {
        throw new XeroContractError("xero_payment_amount_mismatch", "The matching Xero payment differs from the internal gross amount.");
    }
    if (payment.Invoice?.InvoiceID !== payload.xeroInvoiceId) {
        throw new XeroContractError("xero_payment_invoice_mismatch", "The matching Xero payment belongs to a different invoice.");
    }
    if (payment.Account?.AccountID !== payload.clearingAccountId) {
        throw new XeroContractError("xero_payment_account_mismatch", "The matching Xero payment uses a different clearing account.");
    }
    return {
        action: "APPLY_PAYMENT",
        xeroInvoiceId: payload.xeroInvoiceId,
        xeroPaymentId: paymentId,
        xeroReference: reference,
        providerState: status,
        reused,
    };
}
function providerReference(kind, dedupeKey) {
    if (!dedupeKey.trim()) {
        throw new XeroContractError("xero_dedupe_key_missing", "The accounting job dedupe key is missing.");
    }
    return `NX-${kind === "invoice" ? "I" : "P"}-${digest(dedupeKey).slice(0, 32)}`;
}
function idempotencyKey(kind, dedupeKey) {
    return `nx-${kind}-${digest(dedupeKey)}`;
}
function digest(value) {
    return createHash("sha256").update(value, "utf8").digest("hex");
}
function collection(value, key) {
    if (!value || typeof value !== "object")
        return [];
    const candidate = value[key];
    return Array.isArray(candidate) ? candidate : [];
}
function recordString(value, key) {
    if (!value || typeof value !== "object")
        return undefined;
    const field = value[key];
    return typeof field === "string" ? field : undefined;
}
function requireRecordString(value, key, code) {
    const field = recordString(value, key);
    if (!field)
        throw new XeroContractError(code, `Xero did not return ${key}.`);
    return field;
}
function requireUuid(value, code) {
    if (!UUID.test(value)) {
        throw new XeroContractError(code, "An approved Xero identifier is invalid.");
    }
}
function requireDate(value, code) {
    const parsed = new Date(`${value}T00:00:00Z`);
    if (!DATE.test(value) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
        throw new XeroContractError(code, "An approved Xero date is invalid.");
    }
}
function minorToMajor(amountMinor) {
    return Number((amountMinor / 100).toFixed(2));
}
function majorMatchesMinor(value, amountMinor) {
    const amount = typeof value === "number" ? value : Number(value);
    return Number.isFinite(amount) && amount === minorToMajor(amountMinor);
}

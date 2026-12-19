"use client";

import { FormEvent, useRef, useState } from "react";
import styles from "@/app/start/start.module.css";
import { LEAD_CONSENT_LABEL } from "@/lib/lead-sequence/consent-label";
import { useHydrated } from "@/lib/use-hydrated";

type FormStatus = "idle" | "sending" | "success" | "error";

type Attribution = {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
};

function attributionFromLocation(): Attribution {
  const params = new URLSearchParams(window.location.search);
  const read = (name: string) => params.get(name)?.trim().slice(0, 100) || undefined;
  return {
    utmSource: read("utm_source"),
    utmMedium: read("utm_medium"),
    utmCampaign: read("utm_campaign"),
  };
}

/**
 * `campaign` stamps utm_campaign when the URL carries none, so enquiries from a
 * page other than /start stay separable in HubSpot without a new origin.
 * `leadMagnet` marks the enquiry for email 1 and the follow-up sequence, adds the
 * unticked consent checkbox and the matching privacy note. /start passes neither
 * and renders as before.
 */
export function StartLeadForm({
  campaign,
  leadMagnet,
}: { campaign?: string; leadMagnet?: "system-guide" } = {}) {
  const formRef = useRef<HTMLFormElement>(null);
  const submissionIdsRef = useRef(new Map<string, string>());
  const hydrated = useHydrated();
  const [status, setStatus] = useState<FormStatus>("idle");
  const [message, setMessage] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!formRef.current?.reportValidity() || status === "sending") return;

    const formData = new FormData(event.currentTarget);
    const fromLocation = attributionFromLocation();
    const attribution = {
      ...fromLocation,
      utmCampaign: fromLocation.utmCampaign ?? campaign,
    };
    const normalisedPayload = {
      origin: "start" as const,
      name: String(formData.get("name") || "").trim(),
      email: String(formData.get("email") || "").trim().toLowerCase(),
      projectNeed: String(formData.get("projectNeed") || "").trim(),
      ...attribution,
      ...(leadMagnet
        ? { leadMagnet, marketingConsent: formData.get("marketingConsent") === "on" }
        : {}),
    };
    const payloadKey = JSON.stringify(normalisedPayload);
    let submissionId = submissionIdsRef.current.get(payloadKey);
    if (!submissionId) {
      submissionId = crypto.randomUUID();
      if (submissionIdsRef.current.size >= 8) {
        const oldestKey = submissionIdsRef.current.keys().next().value;
        if (oldestKey !== undefined) submissionIdsRef.current.delete(oldestKey);
      }
      submissionIdsRef.current.set(payloadKey, submissionId);
    }
    setStatus("sending");
    setMessage("Sending your enquiry...");

    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          submissionId,
          ...normalisedPayload,
          company: formData.get("company"),
        }),
      });
      const result = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string }
        | null;

      if (!response.ok || !result?.ok) {
        throw new Error(result?.error || "Your enquiry could not be sent. Please try again.");
      }

      formRef.current.reset();
      submissionIdsRef.current.delete(payloadKey);
      setStatus("success");
      setMessage("Thanks. Noel will review your enquiry and reply by email.");
    } catch (error) {
      setStatus("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "Your enquiry could not be sent. Please try again.",
      );
    }
  }

  return (
    <form
      ref={formRef}
      className={campaign || leadMagnet ? `${styles.form} ${styles.standaloneForm}` : styles.form}
      method="post"
      action="/api/leads"
      onSubmit={submit}
    >
      <div className={styles.formIntro}>
        <h2>Tell me the job to be done.</h2>
        <p>Three plain details are enough to start.</p>
      </div>

      <div className={styles.field}>
        <label htmlFor="start-name">Name</label>
        <input
          id="start-name"
          name="name"
          autoComplete="name"
          maxLength={80}
          required
        />
      </div>

      <div className={styles.field}>
        <label htmlFor="start-email">Email</label>
        <input
          id="start-email"
          name="email"
          type="email"
          autoComplete="email"
          maxLength={254}
          required
        />
      </div>

      <div className={styles.field}>
        <label htmlFor="start-project-need">What needs to become easier?</label>
        <textarea
          id="start-project-need"
          name="projectNeed"
          minLength={10}
          maxLength={2_000}
          rows={6}
          placeholder="For example: clients need a portal for updates, customers need a clearer sign-up, or our team keeps re-entering the same information."
          required
        />
      </div>

      <div className={styles.honeypot} aria-hidden="true">
        <label htmlFor="start-company">Company website</label>
        <input
          id="start-company"
          name="company"
          autoComplete="off"
          tabIndex={-1}
          maxLength={200}
        />
      </div>

      {leadMagnet ? (
        <div className={styles.consent}>
          <input id="start-marketing-consent" name="marketingConsent" type="checkbox" />
          <label htmlFor="start-marketing-consent">{LEAD_CONSENT_LABEL}</label>
        </div>
      ) : null}

      <button
        className={styles.submit}
        type="submit"
        disabled={!hydrated || status === "sending"}
      >
        {status === "sending" ? "Sending..." : "Send project enquiry"}
      </button>

      {leadMagnet ? (
        <p className={styles.privacyNote}>
          Your details are saved in Noel&apos;s enquiry system and HubSpot CRM so the
          project can be reviewed and answered. Basic campaign source may be saved to
          understand which ad led here. Noel uses these details to reply to your
          enquiry. Follow-up emails only go out if you tick the box above, and every
          one has an unsubscribe link. If you tick it, beehiiv, the newsletter
          service, also receives your email address to send the newsletter. Please
          do not include passwords, customer
          records or other sensitive information.
        </p>
      ) : (
        <p className={styles.privacyNote}>
          Your details are saved in Noel&apos;s enquiry system and HubSpot CRM so the
          project can be reviewed and answered. Basic campaign source may be saved to
          understand which ad led here. This does not subscribe you to marketing.
          Please do not include passwords, customer records or other sensitive
          information.
        </p>
      )}
      <p
        className={`${styles.formStatus} ${status === "error" ? styles.formError : ""}`}
        role="status"
        aria-live="polite"
      >
        {message}
      </p>
    </form>
  );
}

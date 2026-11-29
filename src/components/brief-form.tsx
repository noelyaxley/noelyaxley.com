"use client";

import { FormEvent, useRef, useState } from "react";
import styles from "./brief-form.module.css";
import { useHydrated } from "@/lib/use-hydrated";

type Status = "idle" | "sending" | "success" | "send-error";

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

function line(label: string, value: FormDataEntryValue | null) {
  const clean = typeof value === "string" ? value.trim() : "";
  return `${label}: ${clean || "Not provided"}`;
}

function buildBrief(data: FormData) {
  return [
    "PROJECT BRIEF",
    "",
    `I’m ${String(data.get("name") || "").trim() || "Not provided"}${
      String(data.get("business") || "").trim()
        ? ` from ${String(data.get("business")).trim()}`
        : ""
    }. I’d like to explore ${String(data.get("projectType") || "").trim() || "a project"}:`,
    String(data.get("outcome") || "").trim(),
    "",
    line("Reply email", data.get("email")),
    line("Website", data.get("website")),
    line("Current system or URL", data.get("currentSystem")),
    "",
  ].join("\n");
}

function setAnswerWidth(input: HTMLInputElement) {
  const source = input.value || input.placeholder || " ";
  const width = Math.min(34, Math.max(3, source.length + 1.2));
  input.style.setProperty("--answer-width", `${width}ch`);
}

function setSelectWidth(select: HTMLSelectElement) {
  const text = select.selectedOptions[0]?.text || "choose a project";
  const width = Math.min(34, Math.max(11, text.length + 3.2));
  select.style.setProperty("--select-width", `${width}ch`);
}

function growOutcome(textarea: HTMLTextAreaElement) {
  textarea.style.height = "auto";
  textarea.style.height = `${textarea.scrollHeight}px`;
}

export function BriefForm() {
  const formRef = useRef<HTMLFormElement>(null);
  const submissionIdsRef = useRef(new Map<string, string>());
  const hydrated = useHydrated();
  const [status, setStatus] = useState<Status>("idle");
  const [callbackRequested, setCallbackRequested] = useState(false);

  function callbackFormData() {
    if (!formRef.current) return null;

    const formData = new FormData(formRef.current);
    const callbackDate = String(formData.get("callbackDate") || "").trim();
    const callbackTime = String(formData.get("callbackTime") || "").trim();
    const callbackPhone = String(formData.get("callbackPhone") || "").trim();
    const wantsCallback = Boolean(callbackDate || callbackTime || callbackPhone);
    const dateInput = formRef.current.elements.namedItem("callbackDate") as HTMLInputElement;
    const timeInput = formRef.current.elements.namedItem("callbackTime") as HTMLSelectElement;
    const phoneInput = formRef.current.elements.namedItem("callbackPhone") as HTMLInputElement;

    dateInput.setCustomValidity(wantsCallback && !callbackDate ? "Choose a callback date." : "");
    timeInput.setCustomValidity(callbackDate && !callbackTime ? "Choose a callback time." : "");
    phoneInput.setCustomValidity(callbackDate && !callbackPhone ? "Add a phone number for the callback." : "");
    setCallbackRequested(wantsCallback);

    return formRef.current.reportValidity() ? formData : null;
  }

  function currentBrief(formData = callbackFormData()) {
    return formData ? buildBrief(formData) : null;
  }

  async function sendBrief(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "sending") return;
    const formData = callbackFormData();
    const brief = currentBrief(formData);
    if (!formData || !brief) return;

    const normalisedPayload = {
      origin: "homepage" as const,
      name: String(formData.get("name") || "").trim(),
      email: String(formData.get("email") || "").trim().toLowerCase(),
      projectNeed: brief,
      ...(String(formData.get("callbackDate") || "").trim()
        ? {
            callbackDate: String(formData.get("callbackDate")).trim(),
            callbackTime: String(formData.get("callbackTime")).trim(),
            callbackPhone: String(formData.get("callbackPhone")).trim(),
          }
        : {}),
      ...attributionFromLocation(),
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
        throw new Error(result?.error || "Your brief could not be sent. Please try again.");
      }

      formRef.current?.reset();
      submissionIdsRef.current.delete(payloadKey);
      setStatus("success");
    } catch {
      setStatus("send-error");
    }
  }

  return (
    <form
      ref={formRef}
      className={styles.form}
      method="post"
      action="/api/leads"
      onSubmit={sendBrief}
    >
      <div className={styles.intro}>
        <p className="mono-label">Project brief</p>
        <h2 id="brief-heading">Fill in the blanks.</h2>
        <p>Describe the first useful job in plain words. That is enough to start.</p>
      </div>

      <div className={styles.sentence}>
        <p className={styles.sentenceLine}>
          Hi Noel, I’m
          <label className={styles.inlineField} htmlFor="name">
            <span className={styles.srOnly}>Your name</span>
            <input
              className={styles.answerInput}
              id="name"
              name="name"
              autoComplete="name"
              placeholder="your name"
              maxLength={80}
              required
              onInput={(event) => setAnswerWidth(event.currentTarget)}
              onBlur={(event) => setAnswerWidth(event.currentTarget)}
            />
          </label>
          and I’d like to make a
          <label className={styles.inlineField} htmlFor="projectType">
            <span className={styles.srOnly}>Project type</span>
            <select
              className={styles.answerSelect}
              id="projectType"
              name="projectType"
              defaultValue=""
              required
              onChange={(event) => setSelectWidth(event.currentTarget)}
            >
              <option value="" disabled>
                choose a project
              </option>
              <option>new website or customer journey</option>
              <option>client portal or reporting tool</option>
              <option>better existing website, app or product</option>
              <option>sign-up, paid trial or subscription journey</option>
              <option>simpler repeated manual work or connected systems</option>
              <option>project I’m still working out</option>
            </select>
          </label>
          .
        </p>
        <div className={styles.outcomeLine}>
          <p className={styles.sentenceText}>The result I want is</p>
          <span className={styles.outcomeRow}>
            <label className={`${styles.inlineField} ${styles.outcomeField}`} htmlFor="outcome">
              <span className={styles.srOnly}>What should someone be able to do?</span>
              <textarea
                className={styles.outcomeInput}
                id="outcome"
                name="outcome"
                rows={1}
                required
                placeholder="customers can see an update without calling us…"
                minLength={10}
                maxLength={800}
                aria-describedby="outcome-hint"
                onInput={(event) => growOutcome(event.currentTarget)}
                onBlur={(event) => growOutcome(event.currentTarget)}
              />
            </label>
          </span>
        </div>
        <p className={styles.sentenceLine}>
          You can reply to
          <label className={styles.inlineField} htmlFor="email">
            <span className={styles.srOnly}>Reply email</span>
            <input
              className={styles.answerInput}
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="your email"
              maxLength={254}
              required
              onInput={(event) => setAnswerWidth(event.currentTarget)}
              onBlur={(event) => setAnswerWidth(event.currentTarget)}
            />
          </label>
          .
        </p>
      </div>
      <p className={styles.outcomeHint} id="outcome-hint">
        A good answer names the person, the action and what better looks like. For
        example: clients can check a report, customers can sign up, or the team stops
        re-entering the same information.
      </p>

      <details className={styles.optionalDetails}>
        <summary>Optional context</summary>
        <div className={styles.optionalSentences}>
          <p>
            My business is
            <label className={styles.inlineField} htmlFor="business">
              <span className={styles.srOnly}>Business name, optional</span>
              <input
                className={styles.answerInput}
                id="business"
                name="business"
                autoComplete="organization"
                placeholder="a business"
                maxLength={80}
                onInput={(event) => setAnswerWidth(event.currentTarget)}
                onBlur={(event) => setAnswerWidth(event.currentTarget)}
              />
            </label>
            .
          </p>
          <p>
            It currently lives at
            <label className={styles.inlineField} htmlFor="website">
              <span className={styles.srOnly}>Website, optional</span>
              <input
                className={styles.answerInput}
                id="website"
                name="website"
                type="url"
                inputMode="url"
                autoComplete="url"
                placeholder="a website"
                maxLength={200}
                onInput={(event) => setAnswerWidth(event.currentTarget)}
                onBlur={(event) => setAnswerWidth(event.currentTarget)}
              />
            </label>
            .
          </p>
          <p>
            Today we use
            <label className={styles.inlineField} htmlFor="currentSystem">
              <span className={styles.srOnly}>Current system or URL, optional</span>
              <input
                className={styles.answerInput}
                id="currentSystem"
                name="currentSystem"
                autoComplete="off"
                placeholder="a current system"
                maxLength={200}
                onInput={(event) => setAnswerWidth(event.currentTarget)}
                onBlur={(event) => setAnswerWidth(event.currentTarget)}
              />
            </label>
            .
          </p>
          <div className={styles.callbackFields}>
            <p>
              I’d like a callback on
              <label className={styles.inlineField} htmlFor="callbackDate">
                <span className={styles.srOnly}>Callback date, optional</span>
                <input
                  className={`${styles.answerInput} ${styles.dateInput}`}
                  id="callbackDate"
                  name="callbackDate"
                  type="date"
                  onChange={(event) => {
                    setCallbackRequested(Boolean(event.currentTarget.value));
                    event.currentTarget.setCustomValidity("");
                  }}
                />
              </label>
              at
              <label className={styles.inlineField} htmlFor="callbackTime">
                <span className={styles.srOnly}>Callback time, Sydney time</span>
                <select
                  className={`${styles.answerSelect} ${styles.timeSelect}`}
                  id="callbackTime"
                  name="callbackTime"
                  defaultValue=""
                  required={callbackRequested}
                  onChange={(event) => {
                    setCallbackRequested(Boolean(event.currentTarget.value) || callbackRequested);
                    event.currentTarget.setCustomValidity("");
                  }}
                >
                  <option value="" disabled>time</option>
                  {Array.from({ length: 17 }, (_, index) => {
                    const minutes = 9 * 60 + index * 30;
                    const value = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
                    return <option key={value} value={value}>{value}</option>;
                  })}
                </select>
              </label>
              Sydney.
            </p>
            <p>
              My callback number is
              <label className={styles.inlineField} htmlFor="callbackPhone">
                <span className={styles.srOnly}>Callback phone number</span>
                <input
                  className={styles.answerInput}
                  id="callbackPhone"
                  name="callbackPhone"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  placeholder="your phone number"
                  maxLength={40}
                  required={callbackRequested}
                  onInput={(event) => {
                    setAnswerWidth(event.currentTarget);
                    event.currentTarget.setCustomValidity("");
                  }}
                  onBlur={(event) => setAnswerWidth(event.currentTarget)}
                />
              </label>
              .
            </p>
          </div>
        </div>
      </details>

      <div className={styles.honeypot} aria-hidden="true">
        <label htmlFor="brief-company">Company website</label>
        <input
          id="brief-company"
          name="company"
          autoComplete="off"
          tabIndex={-1}
          maxLength={200}
        />
      </div>

      <div className={styles.actions}>
        <button
          className="button"
          type="submit"
          disabled={!hydrated || status === "sending"}
        >
          {!hydrated ? "Loading form…" : status === "sending" ? "Sending…" : "Send brief"}
        </button>
      </div>
      <p className={styles.handoffNote}>
        This form does not subscribe you to marketing. Please do not include passwords,
        live customer records or other sensitive material.
      </p>
      <p
        className={`${styles.status} ${status === "send-error" ? styles.statusError : ""}`}
        aria-live="polite"
        role="status"
      >
        {!hydrated && "The form is loading. Please wait before sending."}
        {hydrated && status === "sending" && "Sending your brief…"}
        {hydrated && status === "success" && "Thanks. Your brief was sent for Noel to review."}
        {status === "send-error" &&
          "Your brief could not be sent right now. Please check your connection and try again."}
      </p>
    </form>
  );
}

"use client";

import { useState } from "react";

export function AcceptanceForm({ token }: { token: string }) {
  const [result, setResult] = useState<string>();
  const [busy, setBusy] = useState(false);
  async function submit(decision: "ACCEPTED" | "CHANGES_REQUIRED", form: HTMLFormElement) {
    setBusy(true); setResult(undefined);
    const note = String(new FormData(form).get("note") ?? "");
    const response = await fetch(`/api/billing/invitations/${encodeURIComponent(token)}/accept`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ decision, note }),
    });
    const body = await response.json() as { paymentUrl?: string; message?: string; error?: string };
    setBusy(false);
    if (!response.ok) return setResult(body.error ?? "The decision could not be recorded");
    if (body.paymentUrl) window.location.assign(body.paymentUrl);
    else setResult(body.message ?? "Your response has been recorded.");
  }
  return (
    <form onSubmit={(e) => e.preventDefault()} style={{ display: "grid", gap: 12 }}>
      <label htmlFor="acceptance-note">Note {"(required when changes are needed)"}</label>
      <textarea id="acceptance-note" name="note" rows={5} style={{ padding: 12, font: "inherit" }} />
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <button style={{ minHeight: 44, padding: "10px 14px" }} disabled={busy} type="button" onClick={(e) => submit("ACCEPTED", e.currentTarget.form!)}>Accept against the criteria</button>
        <button style={{ minHeight: 44, padding: "10px 14px" }} disabled={busy} type="button" onClick={(e) => {
          const form = e.currentTarget.form!;
          if (!String(new FormData(form).get("note") ?? "").trim()) return setResult("Identify the acceptance criterion that needs changes.");
          void submit("CHANGES_REQUIRED", form);
        }}>Changes required against criteria</button>
      </div>
      {result && <p role="status">{result}</p>}
    </form>
  );
}

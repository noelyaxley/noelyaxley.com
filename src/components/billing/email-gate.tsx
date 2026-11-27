export function EmailGate({ token }: { token: string }) {
  return (
    <form action={`/api/billing/invitations/${encodeURIComponent(token)}/authenticate`} method="post" style={{ display: "grid", gap: 12, maxWidth: 440 }}>
      <label htmlFor="billing-email">Confirm the email address named in the agreement</label>
      <input id="billing-email" name="email" type="email" autoComplete="email" required style={{ padding: 12, font: "inherit" }} />
      <button type="submit" style={{ padding: 12, font: "inherit", cursor: "pointer" }}>Open private agreement</button>
    </form>
  );
}

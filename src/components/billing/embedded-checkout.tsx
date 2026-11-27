"use client";

import { EmbeddedCheckout, EmbeddedCheckoutProvider } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { useMemo, useState } from "react";

export function BillingEmbeddedCheckout({ token, publishableKey }: { token: string; publishableKey: string }) {
  const [complete, setComplete] = useState(false);
  const stripe = useMemo(() => loadStripe(publishableKey), [publishableKey]);
  const options = useMemo(() => ({
    fetchClientSecret: async () => {
      const response = await fetch(`/api/billing/invitations/${encodeURIComponent(token)}/checkout`, { method: "POST" });
      const body = await response.json() as { clientSecret?: string; error?: string };
      if (!response.ok || !body.clientSecret) throw new Error(body.error ?? "Checkout is unavailable");
      return body.clientSecret;
    },
    onComplete: () => setComplete(true),
  }), [token]);
  if (complete) return <p>Payment was submitted. This page will update only after Stripe confirms it by webhook.</p>;
  return <EmbeddedCheckoutProvider stripe={stripe} options={options}><EmbeddedCheckout /></EmbeddedCheckoutProvider>;
}

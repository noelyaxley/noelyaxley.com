"use client";

import { useEffect } from "react";

/** Glide to sections only once the visitor interacts, so direct links land instantly. */
export function SmoothAnchors() {
  useEffect(() => {
    const root = document.documentElement;
    const enable = () => {
      root.dataset.smoothAnchors = "";
    };
    window.addEventListener("pointerdown", enable, { once: true });
    window.addEventListener("keydown", enable, { once: true });
    return () => {
      window.removeEventListener("pointerdown", enable);
      window.removeEventListener("keydown", enable);
      delete root.dataset.smoothAnchors;
    };
  }, []);

  return null;
}

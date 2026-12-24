"use client";

import { useEffect, useState } from "react";
import { VyralMark } from "./vyral-mark";

/** Short brand reveal shared by sign-in and account creation. */
export function AuthReveal() {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(false), 1500);
    return () => window.clearTimeout(timer);
  }, []);

  if (!visible) return null;
  return (
    <div className="vyral-auth-reveal" aria-hidden="true">
      <VyralMark size={82} className="vyral-auth-reveal__mark" />
      <span className="vyral-auth-reveal__word">VYRAL</span>
    </div>
  );
}

"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/auth-context";
import { Field } from "@/components/ui";
import { VyralMark } from "@/components/vyral-mark";
import styles from "./login.module.css";

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  google_not_configured: "Google sign-in isn't set up on this server yet.",
  google_denied: "Google sign-in was cancelled.",
  invalid_callback: "That Google sign-in link was invalid or expired.",
  state_mismatch: "That Google sign-in link was invalid or expired. Please try again.",
  account_suspended: "This account has been suspended.",
  account_error: "Couldn't sign you in with that Google account. Please try again.",
  google_unavailable: "Couldn't reach Google right now. Please try again.",
};

export default function LoginPage() {
  return <Suspense fallback={<div className={styles.loading}>VYRAL</div>}><LoginPageInner /></Suspense>;
}

function LoginPageInner() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleAvailable, setGoogleAvailable] = useState(false);
  const [showIntro, setShowIntro] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refresh } = useAuth();

  useEffect(() => {
    const timer = window.setTimeout(() => setShowIntro(false), 1900);
    fetch("/api/auth/oauth/config").then((r) => r.json()).then((d) => setGoogleAvailable(!!d.google)).catch(() => {});
    const oauthError = searchParams.get("error");
    if (oauthError) setError(OAUTH_ERROR_MESSAGES[oauthError] ?? "Something went wrong signing in.");
    return () => window.clearTimeout(timer);
  }, [searchParams]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Something went wrong");
        return;
      }
      await refresh();
      router.push("/");
    } catch {
      setError("We couldn't reach VYRAL. Check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className={`${styles.page} vyral-auth-page`}>
      {showIntro && (
        <div className={styles.intro} aria-label="VYRAL">
          <div className={styles.introMark}><VyralMark size={54} /></div>
          <div className={styles.introWord}>VYRAL</div>
          <div className={styles.introLine} />
          <button className={styles.skipIntro} onClick={() => setShowIntro(false)}>Skip intro</button>
        </div>
      )}
      <div className={styles.ambient} />
      <section className={styles.layout}>
        <div className={styles.brandSide}>
          <div className={styles.brandTop}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <VyralMark size={28} />
            <span>VYRAL</span>
          </div>
          <div className={styles.brandCopy}>
            <p className={styles.eyebrow}>DISCOVER. EXPRESS. CONNECT.</p>
            <h1>Find your place<br />in the signal.</h1>
            <p>Discover people, ideas and communities that move with you.</p>
          </div>
          <div className={styles.signalGraphic} aria-hidden="true">
            <span className={styles.signalRing} />
            <span className={styles.signalRing2} />
            <span className={styles.signalCore}><VyralMark size={56} /></span>
            <i className={styles.signalNodeOne} />
            <i className={styles.signalNodeTwo} />
            <i className={styles.signalNodeThree} />
          </div>
          <span className={styles.brandFoot}>DISCOVER · EXPRESS · CONNECT</span>
        </div>

        <div className={styles.formSide}>
          <div className={styles.formCard}>
            <div className={styles.mobileBrand}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <VyralMark size={28} /><span>VYRAL</span>
            </div>
            <p className={styles.formEyebrow}>WELCOME BACK</p>
            <h2>Good to have you here.</h2>
            <p className={styles.formSub}>Sign in and pick up where your world left off.</p>

            <form onSubmit={onSubmit} className={styles.form}>
              <Field label="Email or username">
                <input value={identifier} onChange={(e) => setIdentifier(e.target.value)} required autoComplete="username" autoFocus className="vy-input" placeholder="Your email or username" />
              </Field>
              <Field label="Password">
                <div className={styles.passwordWrap}>
                  <input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" className="vy-input" placeholder="Enter your password" />
                  <button type="button" className={styles.passwordToggle} onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? "Hide" : "Show"}</button>
                </div>
              </Field>
              {error && <p className={styles.error} role="alert">{error}</p>}
              <button type="submit" disabled={submitting} className={styles.submit}>{submitting ? "Signing you in…" : "Sign in"} <span aria-hidden="true">→</span></button>
            </form>

            {googleAvailable && (
              <>
                <div className={styles.divider}><span>OR CONTINUE WITH</span></div>
                <a href="/api/auth/oauth/google" className={styles.googleButton}><b>G</b> Continue with Google</a>
              </>
            )}
            <p className={styles.switch}>New to VYRAL? <Link href="/register">Create an account</Link></p>
            <p className={styles.terms}>By continuing, you agree to use VYRAL respectfully and keep your account secure.</p>
          </div>
        </div>
      </section>
    </main>
  );
}

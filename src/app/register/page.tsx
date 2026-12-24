"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/components/auth-context";
import { Field } from "@/components/ui";
import styles from "../login/login.module.css";
import { VyralMark } from "@/components/vyral-mark";
import { AuthReveal } from "@/components/auth-reveal";

export default function RegisterPage() {
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();
  const { refresh } = useAuth();

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName, username, email, password }),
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

  return <main className={`${styles.page} vyral-auth-page`}>
    <AuthReveal />
    <div className={styles.ambient}/>
    <section className={styles.layout}>
      <div className={styles.brandSide}>
        <div className={styles.brandTop}><VyralMark size={30} /><span>VYRAL</span></div>
        <div className={styles.brandCopy}>
          <p className={styles.eyebrow}>VYRAL</p>
          <h1>Discover. Express. Connect.</h1>
          <p>Build your place in a social universe made for discovery, expression and real connections.</p>
        </div>
        <div className={styles.signalGraphic} aria-hidden="true"><span className={styles.signalRing}/><span className={styles.signalRing2}/><span className={styles.signalCore}><VyralMark size={60} /></span><i className={styles.signalNodeOne}/><i className={styles.signalNodeTwo}/><i className={styles.signalNodeThree}/></div>
        <span className={styles.brandFoot}>DISCOVER · EXPRESS · CONNECT</span>
      </div>

      <div className={styles.formSide}>
        <div className={styles.formCard}>
          <div className={styles.mobileBrand}><VyralMark size={30} /><span>VYRAL</span></div>
          <p className={styles.formEyebrow}>JOIN THE UNIVERSE</p>
          <h2>Create your identity.</h2>
          <p className={styles.formSub}>A few details, then your next chapter begins.</p>
          <form onSubmit={onSubmit} className={styles.form}>
            <Field label="Display name"><input value={displayName} onChange={e=>setDisplayName(e.target.value)} required maxLength={60} autoComplete="name" className="vy-input" placeholder="How people know you"/></Field>
            <Field label="Username"><input value={username} onChange={e=>setUsername(e.target.value.replace(/\s/g,""))} required pattern="[a-zA-Z0-9_]+" minLength={3} maxLength={24} autoComplete="username" className="vy-input" placeholder="Choose a unique username"/></Field>
            <Field label="Email address"><input type="email" value={email} onChange={e=>setEmail(e.target.value)} required maxLength={254} autoComplete="email" className="vy-input" placeholder="you@example.com"/></Field>
            <Field label="Password"><input type="password" value={password} onChange={e=>setPassword(e.target.value)} required minLength={8} maxLength={72} autoComplete="new-password" className="vy-input" placeholder="At least 8 characters"/></Field>
            {error&&<p className={styles.error} role="alert">{error}</p>}
            <button type="submit" disabled={submitting} className={styles.submit}>{submitting?"Creating your account…":"Create account"}<span aria-hidden="true">→</span></button>
          </form>
          <p className={styles.switch}>Already on VYRAL? <Link href="/login">Sign in</Link></p>
          <p className={styles.terms}>Use a valid email address and keep your account credentials secure.</p>
        </div>
      </div>
    </section>
  </main>;
}

"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseAuth } from "../../lib/authClient";
import styles from "./login.module.css";

type Mode = "signin" | "signup";
type Notice = { kind: "error" | "info"; text: string } | null;

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);

  // If the person is already logged in (or just came back from Google), go to the home page.
  useEffect(() => {
    let active = true;
    supabaseAuth.auth.getSession().then(({ data }) => {
      if (active && data.session) router.replace("/");
    });
    const { data: listener } = supabaseAuth.auth.onAuthStateChange(
      (_event, session) => {
        if (session) router.replace("/");
      }
    );
    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [router]);

  function switchMode(next: Mode) {
    setMode(next);
    setNotice(null);
  }

  async function handleEmail(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setNotice(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setNotice({ kind: "error", text: "Enter your email and password." });
      return;
    }
    if (password.length < 6) {
      setNotice({
        kind: "error",
        text: "Your password needs at least 6 characters.",
      });
      return;
    }

    setBusy(true);
    try {
      if (mode === "signin") {
        const { error } = await supabaseAuth.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) setNotice({ kind: "error", text: error.message });
        else router.replace("/");
      } else {
        const { data, error } = await supabaseAuth.auth.signUp({
          email: cleanEmail,
          password,
          options: { data: { full_name: name.trim() } },
        });
        if (error) {
          setNotice({ kind: "error", text: error.message });
        } else if (data.session) {
          router.replace("/");
        } else {
          setNotice({
            kind: "info",
            text: "Account created. Check your email to confirm it, then sign in.",
          });
        }
      }
    } catch {
      setNotice({
        kind: "error",
        text: "Could not reach the server. Check your internet and try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setNotice(null);
    setBusy(true);
    try {
      const { error } = await supabaseAuth.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/login` },
      });
      if (error) {
        setNotice({ kind: "error", text: error.message });
        setBusy(false);
      }
    } catch {
      setNotice({
        kind: "error",
        text: "Could not start Google login. Try again.",
      });
      setBusy(false);
    }
  }

  async function handleGuest() {
    setNotice(null);
    setBusy(true);
    try {
      const { error } = await supabaseAuth.auth.signInAnonymously();
      if (error) {
        setNotice({
          kind: "error",
          text: `Guest login failed: ${error.message}`,
        });
      } else {
        router.replace("/");
      }
    } catch {
      setNotice({
        kind: "error",
        text: "Could not reach the server. Check your internet and try again.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className={styles.wrap}>
        <header className={styles.header}>
          <div className={styles.brand}>
            <div className={styles.logo} aria-hidden="true">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="9" stroke="#fff" strokeWidth="2" />
                <path
                  d="M15.5 8.5l-2 5-5 2 2-5 5-2z"
                  stroke="#fff"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <h1 className={styles.brandName}>TripSplit</h1>
          </div>
          <span className={styles.badge}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M12 21s7-5.6 7-11a7 7 0 10-14 0c0 5.4 7 11 7 11z"
                stroke="currentColor"
                strokeWidth="2"
              />
              <circle cx="12" cy="10" r="2.5" stroke="currentColor" strokeWidth="2" />
            </svg>
            Travel Journal
          </span>
        </header>

        <section className={styles.hero}>
          <p className={styles.heroText}>
            Plan the route. Split the bills. Enjoy the trip.
          </p>
        </section>

        <section className={styles.card}>
          <div className={styles.tabs}>
            <button
              type="button"
              className={`${styles.tab} ${mode === "signin" ? styles.tabActive : ""}`}
              onClick={() => switchMode("signin")}
              aria-pressed={mode === "signin"}
            >
              Sign In
            </button>
            <button
              type="button"
              className={`${styles.tab} ${mode === "signup" ? styles.tabActive : ""}`}
              onClick={() => switchMode("signup")}
              aria-pressed={mode === "signup"}
            >
              Create Account
            </button>
          </div>

          <button
            type="button"
            className={styles.google}
            onClick={handleGoogle}
            disabled={busy}
          >
            <svg width="22" height="22" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </svg>
            Continue with Google
          </button>

          <div className={styles.divider}>or use email</div>

          {notice && (
            <p
              role="alert"
              className={`${styles.notice} ${notice.kind === "error" ? styles.error : styles.info}`}
            >
              {notice.text}
            </p>
          )}

          <form onSubmit={handleEmail} noValidate>
            {mode === "signup" && (
              <div className={styles.field}>
                <label className={styles.label} htmlFor="name">
                  Your Name
                </label>
                <div className={styles.inputWrap}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="2" />
                    <path d="M4 21c1-4 4-6 8-6s7 2 8 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                  </svg>
                  <input
                    id="name"
                    className={styles.input}
                    type="text"
                    placeholder="Your name"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className={styles.field}>
              <label className={styles.label} htmlFor="email">
                Email Address
              </label>
              <div className={styles.inputWrap}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <rect x="3" y="5" width="18" height="14" rx="3" stroke="currentColor" strokeWidth="2" />
                  <path d="M4 7l8 6 8-6" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
                </svg>
                <input
                  id="email"
                  className={styles.input}
                  type="email"
                  placeholder="you@example.com"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            <div className={styles.field}>
              <label className={styles.label} htmlFor="password">
                Password
              </label>
              <div className={styles.inputWrap}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <rect x="5" y="11" width="14" height="10" rx="3" stroke="currentColor" strokeWidth="2" />
                  <path d="M8 11V8a4 4 0 118 0v3" stroke="currentColor" strokeWidth="2" />
                </svg>
                <input
                  id="password"
                  className={styles.input}
                  type="password"
                  placeholder="At least 6 characters"
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            </div>

            <button type="submit" className={styles.primary} disabled={busy}>
              {busy ? "Please wait..." : mode === "signin" ? "Sign In" : "Create Account"}
            </button>
          </form>

          <div className={styles.guestWrap}>
            <div className={styles.divider}>or</div>
            <button
              type="button"
              className={styles.guest}
              onClick={handleGuest}
              disabled={busy}
            >
              Continue as guest
            </button>
            <p className={styles.hint}>
              Guest trips are saved only on this device. Create an account to keep them.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}

"use client";

import { useState } from "react";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { Sparkles, ShieldCheck } from "lucide-react";

export default function AuthScreen() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleGoogleSignIn = async () => {
    try {
      setLoading(true);
      setError("");

      const provider = new GoogleAuthProvider();

      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Google sign-in error:", error);

      setError(
        "We couldn't sign you in with Google. Please try again."
      );

      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--vault-bg)] px-5 text-[var(--vault-text)]">
      <div className="w-full max-w-md">

        <div className="mb-8 text-center">

          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--vault-text)] text-[var(--vault-bg)] shadow-lg">
            <Sparkles size={25} strokeWidth={2.2} />
          </div>

          <h1 className="text-3xl font-semibold tracking-tight">
            Welcome to AI Vault
          </h1>

          <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-[var(--vault-text-muted)]">
            Your personal discovery vault for remembering
            everything interesting you find online.
          </p>

        </div>

        <div className="rounded-2xl border border-[var(--vault-border)] bg-[var(--vault-surface)] p-6 shadow-xl">

          <button
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-[var(--vault-text)] text-sm font-medium text-[var(--vault-bg)] transition hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-60"
          >

            {loading ? (
              <>
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                Signing in...
              </>
            ) : (
              <>
                <GoogleIcon />
                Continue with Google
              </>
            )}

          </button>

          {error && (
            <p className="mt-4 rounded-xl bg-red-500/10 px-4 py-3 text-center text-xs text-red-500">
              {error}
            </p>
          )}

          <div className="mt-5 flex items-center justify-center gap-2 text-[11px] text-[var(--vault-text-dim)]">
            <ShieldCheck size={13} />
            Your vault is protected by Firebase Authentication.
          </div>

        </div>

        <p className="mt-6 text-center text-[11px] leading-5 text-[var(--vault-text-dim)]">
          Sign in to securely access your saved discoveries
          across devices.
        </p>

      </div>
    </main>
  );
}

function GoogleIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M21.805 12.23c0-.79-.07-1.55-.205-2.28H12v4.31h5.495a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.05-4.4 3.05-7.67Z"
        fill="#4285F4"
      />
      <path
        d="M12 22c2.76 0 5.08-.91 6.77-2.47l-3.3-2.56c-.91.61-2.07.97-3.47.97-2.67 0-4.93-1.8-5.74-4.22H2.85v2.64A10.22 10.22 0 0 0 12 22Z"
        fill="#34A853"
      />
      <path
        d="M6.26 13.72A6.14 6.14 0 0 1 5.94 12c0-.6.11-1.18.32-1.72V7.64H2.85A10.01 10.01 0 0 0 1.78 12c0 1.58.38 3.07 1.07 4.36l3.41-2.64Z"
        fill="#FBBC05"
      />
      <path
        d="M12 6.06c1.5 0 2.85.52 3.91 1.54l2.93-2.93C17.08 3.04 14.76 2 12 2A10.22 10.22 0 0 0 2.85 7.64l3.41 2.64C7.07 7.86 9.33 6.06 12 6.06Z"
        fill="#EA4335"
      />
    </svg>
  );
}
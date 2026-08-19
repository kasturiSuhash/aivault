"use client";

import { useEffect, useState } from "react";
import { onAuthStateChanged, User } from "firebase/auth";
import { auth } from "@/lib/firebase";
import AuthScreen from "./auth-screen";

export default function AuthGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const [user, setUser] = useState<User | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setChecking(false);
    });

    return unsubscribe;
  }, []);

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--vault-bg)]">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--vault-text)] text-[var(--vault-bg)]">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          </div>

          <p className="text-xs text-[var(--vault-text-muted)]">
            Loading your vault...
          </p>
        </div>
      </main>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  return <>{children}</>;
}
"use client";

import { useEffect } from "react";
import { GoogleAuthProvider, signInWithPopup } from "firebase/auth";
import { auth } from "@/lib/firebase";

const EXTENSION_ORIGIN =
  "chrome-extension://hmfgbjbgildfmhhphidhllmgejmoepkm";

export default function ExtensionAuthPage() {
  useEffect(() => {
    const parentOrigin =
      window.location.ancestorOrigins?.[0] || "";

    if (parentOrigin !== EXTENSION_ORIGIN) {
      console.warn(
        "Extension authentication page opened from an unauthorized origin."
      );
      return;
    }

    const handleMessage = async (event: MessageEvent) => {
      if (event.origin !== EXTENSION_ORIGIN) {
        return;
      }

      if (event.data?.initAuth !== true) {
        return;
      }

      try {
        const provider = new GoogleAuthProvider();

        const result = await signInWithPopup(
          auth,
          provider
        );

        const idToken =
          await result.user.getIdToken();

        window.parent.postMessage(
          JSON.stringify({
            success: true,
            idToken,
            user: {
              uid: result.user.uid,
              email: result.user.email || "",
              displayName:
                result.user.displayName || "",
            },
          }),
          EXTENSION_ORIGIN
        );
      } catch (error: any) {
        console.error(
          "Extension Firebase authentication failed:",
          error
        );

        window.parent.postMessage(
          JSON.stringify({
            success: false,
            error:
              error?.message ||
              "Firebase authentication failed.",
          }),
          EXTENSION_ORIGIN
        );
      }
    };

    window.addEventListener(
      "message",
      handleMessage
    );

    return () => {
      window.removeEventListener(
        "message",
        handleMessage
      );
    };
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-black text-white">
      <p className="text-sm text-gray-400">
        Connecting to AI Vault...
      </p>
    </main>
  );
}
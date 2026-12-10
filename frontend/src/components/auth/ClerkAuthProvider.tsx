import { useEffect, useState, type ReactNode } from "react";
import { useAuth, ClerkProvider } from "@clerk/react";
import { setAuthTokenGetter } from "@/lib/api";

const appearance = {
  variables: {
    colorPrimary: "#8DAA91",
    colorPrimaryForeground: "#23334D",
    colorBackground: "#FFFFFF",
    colorForeground: "#23334D",
    colorInput: "#FFFFFF",
    colorInputForeground: "#23334D",
    colorBorder: "#D9E1D8",
    fontFamily: "Inter, sans-serif",
    borderRadius: "0.75rem",
  },
};

function AuthTokenBridge() {
  const { getToken } = useAuth();
  useEffect(() => {
    setAuthTokenGetter(() => getToken());
    return () => setAuthTokenGetter(null);
  }, [getToken]);
  return null;
}

export default function ClerkAuthProvider({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState<{ enabled: boolean; publishable_key: string; proxy_url?: string } | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async (attempt = 0) => {
      try {
        const response = await fetch("/api/clerk/config");
        const next = await response.json() as { enabled: boolean; publishable_key: string; proxy_url?: string };
        if (next.enabled) return cancelled || setConfig(next);
      } catch { /* backend may be restarting */ }
      if (cancelled) return;
      if (attempt >= 20) return setUnavailable(true);
      setTimeout(() => load(attempt + 1), 1500);
    };
    void load();
    return () => { cancelled = true; };
  }, []);

  if (unavailable) return <div className="flex min-h-svh items-center justify-center bg-[#F8F7F3] p-6 text-[#23334D]" data-testid="auth-unavailable-message">Sign-in is unavailable right now. Refresh to try again.</div>;
  if (!config) return <div className="flex min-h-svh items-center justify-center bg-[#F8F7F3] text-[#687386]" data-testid="auth-loading-message">Preparing your secure workspace…</div>;
  return (
    <ClerkProvider publishableKey={config.publishable_key} proxyUrl={config.proxy_url || undefined} appearance={appearance} signInUrl="/sign-in" signUpUrl="/sign-up" signInFallbackRedirectUrl="/" signUpFallbackRedirectUrl="/" afterSignOutUrl="/">
      <AuthTokenBridge />
      {children}
    </ClerkProvider>
  );
}
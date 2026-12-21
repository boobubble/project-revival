import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  checkSocialLoginInitiation,
  getSocialLoginAvailability,
} from "@/lib/social-login.functions";
import {
  providerDefinitions,
  type ProviderAvailability,
  type SocialProvider,
} from "@/lib/social-login";

export function GoogleMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px] shrink-0">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}
function ProviderMark({ provider }: { provider: SocialProvider }) {
  if (provider === "google") return <GoogleMark />;
  if (provider === "facebook")
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-[18px] shrink-0"
        fill="currentColor"
      >
        <path d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z" />
      </svg>
    );
  if (provider === "discord")
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-[18px] shrink-0"
        fill="currentColor"
      >
        <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
      </svg>
    );
  return null; // Apple artwork must come from Apple Design Resources, never a substitute.
}
export function SocialLoginButtons() {
  const load = useServerFn(getSocialLoginAvailability);
  const check = useServerFn(checkSocialLoginInitiation);
  const [state, setState] = useState<ProviderAvailability | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    void load()
      .then((result) => {
        if (current) setState(result);
      })
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [load]);
  async function start(provider: SocialProvider) {
    setBusy(true);
    setError(null);
    try {
      if (!(await check({ data: provider })).allowed) {
        setState(null);
        setError("This login provider is no longer available. Use email and password.");
        return;
      }
      const result = await supabase.auth.signInWithOAuth({
        provider,
        options: { redirectTo: `${window.location.origin}/account` },
      });
      if (result.error)
        setError("Social login could not start. Please try again or use email and password.");
    } catch {
      setError("Social login could not start. Please try again or use email and password.");
    } finally {
      setBusy(false);
    }
  }
  const enabled = state?.checked ? state.providers.filter((item) => item.enabled) : [];
  return (
    <>
      {enabled.length > 0 && (
        <div className="mt-4 space-y-2" aria-label="Social login providers">
          <p className="text-center text-xs text-muted-foreground">Or continue with</p>
          {enabled.map(({ id }) => (
            <Button
              key={id}
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void start(id)}
              className="h-11 w-full gap-2.5 px-3 text-sm font-medium"
              style={
                id === "google"
                  ? { background: "#131314", borderColor: "#8E918F", color: "#E3E3E3" }
                  : id === "apple"
                    ? { background: "#FFFFFF", color: "#000000" }
                    : undefined
              }
            >
              <ProviderMark provider={id} />
              Continue with {providerDefinitions[id].name}
            </Button>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs text-alert">
          {error}
        </p>
      )}
    </>
  );
}

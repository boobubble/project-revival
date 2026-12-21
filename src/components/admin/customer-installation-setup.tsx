import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { Database, ShieldCheck, TriangleAlert, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useSocialIdentity } from "@/lib/social/identity";
import { firstAdminAccountSchema } from "@/lib/system/first-admin";
import {
  inspectCustomerDatabase,
  installCustomerDatabase,
  completeFirstAdministrator,
} from "@/lib/system/migration.functions";
import type { InstallationStatus } from "@/lib/system/installation";
export function CustomerInstallationSetup({ status }: { status: InstallationStatus }) {
  const identity = useSocialIdentity(status.configured);
  const queryClient = useQueryClient();
  const inspect = useServerFn(inspectCustomerDatabase),
    install = useServerFn(installCustomerDatabase),
    bootstrap = useServerFn(completeFirstAdministrator);
  const report = useQuery({
    queryKey: ["customer-installation", identity.id, identity.revision],
    queryFn: () => inspect(),
    enabled: !!identity.id,
    retry: false,
  });
  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["customer-installation"] }),
      queryClient.invalidateQueries({ queryKey: ["system-configuration"] }),
      queryClient.invalidateQueries({ queryKey: ["installation-report"] }),
    ]);
  };
  const run = useMutation({ mutationFn: install, onSuccess: refresh }),
    admin = useMutation({ mutationFn: bootstrap, onSuccess: refresh });
  const [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [confirmation, setConfirmation] = useState("");
  const signup = useMutation({
    mutationFn: async () => {
      const parsed = firstAdminAccountSchema.safeParse({ name, email, password, confirmation });
      if (!parsed.success)
        throw new Error(parsed.error.issues[0]?.message ?? "Check your account details.");
      const result = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: { data: { display_name: parsed.data.name } },
      });
      if (result.error)
        throw new Error(
          "Account signup was not confirmed. Check your details and the installation's Auth settings.",
        );
      return {
        message: result.data.session
          ? "Account signed in. Administrator permissions still require private hosting owner authorization and a verified database installation."
          : "Check your email to confirm the account, then sign in. Administrator permissions have not been assigned.",
      };
    },
    onSettled: () => {
      setPassword("");
      setConfirmation("");
    },
  });
  const error = report.error ?? run.error ?? admin.error ?? signup.error;
  return (
    <section className="space-y-5 rounded-2xl border border-primary/25 bg-card p-5 sm:p-7">
      <div className="flex items-start gap-3">
        <Database className="mt-1 size-6 shrink-0 text-primary" />
        <div>
          <h2 className="font-display text-xl font-bold">Install your customer database</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            This engine is restricted to your independent project. Existing tables are never reset,
            and incomplete packages cannot run.
          </p>
        </div>
      </div>
      {!status.configured ? (
        <p role="alert" className="rounded-xl border border-amber/30 p-4 text-sm">
          Add this customer's connection in private hosting settings first. LIVE will not be used.
        </p>
      ) : !identity.id ? (
        <>
          <p className="text-sm text-muted-foreground">
            Create the installation owner's normal account below, confirm the email if required,
            then sign in. Account signup does not grant administrator permissions.
          </p>
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              signup.mutate();
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="first-admin-name">Administrator name</Label>
              <Input
                id="first-admin-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoComplete="name"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="first-admin-email">Administrator email</Label>
              <Input
                id="first-admin-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="first-admin-password">Password</Label>
              <Input
                id="first-admin-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={12}
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="first-admin-confirm">Confirm password</Label>
              <Input
                id="first-admin-confirm"
                type="password"
                value={confirmation}
                onChange={(e) => setConfirmation(e.target.value)}
                required
                minLength={12}
                autoComplete="new-password"
              />
            </div>
            <Button type="submit" disabled={signup.isPending}>
              Create owner account
            </Button>
            <Button asChild variant="outline">
              <Link to="/account" search={{ mode: "signin" }}>
                Sign in to continue
              </Link>
            </Button>
          </form>
        </>
      ) : (
        <>
          <p className="flex items-start gap-2 rounded-xl border p-3 text-sm">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />
            Your confirmed account must match the installation owner authorized in private hosting
            settings. Ordinary users cannot run installation or assign administrator roles.
          </p>
          {report.isPending && (
            <p role="status" className="text-sm">
              Verifying installation owner access…
            </p>
          )}
          {report.data && (
            <>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <p className="rounded-xl border p-3">
                  {report.data.tableCount === null ? "Not inspected" : report.data.tableCount}{" "}
                  target tables
                </p>
                <p className="rounded-xl border p-3">{report.data.applied} applied migrations</p>
              </div>
              {report.data.missingPermission && (
                <p className="text-sm text-amber">
                  Ask your hosting operator to add the scoped private database installation
                  permission for this project.
                </p>
              )}
              {!!report.data.unresolved.length && (
                <div role="alert" className="space-y-2 rounded-xl border border-amber/30 p-4">
                  <p className="flex gap-2 text-sm font-semibold">
                    <TriangleAlert className="size-4 shrink-0" />
                    Verified dependencies still need attention
                  </p>
                  <p className="text-xs text-muted-foreground">
                    The baseline draft contains {report.data.counts.tables} tables and{" "}
                    {report.data.counts.functionsIncluded} functions. It cannot execute until
                    missing definitions and security verification are resolved.
                  </p>
                  <details className="text-xs">
                    <summary className="cursor-pointer">Advanced dependency details</summary>
                    <ul className="mt-3 list-inside list-disc space-y-2">
                      {report.data.unresolved.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </details>
                </div>
              )}
              <div className="flex flex-wrap gap-3">
                <Button
                  disabled={
                    !report.data.ready ||
                    report.data.missingPermission ||
                    run.isPending ||
                    report.data.locked
                  }
                  onClick={() => run.mutate({})}
                >
                  {run.isPending ? "Installing…" : "Install verified database package"}
                </Button>
                <Button
                  variant="outline"
                  disabled={
                    !report.data.ready ||
                    report.data.applied < 4 ||
                    admin.isPending ||
                    report.data.locked
                  }
                  onClick={() => admin.mutate({})}
                >
                  Verify first administrator
                </Button>
              </div>
            </>
          )}
          <Button
            variant="outline"
            disabled={report.isFetching}
            onClick={() => void report.refetch()}
          >
            <RefreshCw className="size-4" />
            Check installation again
          </Button>
        </>
      )}
      {error && (
        <p role="alert" className="rounded-xl border border-alert/30 p-3 text-sm text-alert">
          {error.message}
        </p>
      )}
      {(signup.data ?? admin.data) && (
        <p role="status" className="text-sm text-success">
          {(signup.data ?? admin.data)?.message}
        </p>
      )}
      <details className="text-xs text-muted-foreground">
        <summary className="cursor-pointer">Hosting and recovery details</summary>
        <p className="mt-3 leading-5">
          The deployment operator binds the confirmed owner's user ID and the customer project to
          private hosting settings. The migration ledger checks package versions and checksums;
          failed transactions roll back and the same package can be retried. A protected scoped
          Management API token is required because the normal service key cannot install database
          structures. No password, token or encryption key is returned by this screen.
        </p>
      </details>
    </section>
  );
}

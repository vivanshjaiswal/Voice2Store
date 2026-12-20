import { useState } from "react";
import type { FormEvent } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, apiGet, apiPost } from "@/lib/api";
import { customerSessionKey, customerStorefrontPath, useCustomerSession } from "@/lib/customer";
import { useCustomerStoreTheme } from "@/lib/customerStoreTheme";
import { primaryActionClasses, storefrontTemplate, themeVars } from "@/components/storefront/theme";
import { queryClient } from "@/lib/queryClient";
import { errorMessage } from "@/lib/format";
import type { Customer, CustomerSessionOut } from "@/types";

type Mode = "login" | "register" | "forgot" | "reset";

function safeNext(value: string | null, slug: string): string {
  const storePath = customerStorefrontPath(slug);
  if (!value || !value.startsWith(`${storePath}/`) || value.startsWith("//")) return `${storePath}/customer/account`;
  return value;
}

export default function CustomerAuth({ mode }: { mode: Mode }) {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"), slug);
  const session = useCustomerSession(slug);
  const store = useQuery({
    queryKey: ["customer-store-context", slug],
    queryFn: () => apiGet<CustomerSessionOut>(`/customers/session?store_slug=${encodeURIComponent(slug)}`),
    enabled: !!slug,
    retry: false,
  });
  const storeTheme = useCustomerStoreTheme(slug, store.data?.store_id);
  const { website } = storeTheme;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const token = params.get("token") ?? "";
  const storePath = customerStorefrontPath(slug);

  const mutation = useMutation({
    mutationFn: async () => {
      if (mode === "login") return apiPost<Customer>("/customers/login", { email, password, store_slug: slug });
      if (mode === "register") return apiPost<Customer>("/customers/register", { name, email, password, store_slug: slug });
      if (mode === "forgot") return apiPost<{ message: string }>("/customers/forgot-password", { email, store_slug: slug });
      return apiPost<void>("/customers/reset-password", { token, password, store_slug: slug });
    },
    onSuccess: (result) => {
      setError(null);
      if (mode === "login" || mode === "register") {
        queryClient.setQueryData(customerSessionKey(slug), result);
        navigate(next, { replace: true });
      } else if (mode === "forgot") {
        setMessage("If an account exists for this email in this shop, a reset link will be sent when eligible. Check your inbox.");
      } else {
        setMessage("Password updated. You can now log in.");
        navigate(`${storePath}/customer/login${params.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`, { replace: true });
      }
    },
    onError: (e) => setError(errorMessage(e, e instanceof ApiError ? "Please check the details and try again." : undefined)),
  });

  if (!slug) return <Navigate to="/stores" replace />;
  if ((mode === "login" || mode === "register") && session.data) return <Navigate to={next} replace />;
  if (!website) return <main className="grid min-h-screen place-items-center bg-[#F5F5F3] p-5 text-center text-[#292824]">
    {store.isLoading || storeTheme.isLoading ? <div role="status"><Loader2 className="mx-auto size-6 animate-spin" /><p className="mt-3 text-sm">Opening this shop…</p></div> : <div role="alert"><p>We couldn’t load this shop’s design.</p><button className="mt-3 font-semibold underline" onClick={() => { void store.refetch(); void storeTheme.refetch(); }}>Try again</button><Link to={storePath} className="ml-4 font-semibold underline">Return to shop</Link></div>}
  </main>;
  const storeName = store.data?.store_name ?? "…";
  const title = { login: "Customer login", register: "Create your customer account", forgot: "Reset your password", reset: "Choose a new password" }[mode];
  const submit = (event: FormEvent) => {
    event.preventDefault(); setError(null); setMessage(null);
    if ((mode === "register" || mode === "reset") && (password.length < 8 || !/\d/.test(password) || !/[a-z]/i.test(password))) {
      setError("Use at least 8 characters with a letter and a number."); return;
    }
    if ((mode === "register" || mode === "reset") && password !== confirm) { setError("Passwords do not match."); return; }
    if (mode === "reset" && !token) { setError("This reset link is missing or invalid. Request a new one."); return; }
    mutation.mutate();
  };

  return <main data-store-theme={storefrontTemplate(website)} data-store-id={website.id}
    style={{ ...themeVars(website), fontFamily: "var(--store-font)" }}
    className="store-ui grid min-h-screen place-items-center bg-[var(--store-bg)] p-4 text-[var(--store-text)] sm:p-8">
    <form onSubmit={submit} className="w-full max-w-md space-y-5 rounded-[var(--store-card-radius)] border border-[var(--store-border)] bg-[var(--store-surface)] p-6 text-[var(--store-text)] shadow-sm sm:p-9" noValidate data-testid={`customer-${mode}-form`}>
      <Link to={storePath} className="inline-block font-semibold text-[var(--store-link)] hover:underline">{storeName}</Link>
      <div><h1 className="font-[var(--store-heading-font)] text-2xl font-bold">{title} · {storeName}</h1><p className="mt-1 text-sm text-[var(--store-muted)]">{mode === "login" || mode === "register" ? `This customer account is only for ${storeName}.` : `We’ll help you get back into your ${storeName} account securely.`}</p></div>
      {mode === "register" && <div className="space-y-1.5"><Label htmlFor="customer-name">Name</Label><Input className="border-[var(--store-border)] bg-[var(--store-surface)] text-[var(--store-text)] placeholder:text-[var(--store-muted)]" id="customer-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} /></div>}
      {mode !== "reset" && <div className="space-y-1.5"><Label htmlFor="customer-email">Email</Label><Input className="border-[var(--store-border)] bg-[var(--store-surface)] text-[var(--store-text)] placeholder:text-[var(--store-muted)]" id="customer-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>}
      {(mode === "login" || mode === "register" || mode === "reset") && <div className="space-y-1.5"><Label htmlFor="customer-password">{mode === "login" ? "Password" : "New password"}</Label><Input className="border-[var(--store-border)] bg-[var(--store-surface)] text-[var(--store-text)] placeholder:text-[var(--store-muted)]" id="customer-password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} required /></div>}
      {(mode === "register" || mode === "reset") && <div className="space-y-1.5"><Label htmlFor="customer-confirm">Confirm password</Label><Input className="border-[var(--store-border)] bg-[var(--store-surface)] text-[var(--store-text)] placeholder:text-[var(--store-muted)]" id="customer-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required /></div>}
      {mode === "login" && <div className="-mt-2 text-right"><Link className="text-sm font-medium text-[var(--store-link)] hover:underline" to={`${storePath}/customer/forgot-password${params.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`}>Forgot password?</Link></div>}
      {error && <p role="alert" className="rounded-xl bg-[var(--store-status-danger-bg)] p-3 text-sm text-[var(--store-status-danger-fg)]">{error}</p>}
      {message && <p role="status" className="rounded-xl bg-[var(--store-status-success-bg)] p-3 text-sm text-[var(--store-status-success-fg)]">{message}</p>}
      <Button className={`h-11 w-full rounded-[var(--store-control-radius,0.75rem)] px-5 font-semibold ${primaryActionClasses}`} disabled={mutation.isPending} type="submit">{mutation.isPending && <Loader2 className="size-4 animate-spin" />}{mode === "login" ? "Log in" : mode === "register" ? "Create account" : mode === "forgot" ? "Send reset link" : "Update password"}</Button>
      {(mode === "login" || mode === "register") && <p className="text-center text-sm text-[var(--store-muted)]">{mode === "login" ? "New customer? " : "Already registered? "}<Link className="font-semibold text-[var(--store-link)] hover:underline" to={`${storePath}/customer/${mode === "login" ? "register" : "login"}${params.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`}>{mode === "login" ? "Create an account" : "Log in"}</Link></p>}
      {mode === "forgot" && <p className="text-center text-sm"><Link className="font-semibold text-[var(--store-link)] hover:underline" to={`${storePath}/customer/login${params.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`}>Back to login</Link></p>}
    </form>
  </main>;
}

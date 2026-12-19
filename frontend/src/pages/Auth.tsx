import { useState } from "react";
import type { FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/Logo";
import { apiPost } from "@/lib/api";
import { ME_KEY, useMe } from "@/lib/auth";
import { beginSession } from "@/lib/session";
import { queryClient } from "@/lib/queryClient";
import { errorMessage } from "@/lib/format";
import type { User } from "@/types";

export function AuthPage({ mode }: { mode: "login" | "register" }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next") || (mode === "register" ? "/builder" : "/dashboard");
  const { data: me } = useMe();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const m = useMutation({
    mutationFn: () => (mode === "login"
      ? apiPost<User>("/auth/login", { email, password })
      : apiPost<User>("/auth/register", { name, email, password })),
    onSuccess: (user) => {
      beginSession();
      queryClient.setQueryData(ME_KEY, user);
      navigate(next, { replace: true });
    },
    onError: (e) => setError(errorMessage(e)),
  });

  if (me) return <Navigate to={next} replace />;

  const pwOk = { len: password.length >= 8, mix: /\d/.test(password) && /[a-z]/i.test(password) };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (mode === "register" && !(pwOk.len && pwOk.mix)) return setError("Password needs at least 8 characters with a letter and a number.");
    m.mutate();
  };

  return (
    <div className="auth-screen grid min-h-screen lg:grid-cols-2">
      <aside className="hidden flex-col justify-between bg-studio p-10 text-slate-200 lg:flex">
        <Link to="/"><Logo dark /></Link>
        <div>
          <h2 className="text-4xl font-bold leading-tight text-white">{mode === "login" ? "Welcome back." : "Your shop online in about 3 minutes."}</h2>
          <ol className="mt-8 space-y-4 text-slate-300">
            {["Describe your shop by voice or text", "Answer a few quick follow-up questions", "Preview, edit and publish your link"].map((t, i) => (
              <li key={t} className="flex items-center gap-3"><span className="grid size-7 place-items-center rounded-full bg-slate-800 font-mono text-xs">{i + 1}</span>{t}</li>
            ))}
          </ol>
        </div>
        <p className="text-sm text-slate-300">Your data stays private. Only websites you publish are public.</p>
      </aside>
      <main className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="panel w-full max-w-md space-y-5 rounded-3xl border bg-white p-6 sm:p-10" data-testid={`${mode}-form`} noValidate>
          <Link to="/" className="lg:hidden"><Logo /></Link>
          <div>
            <h1 className="text-2xl font-bold">{mode === "login" ? "Log in" : "Create your account"}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {mode === "login" ? "New here? " : "Already have an account? "}
              <Link to={mode === "login" ? "/register" : "/login"} className="font-medium text-brand underline-offset-4 hover:underline" data-testid={`${mode}-switch-link`}>
                {mode === "login" ? "Create an account" : "Log in"}
              </Link>
            </p>
          </div>
          {mode === "register" && (
            <div className="space-y-1.5">
              <Label htmlFor="name">Your name</Label>
              <Input id="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} data-testid="register-name-input" />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required data-testid={`${mode}-email-input`} />
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="password">Password</Label>
              {mode === "login" && (
                <Link to="/forgot-password" className="text-sm font-medium text-brand hover:underline">
                  Forgot password?
                </Link>
              )}
            </div>
            <Input id="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} required data-testid={`${mode}-password-input`} />
            {mode === "register" && (
              <ul className="mt-2 space-y-1 text-xs" data-testid="register-password-rules">
                {[[pwOk.len, "At least 8 characters"], [pwOk.mix, "Contains a letter and a number"]].map(([ok, t]) => (
                  <li key={t as string} className={ok ? "text-green-700" : "text-muted-foreground"}><Check className="mr-1 inline size-3" />{t}</li>
                ))}
              </ul>
            )}
          </div>
          {error && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" data-testid={`${mode}-error`}>{error}</p>}
          <Button type="submit" className="h-11 w-full bg-brand text-white hover:bg-brand/90" disabled={m.isPending} data-testid={`${mode}-submit-button`}>
            {m.isPending && <Loader2 className="size-4 animate-spin" />}
            {mode === "login" ? "Log in" : "Create account"}
          </Button>
        </form>
      </main>
    </div>
  );
}

export function LoginPage() { return <AuthPage mode="login" />; }
export function RegisterPage() { return <AuthPage mode="register" />; }

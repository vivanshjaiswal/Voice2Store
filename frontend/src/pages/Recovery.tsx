import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiPost } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import { ME_KEY } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";

const titles = {
  email: "Forgot your password?",
  code: "Check your email",
  password: "Choose a new password",
  done: "Password updated",
};

export default function Recovery() {
  const [step, setStep] = useState<keyof typeof titles>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sentAt, setSentAt] = useState(0);
  const [now, setNow] = useState(0);
  const elapsed = Math.floor((now - sentAt) / 1000);
  const expired = elapsed >= 300;
  const cooldown = Math.max(0, 60 - elapsed);

  useEffect(() => {
    if (step !== "code" || expired) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [step, expired]);

  function restart() {
    setStep("email");
    setError("");
    setCode("");
    setToken("");
    setPassword("");
    setConfirm("");
  }

  async function submit(event?: FormEvent, resend = false) {
    event?.preventDefault();
    if (busy || (resend && cooldown)) return;
    setError("");
    setBusy(true);
    const address = email.trim();
    try {
      if (step === "email" || resend) {
        await apiPost("/auth/forgot-password", { email: address });
        const time = Date.now();
        setSentAt(time);
        setNow(time);
        setCode("");
        setStep("code");
      } else if (step === "code") {
        if (expired || !/^[0-9]{6}$/.test(code)) return setError("Enter a valid six-digit code.");
        const result = await apiPost<{ token: string }>("/auth/verify-otp", { email: address, code });
        setCode("");
        setToken(result.token);
        setStep("password");
      } else if (step === "password") {
        if (Array.from(password).length < 8 || !/\p{L}/u.test(password) || !/\p{Nd}/u.test(password))
          return setError("Use at least 8 characters with a letter and a number.");
        if (new TextEncoder().encode(password).length > 72)
          return setError("Use a shorter password (maximum 72 UTF-8 bytes).");
        if (password !== confirm) return setError("Passwords do not match.");
        await apiPost("/auth/reset-password", { email: address, token, password });
        setToken("");
        setPassword("");
        setConfirm("");
        queryClient.removeQueries({ queryKey: ME_KEY });
        setStep("done");
      }
    } catch (err) {
      setError(errorMessage(err, "Unable to continue. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-screen grid min-h-screen place-items-center p-4">
      <form className="panel w-full max-w-md space-y-5 rounded-3xl border bg-white p-6 sm:p-10"
        onSubmit={submit} aria-busy={busy}>
        <Link to="/"><Logo /></Link>
        <h1 className="text-2xl font-bold" aria-live="polite">{titles[step]}</h1>
        {step === "email" && <>
          <p className="text-sm text-muted-foreground">Enter the email you use to manage your shop.</p>
          <Label htmlFor="email">Shopkeeper email</Label>
          <Input id="email" type="email" required autoComplete="email" maxLength={254}
            disabled={busy} value={email} onChange={e => setEmail(e.target.value)} />
        </>}
        {step === "code" && <>
          <p className="break-words text-sm text-muted-foreground" role="status" key={sentAt}>
            If {email} is registered and eligible, a code will arrive shortly. Use the latest code within 5 minutes.
          </p>
          <Label htmlFor="code">Six-digit code</Label>
          <Input id="code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}"
            className="h-12 text-center font-mono text-xl tracking-[0.3em]" required
            value={code} disabled={busy || expired}
            onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
          {expired && <p role="alert">Code expired. Request another code.</p>}
          <Button type="button" variant="outline" disabled={busy || cooldown > 0}
            onClick={() => submit(undefined, true)}>
            {cooldown ? "Resend in " + cooldown + "s" : "Resend code"}
          </Button>
        </>}
        {step === "password" && <>
          <p className="text-sm text-muted-foreground">Finish within 5 minutes. Use at least 8 characters with a letter and a number.</p>
          <Label htmlFor="new-password">New password</Label>
          <Input id="new-password" type="password" autoComplete="new-password" required
            value={password} disabled={busy} onChange={e => setPassword(e.target.value)} />
          <Label htmlFor="confirm">Confirm new password</Label>
          <Input id="confirm" type="password" autoComplete="new-password" required
            value={confirm} disabled={busy} onChange={e => setConfirm(e.target.value)} />
        </>}
        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
        {step === "done" ? <p>Sign in again with your new password on each device.</p> :
          <Button type="submit" disabled={busy || (step === "code" && expired)}
            className="h-11 w-full bg-brand text-white hover:bg-brand/90">
            {busy ? "Please wait..." : step === "email" ? "Send code" : step === "code" ? "Verify code" : "Reset password"}
          </Button>}
        <div className="flex flex-wrap justify-between gap-3 text-sm font-semibold text-brand">
          <Link className="hover:underline" to="/login">Back to login</Link>
          {(step === "code" || step === "password") &&
            <button type="button" disabled={busy} className="hover:underline" onClick={restart}>Start over</button>}
        </div>
      </form>
    </main>
  );
}

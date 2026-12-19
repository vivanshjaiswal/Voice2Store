import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiPatch } from "@/lib/api";
import { ME_KEY, useMe } from "@/lib/auth";
import { queryClient } from "@/lib/queryClient";
import { endSession } from "@/lib/session";
import { errorMessage } from "@/lib/format";
import type { User } from "@/types";

export function ProfilePage() {
  const { data: me } = useMe();
  const [name, setName] = useState<string | null>(null);
  const value = name ?? me?.name ?? "";
  const save = useMutation({
    mutationFn: () => apiPatch<User>("/auth/me", { name: value }),
    onSuccess: (u) => { queryClient.setQueryData(ME_KEY, u); setName(null); toast.success("Profile updated"); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <div className="workspace min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-lg px-4 py-10">
        <h1 className="text-2xl font-bold">Your profile</h1>
        <form className="panel mt-6 space-y-4 rounded-2xl border bg-white p-6" onSubmit={(e) => { e.preventDefault(); save.mutate(); }} data-testid="profile-form">
          <div className="space-y-1.5">
            <Label htmlFor="pname">Name</Label>
            <Input id="pname" value={value} onChange={(e) => setName(e.target.value)} data-testid="profile-name-input" />
          </div>
          <div className="space-y-1.5">
            <Label>Email</Label>
            <p className="text-sm text-muted-foreground" data-testid="profile-email">{me?.email}</p>
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={save.isPending || value.trim().length < 2} data-testid="profile-save-button">
              {save.isPending && <Loader2 className="size-4 animate-spin" />} Save
            </Button>
            <Button type="button" variant="outline" onClick={() => endSession("/login")} data-testid="profile-logout-button">Log out</Button>
          </div>
        </form>
      </main>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="grid min-h-screen place-items-center p-6 text-center" data-testid="not-found-page">
      <div>
        <p className="font-mono text-sm text-muted-foreground">404</p>
        <h1 className="mt-2 text-3xl font-bold">Page not found</h1>
        <Link to="/" className={buttonVariants({ className: "mt-6" })} data-testid="not-found-home-link">Go home</Link>
      </div>
    </div>
  );
}

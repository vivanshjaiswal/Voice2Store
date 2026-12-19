import { useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { QRCodeCanvas } from "qrcode.react";
import { toast } from "sonner";
import { Check, Copy, Download, ExternalLink, Loader2, MessageCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { apiGet, apiPost } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { errorMessage, slugify } from "@/lib/format";
import type { SlugCheck, Website } from "@/types";

export function PublishDialog({ website, dirty, open, onOpenChange, onSaved }: {
  website: Website; dirty: boolean; open: boolean; onOpenChange: (o: boolean) => void; onSaved: (w: Website) => void;
}) {
  const [slug, setSlug] = useState(website.slug ?? slugify(website.business.name));
  const qrRef = useRef<HTMLDivElement>(null);
  const url = website.slug ? `${window.location.origin}/s/${website.slug}` : "";
  const live = website.status === "published";

  const check = useQuery({
    queryKey: ["slug-check", slug, website.id],
    queryFn: () => apiGet<SlugCheck>(`/slugs/check?slug=${encodeURIComponent(slug)}&website_id=${website.id}`),
    enabled: open && slug.length >= 3,
  });
  const publish = useMutation({
    mutationFn: () => apiPost<Website>(`/websites/${website.id}/publish`, { slug }),
    onSuccess: (w) => { onSaved(w); queryClient.invalidateQueries({ queryKey: ["websites"] }); toast.success("Your website is live!"); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const unpublish = useMutation({
    mutationFn: () => apiPost<Website>(`/websites/${website.id}/unpublish`),
    onSuccess: (w) => { onSaved(w); queryClient.invalidateQueries({ queryKey: ["websites"] }); toast.success("Unpublished. Your site is private again."); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const downloadQr = () => {
    const canvas = qrRef.current?.querySelector("canvas");
    if (!canvas) return;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `${website.slug}-qr.png`;
    a.click();
  };
  const ok = check.data?.available && check.data.slug === slug;
  const slugChanged = slug !== website.slug;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" data-testid="publish-dialog">
        <DialogHeader>
          <DialogTitle>{live ? "Your website is live" : "Publish your website"}</DialogTitle>
          <DialogDescription>{live ? "Anyone with the link can view it — no login needed." : "Choose your web address. Visitors won't need an account."}</DialogDescription>
        </DialogHeader>
        {dirty && <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900" data-testid="publish-unsaved-warning">You have unsaved changes. Save them first so visitors see the latest version.</p>}

        <div className="space-y-1.5">
          <Label htmlFor="slug">Web address</Label>
          <div className="flex items-center overflow-hidden rounded-md border focus-within:ring-2 focus-within:ring-ring/50">
            <span className="bg-slate-50 px-3 py-2 font-mono text-xs text-muted-foreground">/s/</span>
            <Input id="slug" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-{2,}/g, "-").slice(0, 50))} className="border-0 font-mono shadow-none focus-visible:ring-0" data-testid="publish-slug-input" />
          </div>
          <p className="h-4 text-xs" data-testid="publish-slug-status">
            {check.isFetching ? <span className="text-muted-foreground">Checking…</span>
              : ok ? <span className="text-green-700"><Check className="mr-1 inline size-3" />Available</span>
              : check.data ? <span className="text-red-700"><X className="mr-1 inline size-3" />{check.data.reason}</span> : null}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(!live || slugChanged) && (
            <Button onClick={() => publish.mutate()} disabled={!ok || publish.isPending} className="bg-brand text-white hover:bg-brand/90" data-testid="publish-confirm-button">
              {publish.isPending && <Loader2 className="size-4 animate-spin" />} {live ? "Change address" : "Publish now"}
            </Button>
          )}
          {live && (
            <Button variant="outline" onClick={() => unpublish.mutate()} disabled={unpublish.isPending} data-testid="publish-unpublish-button">
              {unpublish.isPending && <Loader2 className="size-4 animate-spin" />} Unpublish
            </Button>
          )}
        </div>

        {live && website.slug && (
          <div className="grid gap-4 rounded-xl border bg-slate-50 p-4 sm:grid-cols-[auto_1fr]" data-testid="publish-live-panel">
            <div ref={qrRef} className="rounded-lg bg-white p-2" data-testid="publish-qr-code">
              <QRCodeCanvas value={url} size={132} marginSize={1} />
            </div>
            <div className="min-w-0 space-y-2">
              <a href={url} target="_blank" rel="noreferrer" className="block truncate font-mono text-sm text-brand hover:underline" data-testid="publish-public-url">{url}</a>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => navigator.clipboard.writeText(url).then(() => toast.success("Link copied"))} data-testid="publish-copy-link-button"><Copy className="size-3.5" /> Copy link</Button>
                <a href={url} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1 rounded-md border bg-white px-3 text-sm" data-testid="publish-open-link"><ExternalLink className="size-3.5" /> Open</a>
                <Button size="sm" variant="outline" onClick={downloadQr} data-testid="publish-download-qr-button"><Download className="size-3.5" /> QR code</Button>
                <a href={`https://wa.me/?text=${encodeURIComponent(`Visit ${website.business.name} online: ${url}`)}`} target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1 rounded-md bg-[#25D366] px-3 text-sm font-medium text-[#063B1C]" data-testid="publish-share-whatsapp"><MessageCircle className="size-3.5" /> Share</a>
              </div>
              <p className="text-xs text-muted-foreground">Print the QR code and display it at your shop counter.</p>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

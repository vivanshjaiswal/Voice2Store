import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { ImagePlus, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiPut, apiUpload } from "@/lib/api";
import { errorMessage } from "@/lib/format";
import type { BuilderSession, ProductDraft, UploadOut } from "@/types";

type ProductRow = { name: string; price: string; unit: string; category: string; description: string; image_url: string | null };
const blankRow = (): ProductRow => ({ name: "", price: "", unit: "", category: "", description: "", image_url: null });
const fromDraft = (product: ProductDraft): ProductRow => ({
  name: product.name ?? "", price: product.price == null ? "" : String(product.price), unit: product.unit ?? "",
  category: product.category ?? "", description: product.description ?? "", image_url: product.image_url ?? null,
});

export function BuilderProductsForm({ sessionId, products, onSaved }: {
  sessionId: string; products: ProductDraft[]; onSaved: (session: BuilderSession) => void;
}) {
  const [rows, setRows] = useState<ProductRow[]>(() => products.length ? products.map(fromDraft) : [blankRow()]);
  const [saving, setSaving] = useState(false);
  const [uploadingRows, setUploadingRows] = useState<Set<number>>(() => new Set());
  const busy = saving || uploadingRows.size > 0;
  const count = rows.length;
  const canAdd = count < 30 && !busy;
  const descriptions = "Enter a product name, its own price and unit (such as ₹60 per litre), category, and a short description. You can attach a photo to each row.";

  function resize(value: string) {
    const nextCount = Math.max(1, Math.min(30, Number.parseInt(value, 10) || 1));
    setRows((current) => current.length === nextCount ? current : current.length > nextCount
      ? current.slice(0, nextCount)
      : [...current, ...Array.from({ length: nextCount - current.length }, blankRow)]);
  }

  function change(index: number, patch: Partial<ProductRow>) {
    setRows((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, ...patch } : row));
  }

  async function uploadPhoto(index: number, file?: File) {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Choose a JPG, PNG, or WebP photo."); return;
    }
    if (file.size > 5 * 1024 * 1024) { toast.error("Photo must be smaller than 5 MB."); return; }
    setUploadingRows((old) => new Set(old).add(index));
    try {
      const form = new FormData();
      form.append("file", file);
      const result = await apiUpload<UploadOut>("/uploads/image", form);
      change(index, { image_url: result.url });
      toast.success("Product photo uploaded");
    } catch (error) {
      toast.error(errorMessage(error, "Photo upload failed"));
    } finally {
      setUploadingRows((old) => { const next = new Set(old); next.delete(index); return next; });
    }
  }

  function choosePhoto(index: number, event: ChangeEvent<HTMLInputElement>) {
    void uploadPhoto(index, event.currentTarget.files?.[0]);
    event.currentTarget.value = "";
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const invalid = rows.find((row) => !row.name.trim() || !(Number(row.price) > 0) || !row.unit.trim() || !row.category.trim() || !row.description.trim());
    if (invalid) { toast.error("Complete each product name, price, unit, category, and description."); return; }
    setSaving(true);
    try {
      const result = await apiPut<BuilderSession>(`/builder/sessions/${encodeURIComponent(sessionId)}/products`, {
        products: rows.map((row) => ({ name: row.name.trim(), price: Number(row.price), unit: row.unit.trim(),
          category: row.category.trim(), description: row.description.trim(), image_url: row.image_url })),
      });
      onSaved(result);
      toast.success("Product list saved");
    } catch (error) {
      toast.error(errorMessage(error, "Could not save products"));
    } finally {
      setSaving(false);
    }
  }

  return <form onSubmit={(event) => void submit(event)} className="space-y-4" data-testid="builder-products-form">
    <div className="rounded-xl border border-slate-600 bg-slate-800/80 p-4">
      <label htmlFor="builder-product-count" className="text-sm font-semibold text-white">How many items should we list first?</label>
      <p className="mt-1 text-xs text-slate-300">Choose a count, then fill in one row for each item. You can add more later.</p>
      <div className="mt-3 flex items-center gap-3">
        <Input id="builder-product-count" type="number" min={1} max={30} value={count} disabled={busy}
          onChange={(event) => resize(event.target.value)} className="w-24 border-slate-600 bg-slate-900 text-white" data-testid="builder-product-count" />
        <span className="text-sm text-slate-300">{count} product{count === 1 ? "" : "s"}</span>
        <Button type="button" variant="outline" size="sm" disabled={!canAdd} className="ml-auto" onClick={() => resize(String(count + 1))}>
          <Plus className="size-4" /> Add item
        </Button>
      </div>
    </div>

    <p className="text-xs leading-relaxed text-slate-300">{descriptions}</p>
    <div className="max-h-[46vh] space-y-4 overflow-y-auto pr-1">
      {rows.map((row, index) => <fieldset key={index} disabled={busy} className="grid gap-3 rounded-xl border border-slate-600 bg-slate-800/70 p-4 sm:grid-cols-2" data-testid={`builder-product-row-${index}`}>
        <legend className="px-1 text-sm font-semibold text-slate-100">Item {index + 1}</legend>
        <label className="space-y-1 text-xs font-medium text-slate-200 sm:col-span-2">Product name
          <Input required maxLength={100} value={row.name} onChange={(event) => change(index, { name: event.target.value })}
            placeholder="e.g. Toned milk" className="mt-1 border-slate-600 bg-slate-900 text-white" />
        </label>
        <label className="space-y-1 text-xs font-medium text-slate-200">Price
          <Input required type="number" min="0.01" step="0.01" value={row.price} onChange={(event) => change(index, { price: event.target.value })}
            placeholder="e.g. 60" className="mt-1 border-slate-600 bg-slate-900 text-white" />
        </label>
        <label className="space-y-1 text-xs font-medium text-slate-200">Selling unit
          <Input required maxLength={30} value={row.unit} onChange={(event) => change(index, { unit: event.target.value })}
            placeholder="litre, kg, piece" className="mt-1 border-slate-600 bg-slate-900 text-white" />
        </label>
        <label className="space-y-1 text-xs font-medium text-slate-200 sm:col-span-2">Category
          <Input required maxLength={50} value={row.category} onChange={(event) => change(index, { category: event.target.value })}
            placeholder="e.g. Dairy" className="mt-1 border-slate-600 bg-slate-900 text-white" />
        </label>
        <label className="space-y-1 text-xs font-medium text-slate-200 sm:col-span-2">Description
          <Textarea required maxLength={400} value={row.description} onChange={(event) => change(index, { description: event.target.value })}
            placeholder="Describe this item briefly" rows={2} className="mt-1 border-slate-600 bg-slate-900 text-white" />
        </label>
        <div className="flex items-center gap-3 sm:col-span-2">
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-500 px-3 py-2 text-xs font-medium text-slate-100 hover:border-sky-400">
            {uploadingRows.has(index) ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}
            {row.image_url ? "Change photo" : "Add photo (optional)"}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy}
              onChange={(event) => choosePhoto(index, event)} aria-label={`Upload photo for item ${index + 1}`} />
          </label>
          {row.image_url && <img src={row.image_url} alt={`${row.name || `Item ${index + 1}`} preview`} className="size-12 rounded-lg object-cover" />}
          {count > 1 && <Button type="button" variant="ghost" size="sm" disabled={busy} className="ml-auto text-red-300 hover:text-red-200"
            onClick={() => setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))} aria-label={`Remove item ${index + 1}`}>
            <Trash2 className="size-4" /> Remove
          </Button>}
        </div>
      </fieldset>)}
    </div>

    <Button type="submit" disabled={busy} className="w-full bg-white font-semibold text-slate-900 hover:bg-slate-200" data-testid="builder-save-products">
      {saving && <Loader2 className="size-4 animate-spin" />} Save products & continue
    </Button>
    <p className="text-center text-[11px] text-slate-400">Photo upload is optional here. You can add missing product photos in the editor before publishing.</p>
  </form>;
}

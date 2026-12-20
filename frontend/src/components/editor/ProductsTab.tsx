
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import { ApiError, apiDelete, apiPatch, apiPost } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";
import { errorMessage, inr, priceWithUnit } from "@/lib/format";
import type { Product, ProductInput, UploadOut, Website } from "@/types";
import { Field, Group, RegenerateButton } from "./common";
import type { Updater } from "./common";

const EMPTY: ProductInput = {
  name: "",
  description: null,
  price: null,
  unit: null,
  category: null,
  image_url: null,
  available: true,
  display_order: 0,
};

async function uploadImage(file: File): Promise<UploadOut> {
  const fd = new FormData();
  fd.append("file", file);

  const res = await fetch(
    "https://voice2store-api.onrender.com/api/uploads/image",
    {
      method: "POST",
      body: fd,
      credentials: "include",
    }
  );

  if (!res.ok) {
    throw new ApiError(
      res.status,
      await res.json().catch(() => null)
    );
  }

  return res.json();
}

function ProductDialog({
  websiteId,
  product,
  nextOrder,
  onClose,
}: {
  websiteId: string;
  product: Product | null;
  nextOrder: number;
  onClose: () => void;
}) {
  const [form, setForm] = useState<ProductInput>(() =>
    product
      ? { ...product, unit: product.unit ?? null }
      : { ...EMPTY, display_order: nextOrder }
  );

  const [priceText, setPriceText] = useState(
    product?.price != null ? String(product.price) : ""
  );

  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const set = (p: Partial<ProductInput>) =>
    setForm((f) => ({ ...f, ...p }));

  const upload = useMutation({
    mutationFn: uploadImage,
    onSuccess: (u) => {
      set({ image_url: u.url });
      toast.success("Image uploaded");
    },
    onError: (e) =>
      toast.error(errorMessage(e, "Image upload failed")),
  });

  const save = useMutation({
    mutationFn: (body: ProductInput) =>
      product
        ? apiPatch<Product>(`/products/${product.id}`, body)
        : apiPost<Product>(
            `/websites/${websiteId}/products`,
            body
          ),

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["products", websiteId],
      });

      queryClient.invalidateQueries({
        queryKey: ["completeness", websiteId],
      });

      toast.success(
        product ? "Product updated" : "Product added"
      );

      onClose();
    },

    onError: (e) => toast.error(errorMessage(e)),
  });

  const onFile = (f: File | undefined) => {
    if (!f) return;

    if (
      !["image/jpeg", "image/png", "image/webp"].includes(f.type)
    ) {
      return toast.error(
        "Please choose a JPG, PNG or WebP image."
      );
    }

    if (f.size > 5 * 1024 * 1024) {
      return toast.error("Image must be smaller than 5 MB.");
    }

    upload.mutate(f);
  };

  function choosePhoto(event: FormEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    onFile(input.files?.[0]);
    input.value = "";
  }

  const submit = (e: FormEvent) => {
    e.preventDefault();

    if (upload.isPending || save.isPending) return;

    if (!form.name.trim()) {
      return toast.error("Product name is required");
    }

    const price =
      priceText.trim() === ""
        ? null
        : Number(priceText.replace(/,/g, ""));

    if (price !== null && (Number.isNaN(price) || price < 0)) {
      return toast.error("Price must be a positive number");
    }

    save.mutate({
      ...form,
      name: form.name.trim(),
      price,
      unit: form.unit?.trim() || null,
    });
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"
        data-testid="product-dialog"
      >
        <DialogHeader>
          <DialogTitle>
            {product ? "Edit product" : "Add product"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <fieldset
            disabled={upload.isPending || save.isPending}
            className="flex min-w-0 items-center gap-3 rounded-xl border bg-accent/40 p-3"
          >
            <legend className="px-1 text-sm font-semibold">
              Product photo
            </legend>

            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-dashed bg-white text-brand hover:border-brand sm:size-28"
              aria-label="Choose product photo"
            >
              {upload.isPending ? (
                <Loader2 className="size-5 animate-spin" />
              ) : form.image_url ? (
                <img
                  src={form.image_url}
                  alt="Product preview"
                  className="size-full object-contain"
                />
              ) : (
                <ImagePlus className="size-7" />
              )}
            </button>

            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => fileRef.current?.click()}
                  data-testid="product-image-upload-button"
                >
                  {upload.isPending
                    ? "Uploading..."
                    : form.image_url
                    ? "Replace photo"
                    : "Add photo"}
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="hidden pointer-coarse:inline-flex"
                  onClick={() => cameraRef.current?.click()}
                >
                  Take photo
                </Button>
              </div>

              <p className="text-xs text-muted-foreground">
                JPG, PNG or WebP up to 5 MB
              </p>

              {form.image_url && (
                <button
                  type="button"
                  className="text-sm text-red-700 hover:underline"
                  onClick={() => set({ image_url: null })}
                  data-testid="product-image-remove-button"
                >
                  Remove photo
                </button>
              )}
            </div>

            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={choosePhoto}
              data-testid="product-image-file-input"
            />

            <input
              ref={cameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={choosePhoto}
            />
          </fieldset>

          <div className="space-y-3">
            <Field label="Name" htmlFor="p-name">
              <Input
                id="p-name"
                value={form.name}
                onChange={(e) => set({ name: e.target.value })}
                maxLength={100}
                data-testid="product-name-input"
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Price (₹)" htmlFor="p-price">
                <Input
                  id="p-price"
                  inputMode="decimal"
                  placeholder="e.g. 60"
                  value={priceText}
                  onChange={(e) => setPriceText(e.target.value)}
                  data-testid="product-price-input"
                />
              </Field>

              <Field label="Category" htmlFor="p-cat">
                <Input
                  id="p-cat"
                  value={form.category ?? ""}
                  onChange={(e) =>
                    set({ category: e.target.value || null })
                  }
                  maxLength={50}
                  data-testid="product-category-input"
                />
              </Field>
            </div>

            <Field label="Sold by / unit" htmlFor="p-unit">
              <Input
                id="p-unit"
                value={form.unit ?? ""}
                onChange={(e) =>
                  set({ unit: e.target.value || null })
                }
                maxLength={30}
                placeholder="litre, kg, 500 g, piece"
                data-testid="product-unit-input"
              />
              <span className="mt-1 block text-xs text-muted-foreground">
                Customers see the price per unit, for example ₹60 / litre.
              </span>
            </Field>
          </div>

          <Field label="Description" htmlFor="p-desc">
            <Textarea
              id="p-desc"
              rows={2}
              maxLength={400}
              value={form.description ?? ""}
              onChange={(e) =>
                set({ description: e.target.value || null })
              }
              data-testid="product-description-input"
            />
          </Field>

          <label className="flex items-center gap-3 text-sm">
            <Switch
              checked={form.available}
              onCheckedChange={(v: boolean) =>
                set({ available: v })
              }
              data-testid="product-available-toggle"
            />
            Available (in stock)
          </label>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              data-testid="product-cancel-button"
            >
              Cancel
            </Button>

            <Button
              type="submit"
              disabled={save.isPending || upload.isPending}
              data-testid="product-save-button"
            >
              {save.isPending && (
                <Loader2 className="size-4 animate-spin" />
              )}
              Save product
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ProductsTab({
  website,
  products,
  update,
}: {
  website: Website;
  products: Product[];
  update: Updater;
}) {
  const [editing, setEditing] = useState<Product | null | "new">(null);

  const inv = () => {
    queryClient.invalidateQueries({
      queryKey: ["products", website.id],
    });

    queryClient.invalidateQueries({
      queryKey: ["completeness", website.id],
    });
  };

  const patch = useMutation({
    mutationFn: ({
      id,
      body,
    }: {
      id: string;
      body: Partial<ProductInput>;
    }) => apiPatch<Product>(`/products/${id}`, body),

    onSuccess: inv,
    onError: (e) => toast.error(errorMessage(e)),
  });

  const del = useMutation({
    mutationFn: (id: string) => apiDelete<void>(`/products/${id}`),

    onSuccess: () => {
      inv();
      toast.success("Product deleted");
    },

    onError: (e) => toast.error(errorMessage(e)),
  });

  const swap = async (i: number, j: number) => {
    const a = products[i];
    const b = products[j];

    await Promise.all([
      apiPatch(`/products/${a.id}`, { display_order: j }),
      apiPatch(`/products/${b.id}`, { display_order: i }),
    ]).catch((e) => toast.error(errorMessage(e)));

    inv();
  };

  const normalizeAndSwap = async (i: number, j: number) => {
    if (products.some((p, k) => p.display_order !== k)) {
      await Promise.all(
        products.map((p, k) =>
          apiPatch(`/products/${p.id}`, { display_order: k })
        )
      );
    }

    await swap(i, j);
  };

  return (
    <div className="space-y-4">
      <Group
        title={`Products (${products.length})`}
        action={
          <div className="flex gap-2">
            {products.length > 0 && (
              <RegenerateButton
                websiteId={website.id}
                section="products"
                update={update}
                onDone={inv}
                label="Rewrite descriptions"
              />
            )}

            <Button
              size="xs"
              onClick={() => setEditing("new")}
              data-testid="products-add-button"
            >
              <Plus className="size-3" /> Add product
            </Button>
          </div>
        }
      >
        <p className="text-xs text-muted-foreground">
          Product changes are saved instantly and appear in the preview right away.
        </p>

        {products.length === 0 ? (
          <div
            className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground"
            data-testid="products-empty-state"
          >
            No products yet. Add your best sellers so customers know what you stock.
          </div>
        ) : (
          <ul className="divide-y rounded-lg border">
            {products.map((p, i) => (
              <li
                key={p.id}
                className="flex items-center gap-3 p-2.5"
                data-testid={`products-row-${p.id}`}
              >
                {p.image_url ? (
                  <img
                    src={p.image_url}
                    alt=""
                    className="size-10 rounded-md object-cover"
                  />
                ) : (
                  <span className="grid size-10 place-items-center rounded-md bg-slate-100 text-sm font-semibold text-slate-500">
                    {p.name[0]}
                  </span>
                )}

                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {p.name}
                  </p>

                  <p className="truncate text-xs text-muted-foreground">
                    {[
                      priceWithUnit(p.price, p.unit) ?? "No price",
                      p.category,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>

                <Switch
                  checked={p.available}
                  aria-label={`${p.name} available`}
                  onCheckedChange={(v: boolean) =>
                    patch.mutate({
                      id: p.id,
                      body: { available: v },
                    })
                  }
                  data-testid={`products-row-${p.id}-available`}
                />

                <div className="flex">
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    disabled={i === 0}
                    onClick={() => normalizeAndSwap(i, i - 1)}
                    aria-label="Move up"
                    data-testid={`products-row-${p.id}-up`}
                  >
                    <ArrowUp className="size-3.5" />
                  </Button>

                  <Button
                    size="icon-xs"
                    variant="ghost"
                    disabled={i === products.length - 1}
                    onClick={() => normalizeAndSwap(i, i + 1)}
                    aria-label="Move down"
                    data-testid={`products-row-${p.id}-down`}
                  >
                    <ArrowDown className="size-3.5" />
                  </Button>

                  <Button
                    size="icon-xs"
                    variant="ghost"
                    onClick={() => setEditing(p)}
                    aria-label={`Edit ${p.name}`}
                    data-testid={`products-row-${p.id}-edit`}
                  >
                    <Pencil className="size-3.5" />
                  </Button>

                  <Button
                    size="icon-xs"
                    variant="ghost"
                    onClick={() => {
                      if (window.confirm(`Delete "${p.name}"?`)) {
                        del.mutate(p.id);
                      }
                    }}
                    aria-label={`Delete ${p.name}`}
                    data-testid={`products-row-${p.id}-delete`}
                  >
                    <Trash2 className="size-3.5 text-red-600" />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Group>

      {editing && (
        <ProductDialog
          websiteId={website.id}
          product={editing === "new" ? null : editing}
          nextOrder={products.length}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

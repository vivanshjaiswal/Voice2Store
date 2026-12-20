import { useState } from "react";
import type { Product } from "@/types";
import { cn } from "@/lib/utils";

export function ProductImage({ product, className, placeholderClass }: {
  product: Product; className?: string; placeholderClass?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!product.image_url || failed) {
    return (
      <div className={cn("flex items-center justify-center select-none", className, placeholderClass)} aria-hidden>
        <span className="text-3xl font-semibold opacity-60">{product.name.charAt(0).toUpperCase()}</span>
      </div>
    );
  }
  return (
    <img
      src={product.image_url}
      alt={product.name}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn("object-cover", className)}
    />
  );
}

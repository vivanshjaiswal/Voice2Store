import type { StoreData } from "@/types";
import BakeryTemplate from "./BakeryTemplate";
import ClothingTemplate from "./ClothingTemplate";
import ElectronicsTemplate from "./ElectronicsTemplate";
import GroceryTemplate from "./GroceryTemplate";
import { StoreCartProvider, type StorefrontView } from "./shared";
import { storefrontTemplate } from "./theme";

/**
 * The single storefront renderer: used by the public /s/:slug page, the editor preview and the landing examples.
 * Pass `checkoutPath` (public page only) to enable the saved cart and the checkout page; without it the
 * cart stays in memory and checks out straight to WhatsApp, exactly as in previews and demos.
 */
export default function Storefront({ data, checkoutPath, view = "home" }: { data: StoreData; checkoutPath?: string; view?: StorefrontView }) {
  const template = storefrontTemplate(data.website);
  return <StoreCartProvider key={data.website.id} websiteId={data.website.id} products={data.products} persist={!!checkoutPath} checkoutPath={checkoutPath}>
    {template === "electronics" ? <ElectronicsTemplate data={data} view={view} />
      : template === "clothing" ? <ClothingTemplate data={data} view={view} />
        : template === "bakery" ? <BakeryTemplate data={data} view={view} />
          : <GroceryTemplate data={data} view={view} />}
  </StoreCartProvider>;
}

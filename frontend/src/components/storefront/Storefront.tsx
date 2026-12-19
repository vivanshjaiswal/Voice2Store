import type { StoreData } from "@/types";
import BakeryTemplate from "./BakeryTemplate";
import ClothingTemplate from "./ClothingTemplate";
import ElectronicsTemplate from "./ElectronicsTemplate";
import GroceryTemplate from "./GroceryTemplate";
import { StoreCartProvider } from "./shared";

/** The single storefront renderer: used by the public /s/:slug page, the editor preview and the landing examples. */
export default function Storefront({ data }: { data: StoreData }) {
  return <StoreCartProvider>
    {data.website.template === "electronics" ? <ElectronicsTemplate data={data} />
      : data.website.template === "clothing" ? <ClothingTemplate data={data} />
        : data.website.template === "bakery" ? <BakeryTemplate data={data} />
          : <GroceryTemplate data={data} />}
  </StoreCartProvider>;
}

import type { Product, PublicWebsite, StoreData, TemplateName } from "@/types";

// Clearly-labelled EXAMPLE data for the landing page showcase. Never shown as a real customer.
const sections = (offers = false): PublicWebsite["sections"] =>
  (["hero", "offers", "products", "about", "hours", "location", "contact"] as const).map((t) => ({ type: t, visible: t !== "offers" || offers }));

function site(id: string, template: TemplateName, name: string, category: string, extra: Partial<PublicWebsite>): PublicWebsite {
  return {
    id, slug: null, template, sections: sections(),
    business: { name, category, description: null, phone: "9000000000", whatsapp: "9000000000", email: null,
      address: { line: "Example Road", city: "Your City", state: null, pincode: null }, language: "en" },
    hours: { open: "09:00", close: "21:00", holidays: ["sunday"] },
    content: { hero_heading: name, tagline: "", about: "", contact_text: "", cta_label: "Chat on WhatsApp", offer_text: "" },
    theme: { primary_color: "#2563EB", accent_color: "#EA580C" },
    seo: { title: name, description: "" },
    updated_at: new Date(0).toISOString(),
    ...extra,
  };
}

const prod = (website_id: string, i: number, name: string, price: number | null, category: string, image_url: string | null = null, available = true): Product => ({
  id: `${website_id}-p${i}`, website_id, name, description: null, price, unit: null, category, image_url, available, display_order: i,
});

const IMG = {
  phone: "https://images.unsplash.com/photo-1511707171634-5f897ff02560?w=600&q=70",
  watch: "https://images.unsplash.com/photo-1546868871-7041f2a55e12?w=600&q=70",
  bread: "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=600&q=70",
  croissant: "https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=600&q=70",
};

export const SAMPLE_SCRIPTS: { id: TemplateName; label: string; lang: string; text: string }[] = [
  { id: "electronics", label: "Electronics shop", lang: "Hinglish", text: "Hello, meri shop ka naam Sharma Electronics hai. Main mobiles, laptops aur mobile accessories sell karta hoon. Meri shop subah 10 baje khulti hai aur raat 9 baje band hoti hai." },
  { id: "grocery", label: "Kirana store", lang: "Hinglish", text: "Hamari kirana dukaan ka naam Gupta General Store hai. Atta, chawal, dal, masale aur daily ki cheezein milti hain. Sunday ko half day rehta hai." },
  { id: "clothing", label: "Boutique", lang: "English", text: "My boutique is called Sunehri Threads. We sell handloom sarees, cotton kurtas and dupattas. We're open 11 am to 8 pm, closed on Tuesdays." },
  { id: "bakery", label: "Bakery", lang: "Hinglish", text: "Meri bakery hai, naam Sweet Corner. Cakes, pastries aur cookies banate hain. Eggless cakes bhi milte hain." },
];

export const SAMPLES: Record<TemplateName, StoreData> = {
  electronics: {
    website: site("ex-el", "electronics", "Sharma Electronics", "electronics", {
      content: { hero_heading: "Phones, laptops & accessories, sorted.", tagline: "Your neighbourhood tech counter for genuine gadgets and honest advice.", about: "A family-run electronics shop helping customers pick the right device.", contact_text: "Ask us about stock and prices on WhatsApp.", cta_label: "Chat on WhatsApp", offer_text: "" },
      theme: { primary_color: "#0369A1", accent_color: "#38BDF8" },
    }),
    products: [prod("ex-el", 0, "Smartphone 5G", 14999, "Mobiles", IMG.phone), prod("ex-el", 1, "Smart watch", 2499, "Wearables", IMG.watch), prod("ex-el", 2, "Fast charger 33W", 799, "Accessories"), prod("ex-el", 3, "Bluetooth earbuds", 1299, "Accessories", null, false)],
  },
  grocery: {
    website: site("ex-gr", "grocery", "Gupta General Store", "grocery", {
      content: { hero_heading: "Ghar ka saaman, ghar ke paas", tagline: "Atta, dal, masale aur roz ki zaroorat ki cheezein.", about: "A neighbourhood kirana store for daily essentials.", contact_text: "WhatsApp your list and pick it up on the way home.", cta_label: "Send my list", offer_text: "" },
      theme: { primary_color: "#15803D", accent_color: "#C2410C" },
    }),
    products: [prod("ex-gr", 0, "Chakki atta 5 kg", 265, "Atta & Rice"), prod("ex-gr", 1, "Basmati rice 1 kg", 120, "Atta & Rice"), prod("ex-gr", 2, "Toor dal 1 kg", 160, "Dal"), prod("ex-gr", 3, "Garam masala 100 g", 70, "Masale")],
  },
  clothing: {
    website: site("ex-cl", "clothing", "Sunehri Threads", "clothing", {
      content: { hero_heading: "Handloom, made to be worn", tagline: "Sarees, kurtas and dupattas chosen piece by piece.", about: "A small boutique bringing handloom textiles to everyday wardrobes.", contact_text: "Send us a message to see more colours.", cta_label: "Enquire on WhatsApp", offer_text: "" },
      theme: { primary_color: "#78350F", accent_color: "#1C1917" },
    }),
    products: [prod("ex-cl", 0, "Cotton handloom saree", 2450, "Sarees"), prod("ex-cl", 1, "Block-print kurta", 1150, "Kurtas"), prod("ex-cl", 2, "Silk dupatta", 890, "Dupattas")],
  },
  bakery: {
    website: site("ex-bk", "bakery", "Sweet Corner", "bakery", {
      content: { hero_heading: "Baked fresh, every morning", tagline: "Cakes, pastries and cookies — eggless options available.", about: "A small bakery baking in small batches every day.", contact_text: "Order birthday cakes a day in advance on WhatsApp.", cta_label: "Order on WhatsApp", offer_text: "" },
      theme: { primary_color: "#A34716", accent_color: "#9A3412" },
    }),
    products: [prod("ex-bk", 0, "Butter croissant", 60, "Pastries", IMG.croissant), prod("ex-bk", 1, "Whole wheat bread", 55, "Breads", IMG.bread), prod("ex-bk", 2, "Chocolate truffle cake (500 g)", 450, "Cakes"), prod("ex-bk", 3, "Atta cookies (200 g)", 90, "Cookies")],
  },
};

// Hand-written mirrors of backend/models/schemas.py — keep in sync with the Pydantic models.

export type TemplateName = "electronics" | "grocery" | "clothing" | "bakery";
export type SectionType = "hero" | "about" | "offers" | "products" | "hours" | "location" | "contact";
export type Language = "en" | "hi" | "hinglish";
export type AiMode = "live" | "mock";

export interface User {
  id: string;
  name: string;
  email: string;
  created_at: string;
}

export interface Customer {
  id: string;
  store_id: string;
  store_name: string;
  name: string;
  email: string;
  mobile: string | null;
  created_at: string;
}

export interface CustomerSessionOut {
  customer: Customer | null;
  store_id: string;
  store_name: string;
}

export interface SessionOut {
  user: User | null;
}

export interface Address {
  line: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
}

export interface Business {
  name: string;
  category: string;
  description: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  address: Address;
  language: Language;
  store_open?: boolean;
}

export interface Hours {
  open: string | null;
  close: string | null;
  holidays: string[];
}

export interface Content {
  hero_heading: string;
  tagline: string;
  about: string;
  contact_text: string;
  cta_label: string;
  offer_text: string;
}

export interface Theme {
  primary_color: string;
  accent_color: string;
}

export interface Section {
  type: SectionType;
  visible: boolean;
}

export interface Seo {
  title: string;
  description: string;
}

export interface Website {
  id: string;
  owner_id: string;
  schema_version: number;
  slug: string | null;
  status: "draft" | "published";
  template: TemplateName;
  business: Business;
  hours: Hours;
  content: Content;
  theme: Theme;
  sections: Section[];
  seo: Seo;
  ai_mode: AiMode;
  created_at: string;
  updated_at: string;
  published_at: string | null;
}

export interface WebsiteSummary {
  id: string;
  name: string;
  category: string;
  template: TemplateName;
  status: "draft" | "published";
  slug: string | null;
  product_count: number;
  updated_at: string;
}

export interface SlugCheck {
  slug: string;
  available: boolean;
  reason: string | null;
}

export interface CompletenessItem {
  key: string;
  label: string;
  complete: boolean;
  tip: string;
}

export interface Completeness {
  score: number;
  items: CompletenessItem[];
}

export interface Suggestion {
  changes: Record<string, unknown>;
  message: string;
  ai_mode: AiMode;
}

export interface Product {
  id: string;
  website_id: string;
  name: string;
  description: string | null;
  price: number | null;
  unit?: string | null;
  category: string | null;
  image_url: string | null;
  available: boolean;
  display_order: number;
}

export interface ProductInput {
  name: string;
  description: string | null;
  price: number | null;
  unit: string | null;
  category: string | null;
  image_url: string | null;
  available: boolean;
  display_order: number;
}

export type SellerOrderStatus = "new" | "accepted" | "processing" | "ready" | "shipped" | "delivered" | "rejected" | "cancelled" | "expired" | "refund_pending";
export type SellerOrderFilter = "new" | "processing" | "completed" | "cancelled";

export interface SellerOrderItem {
  product_id: string;
  name: string;
  unit_price_paise: number;
  quantity: number;
  line_total_paise: number;
  unit: string | null;
  image_url?: string | null;
}

export interface SellerOrder {
  order_id: string;
  website_id: string;
  store_name: string;
  customer: { full_name: string; mobile: string; address: string; landmark: string; email?: string | null };
  items: SellerOrderItem[];
  subtotal: number;
  shipping: number;
  total: number;
  currency: string;
  payment_method: "online" | "cod";
  payment_status: "pending" | "paid" | "failed";
  checkout_status: string;
  seller_status: SellerOrderStatus;
  created_at: string;
  updated_at: string | null;
  response_deadline?: string | null;
}

export interface SellerOrderSummary {
  total_orders: number;
  new_orders: number;
  pending_orders: number;
  completed_orders: number;
  cancelled_orders: number;
  total_sales_paise: number;
  today_sales_paise: number;
  unread_orders: number;
}

export interface SellerOrderPage {
  orders: SellerOrder[];
  total_matching: number;
  offset: number;
  limit: number;
  has_more: boolean;
  summary: SellerOrderSummary;
}

export interface UploadOut {
  url: string;
  content_type: string;
  size: number;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  source: "voice" | "text" | null;
  at: string;
}

export interface ProductDraft {
  name: string;
  price: number | null;
  unit: string | null;
  category: string | null;
  description: string | null;
  image_url: string | null;
}

export interface CustomerOrder {
  order_id: string;
  website_id: string;
  store_name: string;
  store_slug: string | null;
  created_at: string;
  customer: { full_name: string; mobile: string; address: string; landmark: string; email?: string | null };
  items: SellerOrderItem[];
  subtotal: number;
  shipping: number;
  total: number;
  currency: string;
  payment_method: "online" | "cod";
  payment_status: string;
  status: string;
  seller_status: SellerOrderStatus;
  response_deadline: string | null;
}

export interface CollectedInfo {
  name: string | null;
  category: string | null;
  description: string | null;
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  hours_open: string | null;
  hours_close: string | null;
  holidays: string[];
  products: ProductDraft[];
  show_prices: boolean | null;
  language: Language;
  theme_preference: string | null;
}

export interface FieldStatus {
  key: string;
  label: string;
  required: boolean;
  complete: boolean;
  skipped: boolean;
  why: string;
}

export interface BuilderSession {
  id: string;
  status: "interviewing" | "ready" | "generated";
  messages: ChatMessage[];
  collected: CollectedInfo;
  fields: FieldStatus[];
  current_field: string | null;
  website_id: string | null;
  ai_mode: AiMode;
  ai_notice: string | null;
}

export interface Health {
  status: string;
  ai_mode: AiMode;
  storage: boolean;
}

/** Public storefront payload: GET /api/public/sites/:slug (no owner/private fields). */
export type PublicWebsite = Pick<
  Website,
  "id" | "slug" | "template" | "business" | "hours" | "content" | "theme" | "sections" | "seo" | "updated_at"
>;

export interface StoreData {
  website: PublicWebsite;
  products: Product[];
}

export interface PublicStoreSummary {
  id: string;
  slug: string;
  template: TemplateName;
  name: string;
  category: string;
  description: string | null;
  updated_at: string | null;
}

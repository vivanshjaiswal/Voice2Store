"""Pydantic v2 models for Voice2Store. Every model here has a hand-written TS twin in frontend/src/types.ts."""

from datetime import datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, EmailStr, Field, field_validator

SCHEMA_VERSION = 1
TemplateName = Literal["electronics", "grocery", "clothing", "bakery"]
SectionType = Literal["hero", "about", "offers", "products", "hours", "location", "contact"]
SECTION_TYPES: list[str] = ["hero", "about", "offers", "products", "hours", "location", "contact"]


# ---------- Auth ----------
class PasswordInput(BaseModel):
    password: str = Field(min_length=8, max_length=128)

    @field_validator("password")
    @classmethod
    def strong(cls, v: str) -> str:
        if not any(c.isdigit() for c in v) or not any(c.isalpha() for c in v):
            raise ValueError("Password must contain at least one letter and one number")
        return v


class RegisterIn(PasswordInput):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr


class RecoveryEmail(BaseModel):
    email: EmailStr


class VerifyCode(RecoveryEmail):
    code: str = Field(pattern=r"^[0-9]{6}$")


class ResetPassword(PasswordInput):
    email: EmailStr
    token: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")

    @field_validator("password")
    @classmethod
    def bcrypt_limit(cls, value: str) -> str:
        if len(value.encode()) > 72:
            raise ValueError("Password must fit within 72 UTF-8 bytes")
        return value


class CustomerResetPassword(PasswordInput):
    token: str = Field(min_length=32, max_length=128)
    store_slug: str = Field(min_length=1, max_length=100)

    @field_validator("password")
    @classmethod
    def customer_bcrypt_limit(cls, value: str) -> str:
        if len(value.encode()) > 72:
            raise ValueError("Password must fit within 72 UTF-8 bytes")
        return value


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class CustomerLoginIn(LoginIn):
    store_slug: str = Field(min_length=1, max_length=100)


class ProfileUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=80)


class UserOut(BaseModel):
    id: str
    name: str
    email: str
    created_at: datetime


class CustomerRegisterIn(PasswordInput):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    store_slug: str = Field(min_length=1, max_length=100)

    @field_validator("password")
    @classmethod
    def customer_bcrypt_limit(cls, value: str) -> str:
        if len(value.encode()) > 72:
            raise ValueError("Password must fit within 72 UTF-8 bytes")
        return value


class CustomerProfileUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    mobile: Optional[str] = Field(default=None, pattern=r"^[6-9][0-9]{9}$")


class CustomerRecoveryEmail(RecoveryEmail):
    store_slug: str = Field(min_length=1, max_length=100)


class CustomerOut(BaseModel):
    id: str
    store_id: str
    store_name: str
    name: str
    email: str
    mobile: Optional[str] = None
    created_at: datetime


class CustomerSessionOut(BaseModel):
    customer: Optional[CustomerOut] = None
    store_id: str
    store_name: str


class SessionOut(BaseModel):
    user: Optional[UserOut] = None


# ---------- Website ----------
class Address(BaseModel):
    line: Optional[str] = Field(default=None, max_length=200)
    city: Optional[str] = Field(default=None, max_length=80)
    state: Optional[str] = Field(default=None, max_length=80)
    pincode: Optional[str] = Field(default=None, max_length=6)


class Business(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    category: str = Field(default="general", max_length=40)
    description: Optional[str] = Field(default=None, max_length=600)
    phone: Optional[str] = None
    whatsapp: Optional[str] = None
    email: Optional[EmailStr] = None
    address: Address = Field(default_factory=Address)
    language: Literal["en", "hi", "hinglish"] = "en"
    store_open: bool = True


class Hours(BaseModel):
    open: Optional[str] = None  # "HH:MM" 24h
    close: Optional[str] = None
    holidays: list[str] = Field(default_factory=list)


class Content(BaseModel):
    hero_heading: str = Field(default="", max_length=120)
    tagline: str = Field(default="", max_length=200)
    about: str = Field(default="", max_length=1200)
    contact_text: str = Field(default="", max_length=300)
    cta_label: str = Field(default="Chat on WhatsApp", max_length=40)
    offer_text: str = Field(default="", max_length=200)


class Theme(BaseModel):
    primary_color: str = "#2563EB"
    accent_color: str = "#EA580C"


class Section(BaseModel):
    type: SectionType
    visible: bool = True


class Seo(BaseModel):
    title: str = Field(default="", max_length=70)
    description: str = Field(default="", max_length=170)


class Website(BaseModel):
    id: str
    owner_id: str
    schema_version: int = SCHEMA_VERSION
    slug: Optional[str] = None
    status: Literal["draft", "published"] = "draft"
    template: TemplateName
    business: Business
    hours: Hours
    content: Content
    theme: Theme
    sections: list[Section]
    seo: Seo
    ai_mode: Literal["live", "mock"] = "live"
    created_at: datetime
    updated_at: datetime
    published_at: Optional[datetime] = None


class WebsiteUpdate(BaseModel):
    template: Optional[TemplateName] = None
    business: Optional[Business] = None
    hours: Optional[Hours] = None
    content: Optional[Content] = None
    theme: Optional[Theme] = None
    sections: Optional[list[Section]] = None
    seo: Optional[Seo] = None


class WebsiteSummary(BaseModel):
    id: str
    name: str
    category: str
    template: TemplateName
    status: Literal["draft", "published"]
    slug: Optional[str] = None
    product_count: int
    updated_at: datetime


class PublishIn(BaseModel):
    slug: str = Field(min_length=3, max_length=50)


class SlugCheck(BaseModel):
    slug: str
    available: bool
    reason: Optional[str] = None


class CompletenessItem(BaseModel):
    key: str
    label: str
    complete: bool
    tip: str


class Completeness(BaseModel):
    score: int
    items: list[CompletenessItem]


class RegenerateIn(BaseModel):
    section: Literal["hero", "about", "products", "theme", "seo", "contact"]


class AssistantIn(BaseModel):
    command: str = Field(min_length=2, max_length=300)


class Suggestion(BaseModel):
    """A set of dotted-path changes (e.g. 'theme.primary_color') the editor applies to its unsaved draft."""
    changes: dict[str, Any]
    message: str
    ai_mode: Literal["live", "mock"]


# ---------- Products ----------
class ProductIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    description: Optional[str] = Field(default=None, max_length=400)
    price: Optional[float] = Field(default=None, ge=0, le=10_000_000)
    unit: Optional[str] = Field(default=None, max_length=30)
    category: Optional[str] = Field(default=None, max_length=50)
    image_url: Optional[str] = Field(default=None, max_length=500)
    available: bool = True
    display_order: int = Field(default=0, ge=0, le=10000)


class ProductUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    description: Optional[str] = Field(default=None, max_length=400)
    price: Optional[float] = Field(default=None, ge=0, le=10_000_000)
    unit: Optional[str] = Field(default=None, max_length=30)
    category: Optional[str] = Field(default=None, max_length=50)
    image_url: Optional[str] = Field(default=None, max_length=500)
    available: Optional[bool] = None
    display_order: Optional[int] = Field(default=None, ge=0, le=10000)


class Product(BaseModel):
    id: str
    website_id: str
    name: str
    description: Optional[str] = None
    price: Optional[float] = None
    unit: Optional[str] = None
    category: Optional[str] = None
    image_url: Optional[str] = None
    available: bool = True
    display_order: int = 0


# ---------- Authenticated customer orders and payments ----------
class OrderItemIn(BaseModel):
    product_id: str = Field(min_length=1, max_length=100)
    quantity: int = Field(ge=1, le=99)


class OrderCustomerIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=80)
    mobile: str = Field(pattern=r"^[6-9][0-9]{9}$")
    address: str = Field(min_length=10, max_length=250)
    landmark: str = Field(default="", max_length=100)
    email: Optional[EmailStr] = None


class OrderCreateIn(BaseModel):
    website_id: str = Field(min_length=1, max_length=100)
    payment_method: Literal["online", "cod"]
    customer: OrderCustomerIn
    items: list[OrderItemIn] = Field(min_length=1, max_length=200)
    idempotency_key: str = Field(min_length=16, max_length=100)
    access_token: str = Field(min_length=32, max_length=200)


class RazorpayVerifyIn(BaseModel):
    order_id: str = Field(min_length=1, max_length=100)
    access_token: str = Field(min_length=32, max_length=200)
    razorpay_order_id: str = Field(min_length=1, max_length=100)
    razorpay_payment_id: str = Field(min_length=1, max_length=100)
    razorpay_signature: str = Field(min_length=64, max_length=128)


class OrderAccessIn(BaseModel):
    access_token: str = Field(min_length=32, max_length=200)


SellerOrderStatus = Literal["new", "accepted", "processing", "ready", "shipped", "delivered", "rejected", "cancelled", "expired", "refund_pending"]
SellerOrderFilter = Literal["new", "processing", "completed", "cancelled"]


class SellerOrderStatusUpdate(BaseModel):
    status: Literal["accepted", "processing", "ready", "shipped", "delivered", "rejected", "cancelled"]


class SellerOrderSummary(BaseModel):
    total_orders: int
    new_orders: int
    pending_orders: int
    completed_orders: int
    cancelled_orders: int
    total_sales_paise: int
    today_sales_paise: int
    unread_orders: int


class SellerOrderListItem(BaseModel):
    order_id: str
    website_id: str
    store_name: str
    customer: OrderCustomerIn
    items: list[dict[str, Any]]
    subtotal: int
    shipping: int
    total: int
    currency: str
    payment_method: Literal["online", "cod"]
    payment_status: Literal["pending", "paid", "failed"]
    checkout_status: str
    seller_status: SellerOrderStatus
    created_at: datetime
    updated_at: Optional[datetime] = None
    response_deadline: Optional[datetime] = None


class SellerOrderList(BaseModel):
    orders: list[SellerOrderListItem]
    total_matching: int
    offset: int
    limit: int
    has_more: bool
    summary: SellerOrderSummary


class UploadOut(BaseModel):
    url: str
    content_type: str
    size: int


# ---------- Builder (AI interview) ----------
class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str
    source: Optional[Literal["voice", "text"]] = None
    at: datetime


class ProductDraft(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    price: Optional[float] = Field(default=None, ge=0, le=10_000_000)
    unit: Optional[str] = Field(default=None, max_length=30)
    category: Optional[str] = Field(default=None, max_length=50)
    description: Optional[str] = Field(default=None, max_length=400)
    image_url: Optional[str] = Field(default=None, max_length=500)


class BuilderProductsIn(BaseModel):
    products: list[ProductDraft] = Field(min_length=1, max_length=30)


class CollectedInfo(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    description: Optional[str] = None
    phone: Optional[str] = None
    whatsapp: Optional[str] = None
    email: Optional[str] = None
    address: Optional[str] = None
    city: Optional[str] = None
    hours_open: Optional[str] = None
    hours_close: Optional[str] = None
    holidays: list[str] = Field(default_factory=list)
    products: list[ProductDraft] = Field(default_factory=list)
    show_prices: Optional[bool] = None
    language: Literal["en", "hi", "hinglish"] = "en"
    theme_preference: Optional[str] = None


class FieldStatus(BaseModel):
    key: str
    label: str
    required: bool
    complete: bool
    skipped: bool
    why: str


class BuilderSession(BaseModel):
    id: str
    status: Literal["interviewing", "ready", "generated"]
    messages: list[ChatMessage]
    collected: CollectedInfo
    fields: list[FieldStatus]
    current_field: Optional[str] = None
    website_id: Optional[str] = None
    ai_mode: Literal["live", "mock"]
    ai_notice: Optional[str] = None


class MessageIn(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    source: Literal["voice", "text"] = "text"


class HealthOut(BaseModel):
    status: str
    ai_mode: Literal["live", "mock"]
    storage: bool




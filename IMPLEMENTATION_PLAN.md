# Voice2Store architecture audit and implementation plan

## Existing architecture

- **Frontend:** React 19, TypeScript, Vite, React Router, TanStack Query and Tailwind. Electronics, grocery, clothing and bakery templates share a per-store cart provider and cart drawer.
- **Backend:** FastAPI, Pydantic v2, Motor/PyMongo and MongoDB. Seller accounts use bcrypt/JWT cookies. Images use local or Cloudinary storage. The builder uses live provider adapters with a deterministic mock fallback.
- **Stores/products:** `websites` own `products` through `website_id` and `owner_id`. The seller editor already handles rupee price, unit, image, category and description. Draft products can be incomplete.
- **Orders/payments:** A single `orders` collection and `/orders` route snapshot product name, unit, unit price in paise, quantity and total. Seller order APIs already scope orders through the authenticated seller's websites. COD and Razorpay routes already existed; customer checkout previously relied on a guest order token.
- **Deployment:** Vercel frontend and Render backend, with MongoDB and configurable SMTP/provider credentials. The frontend previously embedded a production API URL in the API and product-image upload clients.

## Implementation sequence and state

1. **Reuse existing systems:** retain seller auth, products, four templates, the `orders` collection and Razorpay routes. No duplicate order database or payment system was introduced.
2. **Add separate customer identity:** add a `customers` collection, a distinct httpOnly customer cookie/JWT type, registration/login/profile/logout, rate limits and one-time hashed reset links.
3. **Enforce identity at checkout:** require the customer cookie on order creation, order retrieval and payment create/verify. Store `customer_id` on orders and scope customer history/detail queries to that ID. Continue calculating prices from server product records.
4. **Connect customer pages:** provide customer login, registration, forgot/reset password, account, saved-cart and order pages. Public browsing stays open. Checkout returns to its store after login without clearing the per-store cart.
5. **Harden product/store publishing:** permit incomplete seller drafts but validate image, positive price, unit, category and owner-written description before publishing. Add owner-controlled store open/closed state and check it in both storefront and order creation.
6. **Complete order lifecycle:** retain seller order APIs, add server-owned response deadlines and expiry, validate transitions atomically, preserve payment records when a paid order expires, and refresh customer status through polling.
7. **Notify and process payments:** use existing 30-second seller/customer polling; add opt-in single alert tones and best-effort SMTP messages. Keep Razorpay online checkout disabled pending a successful test-mode browser and webhook run.
8. **Document and verify:** document required environment variables, add indexes and regression coverage, then run backend/frontend tests, TypeScript and production build. Report deployed sandbox/browser verification separately from local tests.

## Verification limits

Local unit tests mock payment-provider calls. A successful compile or unit test does not prove SMTP delivery, Razorpay sandbox capture/webhook delivery, production multi-instance behavior or the complete browser journey. Online checkout must remain gated until those deployment checks have been performed.

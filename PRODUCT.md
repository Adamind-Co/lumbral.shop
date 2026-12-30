# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary:** owners of small shops and new ventures who sell products and run their own catalog, often from a phone, without design or technical knowledge. Their job is to publish what they sell, keep prices and availability current, and receive clear orders on WhatsApp.

**Secondary:**
- The shop's customers, who open the public link in a phone browser, choose products and send an order by WhatsApp, with no app to download.
- Service businesses that take bookings and follow up with returning customers.
- Store staff, and the platform's own administrators, who turn modules on per store and assign Owner or Staff roles.

## Product Purpose

Lumbral gives a small business a professional public catalog in one link. It replaces long PDFs and loose photos sent chat by chat. It succeeds when an owner can publish and update a catalog alone, and customers send complete orders without back-and-forth questions.

## Positioning

One link to sell: the catalog stays current behind a link that is already shared, orders arrive organized in the business's own WhatsApp, and Lumbral takes no commission on sales. Appointments, customer follow-up and inventory are extras around that promise, not the headline.

## Operating Context

- Owners share the link on Instagram, WhatsApp statuses and chats.
- Orders are confirmed and closed in WhatsApp, not in an in-app checkout.
- Businesses keep using their existing WhatsApp and must not lose their chat history.
- The default time zone is Colombia (America/Bogota).

## Capabilities and Constraints

- Public store pages at `/[slug]`, drawn by interchangeable templates that must follow `luma_templates/contracts.ts` and `luma_templates/CONTEXT.md`.
- Owner dashboard under `/dashboard`: home, catalog, products, inventory, agenda, customers, follow-up, analytics, store settings, plan and support.
- Modules are enabled per store, so a screen cannot assume every module is present.
- Public booking can confirm instantly or require approval, as each business chooses.
- Data authorization is required when customers book, and must say clearly that it is not for advertising. Follow-up messages are never sent automatically: the store opens WhatsApp with the text ready.
- The interface is in Spanish. Prefer: catálogo, productos, categorías, variantes, disponible/agotado, pedidos por WhatsApp. Avoid terms left from the earlier restaurant product: mesas, comandas, cocina, meseros, carta.

## Brand Commitments

- The public name is **Lumbral**. "Luma" survives in the repository, folder names and older documents, and must not appear in customer-facing copy.
- Dashboard modules share one look. A module never introduces its own separate palette.
- Voice: close, clear and practical, in everyday Spanish for people who are not technical.

## Evidence on Hand

- Landing page copy and an interactive demo in `app/LandingClient.tsx`; the products shown there are demo data.
- Published price claim in the landing page FAQ: plans from $20.000/mes, no sales commission.
- No testimonials, customer counts or case studies were found in the repository. Do not invent them.

## Product Principles

1. Selling through one shared link comes first; other modules support it.
2. An owner can finish everyday tasks alone, from a phone.
3. WhatsApp is where the conversation and the sale happen; the product feeds it rather than replacing it.
4. Customers stay in the browser, with nothing to install.
5. Say plainly how customer data is used, and keep that promise.

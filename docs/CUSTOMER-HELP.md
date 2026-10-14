# Customer guides and support

The public header and footer link to `/guides` and `/support`. Eight guides
cover choosing rice, lot passports, ordering/payment, shipping, storage,
cooking, phone login and returns. Each guide also has its own URL,
metadata, table of contents and related guides. Public guide URLs are listed
in the sitemap.

## Editing guides

Edit the typed content in `src/modules/help/content.ts`. Keep slugs stable
when changing copy so published links keep working. Add a new article to
`GUIDE_ARTICLES` and choose related slugs from the same list; its route and
sitemap entry are generated automatically. Build and redeploy after editing.

These short guides are versioned with the site and need no database or
external CMS. Use a CMS or a database-backed editorial interface if staff
need to publish without a code deployment, schedule articles, or manage
drafts and approvals. The current admin does not have an article editor.

## Real support contacts

Set any of these optional **public business details** in the server's
`/etc/irice/irice.env` before building:

| Variable | Value |
| --- | --- |
| `SUPPORT_EMAIL` | The business email address that actually receives mail |
| `SUPPORT_PHONE` | A business telephone number; Iranian local or international format |
| `SUPPORT_WHATSAPP` | The phone number of an active business WhatsApp account |
| `SUPPORT_HOURS` | Actual response hours, quoted if they contain spaces |

The phone number supplied by the store owner, `09917540350`, and the email
address added to the storefront, `info@azdast.ir`, are the default public
contacts. Set `SUPPORT_PHONE` or `SUPPORT_EMAIL` to override each value, or
to an empty value to hide that channel. No WhatsApp channel or response
hours are assumed. The contacts module normalizes Persian/Arabic digits and creates
mail, phone and WhatsApp links only for valid values. Response hours are
displayed only if a valid contact channel exists. Rebuild with the updated environment and restart the service
to refresh the static support page; editing an environment file alone does
not change the published page.

The support page provides existing account/order links and FAQs. It does
not submit tickets, send email, or claim that a message was received. A
telephone/email/WhatsApp page needs no database. A future ticket workflow
would need authenticated requests, storage, staff handling and customer
status updates; do not add a submission form without that implementation.

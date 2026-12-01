# Project: Irice — Order Status Invoice Governance & VPS Synchronization

## Architecture
- **Framework**: Next.js (App Router, dynamic SSR)
- **Database**: PostgreSQL (managed via Drizzle ORM)
- **Data Flow**:
  - `src/modules/orders/invoice.ts`: Data retrieval (`getOrderInvoiceData`), payment resolution, and financial presentation state computation (`computeFinancialInfo`).
  - `src/app/orders/[id]/invoice/page.tsx`: Server component rendering the invoice document (document title, status badge, order metadata, customer/seller info, itemized table, payment settlement box, official digital stamp, and watermark overlay).
  - `src/modules/orders/invoice.test.ts`: Vitest test suite validating invoice computations and formatting.
  - Remote deployment pipeline: Git push to GitHub `origin/main` -> SSH to VPS `myvps` (`85.198.53.63`) -> `deploy/deploy.sh` -> systemd service `irice` restart -> Live HTTP route verification.

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Cancelled Order Document Title | "صورت‌حساب ابطال‌شده (سفارش لغو شده — فاقد اعتبار مالی)" | M1 | Survey / ORIGINAL_REQUEST |
| 2 | Cancelled Order Badge | "✕ سفارش لغو شده" with danger tone | M1 | Survey / ORIGINAL_REQUEST |
| 3 | Cancelled Order Watermark | "سفارش لغو شده" rendered across invoice document | M1 | Survey / ORIGINAL_REQUEST |
| 4 | Cancelled Order Payment Settlement | "پرداخت ناموفق / لغوشده" with note stating no funds were settled | M1 | Survey / ORIGINAL_REQUEST |
| 5 | Cancelled Order Digital Stamp | "باطل شد — فاقد اعتبار" with danger tone | M1 | Survey / ORIGINAL_REQUEST |
| 6 | Pending Payment Document Title | "پیش‌فاکتور فروش کالا (پیش‌فاکتور غیر رسمی — غیر قابل استناد مالی)" | M1 | Survey / ORIGINAL_REQUEST |
| 7 | Pending Payment Badge | "⏳ در انتظار پرداخت بانکی" with warning tone | M1 | Survey / ORIGINAL_REQUEST |
| 8 | Pending Payment Watermark | "پیش‌فاکتور" rendered across invoice document | M1 | Survey / ORIGINAL_REQUEST |
| 9 | Pending Payment Settlement | "در انتظار پرداخت خریدار (تسویه نشده)" with pre-invoice notice | M1 | Survey / ORIGINAL_REQUEST |
| 10 | Pending Payment Digital Stamp | "پیش‌فاکتور — پرداخت‌نشده" with warning tone | M1 | Survey / ORIGINAL_REQUEST |
| 11 | Paid/Fulfilled Document Title | "صورت‌حساب فروش کالا" | M1 | Survey / ORIGINAL_REQUEST |
| 12 | Paid/Fulfilled Badge | "✓ تسویه‌شده و نهایی" with success tone | M1 | Survey / ORIGINAL_REQUEST |
| 13 | Paid/Fulfilled Digital Stamp | "تسویه‌شده — تحویل انبار" with success tone | M1 | Survey / ORIGINAL_REQUEST |
| 14 | Paid/Fulfilled Verified Details | Verified transaction details (refId, authority, verifiedAt) | M1 | Survey / ORIGINAL_REQUEST |
| 15 | Negative Constraint Enforcement | Invoices for cancelled or pending orders must NOT display "✓ تسویه‌شده و نهایی" or "پرداخت موفق" | M1 | Survey / ORIGINAL_REQUEST |
| 16 | Payment Resolution Order Fix | In `getOrderInvoiceData`, sort verified payments (`verifiedAt IS NOT NULL`) ahead of unverified ones | M1 | Survey |
| 17 | Comprehensive Unit Test Suite | Thorough Vitest tests covering all statuses, string formats, and negative assertions | M1 | Survey / ORIGINAL_REQUEST |
| 18 | Local Build and Verification | TypeScript typecheck and Vitest test suite execution passing locally | M1 | Survey / ORIGINAL_REQUEST |
| 19 | Git Remote Synchronization | Push verified commits to GitHub `origin/main` | M2 | Survey / ORIGINAL_REQUEST |
| 20 | VPS Deployment Execution | Execute `deploy/deploy.sh` on `myvps` (`85.198.53.63`) to build & restart systemd `irice` | M2 | Survey / ORIGINAL_REQUEST |
| 21 | VPS Live Route Verification | Authenticated HTTP verification on VPS for cancelled, pending, and paid orders | M2 | Survey / ORIGINAL_REQUEST |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Invoice Status Governance & Unit Tests | `src/modules/orders/invoice.ts`, `src/app/orders/[id]/invoice/page.tsx`, `src/modules/orders/invoice.test.ts` | none | IN_PROGRESS |
| M2 | Deployment and Environment Synchronization to VPS | Git push to `origin/main`, VPS `deploy/deploy.sh`, systemd service verification, live HTTP route verification | M1 | PLANNED |
| M3 | Final Acceptance & E2E Verification | End-to-end verification across local and remote VPS environments meeting all acceptance criteria | M1, M2 | PLANNED |

## Interface Contracts
### `computeFinancialInfo(orderStatus: OrderStatus, paidAt: Date | null, payment: PaymentRecord | null): InvoiceFinancialInfo`
- Inputs:
  - `orderStatus`: Order status enum (`"cancelled"`, `"pending_payment"`, `"paid"`, `"fulfilled"`, etc.)
  - `paidAt`: Timestamp when paid, or null
  - `payment`: Associated payment record, or null
- Output (`InvoiceFinancialInfo`):
  - `documentTitleFa`: string
  - `documentSubtitleFa`: string
  - `headerBadgeFa`: string
  - `headerBadgeTone`: "success" | "warning" | "danger" | "neutral"
  - `paymentStatusFa`: string
  - `settlementBoxTitleFa`: string
  - `settlementStatusFa`: string
  - `settlementStatusTone`: "success" | "warning" | "danger" | "neutral"
  - `settlementNoteFa`: string
  - `stampTitleFa`: string
  - `stampStatusFa`: string
  - `stampSubtextFa`: string
  - `stampTone`: "success" | "warning" | "danger"
  - `watermarkText`: string | null

### `getOrderInvoiceData(orderId: string)`
- Returns complete invoice data structure including `financial` (`InvoiceFinancialInfo`) and `payment` (`InvoicePaymentInfo` with `refId`, `authority`, `verifiedAt`).
- Ensures verified payments are prioritized when multiple payment records exist.

## Code Layout
- `src/modules/orders/invoice.ts`: Core invoice data model and status computation logic.
- `src/app/orders/[id]/invoice/page.tsx`: Next.js invoice page route and UI rendering.
- `src/modules/orders/invoice.test.ts`: Vitest test suite for invoice logic.
- `deploy/deploy.sh`: VPS deployment script on `85.198.53.63`.

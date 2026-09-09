# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Static HTML/CSS/JS, no build step. Deployed to GitHub Pages, so everything must run from plain files served over HTTPS. Third-party code arrives via CDN (`xlsx` for spreadsheet parsing, `Chart.js` for charts). Scripts are plain globals rather than ES modules so the app also opens correctly from `file://`.

## Users

Primary: **admin toko / tim operasional** on a Shopee seller account. They export the order report from Seller Centre on a routine cadence (weekly or monthly), and have to turn it into a recap someone else reads: an owner, a manager, a bookkeeper. They are comfortable with spreadsheets and are not analysts. Accuracy and a clean exportable recap matter more than exploration.

## Product Purpose

Turn a raw Shopee order export into a trustworthy recap in one step: how many orders count, how much gross revenue they made, how much the platform actually takes, what is left, and which products carry the store. Success is the operator downloading a recap they are willing to forward without editing it by hand.

## Positioning

The recap runs entirely in the browser. No account, no upload, no backend, so an operator can analyse a file containing buyer names and order values without asking anyone for permission first. Column detection adapts to whatever export variant Shopee produced instead of demanding a fixed template.

## Operating Context

- Source file: `Orders.all.xlsx` (or `.csv`) exported from Shopee Seller Centre. Column names and language vary between export variants and account regions.
- One order can span several rows, one per product line.
- Status values are Indonesian free text (`Selesai`, `Batal`, `Perlu Dikirim`, `Pengembalian`, and variants), not codes.
- The operator often exports several periods and needs them combined.
- The result is usually pasted or attached into a report, so export fidelity matters.

## Capabilities and Constraints

- Reads `.xlsx`, `.xls`, `.csv`; several files at once, merged and de-duplicated.
- Auto-detects columns from an alias dictionary; every mapping is visible and manually overridable.
- Fee model: platform commission %, extra service %, flat admin fee per order. Flat fee is allocated across the rows of the same order so table and totals agree.
- Inclusion rules for cancelled, returned, and unpaid orders are user-controlled and default to excluded.
- Date range filter over the merged dataset.
- Forecast is a least-squares linear trend on daily net revenue, adjusted by a weekday index. It is an estimate and must be labelled as one; the app must never present it as a guarantee.
- Holiday dates for the seasonal calendar are approximations and must say so.
- Everything is client-side. No network calls carry user data.

## Brand Commitments

- Name: Shopee Insight. Accent colour is Shopee orange (`#EE4D2D`), at the user's explicit request.
- Independent project, not affiliated with or endorsed by Shopee. This must be stated in the interface and the README.
- Interface language: Indonesian.
- Author: Kim (GitHub `KimiPriabadi3`).

## Evidence on Hand

- The predecessor is a Gemini Canvas prototype, "Shopee Sales Analyzer PRO v2.0", built by the user. Its feature set (upload, fee percentage, valid-order table, trend and prediction, excluded rows, log) is real product truth and is preserved here.
- No real seller data ships with the repository. The demo dataset is synthetic and is labelled as demo everywhere it appears.
- No usage numbers, testimonials, or customers exist. Do not invent any.

## Product Principles

1. **The number has to be defensible.** Every total can be traced to rows, and every excluded row states why it was excluded.
2. **Nothing leaves the browser.** Privacy is the reason this tool can be used on real order data at all.
3. **Adapt to the file, do not demand a template.** Detection is a starting point the operator can correct, never a hard requirement.
4. **A recap is a deliverable.** Export quality is a feature, not an afterthought.
5. **Estimates are labelled as estimates.** Forecasts and holiday dates never borrow the authority of measured data.

## Accessibility & Inclusion

Keyboard operable end to end (upload, tabs, sorting, filters). Visible focus ring on every interactive element. WCAG AA contrast in both themes. Colour never carries meaning alone; status is always also a word. Motion respects `prefers-reduced-motion`.

# TDH Rentals — Complete integrated V2 (staging candidate)
Upgraded from the user's 23 supplied Tekkali House Rentals files. The earlier live URLs, existing collections, Razorpay listing/visit/deal amounts, Cloudinary configuration, Google verification, robots and sitemap files are retained. This ZIP is a **source-code release for staging**, not a deployed or production-certified service. No production credentials, .git directory, database dump or node_modules included.

## Pages
| URL | Module |
| --- | --- |
| / | Public marketplace, photo/video gallery, dynamic areas/cities, budget/type/featured filter, save properties, mobile nav |
| /post-property | Owner onboarding, listing payment, amenity and billing details, optional GPS consent, optional panorama |
| /explore | OpenStreetMap exact pins (opt-in coordinates), per-page distance sorting after optional device geolocation, rent/amenities comparison |
| /p/:id | Shareable property deep link and QR destination |
| /panorama?id=PROPERTY_ID | 360° equirectangular viewer if uploaded; flat fallback |
| /account | Login-linked existing visit/deal history and re-open request |
| /rental | Phone verification, tenancy proposals, agreement record/draft, rent and utility invoice, owner-confirmed receipts, complaints, requests, search matches, QR print, listing edits |
| /admin | Existing listing approvals, paid visits, payment review, manual account verification and archive/cancel |
| /operations | Revenue daily/7-day/monthly, demand & city activity, employee accounts, field task review, service queue, promotions, account and audit views |
| /staff | Separate staff login, password change, assigned task status and evidence URLs only, report submission |
| /trust, /policy | Existing trust and policy pages |
| /api/health | Health check |

## Feature implementation / boundaries
- Existing ₹250 visit, 10% owner listing fee and 10% deal lock. Captured payment/order/amount matching, signed deal-holder UTR token and admin review. Conflicting captures go to manual review; payment webhooks and automatic refunds/payouts are NOT enabled. Before migration reconcile previously pending deal orders: older code did not persist deal order associations.
- Owner and tenant data is accessible only when the account's phone is independently verified. Existing passwords are migrated to scrypt on successful login. A 1-day signed session is issued. Staff sessions are separate and revoked on disable/password changes. Auth and payment endpoints are rate-limited, but this is not a full security audit. Set an independent AUTH_SECRET as recommended.
- OTP: optional HTTPS adapter, configured with OTP_WEBHOOK_URL and OTP_WEBHOOK_TOKEN. It must actually send the code to the registered Indian mobile and return a successful status on accepted delivery. JSON contract is in .env.example. No provider account or credentials are included. OTP is unavailable until configured; admin can verify manually after independent phone control/identity checks.
- Match alerts are generated from saved criteria against up to 400 recent available properties in the database. Device notification is opt-in and shows on opening/refreshing the workspace; no background Web Push server or automatic SMS sending is bundled.
- Rental owner creates a tenancy proposal only for their locked property and verified tenant. Tenant can review/accept or decline; printable agreement is a **draft/record**, not a legally registered or notarized instrument. Tenant can file a VACATE request, owner can mark tenancy vacated and request reopening separately. Active records prevent archive/reopen. No automatic legal signature.
- Rent: monthly invoice includes electricity/water/other bills; owner manually verifies tenant payment reference and creates a printable receipt. Optional direct UPI app launch uses a landlord-supplied UPI ID and invoice amount, not a platform gateway transfer or automatic verification. Platform does not custody rent or make payouts. Razorpay remains for existing platform services (listing, visit, deal lock).
- Service requests for photography, verification, maintenance, complaints, advertising, agreement assistance and property management. Admin manages request queue, arranges quotes/services externally; no invented pricing or automatic commission charges.
- Employee accounts and field tasks are area-linked, employee can only view and update assigned tasks. Enter private authorized evidence HTTPS links and report; admin approves and can mark property field-verified. No automatic identity/fraud detection or evidence upload for staff. Public verification marker is distinct from the original paid listing approval.
- Featured listings can be activated by admin for 0–90 days after arranging any actual fee separately. No new unapproved paid subscriptions or fees. Existing listings can be edited by a verified owner, return to pending admin approval without another fee; prior order/payment record retained.
- Exact GPS is shown only with explicit owner consent; area map otherwise. Map markers require valid published coordinates, map tiles are external OpenStreetMap (attribution displayed). Nearby distance is straight-line, sorted on current result page, not routing or road ETA. QR generated by bundled open-source offline encoder (no third party QR service). URL uses PUBLIC_BASE_URL (default existing production domain); for staging set the staging domain. Test actual QR scan after print.
- Multilingual primary public/owner/account controls and labels (Telugu/English); owner-written text, legal/policy text and some dynamic/admin/staff text remain English. Language selection stored in the browser.
- Installable Android-compatible PWA (when browser supports installation), not a native APK. No offline booking or payment; service worker caches only offline shell/assets, never private API responses.
- Analytics: paid platform fee ledger daily, last seven days, monthly; owner-confirmed rent is separate. List views in operations have documented caps and are not a full enterprise BI system.

## Start locally in your current repository
1. Back up production database and code. Do not copy or expose real .env credentials. Create a staging MongoDB database/isolated Cloudinary account and Razorpay TEST keys.
2. Use Git Bash in your existing working directory:
   ```bash
   git status
   git branch backup-before-tdh-v2
   git switch -c tdh-v2-staging
   ```
   Commit/stash unrelated local changes first. Extract this ZIP elsewhere and copy the **contents of TDH-Rentals-Complete** into your actual repository root, merging directories. Replace the supplied files, retain .git and original .env. Do not nest the project or delete old files automatically.
3. On staging, set the same old environment variable names plus optional AUTH_SECRET, PUBLIC_BASE_URL, OTP adapter config. Use an independent random AUTH_SECRET for session signing; if absent previous RAZORPAY_KEY_SECRET is fallback. No new npm runtime dependencies: Leaflet and QR algorithm bundled with licenses.
   ```bash
   npm ci
   npm test
   npm start
   ```
   Open http://localhost:5000 (or existing PORT). For local testing set PUBLIC_BASE_URL=http://localhost:5000.
4. Staging checks before push: existing databases/listing count, legacy login, manual phone verification and OTP (if configured), search/city/budget/filter, exact map consent, QR scan, 360 test photo, mobile layout, owner registration and property approval, existing Razorpay TEST flows and payment callback replay, competing captures, cancelled visits, UTR review, edit/reapproval, tenancy acceptance, bill/UPI manual confirmation, print receipt, owner scope/employee scope, proposal close and reopen, complaints/field task, analytics and PWA. Verify no .env or private photos in git. Check existing DB duplicates, reconcile pending payments and verify DB index creation.
5. Once tests pass:
   ```bash
   git status --short
   git diff --stat
   git add config controllers middlewares models routes public vendor tests server.js package.json package-lock.json .gitignore .env.example README.md README-UPGRADE.md
   git diff --cached --stat
   git diff --cached --name-only
   git commit -m "Integrate TDH Rentals V2 platform"
   git push -u origin tdh-v2-staging
   ```
   Review PR and merge only after staging passes. Render should deploy the approved production branch; retain existing custom domain, existing production environment settings. Do not reset Git or replace the database. Use previous known-good deploy if rollback needed; reconcile any data/payment changes independently.

## Verification performed in this environment
- JavaScript syntax checks for backend, client and inline scripts; static asset references checked.
- npm test: 12 tests passed (security, QR, rules, and mocked controller access protections).
- Full npm dependency installation not possible in this environment (original lockfile dependency cache unavailable). No actual MongoDB connection, live Razorpay charge/refund, Cloudinary upload, SMS delivery, visual/mobile audit, full end-to-end browser flow, physical QR scan or production deploy was performed. Therefore this is a staging release candidate. 
- Render free-service cold start is a hosting setting, not fixed by UI changes; review hosting options only after real usage validation.

## Third-party components
Leaflet from system-installed distribution, BSD-2-Clause; license at public/vendor/LEAFLET-LICENSE.txt. QRCode algorithm by Kazuhiko Arase from qrcode-terminal vendor (MIT header retained; enclosing project's license also included). OpenStreetMap map tiles are external, attribution displayed. No protected third-party application UI copied.

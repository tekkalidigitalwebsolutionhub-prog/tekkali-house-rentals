> Historical Phase 1 notes. For this integrated release use README.md first.

# Tekkali House Rentals — Phase 1 upgrade candidate

This is an upgrade of the 23 supplied source files, not a new database or deployment.
Original URLs, Mongoose model names, ₹250 visit fee, 10% listing/deal fees and the existing Razorpay/Cloudinary configuration variables are retained. No .env, real credentials, database export, .git directory, or node_modules are provided.

## What's included
- Dynamic areas returned by MongoDB, property category, maximum rent, rent sorting, debounced search.
- Save properties on this device, property descriptions, amenities, bills, deposit, bedroom fields, exact map link only with explicit owner consent. Old uncategorized properties use title-based category inference. Older facilities remain unknown until updated; no data is invented.
- Separate account page, visible booking/deal history and owner reopening once staff independently verify phone ownership; rental requirements WhatsApp form.
- New registrations use scrypt password hashing; legacy passwords are upgraded on successful login. Login token is signed and expires in one day. Staff must independently verify account phone ownership before accessing historic booking/property records; no automated OTP service.
- Guest listing, visit and deal checkout remain; payment verification binds order to the correct entity and uses captured payment/amount information. Existing deal orders created BEFORE this version have no order ledger; resolve them manually before rollout. Conflicting captured deal payment goes to admin review (no automatic refund). Deal-holder can submit an advance UTR using a signed receipt token in the same browser; admin verifies directly with owner before marking completed.
- Improved public API field allowlist, rate limiting, approved-only listing status, upload count/type constraints, checked-in Google verification page preserved. Local SVG simply indicates absent photo, not a real listing photo.

## Folder mapping
config: db.js, cloudinary.js, razorpay.js, security.js (new)
controllers: propertyController.js, visitController.js
models: Property.js, VisitBooking.js, Transaction.js, User.js
middlewares: adminAuth.js, upload.js, userAuth.js (new), rateLimit.js (new)
routes: api.js
public: index.html, admin.html, post-property.html, policy.html, trust.html, google verification, robots.txt, sitemap.xml, account.html (new), no-photo.svg (new)
root: server.js, package.json, package-lock.json, .gitignore, .env.example (no real secrets)
tests: security.test.js

## Safe installation (Windows, Git Bash in EXISTING repository)
1. Back up MongoDB, make a staging database copy with restricted access, and deploy with Razorpay TEST keys and a separate Cloudinary test folder/account. Do not use live credentials for tests. Record all pending Razorpay orders and resolve any pending deal locks created with older code before production rollout.
2. Check the existing Git working tree (git status). Commit or stash any unrelated changes yourself before proceeding. Do not discard changes. Create a backup branch at the current committed version.
   git branch backup-before-tdh-upgrade
   git switch -c tdh-upgrade-test
3. Extract ZIP elsewhere. Copy CONTENTS of TDH-Rentals-Upgrade into existing project root, merging folders and replacing the named files only. Keep .git and your original .env unchanged. Do NOT copy the parent folder as a nested project. Do NOT delete old files automatically. Review diffs, especially routes. The attachment copies had suffixes (1); normal filenames are reconstructed.
4. Existing .env keys stay identical; in staging use staging values. Optional separate AUTH_SECRET (32+ random bytes) strongly recommended; generates sessions independently of payment secret. If unset, the existing RAZORPAY_KEY_SECRET is used. Set TRUST_PROXY=1 only if your verified architecture has exactly one trusted proxy. Never commit secrets.
5. Use a Node version matching your existing project:
   npm ci
   node --test tests/security.test.js
   node server.js
   Open http://localhost:5000 (or the port in your .env).
6. Staging acceptance checklist:
   - home: old property count, category, sort, area filter, save list, gallery, mobile layout.
   - owner form: facilities, deposit, privacy opt-in; use Razorpay test mode for listing; confirm admin approval.
   - visit: test booking/payment once, repeat callback, verify no duplicate fee or state rollback.
   - deal: test failed and captured payment, wrong property/order, simultaneous competing checkout; check REVIEW_REQUIRED for conflict. Review/refund manually in Razorpay test dashboard. Verify no old deal replay after reopen.
   - UTR: submit only after paid deal, then manually review via admin.
   - account: register, login, admin independently verify phone ownership, test own history and other account privacy, logout, reopen.
   - admin: existing reports, CSV, status, filters; verify old revenue totals, Google index verification path, no secret tracking.
   - inspect MongoDB index creation and existing data, review input validation, load/upload limits, auth flow. Test automatic capture configuration and confirm webhook strategy with your payment provider.
7. On successful staging checks, review staged files:
   git status --short
   git diff --stat
   git add config controllers models middlewares routes public tests server.js package.json package-lock.json .gitignore .env.example README-UPGRADE.md
   git diff --cached --stat
   git diff --cached --name-only
   git commit -m "Upgrade TDH rentals phase 1"
   git push -u origin tdh-upgrade-test
8. Review and merge the test branch into the actual production branch through GitHub only after tests pass. Render: confirm production branch and existing environment variables; deploy the reviewed commit, verify custom domain and health. DO NOT reset Git or overwrite production credentials. If a problem occurs use previous known-good Render deploy; data changes after deployment require careful reconciliation.

## Limitations / next phase
No real .env was supplied, and the environment did not have npm dependencies cached; full Express/MongoDB/Razorpay/Cloudinary integration and visual/mobile tests are not run. JS syntax checks and three isolated security tests passed. No live production changes have been made. This is a staging candidate, NOT a production-certified release. Existing Mongo records are not modified by packaging.
Render free-service cold start cannot be solved with UI alone. Choose suitable hosting configuration/plan after confirming workload and cost; no wake-up ping or paid plan was enabled here.
Still pending: full multilingual interface, compare, QR boards, map markers/nearby distance, OTP, push alerts, automated matching, 360 tours, rent collection/receipts, agreements, rent/maintenance ledger, field agents/employee RBAC, multi-city and deeper analytics. Existing manual phone ownership verification is not a replacement for a full OTP provider. Admin review must independently confirm actual payment; UTR is not proof. No automatic refunds, real transaction processing tests, or payment webhooks were enabled. Review historic duplicate payments and inactive orders before deployment.

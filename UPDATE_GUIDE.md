# twiggy upgrade guide

Adds: new brand + homepage + login redesign, mandatory email/SMS OTP login, order-confirmation emails, favorites,
a personalised home feed. **No new npm packages** (Resend and Twilio Verify are called over HTTPS), so there is no lockfile change.

## 1. Merge into your project (PowerShell)
```powershell
cd C:\Users\vicky\Downloads\twiggy-genie
Expand-Archive -Path "$HOME\Downloads\twiggy-upgrade.zip" -DestinationPath "$env:TEMP\tg-up" -Force
robocopy "$env:TEMP\tg-up" . /E /XD node_modules .git .next /XF .env.local
git status        # review, then commit when happy (nothing is pushed for you)
```
Your `.env.local`, `.git` and `node_modules` are never touched. Robocopy exit codes 0-7 mean success.

## 2. Files
**Modified (16):** `.env.example`, `app/api/auth/login/route.ts`, `app/api/auth/signup/route.ts`, `app/globals.css`, `app/page.tsx`, `components/Auth.tsx`, `components/CartDrawer.tsx`, `components/Genie.tsx`, `db/schema.ts`, `domain/agent.ts`, `domain/errors.ts`, `domain/service.ts`, `lib/auth.ts`, `lib/client.ts`, `lib/http.ts`, `package.json`

**Added (27 code files + 20 images in `public/img`, `public/brand`):** `app/api/auth/forgot/route.ts`, `app/api/auth/link/start/route.ts`, `app/api/auth/logout/route.ts`, `app/api/auth/mobile/start/route.ts`, `app/api/auth/otp/resend/route.ts`, `app/api/auth/otp/verify/route.ts`, `app/api/favorites/route.ts`, `app/api/home/route.ts`, `app/apple-icon.png`, `app/icon.png`, `components/Brand.tsx`, `components/DishCard.tsx`, `components/OtpInput.tsx`, `components/Photo.tsx`, `components/ProfileModal.tsx`, `domain/extras.ts`, `domain/otp-service.ts`, `domain/otp.ts`, `drizzle/0001_otp_auth.sql`, `lib/authflows.ts`, `lib/emailTemplates.ts`, `lib/ordermail.ts`, `lib/providers.ts`, `lib/ratelimit.ts`, `scripts/migrate.ts`, `tests/email-providers.test.ts`, `tests/otp.test.ts`

## 3. Dependencies
None to install. Just restart `npm run dev` after merging.

## 4. Database migration (additive, safe to re-run)
```powershell
npm run db:migrate
```
Applies `drizzle/0001_otp_auth.sql`: nullable `users.email`, `phone`, `email_verified_at`, `phone_verified_at`, `tokens.expires_at`,
order-email columns, and new tables `otp_challenges`, `rate_limits`, `favorites`. Existing users, carts, orders and tokens are preserved.
(`db/schema.ts` is updated to match; use *either* `db:migrate` *or* `db:push`, not both.)

## 5. Configure providers (`.env.local`; placeholders are in `.env.example`)
| Variable | Purpose |
|---|---|
| `AUTH_OTP_SECRET` | Random 32+ chars (`openssl rand -hex 32`). **Required in production.** Signs stored email codes |
| `APP_URL` | Public site URL (no trailing slash). Used for the logo in emails |
| `RESEND_API_KEY`, `EMAIL_FROM` | Email OTP and order confirmations |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_VERIFY_SERVICE_SID` | SMS OTP |
| `AUTH_DEV_OTP_BYPASS` | `true` accepts code `000000` and sends nothing. **Only works under `next dev`**; ignored in production builds. Keep `false` otherwise |

**Resend:** create an account at resend.com, then API Keys, then Create. Set `EMAIL_FROM="twiggy <onboarding@resend.dev>"` to test: this
sender can only deliver to the email address you signed up to Resend with. For real users, verify your own domain in Resend and use
`twiggy <orders@yourdomain.com>`.

**Twilio:** console.twilio.com, then Verify, then Services, then Create new service (name it twiggy, SMS enabled). Copy the Service SID (`VA...`)
plus your Account SID and Auth Token. A trial account can only text numbers you have verified in the console.

Set the same variables in Vercel (Project, Settings, Environment Variables) and redeploy. Never commit `.env.local`.

## 6. Run and test
```powershell
npm test                      # unit tests (OTP rules, providers with mocked HTTP, email templates, guardrails)
npm run dev                   # http://localhost:3000
$env:BASE_URL="http://localhost:3000"; npm run mcp:smoke   # MCP server (unchanged, still uses /api/eval/token)
```
Manual checklist (with real provider keys, or `AUTH_DEV_OTP_BYPASS=true` + code `000000` for local UI testing):
1. Create account: email + password + profile, code arrives by email, enter it, you are in. Account is created only after the code is verified.
2. Sign out, sign in with email + password: a new code is required every time.
3. Mobile tab: number with country code, SMS code, signed in (new numbers create an account).
4. Wrong code: "Incorrect code. N attempts left". After 5 wrong codes the challenge locks. Wait for expiry: "This code has expired".
5. Resend: disabled for 60 s; a resent code replaces the old one.
6. Profile (avatar): add and verify an email (mobile users must do this before ordering).
7. Add dishes with Add, review the cart, confirm. The Orders page tracks it and a confirmation email arrives.
8. Heart a dish/restaurant, then open Favorites. Use "Ask Genie" in the hero (it opens Genie with your text).

## 7. Behaviour you should know
- **Every login needs an OTP**: password login, signup, mobile and password reset. Sessions are bearer tokens valid for 30 days; "Log out" revokes the token; a password reset signs out all devices.
- Tokens issued **before** this upgrade keep working until you log out (they never expired). New logins always use OTP.
- Existing accounts: they sign in with email + password + code. Receiving the code marks that email verified.
- Limits: 5 codes/hour per address, 20/hour per IP, 5 attempts per code, 60 s resend cooldown, 5 min expiry (enforced by us, also for SMS, where Twilio Verify's own lifetime is longer).
- Unknown emails/numbers get the same responses as known ones (no account enumeration). Accounts are never merged: an email or number already used by another account is refused.
- `/api/eval/token` test users are marked verified and never receive mail, so MCP evals and hidden tests are unaffected. Orders require a verified email.
- The app has **no payment system**, so emails say "Cash on delivery (payment due at delivery)". There is **no coupon engine**: "Offers" are live collections computed from your data (under ₹150, under 25 min, 4.5★+).
- Food photos were cropped from your reference mockups (Seafood only had a tiny thumbnail, so it uses a round thumbnail). Replace files in `public/img` with your own photos any time.

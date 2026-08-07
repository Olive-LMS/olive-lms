# Adapters

Olive reaches every external service through an interface declared once in
`src/server/adapters/types.ts`. Application code never imports a vendor
SDK directly — that boundary is what lets you run Olive against your own
infrastructure instead of a fixed set of SaaS providers.

## Email — the working example

`EmailTransport` is the one adapter with real implementations today:
`resend.ts`, `sendgrid.ts`, and `smtp.ts` under
`src/server/adapters/email/`. `createEmailTransport(getEnv())` reads
`EMAIL_PROVIDER` from your validated environment and returns the matching
one.

```bash
EMAIL_PROVIDER=smtp          # resend | sendgrid | smtp
EMAIL_FROM="Olive <no-reply@your-institution.edu>"
SMTP_URL=smtp://relay.internal:25
```

`EMAIL_FROM` is required for every provider. The key matching whichever
provider you choose — `RESEND_API_KEY`, `SENDGRID_API_KEY`, or `SMTP_URL`
— is required only for that provider; the other two stay optional. Olive
validates this at startup, so a misconfigured deployment fails immediately
with the name of the missing variable, rather than at the first send.

SMTP is a first-class transport here, not a fallback — institutions
frequently mandate an internal relay and cannot send through a
third-party service at all.

### Adding an email provider

1. Add a `provider: 'ENV_VAR_NAME'` entry to `PROVIDER_KEYS` in
   `src/server/adapters/email/providers.ts`. That one entry extends the
   `EMAIL_PROVIDER` enum, declares the new variable, and requires it when
   that provider is chosen — `src/lib/env.ts` derives all three from this
   object, so there is no second list to update.
2. Implement `create<Provider>Transport(...): EmailTransport` in its own
   file under `src/server/adapters/email/` — the vendor SDK import stays
   confined to that one file.
3. Add its case to the `switch` in `src/server/adapters/email/index.ts`.
4. Add a case to the `describe.each` suite in
   `src/server/adapters/email/email.test.ts`, with a mock fixture shaped
   like that SDK's real response envelope — not copied from another
   provider's.

A provider is correct when the existing contract test passes against it
unchanged: no new test file, no provider-specific assertion added to the
suite. That test is the acceptance bar, not a formality.

## Declared, not yet implemented

`IdentityProvider`, `ObjectStorage`, `VideoHost`, and `SearchIndex` are
declared in `src/server/adapters/types.ts` alongside `EmailTransport`, with
no implementation behind any of them yet. That is deliberate: the
interface exists before any feature that would need it, so nothing gets
written against a specific vendor's client just because the adapter wasn't
there yet. `docker-compose.yml` already runs a local MinIO instance
alongside Postgres for future object storage work, but no application code
is wired to it yet.

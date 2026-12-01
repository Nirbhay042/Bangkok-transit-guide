# Staging Admin browser check

This check visits every Admin tab using the real staging sign-in flow. It is
restricted to `bangkok-explorer-1.replit.app`; it does not submit forms, change
records, send email, run AI prompts, or trigger payment actions.

## One-time setup

1. The staging deployment must allow browser access to its sign-in page. A
   private Replit deployment's access shield is separate from Firebase sign-in;
   Replit's external access token is for automated service requests and
   conflicts with the Firebase browser sign-in flow.
2. In the Repl containing this test suite, add these values under Tools → Secrets:
   - `STAGING_ADMIN_EMAIL` — the dedicated, verified staging administrator.
   - `STAGING_ADMIN_PASSWORD` — that account's password.
3. Never commit or paste these values into chat.

## Run

```sh
pnpm --filter @workspace/bangkok-travel-guide run test:e2e:admin
```

The run writes an HTML report, traces, and failure screenshots under
`generated-artifacts/`, which is excluded from Git and deployment output.

AI-credit-consuming prompts and email tests are intentionally excluded. The
test account must be able to sign in with email and password; it does not
automate email verification codes or Google OAuth. If the staging deployment
is private, use standard Replit sign-in in an interactive browser instead of
an external access token.

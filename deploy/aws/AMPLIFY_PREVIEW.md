# AWS Amplify static preview

This is a **static, non-production preview**. It does not move the live domain or API. It is intentionally not connected to production API writes, sign-in, checkout, admin actions, or uploads.

The generated site is about 217 MiB, within the Amplify Hosting build-artifact limit. The root `amplify.yml` builds only `@workspace/bangkok-travel-guide` from this pnpm monorepo, checks that Firebase's public web configuration is present, and applies `noindex` headers. On the `amplify-preview` branch it also replaces `robots.txt` with a disallow-all file.

## Create the preview app

1. In AWS Amplify Hosting, connect the GitHub repository and select only the `amplify-preview` branch. Do not connect the production branch to this preview app.
2. Set the monorepo app root to `artifacts/bangkok-travel-guide`. Amplify should set `AMPLIFY_MONOREPO_APP_ROOT` to the same value.
3. Add these environment variables in the Amplify app settings. Use the existing Firebase project's public web configuration; do not add server credentials here:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_APP_ID`
4. Optionally add `VITE_GOOGLE_MAPS_API_KEY` and `VITE_MAPBOX_ACCESS_TOKEN` if the preview needs those map providers.
5. Deploy the `amplify-preview` branch.
6. Add the standard SPA 404 rewrite in this preview app so unmatched client-side routes serve `/index.html`. Keep it after the explicit API rules below.
7. If the preview needs current public content and photos, add only these public read rewrites in Amplify's **Rewrites and redirects** settings, each as `200 (Rewrite)`:
   - `/api/storage/public-objects/<*>` → `https://bangkoktransitguide.com/api/storage/public-objects/<*>`
   - `/api/content-media/<*>` → `https://bangkoktransitguide.com/api/content-media/<*>`
   - `/api/content/<*>` → `https://bangkoktransitguide.com/api/content/<*>`
   - `/api/announcements` → `https://bangkoktransitguide.com/api/announcements`
   - `/api/site-settings` → `https://bangkoktransitguide.com/api/site-settings`

These paths are public read endpoints. Do not add a general `/api/<*>` rewrite or rewrites for `/api/admin/*`, `/api/auth/*`, `/api/payments/*`, or `/api/storage/uploads/*`.

## Preview limits and safety

- Without the optional rewrites, the preview uses local static build output only and API-backed media will not load.
- The optional rewrites above restore only public read content and media from the current live API. The preview remains read-only; other API-driven interactions will not work.
- Do **not** add a blanket rewrite from `/api/*` to `https://bangkoktransitguide.com/api/*`. That would connect the preview to production data and could expose production mutations.
- Do not use this preview to sign in, edit admin content, upload media, or test payments.
- The Amplify-generated preview URL is excluded from indexing with `X-Robots-Tag: noindex, nofollow`; the preview branch also disallows crawling in `robots.txt`.
- No Amplify app, AWS resource, DNS record, or production setting was created or changed by adding these repository files. AWS Hosting access must be connected before the preview can be deployed.

## AWS references

- [Amplify Hosting monorepo builds](https://docs.aws.amazon.com/amplify/hosting/userguide/monorepo-configuration.html)
- [Amplify Hosting rewrites](https://docs.aws.amazon.com/amplify/hosting/userguide/redirects.html)
- [Amplify Hosting custom headers](https://docs.aws.amazon.com/amplify/hosting/userguide/custom-headers.html)

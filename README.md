This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.js`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Event creation

The organizer event studio supports Geoapify location search, Cloudinary event-cover uploads, and free, paid, or mixed ticket tiers. Set `GEOAPIFY_API_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in the server environment. `GEOAPIFY_BOUNDS` can optionally override the default Nigeria search rectangle as `minLongitude,minLatitude,maxLongitude,maxLatitude`.

The authenticated AI endpoints use Groq by default and fall back to Cloudflare Workers AI. Set `AI_PROVIDER="openai"` to choose OpenAI as the primary provider; its key can be `OPENAI_API_KEY` or `OPENAI_AI`. Configure `GROQ_API_KEY`, `CLOUDFLARE_ACCOUNT_ID`, and `CLOUDFLARE_API_TOKEN` (grant the token Workers AI Read permission) for the default path. Optional model overrides are `GROQ_MODEL`, `OPENAI_MODEL`, and `CLOUDFLARE_AI_MODEL`. The default Cloudflare model is `@cf/meta/llama-3.1-8b-instruct`. These variables must remain server-side and must not use a `NEXT_PUBLIC_` prefix.

Bank transfers are manual. Set `BANK_TRANSFER_BANK_NAME`, `BANK_TRANSFER_ACCOUNT_NAME`, and a verified 10-digit `BANK_TRANSFER_ACCOUNT_NUMBER`. Attendees submit a transfer request; the event organizer must check their bank account and approve it from **Review transfers** before tickets are issued. Payout requests are also stored as pending for manual processing; no automatic bank payout provider is configured.

Organizers can check tickets in at `/scan`. The page supports camera scanning and manual ticket codes. The verification endpoint only accepts the organizer of the ticket's event and marks each ticket used once.

Geoapify's authenticated `/api/venues/search-places` endpoint powers location autocomplete. `/api/venues/confirm-place` asks the AI router to choose an index from Geoapify candidates; it returns the original Geoapify place unchanged and requires the organizer to confirm it. Set the same server environment variables in Vercel under **Project Settings → Environment Variables** for each deployment environment, then redeploy.

Apply all reviewed migrations to the target database with `npx prisma migrate deploy` before deploying. This includes the event studio schema changes and `20261222000000_add_api_rate_limits`, which is used by persistent API rate limits. No database migration is applied automatically by the app.

## Vercel deployment

The production build runs `prisma generate && next build`. Set `DATABASE_URL` to Neon's pooled connection string and `DIRECT_URL` to its direct (non-pooled) connection string. Apply reviewed schema migrations separately with `npx prisma migrate deploy`; do not run `prisma db push` against production as part of the build.

Set `NEXT_PUBLIC_SITE_URL` to the deployed site's origin (for example, `https://spotpass-xxxx.vercel.app`). The older `NEXT_PUBLIC_APP_URL` name remains supported. Paystack checkout returns to `/payment/callback?reference=<reference>&eventId=<event-id>`, where the page verifies the reference and shows the result. The App Router exposes `/api/paystack/initialize`, `/api/paystack/verify`, and `/api/paystack/webhook`; these delegate to the existing event-order payment handlers. The legacy `/api/payments/...` endpoints remain available. Configure the webhook as `https://<vercel-domain>/api/paystack/webhook`; `/api/payments/webhook` is also supported. All payment routes require `PAYSTACK_SECRET_KEY` on the server. This project enables Next.js Cache Components; in this Next.js version the `runtime` and `dynamic` route exports are incompatible with that setting. Route Handlers use the Node.js runtime by default, and `POST` requests are not cached.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

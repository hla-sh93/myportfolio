<div dir="rtl">

# حلا. — Portfolio Studio

معرض أعمال **حلا شندية** — مصممة UI/UX (Senior) ومطوّرة واجهات أمامية.
عربي أولًا (RTL)، بهوية كحلية مع تدرّج نيلي وسماوي، مبني ليكون بحد ذاته قطعة من البورتفوليو.

</div>

---

**Hla Shindeah** — Senior UI/UX Designer & Front-End Developer.
Arabic-first (RTL) portfolio with a navy design system and an indigo-to-sky-blue accent. The site itself is a portfolio piece.

🔗 [Dribbble](https://dribbble.com/hla-shindeah) · [LinkedIn](https://www.linkedin.com/in/hla-shindeah/)

## Stack

| | |
|---|---|
| Framework | Next.js 16 (App Router, Turbopack) |
| Styling | Tailwind CSS v4 + custom studio layer (spotlight cards, ambient glows, blueprint grid) |
| Motion | Framer Motion + View Transitions API (radial theme wipe) |
| i18n | next-intl — Arabic primary (`/ar`), English (`/en`), full RTL |
| Type | Tajawal (AR) + Poppins (EN) |
| Data | Prisma + PostgreSQL, admin CMS (NextAuth v5) |
| Media | sharp pipeline → WebP + blur placeholders (`scripts/import-portfolio.mjs`) |

## Highlights

- **Arabic-designed, not translated** — layout, type scale, and motion direction are built RTL-first.
- **Studio design system** — bento grids, editorial project rows with ghost numerals, mouse-tracked spotlight cards.
- **Performance-budgeted** — tiered experience for weak connections; images compressed 91% at import time.
- **CV-truth content** — every skill, role, and number on the site is verifiable.

## Development

```bash
npm install
cp .env.example .env.local   # fill in DATABASE_URL etc.
npx prisma db push && npm run dev
```

Opens at `localhost:3000` → redirects to `/ar`.

### Environment

`.env.example` lists every variable with a comment. In short:

| Variable | Needed for |
| --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Canonical URLs, sitemap, JSON-LD. Falls back to the Vercel production domain, then localhost |
| `DATABASE_URL` | Postgres (Neon). Without it, content lives in `data/*.json` (local only) |
| `AUTH_SECRET` | Signing admin sessions |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH_B64` | Bootstrap admin login (`node scripts/set-admin-password.mjs`) |
| `BLOB_READ_WRITE_TOKEN`, `BLOB_STORE_HOST` | Image uploads and the one allowed Blob store |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Shared rate limits (in-memory without them) |
| `NEXT_PUBLIC_RECAPTCHA_SITE_KEY`, `RECAPTCHA_SECRET_KEY` | Contact-form spam check |
| `RESEND_API_KEY`, `CONTACT_NOTIFY_EMAIL` | Email on each new contact message (optional) |
| `ENABLE_SPEED_INSIGHTS` | `1` after enabling Speed Insights in Vercel |
| `REVALIDATE_TOKEN` | Cache flush from `scripts/` |

### Checks

`npm run typecheck`, `npm run lint`, `npm run build` and `npm run test:e2e`
(Playwright smoke tests against the production build, phone and desktop)
are what CI runs on every push and pull request (`.github/workflows/ci.yml`),
plus `npm audit` for production dependencies.

Locally, after a build: `npx playwright install chromium` once, then
`npm run test:e2e`. A machine with Chromium already installed can point
`PLAYWRIGHT_CHROMIUM` at it instead.

### Flushing the cache after a script

Content reads are cached under the `content` tag for an hour, and the admin
panel clears that tag on every save. A script writing straight to the database
never passes through Next, so nothing clears it and the pages keep serving what
they last rendered.

Set `REVALIDATE_TOKEN` to the same value locally and on the deployment, and the
scripts under `scripts/` will flush it themselves once a write succeeds. Without
it they say so and the change waits for the hour to run out. `REVALIDATE_URL`
overrides which deployment they call; it defaults to production.

---

<div dir="rtl">

صُنع بحُب في اللاذقية 🌊

</div>

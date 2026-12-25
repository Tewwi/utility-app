This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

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

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Douyin video downloads

In **Video → Tải từ Douyin**, paste a `https://www.douyin.com/jingxuan?modal_id=…`
or `https://www.douyin.com/video/…` link to download an MP4 (up to 100 MiB).

The Next.js server needs a current `yt-dlp` executable on `PATH`. Set `YT_DLP_PATH`
to the executable's full path if needed. If Douyin requires a session, operators
of private instances can optionally set `DOUYIN_COOKIES_FILE` to a Netscape-format
cookie file from an authorized session. Keep that file outside the repository;
do not configure a personal session on a publicly accessible instance. Videos
that are unavailable to the server or have no compatible MP4 cannot be downloaded.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

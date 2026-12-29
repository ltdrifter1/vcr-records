/* Cloudflare Pages only; Vercel, which serves www.clubcopy.ca, ignores this.
   clubcopy.shop is retired. It was a copy of the site with no /api, so nothing
   there could play or be bought. Old links go to the same page on the real
   site. Preview deployments on pages.dev are left alone.
   The hour's cache keeps the redirect easy to undo. */
export function onRequest({ request, next }) {
  const url = new URL(request.url);
  if (!/(^|\.)clubcopy\.shop$/i.test(url.hostname)) return next();
  return new Response(null, {
    status: 301,
    headers: {
      Location: "https://www.clubcopy.ca" + url.pathname + url.search,
      "Cache-Control": "public, max-age=3600",
    },
  });
}

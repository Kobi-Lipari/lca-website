// Preview only, never merged: on a pages.dev preview, public reads come from the live site so the pages have something to show.
export const onRequest: PagesFunction = async (context) => {
  const url = new URL(context.request.url)
  if (context.request.method === 'GET' && url.hostname.endsWith('.pages.dev')) {
    const live = await fetch(`https://www.louisianachess.org${url.pathname}${url.search}`)
    return new Response(live.body, { status: live.status, headers: { 'Content-Type': live.headers.get('Content-Type') ?? 'application/json' } })
  }
  return context.next()
}

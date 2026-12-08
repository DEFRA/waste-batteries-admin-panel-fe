/**
 * Small helpers for the assertions that are about the HTTP exchange itself —
 * the redirect chain, the cookies set along the way — rather than about what
 * the rendered page says.
 */

/**
 * Parses a Location header into a URL, so query params can be asserted on.
 * Resolved against the request URL, because the app's own redirects are
 * relative paths.
 */
export function redirectTarget(response) {
  const location = response.headers().location

  if (!location) {
    throw new Error(
      `Expected a redirect but got ${response.status()} with no Location header`
    )
  }

  return new URL(location, response.url())
}

export async function findCookie(context, name) {
  const cookies = await context.cookies()
  return cookies.find((cookie) => cookie.name === name)
}

/**
 * Sends a stored session cookie from outside the browser — a cookie the
 * browser has already dropped, as an attacker who copied it would — so the
 * server's own check is what's tested.
 */
export async function getWithCookie(playwright, url, cookie) {
  const context = await playwright.request.newContext()
  try {
    return await context.get(url, {
      headers: { cookie: `${cookie.name}=${cookie.value}` },
      maxRedirects: 0
    })
  } finally {
    await context.dispose()
  }
}

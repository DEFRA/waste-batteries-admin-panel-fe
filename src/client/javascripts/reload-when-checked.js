export const checkingAttribute = 'data-checking-upload'
export const checkEveryMs = 2000

/**
 * Reloads the "We're checking your file" page when the virus scan finishes:
 * fetches the page every 2 seconds until it no longer has checkingAttribute.
 * Not a meta refresh, which fails WCAG 2.2.1.
 */
export function reloadWhenChecked() {
  if (!document.querySelector(`[${checkingAttribute}]`)) {
    return
  }
  const timer = setInterval(async () => {
    // An empty URL is this page, so no URL is built from the address bar
    const response = await fetch('').catch(() => null)
    if (response?.ok && !(await response.text()).includes(checkingAttribute)) {
      clearInterval(timer)
      window.location.reload()
    }
  }, checkEveryMs)
}

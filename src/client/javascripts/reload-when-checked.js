export const checkingAttribute = 'data-checking-upload'
export const checkEveryMs = 2000

/**
 * Reloads the "We're checking your file" page when the virus scan finishes:
 * fetches the page 2 seconds after each answer until it no longer has
 * checkingAttribute. Never two at once: the fetch that finds the scan done
 * files the submissions, which can take longer than 2 seconds.
 * Not a meta refresh, which fails WCAG 2.2.1.
 */
export function reloadWhenChecked() {
  if (!document.querySelector(`[${checkingAttribute}]`)) {
    return
  }
  const check = async () => {
    // An empty URL is this page, so no URL is built from the address bar
    const response = await fetch('').catch(() => null)
    if (response?.ok && !(await response.text()).includes(checkingAttribute)) {
      window.location.reload()
      return
    }
    setTimeout(check, checkEveryMs)
  }
  setTimeout(check, checkEveryMs)
}

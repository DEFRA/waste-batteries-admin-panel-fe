// Unit tests rely on config defaults. Drop auth values a developer's shell may
// export (e.g. a zsh plugin that loads .env), so results don't depend on it.
for (const key of Object.keys(process.env)) {
  if (
    /^(ENTRA_|SESSION_COOKIE_|CDP_UPLOADER_)|^(APP_BASE_URL|S3_ENDPOINT)$/.test(
      key
    )
  ) {
    delete process.env[key]
  }
}

// Required, with no default
process.env.OBLIGATIONS_API_URL = 'http://localhost:8087'
process.env.SUBMIT_API_URL = 'http://localhost:8086'

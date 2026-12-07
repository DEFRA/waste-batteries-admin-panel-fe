export function buildNavigation(request) {
  return [
    {
      text: 'Home',
      href: '/',
      current: request?.path === '/'
    },
    {
      text: 'About',
      href: '/about',
      current: request?.path === '/about'
    },
    {
      text: 'Obligation calculations',
      href: '/obligation-calculations',
      current: request?.path === '/obligation-calculations'
    },
    {
      text: 'Submission upsert',
      href: '/pom-submission-upsert',
      current: request?.path === '/pom-submission-upsert'
    },
    {
      text: 'Auth test',
      href: '/auth-test',
      current: request?.path === '/auth-test'
    }
  ]
}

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
      text: 'Obligations',
      href: '/obligations',
      current: request?.path?.startsWith('/obligations') ?? false
    },
    {
      text: 'Cases',
      href: '/cases',
      current: request?.path?.startsWith('/cases') ?? false
    },
    {
      text: 'Upload',
      href: '/upload',
      current: request?.path?.startsWith('/upload') ?? false
    },
    {
      text: 'Auth test',
      href: '/auth-test',
      current: request?.path === '/auth-test'
    }
  ]
}

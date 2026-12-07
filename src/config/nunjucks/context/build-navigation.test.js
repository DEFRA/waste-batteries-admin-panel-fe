import { buildNavigation } from './build-navigation.js'

function mockRequest(options) {
  return { ...options }
}

describe('#buildNavigation', () => {
  test('Should provide expected navigation details', () => {
    expect(
      buildNavigation(mockRequest({ path: '/non-existent-path' }))
    ).toEqual([
      {
        current: false,
        text: 'Home',
        href: '/'
      },
      {
        current: false,
        text: 'About',
        href: '/about'
      },
      {
        current: false,
        text: 'Obligation calculations',
        href: '/obligation-calculations'
      },
      {
        current: false,
        text: 'Submission upsert',
        href: '/pom-submission-upsert'
      },
      {
        current: false,
        text: 'Auth test',
        href: '/auth-test'
      }
    ])
  })

  test('Should provide expected highlighted navigation details', () => {
    expect(buildNavigation(mockRequest({ path: '/' }))).toEqual([
      {
        current: true,
        text: 'Home',
        href: '/'
      },
      {
        current: false,
        text: 'About',
        href: '/about'
      },
      {
        current: false,
        text: 'Obligation calculations',
        href: '/obligation-calculations'
      },
      {
        current: false,
        text: 'Submission upsert',
        href: '/pom-submission-upsert'
      },
      {
        current: false,
        text: 'Auth test',
        href: '/auth-test'
      }
    ])
  })
})

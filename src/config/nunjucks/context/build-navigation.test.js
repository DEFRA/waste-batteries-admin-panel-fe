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
        text: 'Obligations',
        href: '/obligations'
      },
      {
        current: false,
        text: 'Cases',
        href: '/cases'
      },
      {
        current: false,
        text: 'Upload',
        href: '/upload'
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
        text: 'Obligations',
        href: '/obligations'
      },
      {
        current: false,
        text: 'Cases',
        href: '/cases'
      },
      {
        current: false,
        text: 'Upload',
        href: '/upload'
      },
      {
        current: false,
        text: 'Auth test',
        href: '/auth-test'
      }
    ])
  })

  test('Should highlight Cases on the cases page', () => {
    const casesItem = buildNavigation(mockRequest({ path: '/cases' })).find(
      ({ text }) => text === 'Cases'
    )

    expect(casesItem.current).toBe(true)
  })

  test('Should highlight Obligations on an obligation page', () => {
    const obligationsItem = buildNavigation(
      mockRequest({ path: '/obligations/2027/abc' })
    ).find(({ text }) => text === 'Obligations')

    expect(obligationsItem.current).toBe(true)
  })
})

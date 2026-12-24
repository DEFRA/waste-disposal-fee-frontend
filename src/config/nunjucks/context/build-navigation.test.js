import { buildAccountNavigation, buildNavigation } from './build-navigation.js'

describe('#buildNavigation', () => {
  test('Should have no links, the service name links to the home page', () => {
    expect(buildNavigation({ path: '/' })).toEqual([])
  })
})

describe('#buildAccountNavigation', () => {
  test('Should show who is signed in and the sign out link', () => {
    expect(buildAccountNavigation('Test User')).toEqual([
      { text: 'Test User', visuallyHiddenText: 'Signed in as ' },
      { text: 'Sign out', href: '/Account/SignOut' }
    ])
  })

  test('Should be empty when nobody is signed in', () => {
    expect(buildAccountNavigation(undefined)).toEqual([])
  })
})

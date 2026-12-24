import { authPaths } from '#/server/auth/entra-id.js'

/**
 * Service navigation links. None yet: the service name already links to the
 * home page. Add links here as pages are added.
 */
export function buildNavigation(_request) {
  return []
}

/**
 * The account menu in the service navigation band: who is signed in, and the
 * way out. Empty when nobody is signed in, so the menu isn't shown.
 */
export function buildAccountNavigation(userName) {
  if (!userName) {
    return []
  }

  return [
    { text: userName, visuallyHiddenText: 'Signed in as ' },
    { text: 'Sign out', href: authPaths.signOut }
  ]
}

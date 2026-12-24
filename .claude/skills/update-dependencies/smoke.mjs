import fs from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright'

// Usage: BASE_URL=<frontend url> node smoke.mjs <label> [--sign-out]. Results go to shots/<label>/.
const label = process.argv[2]
const withSignOut = process.argv.includes('--sign-out')
const base = new URL(process.env.BASE_URL).origin
const maxPages = Number(process.env.MAX_PAGES || 50)
const dir = import.meta.dirname
const cookieFile = path.join(dir, 'cookies.json')
const out = path.join(dir, 'shots', label)
fs.mkdirSync(out, { recursive: true })

// Pages that differ only by an id, e.g. /runs/12 and /runs/13, are checked once
const pattern = (url) =>
  url.pathname.replace(/\/\d+(?=\/|$)/g, '/:id') +
  [...url.searchParams.keys()].sort().join('&')

const skip = (url) =>
  url.origin !== base ||
  /\/(auth|login|logout|sign-?out)\b/i.test(url.pathname) ||
  /\.(css|js|png|jpe?g|svg|ico|woff2?|csv|xlsx?|pdf|zip)$/i.test(url.pathname)

;(async () => {
  const ctx = await chromium.launchPersistentContext(
    path.join(dir, 'profile'),
    {
      headless: false,
      ignoreHTTPSErrors: true,
      viewport: { width: 1280, height: 900 }
    }
  )
  if (fs.existsSync(cookieFile)) {
    await ctx.addCookies(JSON.parse(fs.readFileSync(cookieFile, 'utf8')))
  }
  const page = ctx.pages()[0] || (await ctx.newPage())

  let current = null
  const problems = []
  const note = (text) => problems.push({ page: current, problem: text })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      note(`console: ${m.text()} ${m.location().url || ''}`)
    }
  })
  page.on('pageerror', (e) => note(`pageerror: ${e.message}`))
  page.on('response', (r) => {
    if (r.status() >= 400) {
      note(`${r.status()} ${r.url().replace(/\?.*/, '')}`)
    }
  })

  await page.goto(base + '/')
  await page.waitForURL((u) => u.href.startsWith(base), { timeout: 300000 })
  await page.waitForLoadState('networkidle')
  fs.writeFileSync(cookieFile, JSON.stringify(await ctx.cookies()), {
    mode: 0o600
  })

  const queue = [new URL(base + '/')]
  const seen = new Set()
  const pages = []
  while (queue.length && pages.length < maxPages) {
    const url = queue.shift()
    if (seen.has(pattern(url))) {
      continue
    }
    seen.add(pattern(url))
    current = url.pathname + url.search

    const resp = await page.goto(url.href)
    await page.waitForLoadState('networkidle')
    const name =
      current.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home'
    await page.screenshot({
      path: path.join(out, `${name}.png`),
      fullPage: true
    })
    pages.push({
      path: current,
      status: resp?.status() ?? null,
      title: await page.title(),
      h1: await page.locator('h1').allInnerTexts(),
      cssLoaded: await page.evaluate(() =>
        [...document.styleSheets].some((s) => {
          try {
            return s.cssRules.length > 50
          } catch {
            return false
          }
        })
      ),
      // GOV.UK Frontend marks each component it starts with data-<module>-init
      js: await page.evaluate(() => {
        const components = [
          ...document.querySelectorAll('[data-module^="govuk-"]')
        ]
        return {
          components: components.length,
          notStarted: components
            .filter((el) => !el.hasAttribute(`data-${el.dataset.module}-init`))
            .map((el) => el.dataset.module)
        }
      })
    })

    const links = await page
      .locator('a[href]')
      .evaluateAll((as) => as.map((a) => a.href))
    // GET forms with a select, like the financial year picker, are followed for each option
    const formLinks = await page.locator('form').evaluateAll((forms) =>
      forms
        .filter(
          (f) => (f.getAttribute('method') || 'get').toLowerCase() === 'get'
        )
        .flatMap((f) =>
          [...f.querySelectorAll('select[name]')].flatMap((s) =>
            [...s.options].map((o) => {
              const u = new URL(f.action)
              u.searchParams.set(s.name, o.value)
              return u.href
            })
          )
        )
    )
    for (const href of [...links, ...formLinks]) {
      const next = new URL(href)
      next.hash = ''
      if (!skip(next) && !seen.has(pattern(next))) {
        queue.push(next)
      }
    }
  }

  const result = { label, pages, notVisited: queue.length }

  if (withSignOut) {
    current = 'sign out'
    await page.goto(base + '/')
    const signOut = page.getByRole('link', { name: /sign out/i })
    if (await signOut.count()) {
      await signOut.first().click()
      await page
        .waitForURL(
          (u) => !u.href.startsWith(base) || /signed-out/.test(u.href),
          {
            timeout: 60000
          }
        )
        .catch(() => {})
      await page.waitForLoadState('networkidle').catch(() => {})
      result.afterSignOut = {
        url: page.url().replace(/\?.*/, ''),
        title: await page.title()
      }
      await page.screenshot({
        path: path.join(out, 'signed-out.png'),
        fullPage: true
      })
    } else {
      result.afterSignOut = 'no sign out link'
    }
  }

  result.problems = problems
  fs.writeFileSync(
    path.join(out, 'result.json'),
    JSON.stringify(result, null, 2)
  )
  console.log(JSON.stringify(result, null, 2))
  await ctx.close()
})().catch((e) => {
  console.error(e.message)
  process.exit(1)
})

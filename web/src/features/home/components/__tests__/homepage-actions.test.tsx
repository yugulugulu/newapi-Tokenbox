/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import assert from 'node:assert/strict'
import { after, describe, test } from 'node:test'

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { Window } from 'happy-dom'

const domWindow = new Window()
const domGlobals = [
  'window',
  'document',
  'navigator',
  'HTMLElement',
  'SVGElement',
  'Node',
  'Element',
  'Event',
  'CustomEvent',
  'MutationObserver',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'getComputedStyle',
  'customElements',
] as const

for (const key of domGlobals) {
  Object.defineProperty(globalThis, key, {
    configurable: true,
    value: domWindow[key],
  })
}

Object.defineProperty(globalThis, 'matchMedia', {
  configurable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false,
  }),
})

Object.defineProperty(globalThis, 'IntersectionObserver', {
  configurable: true,
  value: class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
})

const { act } = await import('react')
const { createRoot } = await import('react-dom/client')
const i18next = (await import('i18next')).default
const { initReactI18next } = await import('react-i18next')

await i18next.use(initReactI18next).init({
  lng: 'en',
  resources: {
    en: {
      translation: {
        'Go to Dashboard': 'Go to Dashboard',
        home: {
          tokenbox: {
            hero: {
              badge: 'One gateway',
              titleLine1: 'Open the box',
              titleLine2: 'Meet every model',
              description: 'A unified AI gateway.',
              newcomer: 'Claim newcomer benefits',
              pricing: 'View model pricing',
              docs: 'Configuration docs',
              models: 'Supported models',
            },
            status: {
              title: 'API status',
              operational: 'Operational',
              gateway: 'Gateway',
              models: 'Models',
            },
            onboarding: {
              title: 'Newcomer unboxing route',
              description: 'Complete your first request in four steps.',
              createKey: 'Create an API KEY~',
              benefit: 'New user credit',
              bannerTitle:
                'Sign up for test credits and connect your core Agents',
              benefitDescription: 'Import via CC Switch in one click.',
              step1Title: 'Sign up',
              step1Description: 'Join the community and claim $5.',
              step2Title: 'Install CC Switch',
              step2Description: 'Download the open-source desktop client.',
              step2Action: 'View installation guide below',
              step3Title: 'Create API Key',
              step3Description: 'Open API Keys to create a key.',
              step4Title: 'One-click import to CC Switch',
              step4Description: 'Click the CC Switch icon button in API Keys.',
            },
            ccswitch: {
              badge: 'Free & Open Source · MIT License · Windows & macOS',
              title: 'CC Switch Client Installation Guide',
              description: 'Download from the official page.',
              downloadCta: 'Download CC Switch from Official Page',
              winTitle: 'Windows Installation',
              winStep1: '1. Download the .msi or .exe installer.',
              winStep2: '2. Click More info -> Run anyway on SmartScreen.',
              winRequirement: 'Supported OS: Windows 10 / 11 (x64)',
              macTitle: 'macOS Installation',
              macStep1: '1. Download the .dmg or use Homebrew.',
              macStep2: '2. Click Open Anyway in Privacy & Security.',
              importTitle: 'One-Click Import After Install',
              importDescription: 'Click CC Switch icon button in API Keys.',
              importApps: 'Supports Claude Code · Codex · Gemini CLI',
              goToKeys: 'Go to API Keys',
            },
            community: {
              title: 'Join the TokenBox community',
              description: 'Share AI experiences.',
              feedbackTitle: 'Community Feedback',
              feedback1: 'Feedback 1',
              feedback2: 'Feedback 2',
              feedback3: 'Feedback 3',
              feedback1Author: 'Developer',
              feedback2Author: 'Product Manager',
              feedback3Author: 'Designer',
              step1: 'Join the community',
              step2: 'Contact customer service',
              step3: 'Redeem credits',
              redeem: 'Redeem Credits',
            },
          },
        },
      },
    },
  },
})

const { TokenBoxCCSwitchTutorial, CC_SWITCH_GUIDE_ID } =
  await import('../sections/tokenbox-ccswitch-tutorial')
const { TokenBoxCommunity } = await import('../sections/tokenbox-community')
const { TokenBoxHero } = await import('../sections/tokenbox-hero')
const { TokenBoxOnboarding } = await import('../sections/tokenbox-onboarding')
const reactTestGlobals = globalThis as typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean
}
reactTestGlobals.IS_REACT_ACT_ENVIRONMENT = true

async function renderHero(isAuthenticated: boolean) {
  const rootRoute = createRootRoute({
    component: () => (
      <TokenBoxHero
        docsUrl='https://docs.example.com/getting-started'
        isAuthenticated={isAuthenticated}
      />
    ),
  })
  const routes = ['pricing', 'sign-up', 'dashboard'].map((path) =>
    createRoute({
      getParentRoute: () => rootRoute,
      path,
      component: () => null,
    })
  )
  const router = createRouter({
    routeTree: rootRoute.addChildren(routes),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)

  await act(async () => {
    root.render(<RouterProvider router={router} />)
    await router.load()
  })

  return { container, root }
}

async function unmountHero(rendered: Awaited<ReturnType<typeof renderHero>>) {
  await act(async () => rendered.root.unmount())
  rendered.container.remove()
}

async function renderOnboardingWithTutorial() {
  const rootRoute = createRootRoute({
    component: () => (
      <>
        <TokenBoxOnboarding />
        <TokenBoxCCSwitchTutorial />
      </>
    ),
  })
  const keysRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: 'keys',
    component: () => null,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([keysRoute]),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)

  await act(async () => {
    root.render(<RouterProvider router={router} />)
    await router.load()
  })

  return { container, root }
}

function findLink(container: HTMLElement, label: string) {
  const link = [...container.querySelectorAll('a')].find((anchor) =>
    anchor.textContent?.includes(label)
  )
  assert.ok(link)
  return link
}

describe('TokenBox homepage actions', () => {
  after(() => {
    domWindow.close()
  })

  test('sends a new visitor to sign-up and exposes pricing and docs', async () => {
    const rendered = await renderHero(false)

    assert.equal(
      findLink(rendered.container, 'Claim newcomer benefits').getAttribute(
        'href'
      ),
      '/sign-up'
    )
    assert.equal(
      findLink(rendered.container, 'View model pricing').getAttribute('href'),
      '/pricing'
    )
    const docsLink = findLink(rendered.container, 'Configuration docs')
    assert.equal(
      docsLink.getAttribute('href'),
      'https://docs.example.com/getting-started'
    )
    assert.equal(docsLink.getAttribute('target'), '_blank')
    assert.equal(docsLink.getAttribute('rel'), 'noreferrer')
    assert.equal(rendered.container.textContent?.includes('API status'), false)
    const mascot = rendered.container.querySelector(
      '[aria-label="TokenBox mascot holding OpenAI and Claude logos"]'
    )
    assert.ok(mascot?.querySelector('[aria-label="OpenAI"] svg'))
    assert.ok(mascot?.querySelector('[aria-label="Claude"] svg'))
    assert.ok(rendered.container.querySelector('[aria-label="OpenAI"] svg'))
    assert.ok(rendered.container.querySelector('[aria-label="Claude"] svg'))

    await unmountHero(rendered)
  })

  test('sends an authenticated visitor to the dashboard', async () => {
    const rendered = await renderHero(true)

    assert.equal(
      findLink(rendered.container, 'Go to Dashboard').getAttribute('href'),
      '/dashboard'
    )

    await unmountHero(rendered)
  })

  test('links the onboarding action to API key creation, displays four steps with base URL, and scrolls to CC Switch guide on step 2 click', async () => {
    const rendered = await renderOnboardingWithTutorial()

    assert.equal(
      findLink(rendered.container, 'Create an API KEY~').getAttribute('href'),
      '/keys'
    )
    assert.equal(
      rendered.container.textContent?.includes('https://tokenbox.you/v1'),
      true
    )
    assert.equal(rendered.container.querySelectorAll('ol > li').length, 4)

    const guideSection = rendered.container.querySelector<HTMLElement>(
      `#${CC_SWITCH_GUIDE_ID}`
    )
    assert.ok(guideSection)
    let scrolledWith: ScrollIntoViewOptions | undefined
    guideSection.scrollIntoView = (
      options?: boolean | ScrollIntoViewOptions
    ) => {
      if (typeof options === 'object') scrolledWith = options
    }

    const step2Link = findLink(rendered.container, 'Install CC Switch')
    assert.equal(step2Link.getAttribute('href'), `#${CC_SWITCH_GUIDE_ID}`)
    await act(async () => {
      step2Link.click()
    })
    assert.deepEqual(scrolledWith, { behavior: 'smooth', block: 'start' })

    const downloadLink = findLink(
      rendered.container,
      'Download CC Switch from Official Page'
    )
    assert.equal(
      downloadLink.getAttribute('href'),
      'https://ccswitch.io/zh/download'
    )
    assert.equal(downloadLink.getAttribute('target'), '_blank')
    assert.equal(
      rendered.container.textContent?.includes('brew install --cask cc-switch'),
      true
    )
    assert.equal(
      findLink(rendered.container, 'Go to API Keys').getAttribute('href'),
      '/keys'
    )

    await unmountHero(rendered)
  })

  test('renders community QR card without the redeem credits button', async () => {
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)

    await act(async () => {
      root.render(<TokenBoxCommunity />)
    })

    assert.ok(
      container.querySelector('img[src="/images/tokenbox-qq-group-v2.png"]')
    )
    const callout = container.querySelector<HTMLElement>(
      '[data-community-steps-callout]'
    )
    assert.ok(callout)
    assert.equal(callout.classList.contains('mx-auto'), true)
    assert.equal(callout.classList.contains('ml-auto'), false)
    assert.equal(container.querySelector('a[href="/wallet"]'), null)
    assert.equal(container.textContent?.includes('Redeem Credits'), false)

    await act(async () => root.unmount())
    container.remove()
  })
})

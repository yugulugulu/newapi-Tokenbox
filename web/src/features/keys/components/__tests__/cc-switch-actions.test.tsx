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
import { after, afterEach, describe, test } from 'node:test'

import type { Row } from '@tanstack/react-table'
import { Window } from 'happy-dom'

const domWindow = new Window()
const domGlobals = [
  'window',
  'document',
  'navigator',
  'HTMLElement',
  'HTMLButtonElement',
  'HTMLInputElement',
  'SVGElement',
  'Node',
  'Element',
  'Event',
  'KeyboardEvent',
  'PointerEvent',
  'MouseEvent',
  'FocusEvent',
  'CustomEvent',
  'MutationObserver',
  'ResizeObserver',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'getComputedStyle',
] as const

for (const key of domGlobals) {
  Object.defineProperty(globalThis, key, {
    configurable: true,
    value: domWindow[key],
  })
}

const { act } = await import('react')
const { createRoot } = await import('react-dom/client')
const { createInstance } = await import('i18next')
const { I18nextProvider, initReactI18next } = await import('react-i18next')
const { QueryClient, QueryClientProvider } =
  await import('@tanstack/react-query')
const { TooltipProvider } = await import('@/components/ui/tooltip')
const { api } = await import('@/lib/api')
const { ApiKeysProvider } = await import('../api-keys-provider')
const { ApiKeysDialogs } = await import('../api-keys-dialogs')
const { DataTableRowActions } = await import('../data-table-row-actions')
const { CCSwitchDialog } = await import('../dialogs/cc-switch-dialog')

const i18n = createInstance()
await i18n.use(initReactI18next).init({
  lng: 'en',
  resources: {
    en: {
      translation: {
        Disable: 'Disable',
        Enable: 'Enable',
        Edit: 'Edit',
        'CC Switch': 'CC Switch',
        'Open menu': 'Open menu',
        'Copy Key': 'Copy Key',
        'Copy Connection Info': 'Copy Connection Info',
        Delete: 'Delete',
        'Import to CC Switch': 'Import to CC Switch',
        'Open CC Switch': 'Open CC Switch',
        Cancel: 'Cancel',
        Application: 'Application',
        Name: 'Name',
        'Primary Model': 'Primary Model',
        'Haiku Model': 'Haiku Model',
        'Sonnet Model': 'Sonnet Model',
        'Opus Model': 'Opus Model',
        'Select or enter model name': 'Select or enter model name',
        'No models found': 'No models found',
      },
    },
  },
})

const reactTestGlobals = globalThis as typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT?: boolean
}
reactTestGlobals.IS_REACT_ACT_ENVIRONMENT = true

const originalApiGet = api.get.bind(api)
const originalApiPost = api.post.bind(api)

function createMockApiKey(
  overrides: Partial<{
    id: number
    name: string
    group: string
    auto_groups: string[] | null
    model_limits_enabled: boolean
    model_limits: string
  }> = {}
) {
  return {
    id: overrides.id ?? 42,
    name: overrides.name ?? 'VIP Key',
    key: 'sk-ab****cd',
    status: 1,
    remain_quota: 1000,
    used_quota: 0,
    unlimited_quota: false,
    expired_time: -1,
    created_time: 1700000000,
    accessed_time: 0,
    group: overrides.group ?? 'vip',
    auto_groups: overrides.auto_groups ?? null,
    cross_group_retry: false,
    model_limits_enabled: overrides.model_limits_enabled ?? false,
    model_limits: overrides.model_limits ?? '',
    allow_ips: '',
  }
}

async function flushUi(rounds = 8) {
  for (let i = 0; i < rounds; i += 1) {
    await act(async () => {
      await Promise.resolve()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

describe('API keys CC Switch action and group-scoped models', () => {
  afterEach(() => {
    api.get = originalApiGet
    api.post = originalApiPost
    document.body.innerHTML = ''
  })

  after(() => {
    domWindow.close()
  })

  test('renders inline CC Switch logo button, omits CC Switch from overflow menu, and loads token group models on click', async () => {
    const requestedUrls: string[] = []
    api.post = (async (url: string) => {
      requestedUrls.push(`POST ${url}`)
      if (url === '/api/token/42/key') {
        return { data: { success: true, data: { key: 'real-vip-key' } } }
      }
      throw new Error(`Unexpected POST ${url}`)
    }) as typeof api.post

    api.get = (async (url: string) => {
      requestedUrls.push(`GET ${url}`)
      if (url === '/api/token/42/models') {
        return {
          data: {
            success: true,
            data: ['claude-vip-sonnet', 'claude-vip-opus'],
          },
        }
      }
      if (url === '/api/status') {
        return { data: { success: true, data: {} } }
      }
      return { data: { success: true, data: [] } }
    }) as typeof api.get

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const row = { original: createMockApiKey({ id: 42, group: 'vip' }) } as Row<
      ReturnType<typeof createMockApiKey>
    >
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)

    await act(async () => {
      root.render(
        <I18nextProvider i18n={i18n}>
          <QueryClientProvider client={queryClient}>
            <TooltipProvider>
              <ApiKeysProvider>
                <DataTableRowActions row={row} />
                <ApiKeysDialogs />
              </ApiKeysProvider>
            </TooltipProvider>
          </QueryClientProvider>
        </I18nextProvider>
      )
    })

    // Inline CC Switch logo button exists in row actions
    const ccSwitchButton = container.querySelector<HTMLButtonElement>(
      'button[aria-label="CC Switch"]'
    )
    assert.ok(ccSwitchButton)
    const logoImg = ccSwitchButton.querySelector<HTMLImageElement>(
      'img[src="/images/ccswitch-logo.png"]'
    )
    assert.ok(logoImg)

    // Overflow menu does not contain CC Switch
    const menuTrigger = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Open menu"]'
    )
    assert.ok(menuTrigger)
    await act(async () => {
      menuTrigger.click()
    })
    await flushUi()

    const menuItems = [
      ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ].map((el) => el.textContent?.trim())
    assert.equal(menuItems.includes('CC Switch'), false)

    // Clicking the inline CC Switch logo button resolves the key and queries token-scoped models
    await act(async () => {
      ccSwitchButton.click()
    })
    await flushUi()

    assert.equal(requestedUrls.includes('POST /api/token/42/key'), true)
    assert.equal(requestedUrls.includes('GET /api/token/42/models'), true)
    assert.equal(requestedUrls.includes('GET /api/user/models'), false)
    assert.equal(
      document.body.textContent?.includes('Import to CC Switch'),
      true
    )

    await act(async () => root.unmount())
    queryClient.clear()
  })

  test('CCSwitchDialog queries models per API key and shows only the active key group models', async () => {
    const requestedUrls: string[] = []
    api.get = (async (url: string) => {
      requestedUrls.push(url)
      if (url === '/api/token/10/models') {
        return { data: { success: true, data: ['claude-group-a'] } }
      }
      if (url === '/api/token/20/models') {
        return { data: { success: true, data: ['gpt-group-b'] } }
      }
      throw new Error(`Unexpected GET ${url}`)
    }) as typeof api.get

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    const keyA = createMockApiKey({ id: 10, name: 'Key A', group: 'group-a' })
    const keyB = createMockApiKey({ id: 20, name: 'Key B', group: 'group-b' })
    const container = document.createElement('div')
    document.body.append(container)
    const root = createRoot(container)

    const renderDialog = async (activeKey: typeof keyA) => {
      await act(async () => {
        root.render(
          <I18nextProvider i18n={i18n}>
            <QueryClientProvider client={queryClient}>
              <CCSwitchDialog
                open
                onOpenChange={() => {}}
                tokenKey='sk-test-token'
                apiKey={activeKey}
              />
            </QueryClientProvider>
          </I18nextProvider>
        )
      })
      await flushUi()
    }

    await renderDialog(keyA)
    assert.deepEqual(requestedUrls, ['/api/token/10/models'])

    const openPrimaryCombobox = async () => {
      const inputs = document.querySelectorAll<HTMLInputElement>(
        'input[placeholder="Select or enter model name"]'
      )
      assert.ok(inputs.length > 0)
      await act(async () => {
        inputs[0].focus()
        inputs[0].click()
      })
      await flushUi()
    }

    await openPrimaryCombobox()
    assert.equal(document.body.textContent?.includes('claude-group-a'), true)
    assert.equal(document.body.textContent?.includes('gpt-group-b'), false)

    await renderDialog(keyB)
    assert.deepEqual(requestedUrls, [
      '/api/token/10/models',
      '/api/token/20/models',
    ])

    await openPrimaryCombobox()
    assert.equal(document.body.textContent?.includes('gpt-group-b'), true)
    assert.equal(document.body.textContent?.includes('claude-group-a'), false)

    await act(async () => root.unmount())
    queryClient.clear()
  })
})

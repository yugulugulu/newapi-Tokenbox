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
import { Link } from '@tanstack/react-router'
import { ArrowRight, ArrowUpRight, Check, Copy, Download } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AnimateInView } from '@/components/animate-in-view'
import { Button } from '@/components/ui/button'
import { copyToClipboard } from '@/lib/copy-to-clipboard'

export const CC_SWITCH_GUIDE_ID = 'cc-switch-guide'

const CC_SWITCH_DOWNLOAD_URL = 'https://ccswitch.io/zh/download'
const HOMEBREW_INSTALL_COMMAND = 'brew install --cask cc-switch'

export function TokenBoxCCSwitchTutorial() {
  const { t } = useTranslation()
  const [copiedBrew, setCopiedBrew] = useState(false)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    return () => clearTimeout(copyTimerRef.current)
  }, [])

  const handleCopyBrew = async () => {
    const ok = await copyToClipboard(HOMEBREW_INSTALL_COMMAND)
    if (!ok) return
    setCopiedBrew(true)
    clearTimeout(copyTimerRef.current)
    copyTimerRef.current = setTimeout(() => setCopiedBrew(false), 1800)
  }

  return (
    <section
      id={CC_SWITCH_GUIDE_ID}
      className='bg-background scroll-mt-24 px-5 pb-20 sm:px-8 lg:px-10'
    >
      <AnimateInView className='border-border bg-card relative mx-auto max-w-7xl overflow-hidden rounded-2xl border p-7 shadow-[0_18px_50px_rgba(32,100,170,0.09)] sm:p-10 dark:shadow-[0_18px_50px_rgba(0,0,0,0.22)]'>
        <div
          aria-hidden='true'
          className='border-primary/10 pointer-events-none absolute -top-8 right-12 size-24 rotate-12 rounded-2xl border-[14px]'
        />

        <div className='border-border/80 relative z-10 flex flex-col justify-between gap-6 border-b pb-7 lg:flex-row lg:items-center'>
          <div className='max-w-2xl'>
            <div className='border-border bg-muted/60 text-muted-foreground mb-3 inline-flex flex-wrap items-center gap-2 rounded-full border px-3.5 py-1 text-xs font-semibold'>
              <img
                src='/images/ccswitch-logo.png'
                alt=''
                aria-hidden='true'
                className='size-3.5 shrink-0 object-contain'
              />
              <span>{t('home.tokenbox.ccswitch.badge')}</span>
              <span className='text-border' aria-hidden='true'>
                |
              </span>
              <a
                href={CC_SWITCH_DOWNLOAD_URL}
                target='_blank'
                rel='noopener noreferrer'
                className='text-primary font-mono hover:underline'
              >
                ccswitch.io/zh/download
              </a>
            </div>
            <h2 className='text-3xl font-black sm:text-4xl'>
              {t('home.tokenbox.ccswitch.title')}
            </h2>
            <p className='text-muted-foreground mt-3 text-base leading-7 sm:text-lg'>
              {t('home.tokenbox.ccswitch.description')}
            </p>
          </div>

          <div className='flex flex-col items-start gap-2 lg:items-end'>
            <Button
              className='h-12 rounded-xl px-6 text-sm font-bold shadow-[0_10px_24px_rgba(8,123,255,0.25)]'
              render={
                <a
                  href={CC_SWITCH_DOWNLOAD_URL}
                  target='_blank'
                  rel='noopener noreferrer'
                />
              }
            >
              <Download className='size-4' aria-hidden='true' />
              {t('home.tokenbox.ccswitch.downloadCta')}
              <ArrowUpRight className='size-4' aria-hidden='true' />
            </Button>
            <span className='text-muted-foreground text-xs'>
              {t('home.tokenbox.ccswitch.badge')}
            </span>
          </div>
        </div>

        <div className='relative z-10 mt-7 grid items-stretch gap-5 lg:grid-cols-3'>
          {/* Windows Installation */}
          <div className='border-border/70 bg-muted/45 flex flex-col justify-between rounded-xl border p-6'>
            <div className='space-y-3'>
              <div className='flex items-center justify-between gap-2'>
                <span className='inline-flex items-center gap-2 text-sm font-bold'>
                  <svg
                    className='text-primary size-4 shrink-0'
                    viewBox='0 0 16 16'
                    fill='currentColor'
                    aria-hidden='true'
                  >
                    <path d='M0 2.3l6.5-.9v6.2H0V2.3zm7.3-1L16 0v7.6H7.3V1.3zM0 8.4h6.5v6.2L0 13.7V8.4zm7.3 0H16V16l-8.7-1.3V8.4z' />
                  </svg>
                  <span>{t('home.tokenbox.ccswitch.winTitle')}</span>
                </span>
                <span className='border-border bg-background text-muted-foreground rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold'>
                  .msi / .exe
                </span>
              </div>
              <ul className='text-muted-foreground space-y-2 text-xs leading-6 sm:text-sm'>
                <li>{t('home.tokenbox.ccswitch.winStep1')}</li>
                <li>{t('home.tokenbox.ccswitch.winStep2')}</li>
              </ul>
            </div>
            <div className='border-border/70 text-muted-foreground mt-4 border-t pt-3 text-xs'>
              {t('home.tokenbox.ccswitch.winRequirement')}
            </div>
          </div>

          {/* macOS Installation */}
          <div className='border-border/70 bg-muted/45 flex flex-col justify-between rounded-xl border p-6'>
            <div className='space-y-3'>
              <div className='flex items-center justify-between gap-2'>
                <span className='inline-flex items-center gap-2 text-sm font-bold'>
                  <svg
                    className='text-foreground size-4 shrink-0'
                    viewBox='0 0 16 16'
                    fill='currentColor'
                    aria-hidden='true'
                  >
                    <path d='M11.182.008C11.148-.03 9.923.023 8.857 1.18c-1.066 1.156-.902 2.482-.878 2.516.024.034 1.52.087 2.475-1.258.955-1.345.762-2.391.728-2.43zm3.314 11.733c-.048-.096-2.325-1.234-2.113-3.422.212-2.189 1.675-2.789 1.698-2.854.023-.065-.597-.79-1.254-1.157a3.692 3.692 0 00-1.563-.434c-.108-.003-.483-.095-1.254.116-.508.139-1.653.589-1.968.607-.316.018-1.256-.522-2.267-.665-.647-.125-1.333.131-1.824.328-.49.196-1.422.754-2.074 2.237-.652 1.482-.311 3.83-.067 4.56.244.729.625 1.924 1.273 2.796.576.984 1.34 1.667 1.659 1.899.319.232 1.219.386 1.843.067.502-.308 1.408-.485 1.766-.472.357.013 1.061.154 1.782.539.571.197 1.111.115 1.652-.105.541-.221 1.324-1.059 2.238-2.758.347-.79.505-1.217.473-1.282z' />
                  </svg>
                  <span>{t('home.tokenbox.ccswitch.macTitle')}</span>
                </span>
                <span className='border-border bg-background text-muted-foreground rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold'>
                  .dmg / Homebrew
                </span>
              </div>
              <ul className='text-muted-foreground space-y-2 text-xs leading-6 sm:text-sm'>
                <li>{t('home.tokenbox.ccswitch.macStep1')}</li>
                <li>{t('home.tokenbox.ccswitch.macStep2')}</li>
              </ul>
            </div>
            <div className='border-border bg-background mt-4 flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5'>
              <code className='truncate font-mono text-xs'>
                {HOMEBREW_INSTALL_COMMAND}
              </code>
              <button
                type='button'
                onClick={handleCopyBrew}
                className='bg-muted text-primary hover:bg-primary/10 inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition-colors'
              >
                {copiedBrew ? (
                  <Check className='size-3.5' aria-hidden='true' />
                ) : (
                  <Copy className='size-3.5' aria-hidden='true' />
                )}
                <span>{copiedBrew ? t('Copied') : t('Copy')}</span>
              </button>
            </div>
          </div>

          {/* One-Click Import */}
          <div className='border-primary/25 bg-primary/[0.05] dark:bg-primary/10 flex flex-col justify-between rounded-xl border p-6'>
            <div className='space-y-3'>
              <div className='flex items-center justify-between gap-2'>
                <span className='inline-flex items-center gap-2 text-sm font-bold'>
                  <img
                    src='/images/ccswitch-logo.png'
                    alt=''
                    aria-hidden='true'
                    className='size-4 shrink-0 object-contain'
                  />
                  <span>{t('home.tokenbox.ccswitch.importTitle')}</span>
                </span>
                <span className='rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400'>
                  ccswitch://
                </span>
              </div>
              <p className='text-muted-foreground text-xs leading-6 sm:text-sm'>
                {t('home.tokenbox.ccswitch.importDescription')}
              </p>
            </div>
            <div className='border-primary/15 mt-4 flex items-center justify-between gap-2 border-t pt-3 text-xs'>
              <span className='text-muted-foreground font-medium'>
                {t('home.tokenbox.ccswitch.importApps')}
              </span>
              <Link
                to='/keys'
                className='text-primary inline-flex shrink-0 items-center gap-1 font-bold hover:underline'
              >
                {t('home.tokenbox.ccswitch.goToKeys')}
                <ArrowRight className='size-3.5' aria-hidden='true' />
              </Link>
            </div>
          </div>
        </div>
      </AnimateInView>
    </section>
  )
}

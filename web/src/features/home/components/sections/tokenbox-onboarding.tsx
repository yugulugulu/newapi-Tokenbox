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
import {
  ArrowDown,
  ArrowRight,
  CircleUserRound,
  Download,
  KeyRound,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AnimateInView } from '@/components/animate-in-view'
import { Button } from '@/components/ui/button'

import { CC_SWITCH_GUIDE_ID } from './tokenbox-ccswitch-tutorial'

const TOKENBOX_BASE_URL = 'https://tokenbox.you/v1'

export function TokenBoxOnboarding() {
  const { t } = useTranslation()

  const handleScrollToCCSwitch = (
    event: React.MouseEvent<HTMLAnchorElement>
  ) => {
    const target = document.getElementById(CC_SWITCH_GUIDE_ID)
    if (!target) return
    event.preventDefault()
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'start',
    })
  }

  return (
    <section className='bg-background px-5 py-20 sm:px-8 lg:px-10'>
      <div className='mx-auto max-w-7xl'>
        <AnimateInView className='mb-9 flex flex-col justify-between gap-5 sm:flex-row sm:items-end'>
          <div>
            <h2 className='text-3xl font-black sm:text-4xl'>
              {t('home.tokenbox.onboarding.title')}
            </h2>
            <p className='text-muted-foreground mt-3 text-base sm:text-lg'>
              {t('home.tokenbox.onboarding.description')}
            </p>
          </div>
          <Button
            className='h-11 self-start rounded-xl px-4 sm:self-auto'
            render={<Link to='/keys' />}
          >
            <KeyRound className='size-4' aria-hidden='true' />
            {t('home.tokenbox.onboarding.createKey')}
            <ArrowRight className='size-4' aria-hidden='true' />
          </Button>
        </AnimateInView>

        <AnimateInView className='border-border bg-card grid overflow-hidden rounded-2xl border shadow-[0_18px_50px_rgba(32,100,170,0.09)] lg:grid-cols-[320px_1fr] dark:shadow-[0_18px_50px_rgba(0,0,0,0.22)]'>
          <div className='relative isolate flex min-h-60 flex-col justify-between overflow-hidden bg-[#087bff] p-7 text-white'>
            <div
              aria-hidden='true'
              className='absolute -top-10 -right-10 -z-10 size-44 rotate-12 rounded-3xl border-[22px] border-white/12'
            />
            <div
              aria-hidden='true'
              className='absolute top-16 left-8 -z-10 size-16 -rotate-12 rounded-xl border-[10px] border-white/12'
            />
            <div>
              <span className='inline-flex items-center rounded-full bg-white/18 px-3 py-1 text-xs font-semibold shadow-inner'>
                {t('home.tokenbox.onboarding.benefit')}
              </span>
              <p className='mt-4 text-2xl leading-snug font-black'>
                {t('home.tokenbox.onboarding.bannerTitle')}
              </p>
              <p className='mt-2.5 text-sm leading-6 text-blue-50'>
                {t('home.tokenbox.onboarding.benefitDescription')}
              </p>
            </div>

            <div className='mt-6 flex items-center justify-between gap-2 rounded-xl bg-white/15 px-3.5 py-2.5 font-mono text-xs'>
              <span className='text-blue-100'>BASE_URL</span>
              <span className='truncate font-semibold text-white'>
                {TOKENBOX_BASE_URL}
              </span>
            </div>
          </div>

          <ol className='relative grid gap-0 sm:grid-cols-2 xl:grid-cols-4'>
            {/* Step 01: Sign up */}
            <li className='relative flex min-h-64 flex-col items-center px-5 py-8 text-center'>
              <div
                aria-hidden='true'
                className='border-primary/50 absolute top-1/2 right-0 hidden w-1/6 translate-x-1/2 border-t-2 border-dashed xl:block'
              />
              <span className='absolute top-6 flex size-9 items-center justify-center rounded-full bg-cyan-500 text-sm font-black text-white shadow-lg'>
                01
              </span>
              <div className='bg-muted text-primary mt-8 flex size-16 items-center justify-center rounded-2xl border shadow-sm'>
                <CircleUserRound className='size-8' aria-hidden='true' />
              </div>
              <h3 className='mt-4 text-base font-extrabold'>
                {t('home.tokenbox.onboarding.step1Title')}
              </h3>
              <p className='text-muted-foreground mt-1.5 text-xs leading-5'>
                {t('home.tokenbox.onboarding.step1Description')}
              </p>
            </li>

            {/* Step 02: Install CC Switch (scrolls to #cc-switch-guide) */}
            <li className='relative flex min-h-64 flex-col items-center p-3 text-center'>
              <div
                aria-hidden='true'
                className='border-primary/50 absolute top-1/2 right-0 hidden w-1/6 translate-x-1/2 border-t-2 border-dashed xl:block'
              />
              <a
                href={`#${CC_SWITCH_GUIDE_ID}`}
                onClick={handleScrollToCCSwitch}
                className='border-primary/25 bg-primary/[0.04] hover:border-primary/60 hover:bg-primary/[0.08] dark:bg-primary/10 dark:hover:bg-primary/15 focus-visible:ring-ring group relative flex h-full w-full flex-col items-center rounded-xl border px-3 py-5 transition-colors focus-visible:ring-2 focus-visible:outline-none'
              >
                <span className='absolute top-3 flex size-9 items-center justify-center rounded-full bg-rose-500 text-sm font-black text-white shadow-lg'>
                  02
                </span>
                <div className='bg-background text-primary mt-8 flex size-16 items-center justify-center rounded-2xl border shadow-sm'>
                  <Download className='size-8' aria-hidden='true' />
                </div>
                <h3 className='group-hover:text-primary mt-4 text-base font-extrabold transition-colors'>
                  {t('home.tokenbox.onboarding.step2Title')}
                </h3>
                <p className='text-muted-foreground mt-1.5 text-xs leading-5'>
                  {t('home.tokenbox.onboarding.step2Description')}
                </p>
                <span className='text-primary mt-auto inline-flex items-center gap-1 pt-3 text-xs font-bold group-hover:underline'>
                  <span>{t('home.tokenbox.onboarding.step2Action')}</span>
                  <ArrowDown
                    className='size-3.5 transition-transform group-hover:translate-y-0.5'
                    aria-hidden='true'
                  />
                </span>
              </a>
            </li>

            {/* Step 03: Create API Key */}
            <li className='relative flex min-h-64 flex-col items-center px-5 py-8 text-center'>
              <div
                aria-hidden='true'
                className='border-primary/50 absolute top-1/2 right-0 hidden w-1/6 translate-x-1/2 border-t-2 border-dashed xl:block'
              />
              <span className='absolute top-6 flex size-9 items-center justify-center rounded-full bg-amber-400 text-sm font-black text-white shadow-lg'>
                03
              </span>
              <div className='bg-muted text-primary mt-8 flex size-16 items-center justify-center rounded-2xl border shadow-sm'>
                <KeyRound className='size-8' aria-hidden='true' />
              </div>
              <h3 className='mt-4 text-base font-extrabold'>
                {t('home.tokenbox.onboarding.step3Title')}
              </h3>
              <p className='text-muted-foreground mt-1.5 text-xs leading-5'>
                {t('home.tokenbox.onboarding.step3Description')}
              </p>
            </li>

            {/* Step 04: One-click import to CC Switch */}
            <li className='relative flex min-h-64 flex-col items-center px-5 py-8 text-center'>
              <span className='absolute top-6 flex size-9 items-center justify-center rounded-full bg-emerald-500 text-sm font-black text-white shadow-lg'>
                04
              </span>
              <div className='bg-muted mt-8 flex size-16 items-center justify-center rounded-2xl border shadow-sm'>
                <img
                  src='/images/ccswitch-logo.png'
                  alt=''
                  aria-hidden='true'
                  className='size-8 object-contain'
                />
              </div>
              <h3 className='mt-4 text-base font-extrabold'>
                {t('home.tokenbox.onboarding.step4Title')}
              </h3>
              <p className='text-muted-foreground mt-1.5 text-xs leading-5'>
                {t('home.tokenbox.onboarding.step4Description')}
              </p>
            </li>
          </ol>
        </AnimateInView>
      </div>
    </section>
  )
}

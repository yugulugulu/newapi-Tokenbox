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
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Check, Copy, Gift, Users, X } from 'lucide-react'
import { MotionConfig, motion } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { getCurrentLotteries, getLotteryPromo } from '@/features/lottery/api'
import { LOTTERY_FONT_STACK } from '@/features/lottery/lib/wheel'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { useStatus } from '@/hooks/use-status'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

import { COMMUNITY_QQ_GROUP } from '../constants'

const PROMO_DISMISSED_KEY = 'tokenbox-first-recharge-promo-dismissed'
const CARD_CLASS =
  'pointer-events-auto rounded-[22px] bg-white/85 shadow-[0_18px_50px_-16px_rgba(0,0,0,0.35)] ring-1 ring-black/5 backdrop-blur-xl dark:bg-neutral-900/85 dark:ring-white/10'
// Cards drop in from the upper right, just below the fixed site header.
const SLIDE_IN = { opacity: 0, x: 48, y: -12 }
const SETTLED = { opacity: 1, x: 0, y: 0 }

function formatYuan(minor: number) {
  return `¥${(minor / 100).toFixed(2)}`
}

function readPromoDismissed() {
  try {
    return window.sessionStorage.getItem(PROMO_DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

type PromoAction = 'signup' | 'recharge' | 'draw'

interface PromoView {
  name: string
  minRechargeMinor: number
  days: number
  topPrize: string
  action: PromoAction
  rechargedMinor?: number
  deadline?: number
}

/**
 * Homepage side cards: an always-on QQ group card that invites everyone to
 * the community, plus a dismissible first-recharge promo for visitors and new
 * users while a first-recharge campaign is open.
 */
export function HomeSideCards() {
  const { t } = useTranslation()
  const { status } = useStatus()
  const isAuthenticated = useAuthStore((s) => !!s.auth.user)
  const lotteryEnabled = status?.lottery_enabled === true
  const [promoDismissed, setPromoDismissed] = useState(readPromoDismissed)
  const { copiedText, copyToClipboard } = useCopyToClipboard({
    successMessage: t('Group number copied'),
  })
  const copied = copiedText === COMMUNITY_QQ_GROUP

  // Visitors only see the public summary; signed-in users get their own
  // first-recharge progress so the card disappears once they no longer qualify.
  const { data: publicPromo } = useQuery({
    queryKey: ['lottery-promo'],
    queryFn: async () => (await getLotteryPromo()).data?.campaigns[0] ?? null,
    enabled: lotteryEnabled && !isAuthenticated,
    staleTime: 60_000,
  })
  const { data: userLotteries } = useQuery({
    queryKey: ['lottery-current', 'home'],
    queryFn: async () => (await getCurrentLotteries()).data?.campaigns ?? [],
    enabled: lotteryEnabled && isAuthenticated,
    staleTime: 30_000,
  })

  let promo: PromoView | null = null
  if (!isAuthenticated && publicPromo) {
    promo = {
      name: publicPromo.name,
      minRechargeMinor: publicPromo.min_recharge_minor,
      days: publicPromo.recharge_window_days,
      topPrize: publicPromo.top_prize_name,
      action: 'signup',
    }
  } else if (isAuthenticated && userLotteries) {
    const item = userLotteries.find(
      (entry) =>
        entry.campaign.type === 'first_recharge' &&
        (entry.state.first_recharge_status === 'none' ||
          entry.state.first_recharge_status === 'in_progress' ||
          entry.state.remaining > 0)
    )
    if (item) {
      const top = item.campaign.prizes.reduce(
        (best, prize) => (prize.quota > best.quota ? prize : best),
        item.campaign.prizes[0]
      )
      promo = {
        name: item.campaign.name,
        minRechargeMinor: item.campaign.min_recharge_minor,
        days: item.campaign.recharge_window_days,
        topPrize: top?.name ?? '',
        action: item.state.remaining > 0 ? 'draw' : 'recharge',
        rechargedMinor:
          item.state.first_recharge_status === 'in_progress'
            ? item.state.recharged_minor
            : undefined,
        deadline: item.state.first_recharge_deadline,
      }
    }
  }
  const showPromo = promo !== null && !promoDismissed

  const dismissPromo = () => {
    setPromoDismissed(true)
    // Visitors are asked once per browsing session; signed-in new users see
    // it again on their next visit until they qualify.
    if (!isAuthenticated) {
      try {
        window.sessionStorage.setItem(PROMO_DISMISSED_KEY, '1')
      } catch {
        // Storage may be unavailable (private mode); dismiss for this view only.
      }
    }
  }

  let ruleText = t('Your first recharge earns 1 draw')
  if (promo && promo.minRechargeMinor > 0) {
    const amount = formatYuan(promo.minRechargeMinor)
    ruleText =
      promo.days > 0
        ? t(
            'Recharge {{amount}} in total within {{days}} days of your first recharge to earn 1 draw',
            { amount, days: promo.days }
          )
        : t(
            'Recharge {{amount}} in total after your first recharge to earn 1 draw',
            { amount }
          )
  }

  const actionLabel = {
    signup: t('Sign up to claim'),
    recharge: t('Go recharge'),
    draw: t('Draw now'),
  }
  const actionTarget = promo?.action === 'signup' ? '/sign-up' : '/wallet'

  return (
    <MotionConfig reducedMotion='user'>
      <div
        className='pointer-events-none fixed right-3 bottom-3 z-40 flex w-[min(340px,calc(100vw-1.5rem))] flex-col items-end gap-3 sm:top-[76px] sm:right-5 sm:bottom-auto'
        style={{ fontFamily: LOTTERY_FONT_STACK }}
      >
        {/* QQ group: always visible as the community entry point */}
        <motion.section
          aria-label={t('Join the TokenBox QQ group')}
          initial={SLIDE_IN}
          animate={SETTLED}
          transition={{
            type: 'spring',
            stiffness: 260,
            damping: 26,
            delay: showPromo ? 2.2 : 1.2,
          }}
          className={cn(CARD_CLASS, 'w-full p-4 max-sm:hidden')}
        >
          <div className='flex items-start gap-3'>
            <div className='flex size-10 shrink-0 items-center justify-center rounded-full bg-[#007AFF]/10 text-[#007AFF]'>
              <Users className='size-5' strokeWidth={2} />
            </div>
            <div className='min-w-0'>
              <p className='text-[15px] font-semibold tracking-tight text-neutral-900 dark:text-white'>
                {t('Join the TokenBox QQ group')}
              </p>
              <p className='mt-0.5 text-[12px] text-neutral-500 dark:text-neutral-400'>
                {t('Model updates · Deals · Tech support')}
              </p>
            </div>
          </div>
          <div className='mt-3 flex items-center justify-between gap-2 rounded-2xl bg-neutral-100 py-1.5 pr-1.5 pl-3.5 dark:bg-white/[0.07]'>
            <div className='flex items-baseline gap-2'>
              <span className='text-[11px] font-medium text-neutral-500 dark:text-neutral-400'>
                {t('QQ group')}
              </span>
              <span className='text-[17px] font-semibold tracking-wide text-neutral-900 tabular-nums dark:text-white'>
                {COMMUNITY_QQ_GROUP}
              </span>
            </div>
            <button
              type='button'
              onClick={() => void copyToClipboard(COMMUNITY_QQ_GROUP)}
              className='flex h-8 items-center gap-1 rounded-full bg-neutral-900 px-3 text-[12px] font-semibold text-white transition hover:bg-neutral-800 active:scale-95 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200'
            >
              {copied ? (
                <Check className='size-3.5' />
              ) : (
                <Copy className='size-3.5' />
              )}
              {copied ? t('Copied') : t('Copy')}
            </button>
          </div>
        </motion.section>

        {/* Narrow screens: a compact pill keeps the entry without covering content */}
        <motion.button
          type='button'
          initial={SLIDE_IN}
          animate={SETTLED}
          transition={{
            type: 'spring',
            stiffness: 260,
            damping: 26,
            delay: 1.2,
          }}
          onClick={() => void copyToClipboard(COMMUNITY_QQ_GROUP)}
          aria-label={t('Copy QQ group number {{number}}', {
            number: COMMUNITY_QQ_GROUP,
          })}
          className={cn(
            CARD_CLASS,
            'order-last flex items-center gap-2 rounded-full py-2 pr-3 pl-2.5 text-[13px] sm:hidden'
          )}
        >
          <Users className='size-4 text-[#007AFF]' />
          <span className='text-neutral-500 dark:text-neutral-400'>
            {t('QQ group')}
          </span>
          <span className='font-semibold text-neutral-900 tabular-nums dark:text-white'>
            {COMMUNITY_QQ_GROUP}
          </span>
          {copied ? (
            <Check className='size-3.5 text-[#34C759]' />
          ) : (
            <Copy className='size-3.5 text-neutral-400' />
          )}
        </motion.button>

        {showPromo && promo ? (
          <motion.section
            aria-label={promo.name}
            initial={SLIDE_IN}
            animate={SETTLED}
            transition={{
              type: 'spring',
              stiffness: 260,
              damping: 26,
              delay: 1.2,
            }}
            className={cn(CARD_CLASS, 'relative w-full p-4')}
          >
            <button
              type='button'
              onClick={dismissPromo}
              aria-label={t('Close')}
              className='absolute top-3 right-3 flex size-7 items-center justify-center rounded-full text-neutral-400 transition hover:bg-black/5 hover:text-neutral-700 dark:hover:bg-white/10 dark:hover:text-neutral-200'
            >
              <X className='size-4' />
            </button>
            <div className='flex items-start gap-3 pr-6'>
              <div className='lottery-swing flex size-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#FF2D55] via-[#FF9500] to-[#FFCC00] text-white shadow-[0_8px_20px_-8px_rgba(255,45,85,0.7)]'>
                <Gift className='size-5' strokeWidth={2} />
              </div>
              <div className='min-w-0'>
                <p className='text-[11px] font-semibold tracking-[0.14em] text-[#FF2D55] uppercase'>
                  {t('New user exclusive')}
                </p>
                <p className='truncate text-[15px] font-semibold tracking-tight text-neutral-900 dark:text-white'>
                  {promo.name}
                </p>
              </div>
            </div>
            <p className='mt-2.5 text-[13px] leading-relaxed text-neutral-600 dark:text-neutral-300'>
              {ruleText}
            </p>
            {promo.topPrize ? (
              <p className='mt-1 text-[13px] font-semibold text-[#FF2D55]'>
                {t('Win up to "{{prize}}"', { prize: promo.topPrize })}
              </p>
            ) : null}
            {promo.rechargedMinor !== undefined &&
            promo.minRechargeMinor > 0 ? (
              <div className='mt-2.5 space-y-1.5'>
                <div className='flex justify-between text-[12px] text-neutral-500 dark:text-neutral-400'>
                  <span>{t('Recharged since your first recharge')}</span>
                  <span className='font-medium text-neutral-900 tabular-nums dark:text-white'>
                    {formatYuan(promo.rechargedMinor)} /{' '}
                    {formatYuan(promo.minRechargeMinor)}
                  </span>
                </div>
                <div className='h-1 overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/10'>
                  <div
                    className='h-full rounded-full bg-[#007AFF]'
                    style={{
                      width: `${Math.min(100, (promo.rechargedMinor / promo.minRechargeMinor) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            ) : null}
            <Link
              to={actionTarget}
              className='mt-3.5 flex h-10 w-full items-center justify-center rounded-full bg-neutral-900 text-[14px] font-semibold text-white transition hover:bg-neutral-800 active:scale-[0.98] dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200'
            >
              {actionLabel[promo.action]}
            </Link>
          </motion.section>
        ) : null}
      </div>
    </MotionConfig>
  )
}

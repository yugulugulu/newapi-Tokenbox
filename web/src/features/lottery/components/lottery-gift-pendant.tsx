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
import { useTranslation } from 'react-i18next'

import { cn } from '@/lib/utils'

const SPARKLES = [
  { className: 'top-[52%] -left-3 size-3', delay: '0s' },
  { className: 'top-[64%] -right-4 size-4', delay: '0.5s' },
  { className: 'top-[88%] -left-2 size-2.5', delay: '1s' },
  { className: 'top-[46%] right-1 size-2', delay: '1.3s' },
]

function GiftBox({ idPrefix }: { idPrefix: string }) {
  return (
    <svg viewBox='0 0 96 96' className='size-full' aria-hidden='true'>
      <defs>
        <linearGradient id={`${idPrefix}-body`} x1='0' y1='0' x2='1' y2='1'>
          <stop offset='0%' stopColor='#fb7185' />
          <stop offset='55%' stopColor='#e11d48' />
          <stop offset='100%' stopColor='#9f1239' />
        </linearGradient>
        <linearGradient id={`${idPrefix}-lid`} x1='0' y1='0' x2='1' y2='0'>
          <stop offset='0%' stopColor='#fda4af' />
          <stop offset='100%' stopColor='#f43f5e' />
        </linearGradient>
        <linearGradient id={`${idPrefix}-gold`} x1='0' y1='0' x2='0' y2='1'>
          <stop offset='0%' stopColor='#fde68a' />
          <stop offset='100%' stopColor='#f59e0b' />
        </linearGradient>
      </defs>
      {/* bow */}
      <path
        d='M48 30 C36 12 18 16 24 28 C28 35 40 33 48 30 Z'
        fill={`url(#${idPrefix}-gold)`}
        stroke='#b45309'
        strokeWidth='1'
      />
      <path
        d='M48 30 C60 12 78 16 72 28 C68 35 56 33 48 30 Z'
        fill={`url(#${idPrefix}-gold)`}
        stroke='#b45309'
        strokeWidth='1'
      />
      {/* body and lid */}
      <rect
        x='18'
        y='44'
        width='60'
        height='44'
        rx='5'
        fill={`url(#${idPrefix}-body)`}
      />
      <rect
        x='12'
        y='30'
        width='72'
        height='17'
        rx='4'
        fill={`url(#${idPrefix}-lid)`}
      />
      {/* ribbons */}
      <rect
        x='42'
        y='30'
        width='12'
        height='58'
        fill={`url(#${idPrefix}-gold)`}
      />
      <rect x='12' y='36' width='72' height='5' fill='#fbbf24' opacity='0.85' />
      <circle
        cx='48'
        cy='30'
        r='5'
        fill='#f59e0b'
        stroke='#fde68a'
        strokeWidth='1.5'
      />
      {/* shine */}
      <path d='M24 50 L30 50 L24 76 Z' fill='white' opacity='0.25' />
    </svg>
  )
}

function Sparkle({ className, delay }: { className: string; delay: string }) {
  return (
    <svg
      viewBox='0 0 24 24'
      className={cn(
        'lottery-sparkle pointer-events-none absolute text-amber-300',
        className
      )}
      style={{ animationDelay: delay }}
      aria-hidden='true'
    >
      <path
        d='M12 0 C13 8 16 11 24 12 C16 13 13 16 12 24 C11 16 8 13 0 12 C8 11 11 8 12 0 Z'
        fill='currentColor'
      />
    </svg>
  )
}

interface LotteryGiftPendantProps {
  remaining: number
  onOpen: () => void
  /** Compact variant used inline on narrow screens: no string, smaller box. */
  compact?: boolean
  className?: string
}

export function LotteryGiftPendant(props: LotteryGiftPendantProps) {
  const { t } = useTranslation()
  const active = props.remaining > 0
  const label = active
    ? t('Lucky draw, {{count}} chance(s) left', { count: props.remaining })
    : t('Lucky draw')

  if (props.compact) {
    return (
      <button
        type='button'
        onClick={props.onOpen}
        aria-label={label}
        className={cn(
          'group relative flex items-center gap-2 rounded-full border border-rose-200 bg-gradient-to-r from-rose-50 to-amber-50 py-1 pr-3 pl-1 text-sm font-medium text-rose-600 transition hover:shadow-md dark:border-rose-900 dark:from-rose-950/60 dark:to-amber-950/40 dark:text-rose-300',
          !active && 'grayscale',
          props.className
        )}
      >
        <span className={cn('size-7', active && 'lottery-swing')}>
          <GiftBox idPrefix='lottery-gift-compact' />
        </span>
        {t('Lucky draw')}
        {active ? (
          <span className='rounded-full bg-rose-500 px-1.5 text-xs leading-5 text-white'>
            {props.remaining}
          </span>
        ) : null}
      </button>
    )
  }

  return (
    <div
      className={cn(
        'lottery-swing flex w-24 flex-col items-center',
        !active && '[animation-duration:5s]',
        props.className
      )}
    >
      {/* hanging string */}
      <div className='h-16 w-px bg-gradient-to-b from-transparent via-amber-400 to-amber-500' />
      <button
        type='button'
        onClick={props.onOpen}
        aria-label={label}
        className={cn(
          'relative size-24 cursor-pointer transition-transform duration-200 hover:scale-110 focus-visible:scale-110 focus-visible:outline-none',
          active ? 'lottery-glow' : 'opacity-70 grayscale'
        )}
      >
        <GiftBox idPrefix='lottery-gift' />
        {active
          ? SPARKLES.map((sparkle) => (
              <Sparkle
                key={sparkle.delay}
                className={sparkle.className}
                delay={sparkle.delay}
              />
            ))
          : null}
        {active ? (
          <span className='absolute -top-1 -right-1 flex size-6 items-center justify-center rounded-full bg-rose-500 text-xs font-semibold text-white shadow ring-2 ring-white dark:ring-neutral-900'>
            {props.remaining}
          </span>
        ) : null}
      </button>
      <span className='mt-1 rounded-full bg-gradient-to-r from-rose-500 to-amber-500 px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-white shadow'>
        {t('Lucky draw')}
      </span>
    </div>
  )
}

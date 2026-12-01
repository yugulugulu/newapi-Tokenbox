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
import { Gift, Loader2 } from 'lucide-react'
import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

import { drawLottery } from '../api'
import {
  computeLotteryTarget,
  LOTTERY_DEFAULT_COLORS,
  LOTTERY_FONT_STACK,
  lotteryPrizeColor,
} from '../lib/wheel'
import {
  LOTTERY_WEIGHT_TOTAL,
  type CurrentLottery,
  type LotteryDrawResult,
} from '../types'
import { LotteryWheel } from './lottery-wheel'

const CONFETTI = Array.from({ length: 36 }, (_, i) => ({
  id: `confetti-${i}`,
  left: `${(i * 37) % 100}%`,
  delay: `${(i % 9) * 0.06}s`,
  drift: `${((i * 53) % 120) - 60}px`,
  spin: `${360 + ((i * 97) % 540)}deg`,
  color: LOTTERY_DEFAULT_COLORS[i % LOTTERY_DEFAULT_COLORS.length],
  round: i % 3 === 0,
}))

function formatYuan(minor: number) {
  return `¥${(minor / 100).toFixed(2)}`
}

function formatDateTime(ts: number) {
  return new Date(ts * 1000).toLocaleString(undefined, {
    dateStyle: 'short',
    timeStyle: 'short',
  })
}

interface LotteryWheelDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Every open campaign; a segmented control switches between them. */
  lotteries: CurrentLottery[]
  /** Called once a draw has been credited, to refresh balances and state. */
  onRewarded: () => void
}

export function LotteryWheelDialog(props: LotteryWheelDialogProps) {
  const { t } = useTranslation()
  const [selectedId, setSelectedId] = useState<number | null>(null)
  // A claimed new-user gift can never be drawn again, so its tab goes last.
  const lotteries = useMemo(() => {
    const claimed = (item: CurrentLottery) =>
      item.campaign.type === 'first_recharge' && item.state.used > 0
    return [
      ...props.lotteries.filter((item) => !claimed(item)),
      ...props.lotteries.filter(claimed),
    ]
  }, [props.lotteries])
  const lottery =
    lotteries.find((item) => item.campaign.id === selectedId) ??
    lotteries.find((item) => item.state.remaining > 0) ??
    lotteries[0]
  const { campaign, state } = lottery
  const [rotation, setRotation] = useState(0)
  const [spinning, setSpinning] = useState(false)
  const [requesting, setRequesting] = useState(false)
  const [result, setResult] = useState<LotteryDrawResult | null>(null)
  // The reward is granted before the wheel stops; keep it here so closing the
  // dialog mid-spin can still tell the user what they won.
  const pendingRef = useRef<LotteryDrawResult | null>(null)

  const busy = requesting || spinning
  const canDraw = state.remaining > 0 && !busy

  const windowLabel = useMemo(() => {
    switch (campaign.recharge_window) {
      case 'campaign':
        return t('Recharged during the event')
      case 'days':
        return t('Recharged in the last {{days}} days', {
          days: campaign.recharge_window_days,
        })
      case 'range':
        return t('Recharged from {{from}} to {{to}}', {
          from: formatDateTime(campaign.recharge_from),
          to: formatDateTime(campaign.recharge_to),
        })
      default:
        return t('Recharged this month')
    }
  }, [campaign, t])

  const typeLabel = {
    fixed: t('Lucky draw'),
    first_recharge: t('First recharge bonus'),
    cumulative: t('Recharge rewards'),
  }[campaign.type]

  let ruleHint: string | null = null
  if (campaign.type === 'first_recharge') {
    const amount = formatYuan(campaign.min_recharge_minor)
    if (campaign.min_recharge_minor <= 0) {
      ruleHint = t('Your first recharge earns 1 draw')
    } else if (campaign.recharge_window_days > 0) {
      ruleHint = t(
        'Recharge {{amount}} in total within {{days}} days of your first recharge to earn 1 draw',
        { amount, days: campaign.recharge_window_days }
      )
    } else {
      ruleHint = t(
        'Recharge {{amount}} in total after your first recharge to earn 1 draw',
        { amount }
      )
    }
  } else if (campaign.type === 'cumulative') {
    ruleHint =
      campaign.draws_per_user > 0
        ? t('Every {{amount}} recharged earns 1 draw, up to {{count}}', {
            amount: formatYuan(campaign.min_recharge_minor),
            count: campaign.draws_per_user,
          })
        : t('Every {{amount}} recharged earns 1 draw', {
            amount: formatYuan(campaign.min_recharge_minor),
          })
  }

  const congratulate = (prize: LotteryDrawResult) =>
    t(
      'Congratulations! You won {{prize}}. The reward has been added to your account.',
      {
        prize: prize.prize_name,
      }
    )

  const finishSpin = () => {
    const prize = pendingRef.current
    pendingRef.current = null
    setSpinning(false)
    if (!prize) return
    setResult(prize)
    props.onRewarded()
  }

  const handleDraw = async () => {
    if (!canDraw) return
    setResult(null)
    setRequesting(true)
    try {
      const res = await drawLottery(campaign.id)
      if (!res.success || !res.data) {
        toast.error(res.message || t('Draw failed, please try again later'))
        props.onRewarded()
        return
      }
      const index = campaign.prizes.findIndex(
        (p) => p.id === res.data?.prize_id
      )
      pendingRef.current = res.data
      setSpinning(true)
      setRotation((current) =>
        computeLotteryTarget(
          current,
          index >= 0 ? index : 0,
          campaign.prizes.length,
          Math.random() * 2 - 1
        )
      )
    } catch {
      // The draw may have succeeded even if the response was lost; refresh
      // instead of guessing so the remaining count stays truthful.
      toast.error(t('Network error. Please check your draw records.'))
      props.onRewarded()
    } finally {
      setRequesting(false)
    }
  }

  const handleOpenChange = (open: boolean) => {
    if (!open && pendingRef.current) {
      toast.success(congratulate(pendingRef.current))
      pendingRef.current = null
      setSpinning(false)
      props.onRewarded()
    }
    if (!open) setResult(null)
    props.onOpenChange(open)
  }

  const selectCampaign = (id: number) => {
    if (busy || id === campaign.id) return
    setSelectedId(id)
    setResult(null)
    setRotation(0)
  }

  let disabledReason: string | null = null
  // A fuller explanation under the button: why a new user cannot join, or
  // what they already received.
  let notice: { text: string; tone: 'warning' | 'success' } | null = null
  if (state.remaining <= 0) {
    disabledReason = t('No chances left')
    if (campaign.type === 'first_recharge') {
      const amount = formatYuan(campaign.min_recharge_minor)
      switch (state.first_recharge_status) {
        case 'none':
          disabledReason =
            campaign.min_recharge_minor > 0
              ? t('Recharge {{amount}} or more for the first time to draw', {
                  amount,
                })
              : t('Make your first recharge to draw')
          break
        case 'in_progress':
          disabledReason = t('Recharge {{amount}} more to draw', {
            amount: formatYuan(state.next_gap_minor),
          })
          break
        case 'expired':
          disabledReason = t('Participation period has ended')
          notice = {
            tone: 'warning',
            text: t(
              'You did not recharge {{amount}} in total within {{days}} days of your first recharge, so you no longer qualify for this event.',
              { amount, days: campaign.recharge_window_days }
            ),
          }
          break
        case 'before_campaign':
          disabledReason = t('Not eligible for this event')
          notice = {
            tone: 'warning',
            text: t(
              'This event is only for new users who make their first recharge after it starts. You already have earlier recharges, so you are not eligible. Check out our other events.'
            ),
          }
          break
        case 'qualified':
          if (lottery.draws.length > 0) {
            disabledReason = t('New user gift claimed')
            notice = {
              tone: 'success',
              text: t(
                'You have claimed the new user first-recharge gift and won "{{prize}}". The reward has been added to your account.',
                { prize: lottery.draws[0].prize_name }
              ),
            }
          }
          break
      }
    } else if (campaign.type === 'cumulative') {
      if (state.next_gap_minor > 0) {
        disabledReason = t('Recharge {{amount}} more for another draw', {
          amount: formatYuan(state.next_gap_minor),
        })
      }
    } else if (!state.eligible) {
      disabledReason = t('Recharge {{amount}} more to join', {
        amount: formatYuan(campaign.min_recharge_minor - state.recharged_minor),
      })
    }
  }

  // Progress toward the threshold (fixed, new-user accumulation) or toward
  // the next draw (cumulative).
  let progress: {
    label: string
    primary: string
    secondary: string
    ratio: number
    footnote?: string
  } | null = null
  if (campaign.type === 'fixed' && campaign.min_recharge_minor > 0) {
    progress = {
      label: windowLabel,
      primary: formatYuan(state.recharged_minor),
      secondary: ` / ${formatYuan(campaign.min_recharge_minor)}`,
      ratio: state.recharged_minor / campaign.min_recharge_minor,
    }
  } else if (campaign.type === 'cumulative') {
    const step = campaign.min_recharge_minor
    progress = {
      label: windowLabel,
      primary: formatYuan(state.recharged_minor),
      secondary: ` · ${t('{{count}} draws earned', { count: state.allowed })}`,
      ratio:
        state.next_gap_minor > 0 ? (step - state.next_gap_minor) / step : 1,
    }
  } else if (
    campaign.type === 'first_recharge' &&
    state.first_recharge_status === 'in_progress'
  ) {
    progress = {
      label: t('Recharged since your first recharge'),
      primary: formatYuan(state.recharged_minor),
      secondary: ` / ${formatYuan(campaign.min_recharge_minor)}`,
      ratio: state.recharged_minor / campaign.min_recharge_minor,
      footnote: state.first_recharge_deadline
        ? t('Please complete it before {{time}}', {
            time: formatDateTime(state.first_recharge_deadline),
          })
        : undefined,
    }
  }

  const showDetails =
    progress !== null || campaign.show_probability || lottery.draws.length > 0

  return (
    <Dialog open={props.open} onOpenChange={handleOpenChange}>
      <DialogContent
        className='gap-0 overflow-hidden rounded-[28px] border-0 bg-white/90 p-0 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.35)] ring-black/5 backdrop-blur-2xl sm:max-w-[420px] dark:bg-neutral-900/90 dark:ring-white/10'
        style={{ fontFamily: LOTTERY_FONT_STACK }}
      >
        <div className='max-h-[88vh] overflow-y-auto px-7 pt-9 pb-7'>
          {lotteries.length > 1 ? (
            <div className='mb-6 flex justify-center'>
              <div
                role='tablist'
                aria-label={t('Campaigns')}
                className='inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-neutral-100 p-1 dark:bg-white/[0.08]'
              >
                {lotteries.map((item) => {
                  const active = item.campaign.id === campaign.id
                  return (
                    <button
                      key={item.campaign.id}
                      type='button'
                      role='tab'
                      aria-selected={active}
                      disabled={busy}
                      onClick={() => selectCampaign(item.campaign.id)}
                      className={cn(
                        'flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium whitespace-nowrap transition disabled:cursor-not-allowed',
                        active
                          ? 'bg-white text-neutral-900 shadow-[0_1px_3px_rgba(0,0,0,0.12)] dark:bg-neutral-700 dark:text-white'
                          : 'text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-200'
                      )}
                    >
                      <span className='max-w-[8rem] truncate'>
                        {item.campaign.name}
                      </span>
                      {item.state.remaining > 0 ? (
                        <span className='rounded-full bg-[#FF3B30] px-1.5 text-[11px] leading-4 text-white tabular-nums'>
                          {item.state.remaining}
                        </span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : null}
          <DialogHeader className='items-center gap-1.5 text-center'>
            <span className='text-[11px] font-semibold tracking-[0.2em] text-neutral-400 uppercase'>
              {typeLabel}
            </span>
            <DialogTitle className='text-[26px] leading-tight font-semibold tracking-tight text-neutral-900 dark:text-white'>
              {campaign.name}
            </DialogTitle>
            {campaign.description ? (
              <DialogDescription className='max-w-[300px] text-[13px] leading-relaxed text-neutral-500 dark:text-neutral-400'>
                {campaign.description}
              </DialogDescription>
            ) : null}
            {ruleHint ? (
              <p className='mt-1 rounded-full bg-neutral-100 px-3 py-1 text-[12px] font-medium text-neutral-600 dark:bg-white/[0.08] dark:text-neutral-300'>
                {ruleHint}
              </p>
            ) : null}
          </DialogHeader>

          <div className='mx-auto mt-7 w-full max-w-[296px]'>
            <LotteryWheel
              prizes={campaign.prizes}
              rotation={rotation}
              spinning={spinning}
              onSpinEnd={finishSpin}
              center={
                <button
                  type='button'
                  onClick={handleDraw}
                  disabled={!canDraw}
                  aria-label={t('Start drawing')}
                  className='flex size-full items-center justify-center rounded-full text-neutral-900 transition-transform duration-200 hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:hover:scale-100 dark:text-white'
                >
                  {busy ? (
                    <Loader2 className='size-[38%] animate-spin text-neutral-400' />
                  ) : (
                    <Gift
                      className={cn('size-[40%]', !canDraw && 'opacity-30')}
                      strokeWidth={1.8}
                    />
                  )}
                </button>
              }
            />
          </div>

          <div className='mt-8 space-y-2.5'>
            <button
              type='button'
              onClick={handleDraw}
              disabled={!canDraw}
              className='h-12 w-full rounded-full bg-neutral-900 text-[15px] font-semibold text-white transition hover:bg-neutral-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-500 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 dark:disabled:bg-neutral-800 dark:disabled:text-neutral-500'
            >
              {busy ? t('Spinning') : (disabledReason ?? t('Start drawing'))}
            </button>
            {notice ? (
              <p
                role='status'
                className={cn(
                  'rounded-2xl px-4 py-3 text-center text-[13px] leading-relaxed',
                  notice.tone === 'success'
                    ? 'bg-[#E9F8EE] text-[#1E7A3C] dark:bg-[#34C759]/15 dark:text-[#30D158]'
                    : 'bg-[#FFF4E5] text-[#8A5300] dark:bg-[#FF9500]/15 dark:text-[#FFB340]'
                )}
              >
                {notice.text}
              </p>
            ) : null}
            <p className='text-center text-[12px] text-neutral-500 dark:text-neutral-400'>
              {t('{{count}} left', { count: state.remaining })}
              <span className='mx-1.5 text-neutral-300 dark:text-neutral-600'>
                ·
              </span>
              {campaign.end_time === 0
                ? t('Permanent event')
                : t('Event ends at {{time}}', {
                    time: new Date(campaign.end_time * 1000).toLocaleString(),
                  })}
            </p>
          </div>

          {showDetails ? (
            <div className='mt-6 divide-y divide-black/[0.06] rounded-2xl bg-neutral-100/80 text-[13px] dark:divide-white/10 dark:bg-white/[0.06]'>
              {progress ? (
                <div className='space-y-2 px-4 py-3.5'>
                  <div className='flex items-baseline justify-between gap-3'>
                    <span className='text-neutral-600 dark:text-neutral-300'>
                      {progress.label}
                    </span>
                    <span className='shrink-0 font-medium text-neutral-900 tabular-nums dark:text-white'>
                      {progress.primary}
                      <span className='text-neutral-400'>
                        {progress.secondary}
                      </span>
                    </span>
                  </div>
                  <div className='h-1 overflow-hidden rounded-full bg-black/[0.08] dark:bg-white/10'>
                    <div
                      className='h-full rounded-full bg-[#007AFF] transition-[width] duration-500'
                      style={{
                        width: `${Math.min(100, progress.ratio * 100)}%`,
                      }}
                    />
                  </div>
                  {progress.footnote ? (
                    <p className='text-[12px] text-neutral-500 dark:text-neutral-400'>
                      {progress.footnote}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {campaign.show_probability ? (
                <div className='px-4 py-3.5'>
                  <p className='mb-2 text-neutral-600 dark:text-neutral-300'>
                    {t('Odds')}
                  </p>
                  <ul className='grid grid-cols-2 gap-x-4 gap-y-1.5'>
                    {campaign.prizes.map((prize, index) => (
                      <li
                        key={prize.id}
                        className='flex items-center justify-between gap-2'
                      >
                        <span className='flex min-w-0 items-center gap-2'>
                          <span
                            className='size-2 shrink-0 rounded-full'
                            style={{
                              backgroundColor: lotteryPrizeColor(prize, index),
                            }}
                          />
                          <span className='truncate text-neutral-800 dark:text-neutral-100'>
                            {prize.name}
                          </span>
                        </span>
                        <span className='text-neutral-500 tabular-nums'>
                          {(
                            ((prize.weight ?? 0) / LOTTERY_WEIGHT_TOTAL) *
                            100
                          ).toFixed(2)}
                          %
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {lottery.draws.length > 0 ? (
                <div className='px-4 py-3.5'>
                  <p className='mb-2 text-neutral-600 dark:text-neutral-300'>
                    {t('My draws')}
                  </p>
                  <ul className='max-h-28 space-y-1.5 overflow-y-auto'>
                    {lottery.draws.map((draw) => (
                      <li
                        key={draw.id}
                        className='flex items-center justify-between gap-3'
                      >
                        <span className='truncate font-medium text-neutral-900 dark:text-white'>
                          {draw.prize_name}
                        </span>
                        <span className='shrink-0 text-[12px] text-neutral-400 tabular-nums'>
                          {new Date(draw.created_at * 1000).toLocaleString()}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {result ? (
          <div className='animate-in fade-in-0 absolute inset-0 z-20 flex items-center justify-center bg-white/75 px-8 backdrop-blur-xl duration-300 dark:bg-neutral-900/75'>
            <div className='pointer-events-none absolute inset-0 overflow-hidden'>
              {CONFETTI.map((piece) => (
                <span
                  key={piece.id}
                  className={cn(
                    'lottery-confetti-piece absolute top-0 block h-2.5 w-1.5 rounded-[1px]',
                    piece.round && 'size-2 rounded-full'
                  )}
                  style={
                    {
                      left: piece.left,
                      backgroundColor: piece.color,
                      animationDelay: piece.delay,
                      '--lottery-drift': piece.drift,
                      '--lottery-spin': piece.spin,
                    } as CSSProperties
                  }
                />
              ))}
            </div>
            <div className='animate-in zoom-in-95 fade-in-0 relative flex flex-col items-center text-center duration-500'>
              <div className='flex size-[72px] items-center justify-center rounded-full bg-gradient-to-br from-[#FF2D55] via-[#FF9500] to-[#FFCC00] shadow-[0_12px_30px_-8px_rgba(255,45,85,0.55)]'>
                <Gift className='size-9 text-white' strokeWidth={1.8} />
              </div>
              <h3 className='mt-5 text-[26px] font-semibold tracking-tight text-neutral-900 dark:text-white'>
                {t('Congratulations')}
              </h3>
              <p className='mt-2 max-w-[280px] text-[15px] leading-relaxed text-neutral-600 dark:text-neutral-300'>
                {congratulate(result)}
              </p>
              <button
                type='button'
                onClick={() => setResult(null)}
                className='mt-7 h-11 min-w-44 rounded-full bg-neutral-900 px-6 text-[15px] font-semibold text-white transition hover:bg-neutral-800 active:scale-[0.98] dark:bg-white dark:text-neutral-900'
              >
                {result.remaining > 0 ? t('Draw again') : t('Got it')}
              </button>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

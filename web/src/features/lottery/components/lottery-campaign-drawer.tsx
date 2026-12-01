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
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { getCurrencyLabel } from '@/lib/currency'
import {
  getEditableQuotaStep,
  parseQuotaFromDollars,
  quotaUnitsToEditableAmount,
} from '@/lib/format'
import { cn } from '@/lib/utils'

import { createLotteryCampaign, updateLotteryCampaign } from '../api'
import { LOTTERY_DEFAULT_COLORS } from '../lib/wheel'
import {
  LOTTERY_WEIGHT_TOTAL,
  type LotteryCampaign,
  type LotteryCampaignInput,
  type LotteryRechargeWindow,
  type LotteryType,
} from '../types'
import { LotteryWheel } from './lottery-wheel'

interface PrizeRow {
  /** Local React key; `id` stays empty until the server assigns one. */
  rowKey: string
  id: string
  name: string
  amount: string
  percent: string
  color: string
}

interface FormState {
  name: string
  description: string
  type: LotteryType
  enabled: boolean
  start: string
  end: string
  permanent: boolean
  rangeFrom: string
  rangeTo: string
  drawsPerUser: string
  thresholdYuan: string
  window: LotteryRechargeWindow
  windowDays: string
  /** First-recharge only: days after the first order to reach the threshold. */
  firstDays: string
  showProbability: boolean
  prizes: PrizeRow[]
}

let rowKeySeq = 0
function newRowKey() {
  rowKeySeq += 1
  return `prize-row-${rowKeySeq}`
}

/** Recharge windows each type allows; first-recharge judges one order. */
const WINDOWS_BY_TYPE: Record<LotteryType, LotteryRechargeWindow[]> = {
  fixed: ['month', 'campaign', 'days', 'range'],
  first_recharge: [],
  cumulative: ['campaign', 'range'],
}

const MAX_PRIZES = 12
const MIN_PRIZES = 2

function toLocalInput(ts: number) {
  const d = new Date(ts * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function fromLocalInput(value: string) {
  const ms = new Date(value).getTime()
  return Number.isFinite(ms) ? Math.floor(ms / 1000) : 0
}

function percentToWeight(value: string) {
  const n = Number(value)
  return Number.isFinite(n) ? Math.round(n * 100) : Number.NaN
}

function initialState(campaign: LotteryCampaign | null): FormState {
  const now = Math.floor(Date.now() / 1000)
  if (campaign) {
    return {
      name: campaign.name,
      description: campaign.description,
      type: campaign.type || 'fixed',
      enabled: campaign.enabled,
      start: toLocalInput(campaign.start_time),
      end: toLocalInput(campaign.end_time || campaign.start_time + 7 * 86400),
      permanent: campaign.end_time === 0,
      rangeFrom: toLocalInput(campaign.recharge_from || campaign.start_time),
      rangeTo: toLocalInput(
        campaign.recharge_to || campaign.start_time + 30 * 86400
      ),
      drawsPerUser: String(campaign.draws_per_user),
      thresholdYuan: String(campaign.min_recharge_minor / 100),
      window: campaign.recharge_window,
      windowDays: String(campaign.recharge_window_days || 30),
      firstDays:
        campaign.type === 'first_recharge'
          ? String(campaign.recharge_window_days)
          : '7',
      showProbability: campaign.show_probability,
      prizes: campaign.prizes.map((prize) => ({
        rowKey: newRowKey(),
        id: prize.id,
        name: prize.name,
        amount: String(quotaUnitsToEditableAmount(prize.quota)),
        percent: (((prize.weight ?? 0) / LOTTERY_WEIGHT_TOTAL) * 100).toFixed(
          2
        ),
        color: prize.color,
      })),
    }
  }
  return {
    name: '',
    description: '',
    type: 'fixed',
    enabled: true,
    start: toLocalInput(now),
    end: toLocalInput(now + 7 * 86400),
    permanent: false,
    rangeFrom: toLocalInput(now),
    rangeTo: toLocalInput(now + 30 * 86400),
    drawsPerUser: '1',
    thresholdYuan: '0',
    window: 'month',
    windowDays: '30',
    firstDays: '7',
    showProbability: true,
    prizes: [
      {
        rowKey: newRowKey(),
        id: '',
        name: '',
        amount: '1',
        percent: '70.00',
        color: '',
      },
      {
        rowKey: newRowKey(),
        id: '',
        name: '',
        amount: '5',
        percent: '25.00',
        color: '',
      },
      {
        rowKey: newRowKey(),
        id: '',
        name: '',
        amount: '20',
        percent: '5.00',
        color: '',
      },
    ],
  }
}

interface LotteryCampaignDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  campaign: LotteryCampaign | null
  onSaved: () => void
}

export function LotteryCampaignDrawer(props: LotteryCampaignDrawerProps) {
  const { t } = useTranslation()
  const [form, setForm] = useState<FormState>(() =>
    initialState(props.campaign)
  )
  const [saving, setSaving] = useState(false)
  const currencyLabel = getCurrencyLabel()

  useEffect(() => {
    if (props.open) setForm(initialState(props.campaign))
  }, [props.open, props.campaign])

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((prev) => ({ ...prev, [key]: value }))

  const updatePrize = (index: number, patch: Partial<PrizeRow>) =>
    setForm((prev) => ({
      ...prev,
      prizes: prev.prizes.map((p, i) => (i === index ? { ...p, ...patch } : p)),
    }))

  const movePrize = (index: number, offset: number) =>
    setForm((prev) => {
      const target = index + offset
      if (target < 0 || target >= prev.prizes.length) return prev
      const prizes = [...prev.prizes]
      ;[prizes[index], prizes[target]] = [prizes[target], prizes[index]]
      return { ...prev, prizes }
    })

  const changeType = (type: LotteryType) =>
    setForm((prev) => {
      const allowed = WINDOWS_BY_TYPE[type]
      const window =
        allowed.length === 0 || allowed.includes(prev.window)
          ? prev.window
          : 'campaign'
      return { ...prev, type, window }
    })

  const totalWeight = form.prizes.reduce(
    (sum, p) => sum + (percentToWeight(p.percent) || 0),
    0
  )
  const weightOk = totalWeight === LOTTERY_WEIGHT_TOTAL

  const previewPrizes = form.prizes.map((p, i) => ({
    id: p.rowKey,
    name: p.name || t('Prize {{n}}', { n: i + 1 }),
    quota: parseQuotaFromDollars(Number(p.amount)),
    color: p.color,
  }))

  const handleSubmit = async () => {
    const startTime = fromLocalInput(form.start)
    const endTime = form.permanent ? 0 : fromLocalInput(form.end)
    const usesRange = form.type !== 'first_recharge' && form.window === 'range'
    const rangeFrom = usesRange ? fromLocalInput(form.rangeFrom) : 0
    const rangeTo = usesRange ? fromLocalInput(form.rangeTo) : 0
    const thresholdMinor = Math.round((Number(form.thresholdYuan) || 0) * 100)
    let problem: string | null = null
    if (!form.name.trim()) {
      problem = t('Please enter a campaign name')
    } else if (!startTime || (!form.permanent && endTime <= startTime)) {
      problem = t('End time must be later than start time')
    } else if (usesRange && (!rangeFrom || rangeTo <= rangeFrom)) {
      problem = t('The recharge period must end after it starts')
    } else if (form.type === 'cumulative' && thresholdMinor <= 0) {
      problem = t('Set how much recharge earns one draw')
    } else if (form.prizes.some((p) => !p.name.trim())) {
      problem = t('Every prize needs a name')
    } else if (form.prizes.some((p) => !(Number(p.amount) > 0))) {
      problem = t('Every prize amount must be greater than 0')
    } else if (!weightOk) {
      problem = t('Prize probabilities must add up to 100%')
    }
    if (problem) {
      toast.error(problem)
      return
    }

    // First-recharge reuses the day count as "days after the first order".
    let windowDays = 0
    if (form.type === 'first_recharge') {
      windowDays = Math.floor(Number(form.firstDays) || 0)
    } else if (form.window === 'days') {
      windowDays = Math.floor(Number(form.windowDays) || 0)
    }

    const payload: LotteryCampaignInput = {
      name: form.name.trim(),
      description: form.description.trim(),
      type: form.type,
      enabled: form.enabled,
      start_time: startTime,
      end_time: endTime,
      draws_per_user:
        form.type === 'first_recharge'
          ? 1
          : Math.floor(Number(form.drawsPerUser) || 0),
      min_recharge_minor: thresholdMinor,
      recharge_window:
        form.type === 'first_recharge' ? 'campaign' : form.window,
      recharge_window_days: windowDays,
      recharge_from: rangeFrom,
      recharge_to: rangeTo,
      show_probability: form.showProbability,
      prizes: form.prizes.map((p) => ({
        id: p.id,
        name: p.name.trim(),
        quota: parseQuotaFromDollars(Number(p.amount)),
        weight: percentToWeight(p.percent),
        color: p.color,
      })),
    }

    setSaving(true)
    try {
      const res = props.campaign
        ? await updateLotteryCampaign(props.campaign.id, payload)
        : await createLotteryCampaign(payload)
      if (res.success) {
        toast.success(t('Saved'))
        props.onSaved()
        props.onOpenChange(false)
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent className='w-full gap-0 sm:max-w-4xl'>
        <SheetHeader>
          <SheetTitle>
            {props.campaign
              ? t('Edit lottery campaign')
              : t('New lottery campaign')}
          </SheetTitle>
          <SheetDescription>
            {t(
              'Every draw wins one prize. Rewards are credited to the user balance immediately.'
            )}
          </SheetDescription>
        </SheetHeader>

        <div className='grid flex-1 gap-6 overflow-y-auto px-4 pb-4 lg:grid-cols-[minmax(0,1fr)_260px]'>
          <div className='space-y-5'>
            <section className='space-y-2'>
              <Label>{t('Lottery type')}</Label>
              <div className='bg-muted inline-flex rounded-lg p-1'>
                {(
                  [
                    ['fixed', t('Fixed draws')],
                    ['first_recharge', t('First recharge')],
                    ['cumulative', t('Cumulative recharge')],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type='button'
                    onClick={() => changeType(value)}
                    className={cn(
                      'rounded-md px-3 py-1.5 text-sm font-medium transition',
                      form.type === value
                        ? 'bg-background text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <p className='text-muted-foreground text-xs'>
                {
                  {
                    fixed: t(
                      'Users who reach the recharge threshold get a fixed number of draws.'
                    ),
                    first_recharge: t(
                      'New users who first recharge after the start time get one draw once their recharges reach the threshold within the set days.'
                    ),
                    cumulative: t(
                      'Every time recharges add up to the set amount, the user gets one more draw.'
                    ),
                  }[form.type]
                }
              </p>
            </section>

            <section className='grid gap-3 sm:grid-cols-2'>
              <div className='space-y-1.5 sm:col-span-2'>
                <Label htmlFor='lottery-name'>{t('Campaign name')}</Label>
                <Input
                  id='lottery-name'
                  maxLength={50}
                  value={form.name}
                  onChange={(e) => set('name', e.target.value)}
                />
              </div>
              <div className='space-y-1.5 sm:col-span-2'>
                <Label htmlFor='lottery-desc'>{t('Description')}</Label>
                <Textarea
                  id='lottery-desc'
                  maxLength={200}
                  rows={2}
                  value={form.description}
                  onChange={(e) => set('description', e.target.value)}
                />
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='lottery-start'>{t('Start time')}</Label>
                <Input
                  id='lottery-start'
                  type='datetime-local'
                  value={form.start}
                  onChange={(e) => set('start', e.target.value)}
                />
              </div>
              <div className='space-y-1.5'>
                <div className='flex items-center justify-between'>
                  <Label htmlFor='lottery-end'>{t('End time')}</Label>
                  <label className='text-muted-foreground flex items-center gap-1.5 text-xs'>
                    <Switch
                      size='sm'
                      checked={form.permanent}
                      onCheckedChange={(v) => set('permanent', v)}
                    />
                    {t('Permanent')}
                  </label>
                </div>
                {form.permanent ? (
                  <div className='bg-muted text-muted-foreground flex h-8 items-center rounded-md px-2.5 text-sm'>
                    {t('Never ends')}
                  </div>
                ) : (
                  <Input
                    id='lottery-end'
                    type='datetime-local'
                    value={form.end}
                    onChange={(e) => set('end', e.target.value)}
                  />
                )}
              </div>
              {form.type === 'first_recharge' ? (
                <div className='space-y-1.5'>
                  <Label>{t('Draws per user')}</Label>
                  <div className='bg-muted text-muted-foreground flex h-8 items-center rounded-md px-2.5 text-sm'>
                    {t('1 draw per user')}
                  </div>
                </div>
              ) : (
                <div className='space-y-1.5'>
                  <Label htmlFor='lottery-draws'>
                    {form.type === 'cumulative'
                      ? t('Max draws per user (0 = unlimited)')
                      : t('Draws per user')}
                  </Label>
                  <Input
                    id='lottery-draws'
                    type='number'
                    min={form.type === 'cumulative' ? 0 : 1}
                    max={form.type === 'cumulative' ? 1000 : 100}
                    value={form.drawsPerUser}
                    onChange={(e) => set('drawsPerUser', e.target.value)}
                  />
                </div>
              )}
              <div className='flex items-end gap-6 pb-1'>
                <label className='flex items-center gap-2 text-sm'>
                  <Switch
                    checked={form.enabled}
                    onCheckedChange={(v) => set('enabled', v)}
                  />
                  {t('Enabled')}
                </label>
                <label className='flex items-center gap-2 text-sm'>
                  <Switch
                    checked={form.showProbability}
                    onCheckedChange={(v) => set('showProbability', v)}
                  />
                  {t('Show odds to users')}
                </label>
              </div>
            </section>

            <section className='space-y-3 rounded-lg border p-3'>
              <p className='text-sm font-medium'>{t('Eligibility')}</p>
              <div className='grid gap-3 sm:grid-cols-3'>
                {form.type !== 'first_recharge' ? (
                  <div className='space-y-1.5'>
                    <Label htmlFor='lottery-window'>
                      {t('Recharge counted from')}
                    </Label>
                    <NativeSelect
                      id='lottery-window'
                      value={form.window}
                      onChange={(e) =>
                        set('window', e.target.value as LotteryRechargeWindow)
                      }
                    >
                      {WINDOWS_BY_TYPE[form.type].map((value) => (
                        <NativeSelectOption key={value} value={value}>
                          {
                            {
                              month: t('This calendar month'),
                              campaign: t('Since the campaign started'),
                              days: t('The last N days'),
                              range: t('Custom period'),
                            }[value]
                          }
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </div>
                ) : (
                  <div className='space-y-1.5'>
                    <Label htmlFor='lottery-first-days'>
                      {t(
                        'Days to reach it after first recharge (0 = no limit)'
                      )}
                    </Label>
                    <Input
                      id='lottery-first-days'
                      type='number'
                      min={0}
                      max={365}
                      value={form.firstDays}
                      onChange={(e) => set('firstDays', e.target.value)}
                    />
                  </div>
                )}
                {form.type !== 'first_recharge' && form.window === 'days' ? (
                  <div className='space-y-1.5'>
                    <Label htmlFor='lottery-days'>{t('Days')}</Label>
                    <Input
                      id='lottery-days'
                      type='number'
                      min={1}
                      max={365}
                      value={form.windowDays}
                      onChange={(e) => set('windowDays', e.target.value)}
                    />
                  </div>
                ) : null}
                <div className='space-y-1.5'>
                  <Label htmlFor='lottery-threshold'>
                    {
                      {
                        fixed: t('Minimum recharge (CNY)'),
                        first_recharge: t('New user recharge threshold (CNY)'),
                        cumulative: t('Recharge per draw (CNY)'),
                      }[form.type]
                    }
                  </Label>
                  <Input
                    id='lottery-threshold'
                    type='number'
                    min={0}
                    step={0.01}
                    value={form.thresholdYuan}
                    onChange={(e) => set('thresholdYuan', e.target.value)}
                  />
                </div>
              </div>
              {form.type !== 'first_recharge' && form.window === 'range' ? (
                <div className='grid gap-3 sm:grid-cols-2'>
                  <div className='space-y-1.5'>
                    <Label htmlFor='lottery-range-from'>
                      {t('Count recharges from')}
                    </Label>
                    <Input
                      id='lottery-range-from'
                      type='datetime-local'
                      value={form.rangeFrom}
                      onChange={(e) => set('rangeFrom', e.target.value)}
                    />
                  </div>
                  <div className='space-y-1.5'>
                    <Label htmlFor='lottery-range-to'>
                      {t('Count recharges until')}
                    </Label>
                    <Input
                      id='lottery-range-to'
                      type='datetime-local'
                      value={form.rangeTo}
                      onChange={(e) => set('rangeTo', e.target.value)}
                    />
                  </div>
                </div>
              ) : null}
              <p className='text-muted-foreground text-xs'>
                {
                  {
                    fixed: t(
                      'Counts successful online recharges and subscription purchases. 0 means everyone can draw.'
                    ),
                    first_recharge: t(
                      'Users who recharged before the start time never qualify. Recharges from the first order on add up, including subscription purchases. 0 means any first recharge qualifies.'
                    ),
                    cumulative: t(
                      'Counts successful online recharges and subscription purchases. Earned draws are never taken back.'
                    ),
                  }[form.type]
                }
              </p>
            </section>

            <section className='space-y-2'>
              <div className='flex items-center justify-between'>
                <p className='text-sm font-medium'>{t('Prizes')}</p>
                <span
                  className={cn(
                    'text-xs font-medium',
                    weightOk ? 'text-emerald-600' : 'text-destructive'
                  )}
                >
                  {t('Total odds {{value}}%', {
                    value: (totalWeight / 100).toFixed(2),
                  })}
                </span>
              </div>
              <div className='space-y-2'>
                {form.prizes.map((prize, index) => (
                  <div
                    key={prize.rowKey}
                    className='grid grid-cols-[28px_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.9fr)_auto] items-center gap-2'
                  >
                    <input
                      type='color'
                      aria-label={t('Color')}
                      className='size-7 cursor-pointer rounded border-0 bg-transparent p-0'
                      value={
                        prize.color ||
                        LOTTERY_DEFAULT_COLORS[
                          index % LOTTERY_DEFAULT_COLORS.length
                        ]
                      }
                      onChange={(e) =>
                        updatePrize(index, { color: e.target.value })
                      }
                    />
                    <Input
                      placeholder={t('Prize name')}
                      maxLength={20}
                      value={prize.name}
                      onChange={(e) =>
                        updatePrize(index, { name: e.target.value })
                      }
                    />
                    <Input
                      type='number'
                      min={0}
                      step={getEditableQuotaStep()}
                      aria-label={t('Quota ({{currency}})', {
                        currency: currencyLabel,
                      })}
                      placeholder={currencyLabel}
                      value={prize.amount}
                      onChange={(e) =>
                        updatePrize(index, { amount: e.target.value })
                      }
                    />
                    <div className='relative'>
                      <Input
                        type='number'
                        min={0}
                        max={100}
                        step={0.01}
                        aria-label={t('Odds (%)')}
                        className='pr-6'
                        value={prize.percent}
                        onChange={(e) =>
                          updatePrize(index, { percent: e.target.value })
                        }
                      />
                      <span className='text-muted-foreground pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs'>
                        %
                      </span>
                    </div>
                    <div className='flex'>
                      <Button
                        variant='ghost'
                        size='icon-sm'
                        aria-label={t('Move up')}
                        disabled={index === 0}
                        onClick={() => movePrize(index, -1)}
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        variant='ghost'
                        size='icon-sm'
                        aria-label={t('Move down')}
                        disabled={index === form.prizes.length - 1}
                        onClick={() => movePrize(index, 1)}
                      >
                        <ArrowDown />
                      </Button>
                      <Button
                        variant='ghost'
                        size='icon-sm'
                        aria-label={t('Delete')}
                        disabled={form.prizes.length <= MIN_PRIZES}
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            prizes: prev.prizes.filter((_, i) => i !== index),
                          }))
                        }
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <Button
                variant='outline'
                size='sm'
                disabled={form.prizes.length >= MAX_PRIZES}
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    prizes: [
                      ...prev.prizes,
                      {
                        rowKey: newRowKey(),
                        id: '',
                        name: '',
                        amount: '1',
                        percent: '0',
                        color: '',
                      },
                    ],
                  }))
                }
              >
                <Plus /> {t('Add prize')}
              </Button>
            </section>
          </div>

          <aside className='space-y-2'>
            <p className='text-sm font-medium'>{t('Preview')}</p>
            <LotteryWheel
              prizes={previewPrizes}
              rotation={0}
              className='mx-auto max-w-[240px]'
            />
          </aside>
        </div>

        <SheetFooter className='flex-row justify-end border-t'>
          <Button variant='outline' onClick={() => props.onOpenChange(false)}>
            {t('Cancel')}
          </Button>
          <Button onClick={handleSubmit} disabled={saving || !weightOk}>
            {saving ? t('Saving...') : t('Save')}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

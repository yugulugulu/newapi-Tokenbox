import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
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
  enabled: boolean
  start: string
  end: string
  drawsPerUser: string
  thresholdYuan: string
  window: LotteryRechargeWindow
  windowDays: string
  showProbability: boolean
  prizes: PrizeRow[]
}

let rowKeySeq = 0
function newRowKey() {
  rowKeySeq += 1
  return `prize-row-${rowKeySeq}`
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
  if (campaign) {
    return {
      name: campaign.name,
      description: campaign.description,
      enabled: campaign.enabled,
      start: toLocalInput(campaign.start_time),
      end: toLocalInput(campaign.end_time),
      drawsPerUser: String(campaign.draws_per_user),
      thresholdYuan: String(campaign.min_recharge_minor / 100),
      window: campaign.recharge_window,
      windowDays: String(campaign.recharge_window_days || 30),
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
  const now = Math.floor(Date.now() / 1000)
  return {
    name: '',
    description: '',
    enabled: true,
    start: toLocalInput(now),
    end: toLocalInput(now + 7 * 86400),
    drawsPerUser: '1',
    thresholdYuan: '0',
    window: 'month',
    windowDays: '30',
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
    const endTime = fromLocalInput(form.end)
    let problem: string | null = null
    if (!form.name.trim()) {
      problem = t('Please enter a campaign name')
    } else if (!startTime || endTime <= startTime) {
      problem = t('End time must be later than start time')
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

    const payload: LotteryCampaignInput = {
      name: form.name.trim(),
      description: form.description.trim(),
      enabled: form.enabled,
      start_time: startTime,
      end_time: endTime,
      draws_per_user: Math.floor(Number(form.drawsPerUser) || 0),
      min_recharge_minor: Math.round((Number(form.thresholdYuan) || 0) * 100),
      recharge_window: form.window,
      recharge_window_days:
        form.window === 'days' ? Math.floor(Number(form.windowDays) || 0) : 0,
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
                <Label htmlFor='lottery-end'>{t('End time')}</Label>
                <Input
                  id='lottery-end'
                  type='datetime-local'
                  value={form.end}
                  onChange={(e) => set('end', e.target.value)}
                />
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='lottery-draws'>{t('Draws per user')}</Label>
                <Input
                  id='lottery-draws'
                  type='number'
                  min={1}
                  max={100}
                  value={form.drawsPerUser}
                  onChange={(e) => set('drawsPerUser', e.target.value)}
                />
              </div>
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

            <section className='space-y-2 rounded-lg border p-3'>
              <p className='text-sm font-medium'>{t('Eligibility')}</p>
              <div className='grid gap-3 sm:grid-cols-3'>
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
                    <NativeSelectOption value='month'>
                      {t('This calendar month')}
                    </NativeSelectOption>
                    <NativeSelectOption value='campaign'>
                      {t('Since the campaign started')}
                    </NativeSelectOption>
                    <NativeSelectOption value='days'>
                      {t('The last N days')}
                    </NativeSelectOption>
                  </NativeSelect>
                </div>
                {form.window === 'days' ? (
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
                    {t('Minimum recharge (CNY)')}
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
              <p className='text-muted-foreground text-xs'>
                {t(
                  'Counts successful online recharges and subscription purchases. 0 means everyone can draw.'
                )}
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

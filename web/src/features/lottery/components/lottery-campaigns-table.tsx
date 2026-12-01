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
import { BarChart3, Pencil, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatQuota } from '@/lib/format'

import {
  deleteLotteryCampaign,
  getLotteryCampaigns,
  setLotteryCampaignEnabled,
} from '../api'
import { LOTTERY_CAMPAIGNS_QUERY_KEY } from '../lib/wheel'
import type { LotteryCampaign, LotteryCampaignAdminItem } from '../types'
import { LotteryPager } from './lottery-pager'

const PAGE_SIZE = 10

type CampaignPhase = 'disabled' | 'upcoming' | 'running' | 'ended'

function campaignPhase(c: LotteryCampaign, now: number): CampaignPhase {
  if (!c.enabled) return 'disabled'
  if (now < c.start_time) return 'upcoming'
  if (c.end_time !== 0 && now >= c.end_time) return 'ended'
  return 'running'
}

function formatTime(ts: number) {
  return new Date(ts * 1000).toLocaleString()
}

interface LotteryCampaignsTableProps {
  onEdit: (campaign: LotteryCampaign) => void
  onStats: (campaign: LotteryCampaign) => void
}

export function LotteryCampaignsTable(props: LotteryCampaignsTableProps) {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const [deleting, setDeleting] = useState<LotteryCampaignAdminItem | null>(
    null
  )

  const { data, isLoading, refetch } = useQuery({
    queryKey: [...LOTTERY_CAMPAIGNS_QUERY_KEY, page],
    queryFn: async () => {
      const res = await getLotteryCampaigns(page, PAGE_SIZE)
      return res.data ?? { items: [], total: 0, page, page_size: PAGE_SIZE }
    },
    placeholderData: (prev) => prev,
  })

  const now = Math.floor(Date.now() / 1000)
  const phaseBadge: Record<
    CampaignPhase,
    { label: string; variant: 'default' | 'secondary' | 'outline' | 'warning' }
  > = {
    running: { label: t('Running'), variant: 'default' },
    upcoming: { label: t('Upcoming'), variant: 'warning' },
    ended: { label: t('Ended'), variant: 'secondary' },
    disabled: { label: t('Disabled'), variant: 'outline' },
  }
  const windowLabel = (c: LotteryCampaign) => {
    switch (c.recharge_window) {
      case 'campaign':
        return t('Since the campaign started')
      case 'days':
        return t('Last {{days}} days', { days: c.recharge_window_days })
      case 'range':
        return `${formatTime(c.recharge_from)} – ${formatTime(c.recharge_to)}`
      default:
        return t('This calendar month')
    }
  }
  const typeLabel = {
    fixed: t('Fixed draws'),
    first_recharge: t('First recharge'),
    cumulative: t('Cumulative recharge'),
  }
  const yuan = (minor: number) => `¥${(minor / 100).toFixed(2)}`
  const eligibility = (c: LotteryCampaign) => {
    if (c.type === 'first_recharge') {
      if (c.min_recharge_minor <= 0) {
        return t('Any first recharge')
      }
      return c.recharge_window_days > 0
        ? t('New user recharges ≥ {{amount}} within {{days}} days', {
            amount: yuan(c.min_recharge_minor),
            days: c.recharge_window_days,
          })
        : t('New user recharges ≥ {{amount}}', {
            amount: yuan(c.min_recharge_minor),
          })
    }
    if (c.type === 'cumulative') {
      return t('1 draw per {{amount}}', { amount: yuan(c.min_recharge_minor) })
    }
    return c.min_recharge_minor > 0 ? yuan(c.min_recharge_minor) : null
  }
  const drawsLabel = (c: LotteryCampaign) => {
    if (c.type === 'cumulative' && c.draws_per_user === 0) {
      return t('Unlimited')
    }
    return String(c.draws_per_user)
  }

  const toggle = async (c: LotteryCampaignAdminItem, enabled: boolean) => {
    const res = await setLotteryCampaignEnabled(c.id, enabled)
    if (res.success) {
      toast.success(enabled ? t('Enabled') : t('Disabled'))
      void refetch()
    }
  }

  const confirmDelete = async () => {
    if (!deleting) return
    const res = await deleteLotteryCampaign(deleting.id)
    if (res.success) {
      toast.success(t('Deleted'))
      setDeleting(null)
      void refetch()
    }
  }

  const items = data?.items ?? []

  return (
    <div className='space-y-3'>
      <div className='overflow-x-auto rounded-lg border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('Campaign')}</TableHead>
              <TableHead>{t('Status')}</TableHead>
              <TableHead>{t('Schedule')}</TableHead>
              <TableHead className='text-right'>
                {t('Draws per user')}
              </TableHead>
              <TableHead>{t('Eligibility')}</TableHead>
              <TableHead className='text-right'>
                {t('Participants / Draws')}
              </TableHead>
              <TableHead className='text-right'>{t('Issued')}</TableHead>
              <TableHead className='text-right'>{t('Actions')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className='text-muted-foreground h-24 text-center'
                >
                  {isLoading ? t('Loading...') : t('No lottery campaigns yet')}
                </TableCell>
              </TableRow>
            ) : (
              items.map((c) => {
                const badge = phaseBadge[campaignPhase(c, now)]
                return (
                  <TableRow key={c.id}>
                    <TableCell>
                      <div className='font-medium'>{c.name}</div>
                      <div className='text-muted-foreground text-xs'>
                        {typeLabel[c.type ?? 'fixed']} ·{' '}
                        {t('{{count}} prizes', { count: c.prizes.length })}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </TableCell>
                    <TableCell className='text-xs whitespace-nowrap'>
                      <div>{formatTime(c.start_time)}</div>
                      <div className='text-muted-foreground'>
                        {c.end_time === 0
                          ? t('Permanent')
                          : formatTime(c.end_time)}
                      </div>
                    </TableCell>
                    <TableCell className='text-right'>
                      {drawsLabel(c)}
                    </TableCell>
                    <TableCell className='text-xs whitespace-nowrap'>
                      {eligibility(c) ? (
                        <>
                          <div>{eligibility(c)}</div>
                          {c.type !== 'first_recharge' ? (
                            <div className='text-muted-foreground'>
                              {windowLabel(c)}
                            </div>
                          ) : null}
                        </>
                      ) : (
                        <span className='text-muted-foreground'>
                          {t('No threshold')}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className='text-right'>
                      {c.participants} / {c.draws}
                    </TableCell>
                    <TableCell className='text-right'>
                      {formatQuota(c.issued_quota)}
                    </TableCell>
                    <TableCell>
                      <div className='flex items-center justify-end gap-1'>
                        <Switch
                          size='sm'
                          aria-label={t('Enabled')}
                          checked={c.enabled}
                          onCheckedChange={(v) => void toggle(c, v)}
                        />
                        <Button
                          variant='ghost'
                          size='icon-sm'
                          aria-label={t('Statistics')}
                          onClick={() => props.onStats(c)}
                        >
                          <BarChart3 />
                        </Button>
                        <Button
                          variant='ghost'
                          size='icon-sm'
                          aria-label={t('Edit')}
                          onClick={() => props.onEdit(c)}
                        >
                          <Pencil />
                        </Button>
                        <Button
                          variant='ghost'
                          size='icon-sm'
                          aria-label={t('Delete')}
                          onClick={() => setDeleting(c)}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      <LotteryPager
        page={page}
        pageSize={PAGE_SIZE}
        total={data?.total ?? 0}
        onPageChange={setPage}
      />

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t('Delete lottery campaign')}
        desc={t('Delete "{{name}}"? Existing draw records are kept.', {
          name: deleting?.name ?? '',
        })}
        destructive
        confirmText={t('Delete')}
        handleConfirm={() => void confirmDelete()}
      />
    </div>
  )
}

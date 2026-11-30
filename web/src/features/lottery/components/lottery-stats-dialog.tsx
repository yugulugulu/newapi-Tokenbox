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
import { useTranslation } from 'react-i18next'

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatQuota } from '@/lib/format'

import { getLotteryCampaignStats } from '../api'
import { LOTTERY_WEIGHT_TOTAL, type LotteryCampaign } from '../types'

interface LotteryStatsDialogProps {
  campaign: LotteryCampaign | null
  onOpenChange: (open: boolean) => void
}

function percent(value: number) {
  return `${(value * 100).toFixed(2)}%`
}

export function LotteryStatsDialog(props: LotteryStatsDialogProps) {
  const { t } = useTranslation()
  const id = props.campaign?.id ?? 0
  const { data } = useQuery({
    queryKey: ['lottery-admin-stats', id],
    queryFn: async () => (await getLotteryCampaignStats(id)).data ?? null,
    enabled: id > 0,
  })

  const totalDraws = data?.summary.draws ?? 0
  const hitsById = new Map((data?.prizes ?? []).map((p) => [p.prize_id, p]))
  const campaign = data?.campaign ?? props.campaign

  return (
    <Dialog open={props.campaign !== null} onOpenChange={props.onOpenChange}>
      <DialogContent className='sm:max-w-2xl'>
        <DialogHeader>
          <DialogTitle>
            {t('Statistics')} · {props.campaign?.name}
          </DialogTitle>
        </DialogHeader>

        <div className='grid grid-cols-3 gap-3'>
          {[
            {
              label: t('Participants'),
              value: String(data?.summary.participants ?? 0),
            },
            { label: t('Total draws'), value: String(totalDraws) },
            {
              label: t('Issued'),
              value: formatQuota(data?.summary.quota ?? 0),
            },
          ].map((item) => (
            <div key={item.label} className='rounded-lg border p-3'>
              <div className='text-muted-foreground text-xs'>{item.label}</div>
              <div className='text-lg font-semibold'>{item.value}</div>
            </div>
          ))}
        </div>

        <div className='overflow-x-auto rounded-lg border'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('Prize')}</TableHead>
                <TableHead className='text-right'>
                  {t('Configured odds')}
                </TableHead>
                <TableHead className='text-right'>{t('Actual rate')}</TableHead>
                <TableHead className='text-right'>{t('Hits')}</TableHead>
                <TableHead className='text-right'>{t('Issued')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(campaign?.prizes ?? []).map((prize) => {
                const stat = hitsById.get(prize.id)
                const hits = stat?.hits ?? 0
                return (
                  <TableRow key={prize.id}>
                    <TableCell>{prize.name}</TableCell>
                    <TableCell className='text-right'>
                      {percent((prize.weight ?? 0) / LOTTERY_WEIGHT_TOTAL)}
                    </TableCell>
                    <TableCell className='text-right'>
                      {totalDraws > 0 ? percent(hits / totalDraws) : '-'}
                    </TableCell>
                    <TableCell className='text-right'>{hits}</TableCell>
                    <TableCell className='text-right'>
                      {formatQuota(stat?.quota ?? 0)}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      </DialogContent>
    </Dialog>
  )
}

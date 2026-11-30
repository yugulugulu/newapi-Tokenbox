import { useQuery } from '@tanstack/react-query'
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
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatQuota } from '@/lib/format'

import { getLotteryCampaigns, getLotteryDraws } from '../api'
import { LotteryPager } from './lottery-pager'

const PAGE_SIZE = 20

export function LotteryDrawsTable() {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const [campaignId, setCampaignId] = useState(0)
  const [keyword, setKeyword] = useState('')
  const [appliedKeyword, setAppliedKeyword] = useState('')

  const { data: campaigns } = useQuery({
    queryKey: ['lottery-admin-campaign-options'],
    queryFn: async () => (await getLotteryCampaigns(1, 100)).data?.items ?? [],
  })

  const { data, isLoading } = useQuery({
    queryKey: ['lottery-admin-draws', page, campaignId, appliedKeyword],
    queryFn: async () => {
      const res = await getLotteryDraws({
        page,
        pageSize: PAGE_SIZE,
        campaignId,
        keyword: appliedKeyword,
      })
      return res.data ?? { items: [], total: 0, page, page_size: PAGE_SIZE }
    },
    placeholderData: (prev) => prev,
  })

  const items = data?.items ?? []

  return (
    <div className='space-y-3'>
      <div className='flex flex-wrap gap-2'>
        <NativeSelect
          aria-label={t('Campaign')}
          value={String(campaignId)}
          onChange={(e) => {
            setCampaignId(Number(e.target.value))
            setPage(1)
          }}
        >
          <NativeSelectOption value='0'>
            {t('All campaigns')}
          </NativeSelectOption>
          {(campaigns ?? []).map((c) => (
            <NativeSelectOption key={c.id} value={String(c.id)}>
              {c.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Input
          className='w-56'
          placeholder={t('User ID or username')}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              setAppliedKeyword(keyword.trim())
              setPage(1)
            }
          }}
        />
      </div>

      <div className='overflow-x-auto rounded-lg border'>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t('Time')}</TableHead>
              <TableHead>{t('User')}</TableHead>
              <TableHead>{t('Campaign')}</TableHead>
              <TableHead>{t('Prize')}</TableHead>
              <TableHead className='text-right'>{t('Quota')}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className='text-muted-foreground h-24 text-center'
                >
                  {isLoading ? t('Loading...') : t('No draw records')}
                </TableCell>
              </TableRow>
            ) : (
              items.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className='text-xs whitespace-nowrap'>
                    {new Date(d.created_at * 1000).toLocaleString()}
                  </TableCell>
                  <TableCell>
                    {d.username || '-'}
                    <span className='text-muted-foreground ml-1 text-xs'>
                      #{d.user_id}
                    </span>
                  </TableCell>
                  <TableCell>
                    {d.campaign_name || `#${d.campaign_id}`}
                  </TableCell>
                  <TableCell>{d.prize_name}</TableCell>
                  <TableCell className='text-right'>
                    {formatQuota(d.quota)}
                  </TableCell>
                </TableRow>
              ))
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
    </div>
  )
}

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
import { api } from '@/lib/api'

import type {
  ApiResponse,
  CurrentLotteries,
  LotteryCampaignAdminItem,
  LotteryCampaignInput,
  LotteryCampaignStats,
  LotteryDrawRecord,
  LotteryDrawResult,
  LotteryPromo,
  PageData,
} from './types'

export async function getCurrentLotteries(): Promise<
  ApiResponse<CurrentLotteries>
> {
  const res = await api.get('/api/lottery/current')
  return res.data
}

/** Public: open first-recharge campaigns, for visitors who are not signed in. */
export async function getLotteryPromo(): Promise<
  ApiResponse<{ campaigns: LotteryPromo[] }>
> {
  const res = await api.get('/api/lottery/promo', {
    skipBusinessError: true,
    skipErrorHandler: true,
  })
  return res.data
}

/** The dialog reports draw errors itself, so skip both global toasts. */
export async function drawLottery(
  campaignId: number
): Promise<ApiResponse<LotteryDrawResult>> {
  const res = await api.post(
    '/api/lottery/draw',
    { campaign_id: campaignId },
    { skipBusinessError: true, skipErrorHandler: true }
  )
  return res.data
}

export async function getLotteryCampaigns(
  page: number,
  pageSize: number
): Promise<ApiResponse<PageData<LotteryCampaignAdminItem>>> {
  const res = await api.get(
    `/api/lottery/admin/campaigns?p=${page}&page_size=${pageSize}`
  )
  return res.data
}

export async function createLotteryCampaign(
  data: LotteryCampaignInput
): Promise<ApiResponse> {
  const res = await api.post('/api/lottery/admin/campaigns', data)
  return res.data
}

export async function updateLotteryCampaign(
  id: number,
  data: LotteryCampaignInput
): Promise<ApiResponse> {
  const res = await api.put(`/api/lottery/admin/campaigns/${id}`, data)
  return res.data
}

export async function setLotteryCampaignEnabled(
  id: number,
  enabled: boolean
): Promise<ApiResponse> {
  const res = await api.patch(`/api/lottery/admin/campaigns/${id}/status`, {
    enabled,
  })
  return res.data
}

export async function deleteLotteryCampaign(id: number): Promise<ApiResponse> {
  const res = await api.delete(`/api/lottery/admin/campaigns/${id}`)
  return res.data
}

export async function getLotteryCampaignStats(
  id: number
): Promise<ApiResponse<LotteryCampaignStats>> {
  const res = await api.get(`/api/lottery/admin/campaigns/${id}/stats`)
  return res.data
}

export async function getLotteryDraws(params: {
  page: number
  pageSize: number
  campaignId?: number
  keyword?: string
}): Promise<ApiResponse<PageData<LotteryDrawRecord>>> {
  const query = new URLSearchParams({
    p: String(params.page),
    page_size: String(params.pageSize),
  })
  if (params.campaignId) query.set('campaign_id', String(params.campaignId))
  if (params.keyword) query.set('keyword', params.keyword)
  const res = await api.get(`/api/lottery/admin/draws?${query.toString()}`)
  return res.data
}

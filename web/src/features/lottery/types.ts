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

export interface ApiResponse<T = unknown> {
  success: boolean
  message?: string
  data?: T
}

export interface PageData<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export type LotteryRechargeWindow = 'month' | 'campaign' | 'days'

/** Prize weights are basis points; all weights in a campaign sum to 10000. */
export const LOTTERY_WEIGHT_TOTAL = 10000

export interface LotteryPrize {
  id: string
  name: string
  quota: number
  color: string
  weight?: number
}

export interface LotteryCampaign {
  id: number
  name: string
  description: string
  enabled: boolean
  start_time: number
  end_time: number
  draws_per_user: number
  min_recharge_minor: number
  recharge_window: LotteryRechargeWindow
  recharge_window_days: number
  show_probability: boolean
  prizes: LotteryPrize[]
  created_at?: number
  updated_at?: number
}

export interface LotteryCampaignAdminItem extends LotteryCampaign {
  draws: number
  participants: number
  issued_quota: number
}

export interface LotteryUserState {
  eligible: boolean
  recharged_minor: number
  used: number
  remaining: number
}

export interface LotteryDraw {
  id: number
  campaign_id: number
  user_id: number
  seq: number
  prize_id: string
  prize_name: string
  quota: number
  created_at: number
}

export interface LotteryDrawRecord extends LotteryDraw {
  username: string
  campaign_name: string
}

export interface CurrentLottery {
  campaign: Omit<LotteryCampaign, 'enabled'>
  state: LotteryUserState
  draws: LotteryDraw[]
}

export interface LotteryDrawResult {
  prize_id: string
  prize_name: string
  quota: number
  remaining: number
}

export interface LotteryCampaignStats {
  campaign: LotteryCampaign
  summary: { draws: number; participants: number; quota: number }
  prizes: {
    prize_id: string
    prize_name: string
    hits: number
    quota: number
  }[]
}

export type LotteryCampaignInput = Omit<
  LotteryCampaign,
  'id' | 'created_at' | 'updated_at'
>

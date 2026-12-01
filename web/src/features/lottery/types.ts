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

export type LotteryRechargeWindow = 'month' | 'campaign' | 'days' | 'range'

/**
 * fixed: a fixed number of draws once the recharge threshold is met.
 * first_recharge: one draw if the first-ever recharge, made after the
 * campaign started, meets the threshold.
 * cumulative: one draw per `min_recharge_minor` recharged in the window.
 */
export type LotteryType = 'fixed' | 'first_recharge' | 'cumulative'

export type LotteryFirstRechargeStatus =
  | 'none'
  | 'in_progress'
  | 'qualified'
  | 'expired'
  | 'before_campaign'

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
  type: LotteryType
  enabled: boolean
  start_time: number
  /** 0 means the campaign never ends. */
  end_time: number
  draws_per_user: number
  min_recharge_minor: number
  recharge_window: LotteryRechargeWindow
  recharge_window_days: number
  recharge_from: number
  recharge_to: number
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
  allowed: number
  used: number
  remaining: number
  /** Cumulative campaigns: recharge still needed for the next draw. */
  next_gap_minor: number
  first_recharge_status?: LotteryFirstRechargeStatus
  /** First-recharge: when the new user's accumulation period ends (0 = none). */
  first_recharge_deadline?: number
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

export interface CurrentLotteries {
  campaigns: CurrentLottery[]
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

/** Public summary of an open first-recharge campaign for the homepage. */
export interface LotteryPromo {
  id: number
  name: string
  description: string
  min_recharge_minor: number
  recharge_window_days: number
  top_prize_name: string
}

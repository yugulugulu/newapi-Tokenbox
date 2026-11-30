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
import type { LotteryPrize } from '../types'

export const LOTTERY_SPIN_MS = 3000

/** System font stack: SF Pro on Apple devices, PingFang for Chinese. */
export const LOTTERY_FONT_STACK =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Helvetica Neue", system-ui, sans-serif'

/** Apple system colors, in an order where neighbours always contrast. */
export const LOTTERY_DEFAULT_COLORS = [
  '#FF2D55',
  '#FF9500',
  '#34C759',
  '#007AFF',
  '#AF52DE',
  '#FFCC00',
  '#5AC8FA',
  '#FF3B30',
  '#5856D6',
  '#30D158',
  '#64D2FF',
  '#FF6482',
]

export function lotteryPrizeColor(prize: LotteryPrize, index: number) {
  return (
    prize.color || LOTTERY_DEFAULT_COLORS[index % LOTTERY_DEFAULT_COLORS.length]
  )
}

/**
 * Returns the absolute wheel rotation (degrees, clockwise) that lands the
 * fixed top pointer inside sector `index`. Rotation only ever grows so a
 * second spin keeps turning forward instead of unwinding.
 */
export function computeLotteryTarget(
  currentRotation: number,
  index: number,
  sectorCount: number,
  jitterRatio: number
) {
  const sector = 360 / sectorCount
  const center = (index + 0.5) * sector
  const jitter = jitterRatio * sector * 0.4
  const desired = (((360 - center - jitter) % 360) + 360) % 360
  const current = ((currentRotation % 360) + 360) % 360
  const delta = (desired - current + 360) % 360
  return currentRotation + 5 * 360 + delta
}

export const LOTTERY_CAMPAIGNS_QUERY_KEY = ['lottery-admin-campaigns']
export const CURRENT_LOTTERY_QUERY_KEY = ['lottery-current']

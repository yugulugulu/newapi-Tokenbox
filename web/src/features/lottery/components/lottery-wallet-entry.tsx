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
import { useState } from 'react'

import { useStatus } from '@/hooks/use-status'

import { getCurrentLotteries } from '../api'
import { CURRENT_LOTTERY_QUERY_KEY } from '../lib/wheel'
import { LotteryGiftPendant } from './lottery-gift-pendant'
import { LotteryWheelDialog } from './lottery-wheel-dialog'

/**
 * Wallet entry point. Must be rendered inside a `relative` container: on wide
 * layouts the gift hangs in the empty margin to the right of that container,
 * on narrower ones a compact gift button takes its own row.
 */
export function LotteryWalletEntry(props: { onRewarded: () => void }) {
  const { status } = useStatus()
  const enabled = status?.lottery_enabled === true
  const [open, setOpen] = useState(false)

  const { data, refetch } = useQuery({
    queryKey: CURRENT_LOTTERY_QUERY_KEY,
    queryFn: async () => {
      const res = await getCurrentLotteries()
      return res.success ? (res.data?.campaigns ?? []) : []
    },
    enabled,
    staleTime: 30_000,
  })

  if (!enabled || !data || data.length === 0) return null

  // One gift for every open campaign; its badge counts draws left in all.
  const remaining = data.reduce((sum, item) => sum + item.state.remaining, 0)

  const handleRewarded = () => {
    void refetch()
    props.onRewarded()
  }

  return (
    <>
      <div className='pointer-events-none absolute -top-5 left-full z-10 ml-8 hidden @min-[104rem]/content:block'>
        <div className='pointer-events-auto'>
          <LotteryGiftPendant
            remaining={remaining}
            onOpen={() => setOpen(true)}
          />
        </div>
      </div>
      <div className='flex justify-end @min-[104rem]/content:hidden'>
        <LotteryGiftPendant
          compact
          remaining={remaining}
          onOpen={() => setOpen(true)}
        />
      </div>
      <LotteryWheelDialog
        open={open}
        onOpenChange={setOpen}
        lotteries={data}
        onRewarded={handleRewarded}
      />
    </>
  )
}

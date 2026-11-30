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
import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'

import {
  LOTTERY_FONT_STACK,
  LOTTERY_SPIN_MS,
  lotteryPrizeColor,
} from '../lib/wheel'
import type { LotteryPrize } from '../types'

const SIZE = 240
const CENTER = SIZE / 2
const RADIUS = SIZE / 2

function polar(angleDeg: number, radius: number) {
  const rad = (angleDeg * Math.PI) / 180
  return [CENTER + radius * Math.sin(rad), CENTER - radius * Math.cos(rad)]
}

function sectorPath(start: number, end: number) {
  const [x1, y1] = polar(start, RADIUS)
  const [x2, y2] = polar(end, RADIUS)
  const largeArc = end - start > 180 ? 1 : 0
  return `M ${CENTER} ${CENTER} L ${x1} ${y1} A ${RADIUS} ${RADIUS} 0 ${largeArc} 1 ${x2} ${y2} Z`
}

/**
 * Labels run along the radius. On the left half they are flipped by 180° so
 * no label is ever upside down.
 */
function labelRotation(mid: number) {
  return mid > 180 ? mid + 90 : mid - 90
}

interface LotteryWheelProps {
  prizes: LotteryPrize[]
  rotation: number
  spinning?: boolean
  onSpinEnd?: () => void
  /** Rendered inside the white center hub, e.g. the draw button. */
  center?: ReactNode
  className?: string
}

export function LotteryWheel(props: LotteryWheelProps) {
  const count = Math.max(props.prizes.length, 1)
  const sector = 360 / count
  const maxChars = count > 8 ? 5 : 7
  const fontSize = count > 8 ? 10 : 11.5

  return (
    <div
      className={cn(
        'relative aspect-square w-full select-none',
        props.className
      )}
      style={{ fontFamily: LOTTERY_FONT_STACK }}
    >
      {/* Bezel */}
      <div className='absolute inset-0 rounded-full bg-gradient-to-b from-white to-neutral-200 shadow-[0_28px_60px_-24px_rgba(0,0,0,0.45),0_2px_6px_rgba(0,0,0,0.06)] ring-1 ring-black/5 dark:from-neutral-600 dark:to-neutral-900 dark:ring-white/10' />
      {/* Recessed well the disc sits in */}
      <div className='absolute inset-[2.6%] rounded-full bg-neutral-200 shadow-[inset_0_2px_6px_rgba(0,0,0,0.18)] dark:bg-black' />

      {/* Rotating disc */}
      <div
        className='absolute inset-[4%]'
        style={{
          transform: `rotate(${props.rotation}deg)`,
          transition: props.spinning
            ? `transform ${LOTTERY_SPIN_MS}ms cubic-bezier(0.16, 1, 0.3, 1)`
            : 'none',
          willChange: props.spinning ? 'transform' : undefined,
        }}
        onTransitionEnd={(event) => {
          if (event.propertyName === 'transform') {
            props.onSpinEnd?.()
          }
        }}
      >
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          className='size-full'
          aria-hidden='true'
        >
          <defs>
            <radialGradient id='lottery-depth' cx='50%' cy='50%' r='50%'>
              <stop offset='0%' stopColor='#fff' stopOpacity='0.22' />
              <stop offset='55%' stopColor='#fff' stopOpacity='0' />
              <stop offset='100%' stopColor='#000' stopOpacity='0.14' />
            </radialGradient>
          </defs>
          {props.prizes.map((prize, index) => (
            <path
              key={prize.id || `sector-${index}`}
              d={sectorPath(index * sector, (index + 1) * sector)}
              fill={lotteryPrizeColor(prize, index)}
            />
          ))}
          <circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            fill='url(#lottery-depth)'
          />
          {props.prizes.map((prize, index) => {
            const [x, y] = polar(index * sector, RADIUS)
            return (
              <line
                key={`divider-${prize.id || index}`}
                x1={CENTER}
                y1={CENTER}
                x2={x}
                y2={y}
                stroke='#fff'
                strokeOpacity={0.55}
                strokeWidth={1}
              />
            )
          })}
          {props.prizes.map((prize, index) => {
            const mid = (index + 0.5) * sector
            const [lx, ly] = polar(mid, RADIUS * 0.64)
            const name =
              prize.name.length > maxChars
                ? `${prize.name.slice(0, maxChars)}…`
                : prize.name
            return (
              <text
                key={`label-${prize.id || index}`}
                x={lx}
                y={ly}
                transform={`rotate(${labelRotation(mid)} ${lx} ${ly})`}
                textAnchor='middle'
                dominantBaseline='central'
                fill='#fff'
                style={{
                  fontSize,
                  fontWeight: 600,
                  letterSpacing: '0.02em',
                  paintOrder: 'stroke',
                  stroke: 'rgba(0,0,0,0.12)',
                  strokeWidth: 2,
                }}
              >
                {name}
              </text>
            )
          })}
        </svg>
      </div>

      {/* Fixed glass highlight: lit from the top-left, does not rotate */}
      <div className='pointer-events-none absolute inset-[4%] rounded-full bg-[radial-gradient(circle_at_30%_18%,rgba(255,255,255,0.38),transparent_52%)]' />

      {/* Pointer */}
      <svg
        viewBox='0 0 28 36'
        className='absolute top-[-3.5%] left-1/2 z-10 w-[10%] -translate-x-1/2 drop-shadow-[0_3px_4px_rgba(0,0,0,0.25)]'
        aria-hidden='true'
      >
        <path
          d='M14 35 C11 28 3 19 3 13 A11 11 0 0 1 25 13 C25 19 17 28 14 35 Z'
          className='fill-white dark:fill-neutral-100'
        />
        <circle cx='14' cy='13' r='4.2' className='fill-neutral-900' />
      </svg>

      {/* Center hub */}
      <div className='absolute top-1/2 left-1/2 z-10 flex size-[27%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white shadow-[0_6px_18px_rgba(0,0,0,0.22)] ring-1 ring-black/5 dark:bg-neutral-900 dark:ring-white/10'>
        {props.center}
      </div>
    </div>
  )
}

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
import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useStatus } from '@/hooks/use-status'
import { ROLE } from '@/lib/roles'
import { useAuthStore } from '@/stores/auth-store'

import { LotteryCampaignDrawer } from './components/lottery-campaign-drawer'
import { LotteryCampaignsTable } from './components/lottery-campaigns-table'
import { LotteryDrawsTable } from './components/lottery-draws-table'
import { LotteryStatsDialog } from './components/lottery-stats-dialog'
import { LOTTERY_CAMPAIGNS_QUERY_KEY } from './lib/wheel'
import type { LotteryCampaign } from './types'

export function LotteryManagement() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const { status } = useStatus()
  const isRoot = useAuthStore(
    (s) => (s.auth.user?.role ?? 0) >= ROLE.SUPER_ADMIN
  )
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<LotteryCampaign | null>(null)
  const [statsFor, setStatsFor] = useState<LotteryCampaign | null>(null)

  const openEditor = (campaign: LotteryCampaign | null) => {
    setEditing(campaign)
    setDrawerOpen(true)
  }

  return (
    <>
      <SectionPageLayout>
        <SectionPageLayout.Title>{t('Lottery')}</SectionPageLayout.Title>
        <SectionPageLayout.Actions>
          <Button size='sm' onClick={() => openEditor(null)}>
            <Plus /> {t('New lottery campaign')}
          </Button>
        </SectionPageLayout.Actions>
        <SectionPageLayout.Content>
          <div className='space-y-4'>
            {status?.lottery_enabled !== true ? (
              <Alert>
                <AlertDescription>
                  {t(
                    'Lottery is turned off site-wide, so users cannot see any campaign.'
                  )}{' '}
                  {isRoot ? (
                    <Link
                      to='/system-settings/billing/$section'
                      params={{ section: 'lottery' }}
                      className='text-primary underline-offset-4 hover:underline'
                    >
                      {t('Turn it on in System Settings')}
                    </Link>
                  ) : (
                    t('Ask a super administrator to turn it on.')
                  )}
                </AlertDescription>
              </Alert>
            ) : null}

            <Tabs defaultValue='campaigns'>
              <TabsList>
                <TabsTrigger value='campaigns'>{t('Campaigns')}</TabsTrigger>
                <TabsTrigger value='draws'>{t('Draw records')}</TabsTrigger>
              </TabsList>
              <TabsContent value='campaigns' className='pt-3'>
                <LotteryCampaignsTable
                  onEdit={openEditor}
                  onStats={setStatsFor}
                />
              </TabsContent>
              <TabsContent value='draws' className='pt-3'>
                <LotteryDrawsTable />
              </TabsContent>
            </Tabs>
          </div>
        </SectionPageLayout.Content>
      </SectionPageLayout>

      <LotteryCampaignDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        campaign={editing}
        onSaved={() =>
          void queryClient.invalidateQueries({
            queryKey: LOTTERY_CAMPAIGNS_QUERY_KEY,
          })
        }
      />
      <LotteryStatsDialog
        campaign={statsFor}
        onOpenChange={(open) => !open && setStatsFor(null)}
      />
    </>
  )
}

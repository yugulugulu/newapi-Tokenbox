package model

import (
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/config"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func setupLotteryTables(t *testing.T) {
	t.Helper()
	require.NoError(t, DB.AutoMigrate(&LotteryCampaign{}, &LotteryDraw{}))
	clean := func() {
		// A fresh session per delete: reusing one Unscoped() chain shares its
		// Statement, so later deletes would inherit the first one's state.
		for _, table := range []any{&LotteryDraw{}, &LotteryCampaign{}, &TopUp{}, &User{}} {
			require.NoError(t, DB.Session(&gorm.Session{AllowGlobalUpdate: true}).Unscoped().Delete(table).Error)
		}
	}
	clean()
	t.Cleanup(clean)
}

func setLotteryEnabled(t *testing.T, enabled bool) {
	t.Helper()
	cfg := config.GlobalConfig.Get("lottery_setting")
	value := "false"
	if enabled {
		value = "true"
	}
	require.NoError(t, config.UpdateConfigFromMap(cfg, map[string]string{"enabled": value}))
	t.Cleanup(func() { _ = config.UpdateConfigFromMap(cfg, map[string]string{"enabled": "false"}) })
}

func validLotteryCampaign() *LotteryCampaign {
	return &LotteryCampaign{
		Name:           "Double 12",
		Enabled:        true,
		StartTime:      1_000,
		EndTime:        2_000,
		DrawsPerUser:   2,
		RechargeWindow: LotteryRechargeWindowCampaign,
		PrizeList: []LotteryPrize{
			{Id: "a", Name: "$1", Quota: 500_000, Weight: 7000},
			{Id: "b", Name: "$5", Quota: 2_500_000, Weight: 3000},
		},
	}
}

func TestValidateLotteryCampaign(t *testing.T) {
	maxQuota := common.QuotaFromFloat(lotteryMaxPrizeUSD * common.QuotaPerUnit)
	tests := []struct {
		name    string
		mutate  func(c *LotteryCampaign)
		wantErr bool
	}{
		{name: "valid", mutate: func(c *LotteryCampaign) {}},
		{name: "weights must sum to 100%", mutate: func(c *LotteryCampaign) { c.PrizeList[1].Weight = 2999 }, wantErr: true},
		{name: "negative weight", mutate: func(c *LotteryCampaign) { c.PrizeList[0].Weight = -1; c.PrizeList[1].Weight = 10001 }, wantErr: true},
		{name: "end before start", mutate: func(c *LotteryCampaign) { c.EndTime = c.StartTime }, wantErr: true},
		{name: "one prize is too few", mutate: func(c *LotteryCampaign) { c.PrizeList = c.PrizeList[:1]; c.PrizeList[0].Weight = 10000 }, wantErr: true},
		{name: "zero quota prize", mutate: func(c *LotteryCampaign) { c.PrizeList[0].Quota = 0 }, wantErr: true},
		{name: "prize quota at cap", mutate: func(c *LotteryCampaign) { c.PrizeList[0].Quota = maxQuota }},
		{name: "prize quota above cap", mutate: func(c *LotteryCampaign) { c.PrizeList[0].Quota = maxQuota + 1 }, wantErr: true},
		{name: "draws per user above limit", mutate: func(c *LotteryCampaign) { c.DrawsPerUser = lotteryMaxDrawsPerUser + 1 }, wantErr: true},
		{name: "negative threshold", mutate: func(c *LotteryCampaign) { c.MinRechargeMinor = -1 }, wantErr: true},
		{name: "days window needs a day count", mutate: func(c *LotteryCampaign) { c.RechargeWindow = LotteryRechargeWindowDays }, wantErr: true},
		{name: "days window within range", mutate: func(c *LotteryCampaign) { c.RechargeWindow = LotteryRechargeWindowDays; c.RechargeWindowDays = 30 }},
		{name: "unknown window", mutate: func(c *LotteryCampaign) { c.RechargeWindow = "year" }, wantErr: true},
		{name: "bad color", mutate: func(c *LotteryCampaign) { c.PrizeList[0].Color = "red" }, wantErr: true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			c := validLotteryCampaign()
			tt.mutate(c)
			err := ValidateLotteryCampaign(c)
			if tt.wantErr {
				assert.ErrorIs(t, err, ErrLotteryInvalidInput)
			} else {
				assert.NoError(t, err)
			}
		})
	}
}

func TestValidateLotteryCampaignReplacesDuplicatePrizeIds(t *testing.T) {
	c := validLotteryCampaign()
	c.PrizeList[1].Id = "a"
	require.NoError(t, ValidateLotteryCampaign(c))
	assert.NotEqual(t, c.PrizeList[0].Id, c.PrizeList[1].Id)
}

func TestPickLotteryPrizeBoundaries(t *testing.T) {
	prizes := []LotteryPrize{
		{Id: "small", Weight: 7000},
		{Id: "never", Weight: 0},
		{Id: "big", Weight: 3000},
	}
	tests := []struct {
		roll int
		want string
	}{
		{roll: 0, want: "small"},
		{roll: 6999, want: "small"},
		{roll: 7000, want: "big"},
		{roll: LotteryWeightTotal - 1, want: "big"},
	}
	for _, tt := range tests {
		prize := pickLotteryPrize(prizes, tt.roll)
		require.NotNil(t, prize, "roll %d", tt.roll)
		assert.Equal(t, tt.want, prize.Id, "roll %d", tt.roll)
	}
}

func TestLotteryRechargeWindowStartUsesBeijingMonth(t *testing.T) {
	// 2026-12-01 03:00 in Beijing is still 2026-11-30 in UTC.
	now := time.Date(2026, 11, 30, 19, 0, 0, 0, time.UTC)
	c := &LotteryCampaign{RechargeWindow: LotteryRechargeWindowMonth}
	want := time.Date(2026, 12, 1, 0, 0, 0, 0, lotteryTimezone).Unix()
	assert.Equal(t, want, c.RechargeWindowStart(now))

	c = &LotteryCampaign{RechargeWindow: LotteryRechargeWindowDays, RechargeWindowDays: 7}
	assert.Equal(t, now.Unix()-7*86400, c.RechargeWindowStart(now))

	c = &LotteryCampaign{RechargeWindow: LotteryRechargeWindowCampaign, StartTime: 42}
	assert.Equal(t, int64(42), c.RechargeWindowStart(now))
}

func TestSumUserRechargeMinorCountsOnlyCNYSuccessSinceStart(t *testing.T) {
	setupLotteryTables(t)
	rows := []TopUp{
		{UserId: 1, TradeNo: "cny", Money: 50.5, PaymentCurrency: "CNY", Status: common.TopUpStatusSuccess, CompleteTime: 100},
		{UserId: 1, TradeNo: "legacy-subscription", Money: 188, Status: common.TopUpStatusSuccess, CompleteTime: 200},
		{UserId: 1, TradeNo: "usd", Money: 10, PaymentCurrency: "USD", Status: common.TopUpStatusSuccess, CompleteTime: 200},
		{UserId: 1, TradeNo: "pending", Money: 99, PaymentCurrency: "CNY", Status: common.TopUpStatusPending, CompleteTime: 200},
		{UserId: 1, TradeNo: "too-early", Money: 99, PaymentCurrency: "CNY", Status: common.TopUpStatusSuccess, CompleteTime: 99},
		{UserId: 2, TradeNo: "other-user", Money: 99, PaymentCurrency: "CNY", Status: common.TopUpStatusSuccess, CompleteTime: 200},
	}
	require.NoError(t, DB.Create(&rows).Error)

	total, err := SumUserRechargeMinor(1, 100)
	require.NoError(t, err)
	assert.Equal(t, int64(23850), total)
}

func TestDrawLotteryCreditsQuotaAndStopsAtAllowance(t *testing.T) {
	setupLotteryTables(t)
	setLotteryEnabled(t, true)
	user := User{Username: "lucky", AffCode: "lucky", Password: "x", Quota: 0, Status: common.UserStatusEnabled}
	require.NoError(t, DB.Create(&user).Error)

	now := time.Unix(1_500, 0)
	campaign := validLotteryCampaign()
	require.NoError(t, CreateLotteryCampaign(campaign))

	credited := 0
	for i := 0; i < campaign.DrawsPerUser; i++ {
		result, err := DrawLottery(user.Id, campaign.Id, now)
		require.NoError(t, err)
		assert.Equal(t, i+1, result.Draw.Seq)
		assert.Equal(t, campaign.DrawsPerUser-i-1, result.Remaining)
		credited += result.Draw.Quota
	}
	_, err := DrawLottery(user.Id, campaign.Id, now)
	assert.ErrorIs(t, err, ErrLotteryNoDrawsLeft)

	var reloaded User
	require.NoError(t, DB.First(&reloaded, user.Id).Error)
	assert.Equal(t, credited, reloaded.Quota)

	// A replayed seq (two requests that read the same count) must be rejected
	// by the unique index rather than granting a second reward.
	dup := LotteryDraw{CampaignId: campaign.Id, UserId: user.Id, Seq: 1, PrizeId: "a", Quota: 1}
	assert.Error(t, DB.Create(&dup).Error)
}

func TestDrawLotteryEnforcesGatesAndThreshold(t *testing.T) {
	setupLotteryTables(t)
	user := User{Username: "gated", AffCode: "gated", Password: "x", Status: common.UserStatusEnabled}
	require.NoError(t, DB.Create(&user).Error)
	campaign := validLotteryCampaign()
	campaign.MinRechargeMinor = 10000 // ¥100
	require.NoError(t, CreateLotteryCampaign(campaign))
	now := time.Unix(1_500, 0)

	_, err := DrawLottery(user.Id, campaign.Id, now)
	assert.ErrorIs(t, err, ErrLotteryDisabled)

	setLotteryEnabled(t, true)
	_, err = DrawLottery(user.Id, campaign.Id, time.Unix(2_000, 0))
	assert.ErrorIs(t, err, ErrLotteryNotOpen)

	_, err = DrawLottery(user.Id, campaign.Id, now)
	assert.ErrorIs(t, err, ErrLotteryNotEligible)

	require.NoError(t, DB.Create(&TopUp{UserId: user.Id, TradeNo: "t1", Money: 100, PaymentCurrency: "CNY", Status: common.TopUpStatusSuccess, CompleteTime: 1_200}).Error)
	_, err = DrawLottery(user.Id, campaign.Id, now)
	assert.NoError(t, err)
}

func TestLotteryCampaignOverlapAndAllowanceFloor(t *testing.T) {
	setupLotteryTables(t)
	setLotteryEnabled(t, true)
	first := validLotteryCampaign()
	require.NoError(t, CreateLotteryCampaign(first))

	overlapping := validLotteryCampaign()
	overlapping.StartTime, overlapping.EndTime = 1_999, 3_000
	assert.ErrorIs(t, CreateLotteryCampaign(overlapping), ErrLotteryOverlap)

	adjacent := validLotteryCampaign()
	adjacent.StartTime, adjacent.EndTime = 2_000, 3_000
	assert.NoError(t, CreateLotteryCampaign(adjacent))

	disabled := validLotteryCampaign()
	disabled.Enabled = false
	assert.NoError(t, CreateLotteryCampaign(disabled))
	assert.ErrorIs(t, SetLotteryCampaignEnabled(disabled.Id, true), ErrLotteryOverlap)

	user := User{Username: "drawer", AffCode: "drawer", Password: "x", Status: common.UserStatusEnabled}
	require.NoError(t, DB.Create(&user).Error)
	_, err := DrawLottery(user.Id, first.Id, time.Unix(1_500, 0))
	require.NoError(t, err)
	_, err = DrawLottery(user.Id, first.Id, time.Unix(1_500, 0))
	require.NoError(t, err)

	edited := validLotteryCampaign()
	edited.Id = first.Id
	edited.DrawsPerUser = 1
	assert.ErrorIs(t, UpdateLotteryCampaign(edited), ErrLotteryDrawsTooFew)

	edited.DrawsPerUser = 3
	edited.PrizeList[0].Name = "renamed"
	require.NoError(t, UpdateLotteryCampaign(edited))
	reloaded, err := GetLotteryCampaignById(first.Id)
	require.NoError(t, err)
	assert.Equal(t, 3, reloaded.DrawsPerUser)
	assert.Equal(t, "renamed", reloaded.PrizeList[0].Name)
}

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
		{name: "permanent campaign", mutate: func(c *LotteryCampaign) { c.EndTime = 0 }},
		{name: "custom range", mutate: func(c *LotteryCampaign) {
			c.RechargeWindow = LotteryRechargeWindowRange
			c.RechargeFrom = 10
			c.RechargeTo = 20
		}},
		{name: "custom range must end after it starts", mutate: func(c *LotteryCampaign) {
			c.RechargeWindow = LotteryRechargeWindowRange
			c.RechargeFrom = 20
			c.RechargeTo = 20
		}, wantErr: true},
		{name: "unknown type", mutate: func(c *LotteryCampaign) { c.Type = "daily" }, wantErr: true},
		{name: "cumulative needs a step amount", mutate: func(c *LotteryCampaign) { c.Type = LotteryTypeCumulative; c.MinRechargeMinor = 0 }, wantErr: true},
		{name: "cumulative without cap", mutate: func(c *LotteryCampaign) {
			c.Type = LotteryTypeCumulative
			c.MinRechargeMinor = 20000
			c.DrawsPerUser = 0
		}},
		{name: "cumulative rejects a sliding window", mutate: func(c *LotteryCampaign) {
			c.Type = LotteryTypeCumulative
			c.MinRechargeMinor = 20000
			c.RechargeWindow = LotteryRechargeWindowMonth
		}, wantErr: true},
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

func TestValidateLotteryCampaignForcesFirstRechargeToOneDraw(t *testing.T) {
	c := validLotteryCampaign()
	c.Type = LotteryTypeFirstRecharge
	c.DrawsPerUser = 9
	c.RechargeWindow = LotteryRechargeWindowMonth
	c.RechargeWindowDays = 7
	require.NoError(t, ValidateLotteryCampaign(c))
	assert.Equal(t, 1, c.DrawsPerUser)
	assert.Equal(t, LotteryRechargeWindowCampaign, c.RechargeWindow)
	assert.Equal(t, 7, c.RechargeWindowDays, "days after the first recharge are kept")

	c.RechargeWindowDays = lotteryMaxWindowDays + 1
	assert.ErrorIs(t, ValidateLotteryCampaign(c), ErrLotteryInvalidInput)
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

func TestLotteryRechargeRange(t *testing.T) {
	// 2026-12-01 03:00 in Beijing is still 2026-11-30 in UTC.
	now := time.Date(2026, 11, 30, 19, 0, 0, 0, time.UTC)
	tests := []struct {
		name      string
		campaign  LotteryCampaign
		wantSince int64
		wantUntil int64
	}{
		{name: "calendar month uses Beijing time", campaign: LotteryCampaign{RechargeWindow: LotteryRechargeWindowMonth}, wantSince: time.Date(2026, 12, 1, 0, 0, 0, 0, lotteryTimezone).Unix()},
		{name: "last N days", campaign: LotteryCampaign{RechargeWindow: LotteryRechargeWindowDays, RechargeWindowDays: 7}, wantSince: now.Unix() - 7*86400},
		{name: "since campaign start", campaign: LotteryCampaign{RechargeWindow: LotteryRechargeWindowCampaign, StartTime: 42}, wantSince: 42},
		{name: "custom range", campaign: LotteryCampaign{RechargeWindow: LotteryRechargeWindowRange, RechargeFrom: 100, RechargeTo: 200}, wantSince: 100, wantUntil: 200},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			since, until := tt.campaign.RechargeRange(now)
			assert.Equal(t, tt.wantSince, since)
			assert.Equal(t, tt.wantUntil, until)
		})
	}
}

func TestLotteryCampaignIsOpen(t *testing.T) {
	dated := LotteryCampaign{Enabled: true, StartTime: 100, EndTime: 200}
	permanent := LotteryCampaign{Enabled: true, StartTime: 100}
	assert.False(t, dated.IsOpen(time.Unix(99, 0)))
	assert.True(t, dated.IsOpen(time.Unix(100, 0)))
	assert.False(t, dated.IsOpen(time.Unix(200, 0)))
	assert.True(t, permanent.IsOpen(time.Unix(1<<40, 0)))
	permanent.Enabled = false
	assert.False(t, permanent.IsOpen(time.Unix(150, 0)))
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

	total, err := SumUserRechargeMinor(1, 100, 0)
	require.NoError(t, err)
	assert.Equal(t, int64(23850), total)

	// A closed range drops the order completed after `until`.
	total, err = SumUserRechargeMinor(1, 100, 199)
	require.NoError(t, err)
	assert.Equal(t, int64(5050), total)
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

func TestLotteryCampaignsMayRunConcurrentlyAndKeepAllowanceFloor(t *testing.T) {
	setupLotteryTables(t)
	setLotteryEnabled(t, true)
	first := validLotteryCampaign()
	require.NoError(t, CreateLotteryCampaign(first))

	overlapping := validLotteryCampaign()
	overlapping.StartTime, overlapping.EndTime = 1_999, 3_000
	require.NoError(t, CreateLotteryCampaign(overlapping))

	permanent := validLotteryCampaign()
	permanent.EndTime = 0
	require.NoError(t, CreateLotteryCampaign(permanent))

	open, err := GetOpenLotteryCampaigns(time.Unix(1_999, 0))
	require.NoError(t, err)
	assert.Len(t, open, 3)
	open, err = GetOpenLotteryCampaigns(time.Unix(5_000, 0))
	require.NoError(t, err)
	require.Len(t, open, 1)
	assert.Equal(t, permanent.Id, open[0].Id)

	user := User{Username: "drawer", AffCode: "drawer", Password: "x", Status: common.UserStatusEnabled}
	require.NoError(t, DB.Create(&user).Error)
	for i := 0; i < 2; i++ {
		_, err = DrawLottery(user.Id, first.Id, time.Unix(1_500, 0))
		require.NoError(t, err)
	}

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

func TestFirstRechargeLottery(t *testing.T) {
	setupLotteryTables(t)
	setLotteryEnabled(t, true)
	const day = int64(24 * 60 * 60)
	start := int64(10 * day)
	campaign := validLotteryCampaign()
	campaign.Type = LotteryTypeFirstRecharge
	campaign.MinRechargeMinor = 5000 // ¥50
	campaign.RechargeWindowDays = 7  // accumulate within 7 days of the first order
	campaign.StartTime = start
	campaign.EndTime = 0
	require.NoError(t, CreateLotteryCampaign(campaign))

	newUser := func(name string) User {
		u := User{Username: name, AffCode: name, Password: "x", Status: common.UserStatusEnabled}
		require.NoError(t, DB.Create(&u).Error)
		return u
	}
	recharge := func(userId int, tradeNo string, money float64, at int64) {
		require.NoError(t, DB.Create(&TopUp{UserId: userId, TradeNo: tradeNo, Money: money, PaymentCurrency: "CNY", Status: common.TopUpStatusSuccess, CompleteTime: at}).Error)
	}
	stateAt := func(u User, at int64) *LotteryUserState {
		state, err := GetLotteryUserState(campaign, u.Id, time.Unix(at, 0))
		require.NoError(t, err)
		return state
	}

	fresh := newUser("fresh")
	state := stateAt(fresh, start+day)
	assert.Equal(t, LotteryFirstRechargeNone, state.FirstRechargeStatus)
	assert.Equal(t, int64(5000), state.NextGapMinor)

	// ¥20 then ¥30 within the period reaches ¥50.
	split := newUser("split")
	first := start + day
	recharge(split.Id, "split-1", 20, first)
	state = stateAt(split, first+60)
	assert.Equal(t, LotteryFirstRechargePending, state.FirstRechargeStatus)
	assert.Equal(t, int64(3000), state.NextGapMinor)
	assert.Equal(t, first+7*day, state.FirstRechargeDeadline)
	recharge(split.Id, "split-2", 30, first+7*day) // the deadline itself still counts
	state = stateAt(split, first+7*day+60)
	assert.Equal(t, LotteryFirstRechargeQualified, state.FirstRechargeStatus)
	_, err := DrawLottery(split.Id, campaign.Id, time.Unix(first+7*day+60, 0))
	require.NoError(t, err)
	_, err = DrawLottery(split.Id, campaign.Id, time.Unix(first+7*day+60, 0))
	assert.ErrorIs(t, err, ErrLotteryNoDrawsLeft)

	// Money arriving after the period does not count, and the period expires.
	late := newUser("late")
	recharge(late.Id, "late-1", 20, first)
	recharge(late.Id, "late-2", 30, first+7*day+1)
	state = stateAt(late, first+8*day)
	assert.Equal(t, LotteryFirstRechargeExpired, state.FirstRechargeStatus)
	assert.Equal(t, int64(2000), state.RechargedMinor)
	_, err = DrawLottery(late.Id, campaign.Id, time.Unix(first+8*day, 0))
	assert.ErrorIs(t, err, ErrLotteryNotEligible)

	veteran := newUser("veteran")
	recharge(veteran.Id, "veteran-1", 500, start-1)
	recharge(veteran.Id, "veteran-2", 500, start+10)
	assert.Equal(t, LotteryFirstRechargeBeforeStart, stateAt(veteran, start+day).FirstRechargeStatus)

	edge := newUser("edge")
	recharge(edge.Id, "edge-1", 50, start)
	assert.Equal(t, LotteryFirstRechargeQualified, stateAt(edge, start+60).FirstRechargeStatus)

	// Without a time limit a new user can keep accumulating indefinitely.
	campaign.RechargeWindowDays = 0
	require.NoError(t, UpdateLotteryCampaign(campaign))
	state = stateAt(late, first+365*day)
	assert.Equal(t, LotteryFirstRechargeQualified, state.FirstRechargeStatus)
	assert.Equal(t, int64(0), state.FirstRechargeDeadline)
}

func TestCumulativeLotteryEarnsOneDrawPerStep(t *testing.T) {
	setupLotteryTables(t)
	setLotteryEnabled(t, true)
	campaign := validLotteryCampaign()
	campaign.Type = LotteryTypeCumulative
	campaign.MinRechargeMinor = 20000 // ¥200 per draw
	campaign.DrawsPerUser = 0         // no cap
	campaign.EndTime = 0
	require.NoError(t, CreateLotteryCampaign(campaign))
	now := time.Unix(2_000, 0)

	user := User{Username: "saver", AffCode: "saver", Password: "x", Status: common.UserStatusEnabled}
	require.NoError(t, DB.Create(&user).Error)
	require.NoError(t, DB.Create(&TopUp{UserId: user.Id, TradeNo: "before", Money: 1000, PaymentCurrency: "CNY", Status: common.TopUpStatusSuccess, CompleteTime: 999}).Error)
	require.NoError(t, DB.Create(&TopUp{UserId: user.Id, TradeNo: "c1", Money: 450, PaymentCurrency: "CNY", Status: common.TopUpStatusSuccess, CompleteTime: 1_500}).Error)

	state, err := GetLotteryUserState(campaign, user.Id, now)
	require.NoError(t, err)
	assert.Equal(t, 2, state.Allowed, "¥450 since start earns two ¥200 draws")
	assert.Equal(t, int64(15000), state.NextGapMinor, "¥150 more until the third draw")

	for i := 0; i < 2; i++ {
		_, err = DrawLottery(user.Id, campaign.Id, now)
		require.NoError(t, err)
	}
	_, err = DrawLottery(user.Id, campaign.Id, now)
	assert.ErrorIs(t, err, ErrLotteryNoDrawsLeft)

	// A cap stops further draws and clears the "recharge more" hint.
	campaign.DrawsPerUser = 2
	require.NoError(t, UpdateLotteryCampaign(campaign))
	require.NoError(t, DB.Create(&TopUp{UserId: user.Id, TradeNo: "c2", Money: 1000, PaymentCurrency: "CNY", Status: common.TopUpStatusSuccess, CompleteTime: 1_600}).Error)
	state, err = GetLotteryUserState(campaign, user.Id, now)
	require.NoError(t, err)
	assert.Equal(t, 2, state.Allowed)
	assert.Equal(t, 0, state.Remaining)
	assert.Equal(t, int64(0), state.NextGapMinor)
}

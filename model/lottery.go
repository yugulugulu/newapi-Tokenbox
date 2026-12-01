package model

import (
	"crypto/rand"
	"errors"
	"fmt"
	"math/big"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/setting/operation_setting"

	"github.com/shopspring/decimal"
	"gorm.io/gorm"
)

const (
	LotteryWeightTotal = 10000 // prize weights are basis points and must sum to this

	// LotteryTypeFixed gives every user whose recharge in the window reaches
	// MinRechargeMinor a fixed DrawsPerUser draws.
	LotteryTypeFixed = "fixed"
	// LotteryTypeFirstRecharge gives one draw to new users: their first-ever
	// successful recharge happened after the campaign started, and what they
	// recharged from that first order on reaches MinRechargeMinor within
	// RechargeWindowDays days (0 = no time limit).
	LotteryTypeFirstRecharge = "first_recharge"
	// LotteryTypeCumulative gives one draw per MinRechargeMinor recharged in the
	// window, capped by DrawsPerUser when it is greater than 0.
	LotteryTypeCumulative = "cumulative"

	LotteryRechargeWindowMonth    = "month"    // calendar month, Beijing time
	LotteryRechargeWindowCampaign = "campaign" // since the campaign started
	LotteryRechargeWindowDays     = "days"     // the last N days
	LotteryRechargeWindowRange    = "range"    // a fixed [RechargeFrom, RechargeTo] range

	LotteryFirstRechargeNone        = "none"            // never recharged
	LotteryFirstRechargePending     = "in_progress"     // still accumulating toward the threshold
	LotteryFirstRechargeQualified   = "qualified"       // reached the threshold and earned the draw
	LotteryFirstRechargeExpired     = "expired"         // the accumulation period ended below the threshold
	LotteryFirstRechargeBeforeStart = "before_campaign" // already recharged before the campaign

	lotteryMinPrizes          = 2
	lotteryMaxPrizes          = 12
	lotteryMaxDrawsPerUser    = 100
	lotteryMaxCumulativeDraws = 1000
	lotteryMaxWindowDays      = 365
	lotteryMaxPrizeUSD        = 1000
)

// lotteryTimezone anchors "this month" to Beijing time regardless of the
// container's TZ, so the month boundary never drifts by eight hours.
var lotteryTimezone = time.FixedZone("CST", 8*3600)

var lotteryColorPattern = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

var (
	ErrLotteryDisabled     = errors.New("抽奖功能未开启")
	ErrLotteryNotFound     = errors.New("抽奖活动不存在")
	ErrLotteryNotOpen      = errors.New("抽奖活动未在进行中")
	ErrLotteryNotEligible  = errors.New("未达到抽奖门槛")
	ErrLotteryNoDrawsLeft  = errors.New("抽奖次数已用完")
	ErrLotteryBusy         = errors.New("操作太快，请稍后再试")
	ErrLotteryDrawFailed   = errors.New("抽奖失败，请稍后再试")
	ErrLotteryDrawsTooFew  = errors.New("每人次数不能低于已有用户的抽奖次数")
	ErrLotteryInvalidInput = errors.New("抽奖活动配置无效")
)

// LotteryPrize is one wheel sector. Weight is in basis points of
// LotteryWeightTotal; integers keep the total exact.
type LotteryPrize struct {
	Id     string `json:"id"`
	Name   string `json:"name"`
	Quota  int    `json:"quota"`
	Weight int    `json:"weight"`
	Color  string `json:"color"`
}

type LotteryCampaign struct {
	Id          int    `json:"id"`
	Name        string `json:"name" gorm:"type:varchar(64);not null"`
	Description string `json:"description" gorm:"type:varchar(255)"`
	Type        string `json:"type" gorm:"type:varchar(16)"` // empty means fixed (campaigns created before types existed)
	Enabled     bool   `json:"enabled"`
	StartTime   int64  `json:"start_time" gorm:"bigint;index"`
	EndTime     int64  `json:"end_time" gorm:"bigint;index"` // 0 means the campaign never ends
	// DrawsPerUser is the fixed allowance for fixed campaigns, always 1 for
	// first-recharge campaigns, and an optional cap (0 = no cap) for
	// cumulative campaigns.
	DrawsPerUser int `json:"draws_per_user"`
	// MinRechargeMinor (CNY fen) is the threshold for fixed campaigns, the
	// minimum first order for first-recharge campaigns, and the amount per
	// draw for cumulative campaigns.
	MinRechargeMinor   int64          `json:"min_recharge_minor"`
	RechargeWindow     string         `json:"recharge_window" gorm:"type:varchar(16)"`
	RechargeWindowDays int            `json:"recharge_window_days"`
	RechargeFrom       int64          `json:"recharge_from" gorm:"bigint"` // range window only
	RechargeTo         int64          `json:"recharge_to" gorm:"bigint"`   // range window only, inclusive
	ShowProbability    bool           `json:"show_probability"`
	Prizes             string         `json:"-" gorm:"type:text"`
	PrizeList          []LotteryPrize `json:"prizes" gorm:"-:all"`
	CreatedAt          int64          `json:"created_at" gorm:"bigint"`
	UpdatedAt          int64          `json:"updated_at" gorm:"bigint"`
	DeletedAt          gorm.DeletedAt `json:"-" gorm:"index"`
}

// LotteryDraw records one draw. Prize fields are a snapshot so later campaign
// edits never rewrite history. The unique (campaign, user, seq) index is what
// stops concurrent requests from exceeding a user's draw allowance.
type LotteryDraw struct {
	Id         int    `json:"id"`
	CampaignId int    `json:"campaign_id" gorm:"not null;uniqueIndex:idx_lottery_draw_seq,priority:1"`
	UserId     int    `json:"user_id" gorm:"not null;uniqueIndex:idx_lottery_draw_seq,priority:2;index"`
	Seq        int    `json:"seq" gorm:"not null;uniqueIndex:idx_lottery_draw_seq,priority:3"`
	PrizeId    string `json:"prize_id" gorm:"type:varchar(32)"`
	PrizeName  string `json:"prize_name" gorm:"type:varchar(64)"`
	Quota      int    `json:"quota"`
	CreatedAt  int64  `json:"created_at" gorm:"bigint;index"`
}

func (c *LotteryCampaign) BeforeSave(tx *gorm.DB) error {
	data, err := common.Marshal(c.PrizeList)
	if err != nil {
		return err
	}
	c.Prizes = string(data)
	return nil
}

func (c *LotteryCampaign) AfterFind(tx *gorm.DB) error {
	if c.Type == "" {
		c.Type = LotteryTypeFixed
	}
	c.PrizeList = []LotteryPrize{}
	if c.Prizes == "" {
		return nil
	}
	if err := common.UnmarshalJsonStr(c.Prizes, &c.PrizeList); err != nil {
		common.SysError(fmt.Sprintf("lottery campaign %d has invalid prizes: %v", c.Id, err))
	}
	return nil
}

// IsOpen reports whether users may draw at the given time.
func (c *LotteryCampaign) IsOpen(now time.Time) bool {
	ts := now.Unix()
	return c.Enabled && ts >= c.StartTime && (c.EndTime == 0 || ts < c.EndTime)
}

// RechargeRange returns the [since, until] unix range whose successful
// recharges count toward the campaign; until 0 means up to now.
func (c *LotteryCampaign) RechargeRange(now time.Time) (since int64, until int64) {
	switch c.RechargeWindow {
	case LotteryRechargeWindowCampaign:
		return c.StartTime, 0
	case LotteryRechargeWindowDays:
		return now.Add(-time.Duration(c.RechargeWindowDays) * 24 * time.Hour).Unix(), 0
	case LotteryRechargeWindowRange:
		return c.RechargeFrom, c.RechargeTo
	default:
		local := now.In(lotteryTimezone)
		return time.Date(local.Year(), local.Month(), 1, 0, 0, 0, 0, lotteryTimezone).Unix(), 0
	}
}

// ValidateLotteryCampaign checks every field that does not need the database.
// It normalizes the type, type-specific fields, prize ids and names in place.
func ValidateLotteryCampaign(c *LotteryCampaign) error {
	c.Name = strings.TrimSpace(c.Name)
	c.Description = strings.TrimSpace(c.Description)
	if n := utf8.RuneCountInString(c.Name); n == 0 || n > 50 {
		return fmt.Errorf("%w: 活动名称长度需为 1-50 个字符", ErrLotteryInvalidInput)
	}
	if utf8.RuneCountInString(c.Description) > 200 {
		return fmt.Errorf("%w: 活动说明不能超过 200 个字符", ErrLotteryInvalidInput)
	}
	if c.StartTime <= 0 {
		return fmt.Errorf("%w: 请设置开始时间", ErrLotteryInvalidInput)
	}
	if c.EndTime != 0 && c.EndTime <= c.StartTime {
		return fmt.Errorf("%w: 结束时间必须晚于开始时间", ErrLotteryInvalidInput)
	}
	if c.MinRechargeMinor < 0 {
		return fmt.Errorf("%w: 充值门槛不能为负数", ErrLotteryInvalidInput)
	}

	if c.Type == "" {
		c.Type = LotteryTypeFixed
	}
	switch c.Type {
	case LotteryTypeFixed:
		if c.DrawsPerUser < 1 || c.DrawsPerUser > lotteryMaxDrawsPerUser {
			return fmt.Errorf("%w: 每人次数需为 1-%d", ErrLotteryInvalidInput, lotteryMaxDrawsPerUser)
		}
	case LotteryTypeFirstRecharge:
		c.DrawsPerUser = 1
		// The window always starts at each user's first order; only its
		// length (RechargeWindowDays, 0 = unlimited) is configurable.
		if c.RechargeWindowDays < 0 || c.RechargeWindowDays > lotteryMaxWindowDays {
			return fmt.Errorf("%w: 首充累计天数需为 0-%d（0 表示不限）", ErrLotteryInvalidInput, lotteryMaxWindowDays)
		}
		c.RechargeWindow = LotteryRechargeWindowCampaign
		c.RechargeFrom, c.RechargeTo = 0, 0
	case LotteryTypeCumulative:
		if c.MinRechargeMinor <= 0 {
			return fmt.Errorf("%w: 累充抽奖需设置每次抽奖所需的充值金额", ErrLotteryInvalidInput)
		}
		if c.DrawsPerUser < 0 || c.DrawsPerUser > lotteryMaxCumulativeDraws {
			return fmt.Errorf("%w: 每人次数上限需为 0-%d（0 表示不限）", ErrLotteryInvalidInput, lotteryMaxCumulativeDraws)
		}
		// Draws are never taken back, so the window must not slide or reset.
		if c.RechargeWindow != LotteryRechargeWindowCampaign && c.RechargeWindow != LotteryRechargeWindowRange {
			return fmt.Errorf("%w: 累充抽奖只能按活动期间或自定义时间段统计", ErrLotteryInvalidInput)
		}
	default:
		return fmt.Errorf("%w: 未知的抽奖类型", ErrLotteryInvalidInput)
	}

	switch c.RechargeWindow {
	case LotteryRechargeWindowMonth, LotteryRechargeWindowCampaign:
		if c.Type != LotteryTypeFirstRecharge {
			c.RechargeWindowDays = 0
		}
		c.RechargeFrom, c.RechargeTo = 0, 0
	case LotteryRechargeWindowDays:
		if c.RechargeWindowDays < 1 || c.RechargeWindowDays > lotteryMaxWindowDays {
			return fmt.Errorf("%w: 统计天数需为 1-%d", ErrLotteryInvalidInput, lotteryMaxWindowDays)
		}
		c.RechargeFrom, c.RechargeTo = 0, 0
	case LotteryRechargeWindowRange:
		if c.RechargeFrom <= 0 || c.RechargeTo <= c.RechargeFrom {
			return fmt.Errorf("%w: 充值统计的结束时间必须晚于开始时间", ErrLotteryInvalidInput)
		}
		c.RechargeWindowDays = 0
	default:
		return fmt.Errorf("%w: 未知的门槛统计口径", ErrLotteryInvalidInput)
	}

	if len(c.PrizeList) < lotteryMinPrizes || len(c.PrizeList) > lotteryMaxPrizes {
		return fmt.Errorf("%w: 奖品数量需为 %d-%d 个", ErrLotteryInvalidInput, lotteryMinPrizes, lotteryMaxPrizes)
	}
	maxQuota := common.QuotaFromFloat(lotteryMaxPrizeUSD * common.QuotaPerUnit)
	seen := make(map[string]bool, len(c.PrizeList))
	totalWeight := 0
	for i := range c.PrizeList {
		prize := &c.PrizeList[i]
		prize.Name = strings.TrimSpace(prize.Name)
		if n := utf8.RuneCountInString(prize.Name); n == 0 || n > 20 {
			return fmt.Errorf("%w: 第 %d 个奖品名称长度需为 1-20 个字符", ErrLotteryInvalidInput, i+1)
		}
		if prize.Quota <= 0 || prize.Quota > maxQuota {
			return fmt.Errorf("%w: 第 %d 个奖品额度需大于 0 且不超过 $%d", ErrLotteryInvalidInput, i+1, lotteryMaxPrizeUSD)
		}
		if prize.Weight < 0 || prize.Weight > LotteryWeightTotal {
			return fmt.Errorf("%w: 第 %d 个奖品概率无效", ErrLotteryInvalidInput, i+1)
		}
		if prize.Color != "" && !lotteryColorPattern.MatchString(prize.Color) {
			return fmt.Errorf("%w: 第 %d 个奖品颜色无效", ErrLotteryInvalidInput, i+1)
		}
		if prize.Id == "" || len(prize.Id) > 32 || seen[prize.Id] {
			prize.Id = common.GetRandomString(8)
		}
		seen[prize.Id] = true
		totalWeight += prize.Weight
	}
	if totalWeight != LotteryWeightTotal {
		return fmt.Errorf("%w: 奖品概率合计必须等于 100%%", ErrLotteryInvalidInput)
	}
	return nil
}

// lotteryMaxUsedDraws is the most draws any single user has made in the
// campaign; seq increases by one per draw, so MAX(seq) is that number.
func lotteryMaxUsedDraws(campaignId int) (int, error) {
	var maxSeq int
	err := DB.Model(&LotteryDraw{}).Where("campaign_id = ?", campaignId).
		Select("COALESCE(MAX(seq), 0)").Scan(&maxSeq).Error
	return maxSeq, err
}

func CreateLotteryCampaign(c *LotteryCampaign) error {
	c.Id = 0
	if err := ValidateLotteryCampaign(c); err != nil {
		return err
	}
	return DB.Create(c).Error
}

func UpdateLotteryCampaign(c *LotteryCampaign) error {
	if _, err := GetLotteryCampaignById(c.Id); err != nil {
		return err
	}
	if err := ValidateLotteryCampaign(c); err != nil {
		return err
	}
	// A cumulative campaign without a cap (0) can never fall below usage.
	if c.DrawsPerUser > 0 {
		used, err := lotteryMaxUsedDraws(c.Id)
		if err != nil {
			return err
		}
		if c.DrawsPerUser < used {
			return fmt.Errorf("%w（当前最多 %d 次）", ErrLotteryDrawsTooFew, used)
		}
	}
	// Model(c) (not a fresh struct) so BeforeSave serializes c.PrizeList.
	return DB.Model(c).
		Select("name", "description", "type", "enabled", "start_time", "end_time", "draws_per_user",
			"min_recharge_minor", "recharge_window", "recharge_window_days", "recharge_from", "recharge_to",
			"show_probability", "prizes", "updated_at").
		Updates(c).Error
}

func SetLotteryCampaignEnabled(id int, enabled bool) error {
	if _, err := GetLotteryCampaignById(id); err != nil {
		return err
	}
	return DB.Model(&LotteryCampaign{Id: id}).Update("enabled", enabled).Error
}

// DeleteLotteryCampaign soft-deletes the campaign; its draw records remain.
func DeleteLotteryCampaign(id int) error {
	result := DB.Delete(&LotteryCampaign{}, id)
	if result.Error != nil {
		return result.Error
	}
	if result.RowsAffected == 0 {
		return ErrLotteryNotFound
	}
	return nil
}

func GetLotteryCampaignById(id int) (*LotteryCampaign, error) {
	var campaign LotteryCampaign
	if err := DB.First(&campaign, id).Error; err != nil {
		if errors.Is(err, gorm.ErrRecordNotFound) {
			return nil, ErrLotteryNotFound
		}
		return nil, err
	}
	return &campaign, nil
}

func GetAllLotteryCampaigns(startIdx int, num int) ([]*LotteryCampaign, int64, error) {
	var campaigns []*LotteryCampaign
	var total int64
	if err := DB.Model(&LotteryCampaign{}).Count(&total).Error; err != nil {
		return nil, 0, err
	}
	err := DB.Order("id desc").Limit(num).Offset(startIdx).Find(&campaigns).Error
	return campaigns, total, err
}

// GetOpenLotteryCampaigns returns every campaign users can draw from now.
func GetOpenLotteryCampaigns(now time.Time) ([]*LotteryCampaign, error) {
	var campaigns []*LotteryCampaign
	ts := now.Unix()
	err := DB.Where("enabled = ? AND start_time <= ? AND (end_time = 0 OR end_time > ?)", true, ts, ts).
		Order("start_time asc, id asc").Find(&campaigns).Error
	return campaigns, err
}

// lotteryRechargeMinor converts one top-up to CNY fen, or reports false for
// orders in other currencies. Rows without a currency predate the currency
// column and were all paid through epay in CNY. Other currencies are skipped
// because there is no reliable exchange rate snapshot.
func lotteryRechargeMinor(money float64, currency string) (int64, bool) {
	currency = strings.ToUpper(strings.TrimSpace(currency))
	if currency != "" && currency != "CNY" {
		return 0, false
	}
	return decimal.NewFromFloat(money).Mul(decimal.NewFromInt(100)).Round(0).IntPart(), true
}

// lotteryRechargeQuery selects a user's successful recharges. Subscription
// purchases paid online already write a top_ups row (see
// upsertSubscriptionTopUpTx), so they are included and must not be added
// again from subscription_orders; balance purchases are not new money.
func lotteryRechargeQuery(userId int) *gorm.DB {
	return DB.Model(&TopUp{}).
		Where("user_id = ? AND status = ? AND money > 0", userId, common.TopUpStatusSuccess).
		Where("payment_method <> ?", PaymentMethodBalance)
}

// SumUserRechargeMinor sums successful CNY recharges (in fen) completed in
// [since, until]; until 0 means no upper bound.
func SumUserRechargeMinor(userId int, since int64, until int64) (int64, error) {
	var rows []struct {
		Money           float64
		PaymentCurrency string
	}
	query := lotteryRechargeQuery(userId).Select("money, payment_currency").Where("complete_time >= ?", since)
	if until > 0 {
		query = query.Where("complete_time <= ?", until)
	}
	if err := query.Find(&rows).Error; err != nil {
		return 0, err
	}
	var total int64
	for _, row := range rows {
		if minor, ok := lotteryRechargeMinor(row.Money, row.PaymentCurrency); ok {
			total += minor
		}
	}
	return total, nil
}

type LotteryUserState struct {
	Eligible       bool  `json:"eligible"`
	RechargedMinor int64 `json:"recharged_minor"`
	Allowed        int   `json:"allowed"`
	Used           int   `json:"used"`
	Remaining      int   `json:"remaining"`
	// NextGapMinor is how much more a cumulative-campaign user must recharge
	// for the next draw; 0 once the cap is reached.
	NextGapMinor int64 `json:"next_gap_minor"`
	// FirstRechargeStatus explains first-recharge eligibility.
	FirstRechargeStatus string `json:"first_recharge_status,omitempty"`
	// FirstRechargeDeadline is when a new user's accumulation period ends;
	// 0 when there is no time limit or no first recharge yet.
	FirstRechargeDeadline int64 `json:"first_recharge_deadline,omitempty"`
}

// lotteryFirstRechargeState judges a new user against a first-recharge
// campaign: the first-ever successful recharge must come after the campaign
// started, and recharges from that order on must reach the threshold within
// the configured number of days.
func lotteryFirstRechargeState(c *LotteryCampaign, userId int, now time.Time, state *LotteryUserState) error {
	var first TopUp
	err := lotteryRechargeQuery(userId).Order("complete_time asc, id asc").First(&first).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		state.FirstRechargeStatus = LotteryFirstRechargeNone
		state.NextGapMinor = c.MinRechargeMinor
		return nil
	}
	if err != nil {
		return err
	}
	if first.CompleteTime < c.StartTime {
		state.FirstRechargeStatus = LotteryFirstRechargeBeforeStart
		return nil
	}
	var deadline int64
	if c.RechargeWindowDays > 0 {
		deadline = first.CompleteTime + int64(c.RechargeWindowDays)*24*60*60
	}
	recharged, err := SumUserRechargeMinor(userId, first.CompleteTime, deadline)
	if err != nil {
		return err
	}
	state.RechargedMinor = recharged
	state.FirstRechargeDeadline = deadline
	switch {
	case recharged >= c.MinRechargeMinor:
		state.FirstRechargeStatus = LotteryFirstRechargeQualified
		state.Allowed = 1
	case deadline > 0 && now.Unix() > deadline:
		state.FirstRechargeStatus = LotteryFirstRechargeExpired
	default:
		state.FirstRechargeStatus = LotteryFirstRechargePending
		state.NextGapMinor = c.MinRechargeMinor - recharged
	}
	return nil
}

func GetLotteryUserState(c *LotteryCampaign, userId int, now time.Time) (*LotteryUserState, error) {
	var used int64
	if err := DB.Model(&LotteryDraw{}).Where("campaign_id = ? AND user_id = ?", c.Id, userId).Count(&used).Error; err != nil {
		return nil, err
	}
	state := &LotteryUserState{Used: int(used)}

	switch c.Type {
	case LotteryTypeFirstRecharge:
		if err := lotteryFirstRechargeState(c, userId, now, state); err != nil {
			return nil, err
		}
	case LotteryTypeCumulative:
		since, until := c.RechargeRange(now)
		recharged, err := SumUserRechargeMinor(userId, since, until)
		if err != nil {
			return nil, err
		}
		state.RechargedMinor = recharged
		earned := int(min(recharged/c.MinRechargeMinor, lotteryMaxCumulativeDraws))
		if c.DrawsPerUser > 0 && earned >= c.DrawsPerUser {
			earned = c.DrawsPerUser
		} else {
			state.NextGapMinor = c.MinRechargeMinor - recharged%c.MinRechargeMinor
		}
		state.Allowed = earned
	default:
		since, until := c.RechargeRange(now)
		recharged, err := SumUserRechargeMinor(userId, since, until)
		if err != nil {
			return nil, err
		}
		state.RechargedMinor = recharged
		if recharged >= c.MinRechargeMinor {
			state.Allowed = c.DrawsPerUser
		}
	}

	state.Eligible = state.Allowed > 0
	state.Remaining = max(state.Allowed-state.Used, 0)
	return state, nil
}

func GetUserLotteryDraws(campaignId int, userId int) ([]*LotteryDraw, error) {
	var draws []*LotteryDraw
	err := DB.Where("campaign_id = ? AND user_id = ?", campaignId, userId).Order("seq desc").Find(&draws).Error
	return draws, err
}

// pickLotteryPrize maps a roll in [0, LotteryWeightTotal) onto the prize
// whose cumulative weight range contains it.
func pickLotteryPrize(prizes []LotteryPrize, roll int) *LotteryPrize {
	cumulative := 0
	for i := range prizes {
		cumulative += prizes[i].Weight
		// Strictly greater: a prize owns [previous, cumulative), so a zero
		// weight prize owns an empty range and can never be drawn.
		if roll < cumulative {
			return &prizes[i]
		}
	}
	return nil
}

type LotteryDrawResult struct {
	Draw         *LotteryDraw
	CampaignName string
	Remaining    int
}

// DrawLottery performs one draw: eligibility checks, a server-side weighted
// pick, then the draw record and quota credit in a single transaction.
func DrawLottery(userId int, campaignId int, now time.Time) (*LotteryDrawResult, error) {
	if !operation_setting.IsLotteryEnabled() {
		return nil, ErrLotteryDisabled
	}
	campaign, err := GetLotteryCampaignById(campaignId)
	if err != nil {
		return nil, err
	}
	if !campaign.IsOpen(now) {
		return nil, ErrLotteryNotOpen
	}
	state, err := GetLotteryUserState(campaign, userId, now)
	if err != nil {
		return nil, err
	}
	if state.Remaining <= 0 {
		if !state.Eligible {
			return nil, ErrLotteryNotEligible
		}
		return nil, ErrLotteryNoDrawsLeft
	}

	roll, err := rand.Int(rand.Reader, big.NewInt(LotteryWeightTotal))
	if err != nil {
		return nil, err
	}
	prize := pickLotteryPrize(campaign.PrizeList, int(roll.Int64()))
	if prize == nil {
		common.SysError(fmt.Sprintf("lottery campaign %d has no drawable prize", campaign.Id))
		return nil, ErrLotteryDrawFailed
	}

	draw := &LotteryDraw{
		CampaignId: campaign.Id,
		UserId:     userId,
		Seq:        state.Used + 1,
		PrizeId:    prize.Id,
		PrizeName:  prize.Name,
		Quota:      prize.Quota,
		CreatedAt:  now.Unix(),
	}
	err = DB.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(draw).Error; err != nil {
			common.SysLog(fmt.Sprintf("lottery draw insert rejected user=%d campaign=%d seq=%d: %v", userId, campaign.Id, draw.Seq, err))
			return ErrLotteryBusy
		}
		return tx.Model(&User{}).Where("id = ?", userId).
			Update("quota", gorm.Expr("quota + ?", prize.Quota)).Error
	})
	if err != nil {
		if errors.Is(err, ErrLotteryBusy) {
			return nil, err
		}
		common.SysError(fmt.Sprintf("lottery draw failed user=%d campaign=%d: %v", userId, campaign.Id, err))
		return nil, ErrLotteryDrawFailed
	}
	// Only touch the cache after commit, otherwise a rollback would leave
	// Redis showing quota the user never received.
	if err := cacheIncrUserQuota(userId, int64(prize.Quota)); err != nil {
		common.SysError(fmt.Sprintf("lottery draw cache update failed user=%d: %v", userId, err))
	}
	return &LotteryDrawResult{Draw: draw, CampaignName: campaign.Name, Remaining: state.Remaining - 1}, nil
}

type LotteryCampaignSummary struct {
	CampaignId   int   `json:"campaign_id"`
	Draws        int64 `json:"draws"`
	Participants int64 `json:"participants"`
	Quota        int64 `json:"quota"`
}

func GetLotteryCampaignSummaries(campaignIds []int) (map[int]LotteryCampaignSummary, error) {
	result := make(map[int]LotteryCampaignSummary, len(campaignIds))
	if len(campaignIds) == 0 {
		return result, nil
	}
	var rows []LotteryCampaignSummary
	err := DB.Model(&LotteryDraw{}).
		Select("campaign_id, COUNT(*) AS draws, COUNT(DISTINCT user_id) AS participants, COALESCE(SUM(quota), 0) AS quota").
		Where("campaign_id IN ?", campaignIds).
		Group("campaign_id").Scan(&rows).Error
	if err != nil {
		return nil, err
	}
	for _, row := range rows {
		result[row.CampaignId] = row
	}
	return result, nil
}

type LotteryPrizeStat struct {
	PrizeId   string `json:"prize_id"`
	PrizeName string `json:"prize_name"`
	Hits      int64  `json:"hits"`
	Quota     int64  `json:"quota"`
}

func GetLotteryPrizeStats(campaignId int) ([]LotteryPrizeStat, error) {
	var rows []LotteryPrizeStat
	err := DB.Model(&LotteryDraw{}).
		Select("prize_id, MAX(prize_name) AS prize_name, COUNT(*) AS hits, COALESCE(SUM(quota), 0) AS quota").
		Where("campaign_id = ?", campaignId).
		Group("prize_id").Scan(&rows).Error
	return rows, err
}

type LotteryDrawRecord struct {
	LotteryDraw
	Username     string `json:"username"`
	CampaignName string `json:"campaign_name"`
}

// SearchLotteryDraws lists draws for the admin page. keyword matches a user id
// or an exact username.
func SearchLotteryDraws(campaignId int, keyword string, startIdx int, num int) ([]*LotteryDrawRecord, int64, error) {
	query := DB.Model(&LotteryDraw{})
	if campaignId > 0 {
		query = query.Where("campaign_id = ?", campaignId)
	}
	keyword = strings.TrimSpace(keyword)
	if keyword != "" {
		userIds := DB.Unscoped().Model(&User{}).Select("id").Where("username = ?", keyword)
		if id, err := strconv.Atoi(keyword); err == nil {
			query = query.Where("user_id = ? OR user_id IN (?)", id, userIds)
		} else {
			query = query.Where("user_id IN (?)", userIds)
		}
	}
	var total int64
	if err := query.Count(&total).Error; err != nil {
		return nil, 0, err
	}
	var draws []*LotteryDraw
	if err := query.Order("id desc").Limit(num).Offset(startIdx).Find(&draws).Error; err != nil {
		return nil, 0, err
	}

	userIdSet := map[int]bool{}
	campaignIdSet := map[int]bool{}
	for _, d := range draws {
		userIdSet[d.UserId] = true
		campaignIdSet[d.CampaignId] = true
	}
	usernames := map[int]string{}
	if len(userIdSet) > 0 {
		var users []User
		if err := DB.Unscoped().Select("id", "username").Where("id IN ?", mapKeys(userIdSet)).Find(&users).Error; err != nil {
			return nil, 0, err
		}
		for _, u := range users {
			usernames[u.Id] = u.Username
		}
	}
	campaignNames := map[int]string{}
	if len(campaignIdSet) > 0 {
		var campaigns []LotteryCampaign
		if err := DB.Unscoped().Select("id", "name").Where("id IN ?", mapKeys(campaignIdSet)).Find(&campaigns).Error; err != nil {
			return nil, 0, err
		}
		for _, c := range campaigns {
			campaignNames[c.Id] = c.Name
		}
	}

	records := make([]*LotteryDrawRecord, 0, len(draws))
	for _, d := range draws {
		records = append(records, &LotteryDrawRecord{LotteryDraw: *d, Username: usernames[d.UserId], CampaignName: campaignNames[d.CampaignId]})
	}
	return records, total, nil
}

func mapKeys(set map[int]bool) []int {
	keys := make([]int, 0, len(set))
	for k := range set {
		keys = append(keys, k)
	}
	return keys
}

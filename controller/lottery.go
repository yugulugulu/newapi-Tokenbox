package controller

import (
	"strconv"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/logger"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting/operation_setting"

	"github.com/gin-gonic/gin"
)

type lotteryPublicPrize struct {
	Id     string `json:"id"`
	Name   string `json:"name"`
	Quota  int    `json:"quota"`
	Color  string `json:"color"`
	Weight *int   `json:"weight,omitempty"` // only sent when the campaign discloses odds
}

type lotteryPublicCampaign struct {
	Id                 int                  `json:"id"`
	Name               string               `json:"name"`
	Description        string               `json:"description"`
	Type               string               `json:"type"`
	StartTime          int64                `json:"start_time"`
	EndTime            int64                `json:"end_time"`
	DrawsPerUser       int                  `json:"draws_per_user"`
	MinRechargeMinor   int64                `json:"min_recharge_minor"`
	RechargeWindow     string               `json:"recharge_window"`
	RechargeWindowDays int                  `json:"recharge_window_days"`
	RechargeFrom       int64                `json:"recharge_from"`
	RechargeTo         int64                `json:"recharge_to"`
	ShowProbability    bool                 `json:"show_probability"`
	Prizes             []lotteryPublicPrize `json:"prizes"`
}

type lotteryCurrentItem struct {
	Campaign lotteryPublicCampaign   `json:"campaign"`
	State    *model.LotteryUserState `json:"state"`
	Draws    []*model.LotteryDraw    `json:"draws"`
}

// GetCurrentLottery returns every open campaign with the caller's
// eligibility, remaining draws and history. The list is empty when the
// lottery is switched off or nothing is open.
func GetCurrentLottery(c *gin.Context) {
	items := []lotteryCurrentItem{}
	if !operation_setting.IsLotteryEnabled() {
		common.ApiSuccess(c, gin.H{"campaigns": items})
		return
	}
	now := time.Now()
	campaigns, err := model.GetOpenLotteryCampaigns(now)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	userId := c.GetInt("id")
	for _, campaign := range campaigns {
		state, err := model.GetLotteryUserState(campaign, userId, now)
		if err != nil {
			common.ApiError(c, err)
			return
		}
		draws, err := model.GetUserLotteryDraws(campaign.Id, userId)
		if err != nil {
			common.ApiError(c, err)
			return
		}
		public := lotteryPublicCampaign{
			Id:                 campaign.Id,
			Name:               campaign.Name,
			Description:        campaign.Description,
			Type:               campaign.Type,
			StartTime:          campaign.StartTime,
			EndTime:            campaign.EndTime,
			DrawsPerUser:       campaign.DrawsPerUser,
			MinRechargeMinor:   campaign.MinRechargeMinor,
			RechargeWindow:     campaign.RechargeWindow,
			RechargeWindowDays: campaign.RechargeWindowDays,
			RechargeFrom:       campaign.RechargeFrom,
			RechargeTo:         campaign.RechargeTo,
			ShowProbability:    campaign.ShowProbability,
			Prizes:             make([]lotteryPublicPrize, 0, len(campaign.PrizeList)),
		}
		for _, prize := range campaign.PrizeList {
			item := lotteryPublicPrize{Id: prize.Id, Name: prize.Name, Quota: prize.Quota, Color: prize.Color}
			if campaign.ShowProbability {
				weight := prize.Weight
				item.Weight = &weight
			}
			public.Prizes = append(public.Prizes, item)
		}
		items = append(items, lotteryCurrentItem{Campaign: public, State: state, Draws: draws})
	}
	common.ApiSuccess(c, gin.H{"campaigns": items})
}

// lotteryPromo is what the public homepage may show about an open
// first-recharge campaign: the rule and the headline prize, never odds or
// per-user state.
type lotteryPromo struct {
	Id                 int    `json:"id"`
	Name               string `json:"name"`
	Description        string `json:"description"`
	MinRechargeMinor   int64  `json:"min_recharge_minor"`
	RechargeWindowDays int    `json:"recharge_window_days"`
	TopPrizeName       string `json:"top_prize_name"`
}

// GetLotteryPromo lists open first-recharge campaigns for visitors who are
// not signed in, so the homepage can invite them to sign up.
func GetLotteryPromo(c *gin.Context) {
	items := []lotteryPromo{}
	if !operation_setting.IsLotteryEnabled() {
		common.ApiSuccess(c, gin.H{"campaigns": items})
		return
	}
	campaigns, err := model.GetOpenLotteryCampaigns(time.Now())
	if err != nil {
		common.ApiError(c, err)
		return
	}
	for _, campaign := range campaigns {
		if campaign.Type != model.LotteryTypeFirstRecharge {
			continue
		}
		top := ""
		topQuota := 0
		for _, prize := range campaign.PrizeList {
			if prize.Weight > 0 && prize.Quota > topQuota {
				top, topQuota = prize.Name, prize.Quota
			}
		}
		items = append(items, lotteryPromo{
			Id:                 campaign.Id,
			Name:               campaign.Name,
			Description:        campaign.Description,
			MinRechargeMinor:   campaign.MinRechargeMinor,
			RechargeWindowDays: campaign.RechargeWindowDays,
			TopPrizeName:       top,
		})
	}
	common.ApiSuccess(c, gin.H{"campaigns": items})
}

type lotteryDrawRequest struct {
	CampaignId int `json:"campaign_id"`
}

func DrawLottery(c *gin.Context) {
	var req lotteryDrawRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil || req.CampaignId <= 0 {
		common.ApiErrorMsg(c, "无效的参数")
		return
	}
	userId := c.GetInt("id")
	result, err := model.DrawLottery(userId, req.CampaignId, time.Now())
	if err != nil {
		common.ApiError(c, err)
		return
	}
	model.RecordLog(userId, model.LogTypeSystem,
		"抽奖活动「"+result.CampaignName+"」获得「"+result.Draw.PrizeName+"」，奖励额度 "+logger.LogQuota(result.Draw.Quota))
	common.ApiSuccess(c, gin.H{
		"prize_id":   result.Draw.PrizeId,
		"prize_name": result.Draw.PrizeName,
		"quota":      result.Draw.Quota,
		"remaining":  result.Remaining,
	})
}

type lotteryCampaignAdminItem struct {
	*model.LotteryCampaign
	Draws        int64 `json:"draws"`
	Participants int64 `json:"participants"`
	IssuedQuota  int64 `json:"issued_quota"`
}

func AdminListLotteryCampaigns(c *gin.Context) {
	pageInfo := common.GetPageQuery(c)
	campaigns, total, err := model.GetAllLotteryCampaigns(pageInfo.GetStartIdx(), pageInfo.GetPageSize())
	if err != nil {
		common.ApiError(c, err)
		return
	}
	ids := make([]int, 0, len(campaigns))
	for _, campaign := range campaigns {
		ids = append(ids, campaign.Id)
	}
	summaries, err := model.GetLotteryCampaignSummaries(ids)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	items := make([]lotteryCampaignAdminItem, 0, len(campaigns))
	for _, campaign := range campaigns {
		summary := summaries[campaign.Id]
		items = append(items, lotteryCampaignAdminItem{
			LotteryCampaign: campaign,
			Draws:           summary.Draws,
			Participants:    summary.Participants,
			IssuedQuota:     summary.Quota,
		})
	}
	pageInfo.SetTotal(int(total))
	pageInfo.SetItems(items)
	common.ApiSuccess(c, pageInfo)
}

func AdminCreateLotteryCampaign(c *gin.Context) {
	var campaign model.LotteryCampaign
	if err := common.DecodeJson(c.Request.Body, &campaign); err != nil {
		common.ApiErrorMsg(c, "无效的参数")
		return
	}
	if err := model.CreateLotteryCampaign(&campaign); err != nil {
		common.ApiError(c, err)
		return
	}
	recordManageAudit(c, "lottery.create", map[string]interface{}{"id": campaign.Id, "name": campaign.Name})
	common.ApiSuccess(c, campaign)
}

func AdminUpdateLotteryCampaign(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		common.ApiErrorMsg(c, "无效的参数")
		return
	}
	var campaign model.LotteryCampaign
	if err := common.DecodeJson(c.Request.Body, &campaign); err != nil {
		common.ApiErrorMsg(c, "无效的参数")
		return
	}
	campaign.Id = id
	if err := model.UpdateLotteryCampaign(&campaign); err != nil {
		common.ApiError(c, err)
		return
	}
	recordManageAudit(c, "lottery.update", map[string]interface{}{"id": campaign.Id, "name": campaign.Name})
	common.ApiSuccess(c, campaign)
}

type lotteryStatusRequest struct {
	Enabled bool `json:"enabled"`
}

func AdminUpdateLotteryCampaignStatus(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		common.ApiErrorMsg(c, "无效的参数")
		return
	}
	var req lotteryStatusRequest
	if err := common.DecodeJson(c.Request.Body, &req); err != nil {
		common.ApiErrorMsg(c, "无效的参数")
		return
	}
	if err := model.SetLotteryCampaignEnabled(id, req.Enabled); err != nil {
		common.ApiError(c, err)
		return
	}
	recordManageAudit(c, "lottery.status", map[string]interface{}{"id": id, "enabled": req.Enabled})
	common.ApiSuccess(c, nil)
}

func AdminDeleteLotteryCampaign(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		common.ApiErrorMsg(c, "无效的参数")
		return
	}
	if err := model.DeleteLotteryCampaign(id); err != nil {
		common.ApiError(c, err)
		return
	}
	recordManageAudit(c, "lottery.delete", map[string]interface{}{"id": id})
	common.ApiSuccess(c, nil)
}

func AdminGetLotteryCampaignStats(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil {
		common.ApiErrorMsg(c, "无效的参数")
		return
	}
	campaign, err := model.GetLotteryCampaignById(id)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	prizeStats, err := model.GetLotteryPrizeStats(id)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	summaries, err := model.GetLotteryCampaignSummaries([]int{id})
	if err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccess(c, gin.H{"campaign": campaign, "summary": summaries[id], "prizes": prizeStats})
}

func AdminListLotteryDraws(c *gin.Context) {
	pageInfo := common.GetPageQuery(c)
	campaignId, _ := strconv.Atoi(c.Query("campaign_id"))
	records, total, err := model.SearchLotteryDraws(campaignId, c.Query("keyword"), pageInfo.GetStartIdx(), pageInfo.GetPageSize())
	if err != nil {
		common.ApiError(c, err)
		return
	}
	pageInfo.SetTotal(int(total))
	pageInfo.SetItems(records)
	common.ApiSuccess(c, pageInfo)
}

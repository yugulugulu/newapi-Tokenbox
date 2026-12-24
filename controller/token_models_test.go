package controller

import (
	"net/http"
	"net/http/httptest"
	"strconv"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting"
	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func decodeTokenModelsResponse(t *testing.T, recorder *httptest.ResponseRecorder) (bool, []string) {
	t.Helper()
	var payload struct {
		Success bool     `json:"success"`
		Message string   `json:"message"`
		Data    []string `json:"data"`
	}
	require.NoError(t, common.Unmarshal(recorder.Body.Bytes(), &payload))
	return payload.Success, payload.Data
}

func callGetTokenModels(t *testing.T, tokenID int, userID int) (bool, []string) {
	t.Helper()
	ctx, recorder := newTokenAutoGroupsAuthenticatedContext(
		t,
		http.MethodGet,
		"/api/token/"+strconv.Itoa(tokenID)+"/models",
		nil,
		userID,
	)
	ctx.Params = gin.Params{{Key: "id", Value: strconv.Itoa(tokenID)}}
	GetTokenModels(ctx)
	return decodeTokenModelsResponse(t, recorder)
}

func TestGetTokenModelsFiltersByTokenGroupAndLimits(t *testing.T) {
	initModelListColumnNames(t)
	configureTokenAutoGroupsTest(t, "5", `["default","vip"]`)
	require.NoError(t, setting.UpdateUserUsableGroupsByJSONString(`{"auto":"Auto","default":"Default","vip":"VIP"}`))
	user := setupTokenAutoGroupsControllerTest(t)
	require.NoError(t, model.DB.AutoMigrate(&model.Ability{}))
	require.NoError(t, model.DB.Create(&[]model.Ability{
		{Group: "default", Model: "gpt-default-enabled", ChannelId: 1, Enabled: true},
		{Group: "default", Model: "gpt-default-disabled", ChannelId: 1, Enabled: false},
		{Group: "vip", Model: "claude-vip-enabled", ChannelId: 2, Enabled: true},
		{Group: "vip", Model: "claude-vip-extra", ChannelId: 2, Enabled: true},
		{Group: "vip", Model: "claude-vip-disabled", ChannelId: 2, Enabled: false},
	}).Error)

	vipToken := &model.Token{
		UserId: user.Id,
		Name:   "vip-key",
		Key:    "vip-key-0001",
		Status: common.TokenStatusEnabled,
		Group:  "vip",
	}
	require.NoError(t, model.DB.Create(vipToken).Error)

	inheritUserGroupToken := &model.Token{
		UserId: user.Id,
		Name:   "inherit-default-key",
		Key:    "inherit-default-0002",
		Status: common.TokenStatusEnabled,
		Group:  "",
	}
	require.NoError(t, model.DB.Create(inheritUserGroupToken).Error)

	autoGlobalToken := &model.Token{
		UserId: user.Id,
		Name:   "auto-global-key",
		Key:    "auto-global-0003",
		Status: common.TokenStatusEnabled,
		Group:  "auto",
	}
	require.NoError(t, model.DB.Create(autoGlobalToken).Error)

	autoCustomToken := &model.Token{
		UserId: user.Id,
		Name:   "auto-custom-key",
		Key:    "auto-custom-0004",
		Status: common.TokenStatusEnabled,
		Group:  "auto",
	}
	require.NoError(t, autoCustomToken.SetAutoGroups([]string{"vip"}))
	require.NoError(t, model.DB.Create(autoCustomToken).Error)

	limitedVipToken := &model.Token{
		UserId:             user.Id,
		Name:               "limited-vip-key",
		Key:                "limited-vip-0005",
		Status:             common.TokenStatusEnabled,
		Group:              "vip",
		ModelLimitsEnabled: true,
		ModelLimits:        "claude-vip-enabled,gpt-default-enabled",
	}
	require.NoError(t, model.DB.Create(limitedVipToken).Error)

	t.Run("specific group returns only enabled models in that group", func(t *testing.T) {
		ok, models := callGetTokenModels(t, vipToken.Id, user.Id)
		require.True(t, ok)
		assert.ElementsMatch(t, []string{"claude-vip-enabled", "claude-vip-extra"}, models)
	})

	t.Run("empty token group inherits user group", func(t *testing.T) {
		ok, models := callGetTokenModels(t, inheritUserGroupToken.Id, user.Id)
		require.True(t, ok)
		assert.ElementsMatch(t, []string{"gpt-default-enabled"}, models)
	})

	t.Run("auto group without snapshot inherits global auto groups", func(t *testing.T) {
		ok, models := callGetTokenModels(t, autoGlobalToken.Id, user.Id)
		require.True(t, ok)
		assert.ElementsMatch(t, []string{"gpt-default-enabled", "claude-vip-enabled", "claude-vip-extra"}, models)
	})

	t.Run("auto group with custom snapshot uses only snapshot groups", func(t *testing.T) {
		ok, models := callGetTokenModels(t, autoCustomToken.Id, user.Id)
		require.True(t, ok)
		assert.ElementsMatch(t, []string{"claude-vip-enabled", "claude-vip-extra"}, models)
	})

	t.Run("model limits intersect with group models", func(t *testing.T) {
		ok, models := callGetTokenModels(t, limitedVipToken.Id, user.Id)
		require.True(t, ok)
		assert.ElementsMatch(t, []string{"claude-vip-enabled"}, models)
	})

	t.Run("other user cannot read token models", func(t *testing.T) {
		ok, models := callGetTokenModels(t, vipToken.Id, user.Id+999)
		assert.False(t, ok)
		assert.Empty(t, models)
	})
}

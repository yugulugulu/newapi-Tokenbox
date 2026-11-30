package operation_setting

import "github.com/QuantumNous/new-api/setting/config"

// LotterySetting is the site-wide switch for lottery campaigns. Individual
// campaigns carry their own schedule, prizes and eligibility rules.
type LotterySetting struct {
	Enabled bool `json:"enabled"`
}

var lotterySetting = LotterySetting{Enabled: false}

func init() {
	config.GlobalConfig.Register("lottery_setting", &lotterySetting)
}

func IsLotteryEnabled() bool {
	return lotterySetting.Enabled
}

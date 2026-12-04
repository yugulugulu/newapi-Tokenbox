package operation_setting

import (
	"testing"

	"github.com/stretchr/testify/assert"
)

func TestValidateQuotaOption(t *testing.T) {
	cases := []struct {
		key     string
		value   string
		wantErr bool
	}{
		{"quota_setting.trust_quota_usd", "0", false},
		{"quota_setting.trust_quota_usd", "10.5", false},
		{"quota_setting.trust_quota_usd", "-1", true},
		{"quota_setting.trust_quota_usd", "NaN", true},
		{"quota_setting.trust_quota_usd", "abc", true},
		{"quota_setting.pre_consume_multiplier", "0.5", false},
		{"quota_setting.pre_consume_multiplier", "0", true},
		{"quota_setting.pre_consume_multiplier", "-0.5", true},
		{"quota_setting.pre_consume_multiplier", "+Inf", true},
		{"SomeOtherOption", "anything", false},
	}
	for _, tc := range cases {
		err := ValidateQuotaOption(tc.key, tc.value)
		if tc.wantErr {
			assert.Error(t, err, "%s=%s", tc.key, tc.value)
		} else {
			assert.NoError(t, err, "%s=%s", tc.key, tc.value)
		}
	}
}

package setting

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestParseUserUsableGroupsMeta(t *testing.T) {
	tests := []struct {
		name    string
		value   string
		wantErr bool
	}{
		{name: "empty", value: ""},
		{name: "empty object", value: "{}"},
		{name: "unique priorities and recommendation", value: `{"vip":{"priority":0,"recommended":true},"default":{"priority":3}}`},
		{name: "unranked groups may coexist", value: `{"vip":{"recommended":true},"default":{}}`},
		{name: "duplicate priority", value: `{"vip":{"priority":1},"default":{"priority":1}}`, wantErr: true},
		{name: "negative priority", value: `{"vip":{"priority":-1}}`, wantErr: true},
		{name: "fractional priority", value: `{"vip":{"priority":1.5}}`, wantErr: true},
		{name: "not an object", value: `["vip"]`, wantErr: true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			_, err := ParseUserUsableGroupsMeta(tt.value)
			if tt.wantErr {
				assert.Error(t, err)
			} else {
				assert.NoError(t, err)
			}
		})
	}
}

func TestUpdateUserUsableGroupsMetaKeepsPreviousOnInvalidValue(t *testing.T) {
	previous := UserUsableGroupsMeta2JSONString()
	t.Cleanup(func() { require.NoError(t, UpdateUserUsableGroupsMetaByJSONString(previous)) })

	require.NoError(t, UpdateUserUsableGroupsMetaByJSONString(`{"vip":{"priority":0,"recommended":true}}`))
	require.Error(t, UpdateUserUsableGroupsMetaByJSONString(`{"a":{"priority":2},"b":{"priority":2}}`))

	meta := GetUserUsableGroupMeta("vip")
	require.NotNil(t, meta.Priority)
	assert.Equal(t, 0, *meta.Priority)
	assert.True(t, meta.Recommended)
	assert.Equal(t, UserUsableGroupMeta{}, GetUserUsableGroupMeta("missing"))
}

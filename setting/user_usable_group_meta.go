package setting

import (
	"fmt"
	"sync"

	"github.com/QuantumNous/new-api/common"
)

// UserUsableGroupMeta controls how a user-selectable group is presented when
// users pick a group for a token. It does not affect routing or billing.
type UserUsableGroupMeta struct {
	// Priority orders the group in the picker: smaller is higher, 0 is the
	// highest. Nil means unranked (listed after every ranked group).
	Priority *int `json:"priority,omitempty"`
	// Recommended highlights the group in the picker.
	Recommended bool `json:"recommended,omitempty"`
}

var userUsableGroupsMeta = map[string]UserUsableGroupMeta{}
var userUsableGroupsMetaMutex sync.RWMutex

func GetUserUsableGroupMeta(groupName string) UserUsableGroupMeta {
	userUsableGroupsMetaMutex.RLock()
	defer userUsableGroupsMetaMutex.RUnlock()
	return userUsableGroupsMeta[groupName]
}

func UserUsableGroupsMeta2JSONString() string {
	userUsableGroupsMetaMutex.RLock()
	defer userUsableGroupsMetaMutex.RUnlock()

	jsonBytes, err := common.Marshal(userUsableGroupsMeta)
	if err != nil {
		common.SysLog("error marshalling user usable group meta: " + err.Error())
		return "{}"
	}
	return string(jsonBytes)
}

// ParseUserUsableGroupsMeta decodes and validates the UserUsableGroupsMeta
// option: priorities must be non-negative and no two groups may share one.
func ParseUserUsableGroupsMeta(jsonStr string) (map[string]UserUsableGroupMeta, error) {
	meta := map[string]UserUsableGroupMeta{}
	if jsonStr == "" {
		return meta, nil
	}
	if err := common.UnmarshalJsonStr(jsonStr, &meta); err != nil {
		return nil, fmt.Errorf("UserUsableGroupsMeta must be a JSON object of group settings")
	}
	owners := make(map[int]string, len(meta))
	for group, m := range meta {
		if m.Priority == nil {
			continue
		}
		if *m.Priority < 0 {
			return nil, fmt.Errorf("priority of group %q must be 0 or greater", group)
		}
		if other, dup := owners[*m.Priority]; dup {
			return nil, fmt.Errorf("groups %q and %q share priority %d", other, group, *m.Priority)
		}
		owners[*m.Priority] = group
	}
	return meta, nil
}

func UpdateUserUsableGroupsMetaByJSONString(jsonStr string) error {
	meta, err := ParseUserUsableGroupsMeta(jsonStr)
	if err != nil {
		return err
	}
	userUsableGroupsMetaMutex.Lock()
	defer userUsableGroupsMetaMutex.Unlock()
	userUsableGroupsMeta = meta
	return nil
}

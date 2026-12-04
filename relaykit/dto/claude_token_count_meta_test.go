package dto

import (
	"testing"

	kitutil "github.com/QuantumNous/new-api/relaykit/relayconvert/kitutil"
	"github.com/QuantumNous/new-api/relaykit/types"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// Agent loops replay tool output on every turn; the prompt estimate must see it
// as the text the model reads, not as escaped JSON with image base64 inlined.
func TestClaudeTokenCountMetaCountsToolResultAsModelText(t *testing.T) {
	const toolOutput = "package main\n\nfunc main() {\n\tprintln(\"hi\")\n}"
	const imageData = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="

	raw := `{"model":"m","max_tokens":1,"messages":[
		{"role":"user","content":"show main.go"},
		{"role":"assistant","content":[{"type":"tool_use","id":"c1","name":"read_file","input":{"path":"main.go"}}]},
		{"role":"user","content":[
			{"type":"tool_result","tool_use_id":"c1","content":"package main\n\nfunc main() {\n\tprintln(\"hi\")\n}"},
			{"type":"tool_result","tool_use_id":"c2","content":[{"type":"text","text":"screenshot taken"},{"type":"image","source":{"type":"base64","media_type":"image/png","data":"` + imageData + `"}}]}]}]}`

	var request ClaudeRequest
	require.NoError(t, kitutil.Unmarshal([]byte(raw), &request))
	meta := request.GetTokenCountMeta()

	assert.Contains(t, meta.CombineText, toolOutput)
	assert.Contains(t, meta.CombineText, "screenshot taken")
	assert.NotContains(t, meta.CombineText, `\n`)
	assert.NotContains(t, meta.CombineText, `"type":"text"`)
	assert.NotContains(t, meta.CombineText, imageData)
	require.Len(t, meta.Files, 1)
	assert.Equal(t, types.FileTypeImage, meta.Files[0].FileType)
}

// A block that does not fit ClaudeMediaMessage (search_result carries a string
// source) must not erase the other blocks of the same tool_result.
func TestClaudeTokenCountMetaKeepsToolResultTextBesideUnknownBlocks(t *testing.T) {
	raw := `{"model":"m","max_tokens":1,"messages":[{"role":"user","content":[
		{"type":"tool_result","tool_use_id":"c1","content":[
			{"type":"text","text":"HELLO_TEXT"},
			{"type":"search_result","source":"https://example.com","title":"T","content":[{"type":"text","text":"SEARCH_BODY"}]}]}]}]}`

	var request ClaudeRequest
	require.NoError(t, kitutil.Unmarshal([]byte(raw), &request))
	meta := request.GetTokenCountMeta()

	assert.Contains(t, meta.CombineText, "HELLO_TEXT")
	assert.Contains(t, meta.CombineText, "SEARCH_BODY")
	assert.Empty(t, meta.Files)
}

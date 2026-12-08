package home

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestWebAPI_HandlePiholeSystemInfo(t *testing.T) {
	web := newTestWeb(t, nil)

	req := httptest.NewRequest(http.MethodGet, "/control/pihole/system_info", nil)
	rw := httptest.NewRecorder()

	web.handlePiholeSystemInfo(rw, req)
	require.Equal(t, http.StatusOK, rw.Code)

	var resp piholeSystemInfoResp
	err := json.Unmarshal(rw.Body.Bytes(), &resp)
	require.NoError(t, err)
	assert.Equal(t, "YosefhalpAdBloker", resp.AppName)
	assert.GreaterOrEqual(t, resp.NumCPU, 1)
}

func TestWebAPI_HandlePiholeTeleporterExport(t *testing.T) {
	web := newTestWeb(t, nil)

	req := httptest.NewRequest(http.MethodGet, "/control/pihole/teleporter/export", nil)
	rw := httptest.NewRecorder()

	web.handlePiholeTeleporterExport(rw, req)
	require.Equal(t, http.StatusOK, rw.Code)
	assert.Contains(t, rw.Header().Get("Content-Disposition"), "yosefhalp-teleporter-backup.json")

	var backup teleporterBackup
	err := json.Unmarshal(rw.Body.Bytes(), &backup)
	require.NoError(t, err)
	assert.Equal(t, "YosefhalpAdBloker", backup.App)
}

func TestWebAPI_HandlePiholeQuickRule_Validation(t *testing.T) {
	web := newTestWeb(t, nil)

	req := httptest.NewRequest(http.MethodPost, "/control/pihole/quick_rule", strings.NewReader(`{"action":"block","domain":""}`))
	rw := httptest.NewRecorder()

	web.handlePiholeQuickRule(rw, req)
	assert.Equal(t, http.StatusBadRequest, rw.Code)
}

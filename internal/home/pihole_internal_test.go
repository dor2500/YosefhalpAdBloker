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

func TestWebAPI_HandlePiholeDebugReport(t *testing.T) {
	web := newTestWeb(t, nil)

	req := httptest.NewRequest(http.MethodGet, "/control/pihole/debug_report", nil)
	rw := httptest.NewRecorder()

	web.handlePiholeDebugReport(rw, req)
	require.Equal(t, http.StatusOK, rw.Code)
	assert.Contains(t, rw.Body.String(), "YosefhalpAdBloker Debug Report")
}

func TestWebAPI_HandlePiholeLocalDNS_Validation(t *testing.T) {
	web := newTestWeb(t, nil)

	req := httptest.NewRequest(http.MethodPost, "/control/pihole/local_dns", strings.NewReader(`{"domain":"","target":""}`))
	rw := httptest.NewRecorder()

	web.handlePiholeLocalDNS(rw, req)
	assert.Equal(t, http.StatusBadRequest, rw.Code)
}

func TestWebAPI_HandlePiholeGetShields(t *testing.T) {
	web := newTestWeb(t, nil)

	req := httptest.NewRequest(http.MethodGet, "/control/pihole/shields", nil)
	rw := httptest.NewRecorder()

	web.handlePiholeGetShields(rw, req)
	require.Equal(t, http.StatusOK, rw.Code)

	var shields []shieldState
	err := json.Unmarshal(rw.Body.Bytes(), &shields)
	require.NoError(t, err)
	assert.Len(t, shields, 5)
}

func TestWebAPI_HandlePiholeHomeTools(t *testing.T) {
	web := newTestWeb(t, nil)

	// Bedtime status
	req := httptest.NewRequest(http.MethodGet, "/control/pihole/bedtime", nil)
	rw := httptest.NewRecorder()
	web.handlePiholeGetBedtime(rw, req)
	require.Equal(t, http.StatusOK, rw.Code)

	// WoL validation
	reqWol := httptest.NewRequest(http.MethodPost, "/control/pihole/wol", strings.NewReader(`{"mac":"invalid"}`))
	rwWol := httptest.NewRecorder()
	web.handlePiholeWOL(rwWol, reqWol)
	assert.Equal(t, http.StatusBadRequest, rwWol.Code)

	// Port check validation
	reqPort := httptest.NewRequest(http.MethodPost, "/control/pihole/port_check", strings.NewReader(`{"host":"","port":""}`))
	rwPort := httptest.NewRecorder()
	web.handlePiholePortCheck(rwPort, reqPort)
	assert.Equal(t, http.StatusBadRequest, rwPort.Code)
}

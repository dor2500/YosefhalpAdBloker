package home

import (
	"encoding/json"
	"math"
	"net/http"
	"runtime"
	"strings"
	"time"

	"github.com/AdguardTeam/AdGuardHome/internal/aghhttp"
	"github.com/AdguardTeam/AdGuardHome/internal/filtering"
	"github.com/AdguardTeam/AdGuardHome/internal/version"
)

type piholeSystemInfoResp struct {
	AppName           string  `json:"app_name"`
	Version           string  `json:"version"`
	GoVersion         string  `json:"go_version"`
	OS                string  `json:"os"`
	Arch              string  `json:"arch"`
	UptimeSeconds     int64   `json:"uptime_seconds"`
	NumCPU            int     `json:"num_cpu"`
	NumGoroutine      int     `json:"num_goroutine"`
	MemAllocMB        float64 `json:"mem_alloc_mb"`
	MemSysMB          float64 `json:"mem_sys_mb"`
	ProtectionEnabled bool    `json:"protection_enabled"`
	FiltersCount      int     `json:"filters_count"`
	AllowlistsCount   int     `json:"allowlists_count"`
	UserRulesCount    int     `json:"user_rules_count"`
	RewritesCount     int     `json:"rewrites_count"`
}

type teleporterBackup struct {
	App              string                 `json:"app"`
	Version          string                 `json:"version"`
	ExportedAt       string                 `json:"exported_at"`
	Filters          []filtering.FilterYAML `json:"filters"`
	WhitelistFilters []filtering.FilterYAML `json:"whitelist_filters"`
	UserRules        []string               `json:"user_rules"`
	Rewrites         []*filtering.LegacyRewrite `json:"rewrites"`
	UpstreamDNS      []string               `json:"upstream_dns"`
	BootstrapDNS     []string               `json:"bootstrap_dns"`
}

type quickRuleReq struct {
	Action string `json:"action"`
	Domain string `json:"domain"`
}

type quickRuleResp struct {
	Rule  string `json:"rule"`
	Added bool   `json:"added"`
}

func (web *webAPI) handlePiholeSystemInfo(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	l := web.logger

	var mem runtime.MemStats
	runtime.ReadMemStats(&mem)

	protEnabled := false
	if globalContext.dnsServer != nil {
		protEnabled, _ = globalContext.dnsServer.UpdatedProtectionStatus(ctx)
	}

	var fConf filtering.Config
	if globalContext.filters != nil {
		globalContext.filters.WriteDiskConfig(&fConf)
	}

	resp := piholeSystemInfoResp{
		AppName:           "YosefhalpAdBloker",
		Version:           version.Version(),
		GoVersion:         runtime.Version(),
		OS:                runtime.GOOS,
		Arch:              runtime.GOARCH,
		UptimeSeconds:     int64(time.Since(web.startTime).Seconds()),
		NumCPU:            runtime.NumCPU(),
		NumGoroutine:      runtime.NumGoroutine(),
		MemAllocMB:        math.Round(float64(mem.Alloc)/(1024*1024)*100) / 100,
		MemSysMB:          math.Round(float64(mem.Sys)/(1024*1024)*100) / 100,
		ProtectionEnabled: protEnabled,
		FiltersCount:      len(fConf.Filters),
		AllowlistsCount:   len(fConf.WhitelistFilters),
		UserRulesCount:    len(fConf.UserRules),
		RewritesCount:     len(fConf.Rewrites),
	}

	aghhttp.WriteJSONResponseOK(ctx, l, w, r, resp)
}

func (web *webAPI) handlePiholeTeleporterExport(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	l := web.logger

	var fConf filtering.Config
	if globalContext.filters != nil {
		globalContext.filters.WriteDiskConfig(&fConf)
	}

	config.RLock()
	upstreams := append([]string(nil), config.DNS.UpstreamDNS...)
	bootstraps := append([]string(nil), config.DNS.BootstrapDNS...)
	config.RUnlock()

	backup := teleporterBackup{
		App:              "YosefhalpAdBloker",
		Version:          version.Version(),
		ExportedAt:       time.Now().UTC().Format(time.RFC3339),
		Filters:          fConf.Filters,
		WhitelistFilters: fConf.WhitelistFilters,
		UserRules:        fConf.UserRules,
		Rewrites:         fConf.Rewrites,
		UpstreamDNS:      upstreams,
		BootstrapDNS:     bootstraps,
	}

	w.Header().Set("Content-Disposition", `attachment; filename="yosefhalp-teleporter-backup.json"`)
	aghhttp.WriteJSONResponseOK(ctx, l, w, r, backup)
}

func (web *webAPI) handlePiholeTeleporterImport(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	l := web.logger

	var backup teleporterBackup
	err := json.NewDecoder(r.Body).Decode(&backup)
	if err != nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusBadRequest, "invalid teleporter json: %s", err)

		return
	}

	if globalContext.filters == nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusServiceUnavailable, "filtering module unavailable")

		return
	}

	if backup.UserRules != nil {
		globalContext.filters.SetUserRules(ctx, backup.UserRules)
	}

	aghhttp.WriteJSONResponseOK(ctx, l, w, r, struct {
		Status         string `json:"status"`
		ImportedRules  int    `json:"imported_rules"`
		FiltersInFile  int    `json:"filters_in_file"`
		RewritesInFile int    `json:"rewrites_in_file"`
	}{
		Status:         "ok",
		ImportedRules:  len(backup.UserRules),
		FiltersInFile:  len(backup.Filters) + len(backup.WhitelistFilters),
		RewritesInFile: len(backup.Rewrites),
	})
}

func (web *webAPI) handlePiholeQuickRule(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	l := web.logger

	var req quickRuleReq
	err := json.NewDecoder(r.Body).Decode(&req)
	if err != nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusBadRequest, "decoding request: %s", err)

		return
	}

	domain := strings.TrimSpace(req.Domain)
	if domain == "" {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusBadRequest, "domain is required")

		return
	}

	if globalContext.filters == nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusServiceUnavailable, "filtering module unavailable")

		return
	}

	var rule string
	switch req.Action {
	case "allow":
		rule = "@@||" + domain + "^"
	case "regex":
		if strings.HasPrefix(domain, "/") && strings.HasSuffix(domain, "/") {
			rule = domain
		} else {
			rule = "/" + domain + "/"
		}
	case "block", "":
		rule = "||" + domain + "^"
	default:
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusBadRequest, "unknown action %q", req.Action)

		return
	}

	added := globalContext.filters.AddUserRule(ctx, rule)
	aghhttp.WriteJSONResponseOK(ctx, l, w, r, quickRuleResp{
		Rule:  rule,
		Added: added,
	})
}

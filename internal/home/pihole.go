package home

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net"
	"net/http"
	"os/exec"
	"regexp"
	"runtime"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/AdguardTeam/AdGuardHome/internal/aghhttp"
	"github.com/AdguardTeam/AdGuardHome/internal/filtering"
	"github.com/AdguardTeam/AdGuardHome/internal/version"
	"github.com/miekg/dns"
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
	App              string                     `json:"app"`
	Version          string                     `json:"version"`
	ExportedAt       string                     `json:"exported_at"`
	Filters          []filtering.FilterYAML     `json:"filters"`
	WhitelistFilters []filtering.FilterYAML     `json:"whitelist_filters"`
	UserRules        []string                   `json:"user_rules"`
	Rewrites         []*filtering.LegacyRewrite `json:"rewrites"`
	UpstreamDNS      []string                   `json:"upstream_dns"`
	BootstrapDNS     []string                   `json:"bootstrap_dns"`
}

type quickRuleReq struct {
	Action string `json:"action"`
	Domain string `json:"domain"`
}

type quickRuleResp struct {
	Rule  string `json:"rule"`
	Added bool   `json:"added"`
}

type dnsBenchmarkItem struct {
	Name      string  `json:"name"`
	Address   string  `json:"address"`
	LatencyMs float64 `json:"latency_ms"`
	Status    string  `json:"status"`
}

type localDNSReq struct {
	RecordType string `json:"record_type"`
	Domain     string `json:"domain"`
	Target     string `json:"target"`
}

type shieldState struct {
	ID      string   `json:"id"`
	Name    string   `json:"name"`
	Enabled bool     `json:"enabled"`
	Domains []string `json:"domains"`
}

type shieldToggleReq struct {
	ID      string `json:"id"`
	Enabled bool   `json:"enabled"`
}

var shieldCatalog = []struct {
	id      string
	name    string
	domains []string
}{
	{
		id:      "social",
		name:    "Social Media Shield",
		domains: []string{"tiktok.com", "instagram.com", "facebook.com", "fbcdn.net", "x.com", "twitter.com", "snapchat.com"},
	},
	{
		id:      "gaming",
		name:    "Gaming & Streaming Shield",
		domains: []string{"steampowered.com", "epicgames.com", "roblox.com", "twitch.tv", "discord.com"},
	},
	{
		id:      "telemetry",
		name:    "Smart TV & OS Telemetry Shield",
		domains: []string{"samsungcloudsolution.com", "lgsmartad.com", "vizio.com", "vortex.data.microsoft.com", "telemetry.microsoft.com"},
	},
	{
		id:      "crypto",
		name:    "Crypto Miners & Native Ads Shield",
		domains: []string{"coinhive.com", "cryptoloot.pro", "taboola.com", "outbrain.com", "criteo.com"},
	},
	{
		id:      "ai",
		name:    "AI & Chatbots Focus Shield",
		domains: []string{"chatgpt.com", "openai.com", "claude.ai", "character.ai", "midjourney.com"},
	},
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

func (web *webAPI) handlePiholeDNSBenchmark(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	l := web.logger

	targets := []struct {
		name string
		addr string
	}{
		{name: "Cloudflare", addr: "1.1.1.1:53"},
		{name: "Google Public DNS", addr: "8.8.8.8:53"},
		{name: "Quad9", addr: "9.9.9.9:53"},
		{name: "AdGuard DNS", addr: "94.140.14.14:53"},
		{name: "OpenDNS", addr: "208.67.222.222:53"},
		{name: "Control D", addr: "76.76.2.0:53"},
	}

	results := make([]dnsBenchmarkItem, len(targets))
	var wg sync.WaitGroup
	for i, tgt := range targets {
		wg.Add(1)
		go func(idx int, name, addr string) {
			defer wg.Done()

			client := &dns.Client{Timeout: 2 * time.Second}
			msg := new(dns.Msg)
			msg.SetQuestion(dns.Fqdn("cloudflare.com"), dns.TypeA)

			start := time.Now()
			resp, rtt, err := client.Exchange(msg, addr)
			elapsed := rtt
			if elapsed == 0 {
				elapsed = time.Since(start)
			}

			item := dnsBenchmarkItem{
				Name:      name,
				Address:   strings.TrimSuffix(addr, ":53"),
				LatencyMs: math.Round(float64(elapsed.Microseconds())/1000.0*100) / 100,
			}
			if err != nil {
				item.Status = "unreachable"
				item.LatencyMs = 9999
			} else if resp == nil || resp.Rcode != dns.RcodeSuccess {
				item.Status = "error"
			} else {
				item.Status = "ok"
			}

			results[idx] = item
		}(i, tgt.name, tgt.addr)
	}
	wg.Wait()

	sort.Slice(results, func(i, j int) bool {
		return results[i].LatencyMs < results[j].LatencyMs
	})

	aghhttp.WriteJSONResponseOK(ctx, l, w, r, results)
}

func (web *webAPI) handlePiholeDebugReport(w http.ResponseWriter, r *http.Request) {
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

	enabledFilters := 0
	for _, f := range fConf.Filters {
		if f.Enabled {
			enabledFilters++
		}
	}

	config.RLock()
	dnsPort := config.DNS.Port
	httpPort := config.HTTPConfig.Address.Port()
	upstreams := append([]string(nil), config.DNS.UpstreamDNS...)
	config.RUnlock()

	var sb strings.Builder
	sb.WriteString("=== YosefhalpAdBloker Debug Report (pihole -d) ===\n")
	sb.WriteString(fmt.Sprintf("Generated:       %s\n", time.Now().UTC().Format(time.RFC3339)))
	sb.WriteString(fmt.Sprintf("Version:         %s (%s/%s, %s)\n", version.Version(), runtime.GOOS, runtime.GOARCH, runtime.Version()))
	sb.WriteString(fmt.Sprintf("Uptime:          %s\n", time.Since(web.startTime).Round(time.Second)))
	sb.WriteString(fmt.Sprintf("Protection:      %v\n", protEnabled))
	sb.WriteString(fmt.Sprintf("DNS Port:        %d\n", dnsPort))
	sb.WriteString(fmt.Sprintf("Web UI Port:     %d\n", httpPort))
	sb.WriteString(fmt.Sprintf("Blocklists:      %d enabled / %d total\n", enabledFilters, len(fConf.Filters)))
	sb.WriteString(fmt.Sprintf("Allowlists:      %d\n", len(fConf.WhitelistFilters)))
	sb.WriteString(fmt.Sprintf("Custom Rules:    %d\n", len(fConf.UserRules)))
	sb.WriteString(fmt.Sprintf("DNS Rewrites:    %d\n", len(fConf.Rewrites)))
	sb.WriteString(fmt.Sprintf("Memory Alloc:    %.2f MB (Goroutines: %d)\n", float64(mem.Alloc)/(1024*1024), runtime.NumGoroutine()))
	sb.WriteString(fmt.Sprintf("Upstreams:       %s\n", strings.Join(upstreams, ", ")))

	aghhttp.WriteJSONResponseOK(ctx, l, w, r, struct {
		Report            string `json:"report"`
		ProtectionEnabled bool   `json:"protection_enabled"`
		EnabledFilters    int    `json:"enabled_filters"`
		TotalFilters      int    `json:"total_filters"`
		UserRulesCount    int    `json:"user_rules_count"`
		DNSPort           uint16 `json:"dns_port"`
		HTTPPort          uint16 `json:"http_port"`
	}{
		Report:            sb.String(),
		ProtectionEnabled: protEnabled,
		EnabledFilters:    enabledFilters,
		TotalFilters:      len(fConf.Filters),
		UserRulesCount:    len(fConf.UserRules),
		DNSPort:           dnsPort,
		HTTPPort:          httpPort,
	})
}

func (web *webAPI) handlePiholeLocalDNS(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	l := web.logger

	var req localDNSReq
	err := json.NewDecoder(r.Body).Decode(&req)
	if err != nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusBadRequest, "decoding request: %s", err)

		return
	}

	domain := strings.TrimSpace(req.Domain)
	target := strings.TrimSpace(req.Target)
	if domain == "" || target == "" {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusBadRequest, "domain and target are required")

		return
	}

	if globalContext.filters == nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusServiceUnavailable, "filtering module unavailable")

		return
	}

	rule := fmt.Sprintf("||%s^$dnsrewrite=%s", domain, target)
	added := globalContext.filters.AddUserRule(ctx, rule)

	aghhttp.WriteJSONResponseOK(ctx, l, w, r, quickRuleResp{
		Rule:  rule,
		Added: added,
	})
}

func (web *webAPI) handlePiholeGetShields(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	l := web.logger

	var fConf filtering.Config
	if globalContext.filters != nil {
		globalContext.filters.WriteDiskConfig(&fConf)
	}

	ruleSet := make(map[string]struct{}, len(fConf.UserRules))
	for _, rule := range fConf.UserRules {
		ruleSet[rule] = struct{}{}
	}

	states := make([]shieldState, 0, len(shieldCatalog))
	for _, sh := range shieldCatalog {
		enabled := len(sh.domains) > 0
		for _, d := range sh.domains {
			if _, ok := ruleSet["||"+d+"^"]; !ok {
				enabled = false
				break
			}
		}

		states = append(states, shieldState{
			ID:      sh.id,
			Name:    sh.name,
			Enabled: enabled,
			Domains: sh.domains,
		})
	}

	aghhttp.WriteJSONResponseOK(ctx, l, w, r, states)
}

func (web *webAPI) handlePiholeToggleShield(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	l := web.logger

	var req shieldToggleReq
	err := json.NewDecoder(r.Body).Decode(&req)
	if err != nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusBadRequest, "decoding request: %s", err)

		return
	}

	if globalContext.filters == nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusServiceUnavailable, "filtering module unavailable")

		return
	}

	var domains []string
	for _, sh := range shieldCatalog {
		if sh.id == req.ID {
			domains = sh.domains
			break
		}
	}
	if len(domains) == 0 {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusBadRequest, "unknown shield id %q", req.ID)

		return
	}

	var fConf filtering.Config
	globalContext.filters.WriteDiskConfig(&fConf)

	targetRules := make(map[string]struct{}, len(domains))
	for _, d := range domains {
		targetRules["||"+d+"^"] = struct{}{}
	}

	updated := make([]string, 0, len(fConf.UserRules)+len(domains))
	for _, rule := range fConf.UserRules {
		if _, isTarget := targetRules[rule]; !isTarget {
			updated = append(updated, rule)
		}
	}
	if req.Enabled {
		for _, d := range domains {
			updated = append(updated, "||"+d+"^")
		}
	}

	globalContext.filters.SetUserRules(ctx, updated)

	aghhttp.WriteJSONResponseOK(ctx, l, w, r, struct {
		ID      string `json:"id"`
		Enabled bool   `json:"enabled"`
	}{
		ID:      req.ID,
		Enabled: req.Enabled,
	})
}

type homeDevice struct {
	IP   string `json:"ip"`
	MAC  string `json:"mac"`
	Type string `json:"type"`
}

type wolReq struct {
	MAC string `json:"mac"`
}

type portCheckReq struct {
	Host string `json:"host"`
	Port string `json:"port"`
}

type portCheckResp struct {
	Host      string  `json:"host"`
	Port      string  `json:"port"`
	Online    bool    `json:"online"`
	LatencyMs float64 `json:"latency_ms"`
	Error     string  `json:"error,omitempty"`
}

type bedtimeStateResp struct {
	Active       bool  `json:"active"`
	UntilUnix    int64 `json:"until_unix"`
	RemainingSec int64 `json:"remaining_sec"`
}

type bedtimeSetReq struct {
	Enable  bool `json:"enable"`
	Minutes int  `json:"minutes"`
}

var (
	bedtimeMu    sync.Mutex
	bedtimeUntil time.Time
	bedtimeTimer *time.Timer
	bedtimeDomains = []string{
		"youtube.com",
		"googlevideo.com",
		"tiktok.com",
		"instagram.com",
		"facebook.com",
		"roblox.com",
		"twitch.tv",
		"netflix.com",
		"steampowered.com",
		"discord.com",
	}
)

var (
	ipRegex  = regexp.MustCompile(`\b(?:\d{1,3}\.){3}\d{1,3}\b`)
	macRegex = regexp.MustCompile(`(?i)\b(?:[0-9a-f]{2}[:-]){5}[0-9a-f]{2}\b`)
)

func (web *webAPI) handlePiholeHomeDevices(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	l := web.logger

	out, err := exec.CommandContext(ctx, "arp", "-a").Output()
	devices := make([]homeDevice, 0)
	if err == nil {
		seen := make(map[string]struct{})
		for _, line := range strings.Split(string(out), "\n") {
			ip := ipRegex.FindString(line)
			mac := macRegex.FindString(line)
			if ip == "" || mac == "" {
				continue
			}
			macNorm := strings.ToLower(strings.ReplaceAll(mac, "-", ":"))
			if macNorm == "ff:ff:ff:ff:ff:ff" || strings.HasPrefix(macNorm, "01:00:5e") {
				continue
			}
			key := ip + "|" + macNorm
			if _, ok := seen[key]; ok {
				continue
			}
			seen[key] = struct{}{}
			devType := "LAN Device"
			if strings.Contains(strings.ToLower(line), "static") {
				devType = "Static"
			} else if strings.Contains(strings.ToLower(line), "dynamic") {
				devType = "Dynamic"
			}
			devices = append(devices, homeDevice{
				IP:   ip,
				MAC:  macNorm,
				Type: devType,
			})
		}
	}

	aghhttp.WriteJSONResponseOK(ctx, l, w, r, devices)
}

func (web *webAPI) handlePiholeWOL(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	l := web.logger

	var req wolReq
	err := json.NewDecoder(r.Body).Decode(&req)
	if err != nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusBadRequest, "decoding request: %s", err)

		return
	}

	macStr := strings.TrimSpace(req.MAC)
	hwAddr, err := net.ParseMAC(macStr)
	if err != nil || len(hwAddr) != 6 {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusBadRequest, "invalid MAC address %q", macStr)

		return
	}

	var packet [102]byte
	for i := 0; i < 6; i++ {
		packet[i] = 0xFF
	}
	for i := 0; i < 16; i++ {
		copy(packet[6+i*6:], hwAddr)
	}

	conn, err := net.DialUDP("udp4", nil, &net.UDPAddr{
		IP:   net.IPv4bcast,
		Port: 9,
	})
	if err != nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusInternalServerError, "opening udp broadcast: %s", err)

		return
	}
	defer conn.Close()

	_, err = conn.Write(packet[:])
	if err != nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusInternalServerError, "sending magic packet: %s", err)

		return
	}

	aghhttp.WriteJSONResponseOK(ctx, l, w, r, struct {
		Status string `json:"status"`
		MAC    string `json:"mac"`
	}{
		Status: "sent",
		MAC:    hwAddr.String(),
	})
}

func (web *webAPI) handlePiholePortCheck(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	l := web.logger

	var req portCheckReq
	err := json.NewDecoder(r.Body).Decode(&req)
	if err != nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusBadRequest, "decoding request: %s", err)

		return
	}

	host := strings.TrimSpace(req.Host)
	port := strings.TrimSpace(req.Port)
	if host == "" || port == "" {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusBadRequest, "host and port are required")

		return
	}

	addr := net.JoinHostPort(host, port)
	start := time.Now()
	conn, err := net.DialTimeout("tcp", addr, 2*time.Second)
	elapsed := math.Round(float64(time.Since(start).Microseconds())/1000.0*100) / 100

	resp := portCheckResp{
		Host:      host,
		Port:      port,
		Online:    err == nil,
		LatencyMs: elapsed,
	}
	if conn != nil {
		_ = conn.Close()
	}
	if err != nil {
		resp.Error = err.Error()
	}

	aghhttp.WriteJSONResponseOK(ctx, l, w, r, resp)
}

func applyBedtimeRules(enable bool) {
	if globalContext.filters == nil {
		return
	}
	var fConf filtering.Config
	globalContext.filters.WriteDiskConfig(&fConf)

	targetSet := make(map[string]struct{}, len(bedtimeDomains))
	for _, d := range bedtimeDomains {
		targetSet["||"+d+"^"] = struct{}{}
	}

	updated := make([]string, 0, len(fConf.UserRules)+len(bedtimeDomains))
	for _, rule := range fConf.UserRules {
		if _, isTarget := targetSet[rule]; !isTarget {
			updated = append(updated, rule)
		}
	}
	if enable {
		for _, d := range bedtimeDomains {
			updated = append(updated, "||"+d+"^")
		}
	}

	globalContext.filters.SetUserRules(context.Background(), updated)
}

func (web *webAPI) handlePiholeGetBedtime(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	l := web.logger

	bedtimeMu.Lock()
	active := !bedtimeUntil.IsZero() && time.Now().Before(bedtimeUntil)
	var untilUnix, rem int64
	if active {
		untilUnix = bedtimeUntil.Unix()
		rem = int64(time.Until(bedtimeUntil).Seconds())
	}
	bedtimeMu.Unlock()

	aghhttp.WriteJSONResponseOK(ctx, l, w, r, bedtimeStateResp{
		Active:       active,
		UntilUnix:    untilUnix,
		RemainingSec: rem,
	})
}

func (web *webAPI) handlePiholeSetBedtime(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	l := web.logger

	var req bedtimeSetReq
	err := json.NewDecoder(r.Body).Decode(&req)
	if err != nil {
		aghhttp.ErrorAndLog(ctx, l, r, w, http.StatusBadRequest, "decoding request: %s", err)

		return
	}

	bedtimeMu.Lock()
	if bedtimeTimer != nil {
		bedtimeTimer.Stop()
		bedtimeTimer = nil
	}

	if !req.Enable || req.Minutes <= 0 {
		bedtimeUntil = time.Time{}
		bedtimeMu.Unlock()
		applyBedtimeRules(false)

		aghhttp.WriteJSONResponseOK(ctx, l, w, r, bedtimeStateResp{Active: false})
		return
	}

	dur := time.Duration(req.Minutes) * time.Minute
	bedtimeUntil = time.Now().Add(dur)
	untilUnix := bedtimeUntil.Unix()
	bedtimeTimer = time.AfterFunc(dur, func() {
		bedtimeMu.Lock()
		bedtimeUntil = time.Time{}
		bedtimeTimer = nil
		bedtimeMu.Unlock()
		applyBedtimeRules(false)
	})
	bedtimeMu.Unlock()

	applyBedtimeRules(true)

	aghhttp.WriteJSONResponseOK(ctx, l, w, r, bedtimeStateResp{
		Active:       true,
		UntilUnix:    untilUnix,
		RemainingSec: int64(dur.Seconds()),
	})
}

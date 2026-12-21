package apexcore

import (
	"context"
	"encoding/json"
	"net/netip"
	"os"
	"sync"

	box "github.com/sagernet/sing-box"
	"github.com/sagernet/sing-box/adapter"
	"github.com/sagernet/sing-box/dns"
	"github.com/sagernet/sing-box/include"
	"github.com/sagernet/sing-box/option"
	tun "github.com/sagernet/sing-tun"
	"github.com/sagernet/sing/common/control"
	sjson "github.com/sagernet/sing/common/json"
	"github.com/sagernet/sing/common/logger"
	"github.com/sagernet/sing/common/x/list"
	singservice "github.com/sagernet/sing/service"
)

// Ядро для замеров без VPN (3.25): «Пинг через прокси · GET/HEAD» раньше работал только при
// включённом VPN, без него молча показывался TCP. Теперь приложение на время замера поднимает
// второе ядро без туннеля: только локальный SOCKS «probe-in» → каждый сервер, DNS — публичный
// (без VPN у ядра нет системного DNS Android), никаких правил, баз и API. После замера — Stop.
var probeCore struct {
	sync.Mutex
	instance *box.Box
	cancel   context.CancelFunc
	port     int32
}

// probeDNS — DNS для адресов серверов, когда VPN выключен (Яндекс и Cloudflare по IP).
var probeDNS = []string{"77.88.8.8", "1.1.1.1"}

// ProbeConfig оставляет из полной конфигурации (BuildConfig с probePort) только то,
// что нужно для замера через серверы. Отдельно — чтобы проверять тестами.
func ProbeConfig(configJSON string) (string, error) {
	var cfg map[string]any
	if err := json.Unmarshal([]byte(configJSON), &cfg); err != nil {
		return "", err
	}
	// Вход — только probe-in (без tun, раздачи и счётчика рекламы)
	var probeIn []any
	for _, in := range asList(cfg["inbounds"]) {
		if m, ok := in.(map[string]any); ok && m["tag"] == "probe-in" {
			probeIn = append(probeIn, m)
		}
	}
	if len(probeIn) == 0 {
		return "", errString("в конфигурации нет входа для замеров (probe-in)")
	}
	cfg["inbounds"] = probeIn
	// Маршрут — только правила probe-in; базы сайтов, поиск приложений и интерфейсы не нужны
	route, _ := cfg["route"].(map[string]any)
	if route == nil {
		route = map[string]any{}
	}
	var rules []any
	for _, r := range asList(route["rules"]) {
		if m, ok := r.(map[string]any); ok {
			if in, ok := m["inbound"].([]any); ok && len(in) == 1 && in[0] == "probe-in" {
				rules = append(rules, m)
			}
		}
	}
	route["rules"] = rules
	for _, k := range []string{"rule_set", "auto_detect_interface", "override_android_vpn", "find_process", "default_interface", "default_mark", "default_network_strategy", "default_network_type", "default_fallback_network_type"} {
		delete(route, k)
	}
	route["default_domain_resolver"] = "local"
	cfg["route"] = route
	// DNS: «local» (системный DNS через Android) → публичный по IP; правила с базами — не нужны
	dnsCfg, _ := cfg["dns"].(map[string]any)
	if dnsCfg == nil {
		dnsCfg = map[string]any{}
	}
	var servers []any
	hasLocal := false
	for _, s := range asList(dnsCfg["servers"]) {
		m, ok := s.(map[string]any)
		if !ok {
			continue
		}
		switch m["type"] {
		case "local":
			hasLocal = true
			servers = append(servers, map[string]any{"type": "udp", "tag": m["tag"], "server": probeDNS[0]})
		case "fakeip":
			continue
		default:
			if m["server"] == "127.0.0.1" { // DNS счётчика рекламы — без VPN его нет
				continue
			}
			servers = append(servers, m)
		}
	}
	if !hasLocal {
		servers = append(servers, map[string]any{"type": "udp", "tag": "local", "server": probeDNS[0]})
	}
	servers = append(servers, map[string]any{"type": "udp", "tag": "probe-dns-2", "server": probeDNS[1]})
	dnsCfg["servers"] = servers
	dnsCfg["rules"] = []any{}
	dnsCfg["final"] = "local"
	delete(dnsCfg, "fakeip")
	cfg["dns"] = dnsCfg
	delete(cfg, "experimental")
	delete(cfg, "services")
	cfg["log"] = map[string]any{"level": "error"}
	out, err := json.Marshal(cfg)
	return string(out), err
}

type errString string

func (e errString) Error() string { return string(e) }

func asList(v any) []any {
	l, _ := v.([]any)
	return l
}

// StartProbeCore поднимает ядро для замеров по конфигурации BuildConfig (с probePort и xrayAuth)
// и направляет ProxyPing через него. Уже работает — перезапускает с новой конфигурацией.
func StartProbeCore(configJSON string, port int32, pass string) error {
	conf, err := ProbeConfig(configJSON)
	if err != nil {
		return err
	}
	StopProbeCore()
	ctx, cancel := context.WithCancel(include.Context(context.Background()))
	ctx = singservice.ContextWith[adapter.PlatformInterface](ctx, (*probePlatform)(nil))
	opts, err := sjson.UnmarshalExtendedContext[option.Options](ctx, []byte(conf))
	if err != nil {
		cancel()
		return err
	}
	instance, err := box.New(box.Options{Context: ctx, Options: opts})
	if err != nil {
		cancel()
		return err
	}
	if err = instance.Start(); err != nil {
		instance.Close()
		cancel()
		return err
	}
	probeCore.Lock()
	probeCore.instance, probeCore.cancel, probeCore.port = instance, cancel, port
	probeCore.Unlock()
	SetProbeProxy(port, "apex", pass)
	return nil
}

// StopProbeCore останавливает ядро замеров (если оно запущено) и отключает его SOCKS.
func StopProbeCore() {
	probeCore.Lock()
	instance, cancel, port := probeCore.instance, probeCore.cancel, probeCore.port
	probeCore.instance, probeCore.cancel, probeCore.port = nil, nil, 0
	probeCore.Unlock()
	if instance == nil {
		return
	}
	// Замеры шли через наш порт — отключаем; через ядро VPN (другой порт) — не трогаем
	probeProxy.RLock()
	ours := int32(probeProxy.port) == port
	probeProxy.RUnlock()
	if ours {
		SetProbeProxy(0, "", "")
	}
	instance.Close()
	cancel()
}

// ProbeCoreRunning — запущено ли ядро замеров.
func ProbeCoreRunning() bool {
	probeCore.Lock()
	defer probeCore.Unlock()
	return probeCore.instance != nil
}

// ── Заглушка платформы: ядро замеров не открывает туннель и не следит за сетью Android ──
// (как проверка конфигурации в libbox; без неё sing-box на Android полез бы в netlink,
// который приложениям закрыт). Сокеты уходят в обычную сеть телефона — VPN выключен.

type probePlatform struct{}

func (*probePlatform) Initialize(adapter.NetworkManager) error     { return nil }
func (*probePlatform) UsePlatformAutoDetectInterfaceControl() bool { return false }
func (*probePlatform) AutoDetectInterfaceControl(int) error        { return nil }
func (*probePlatform) UsePlatformInterface() bool                  { return false }
func (*probePlatform) OpenInterface(*tun.Options, option.TunPlatformOptions) (tun.Tun, error) {
	return nil, os.ErrInvalid
}
func (*probePlatform) UsePlatformDefaultInterfaceMonitor() bool { return true }
func (*probePlatform) CreateDefaultInterfaceMonitor(logger.Logger) tun.DefaultInterfaceMonitor {
	return (*probeMonitor)(nil)
}
func (*probePlatform) UsePlatformNetworkInterfaces() bool { return false }
func (*probePlatform) NetworkInterfaces() ([]adapter.NetworkInterface, error) {
	return nil, os.ErrInvalid
}
func (*probePlatform) UnderNetworkExtension() bool                  { return false }
func (*probePlatform) NetworkExtensionIncludeAllNetworks() bool     { return false }
func (*probePlatform) ClearDNSCache()                               {}
func (*probePlatform) RequestPermissionForWIFIState() error         { return nil }
func (*probePlatform) UsePlatformWIFIMonitor() bool                 { return false }
func (*probePlatform) ReadWIFIState() adapter.WIFIState             { return adapter.WIFIState{} }
func (*probePlatform) SystemCertificates() []string                 { return nil }
func (*probePlatform) UsePlatformConnectionOwnerFinder() bool       { return false }
func (*probePlatform) UsePlatformNotification() bool                { return false }
func (*probePlatform) SendNotification(*adapter.Notification) error { return nil }
func (*probePlatform) MyInterfaceAddress() []netip.Addr             { return nil }
func (*probePlatform) UsePlatformLocalDNSTransport() bool           { return false }
func (*probePlatform) FindConnectionOwner(*adapter.FindConnectionOwnerRequest) (*adapter.ConnectionOwner, error) {
	return nil, os.ErrInvalid
}
func (*probePlatform) LocalDNSTransport() dns.TransportConstructorFunc[option.LocalDNSServerOptions] {
	return nil
}

type probeMonitor struct{}

func (*probeMonitor) Start() error                         { return nil }
func (*probeMonitor) Close() error                         { return nil }
func (*probeMonitor) DefaultInterface() *control.Interface { return nil }
func (*probeMonitor) OverrideAndroidVPN() bool             { return false }
func (*probeMonitor) AndroidVPNEnabled() bool              { return false }
func (*probeMonitor) RegisterCallback(tun.DefaultInterfaceUpdateCallback) *list.Element[tun.DefaultInterfaceUpdateCallback] {
	return nil
}
func (*probeMonitor) UnregisterCallback(*list.Element[tun.DefaultInterfaceUpdateCallback]) {}
func (*probeMonitor) RegisterMyInterface(string)                                           {}
func (*probeMonitor) MyInterfaces() []string                                               { return nil }

package apexcore

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	box "github.com/sagernet/sing-box"
	"github.com/sagernet/sing-box/include"
	"github.com/sagernet/sing-box/option"
	sjson "github.com/sagernet/sing/common/json"
)

// 3.25. Ядро для замеров без VPN: из полной конфигурации остаётся только вход probe-in,
// его правила и DNS по IP — без туннеля, баз сайтов и API.
func TestProbeConfigKeepsOnlyProbe(t *testing.T) {
	nodes := parseNodes(t, "vless://"+testUUID+"@1.2.3.4:443?type=tcp&security=tls&sni=a.example.com#A\nvless://"+testUUID+"@1.2.3.5:443?type=tcp&security=tls&sni=b.example.com#B")
	raw, _ := json.Marshal(map[string]any{"mode": "smart", "rulesDir": rulesDirForTest(), "probePort": 23008, "xrayAuth": "secret", "blockQuic": true, "adsDnsPort": 23005})
	full := checkAll(t, nodes, string(raw))
	conf, err := ProbeConfig(full)
	if err != nil {
		t.Fatal(err)
	}
	var cfg map[string]any
	if err := json.Unmarshal([]byte(conf), &cfg); err != nil {
		t.Fatal(err)
	}
	ins := asList(cfg["inbounds"])
	if len(ins) != 1 || ins[0].(map[string]any)["tag"] != "probe-in" {
		t.Fatalf("входы: %v", ins)
	}
	route := cfg["route"].(map[string]any)
	if _, ok := route["rule_set"]; ok {
		t.Fatal("базы сайтов остались")
	}
	for _, r := range asList(route["rules"]) {
		if in, _ := r.(map[string]any)["inbound"].([]any); len(in) != 1 || in[0] != "probe-in" {
			t.Fatalf("чужое правило: %v", r)
		}
	}
	if len(asList(route["rules"])) < 3 { // direct + по одному на сервер
		t.Fatalf("мало правил: %v", route["rules"])
	}
	if _, ok := cfg["experimental"]; ok {
		t.Fatal("Clash API осталось")
	}
	if strings.Contains(conf, `"type":"local"`) || strings.Contains(conf, `"fakeip"`) || strings.Contains(conf, "127.0.0.1\",\"tag") {
		t.Fatalf("DNS телефона или fakeip остались: %s", cfg["dns"])
	}
	if !strings.Contains(conf, probeDNS[0]) {
		t.Fatal("нет публичного DNS")
	}
	// sing-box принимает такую конфигурацию
	ctx := include.Context(context.Background())
	if _, err := sjson.UnmarshalExtendedContext[option.Options](ctx, []byte(conf)); err != nil {
		t.Fatalf("sing-box не принял: %v\n%s", err, conf)
	}
	if _, err := ProbeConfig(`{"inbounds":[{"type":"tun","tag":"tun-in"}]}`); err == nil {
		t.Fatal("без probe-in должна быть ошибка")
	}
}

func freePort(t *testing.T) int {
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer l.Close()
	return l.Addr().(*net.TCPAddr).Port
}

// Настоящий замер без VPN: локальный сервер Shadowsocks → ядро замеров → GET к локальному сайту.
func TestProbeCoreProxyPing(t *testing.T) {
	site := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(204) }))
	defer site.Close()

	ssPort := freePort(t)
	const method, pass = "aes-128-gcm", "probe-test-pass"
	srvConf := fmt.Sprintf(`{"log":{"level":"error"},"inbounds":[{"type":"shadowsocks","listen":"127.0.0.1","listen_port":%d,"method":%q,"password":%q}],"outbounds":[{"type":"direct"}]}`, ssPort, method, pass)
	ctx, cancel := context.WithCancel(include.Context(context.Background()))
	defer cancel()
	opts, err := sjson.UnmarshalExtendedContext[option.Options](ctx, []byte(srvConf))
	if err != nil {
		t.Fatal(err)
	}
	server, err := box.New(box.Options{Context: ctx, Options: opts})
	if err != nil {
		t.Fatal(err)
	}
	if err := server.Start(); err != nil {
		t.Fatal(err)
	}
	defer server.Close()

	link := "ss://" + base64.RawURLEncoding.EncodeToString([]byte(method+":"+pass)) + fmt.Sprintf("@127.0.0.1:%d#Local", ssPort)
	nodes := parseNodes(t, link)
	data, _ := json.Marshal(nodes)
	probePort := freePort(t)
	raw, _ := json.Marshal(map[string]any{"mode": "global", "probePort": probePort, "xrayAuth": "secret"})
	full, err := BuildConfig(string(data), AutoTag, string(raw))
	if err != nil {
		t.Fatal(err)
	}
	if err := StartProbeCore(full, int32(probePort), "secret"); err != nil {
		t.Fatal(err)
	}
	defer StopProbeCore()
	if !ProbeCoreRunning() {
		t.Fatal("ядро замеров не запущено")
	}
	tag := nodes[0].Tag
	var ms int32 = -1
	for i := 0; i < 3 && ms <= 0; i++ {
		ms = ProxyPing(tag, site.URL+"/generate_204", "GET", "default", 3000)
		if ms <= 0 {
			time.Sleep(200 * time.Millisecond)
		}
	}
	if ms <= 0 {
		t.Fatalf("GET через сервер без VPN не прошёл: %d", ms)
	}
	if h := ProxyPing(tag, site.URL+"/generate_204", "HEAD", "keepalive", 3000); h <= 0 {
		t.Fatalf("HEAD не прошёл: %d", h)
	}
	// Неизвестный сервер — «не ответил», а не время прямого соединения
	if bad := ProxyPing("нет-такого", site.URL, "GET", "default", 1500); bad > 0 {
		t.Fatalf("несуществующий сервер ответил: %d", bad)
	}
	StopProbeCore()
	if ProbeCoreRunning() || ProxyPing(tag, site.URL, "GET", "default", 1000) > 0 {
		t.Fatal("после остановки замер всё ещё работает")
	}
}

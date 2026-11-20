package model

import (
	"encoding/json"
	"testing"
)

func TestMoneyPrecisionAndWireFormat(t *testing.T) {
	m, err := ParseMoney("1200000.55")
	if err != nil {
		t.Fatalf("ParseMoney failed: %v", err)
	}
	if m.MinorUnits() != 120000055 || m.String() != "1200000.55" {
		t.Fatalf("unexpected minor=%d str=%s", m.MinorUnits(), m.String())
	}

	maxMoney, err := ParseMoney("9999999999.99")
	if err != nil {
		t.Fatalf("max NUMERIC(12,2) failed: %v", err)
	}
	if maxMoney.String() != "9999999999.99" {
		t.Fatalf("expected 9999999999.99, got %s", maxMoney.String())
	}

	for _, bad := range []string{"", "12.345", "1e6", "NaN", "12.3.4", "10000000000.00"} {
		if _, err := ParseMoney(bad); err == nil {
			t.Fatalf("expected ParseMoney(%q) to reject invalid or over-precision value", bad)
		}
	}

	var decoded struct {
		Eco Money `json:"eco"`
		Bus Money `json:"bus"`
	}
	if err := json.Unmarshal([]byte(`{"eco":"1250000.50","bus":3500000.5}`), &decoded); err != nil {
		t.Fatalf("json unmarshal failed: %v", err)
	}
	if decoded.Eco.String() != "1250000.50" || decoded.Bus.String() != "3500000.50" {
		t.Fatalf("unexpected decoded money: eco=%s bus=%s", decoded.Eco.String(), decoded.Bus.String())
	}

	raw, err := json.Marshal(decoded)
	if err != nil {
		t.Fatalf("json marshal failed: %v", err)
	}
	if string(raw) != `{"eco":"1250000.50","bus":"3500000.50"}` {
		t.Fatalf("expected string wire format, got %s", string(raw))
	}

	var scanned Money
	if err := scanned.Scan([]byte("2499999.99")); err != nil {
		t.Fatalf("Scan failed: %v", err)
	}
	val, err := scanned.Value()
	if err != nil || val != "2499999.99" {
		t.Fatalf("Value=%v err=%v", val, err)
	}
}

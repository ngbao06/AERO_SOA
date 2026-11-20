package model

import (
	"bytes"
	"database/sql/driver"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
)

// Money stores a fixed-scale decimal monetary amount (NUMERIC(12,2)) as exact
// integer minor units without IEEE-754 float64 precision loss or implicit rounding.
type Money struct {
	minorUnits int64
}

const maxMoneyMinorUnits = 999999999999 // 9,999,999,999.99 (NUMERIC(12,2))

// ParseMoney parses an exact decimal string with at most two fractional digits.
func ParseMoney(raw string) (Money, error) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return Money{}, errors.New("money value cannot be empty")
	}
	if strings.ContainsAny(s, "eE+nNiI") {
		return Money{}, fmt.Errorf("invalid money format %q", raw)
	}

	negative := false
	if strings.HasPrefix(s, "-") {
		negative = true
		s = s[1:]
		if s == "" {
			return Money{}, fmt.Errorf("invalid money format %q", raw)
		}
	}

	parts := strings.Split(s, ".")
	if len(parts) > 2 {
		return Money{}, fmt.Errorf("invalid money format %q", raw)
	}
	wholePart := parts[0]
	if wholePart == "" || !allDigits(wholePart) {
		return Money{}, fmt.Errorf("invalid money format %q", raw)
	}

	fracPart := "00"
	if len(parts) == 2 {
		if parts[1] == "" || len(parts[1]) > 2 || !allDigits(parts[1]) {
			return Money{}, fmt.Errorf("money %q must have at most 2 decimal places", raw)
		}
		if len(parts[1]) == 1 {
			fracPart = parts[1] + "0"
		} else {
			fracPart = parts[1]
		}
	}

	wholeVal, err := strconv.ParseInt(wholePart, 10, 64)
	if err != nil {
		return Money{}, fmt.Errorf("money overflow %q: %w", raw, err)
	}
	fracVal, err := strconv.ParseInt(fracPart, 10, 64)
	if err != nil {
		return Money{}, fmt.Errorf("invalid fraction %q: %w", raw, err)
	}
	if wholeVal > (maxMoneyMinorUnits-fracVal)/100 {
		return Money{}, fmt.Errorf("money %q exceeds NUMERIC(12,2) range", raw)
	}

	minor := wholeVal*100 + fracVal
	if negative {
		minor = -minor
	}
	return Money{minorUnits: minor}, nil
}

// MustMoney parses a decimal string and panics on invalid input (intended for tests/constants).
func MustMoney(raw string) Money {
	m, err := ParseMoney(raw)
	if err != nil {
		panic(err)
	}
	return m
}

func allDigits(s string) bool {
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return false
		}
	}
	return true
}

// IsNegative reports whether the monetary value is strictly less than zero.
func (m Money) IsNegative() bool {
	return m.minorUnits < 0
}

// MinorUnits returns the exact integer value scaled by 100.
func (m Money) MinorUnits() int64 {
	return m.minorUnits
}

// String renders the canonical two-decimal string representation (e.g. "1200000.00").
func (m Money) String() string {
	v := m.minorUnits
	sign := ""
	if v < 0 {
		sign = "-"
		v = -v
	}
	return fmt.Sprintf("%s%d.%02d", sign, v/100, v%100)
}

// MarshalJSON encodes Money as a wire-format string ("1200000.00").
func (m Money) MarshalJSON() ([]byte, error) {
	return json.Marshal(m.String())
}

// UnmarshalJSON parses a quoted decimal string or unquoted JSON number without float64.
func (m *Money) UnmarshalJSON(data []byte) error {
	trimmed := bytes.TrimSpace(data)
	if len(trimmed) == 0 || bytes.Equal(trimmed, []byte("null")) {
		return errors.New("money value cannot be null")
	}
	if trimmed[0] == '"' {
		var str string
		if err := json.Unmarshal(trimmed, &str); err != nil {
			return err
		}
		parsed, err := ParseMoney(str)
		if err != nil {
			return err
		}
		*m = parsed
		return nil
	}
	parsed, err := ParseMoney(string(trimmed))
	if err != nil {
		return err
	}
	*m = parsed
	return nil
}

// Value implements driver.Valuer writing exact NUMERIC string to PostgreSQL.
func (m Money) Value() (driver.Value, error) {
	return m.String(), nil
}

// Scan implements sql.Scanner reading PostgreSQL NUMERIC without float64 rounding.
func (m *Money) Scan(src any) error {
	if src == nil {
		return errors.New("cannot scan NULL into Money")
	}
	switch v := src.(type) {
	case []byte:
		parsed, err := ParseMoney(string(v))
		if err != nil {
			return err
		}
		*m = parsed
		return nil
	case string:
		parsed, err := ParseMoney(v)
		if err != nil {
			return err
		}
		*m = parsed
		return nil
	case int64:
		if v > maxMoneyMinorUnits/100 || v < -maxMoneyMinorUnits/100 {
			return fmt.Errorf("money int64 overflow: %d", v)
		}
		*m = Money{minorUnits: v * 100}
		return nil
	default:
		return fmt.Errorf("Money: unsupported SQL scan type %T", src)
	}
}

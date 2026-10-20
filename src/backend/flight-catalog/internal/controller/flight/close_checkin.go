package flight

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
)

type closeCheckInRequest struct {
	Reason string `json:"reason"`
}

func decodeCloseCheckInRequest(body io.Reader) (closeCheckInRequest, error) {
	var req closeCheckInRequest
	decoder := json.NewDecoder(body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&req); err != nil {
		if errors.Is(err, io.EOF) {
			return req, nil
		}
		return req, err
	}
	if err := decoder.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return req, fmt.Errorf("request body must contain exactly one JSON object")
	}
	return req, nil
}

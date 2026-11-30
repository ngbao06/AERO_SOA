package auth

import (
	"context"
	"crypto/subtle"
	"strings"

	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
)

func UnaryServerInterceptor(expectedSecret string) grpc.UnaryServerInterceptor {
	return func(ctx context.Context, req any, info *grpc.UnaryServerInfo, handler grpc.UnaryHandler) (any, error) {
		md, ok := metadata.FromIncomingContext(ctx)
		service := first(md.Get("x-internal-service"))
		secret := first(md.Get("x-internal-secret"))
		if !ok || service == "" || expectedSecret == "" ||
			subtle.ConstantTimeCompare([]byte(secret), []byte(expectedSecret)) != 1 {
			return nil, status.Error(codes.Unauthenticated, "valid service credentials are required")
		}
		return handler(ctx, req)
	}
}

func first(values []string) string {
	if len(values) == 0 { return "" }
	return strings.TrimSpace(values[0])
}

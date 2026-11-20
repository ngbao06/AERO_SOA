package com.aerosoa.booking.controller;

import com.aerosoa.booking.dto.response.ApiResponse;
import com.aerosoa.booking.middleware.RequestIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.NoHandlerFoundException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@RestControllerAdvice
public class ApiExceptionHandler implements ResponseBodyAdvice<Object> {
    private static final Logger LOGGER = LoggerFactory.getLogger(ApiExceptionHandler.class);

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<ApiResponse<Void>> handleStatus(ResponseStatusException exception, HttpServletRequest request) {
        HttpStatus status = HttpStatus.valueOf(exception.getStatusCode().value());
        String message = exception.getReason() == null ? "Request failed" : exception.getReason();
        String code = errorCode(status, message);
        return failure(status, code, message, List.of(), request);
    }

    @ExceptionHandler({
            MethodArgumentNotValidException.class,
            ConstraintViolationException.class,
            MethodArgumentTypeMismatchException.class,
            MissingRequestHeaderException.class,
            HttpMessageNotReadableException.class
    })
    ResponseEntity<ApiResponse<Void>> handleInvalidRequest(Exception exception, HttpServletRequest request) {
        List<ErrorDetail> details = exception instanceof MethodArgumentNotValidException validation
                ? validation.getBindingResult().getFieldErrors().stream()
                        .map(this::fieldError)
                        .toList()
                : List.of();
        return failure(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "Request validation failed", details, request);
    }

    @ExceptionHandler({NoHandlerFoundException.class, NoResourceFoundException.class})
    ResponseEntity<ApiResponse<Void>> handleNotFound(Exception exception, HttpServletRequest request) {
        return failure(HttpStatus.NOT_FOUND, "RESOURCE_NOT_FOUND", "Endpoint or resource not found", List.of(), request);
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    ResponseEntity<ApiResponse<Void>> handleMethodNotSupported(HttpRequestMethodNotSupportedException exception, HttpServletRequest request) {
        return failure(HttpStatus.METHOD_NOT_ALLOWED, "METHOD_NOT_ALLOWED", "HTTP method not supported", List.of(), request);
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ApiResponse<Void>> handleUnexpected(Exception exception, HttpServletRequest request) {
        LOGGER.error("Unhandled request error for {} {}", request.getMethod(), request.getRequestURI(), exception);
        return failure(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", "An unexpected error occurred", List.of(), request);
    }

    private ErrorDetail fieldError(FieldError error) {
        return new ErrorDetail(error.getField(), error.getDefaultMessage() == null ? "Invalid value" : error.getDefaultMessage());
    }

    private String errorCode(HttpStatus status, String message) {
        if (status.value() == 422) return "BUSINESS_RULE_VIOLATION";
        return switch (status) {
            case BAD_REQUEST -> "VALIDATION_ERROR";
            case UNAUTHORIZED -> "AUTHENTICATION_REQUIRED";
            case FORBIDDEN -> "FORBIDDEN";
            case NOT_FOUND -> "RESOURCE_NOT_FOUND";
            case CONFLICT -> {
                String normalized = message.toLowerCase();
                if (normalized.contains("seat_lock_conflict")) {
                    yield "SEAT_LOCK_CONFLICT";
                }
                if (normalized.contains("seat") || normalized.contains("lock")) {
                    yield "SEAT_ALREADY_LOCKED";
                }
                if (normalized.contains("status") || normalized.contains("cancel")) {
                    yield "INVALID_STATUS_TRANSITION";
                }
                yield "RESOURCE_CONFLICT";
            }
            case UNPROCESSABLE_ENTITY -> "BUSINESS_RULE_VIOLATION";
            case TOO_MANY_REQUESTS -> "RATE_LIMIT_EXCEEDED";
            case BAD_GATEWAY, SERVICE_UNAVAILABLE, GATEWAY_TIMEOUT -> "UPSTREAM_UNAVAILABLE";
            default -> "INTERNAL_ERROR";
        };
    }

    private ResponseEntity<ApiResponse<Void>> failure(HttpStatus status, String code, String message,
                                                       List<ErrorDetail> details, HttpServletRequest request) {
        ApiResponse<Void> body = ApiResponse.<Void>builder()
                .success(false)
                .message(message)
                .data(null)
                .error(new ErrorPayload(code, details))
                .timestamp(OffsetDateTime.now())
                .requestId(requestId(request))
                .build();
        return ResponseEntity.status(status).body(body);
    }

    @Override
    public boolean supports(org.springframework.core.MethodParameter returnType,
                            Class<? extends HttpMessageConverter<?>> converterType) {
        return true;
    }

    @Override
    public Object beforeBodyWrite(Object body,
                                  org.springframework.core.MethodParameter returnType,
                                  MediaType selectedContentType,
                                  Class<? extends HttpMessageConverter<?>> selectedConverterType,
                                  ServerHttpRequest request,
                                  ServerHttpResponse response) {
        if (body instanceof ApiResponse<?> envelope && request instanceof org.springframework.http.server.ServletServerHttpRequest servletRequest) {
            Object requestId = servletRequest.getServletRequest().getAttribute(RequestIdFilter.ATTRIBUTE);
            if (requestId instanceof String value) {
                envelope.setRequestId(value);
                response.getHeaders().set(RequestIdFilter.HEADER, value);
            }
        }
        return body;
    }

    private String requestId(HttpServletRequest request) {
        String requestId = request.getHeader("X-Request-Id");
        if (requestId == null || requestId.isBlank()) {
            return UUID.randomUUID().toString();
        }
        return requestId;
    }

    private record ErrorPayload(String code, List<ErrorDetail> details) {
    }

    private record ErrorDetail(String field, String issue) {
    }
}
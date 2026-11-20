package com.aerosoa.booking.middleware;

import jakarta.servlet.http.HttpServletRequest;

import java.util.UUID;

public final class RequestIdSupport {
    private RequestIdSupport() {
    }

    public static String resolve(String attributeRequestId, HttpServletRequest request) {
        if (attributeRequestId != null && !attributeRequestId.isBlank()) {
            return attributeRequestId.trim();
        }
        if (request != null) {
            Object attr = request.getAttribute(RequestIdFilter.ATTRIBUTE);
            if (attr instanceof String attrStr && !attrStr.isBlank()) {
                return attrStr.trim();
            }
            String header = request.getHeader(RequestIdFilter.HEADER);
            if (header != null && !header.isBlank()) {
                return header.trim();
            }
        }
        return UUID.randomUUID().toString();
    }
}

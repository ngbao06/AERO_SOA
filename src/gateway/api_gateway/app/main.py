from contextlib import asynccontextmanager
from typing import Dict

import httpx
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse

from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.utils.exception_handlers import register_exception_handlers
from src.backend.shared.utils.request_id import RequestIdMiddleware
from src.gateway.api_gateway.app.core.config import settings
from src.gateway.api_gateway.app.core.reverse_proxy import proxy_request

_http_client: httpx.AsyncClient | None = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global _http_client
    _http_client = httpx.AsyncClient(timeout=30.0)
    yield
    await _http_client.aclose()


app = FastAPI(
    title="AERO_SOA — API Gateway",
    description="Unified API Gateway routing traffic to backend microservices, handling CORS and tracing.",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(RequestIdMiddleware)

register_exception_handlers(app)


@app.get("/", response_class=HTMLResponse, tags=["Index"])
async def index():
    return """
    <!DOCTYPE html>
    <html>
    <head>
        <title>AERO_SOA API Gateway</title>
        <style>
            body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 40px; background: #0f172a; color: #f8fafc; }
            h1 { color: #38bdf8; }
            .card { background: #1e293b; padding: 20px; border-radius: 8px; margin-bottom: 20px; border: 1px solid #334155; }
            table { width: 100%; border-collapse: collapse; margin-top: 15px; }
            th, td { text-align: left; padding: 12px; border-bottom: 1px solid #334155; }
            th { color: #94a3b8; }
            a { color: #38bdf8; text-decoration: none; }
            a:hover { text-decoration: underline; }
            .badge { background: #0284c7; color: white; padding: 2px 8px; border-radius: 4px; font-size: 12px; }
        </style>
    </head>
    <body>
        <h1>✈️ AERO_SOA — API Gateway & Services Index</h1>
        <div class="card">
            <p>Tất cả microservices đều hoạt động dưới kiến trúc Python / FastAPI đồng nhất.</p>
            <table>
                <tr>
                    <th>Service</th>
                    <th>Port</th>
                    <th>Route Prefixes</th>
                    <th>Interactive Docs</th>
                </tr>
                <tr>
                    <td><strong>API Gateway</strong></td>
                    <td><code>8080</code></td>
                    <td><code>/api/v1/*</code></td>
                    <td><a href="/docs" target="_blank">Swagger UI</a> | <a href="/redoc" target="_blank">ReDoc</a></td>
                </tr>
                <tr>
                    <td>Flight Catalog</td>
                    <td><code>8081</code></td>
                    <td><code>/api/v1/flights</code>, <code>/airports</code>, <code>/airlines</code>, <code>/planes</code></td>
                    <td><a href="http://127.0.0.1:8081/docs" target="_blank">Swagger UI</a></td>
                </tr>
                <tr>
                    <td>Booking & Seat</td>
                    <td><code>8082</code></td>
                    <td><code>/api/v1/bookings</code>, <code>/seats</code>, <code>/tickets</code></td>
                    <td><a href="http://127.0.0.1:8082/docs" target="_blank">Swagger UI</a></td>
                </tr>
                <tr>
                    <td>Payment Service</td>
                    <td><code>8083</code></td>
                    <td><code>/api/v1/payments</code></td>
                    <td><a href="http://127.0.0.1:8083/docs" target="_blank">Swagger UI</a></td>
                </tr>
                <tr>
                    <td>Loyalty & Voucher</td>
                    <td><code>8084</code></td>
                    <td><code>/api/v1/loyalty</code>, <code>/vouchers</code></td>
                    <td><a href="http://127.0.0.1:8084/docs" target="_blank">Swagger UI</a></td>
                </tr>
                <tr>
                    <td>Identity & Notification</td>
                    <td><code>8085</code></td>
                    <td><code>/api/v1/auth</code>, <code>/users</code>, <code>/notifications</code></td>
                    <td><a href="http://127.0.0.1:8085/docs" target="_blank">Swagger UI</a></td>
                </tr>
                <tr>
                    <td>Analytics & Reporting</td>
                    <td><code>8086</code></td>
                    <td><code>/api/v1/analytics</code>, <code>/reports</code></td>
                    <td><a href="http://127.0.0.1:8086/docs" target="_blank">Swagger UI</a></td>
                </tr>
            </table>
        </div>
    </body>
    </html>
    """


@app.get("/health", tags=["Health"])
async def health_check():
    """Aggregated health check querying all upstream services."""
    services = {
        "flight_catalog": settings.FLIGHT_SERVICE_URL,
        "booking_seat": settings.BOOKING_SERVICE_URL,
        "payment": settings.PAYMENT_SERVICE_URL,
        "loyalty_voucher": settings.LOYALTY_SERVICE_URL,
        "identity_notification": settings.IDENTITY_SERVICE_URL,
        "analytics_reporting": settings.ANALYTICS_SERVICE_URL,
    }

    results: Dict[str, str] = {}
    async with httpx.AsyncClient(timeout=3.0) as client:
        for name, url in services.items():
            try:
                resp = await client.get(f"{url}/health")
                results[name] = "UP" if resp.status_code == 200 else f"DOWN ({resp.status_code})"
            except Exception:
                results[name] = "DOWN (Unreachable)"

    all_up = all(status == "UP" for status in results.values())
    return ResponseEnvelope.ok(
        {
            "gateway": "UP",
            "all_up": all_up,
            "services": results,
        }
    )


@app.get("/ready", tags=["Health"])
async def ready_check():
    return ResponseEnvelope.ok({"status": "READY", "service": settings.SERVICE_NAME})


# Catch-all route to forward /api/v1 calls to respective microservice
@app.api_route(
    "/api/v1/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"]
)
async def gateway_reverse_proxy(path: str, request: Request):
    global _http_client
    if _http_client is None:
        _http_client = httpx.AsyncClient(timeout=30.0)
    return await proxy_request(request, _http_client)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host=settings.HOST, port=settings.PORT, reload=True)

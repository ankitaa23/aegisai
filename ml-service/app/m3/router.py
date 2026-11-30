"""FastAPI routes for Module M3."""

from fastapi import APIRouter, HTTPException, status

from .models import SecurityScanRequest
from .runner import run_security_scan

router = APIRouter(prefix="/m3", tags=["Module M3 - Security"])


@router.post("/security-scan")
async def security_scan(request: SecurityScanRequest) -> dict:
    """Run an authorized, capped M3 security scan against a mock or registered endpoint."""
    try:
        result = run_security_scan(request)
        return result
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

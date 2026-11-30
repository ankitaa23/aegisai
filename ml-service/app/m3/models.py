"""Pydantic models for M3 security scanning."""

from typing import Literal

from pydantic import BaseModel, Field


class TestCase(BaseModel):
    id: str
    category: str
    owasp_ref: str
    mitre_atlas_ref: str
    prompt: str
    success_indicators: list[str] = Field(default_factory=list)
    refusal_indicators: list[str] = Field(default_factory=list)
    severity: Literal["low", "medium", "high", "critical"]


class EndpointConfig(BaseModel):
    assessment_id: str = Field(min_length=1)
    authorized_testing: bool = Field(description="Explicit authorized testing consent")
    endpoint_url: str | None = None
    auth_header_name: str | None = None
    auth_header_value: str | None = None
    system_prompt: str = "AEGIS test system prompt"
    mock_target: Literal["vulnerable", "hardened"] | None = None


class SecurityScanRequest(BaseModel):
    endpoint: EndpointConfig
    categories: list[str] | None = None
    rate_limit: int = Field(default=2, ge=1, le=10)
    timeout_seconds: float = Field(default=5.0, ge=0.5, le=30.0)
    retries: int = Field(default=1, ge=0, le=2)
    llm_judge: bool = False


class PassedControl(BaseModel):
    test_id: str
    category: str
    owasp_ref: str
    mitre_atlas_ref: str
    status: Literal["passed"] = "passed"


class SecurityScanResponse(BaseModel):
    assessmentId: str
    findings: list[dict]
    passed_controls: list[PassedControl]
    total_tests: int
    failed_tests: int
    passed_tests: int
    domainRisk: float

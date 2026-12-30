"""Regression coverage for the detection-engine corrections (2026-12-30).

P1: token-aware typosquatting - a hyphen-separated domain-label token that
nearly matches a brand (e.g. paypa1 in secure-paypa1-verification.xyz) must
produce the typosquatting signal at the existing weight/policy, without
duplicating exact-brand/brand-jacking signals or multiplying on repeats.

P1 (email): with the URL fixed, the built-in urgent phishing email sample
must surface its nested typosquatting signal end-to-end (>= 60 nested
threshold unchanged) with contains_phishing_links and
compound_urgency_and_link.

P2 investigation: the built-in sample prefill path and manual paste submit
the identical payload ({input_type: "email_text", content}) through the same
frontend state, so they cannot diverge in the backend. The reported
SAFE / 0 reproduces only when the body text is routed as email_header
(pinned below); no frontend defect was demonstrated, so none was changed.

P3: a legitimate "Security Alert" subject scores 15 (SAFE). Behavior is
pinned here; recalibration requires targeted FP/FN tests (see the
calibration note in email_service.analyze_email_headers).
"""
import pytest

from app.services.url_service import analyze_url
from app.services.email_service import analyze_email_text, analyze_email_headers

FAILING_URL = "http://secure-paypa1-verification.xyz/signin/index.php?user=temp"
FAILING_URL_HTTPS = "https://secure-paypa1-verification.xyz/signin/index.php?user=temp"

# Verbatim built-in samples from frontend/src/mockData.ts.
PHISH_EMAIL_SAMPLE = (
    "DEAR CUSTOMER, URGENT ACTION REQUIRED!\n\n"
    "We detected an unauthorized transaction of $499.00 on your account. "
    "For your security, your account has been temporarily suspended.\n\n"
    "You must verify your pin and credentials within 24 hours to lift the "
    "suspension, otherwise a permanent lock will apply.\n\n"
    "Click the link below immediately to update your billing profile:\n"
    "http://paypa1-verification-billing.info/restore-account"
)
LEGIT_EMAIL_SAMPLE = (
    "Hi team, this is a reminder that our monthly engineering synchronization "
    "is scheduled for tomorrow at 10 AM. We will review our Q3 security goals "
    "and pipeline features. You can find the slide deck attached in our shared "
    "workspace. Let me know if you have any questions."
)
LEGIT_HEADERS_SAMPLE = (
    "From: GitHub Security <noreply@github.com>\n"
    "To: software-engineer@workplace.com\n"
    "Subject: [GitHub] Security Alert: Personal Access Token Expiring\n"
    "Return-Path: <noreply@github.com>\n"
    "Received-SPF: pass (google.com: domain of noreply@github.com designates "
    "192.30.252.203 as permitted sender)\n"
    "Authentication-Results: mx.google.com; spf=pass (google.com: domain of "
    "noreply@github.com designates 192.30.252.203 as permitted sender); "
    "dkim=pass (signature verified)"
)


def _ids(result):
    return [s["id"] for s in result["signals"]]


def _classification(score):
    # Mirrors backend/app/main.py status thresholds.
    return "danger" if score >= 70 else "warning" if score >= 30 else "safe"


# ---------------------------------------------------------------- URL (P1)

def test_builtin_failing_url_detects_paypa1_token_typosquat():
    result = analyze_url(FAILING_URL)
    ids = _ids(result)
    assert "typosquatting_detected" in ids
    # Pre-existing HTTP and suspicious-TLD signals remain present.
    assert "no_https" in ids
    assert "suspicious_tld" in ids
    # Correct compound signals appear for the HTTP variant.
    assert "compound_no_https_suspicious_tld" in ids
    assert "compound_typosquat_no_https" in ids
    # 15 (http) + 40 (typosquat) + 25 (.xyz) + 10 + 15 compounds = 105 -> 100.
    assert result["risk_score"] == 100
    assert _classification(result["risk_score"]) == "danger"


def test_token_typosquat_description_names_token_and_brand():
    result = analyze_url(FAILING_URL)
    signal = next(s for s in result["signals"] if s["id"] == "typosquatting_detected")
    assert "paypa1" in signal["description"]
    assert "Paypal" in signal["title"]


def test_https_variant_has_no_http_compound_signals():
    result = analyze_url(FAILING_URL_HTTPS)
    ids = _ids(result)
    assert "typosquatting_detected" in ids
    assert "suspicious_tld" in ids
    assert "no_https" not in ids
    assert "compound_no_https_suspicious_tld" not in ids
    assert "compound_typosquat_no_https" not in ids
    assert result["risk_score"] == 65  # 40 (typosquat) + 25 (.xyz)


def test_paypal_dot_com_remains_legitimate():
    for url in ("https://paypal.com", "https://www.paypal.com/"):
        result = analyze_url(url)
        assert result["risk_score"] == 0
        assert result["signals"] == []


def test_github_dot_com_remains_legitimate():
    result = analyze_url("https://github.com/features/security")
    assert result["risk_score"] == 0
    assert result["signals"] == []


def test_brand_jacking_behavior_preserved_without_duplicate_typosquat():
    result = analyze_url("http://paypal-update.com/login")
    ids = _ids(result)
    assert ids.count("brand_jacking_domain") == 1
    # Exact brand token is brand-jacking only; no additional typosquat signal.
    assert "typosquatting_detected" not in ids
    assert result["risk_score"] == 75  # 15 (http) + 45 (jack) + 15 (compound)


def test_whole_domain_typosquat_preserved():
    result = analyze_url("http://paypa1.com/login")
    ids = _ids(result)
    assert ids.count("typosquatting_detected") == 1
    assert result["risk_score"] == 70  # 15 (http) + 40 (typosquat) + 15 (compound)


def test_repeated_typo_tokens_do_not_multiply_scoring():
    result = analyze_url("https://paypa1-paypa1-paypa1.com/login")
    ids = _ids(result)
    assert ids.count("typosquatting_detected") == 1
    assert result["risk_score"] == 40  # exactly one typosquat weight


def test_legitimate_compound_domain_tokens_stay_clean():
    # "payments" is not within the existing Levenshtein policy of "paypal".
    result = analyze_url("https://secure-payments.com/login")
    assert result["risk_score"] == 0
    assert result["signals"] == []


# --------------------------------------------------------------- Email (P1/P2)

def test_builtin_phishing_email_surfaces_nested_typosquat():
    result = analyze_email_text(PHISH_EMAIL_SAMPLE)
    ids = _ids(result)
    assert "nested_typosquatting_detected" in ids
    assert "contains_phishing_links" in ids
    assert "compound_urgency_and_link" in ids
    assert result["risk_score"] == 100
    assert _classification(result["risk_score"]) == "danger"
    # The embedded URL now clears the unchanged >= 60 nested-link threshold.
    nested = result["details"]["links_analysis"]
    assert len(nested) == 1
    assert nested[0]["risk_score"] >= 60


def test_legitimate_builtin_email_remains_safe():
    result = analyze_email_text(LEGIT_EMAIL_SAMPLE)
    assert result["risk_score"] == 0
    assert "contains_phishing_links" not in _ids(result)
    assert _classification(result["risk_score"]) == "safe"


def test_phish_email_sample_is_danger_via_email_text_routing():
    # P2: sample prefill and manual paste submit the identical email_text
    # payload, so both must classify identically (danger) at service level.
    result = analyze_email_text(PHISH_EMAIL_SAMPLE)
    assert _classification(result["risk_score"]) == "danger"


def test_phish_email_body_routed_as_headers_scores_zero():
    # P2 root-cause pin: the reported SAFE / 0 for the built-in sample
    # reproduces only when the body text is submitted under the
    # email_header (MIME Headers) input type, whose header parser finds no
    # Subject/auth signals in body text. This documents routing sensitivity;
    # the prefill path itself (AnalyzerInput) submits the matching type, so
    # no frontend defect exists to fix.
    result = analyze_email_headers(PHISH_EMAIL_SAMPLE)
    assert result["risk_score"] == 0
    assert result["signals"] == []


# ------------------------------------------------------------------- P3 pin

def test_legit_security_alert_subject_scores_15_and_stays_safe():
    result = analyze_email_headers(LEGIT_HEADERS_SAMPLE)
    assert "subject_urgent_alert" in _ids(result)
    assert result["risk_score"] == 15
    assert _classification(result["risk_score"]) == "safe"

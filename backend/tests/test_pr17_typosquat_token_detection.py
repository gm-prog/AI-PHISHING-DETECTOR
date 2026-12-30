"""Focused regression tests for token-aware typosquatting (PR #17 base).

A hyphen-separated domain-label token that nearly matches a brand (e.g.
paypa1 in secure-paypa1-verification.xyz) must produce the existing
typosquatting signal at the existing weight/policy, without duplicating
exact-brand/brand-jacking signals and without repeated tokens multiplying
the score. Whole-domain detection and all weights/thresholds are preserved.

F1 (CodeRabbit): raw Levenshtein at token level false-positived ordinary
words (team/maple/share); token hits now require digit-confusable
normalization to the exact brand. Whole-domain policy is unchanged.
"""
import pytest

from app.services.url_service import analyze_url, _confusable_normalize

FAILING_URL = "http://secure-paypa1-verification.xyz/signin/index.php?user=temp"
FAILING_URL_HTTPS = "https://secure-paypa1-verification.xyz/signin/index.php?user=temp"


def _ids(result):
    return [s["id"] for s in result["signals"]]


def _classification(score):
    # Mirrors backend/app/main.py status thresholds.
    return "danger" if score >= 70 else "warning" if score >= 30 else "safe"


def test_exact_failing_url_scores_100_and_is_danger():
    result = analyze_url(FAILING_URL)
    assert result["risk_score"] == 100
    assert _classification(result["risk_score"]) == "danger"
    ids = _ids(result)
    assert "typosquatting_detected" in ids
    # Pre-existing HTTP and suspicious-TLD signals remain present.
    assert "no_https" in ids
    assert "suspicious_tld" in ids
    # Correct compound signals appear for the HTTP variant.
    assert "compound_no_https_suspicious_tld" in ids
    assert "compound_typosquat_no_https" in ids


def test_typosquatting_signal_names_paypa1_and_paypal():
    result = analyze_url(FAILING_URL)
    signal = next(s for s in result["signals"] if s["id"] == "typosquatting_detected")
    assert signal["severity"] == "high"
    assert "paypa1" in signal["description"]
    assert "Paypal" in signal["title"]


def test_https_variant_scores_65_without_http_compounds():
    result = analyze_url(FAILING_URL_HTTPS)
    ids = _ids(result)
    assert result["risk_score"] == 65  # 40 (typosquat) + 25 (.xyz)
    assert "typosquatting_detected" in ids
    assert "suspicious_tld" in ids
    assert "no_https" not in ids
    assert "compound_no_https_suspicious_tld" not in ids
    assert "compound_typosquat_no_https" not in ids


def test_paypal_dot_com_remains_safe_score_0():
    result = analyze_url("https://paypal.com")
    assert result["risk_score"] == 0
    assert _classification(result["risk_score"]) == "safe"
    assert result["signals"] == []


def test_secure_payments_remains_safe():
    result = analyze_url("https://secure-payments.com/login")
    assert result["risk_score"] == 0
    assert _classification(result["risk_score"]) == "safe"
    assert result["signals"] == []


def test_brand_jacking_preserved_without_duplicate_typo_signal():
    result = analyze_url("http://paypal-update.com/login")
    ids = _ids(result)
    assert ids.count("brand_jacking_domain") == 1
    # Exact brand token is brand-jacking only; no additional typo signal.
    assert "typosquatting_detected" not in ids
    assert result["risk_score"] == 75  # 15 (http) + 45 (jack) + 15 (compound)


def test_repeated_paypa1_tokens_single_signal_single_weight():
    result = analyze_url("https://paypa1-paypa1-paypa1.com/login")
    ids = _ids(result)
    assert ids.count("typosquatting_detected") == 1
    assert result["risk_score"] == 40  # exactly one typo weight


def test_whole_domain_typo_detection_intact():
    result = analyze_url("http://paypa1.com/login")
    ids = _ids(result)
    assert ids.count("typosquatting_detected") == 1
    assert result["risk_score"] == 70  # 15 (http) + 40 (typosquat) + 15 (compound)


# --------------------------------------- F1: ordinary-word false positives
# Token-level matching must require visual-substitution evidence (digit
# confusable normalization to the exact brand), not raw edit distance:
# ordinary vocabulary within distance 1-2 of a brand must stay SAFE.

@pytest.mark.parametrize("url", [
    "https://team-building.com",   # team ~ steam (distance 1)
    "https://maple-leaf.com",      # maple ~ apple (distance 2)
    "https://share-team.com",      # share ~ chase and team ~ steam (was 80/DANGER)
])
def test_ordinary_word_tokens_do_not_fire_typosquat(url):
    result = analyze_url(url)
    assert result["risk_score"] == 0
    assert _classification(result["risk_score"]) == "safe"
    assert result["signals"] == []


def test_digit_confusable_token_of_other_brand_still_detected():
    # g00gle -> google only after 0->o normalization: token-level hit fires.
    result = analyze_url("https://secure-g00gle-verify.com/login")
    ids = _ids(result)
    assert ids.count("typosquatting_detected") == 1
    signal = next(s for s in result["signals"] if s["id"] == "typosquatting_detected")
    assert "g00gle" in signal["description"]
    assert "Google" in signal["title"]


def test_alpha_only_token_typo_intentionally_unsupported():
    # Documented boundary: alpha-only token typos (paypai) are not flagged at
    # token level by design; single-label domains remain covered by the
    # whole-domain Levenshtein policy (see test_whole_domain_typo_detection_intact).
    result = analyze_url("https://secure-paypai.com/login")
    assert "typosquatting_detected" not in _ids(result)
    assert result["risk_score"] == 0


@pytest.mark.parametrize("token,expected", [
    ("paypa1", "paypal"),
    ("g00gle", "google"),
    ("ch4se", "chase"),
    ("am4zon", "amazon"),
    ("netf1ix", "netflix"),
    ("micr0soft", "microsoft"),
    ("5team", "steam"),
])
def test_confusable_normalize_maps_known_digit_confusables(token, expected):
    assert _confusable_normalize(token) == expected


@pytest.mark.parametrize("token", [
    "team", "maple", "share",  # ordinary words: unchanged, never brand-equal
    "building", "leaf", "verification",
    "route66", "abc29", "paypa2",  # unmapped digits (2, 6, 9) unchanged
    "paypal", "google",  # exact brands unchanged (no substitution evidence)
])
def test_confusable_normalize_leaves_other_tokens_unchanged(token):
    assert _confusable_normalize(token) == token

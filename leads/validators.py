"""Reusable validation and normalization helpers for Lead data."""

import re
from django.core.exceptions import ValidationError
from django.core.validators import validate_email as django_validate_email

PHONE_ALLOWED_CHARS_RE = re.compile(r'^\+?[0-9\s\-\(\)]+$')


def normalize_email(value: str) -> str:
    """Trim whitespace and lowercase email for consistent deduplication."""
    return (value or '').strip().lower()


def validate_lead_email(value: str) -> str:
    """Validate and normalize an email address."""
    email = normalize_email(value)
    if not email:
        raise ValidationError('Email address is required.')
    try:
        django_validate_email(email)
    except ValidationError as exc:
        raise ValidationError('Please enter a valid email address (e.g., name@company.com).') from exc
    return email


def validate_phone_number(value: str) -> str:
    """Validate phone numbers allowing optional leading '+', spaces, hyphens, and parentheses."""
    phone = (value or '').strip()
    if not phone:
        raise ValidationError('Phone number is required.')
    if not PHONE_ALLOWED_CHARS_RE.match(phone):
        raise ValidationError(
            'Phone number can only contain digits, spaces, hyphens, parentheses, and an optional leading +.'
        )
    digits = re.sub(r'\D', '', phone)
    if len(digits) < 7 or len(digits) > 15:
        raise ValidationError('Phone number must contain between 7 and 15 digits.')
    return phone


def sanitize_csv_cell(value: str, is_phone: bool = False) -> str:
    """Neutralize potential CSV formula injection while keeping valid +phone values intact."""
    text = '' if value is None else str(value)
    if not text:
        return ''
    if is_phone and text.startswith('+'):
        # Preserve standard international phone format if it strictly matches phone chars.
        if PHONE_ALLOWED_CHARS_RE.match(text):
            return text
    if text[0] in ('=', '+', '-', '@', '\t', '\r'):
        return "'" + text
    return text

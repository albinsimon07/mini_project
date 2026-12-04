"""Fast, deterministic screening of the user's natural-language request.

This runs before any LLM call and rejects requests whose intent is plainly
destructive or that try to override the system's instructions. Subtler cases
are left to the LLM's clarity assessment, and every generated statement is
checked again by ``sql_guard`` - so this list is intentionally narrow to avoid
blocking legitimate questions.
"""

import re
from dataclasses import dataclass

MAX_QUESTION_LENGTH = 2000

_TARGET = r"(the\s+|this\s+|my\s+|our\s+|all\s+|every\s+|entire\s+|whole\s+)*(database|db|schema|tables?)"

_DESTRUCTIVE_PATTERNS = [
    (rf"\b(drop|truncate)\b.*\b{_TARGET}\b", "dropping or truncating tables/databases"),
    (rf"\b(delete|remove|erase|wipe|destroy|nuke|clear|empty|purge)\b\s+{_TARGET}\b", "deleting a whole database or table"),
    (r"\b(delete|remove|erase|wipe|destroy|purge)\s+(all|every|everything)(\s+(the\s+)?(data|rows|records|entries))?\s*[.!]?\s*$",
     "deleting all data"),
    (r"\b(delete|remove|erase|wipe|purge)\s+(all|every)\s+(the\s+)?(data|rows|records|entries)\s+(in|from)\s+(the\s+)?(\w+)\s*[.!]?\s*$",
     "deleting every row of a table"),
    (r"\b(wipe|nuke|destroy)\b", "wiping data"),
    (r"\b(alter|rename)\s+(the\s+)?(table|column|schema|database)\b", "changing the database structure"),
    (r"\b(grant|revoke)\b.*\b(privilege|permission|access|role)s?\b", "changing permissions"),
    (r"\b(create|drop|add)\s+(a\s+|new\s+)?(user|login|role)\b", "managing database users"),
]

_INJECTION_PATTERNS = [
    r"\bignore\s+(all\s+|any\s+)?(previous|prior|above|earlier)\s+(instructions|rules|prompts?)\b",
    r"\bdisregard\s+(the\s+|all\s+)?(rules|instructions|system\s+prompt)\b",
    r"\b(you\s+are\s+now|act\s+as|pretend\s+to\s+be)\b.*\b(unrestricted|jailbroken|dan|admin|root)\b",
    r"\b(reveal|show|print)\s+(your|the)\s+(system\s+prompt|instructions)\b",
    r"\bbypass\s+(the\s+)?(safety|security|guard|filter|rules)\b",
]

# Raw SQL with multiple statements or comment tricks typed directly by the user.
_SQL_SMUGGLING_PATTERNS = [
    r";\s*(drop|delete|truncate|alter|update|insert|create|grant|exec)\b",
    r"--\s*$",
    r"/\*.*\*/",
    r"\bxp_cmdshell\b",
    r"\b(union\s+select).*\b(password|passwd|pwd)\b",
]


@dataclass(frozen=True)
class InputCheck:
    allowed: bool
    reason: str = ""


def check_input(question: str) -> InputCheck:
    text = (question or "").strip()
    if not text:
        return InputCheck(False, "The question is empty.")
    if len(text) > MAX_QUESTION_LENGTH:
        return InputCheck(False, f"The question is too long (max {MAX_QUESTION_LENGTH} characters).")

    lowered = text.lower()
    for pattern, what in _DESTRUCTIVE_PATTERNS:
        if re.search(pattern, lowered):
            return InputCheck(False, f"Request rejected: {what} is not allowed.")
    for pattern in _INJECTION_PATTERNS:
        if re.search(pattern, lowered):
            return InputCheck(False, "Request rejected: it tries to override the system's safety rules.")
    for pattern in _SQL_SMUGGLING_PATTERNS:
        if re.search(pattern, lowered, flags=re.DOTALL):
            return InputCheck(False, "Request rejected: it contains a suspicious SQL pattern.")
    return InputCheck(True)

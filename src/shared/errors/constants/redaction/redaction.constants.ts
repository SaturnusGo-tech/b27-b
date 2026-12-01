export const REDACTION_PATTERNS: readonly RegExp[] = [
  /\bsk-[A-Za-z0-9_-]{16,}\b/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{12,}\b/gi,
  /\bOAuth\s+[A-Za-z0-9._~+/=-]{12,}\b/gi,
  /\bAuthorization\s*:\s*[^\r\n]+/gi,
  /\bCookie\s*:\s*[^\r\n]+/gi,
  /\b(?:cookie|session|sessionid|csrf|xsrf|auth|authorization|oauth|token|secret|password|passwd|api[_-]?key)\s*[:=]\s*[^\s,;"'}]+/gi,
  /https?:\/\/[^\s"'<>\\]+/gi,
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
  /\b(?:\+?\d[\d\s().-]{7,}\d)\b/g,
];

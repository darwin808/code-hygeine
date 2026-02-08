import { filterForCheck, readFile, matchGlob } from "../utils/files.mjs";

const SECRET_PATTERNS = [
  // AWS
  { name: "AWS Access Key", regex: /\bAKIA[0-9A-Z]{16}\b/g },
  // GitHub
  { name: "GitHub Token", regex: /\b(ghp_[A-Za-z0-9]{36,})\b/g },
  { name: "GitHub OAuth Token", regex: /\b(gho_[A-Za-z0-9]{36,})\b/g },
  { name: "GitHub PAT", regex: /\b(github_pat_[A-Za-z0-9_]{22,})\b/g },
  // Stripe
  { name: "Stripe Secret Key", regex: /\b(sk_live_[A-Za-z0-9]{24,})\b/g },
  { name: "Stripe Publishable Key", regex: /\b(pk_live_[A-Za-z0-9]{24,})\b/g },
  // Slack
  { name: "Slack Token", regex: /\b(xox[bprs]-[A-Za-z0-9-]{10,})\b/g },
  // JWT
  {
    name: "JWT",
    regex:
      /\beyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\b/g,
  },
  // Private keys
  {
    name: "Private Key",
    regex:
      /-----BEGIN\s+(RSA\s+|EC\s+|DSA\s+|OPENSSH\s+)?PRIVATE\s+KEY-----/g,
  },
  // Generic assignment patterns
  {
    name: "Generic Secret",
    regex:
      /(?:api_key|apikey|secret|password|passwd|token|auth_token)\s*[=:]\s*["']([^"'\s]{8,})["']/gi,
  },
  // Bearer tokens (long enough to be real)
  { name: "Bearer Token", regex: /\bBearer\s+([A-Za-z0-9._~+/=-]{20,})\b/g },
];

function redact(value) {
  if (!value || value.length <= 8) return "****";
  return value.slice(0, 4) + "..." + value.slice(-4);
}

function isAllowlisted(matched, filePath, allowlist) {
  for (const entry of allowlist) {
    const pattern = entry.pattern || entry;
    if (typeof pattern !== "string") continue;

    const regex = new RegExp(pattern);
    if (!regex.test(matched)) continue;

    if (entry.files && entry.files.length > 0) {
      if (entry.files.some((g) => matchGlob(filePath, g))) return true;
    } else {
      return true;
    }
  }
  return false;
}

export function check(files, config, scanPath) {
  const checkConfig = config.checks.secrets;
  const severity = checkConfig.severity || "error";
  const allowlist = checkConfig.allowlist || [];
  const filtered = filterForCheck(files, checkConfig);
  const findings = [];

  for (const file of filtered) {
    const data = readFile(scanPath, file);
    if (!data) continue;

    for (let i = 0; i < data.lines.length; i++) {
      const line = data.lines[i];
      // Track matched ranges on this line to avoid overlapping matches
      // from specific + generic patterns
      const matchedRanges = [];

      for (const pat of SECRET_PATTERNS) {
        pat.regex.lastIndex = 0;
        let match;

        while ((match = pat.regex.exec(line)) !== null) {
          const fullMatch = match[0];
          const secretValue = match[1] || fullMatch;
          const start = match.index;
          const end = start + fullMatch.length;

          // Skip if this region was already matched by a more specific pattern
          const overlaps = matchedRanges.some(
            (r) => start < r.end && end > r.start
          );
          if (overlaps) continue;

          if (isAllowlisted(fullMatch, file, allowlist)) continue;

          matchedRanges.push({ start, end });
          findings.push({
            file,
            line: i + 1,
            severity,
            message: `Possible ${pat.name} found: ${redact(secretValue)}`,
          });
        }
      }
    }
  }

  return findings;
}

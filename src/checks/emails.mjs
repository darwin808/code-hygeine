import { filterForCheck, readFile, matchGlob } from "../utils/files.mjs";

const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

// Built-in false positive domains
const IGNORED_DOMAINS = [
  "@example.com",
  "@example.org",
  "@example.net",
  "@test.com",
  "@test.org",
  "@localhost",
  "@users.noreply.github.com",
];

// Built-in placeholder emails
const IGNORED_EMAILS = ["user@domain.com", "your@email.com", "email@domain.com"];

function isIgnoredEmail(email) {
  const lower = email.toLowerCase();
  if (IGNORED_EMAILS.includes(lower)) return true;
  return IGNORED_DOMAINS.some((domain) => lower.endsWith(domain));
}

function isAllowlisted(email, filePath, allowlist) {
  for (const entry of allowlist) {
    const pattern = entry.pattern || entry;
    const emailMatch =
      typeof pattern === "string" && matchEmailPattern(email, pattern);
    if (!emailMatch) continue;

    if (entry.files && entry.files.length > 0) {
      if (entry.files.some((g) => matchGlob(filePath, g))) return true;
    } else {
      return true;
    }
  }
  return false;
}

function matchEmailPattern(email, pattern) {
  if (pattern.startsWith("*")) {
    return email.toLowerCase().endsWith(pattern.slice(1).toLowerCase());
  }
  return email.toLowerCase() === pattern.toLowerCase();
}

export function check(files, config, scanPath) {
  const checkConfig = config.checks.emails;
  const severity = checkConfig.severity || "error";
  const allowlist = checkConfig.allowlist || [];
  const filtered = filterForCheck(files, checkConfig);
  const findings = [];

  for (const file of filtered) {
    const data = readFile(scanPath, file);
    if (!data) continue;

    for (let i = 0; i < data.lines.length; i++) {
      const line = data.lines[i];
      let match;
      EMAIL_REGEX.lastIndex = 0;

      while ((match = EMAIL_REGEX.exec(line)) !== null) {
        const email = match[0];
        if (isIgnoredEmail(email)) continue;
        if (isAllowlisted(email, file, allowlist)) continue;

        findings.push({
          file,
          line: i + 1,
          severity,
          message: `Hardcoded email found: ${email}`,
        });
      }
    }
  }

  return findings;
}

import { filterForCheck, readFile, matchGlob } from "../utils/files.mjs";

const NETWORK_PATTERNS = [
  // Private IPs
  {
    name: "Private IP (10.x.x.x)",
    regex: /\b10\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g,
  },
  {
    name: "Private IP (172.16-31.x.x)",
    regex: /\b172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}\b/g,
  },
  {
    name: "Private IP (192.168.x.x)",
    regex: /\b192\.168\.\d{1,3}\.\d{1,3}\b/g,
  },
  // Loopback
  {
    name: "Loopback IP",
    regex: /\b127\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g,
  },
  // 0.0.0.0
  {
    name: "Bind-all IP (0.0.0.0)",
    regex: /\b0\.0\.0\.0\b/g,
  },
  // localhost
  {
    name: "localhost reference",
    regex: /\blocalhost\b/gi,
  },
  // localhost URL with port
  {
    name: "localhost URL",
    regex: /https?:\/\/localhost(:\d+)?/gi,
  },
  // Staging/internal URLs
  {
    name: "Staging URL",
    regex: /https?:\/\/[A-Za-z0-9._-]+\.staging\.[A-Za-z0-9._-]+/gi,
  },
  {
    name: "Dev URL",
    regex: /https?:\/\/[A-Za-z0-9._-]+\.dev\.[A-Za-z0-9._-]+/gi,
  },
  {
    name: "Internal URL",
    regex: /https?:\/\/[A-Za-z0-9._-]+\.internal\.[A-Za-z0-9._-]+/gi,
  },
];

function isAllowlisted(matched, filePath, allowlist) {
  for (const entry of allowlist) {
    const pattern = (entry.pattern || entry).toLowerCase();
    if (!matched.toLowerCase().includes(pattern)) continue;

    if (entry.files && entry.files.length > 0) {
      if (entry.files.some((g) => matchGlob(filePath, g))) return true;
    } else {
      return true;
    }
  }
  return false;
}

export function check(files, config, scanPath) {
  const checkConfig = config.checks.network;
  const severity = checkConfig.severity || "warning";
  const allowlist = checkConfig.allowlist || [];
  const filtered = filterForCheck(files, checkConfig);
  const findings = [];

  // Track findings per line to avoid duplicates (e.g. localhost + localhost URL on same line)
  const seen = new Set();

  for (const file of filtered) {
    const data = readFile(scanPath, file);
    if (!data) continue;

    for (let i = 0; i < data.lines.length; i++) {
      const line = data.lines[i];

      for (const pat of NETWORK_PATTERNS) {
        pat.regex.lastIndex = 0;
        let match;

        while ((match = pat.regex.exec(line)) !== null) {
          const matched = match[0];
          const key = `${file}:${i + 1}:${matched}`;

          // Deduplicate
          if (seen.has(key)) continue;
          seen.add(key);

          if (isAllowlisted(matched, file, allowlist)) continue;

          findings.push({
            file,
            line: i + 1,
            severity,
            message: `${pat.name}: ${matched}`,
          });
        }
      }
    }
  }

  return findings;
}

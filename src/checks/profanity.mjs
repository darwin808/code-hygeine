import { filterForCheck, readFile, matchGlob } from "../utils/files.mjs";
import { loadProfanityWords } from "../utils/config.mjs";

function isAllowlisted(word, filePath, allowlist) {
  for (const entry of allowlist) {
    const pattern = (entry.pattern || entry).toLowerCase();
    if (word.toLowerCase() !== pattern) continue;

    if (entry.files && entry.files.length > 0) {
      if (entry.files.some((g) => matchGlob(filePath, g))) return true;
    } else {
      return true;
    }
  }
  return false;
}

export function check(files, config, scanPath) {
  const checkConfig = config.checks.profanity;
  const severity = checkConfig.severity || "error";
  const allowlist = checkConfig.allowlist || [];
  const filtered = filterForCheck(files, checkConfig);

  // Build word list
  let words = loadProfanityWords();
  const customWords = checkConfig.words || [];
  const mode = checkConfig.mode || "extend";

  if (mode === "override") {
    words = customWords;
  } else {
    words = [...words, ...customWords];
  }

  if (words.length === 0) return [];

  // Build single regex with word boundaries (case-insensitive)
  const escaped = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`\\b(${escaped.join("|")})\\b`, "gi");

  const findings = [];

  for (const file of filtered) {
    const data = readFile(scanPath, file);
    if (!data) continue;

    for (let i = 0; i < data.lines.length; i++) {
      const line = data.lines[i];
      regex.lastIndex = 0;
      let match;

      while ((match = regex.exec(line)) !== null) {
        const word = match[1];
        if (isAllowlisted(word, file, allowlist)) continue;

        findings.push({
          file,
          line: i + 1,
          severity,
          message: `Profanity detected: "${word}"`,
        });
      }
    }
  }

  return findings;
}

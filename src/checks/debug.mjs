import { filterForCheck, readFile, matchGlob } from "../utils/files.mjs";

// Language-specific debug patterns
// Each entry: { regex, extensions (null = all), name }
const DEBUG_PATTERNS = [
  // JS/TS
  {
    regex: /\bconsole\.(log|debug|warn|error|info|trace)\s*\(/g,
    extensions: [".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".jsx", ".tsx"],
    name: "console.log",
  },
  {
    regex: /\bdebugger\b/g,
    extensions: [".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".jsx", ".tsx"],
    name: "debugger statement",
  },
  {
    regex: /\balert\s*\(/g,
    extensions: [".js", ".mjs", ".cjs", ".ts", ".mts", ".cts", ".jsx", ".tsx", ".html"],
    name: "alert()",
  },
  // Rust
  {
    regex: /\bprintln!\s*\(/g,
    extensions: [".rs"],
    name: "println!",
  },
  {
    regex: /\bdbg!\s*\(/g,
    extensions: [".rs"],
    name: "dbg!",
  },
  {
    regex: /\beprintln!\s*\(/g,
    extensions: [".rs"],
    name: "eprintln!",
  },
  // Python
  {
    regex: /\bprint\s*\(/g,
    extensions: [".py"],
    name: "print()",
  },
  {
    regex: /\bpdb\.set_trace\s*\(/g,
    extensions: [".py"],
    name: "pdb.set_trace()",
  },
  {
    regex: /\bbreakpoint\s*\(/g,
    extensions: [".py"],
    name: "breakpoint()",
  },
  // Zig
  {
    regex: /\bstd\.debug\.print/g,
    extensions: [".zig"],
    name: "std.debug.print",
  },
  {
    regex: /\bstd\.log\.(info|warn|err|debug)\b/g,
    extensions: [".zig"],
    name: "std.log",
  },
  // All languages - comment markers
  {
    regex: /\b(TODO|FIXME|HACK|XXX)\b/g,
    extensions: null,
    name: "comment marker",
  },
];

function getExtension(filePath) {
  const dot = filePath.lastIndexOf(".");
  if (dot === -1) return "";
  return filePath.slice(dot).toLowerCase();
}

function isAllowlisted(patternName, filePath, allowlist) {
  for (const entry of allowlist) {
    const pattern = (entry.pattern || entry).toLowerCase();
    if (!patternName.toLowerCase().includes(pattern)) continue;

    if (entry.files && entry.files.length > 0) {
      if (entry.files.some((g) => matchGlob(filePath, g))) return true;
    } else {
      return true;
    }
  }
  return false;
}

export function check(files, config, scanPath) {
  const checkConfig = config.checks.debug;
  const severity = checkConfig.severity || "warning";
  const allowlist = checkConfig.allowlist || [];
  const filtered = filterForCheck(files, checkConfig);
  const findings = [];

  for (const file of filtered) {
    const ext = getExtension(file);
    const data = readFile(scanPath, file);
    if (!data) continue;

    for (let i = 0; i < data.lines.length; i++) {
      const line = data.lines[i];

      for (const pat of DEBUG_PATTERNS) {
        // Check if this pattern applies to this file extension
        if (pat.extensions !== null && !pat.extensions.includes(ext)) continue;

        pat.regex.lastIndex = 0;
        let match;

        while ((match = pat.regex.exec(line)) !== null) {
          const matchedText = match[0];
          if (isAllowlisted(matchedText, file, allowlist)) continue;

          findings.push({
            file,
            line: i + 1,
            severity,
            message: `Debug leftover found: ${pat.name} — "${matchedText.trim()}"`,
          });
        }
      }
    }
  }

  return findings;
}

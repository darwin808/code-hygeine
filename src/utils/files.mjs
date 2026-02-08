import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve, relative } from "node:path";

const MAX_FILE_SIZE = 1_048_576; // 1MB
const BINARY_CHECK_BYTES = 8192;

/**
 * Discover files using `git ls-files` — respects .gitignore automatically.
 * Falls back to a simpler approach if not in a git repo.
 */
export function discoverFiles(scanPath) {
  const cwd = resolve(scanPath);
  try {
    const output = execFileSync(
      "git",
      ["ls-files", "--cached", "--others", "--exclude-standard"],
      { cwd, encoding: "utf-8", timeout: 30_000 }
    );
    return output
      .split("\n")
      .map((f) => f.trim())
      .filter(Boolean);
  } catch {
    // Not a git repo — fall back to find (limited)
    const output = execFileSync(
      "find",
      [
        ".",
        "-type",
        "f",
        "-not",
        "-path",
        "*/node_modules/*",
        "-not",
        "-path",
        "*/.git/*",
        "-not",
        "-path",
        "*/target/*",
      ],
      { cwd, encoding: "utf-8", timeout: 30_000 }
    );
    return output
      .split("\n")
      .map((f) => f.trim().replace(/^\.\//, ""))
      .filter(Boolean);
  }
}

/**
 * Check if a file is binary by looking for null bytes in first 8KB.
 */
function isBinary(filePath) {
  try {
    const fd = readFileSync(filePath, { flag: "r" });
    const slice = fd.subarray(0, BINARY_CHECK_BYTES);
    return slice.includes(0);
  } catch {
    return true; // If we can't read it, skip it
  }
}

/**
 * Check file size.
 */
function isOversized(filePath) {
  try {
    const content = readFileSync(filePath);
    return content.length > MAX_FILE_SIZE;
  } catch {
    return true;
  }
}

/**
 * Match a file path against a glob-like pattern.
 * Supports: *, **, ? and brace-free globs.
 */
export function matchGlob(filePath, pattern) {
  // Convert glob to regex
  let regex = pattern
    .replace(/\./g, "\\.")
    .replace(/\*\*\//g, "(.+/)?")
    .replace(/\*\*/g, ".*")
    .replace(/\*/g, "[^/]*")
    .replace(/\?/g, "[^/]");

  // Anchor the pattern
  regex = "^" + regex + "$";
  return new RegExp(regex).test(filePath);
}

/**
 * Filter files against include/exclude glob arrays.
 */
export function filterByGlobs(files, include = ["**"], exclude = []) {
  return files.filter((file) => {
    const included =
      include.length === 0 || include.some((p) => matchGlob(file, p));
    const excluded = exclude.some((p) => matchGlob(file, p));
    return included && !excluded;
  });
}

/**
 * Get all scannable files: discovered, filtered by config, non-binary, under size limit.
 */
export function getFiles(config) {
  const scanPath = config.scanPath || ".";
  const allFiles = discoverFiles(scanPath);

  // Apply global include/exclude
  const filtered = filterByGlobs(
    allFiles,
    config.include || ["**"],
    config.exclude || []
  );

  // Filter out binary and oversized files
  return filtered.filter((file) => {
    const fullPath = resolve(scanPath, file);
    return !isBinary(fullPath) && !isOversized(fullPath);
  });
}

/**
 * Filter files for a specific check using the check's exclude list.
 */
export function filterForCheck(files, checkConfig) {
  if (!checkConfig.exclude || checkConfig.exclude.length === 0) return files;
  return filterByGlobs(files, ["**"], checkConfig.exclude);
}

/**
 * Read file content. Returns { content, lines } or null if unreadable.
 */
export function readFile(scanPath, filePath) {
  try {
    const fullPath = resolve(scanPath, filePath);
    const content = readFileSync(fullPath, "utf-8");
    const lines = content.split("\n");
    return { content, lines };
  } catch {
    return null;
  }
}

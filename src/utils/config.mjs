import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ACTION_ROOT = resolve(__dirname, "..", "..");

/**
 * Parse YAML string via python3 one-liner (pre-installed on GH runners).
 * Uses execFileSync with args array to avoid shell injection.
 */
function parseYaml(yamlString) {
  if (!yamlString.trim()) return {};
  const result = execFileSync(
    "python3",
    [
      "-c",
      "import yaml,json,sys; print(json.dumps(yaml.safe_load(sys.stdin.read())))",
    ],
    {
      input: yamlString,
      encoding: "utf-8",
      timeout: 10_000,
    }
  );
  return JSON.parse(result.trim());
}

/**
 * Deep merge two config objects. Arrays are concatenated for allowlist/words,
 * otherwise target values override source.
 */
function deepMerge(base, override) {
  const result = { ...base };
  for (const key of Object.keys(override)) {
    const baseVal = base[key];
    const overVal = override[key];

    if (overVal === undefined || overVal === null) continue;

    if (
      Array.isArray(baseVal) &&
      Array.isArray(overVal) &&
      (key === "allowlist" || key === "words")
    ) {
      result[key] = [...baseVal, ...overVal];
    } else if (
      typeof baseVal === "object" &&
      !Array.isArray(baseVal) &&
      typeof overVal === "object" &&
      !Array.isArray(overVal)
    ) {
      result[key] = deepMerge(baseVal, overVal);
    } else {
      result[key] = overVal;
    }
  }
  return result;
}

/**
 * Load and merge default config with optional consumer config.
 * Also applies action input overrides (checks subset, etc.).
 */
export function loadConfig() {
  // Load built-in defaults
  const defaultYaml = readFileSync(
    resolve(ACTION_ROOT, "data", "default-config.yml"),
    "utf-8"
  );
  const defaults = parseYaml(defaultYaml);

  // Load consumer config if it exists
  const configPath = resolve(
    process.env.INPUT_SCAN_PATH || ".",
    process.env.INPUT_CONFIG_PATH || ".codehygiene.yml"
  );

  let consumer = {};
  if (existsSync(configPath)) {
    const consumerYaml = readFileSync(configPath, "utf-8");
    consumer = parseYaml(consumerYaml);
  }

  // Handle profanity mode before merge
  if (consumer.checks?.profanity?.mode === "override") {
    // In override mode, replace defaults entirely for words
    defaults.checks.profanity.words = [];
  }

  const config = deepMerge(defaults, consumer);

  // Apply action input overrides
  const checksInput = (process.env.INPUT_CHECKS || "").trim();
  if (checksInput) {
    const enabled = new Set(checksInput.split(",").map((c) => c.trim()));
    for (const checkName of Object.keys(config.checks)) {
      if (!enabled.has(checkName)) {
        config.checks[checkName].enabled = false;
      }
    }
  }

  config.failOnWarning = process.env.INPUT_FAIL_ON_WARNING === "true";
  config.annotations = process.env.INPUT_ANNOTATIONS !== "false";
  config.scanPath = process.env.INPUT_SCAN_PATH || ".";

  return config;
}

/**
 * Load profanity word list from data/profanity.txt.
 */
export function loadProfanityWords() {
  const filePath = resolve(ACTION_ROOT, "data", "profanity.txt");
  const content = readFileSync(filePath, "utf-8");
  return content
    .split("\n")
    .map((w) => w.trim())
    .filter((w) => w && !w.startsWith("#"));
}

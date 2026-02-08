import { loadConfig } from "./utils/config.mjs";
import { getFiles, filterForCheck } from "./utils/files.mjs";
import {
  formatConsoleOutput,
  writeJobSummary,
  finalizeOutput,
} from "./utils/output.mjs";

// Import all check modules
import { check as checkEmails } from "./checks/emails.mjs";
import { check as checkSecrets } from "./checks/secrets.mjs";
import { check as checkProfanity } from "./checks/profanity.mjs";
import { check as checkDebug } from "./checks/debug.mjs";
import { check as checkNetwork } from "./checks/network.mjs";

const CHECK_RUNNERS = {
  emails: checkEmails,
  secrets: checkSecrets,
  profanity: checkProfanity,
  debug: checkDebug,
  network: checkNetwork,
};

async function main() {
  // 1. Load config
  const config = loadConfig();
  const scanPath = config.scanPath || ".";

  console.log("🔍 Code Hygiene Scanner");
  console.log(`   Scan path: ${scanPath}`);

  // 2. Discover files
  const files = getFiles(config);
  console.log(`   Files to scan: ${files.length}`);

  // 3. Determine which checks to run
  const enabledChecks = Object.entries(config.checks)
    .filter(([, cfg]) => cfg.enabled !== false)
    .map(([name]) => name);

  console.log(`   Checks: ${enabledChecks.join(", ")}\n`);

  // 4. Run each enabled check
  const results = {};

  for (const checkName of enabledChecks) {
    const runner = CHECK_RUNNERS[checkName];
    if (!runner) {
      console.log(`⚠️  Unknown check: ${checkName}, skipping.`);
      continue;
    }

    results[checkName] = runner(files, config, scanPath);
  }

  // 5. Format output
  const totals = formatConsoleOutput(results, config);

  // 6. Write job summary
  writeJobSummary(results, totals);

  // 7. Set outputs and exit
  const exitCode = finalizeOutput(totals, config);
  process.exit(exitCode);
}

main().catch((err) => {
  console.error("❌ Code Hygiene Scanner failed:", err.message);
  process.exit(2);
});

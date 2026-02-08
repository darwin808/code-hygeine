import { appendFileSync, writeFileSync } from "node:fs";

/**
 * Emit a GitHub Actions annotation (::error or ::warning).
 */
function emitAnnotation(severity, file, line, message) {
  const level = severity === "error" ? "error" : "warning";
  console.log(`::${level} file=${file},line=${line}::${message}`);
}

/**
 * Write key=value pairs to GITHUB_OUTPUT.
 */
function setOutput(key, value) {
  const outputFile = process.env.GITHUB_OUTPUT;
  if (outputFile) {
    appendFileSync(outputFile, `${key}=${value}\n`);
  }
}

/**
 * Format findings into grouped console output with annotations.
 */
export function formatConsoleOutput(results, config) {
  let totalFindings = 0;
  let errorsCount = 0;
  let warningsCount = 0;
  const annotationCounts = { error: 0, warning: 0 };
  const MAX_ANNOTATIONS_PER_SEVERITY = 10;

  for (const [checkName, findings] of Object.entries(results)) {
    if (findings.length === 0) continue;

    console.log(`::group::${checkName} (${findings.length} finding${findings.length === 1 ? "" : "s"})`);

    for (const finding of findings) {
      totalFindings++;
      if (finding.severity === "error") {
        errorsCount++;
      } else {
        warningsCount++;
      }

      const location = `${finding.file}:${finding.line}`;
      console.log(`  ${finding.severity.toUpperCase()} ${location} — ${finding.message}`);

      // Emit annotation if enabled and under cap
      if (
        config.annotations &&
        annotationCounts[finding.severity] < MAX_ANNOTATIONS_PER_SEVERITY
      ) {
        emitAnnotation(
          finding.severity,
          finding.file,
          finding.line,
          `[${checkName}] ${finding.message}`
        );
        annotationCounts[finding.severity]++;
      }
    }

    console.log("::endgroup::");
  }

  if (totalFindings === 0) {
    console.log("✅ No code hygiene issues found.");
  } else {
    console.log(
      `\n📊 Total: ${totalFindings} finding(s) — ${errorsCount} error(s), ${warningsCount} warning(s)`
    );
  }

  return { totalFindings, errorsCount, warningsCount };
}

/**
 * Write a markdown job summary to GITHUB_STEP_SUMMARY.
 */
export function writeJobSummary(results, totals) {
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (!summaryFile) return;

  const lines = [];
  lines.push("## 🔍 Code Hygiene Report\n");

  // Summary table
  lines.push("| Check | Findings | Severity |");
  lines.push("|-------|----------|----------|");

  for (const [checkName, findings] of Object.entries(results)) {
    const count = findings.length;
    if (count === 0) {
      lines.push(`| ${checkName} | ✅ 0 | — |`);
    } else {
      const severities = [...new Set(findings.map((f) => f.severity))];
      const icon = severities.includes("error") ? "❌" : "⚠️";
      lines.push(
        `| ${checkName} | ${icon} ${count} | ${severities.join(", ")} |`
      );
    }
  }

  lines.push("");
  lines.push(
    `**Total:** ${totals.totalFindings} finding(s) — ${totals.errorsCount} error(s), ${totals.warningsCount} warning(s)`
  );

  // Collapsible details per check
  for (const [checkName, findings] of Object.entries(results)) {
    if (findings.length === 0) continue;

    lines.push("");
    lines.push(`<details><summary>${checkName} (${findings.length})</summary>\n`);
    lines.push("| File | Line | Message |");
    lines.push("|------|------|---------|");

    for (const finding of findings) {
      const escapedMsg = finding.message.replace(/\|/g, "\\|");
      lines.push(`| ${finding.file} | ${finding.line} | ${escapedMsg} |`);
    }

    lines.push("\n</details>");
  }

  appendFileSync(summaryFile, lines.join("\n") + "\n");
}

/**
 * Set action outputs and determine exit code.
 */
export function finalizeOutput(totals, config) {
  setOutput("total-findings", totals.totalFindings);
  setOutput("errors-count", totals.errorsCount);
  setOutput("warnings-count", totals.warningsCount);
  setOutput("has-errors", totals.errorsCount > 0 ? "true" : "false");

  // Exit with failure if errors found, or warnings + fail-on-warning
  if (totals.errorsCount > 0) {
    return 1;
  }
  if (totals.warningsCount > 0 && config.failOnWarning) {
    return 1;
  }
  return 0;
}

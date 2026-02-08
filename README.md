# code-hygiene

A GitHub Composite Action that scans any codebase for code hygiene issues. Zero config, zero dependencies.

## What it checks

| Check | Default Severity | What it finds |
|-------|-----------------|---------------|
| **emails** | error | Hardcoded email addresses |
| **profanity** | error | Inappropriate language |
| **secrets** | error | API keys, tokens, private keys |
| **debug** | warning | `console.log`, `debugger`, `TODO`, `println!`, `print()`, etc. |
| **network** | warning | Hardcoded private IPs, `localhost`, staging/internal URLs |

## Quick Start

Add this workflow to any repo at `.github/workflows/code-hygiene.yml`:

```yaml
name: Code Hygiene
on: [pull_request]

jobs:
  hygiene:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: darwin808/code-hygeine@main
```

That's it. All 5 checks run with sensible defaults — no config file needed.

## Examples

### Run only specific checks

```yaml
- uses: darwin808/code-hygeine@main
  with:
    checks: "secrets,emails"
```

### Fail on warnings too

```yaml
- uses: darwin808/code-hygeine@main
  with:
    fail-on-warning: "true"
```

### Scan a subdirectory

```yaml
- uses: darwin808/code-hygeine@main
  with:
    scan-path: "src"
```

### Use outputs as a gate in a later step

```yaml
- uses: darwin808/code-hygeine@main
  id: hygiene

- name: Block if errors found
  run: |
    if [ "$HAS_ERRORS" = "true" ]; then
      echo "Code hygiene issues found: $TOTAL total ($ERRORS errors, $WARNINGS warnings)"
      exit 1
    fi
  env:
    HAS_ERRORS: ${{ steps.hygiene.outputs.has-errors }}
    TOTAL: ${{ steps.hygiene.outputs.total-findings }}
    ERRORS: ${{ steps.hygiene.outputs.errors-count }}
    WARNINGS: ${{ steps.hygiene.outputs.warnings-count }}
```

## Inputs

All inputs are optional.

| Input | Default | Description |
|-------|---------|-------------|
| `config-path` | `.codehygiene.yml` | Path to consumer config file |
| `fail-on-warning` | `false` | Whether warnings should also fail the action |
| `checks` | `""` (all) | Comma-separated subset: `emails,profanity,secrets,debug,network` |
| `scan-path` | `.` | Directory to scan |
| `annotations` | `true` | Emit `::error`/`::warning` annotations on PRs |

## Outputs

| Output | Description |
|--------|-------------|
| `total-findings` | Total number of findings across all checks |
| `errors-count` | Number of error-severity findings |
| `warnings-count` | Number of warning-severity findings |
| `has-errors` | `true` if any error-severity findings were found |

## Configuration

Optionally add `.codehygiene.yml` to your repo root for customization.

```yaml
# Global file filtering
include: ["src/**", "lib/**"]
exclude: ["**/*.test.*", "**/fixtures/**"]

checks:
  emails:
    enabled: true
    severity: error
    allowlist:
      - pattern: "noreply@github.com"
      - pattern: "*@example.com"
        files: ["docs/**"]
    exclude: ["package.json", "*.lock"]

  profanity:
    enabled: true
    severity: error
    mode: extend        # extend | override
    words: ["custombadword"]
    allowlist:
      - pattern: "scunthorpe"

  secrets:
    enabled: true
    severity: error
    allowlist:
      - pattern: "sk_test_.*"
        files: ["docs/**"]
    exclude: [".env.example"]

  debug:
    enabled: true
    severity: warning
    allowlist:
      - pattern: "console.log"
        files: ["scripts/**"]

  network:
    enabled: true
    severity: warning
    allowlist:
      - pattern: "localhost"
        files: ["**/*.test.*", "docker-compose*.yml"]
```

### Allowlist entries

Each allowlist entry supports:
- `pattern` — string or regex pattern to match against the finding
- `files` — (optional) glob patterns restricting the allowlist to specific files only

### Profanity modes

- **extend** (default) — adds your custom words on top of the built-in ~55 word list
- **override** — replaces the built-in list entirely with your custom words

## What gets detected

### Emails
Regex-based email detection with built-in false-positive filtering for `@example.com`, `@test.com`, `user@domain.com`, and `@users.noreply.github.com`. Auto-excludes `package.json`, lock files, `LICENSE`, and `.mailmap`.

### Secrets
Detects AWS keys (`AKIA...`), GitHub tokens (`ghp_`, `gho_`, `github_pat_`), Stripe keys, Slack tokens (`xox[bprs]-`), JWTs, private key headers, generic `api_key`/`password`/`secret` assignments, and Bearer tokens. Secrets are partially redacted in output (first 4 + last 4 chars). Auto-excludes `.env.example` and lock files.

### Profanity
Whole-word boundary matching (case-insensitive) to avoid the Scunthorpe problem. Ships with a default list of ~55 clearly inappropriate words. Extend or override via config.

### Debug leftovers
Language-aware detection — Rust patterns only match `.rs` files, Python patterns only `.py`, etc.

| Language | Patterns |
|----------|----------|
| JS/TS | `console.log/debug/warn/error`, `debugger`, `alert()` |
| Rust | `println!`, `dbg!`, `eprintln!` |
| Python | `print()`, `pdb.set_trace()`, `breakpoint()` |
| Zig | `std.debug.print`, `std.log.*` |
| All | `TODO`, `FIXME`, `HACK`, `XXX` |

### Network
Flags private IPs only (`10.x`, `172.16-31.x`, `192.168.x`, `127.x`, `0.0.0.0`) — public IPs are not flagged. Also detects `localhost` references, `http://localhost:PORT` URLs, and staging/internal URLs (`*.staging.*`, `*.dev.*`, `*.internal.*`). Auto-excludes `docker-compose*.yml`, `Dockerfile`, and `.env.example`.

## How it works

1. Discovers files via `git ls-files` (respects `.gitignore` — skips `node_modules/`, `target/`, etc.)
2. Skips binary files (null byte detection) and files over 1MB
3. Applies global and per-check include/exclude filters
4. Runs enabled checks with regex pattern matching
5. Outputs findings as:
   - **Console** — grouped by check with `::group::`/`::endgroup::`
   - **PR annotations** — `::error` and `::warning` on the PR diff (capped at 10 per severity)
   - **Job summary** — markdown table with collapsible details per check
6. Exits with code 1 if errors found (or warnings when `fail-on-warning` is enabled)

## Requirements

- Runs on any GitHub Actions runner (Ubuntu, macOS, Windows)
- Needs `node` (pre-installed on all runners)
- Needs `python3` for YAML config parsing (pre-installed on all runners)
- No `npm install` step required — zero dependencies

## License

MIT

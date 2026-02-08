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

```yaml
name: Code Hygiene
on: [pull_request]

jobs:
  hygiene:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: owner/code-hygiene@v1
```

That's it. Drop it in and it works with sensible defaults.

## Inputs

| Input | Default | Description |
|-------|---------|-------------|
| `config-path` | `.codehygiene.yml` | Path to config file |
| `fail-on-warning` | `false` | Whether warnings fail the check |
| `checks` | `""` (all) | Comma-separated subset: `emails,profanity,secrets,debug,network` |
| `scan-path` | `.` | Directory to scan |
| `annotations` | `true` | Emit `::error`/`::warning` annotations on PRs |

## Outputs

| Output | Description |
|--------|-------------|
| `total-findings` | Total number of findings |
| `errors-count` | Number of error-severity findings |
| `warnings-count` | Number of warning-severity findings |
| `has-errors` | `true` if any errors were found |

## Configuration

Create `.codehygiene.yml` in your repo root to customize. Entirely optional.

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
- `files` — (optional) glob patterns to restrict the allowlist to specific files

### Profanity modes

- **extend** (default) — adds your custom words to the built-in list
- **override** — replaces the built-in list entirely with your words

## Language Support

Debug leftover detection is language-aware:

| Language | Patterns |
|----------|----------|
| JS/TS | `console.log/debug/warn/error`, `debugger`, `alert()` |
| Rust | `println!`, `dbg!`, `eprintln!` |
| Python | `print()`, `pdb.set_trace()`, `breakpoint()` |
| Zig | `std.debug.print`, `std.log.*` |
| All | `TODO`, `FIXME`, `HACK`, `XXX` |

## How it works

1. Discovers files via `git ls-files` (respects `.gitignore`)
2. Skips binary files and files over 1MB
3. Applies global and per-check include/exclude filters
4. Runs enabled checks with regex pattern matching
5. Outputs findings as PR annotations, job summary table, and console groups
6. Exits with code 1 if errors found (or warnings + `fail-on-warning`)

## Run only specific checks

```yaml
- uses: owner/code-hygiene@v1
  with:
    checks: "secrets,emails"
```

## Use as a gate

```yaml
- uses: owner/code-hygiene@v1
  id: hygiene
- run: |
    if [ "$HAS_ERRORS" = "true" ]; then
      echo "Code hygiene issues found"
      exit 1
    fi
  env:
    HAS_ERRORS: ${{ steps.hygiene.outputs.has-errors }}
```

## License

MIT

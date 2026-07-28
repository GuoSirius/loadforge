# loadforge

**Pre-launch load & stress self-test toolkit** for your own websites and APIs.

Point it at infrastructure you own or are authorized to test, crank up parallel
full-load traffic with realistic browser signatures, and find out whether your
service holds up before real users do.

> ⚠️ **Ethical use only.** `loadforge` is built for testing **your own**
> infrastructure. Do not aim it at third-party sites. Running against a public
> host is blocked unless you explicitly pass `--i-own-this-target` to confirm
> ownership/authorization. The tool provides **no** IP spoofing, botnet, or
> amplification features — by design.

## Features

- **Node ≥ 24**, zero runtime dependencies (native `fetch` + `child_process`).
- **Parallel full-load engine** — one process per CPU core, each driving many
  concurrent requests. Use `--max` to saturate the machine.
- **Realistic browser fingerprinting** — rotating User-Agents, `sec-ch-ua`,
  `sec-fetch-*`, `accept-language`, etc., so traffic looks like genuine users
  (great for validating your own anti-bot / rate-limit defenses).
- **Real-browser mode** (`--browser`) — optional headless Chromium via
  Playwright for the most authentic request shape.
- **Configurable attack profile** — concurrency, total RPS, duration, ramp-up,
  HTTP method, payload, custom headers.
- **Single executable** — build a cross-platform binary via Node's official
  Single Executable Applications (SEA) feature; also published to npm.
- **Live + summarized metrics** — RPS, 2xx/3xx, 4xx, 5xx, timeouts, and latency
  p50/p95/p99 (console, JSON, or CSV).

## Install

```bash
npm install -g loadforge
# or run directly
npx loadforge -t http://localhost:8080 -d 30s
```

For real-browser mode:

```bash
npm i playwright && npx playwright install chromium
```

## Build from source

Requires Node ≥ 24.

```bash
npm ci
npm run build          # -> dist/cli.bundle.js + dist/loadforge-<os>-<arch>
./dist/loadforge-linux-x64 --help
```

## Usage

```bash
# self-test your local service with the "normal" preset
loadforge -t http://localhost:8080 -d 30s --profile normal

# full-load stress test across all CPU cores
loadforge -t http://localhost:3000 --max --profile extreme

# controlled ramp-up against staging (public host needs confirmation)
loadforge -t https://staging.mysite.com -d 2m -c 200 -r 5000 --ramp-up 15 --i-own-this-target

# real headless-browser traffic
loadforge -t http://localhost:8080 --browser -c 8 -d 1m

# API load test with POST + report
loadforge -t http://localhost:8080/api -m POST --payload '{"x":1}' --json -d 30s --report json
```

### Parameters

| Flag | Default | Description |
|---|---|---|
| `-t, --target` | — | **Required.** Target URL |
| `-w, --workers` | CPU count | Parallel processes |
| `--max` | false | Use all CPU cores |
| `-c, --concurrency` | profile | Concurrent in-flight requests per worker |
| `-r, --rate` | profile | Target RPS total (`0` = unlimited / full load) |
| `-d, --duration` | profile | `30s`, `5m`, `1h` |
| `--ramp-up` | profile | Scale load up over N seconds |
| `--profile` | normal | `light` \| `normal` \| `stress` \| `extreme` |
| `-m, --method` | GET | HTTP method |
| `--payload` | — | Request body |
| `--headers` | — | `Key: Value`, repeatable |
| `--json` | false | JSON `Accept` header (APIs) |
| `--browser` | false | Real headless Chromium (Playwright) |
| `--report` | — | `json` \| `csv` report file |
| `--i-own-this-target` | false | Confirm ownership for public hosts |
| `--dry-run` | false | Print resolved config, send no traffic |
| `-h, --help` | — | Help |

## Publish (maintainers)

Tagging a release triggers the GitHub workflow: cross-platform binaries are
built and attached to the GitHub release, and the package is published to npm.

```bash
npm version patch
git push && git push --tags
```

Requires `NPM_TOKEN` and `GITHUB_TOKEN` secrets in the repo.

## License

MIT

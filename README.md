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
- **Dual package (ESM + CJS)** — import it from modern ESM projects or legacy
  CommonJS projects alike (see below).
- **One-click release** — `npm run release` drives code review → commit →
  interactive version pick → tag → changelog → push to both remotes → npm
  publish, with live progress.
- **Automated changelog & code review** — every push regenerates the changelog
  and runs the review gate in CI; every release shows its changes on GitHub.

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

### Use as a library (ESM or CJS)

```js
// ESM
import { buildHeaders, PROFILES, requiresOwnTargetConfirmation } from 'loadforge';

// CommonJS
const { buildHeaders, PROFILES, requiresOwnTargetConfirmation } = require('loadforge');

const headers = buildHeaders({ 'X-Tenant': 'self-test' });
console.log(PROFILES.extreme);
```

## Build from source

Requires Node ≥ 24.

```bash
npm ci
npm run build           # -> dist/cli.bundle.cjs + dist/loadforge-<os>-<arch> (SEA exe)
./dist/loadforge-linux-x64 --help
```

Library-only bundles (no executable) can be built separately:

```bash
npm run build:lib       # -> dist/index.mjs + dist/index.cjs
npm run build:cli       # -> dist/cli.bundle.cjs (CLI entry for the npm package)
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

## One-click release (`npm run release`)

The maintainer runs this locally. It walks through every release step and shows
live progress, aborting on any failure:

```
[1/6] Code review (abort on failure)............ runs `scripts/review.js`
[2/6] Checking working tree...................... if dirty, prompts for a commit message
[3/6] Selecting version.......................... interactive ↑/↓ (default patch),
                                                     shows current → target
[4/6] Generating changelog....................... updates CHANGELOG.md
[5/6] Tagging vX.Y.Z............................. git tag -a vX.Y.Z
[6/6] Push & publish............................. push origin(gitee) + github, then npm publish
```

Flags (for CI / automation / dry runs):

```bash
npm run release -- --dry-run           # show the full plan, run nothing destructive
npm run release -- --bump minor        # skip the interactive selector
npm run release -- --yes               # accept the default (patch) without prompting
```

Interactive selector example:

```
Select release version  (↑/↓ move · Enter confirm · Ctrl+C cancel)
  current: 0.1.0
> patch         →  0.1.1
  minor         →  0.2.0
  major         →  1.0.0
  prerelease    →  0.1.1-pre.0
```

## Repository remotes

This project is mirrored to two providers:

```bash
origin   ->  https://gitee.com/siriussupreme/loadforge.git   (gitee)
github   ->  https://github.com/GuoSirius/loadforge.git      (github)
```

`npm run release` pushes the tag and code to **both** remotes, so the GitHub
Actions release workflow (cross-platform binaries + npm publish) and the gitee
mirror stay in sync.

## CI & Release automation

- **CI** (`ci.yml`) — on every push to `main`, runs the automated code review
  (static checks + test suite) and regenerates `CHANGELOG.md`, committing it
  back with `[skip ci]`.
- **Release** (`release.yml`) — on a `v*` tag, builds the SEA executables for
  Linux x64/arm64, macOS arm64 and Windows x64, attaches them to the GitHub
  release (with this release's changelog as the notes), and publishes the
  package to npm. Requires `NPM_TOKEN` and `GITHUB_TOKEN` secrets.

## License

MIT

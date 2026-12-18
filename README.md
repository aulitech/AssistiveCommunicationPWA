# Peri

Assistive communication for people who cannot speak, and cannot use their hands. The whole app is driven by **pointing and dwell**: a head tracker, an eye tracker or a mouse rests on something, and after a moment it fires. Nothing here needs a click, a drag or a keyboard, because the people it is for have none of those.

Live at **[peri.auli.tech](https://peri.auli.tech)**. It installs to a home screen, works offline, and needs no account.

## What it does

- **A board of about 2,500 phrases**, in categories, ordered by what gets used. One dwell speaks a phrase, or collects it into a message.
- **An emergency bar** that never waits on a network, so "Help me!" is always one dwell and no round trip.
- **Phrases with a choice in them** — `Please turn {control} the lights` — including word lists of your own, for the names and contacts no phrase table can ship.
- **Listening.** A microphone takes the question somebody just asked out loud, and up to twenty answers land on the board as cells to choose between. **A suggestion is never spoken by itself**: the chosen one goes into the message box and is said only on the dwell that says anything else.
- **Better voices** through a linked ElevenLabs account, **another language** through Google Cloud Translation, and a keyboard Peri draws itself, because on iOS a gaze user cannot raise the system one.
- **Two devices, one board**, synchronized through a server that stores ciphertext it cannot read.
- **Backups and spreadsheets**, so somebody setting a board up for another person can write two hundred phrases in an afternoon rather than a week of dwelling.

Everything is stored on the device, **per account**: two people signing in on one tablet get boards neither can open. What leaves the device is five things, each of them switched on by somebody, and each written down in the [privacy policy](https://peri.auli.tech/privacy).

## How it is built

React 19, Vite, Tailwind CSS v4 and TypeScript, built to static files. There are **three** small pieces of server: `netlify/functions/sync.ts`, a locked box with a number on it, which stores and returns an encrypted blob and can read none of it; `netlify/functions/google-token.ts`, which holds Google's client secret to exchange and renew the token for the calendar and contacts suggested answers use, and stores nothing; and `netlify/functions/helper.ts`, which introduces a remote helper to the person they are helping and forgets both within a quarter of an hour, swept by `netlify/functions/helper-sweep.ts`. The help itself — sound, video, the screen, control — goes browser to browser. Everything else — the phrases, the speech, the audio cache, the encryption — happens in the browser.

`src/` is layered, and the layering is enforced by a test. **[AGENTS.md](AGENTS.md) is the map**: what each file owns, and why the awkward parts are the way they are. **[CONTRIBUTING.md](CONTRIBUTING.md)** covers getting set up and the conventions a change has to meet.

## GitHub and Netlify do different jobs

They are easy to confuse, because both run on every push and both report a check on the pull request. The division is:

| | GitHub Actions | Netlify |
|---|---|---|
| **Decides** | whether a change may merge | nothing |
| **Runs** | `pnpm check` — format, types, lint, ~1,900 tests — and `pnpm e2e`, the browser tests | `pnpm build` |
| **On a pull request** | the checks `check`, `version label` and `browser` | a deploy preview, in about 20 seconds |
| **On `preview`** | `check` and `browser` | a branch deploy of what is next, which is **not** published |
| **On `main`** | the same checks | a production build, which is **not** published until `pnpm promote` |
| **Also** | the Publish workflow, by hand | hosting, the CDN, the redirects, and `/api/sync` and `/api/helper` with Netlify Blobs behind them |

Netlify ran `pnpm check && pnpm build` as its build command until September 2026, which made every preview eight to ten minutes long and left the test suite as the only thing standing between a change and the people using it. It builds now, and nothing else.

**Two branches.** **`preview` is where development lands** — the default branch: every pull request is based on it and merges into it — and **`main` is what people are using**, moved only when a release is published. **`preview` is protected by a ruleset**: `check` and `version label`, a pull request, rebase merges only, no force pushes, no deletion, and no bypass for anybody — including the person who owns the repository. A workflow cannot push to it either, which is why the version commit is made on the branch. **`main` has the same ruleset with one way past it**, a repository admin, which is what `pnpm promote` uses to fast-forward it to `preview`.

**`browser` is the browser tests** — the production build in Chromium, for what the jsdom suite cannot see: where things are, what a real browser does to a text box. `pnpm e2e` runs them locally, after `pnpm exec playwright install chromium` once. It is not required by the ruleset yet; it reports, and a red one uploads its traces.

### From a change to the people using it

1. **Open a pull request** against `preview` — the default — labelled `major`, `minor` or `patch`. The `version label` check fails without exactly one. It is the one thing about a change that the diff cannot tell you.
2. **`pnpm release`** on the branch, as the last commit before merging: it reads that label, bumps `package.json`, writes the release notes Menu → Release notes shows from every commit since the last version, and commits `Version 1.3.4`.
3. **`gh pr merge --auto --rebase`.** GitHub merges into `preview` when the checks pass; nobody watches them.
4. **Publishing is a separate decision, and stays one: `pnpm promote`.** Auto-publishing is off. It refuses a `preview` that does not end in a release, or whose `check` or `browser` did not pass; fast-forwards `main` to it with your own admin rights, so the two are the same commits; and runs the Publish workflow, which waits for Netlify's build of that exact commit, publishes that one build, and then asks the live site what version it is serving. `gh workflow run publish` — or the Actions tab — publishes `main` again on its own.

People speak through this app. A release reaches them when somebody decides it should, not because a merge happened.

## Where the secrets are, and which ones are not secret

Four homes, and the differences between them matter more than the list.

**1. A GitHub Actions secret — one, and only one workflow reads it.**

| Secret | Used by | For |
|---|---|---|
| `NETLIFY_AUTH_TOKEN` | `.github/workflows/publish.yml` | Publishing a built deploy through the Netlify API |

Set it with `gh secret set NETLIFY_AUTH_TOKEN` (which prompts, so the token stays out of your shell history) or through **Settings → Secrets and variables → Actions**. Workflow tokens default to read-only here, and every workflow asks for what it needs and no more.

**2. Netlify environment variables — public by the time they reach a browser.**

Vite inlines anything named `VITE_*` into the bundle. These are not hidden and are not meant to be; they must be set under **Site configuration → Environment variables**, or a deploy goes out without them.

| Variable | Effect if unset | Why it is safe in public |
|---|---|---|
| `VITE_GOOGLE_CLIENT_ID` | that sign-in button is not offered | OAuth client IDs are public by specification |
| `VITE_APPLE_CLIENT_ID` | as above | as above |
| `VITE_FACEBOOK_APP_ID` | as above | as above |
| `VITE_GOOGLE_TRANSLATE_KEY` | translation is off; shipped translations still speak | **safe by restriction, not by secrecy** — HTTP referrer restricted to this site, and restricted to the Cloud Translation API alone, so a lifted key costs quota rather than anybody's words |

Locally the same variables go in `.env.local`, which is gitignored — see [.env.example](.env.example) and [docs/oauth-setup.md](docs/oauth-setup.md).

**One is a secret, and is not a `VITE_` name: `GOOGLE_CLIENT_SECRET`**, set in Netlify with the Functions scope and in `.env.local` for the development server. `netlify/functions/google-token.ts` holds it to turn Google's sign-in code into tokens and to renew them, so suggested answers can use the calendar and contacts somebody said yes to; it stores nothing. Unset, Google sign-in says it is not set up on this server.

**Two more are secrets for the same reason: `CLOUDFLARE_TURN_KEY_ID` and `CLOUDFLARE_TURN_KEY_API_TOKEN`**, a Cloudflare Realtime TURN key, set in Netlify with the Functions scope and optionally in `.env.local`. `netlify/functions/helper.ts` uses them to mint a few hours' relay credentials for each remote-help invitation, so two browsers that cannot reach each other directly still connect; the relay carries packets it cannot read. Unset, remote help connects directly or not at all — which on most home networks is fine and on some is not.

**3. On the command line, never committed.** `GOOGLE_TRANSLATE_KEY` — an *unrestricted* key, for `pnpm translate`, which runs in Node and so sends no referrer for a restriction to check. It is a build tool that writes the shipped translation tables; it never goes to Netlify. See [docs/translation-setup.md](docs/translation-setup.md).

**4. The user's own, on the user's own device.** Peri holds four things that belong to the person using it, and holds them per account:

- their **ElevenLabs key**, if they linked one,
- their **Anthropic key**, if they set one up for suggested answers,
- their **Synchronize passphrase**,
- **Google's refresh token for their calendar and contacts**, if they signed in with Google and said yes to them.

The passphrase **never leaves the device**: it derives both the key a board is sealed with and the address it is stored under, so the server is handed a number it cannot work backwards from. Neither key is ever written into a backup file, because a backup is a file people hand to each other. Both keys do travel inside an encrypted snapshot between that person's own devices, which is what makes a voice they paid for work on their phone as well as their tablet.

The calendar and contacts token **never leaves the device but to be renewed**: each device that signs in is given its own, so it is in no backup and no snapshot, and it reaches the server only on its way to Google for a fresh hour of access, kept nowhere.

Nothing in this repository can read any of the four, and neither can we.

## Reading on

| | |
|---|---|
| [AGENTS.md](AGENTS.md) | The map of the codebase, and the reasoning behind the parts that look odd |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Getting set up, and what a change has to meet |
| [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) | |
| [docs/oauth-setup.md](docs/oauth-setup.md) | Getting sign-in credentials from each provider |
| [docs/translation-setup.md](docs/translation-setup.md) | The two translation keys, and why there are two |
| [LICENSE](LICENSE) | MIT |

Published by Autonomous Living Technologies, Inc.

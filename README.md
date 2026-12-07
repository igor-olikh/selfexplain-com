# SelfExplain

**You explain. The AI catches the holes.** A web app for learning with the Feynman technique.

Live: **https://selfexplain.com**

Most AI study tools explain things to you. Reading a good explanation feels like learning, but it isn't. SelfExplain flips the roles: **you are the teacher, the AI is the student.** It never writes the explanation for you. It asks questions, points at the places where your explanation breaks, and grades you honestly.

The name comes from *self-explanation*, the term learning science uses for the same thing Feynman did: explain an idea in plain words, and if you can't, you don't understand it yet.

## How it works

Paste a text, upload a `.pptx`, or (optionally) give a YouTube / TikTok link with captions. Then walk seven stations, F-E-Y-N-M-A-N:

| | Station | What you do | Why it works |
| --- | --- | --- | --- |
| F | Focus | Pick one idea, not a whole chapter | In a big chunk, gaps hide |
| E | From memory | Write it down with the source closed | Retrieval beats rereading |
| Y | Young mind | Answer a curious 12-year-old: three questions from three angles | One gap shouldn't be counted three times |
| N | Note the holes | See where you stumbled: jargon, missing "why", circular talk | Jargon ≠ understanding |
| M | Material | Reread only the parts of the source that cover your holes | Targeted, not start-over |
| A | Analogy | Invent your own image; the AI shows where it breaks | A borrowed analogy doesn't count |
| N | Nail it | Rewrite without the source, then three test questions | Testing locks it in |

Feynman never published "seven letters". The classic method has four steps; here they are split into seven so the hard parts can't be skipped.

Finished explanations go to a **notebook**: score, holes, your final text, a link back to the source, two-level stars, and a 21-day return for starred pages. The notebook can be exported to Markdown.

## The one rule

If the AI writes the explanation for you, you learned nothing. So the prompts forbid it: the model only probes, flags holes, quotes short passages from *your* source, stress-tests your analogy, and grades.

## Features

- UI in English, Ukrainian and Russian
- Bring your own [OpenRouter](https://openrouter.ai/keys) key, or set one on the server
- Model is selectable in settings (default `deepseek/deepseek-v4.1-flash`; any OpenRouter model id can be pasted)
- Optional Google / Apple sign-in to sync the notebook and an unfinished run across browsers
- Works without an account: everything stays in the browser's local storage

## Stack

- Frontend: React 19 + TypeScript, Vite
- API: plain ES modules in [`api/`](api), served two ways:
  - locally by an Express server ([`server.mjs`](server.mjs))
  - in production by Cloudflare Pages Functions ([`functions/api/[[path]].js`](functions/api/%5B%5Bpath%5D%5D.js))
- Storage: Cloudflare D1 ([`schema.sql`](schema.sql)) for users, sessions, notebook pages, runs, preferences and a caption cache
- LLM: OpenRouter chat completions

## Run locally

Requires Node.js 20+.

```bash
npm install
cp .env.example .env   # optional, see below
npm run dev
```

Open http://localhost:5173 (the API runs on port 3001).

You need an OpenRouter key. Either paste it in the app ("Key" button) or put `OPENROUTER_API_KEY` in `.env`. Sign-in buttons stay hidden until the Google / Apple variables in `.env` are filled. See [`.env.example`](.env.example) for all variables.

## End-to-end check

```bash
npm run walk
```

Runs the full seven-station loop on the built-in English demo text against the real model. Needs `OPENROUTER_API_KEY` in `.env`. If the run doesn't reach the final grade, don't deploy.

## Deploy (Cloudflare Pages)

```bash
npm run deploy
```

Builds to `dist/` and deploys with Wrangler to the `selfexplain` Pages project. The D1 binding and `APP_URL` are in [`wrangler.toml`](wrangler.toml); apply [`schema.sql`](schema.sql) to the database once. Secrets (`OPENROUTER_API_KEY`, Google / Apple credentials) go to the Pages project settings, not to the repo.

## More

- What changed: [CHANGELOG.md](CHANGELOG.md)
- What's next: [TODO.md](TODO.md)
- About the method: https://selfexplain.com/about, studies behind it: https://selfexplain.com/why

## License

MIT, see [LICENSE](LICENSE).

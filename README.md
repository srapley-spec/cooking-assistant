# cooking-assistant

A recipe app for iPhone, iPad and Apple HomeView: collect recipes from any source, plan a meal as one timeline, cook with timers and live probe temperatures, and feed what was learned into next time.

Status: being built. To run the checks: Node as in `.nvmrc`, `npm ci`, `npm run check:changed`.

Start at [docs/README.md](docs/README.md), which lists every document. To build, read [CLAUDE.md](CLAUDE.md), then [docs/spec.md](docs/spec.md), then [docs/stories/pipeline.md](docs/stories/pipeline.md) and [docs/stories/slice-1.md](docs/stories/slice-1.md).

It is a static site with all the screens, a Cloudflare Worker, and a thin Swift app for iPhone and iPad that frames the site.

Not in this repo: plans and people's preferences, which stay private, and the makes and models of the kitchen equipment. What the kitchen has and how it cooks is in `packages/worker/config/home-kitchen.json`.

# Story: the whole app in one page

Not in [the build](slice-1.md): added so that Sam and Laura can use every screen on a phone or iPad before there is a server to deploy to. Status: built, not reviewed.

## Done when

- `npm run build:preview` writes one HTML file, `packages/preview/dist/index.html`, that asks for nothing from any network.
- Every screen in it is the site's own, and every answer comes from the Worker's own code running inside the page. Neither has a second version written for this.
- It opens signed in, with invented recipes and people, a meal cooked yesterday, one planned, a draft to check and a planned meal being cooked now, whose oven and probes report. Every stage of each can be opened from every other.
- Back goes to the screen before.
- It says on Home that it is a preview and that changes are forgotten.

## How it works

- `server/` stands in for what Cloudflare provides: a database (SQLite, in the page), the live cook's storage, alarm and connections. Saving a recipe goes to the made-up GitHub the Worker's own tests use.
- `page/` stands in for what a browser provides on a real site: an address for each screen, storage, and the live connection. It fills the household by sending the requests the screens send.
- `build/` puts the result in one file.
- The site gets its address, storage, requests and platform from `Services`, so nothing in it knows which of the two it is running in.

## Not in this story

- The voice connector, notifications, Reminders and speech from a locked phone. They need a real server or the native app.
- Recipe pages without a script: here a recipe page is drawn by the script, from the same component.
- Keeping changes. A reload starts again.

## Not proven

Whether it opens on a real iPhone, iPad or HomeView, and in Safari.

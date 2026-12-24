# Orbit Lanes

A small browser game about running freight in one corner of a slowly turning galaxy. You draw routes between worlds; the freighters fly them on their own. The aim is to keep every world's orders filled as the network grows.

There are two ways to play. **Today's galaxy** is the same for everyone on a given day (it changes at midnight UTC) and has its own leaderboard. **Random galaxy** deals a new one every run.

The built game is one HTML file with no dependencies beyond a Google Fonts stylesheet. Graphics are drawn on a canvas and all sound is synthesised in the browser.

## Play

Build the page, then open `dist/index.html` in a browser. This needs [Node](https://nodejs.org) but no `npm install`.

```bash
npm run build
```

## Put it online with Vercel

`vercel.json` tells Vercel to run `node build.js` and serve `dist/`. The files in `api/` are serverless functions.

1. At [vercel.com/new](https://vercel.com/new), import this repository. Leave the build settings as they are, then deploy.
2. For the leaderboard, open the project's **Storage** tab, create an **Upstash for Redis** database (the free plan is enough) and connect it to the project, with the **Production** environment ticked.
3. Redeploy (**Deployments**, the newest one's menu, **Redeploy**). The database's variables only reach deployments made after it was connected, so this step is not optional.

Every push to `main` redeploys. Until steps 2 and 3 are done the game works and the end screen says the leaderboard is not set up.

To check, open `/api/scores?debug=1` on the site. `configured` should be `true`. If it is not, `help` says what is missing and `relatedVariableNames` lists the storage variables the deployment can see (names only, never values). The leaderboard needs the pair ending in `REST_API_URL` and `REST_API_TOKEN` that Upstash for Redis provides; a Vercel access token, a Postgres or Blob store, or a plain `REDIS_URL` will not do.

## Menus and saving

Esc or the ☰ button pauses the run and opens the menu: settings (music and effects volume, fullscreen), how to play, restart, and save and quit. Every screen can be worked with the arrow keys, Enter and Esc.

- There is one saved run, kept in the browser's local storage. It is written every five seconds of game time, when the menu opens and when the page is left. **Continue** on the title resumes it, paused.
- **A save never leads back to an earlier moment.** Each save replaces the last, a collapsed run's save is deleted, and the random streams are saved too, so reloading cannot undo a mistake or deal different luck. If the run is opened in a second window, the first one lets go of it. Starting the day's galaxy again from the beginning is still allowed.
- A daily run can be finished later. Its own board takes it until the end of the next day (UTC); after that it counts on the all-time board only.
- The whole of `G` is saved, so new state is included if it is plain data in `G` with a default in `newGame`. See the top of `src/js/save.js`.
- On a page with `window.desktop` (the desktop app), fullscreen and a Quit button use `desktop.setFullscreen(on)`, `desktop.onFullscreen(callback)` and `desktop.quit()`.

## Leaderboard

After a run collapses, the player can enter a name and post the run. On the hosted site this uses the scores API below; opened as a Claude artifact it uses the artifact's own database; opened from disk it is hidden. A board ranks runs by units delivered and shows the top ten, with the top five on the start screen.

There is a board for each day's galaxy and one for all time. A run of today's galaxy goes on both and is ranked on today's; a run of a random galaxy goes on the all-time board only. The start screen shows today's board once anyone is on it.

- `api/scores.js` stores scores in a Redis sorted set through the Upstash REST API. It reads `KV_REST_API_URL` and `KV_REST_API_TOKEN`, or any pair of variables ending in `REST_API_URL` / `REST_URL` and `REST_API_TOKEN` / `REST_TOKEN`, so a custom prefix chosen when connecting the database works too.
- `GET /api/scores?day=YYYY-MM-DD` answers `{ top, day, daily }`: the all-time board and that day's (today's if no day is given). A day's board is kept for 30 days. A posted run may name the server's day or the day either side of it, since the player's clock decides which galaxy they were dealt.
- If the board says it is not set up, open `/api/scores?debug=1` on the site (see above).
- Names are cut to 16 characters and stripped of angle brackets and control characters. There is no profanity filter.
- One address can post six scores a minute. The board keeps the best 500 runs.
- Scores are reported by the player's browser. The API rejects impossible ones, but a determined person can still post a fake score.

## How it works

- **Everything is counted in units you can see.** A world's level (1 to 3) is how many units of its good it makes: it is drawn that size, with that many shapes on it. Each shape in a world's BUYS tag is one unit it wants. One unit made covers one unit wanted, so supply and demand can be balanced by counting shapes.
- **The network keeps two units spare.** A world joins at level 1 and arrives buying one unit of something the network has spare. Midway between arrivals an existing world grows a level: it makes one more unit and wants one more. Nothing a world already buys is ever taken away.
- **Sometimes demand runs ahead.** A growing world may want the good the next newcomer will sell before that world has joined, leaving that good one unit short until it arrives. The message says so, and the map shows what the next world sells.
- **Production is just in time.** A world only releases a unit when an order it can reach by its own routes is waiting, so stock builds up only where deliveries fall behind. A world with nothing it can reach still keeps up to three units on show while orders for its good wait somewhere, so an untapped seller is visible.
- **Select a route to check its balance.** Each good shows estimated sustainable supply at its buyers, their current demand, and units this line moved during the last 60 game seconds (deliveries and depot handoffs). Shared suppliers, depot chains, surges and crunches feed into the estimate. The fleet reading uses recent trips, idle time and freight waiting for pickup to flag a likely spare ship or the need for another.
- **Freighters** compare expected credits per game minute in either direction, including possible return trips. They plan around cargo already aboard, open orders, and stock waiting at later stops. A load due at the next stop frees its slot there. A longer haul can leave room for several shorter deliveries. Only loading a real unit reserves an order.
- **Depots** let one route leave goods for another route to carry on. A world also fills its own orders straight from its depot. If a freighter already booked the order, its cargo can replenish the depot. The buyer pays once.
- **Prices and events.** A unit pays four credits plus the number of outstanding orders for its good. A demand surge doubles that price. A world in trouble (see below) adds two credits per delivery while the backlog lasts. Supply crunches temporarily reduce production.
- **The galaxy** exists in full from the start. Most worlds are dormant; the one nearest your network wakes next. It rotates very slowly, the inner parts a little faster.
- **Freighters redeploy slowly.** A freighter recalled to the reserve, or freed by closing its route, needs six seconds before it can fly again, so recalling and reassigning one is no shortcut across a route. Freighters that were never recalled go out first.
- **Bigger worlds can carry more orders.** A world is in trouble at about 2.7 open orders for each unit it makes, and never fewer than six: six at levels 1 and 2, eight at level 3. A bigger world wants more, so its orders arrive faster, and the limit grows with it. Hovering over a world shows its limit.
- **You lose** when a world stays in trouble for a minute. A warning says so the moment it reaches its limit. The map dims, shock rings roll out from that world and the view closes in on it before the summary appears.
- **The day's galaxy is dealt from the date.** The map, what every world sells and buys, the order worlds join and grow in, and the events all come from a seed, and the timetable is worked through on whole seconds, so it unfolds the same on any browser at any frame rate, whatever the player does. Only the split-second jitter in when individual orders appear differs between players.

## Files

| File | What it is |
| --- | --- |
| `src/page.html` | The page's outline. It lists every source file, in order. |
| `src/html/` | The markup: the map screen, the dock, the title, the end screen and the menus. |
| `src/css/` | The styles. |
| `src/js/` | The game, one file per area. The first line of each says what it covers. |
| `build.js` | Puts `src/` together into one page. |
| `dist/` | The built pages. Not committed. |
| `vercel.json` | The build settings for Vercel. |
| `api/scores.js` | The leaderboard endpoint, run by Vercel as a serverless function. |
| `api/runs.js` | The run-log endpoint. |
| `tests/` | The simulation tests and the Playwright scripts. `tests/all.js` runs them all. |
| `package.json` | Names Playwright for the tests and gives `npm test`. The game itself needs nothing installed, and Vercel never sees this file. |
| `.github/workflows/test.yml` | Runs `npm test` on pull requests and on pushes to `main`. |

### Working on the source

- `npm run build` writes `dist/index.html`, and `dist/game.html`, which is the same page without the outer `<html>` wrapper (the form the Claude artifact publisher takes).
- `npm run build:desktop` writes `dist/desktop/index.html`, for a desktop app. It leaves out `src/js/test-hook.js`, so `window.__ol` does not exist there.
- The scripts share one scope and are joined in the order `src/page.html` lists them, so there are no imports. A file can call a function from any other. Code that runs as the page loads can only use a `const` or `let` from a file above it.
- To add a file, list it in `src/page.html`. The build fails if a file is not listed, has a syntax error, or defines a function that another file already defines.
- Prices, pay and buying are in `economy.js`; the shop's buttons are in `shop.js`.

## Tests

```bash
npm install
npx playwright install chromium
npm test
```

`npm test` builds the page, then runs the simulation tests (`node --test tests/route-analytics.js`, which need no browser) and each browser script below. The scripts use [Playwright](https://playwright.dev) and can also be run one at a time with `node`, after `npm run build`. They drive the game through `window.__ol`, which exists only on a page opened from disk or served locally, never on the hosted site.

| Script | What it checks |
| --- | --- |
| `tests/build.js` | Makes the desktop build and checks that it plays and has no test hook. |
| `tests/bot.js` | A crude bot plays several fast-forwarded runs and reports how long it survives. Also tests a relay through two depots. |
| `tests/stress.js` | Random routes, removals and depots for 15 minutes, checking the order bookkeeping stays consistent. |
| `tests/balance.js` | Runs the unit ledger unplayed and checks its rules: two units spare, never more than one short, newcomers arrive buying, nothing is taken away. |
| `tests/ui.js` | Real mouse input: drawing a route, zooming, panning. On phone sizes: the map holds still when a route panel opens, and the shop stays in view. Delete closes a route only on a second press. |
| `tests/audio.js` | Plays in real time with sound on and checks for errors. |
| `tests/logging.js` | Plays a run to collapse and inspects the saved run record. |
| `tests/depot.js` | A depot world as a hub: one route in, another out to a buyer the first route never visits. |
| `tests/leaderboard.js` | Checks the scores API rules against a stand-in store, including the daily boards, then posts scores through the game's own form. |
| `tests/shape.js` | Measures how clustered the network is as it grows (1 = a round blob, 3 or more = a line). |
| `tests/stops.js` | Takes worlds off a route with a right-click and with the route panel's buttons. |
| `tests/daily.js` | Plays today's galaxy at different frame rates, unplayed and played, and checks the map, goods, growth and events are identical; another day and a random galaxy must differ. |
| `tests/saving.js` | Saves a busy run and checks the loaded copy plays on identically, that a save cannot be used to go back, and that the menus work by keyboard. |
| `tests/runs.js` | Checks the run-log API against a stand-in store, including that runs dropped from the list are deleted, then plays a run that saves to it (with a record over 64 KB) and copies its record. |

The bot is a floor for difficulty, not a measure of how the game feels.

## Run logging

The game keeps a record of each run: pacing snapshots, purchases, events, each good's supply, demand and missing links, and what the collapsing world was short of. It holds nothing about the player.

- Opened as a Claude artifact, the record is saved to that artifact's own database.
- Hosted on Vercel, it is posted to `api/runs.js`, which keeps the last 60 runs for 30 days in the same Upstash database as the leaderboard and deletes a run's record when it drops off that list. `GET /api/runs` lists them, `GET /api/runs?latest=1` returns the newest in full, and `GET /api/runs?id=...` returns one. Without a database nothing is kept.
- Anywhere, **Copy run log** on the end screen copies the record as text.

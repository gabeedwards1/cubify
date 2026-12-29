# Working on Cubify

The game is plain JavaScript in `www/`, with no build step. Capacitor wraps it as an iPhone app in `ios/`. The app is still called Slipcube on the phone.

Run `npm run sync` after any change in `www/`. To install on your own phone, change the app ID `com.gabeedwards.slipcube` in `capacitor.config.json` and in Xcode.

## Where things are

- `www/js/engine.js` the rules
- `www/js/levels.js` level sizes, shapes and the level maker. Every level grows from one number, so levels never run out. No arrow is shorter than 5 squares (`SHORTEST`)
- `www/js/shapes/` the big solids of levels 200 to 300: things, buildings and abstract forms. `big.js` says which level gets which
- `www/js/tangle.js` makes a level hard: few arrows free at once, long chains. Never leaves one that can't be cleared
- `www/js/ready.js` levels 1 to 300, made ahead of time because hard ones take a while. `www/js/pack.js` reads them
- `www/js/ribbon.js` the shape of an arrow
- `www/js/view.js` drawing, motion and the camera
- `www/js/main.js` touch, coins, helpers, saving, menus
- `www/js/sound.js` sounds, made on the spot
- `www/vendor/` three.js, with its MIT licence

## Tests

- `npm test` checks that levels 1 to 300 can all be cleared
- `node test/play.test.js` plays the game in Chrome with real touches (set `CHROME` to your Chrome)
- `node test/shapes.js` checks the big solids (part of `npm test`). Add `--draw out.png` for a picture of them
- `node test/difficulty.js` prints how hard levels are
- `node test/make-levels.js` remakes levels 1 to 300 after a change to the level maker (several minutes). Half-played levels whose board changed start over by themselves, the rest carry on
- `node test/make-icon.js` redraws the app icon

## Settings worth knowing

- Unlimited stars is on by default. Turn it off for a limit on wrong taps: 5, 4 or 3 stars per level
- Hold to preview is on by default: rest a finger on an arrow to light it up, slide to another, lift to play it
- Open every level lets you jump to any level
- Coins start at 9999 and never go above it. If they drop under 100 they fill up again

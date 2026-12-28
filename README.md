# Cubify

**My favorite game, deslopified.**

I hate predatory games that play an ad after every level and sell you coins to keep going. So this one has none of that.

You turn a cube covered in arrows and tap them off in the right order. Tap one that's blocked and you lose a star.

- No ads
- Nothing to buy. You earn coins by playing, and they only pay for help when you're stuck
- No waiting for lives to come back
- No timers
- Levels never run out

<p>
  <img src="screenshots/cube.png" width="30%" alt="A cube covered in black arrows">
  <img src="screenshots/tap.png" width="30%" alt="An arrow sliding off the cube">
  <img src="screenshots/arch.png" width="30%" alt="A hard level shaped like an arch">
</p>

## Run it

You need Node 24. For an iPhone you also need a Mac with Xcode.

```bash
npm install
npm run serve    # play in a browser at http://localhost:8080
npm run sync     # build the iPhone app
npm run open     # open it in Xcode, pick your team and your phone, press Run
```

How the code is laid out is in [NOTES.md](NOTES.md).

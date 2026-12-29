# Maverick's Flight School

A flight game for a 6 year old pilot, made for Amazon Fire Kids tablets. Tilt to steer, push the
throttle to go, and follow the talking coach from take-off to landing.

- **Planes:** Cessna, 737 and a fighter jet, each with its own cockpit
- **Views:** cockpit and outside (drag the sky to look around the plane)
- **Flights:** take off and land, just land it, or fly anywhere and find 8 gold stars
- **Levels:** Cadet (co-pilot helps), Pilot, Ace (bumpy air, no help)
- **Automatic:** rudder and flaps. The wheels are one button on the 737 and the jet, and they come
  down by themselves if forgotten. Press and hold *Grown-ups* to give the flaps a button too.

## Put it on the tablet

1. On the tablet, use the grown-up profile and open
   [the latest version](https://github.com/ReduceMyIns/Maverick/raw/HEAD/tablet/maverick.apk).
   While this repository is private you must be signed in to GitHub in that browser.
2. Tap the downloaded file. If asked, allow the browser to install apps.
3. To update later, press and hold *Grown-ups* in the game, then tap *Get latest version*. Stars are kept.

## Play it in a browser

Once GitHub Pages is on, the game is at https://reducemyins.github.io/Maverick/. It works on
phones, tablets and computers, keeps working offline after the first visit, and picks up new
versions by itself. To turn it on, the repository must be public (or on a paid GitHub plan), then:
Settings, Pages, Deploy from a branch, `main`, `/ (root)`, Save.

## Try it on a computer

Run `python3 -m http.server --directory web` and open http://localhost:8000.
Arrow keys steer, and the mouse moves the throttle.

## Change something

No build step: edit a file in `web/` and reload.

| Want to change | Look in |
| --- | --- |
| How fast or twisty a plane is | `web/js/planes.js` |
| What the coach says | the `LINES` list in `web/js/coach.js` |
| Plane colours and shapes | `web/js/models.js` |
| Balloons, trees, the lake monster | `web/js/scenery.js` |
| Where the gold stars are | the bottom of `web/js/world.js` |
| Airports and routes | the top of `web/js/world.js` |

Then check that the robot pilots can still land: `node --test tests/*.test.js`

## Release a new version

1. Raise the number in `web/js/version.js` (the tablet refuses to install an older one).
2. Run `scripts/build-apk.sh` (its first lines say what it needs). Always use the same signing key.
3. Commit the new `tablet/maverick.apk`. The *Get latest version* button downloads it from the default branch.

Tilt comes from gravity (the accelerometer), because Fire Kids tablets have no gyroscope.
3D drawing by [three.js](https://threejs.org) (MIT). Fonts: Bungee and Lexend (SIL Open Font License).

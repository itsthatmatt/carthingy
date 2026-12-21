# Thingy desktop

The same Thingy room as on the Car Thing, in a small window on your PC or Mac. You do not need a Car Thing or DeskThing for this version.

It uses the same code as the Car Thing app in `../app`. Only the link to DeskThing is replaced (see `shim/`).

## Run it from the code

```
cd app
npm ci --legacy-peer-deps
cd ../desktop
npm ci
npm start
```

`npm run dist` makes the installer for the system that you are on, in `desktop/release`.

## Keys

| Key | What it does |
| --- | --- |
| 1, 2, 3, 4 | Home, Timer, Alerts, Music |
| Mouse wheel | The knob |
| Enter | Press the knob |
| Esc | Back |
| M | Thingy's own settings (avatar, look, view) |

The menu has **Settings** (name, ZIP code, alerts, avatar), **Always on top** and **Size**.

## What works on each system

| Feature | Windows | macOS |
| --- | --- | --- |
| Room, avatars, looks, focus timer, weather, wall art, thoughts | Yes | Yes |
| Reacts to the app in front | Yes | Yes, by app name. Browser tabs are not told apart. |
| Music info, controls and lyrics | Yes, all players that Windows knows | Spotify and Apple Music only |
| Alerts from notifications | Yes | No |
| Video mirror on the Music tab | Yes | No |

The macOS parts are new and were not tested on a real Mac yet. The macOS build is not signed, so macOS shows a warning at the first start: right-click the app and select **Open**.

# Thingy

Thingy is a desk companion. A little robot lives in a room on the screen and reacts to what you do on your computer. It runs on a Spotify Car Thing (as a [DeskThing](https://deskthing.app) app) and as a small window on Windows and macOS. It has five looks from 8-bit pixel art to HD, live weather, wall art that changes, music with lyrics, alerts and a focus timer.

## ⬇ [Download thingy.zip](https://github.com/itsthatmatt/carthingy/raw/main/download/thingy.zip)

Got a Thingy as a gift? Click the link above to get `thingy.zip`. Do not unzip it. Then follow the card in the box.


![Thingy in its room](docs/room.png)

## What it does

- **Follows the app in front.** The robot and the screen change when you go from your editor to your browser to your music.
- **Alerts.** It shows Windows notifications from the apps you choose (for example Claude, ChatGPT, Gmail, YouTube Music).
- **Music.** Cover, title, progress and controls for the song that plays on the PC. The robot becomes a DJ and sings the lyrics in a speech bubble.
- **Reads the song.** Thingy picks up words in the song title and in the lyric line that plays now (bones, fire, rain, love, snow, money, stars and more). Matching things float around it, it shakes or sways, and it says a line. With a video, the room takes the main color of the picture.
- **Focus timer.** A focus and break timer that you control with the knob.
- **A room that changes.** Live weather in the window, day and night, a new public-domain painting on the wall every 20 minutes, and decorations on holidays.
- **Five looks.** 8-bit, 16-bit, 32-bit, 64-bit and HD. Each look has its own drawings.
- **22 avatars.** Six colors of the robot, five small characters (Fuzz, Blob, Cat, Ghost, Retro), five anime heroes (Nova, Rift, Wyrm, Coral, Finn) and six game heroes (Sir Waffle, Pixel Pop, Sarge, Moss, Bastion, Ping).

![The five looks](docs/looks.png)
![The characters in each look](docs/characters.png)

![The anime and game avatars](docs/heroes.png)

## See it move

| Sings the lyrics | Shows the video that plays on your PC |
| --- | --- |
| ![Thingy sings the lyrics in a speech bubble](docs/sing.gif) | ![The Music tab shows the video](docs/video.gif) |

The song and the video in these two clips are a demo that the app draws itself. On your PC, Thingy shows the real video and the real lyrics.

| Free throw into the trash can | DJ while music plays |
| --- | --- |
| ![Thingy throws a paper ball](docs/freethrow.gif) | ![Thingy at the DJ decks](docs/dj.gif) |

| The five looks, 8-bit to HD | Some of the avatars |
| --- | --- |
| ![The five looks in turn](docs/looks.gif) | ![Six of the avatars in turn](docs/avatars.gif) |

The same clips are in [docs/video](docs/video) as MP4 files.

### Song cues

Skulls and bones for "Bones Shake", flames when the lyric line says "fire", hearts and the video color for a love song.

![Song cues](docs/cues.gif)
![Song cues in six cases](docs/song-vibes.png)

## Screens

| Music | Focus timer |
| --- | --- |
| ![Music tab](docs/music.png) | ![Focus timer tab](docs/timer.png) |

| Christmas, HD look | Halloween, 64-bit look |
| --- | --- |
| ![Christmas decorations](docs/christmas.png) | ![Halloween decorations](docs/halloween.png) |

## Desktop app (Windows and macOS)

Thingy also runs as a small window on your PC or Mac. You do not need a Car Thing or DeskThing for that. This part is new: see [desktop/README.md](desktop/README.md) for how to run it and for what works on each system.

## What you need

- A Spotify Car Thing with firmware that DeskThing supports (for example Thing Labs).
- The DeskThing desktop app, version 0.11 or later.
- Windows 10 or 11. The PC part uses Windows features (PowerShell, the Windows media session and the notification database). The screen part runs on other systems, but it gets no data there.
- Node.js, to build the app. It is tested with Node.js 26.

## Install

1. `cd app`
2. `npm install`
3. `npm run build`
4. In DeskThing, open **Apps** and load the zip file from `app/dist`.
5. Open Thingy on the Car Thing and pick your avatar.

## Controls

| Control | What it does |
| --- | --- |
| Top buttons 1 to 4 | Home, Focus, Alerts, Music |
| Swipe left or right | Next or last tab |
| Knob | Changes the value on the tab (timer, volume, list) |
| Knob press on Home | Opens Settings |
| Back button | Closes Settings, or goes to Home |

Do not put controls in the top left corner (96 x 48 px) or the bottom 28 px of the screen. DeskThing keeps those areas for its own menus.

![Settings](docs/settings.png)

## Settings

Settings on the device: avatar, look, view, sing-along, wall picture.

Settings in the DeskThing app: weather ZIP code (US), your name, which apps can send alerts, verse of the day, avatar.

## Develop

```
cd app
npm run dev        # emulator at http://localhost:3000
npm run selftest   # tests the Windows parts and prints PASS or FAIL
```

Do not run `npm run dev` while the DeskThing app is open. They use the same port.

Test hooks: add a hash to the address, for example `#app-vscode-b16`, `#app-ytmusic-play-bhd`, `#app-claude-av-cat-b32`, `#app-other-hol-xmas`.

The Car Thing runs Chrome 69. `src/compat.ts` and the build settings handle the missing features.

### Layout

- `app/src` is the screen part (React, canvas). `scene.ts` draws the room and the avatars.
- `app/server` is the PC part. It runs in DeskThing on the PC.
- `mockup` holds the first design studies in plain HTML.

## Services it talks to

The PC part gets data from these services. None of them needs an account or a key.

- Open-Meteo, for the weather.
- LRCLIB, for timed lyrics.
- Wikimedia Commons, for the wall pictures.
- labs.bible.org, for the verse of the day.
- YouTube, for captions and channel pictures. This uses pages and interfaces that YouTube does not document, so it can stop working at any time.

Thingy reads your Windows notifications and the title of the window in front. This data goes only from your PC to your Car Thing.

## Credits

- [DeskThing](https://github.com/ItsRiprod/DeskThing) by Riprod.
- Fonts: Pixelify Sans, VT323 and Silkscreen (SIL Open Font License), from Fontsource.
- Built with Claude Code.

## License

MIT. See [LICENSE](LICENSE).

## Notice

This project is not affiliated with Spotify, DeskThing, YouTube or Google. "Spotify" and "Car Thing" are trademarks of Spotify AB.

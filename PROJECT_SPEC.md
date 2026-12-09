# Colombian December music player

## Project brief and decision status

Build a noncommercial academic web app for exploring Colombian December music through the celebrations where people hear it. A listener in Medellín should be able to open **Velitas**, recognize the occasion, find a recording by title or artist, and play it. The app plays recordings with the YouTube IFrame Player, so a visitor needs no account. The app has its own Colombian visual identity.

| Status | Decisions |
| --- | --- |
| Approved project direction | Academic purpose, Svelte, Vite, JavaScript and standard CSS, YouTube playback (Data API v3 for metadata + IFrame Player for playback, no viewer login), a separately supplied catalog of 200 curated songs, strong representation of música parrandera antioqueña, the six collections below, and human supervision of incremental AI implementation. |
| Mandatory constraints | Keep code explainable to a student, use simple API calls and DOM management, keep the API key restricted, and demonstrate live integration. Faked playback, extracted audio and optimizations that obscure behavior are excluded. |
| Approved | The RF interactions, detailed UI, calendar windows, component layout, the YouTube playback mechanism, implementation sequence and acceptance checks below. The RD list translates the academic constraints into coding conventions for review. |
| Pending verification | The final visual treatment and spot-checks that individual videos stay embeddable and region-available in Colombia. The catalog already stores a resolved `videoId` and `embeddable: true` for all 200 entries. |

**Academic objectives.** The student should be able to trace a click from a Svelte component through a YouTube metadata request and the IFrame Player to a visible, playing video, explain how curated cultural labels differ from YouTube metadata, and demonstrate how the interface responds when a video cannot be embedded. The supervisor should be able to review each change against a named requirement.

## Cultural scope and catalog

The owner supplies [catalogo_decembrino.md](catalogo_decembrino.md) separately. It is the editorial source for recordings, characterization and celebration assignments. The 200 selections represent a curated repertoire with a Medellín and Antioquia emphasis. A popularity ranking would require separate evidence.

| Collection label | Editorial purpose | Proposed home highlight in Colombia time |
| --- | --- | --- |
| La Alborada | Welcome December in Medellín with an energetic opening selection. | November 30 evening through December 1. Confirm the start hour with the curator. |
| Día de las Velitas | Accompany candle and lantern gatherings with family and neighbors. | December 7 evening into December 8. Confirm the boundary hours. |
| Nochebuena – Niño Dios | Gather music for the family celebration on Christmas Eve. | December 24. Confirm whether the highlight continues after midnight. |
| Año Viejo | Mark the farewell to the old year and the gathering around midnight. | December 31. Confirm whether the highlight extends into January 1. |
| Parranda Paisa | Give Antioquian parranda a prominent, dedicated route across the four occasions. Use curator-assigned tags. | Available throughout the season. |
| Todo Diciembre | Browse the full repertoire in one place. Each recording appears once here, even when it belongs to several collections. | Default when no special occasion applies. |

All six collections remain reachable on any date. The calendar only changes the home highlight. Use `America/Bogota` for that decision so a listener abroad sees the Colombian celebration.

**Recording resolution.** The runtime catalog is `src/data/youtube-catalog.json`, derived from the supplied editorial file. Each of the 200 rows keeps an editorial key, title, artist, occasion, characterization, a resolved YouTube `videoId` and an `embeddable` flag. Resolving a title + artist to a `videoId` with `search.list` happens once during catalog preparation, never per visit (quota, see below). A video can still become private, be removed, or be blocked in a listener's region after resolution, so the player reports and skips any video YouTube refuses to embed. The original Spotify `catalog.json` is kept untouched as a historical reference.

## Functional requirements for approval

| ID | Listener behavior | Acceptance check |
| --- | --- | --- |
| RF-01 | Browse thematic collections and featured recordings on the home screen. | Open a collection and a featured entry from home. Each leads to its advertised content. |
| RF-02 | Browse the 200-song predefined catalog. | Todo Diciembre contains 200 distinct editorial entries, each with a resolved YouTube `videoId`. |
| RF-03 | Browse by celebration or musical tradition. | Each collection opens and its membership agrees with curator assignments. Parranda Paisa can overlap the date-based lists. |
| RF-04 | Search the curated catalog by song or artist. | Try a title, an artist, an unmatched query and clearing the field. The last action restores the list. |
| RF-05 | Carry recording metadata: title and artist from the editorial catalog, and a resolved YouTube `videoId`. Optionally refresh duration/channel with `videos.list`. | The catalog row for a selected entry shows its title, artist and `videoId`; a `videos.list` read (1 quota unit) can confirm duration and channel. No Spotify `/v1/tracks` call exists. |
| RF-06 | Select and play a recording with the YouTube IFrame Player. | Start a recording and confirm the expected video plays in the visible player. Autoplay is subject to a user gesture and a possible pre-roll ad, both controlled by YouTube. |
| RF-07 | Pause and resume. | Pause, confirm that progress stops, then resume the same recording from its reported position. |
| RF-08 | Move to the previous or next recording; shuffle order. | With shuffle off, step through the active collection in order (stop at the first/last track). Shuffle is implemented in the app (the IFrame API does not expose it): the app keeps its own random order that visits each track once per cycle. |
| RF-09 | Show elapsed time and track duration. | Compare the display with actual player state during playback, pause and a track change. |
| RF-10 | Adjust volume where the device permits it. | Verify a volume change with `setVolume`. KNOWN LIMITATION: `setVolume` has no effect on iOS Safari (the device controls volume there); the app does not fake it and says so. |
| RF-11 | Toggle shuffle and repeat. | Both are implemented in the app (the IFrame API exposes neither). Repeat replays the current track when it ends; shuffle picks the next track from the app's own random order. The buttons show the actual mode. |
| RF-12 | Keep the player present while navigating. | Move between home, a collection and search during playback. The same video continues and the controls retain their state. |
| RF-13 | Highlight the celebration for the current date. | Check both sides of each approved time boundary and an ordinary date using Colombia time. |
| RF-14 | Communicate playback errors and empty results. | Exercise a non-embeddable / removed / region-blocked video and an unmatched search. The listener sees a readable message and can continue browsing; a bad video is skipped. |

## Architecture: YouTube playback (final)

**Why YouTube.** YouTube plays the full recording inside the page for a visitor
with **no account**. There is no login, no Premium requirement and no eligible
device to arrange. This is the adopted playback mechanism; the earlier Spotify
PKCE / Web Playback SDK path has been removed. The `#youtube` route keeps a
small eight-check diagnostics PoC for reference ([YOUTUBE_POC.md](YOUTUBE_POC.md)).

**Two independent pieces.**

| Piece | Purpose | Auth |
| --- | --- | --- |
| YouTube Data API v3 | Metadata only: `search.list` resolves a title + artist to a `videoId` (catalog preparation); `videos.list` reads title, channel, thumbnail, duration, `embeddable` and region restriction (optional runtime refresh). | A public **API key** read from `VITE_YOUTUBE_API_KEY`. **No OAuth, no PKCE, no client secret.** |
| YouTube IFrame Player API | Plays the full video in an `<iframe>` with no viewer login. The app's own controls (play/pause, prev/next, seek, volume, shuffle, repeat, auto-advance) call its methods and read its state. | None. |

**The API key is public and must be restricted.** A `VITE_` variable ships to
the browser, so the key is visible. It must be restricted in the Google Cloud
console (HTTP referrer + limited to the YouTube Data API v3) and must never be
an unrestricted key. It is configuration, not a secret; no client secret exists
in this flow. NOTE: Google rejects the referrer `127.0.0.1`; use `localhost`.
The dev server runs on `http://localhost:5173`.

**Resolve ids in preparation, not per visit.** `search.list` costs 100 quota
units; the default budget is 10,000 units/day. Resolving 200 songs with search
would exceed a single day's budget, so the `videoId` for each song is resolved
**once** during catalog preparation and stored in `youtube-catalog.json`. At
runtime the app uses the stored id and, at most, `videos.list` (1 unit). The
visitor-facing search filters the catalog locally and spends no quota.

**App-owned shuffle and repeat.** The IFrame API exposes neither shuffle nor
repeat, so the app keeps its own play order and repeat flag (RF-08/RF-11). Next
and previous step the collection in order (stop at the ends) or, with shuffle
on, pick from a random order that visits each track once per cycle. Repeat
replays the current track when it ends. When a track ends with neither mode on,
the app auto-advances to the next track.

**`catalogo_decembrino.md` is kept.** The editorial catalog, the six
collections, the occasion assignments and the Colombian visual identity are
unchanged. The runtime catalog is `youtube-catalog.json`, each row carrying a
resolved `videoId` and an `embeddable` flag.

**YouTube policy.** The player stays visible and unobstructed, YouTube branding
and ads are kept, and the app does not extract audio, block ads, or bypass
embedding/region restrictions. A non-embeddable or region-blocked video is
reported and skipped.

**Error handling.** The IFrame Player reports a numeric error code: 2 invalid
id, 5 HTML5 error, 100 removed/private, 101 & 150 embedding disallowed (region
blocks surface here too), 153 page not identified. Each maps to one readable
Spanish line (RF-14). A per-track error skips forward once; a page-identity
error (153) stops without skipping.

## UI and UX proposal

Use a desktop navigation sidebar, a main view for home or collection content, and a persistent player. On narrow screens, collapse navigation behind a labeled control and reserve space below the track list for the compact player. Keep the current collection, selected track and actual playing track distinguishable.

Use Spanish cultural labels with their accents. Feature Parranda Paisa alongside the celebrations on home. For a first visual review, try the warm light of a farol against a deep evening background for Velitas, and the first light over Medellín for Alborada. Give each collection a readable name and a distinct illustration or motif. Keep decoration away from track text and controls. The YouTube player is visible in the player bar and keeps YouTube's own branding and ads.

The player should show the YouTube video, the title and the artist together. Give icon buttons accessible names such as **Pausar** and **Siguiente**. Use visible keyboard focus, text or shape as well as color for state, and an accessible status message for errors. A video that cannot be embedded reads as **no disponible** and is skipped. Keep the player bar in place while the main view changes.

## Development requirements

| ID | Implementation convention |
| --- | --- |
| RD-01 | Use Svelte for components, Vite for local development and builds, and plain JavaScript. Exclude TypeScript and additional application frameworks. |
| RD-02 | Favor explicit, readable steps. A student should be able to explain each state change. |
| RD-03 | Use native fetch for YouTube Data API requests. Keep the endpoint, the API key and response handling easy to find. |
| RD-04 | Use async/await for asynchronous operations. |
| RD-05 | Manage the DOM with Svelte reactivity, events and templates. |
| RD-06 | Use standard CSS for layout, typography and responsive states. Styling frameworks are outside scope. |
| RD-07 | Group components by visible or functional responsibility. |
| RD-08 | Use descriptive component, variable and function names. |
| RD-09 | Comment on non-obvious decisions, particularly authorization, date boundaries and device restrictions. |
| RD-10 | Derive the predefined runtime catalog as simple JSON from the separately supplied editorial file. |
| RD-11 | Use built-in capabilities first. Justify new dependencies, abstractions or optimizations and obtain human approval for increased complexity. |
| RD-12 | Handle errors with short, readable branches and a recovery action where possible. |
| RD-13 | Use the real YouTube Data API and IFrame Player. Simulated responses, fabricated videoIds and fake playback are excluded. |
| RD-14 | Keep the YouTube API key restricted to its referrers and to the YouTube Data API v3. Add infrastructure only for an approved need. |
| RD-15 | Deliver small, independently reviewable changes. Explain what changed, why and how the reviewer can test it. |

### Proposed component and folder structure

```text
diciembre-colombiano/
├── PROJECT_SPEC.md
├── catalogo_decembrino.md       # Supplied by the owner
├── public/                     # Local visual assets
├── src/
│   ├── components/
│   │   ├── Sidebar.svelte
│   │   ├── Home.svelte
│   │   ├── Playlist.svelte
│   │   ├── SongList.svelte
│   │   ├── SearchBar.svelte
│   │   └── MusicPlayer.svelte
│   ├── components/YouTubePoC.svelte   # #youtube diagnostics route (reference)
│   ├── data/youtube-catalog.json      # Runtime catalog (videoId + embeddable)
│   ├── data/catalog.json              # Historical Spotify catalog (unused)
│   ├── lib/youtube.js                 # Data API v3 helpers (metadata)
│   ├── lib/iframePlayer.js            # IFrame Player API loader (playback)
│   ├── lib/search.js
│   ├── lib/dateHighlight.js
│   ├── data/collections.js
│   ├── App.svelte
│   ├── main.js
│   └── app.css
├── index.html
├── package.json
├── vite.config.js
└── README.md
```

App owns navigation, selection and the player. Keep MusicPlayer mounted when the main view changes. Playlist supplies the selected collection to SongList. SearchBar supplies the query. MusicPlayer drives the YouTube IFrame Player and keeps the app-owned play order, shuffle and repeat. Start with ordinary component state and explicit callbacks. Introduce a shared store only if a concrete, reviewed need emerges.

## Nonfunctional requirements and exclusions

| Quality | Review evidence |
| --- | --- |
| Usability and responsiveness | On a phone and desktop, find an occasion, select a track and reach the player without horizontal scrolling or covered rows. |
| Accessibility | Complete that path with the keyboard. Check focus visibility, readable contrast, labeled controls and error announcements. |
| Maintainability and auditability | A student can trace RF-05 from selection to rendered metadata and identify the change that implemented it. |
| Performance | Browsing and local filtering of 200 entries remain responsive. Selecting one track does not trigger 200 API requests. |
| Security and resilience | Inspect the browser build: only the restricted YouTube API key appears, no client secret. Confirm the key is restricted by referrer and API. Test a non-embeddable video and loss of connectivity. |
| Cultural consistency | The curator reviews occasion names, imagery and assignments and can find Antioquian parranda directly from home. |

**Exclusions.** Proprietary accounts, custom databases, audio hosting or uploads, offline downloads, algorithmic recommendations, user-created or collaborative playlists, social features, administrative panels, commercial features, extracting audio from YouTube, and visitor-facing searches across all of YouTube. Catalog preparation may use `search.list` to resolve the supplied recordings to videoIds.

## Human approval and incremental roadmap

The student or project owner acts as supervisor. Before each increment, the agent identifies the requirements, the smallest demonstrable change and any decision needed. After implementation, it presents the changed files, rationale, reproduction steps, results and known limitations. The supervisor records **approved**, **revise** or **deferred**, with a reason. Advance dependent work after approval. A fallback, ambiguous recording match or scope change needs an explicit decision.

| Increment | Demonstrable result | Human decision |
| --- | --- | --- |
| 1. Confirm scope and feasibility | Review RF/RD and prove one real video plays in the IFrame Player with no viewer login. | Confirm YouTube as the playback mechanism and the supported controls. Record any environment blocker. |
| 2. Establish the catalog | Resolve the 200 entries to videoIds once (preparation) and store `videoId` + `embeddable`. Compare occasion and parranda membership with the source. | Approve the resolved catalog and remaining exceptions. |
| 3. Build browsing | Deliver home, six collections, curated search and date highlighting on desktop and mobile. | Approve navigation, labels, visual identity and calendar boundaries. |
| 4. Integrate the player | Make the YouTube IFrame Player the main player: own controls, app-owned shuffle/repeat, auto-advance, kept mounted during navigation. | Demonstrate each applicable RF-05–12 check. |
| 5. Audit and hand off | Exercise non-embeddable states, keyboard and mobile paths, and the production build. Document the YouTube API key setup and demo steps in the README. | Sign off against the checklist below with any approved scope changes attached. |

## Final acceptance criteria

- [ ] The supervisor has recorded decisions for interactions, the YouTube playback mechanism, calendar boundaries and visual treatment.
- [ ] Todo Diciembre contains 200 distinct curated entries. The four occasion views and Parranda Paisa agree with the supplied catalog. Every row carries a resolved `videoId` and `embeddable`. The curator has reviewed any outstanding exceptions.
- [ ] A reviewer can select an entry and play its YouTube video in the IFrame Player with no login. The student can explain why no OAuth is needed and why the API key is restricted, not secret.
- [ ] Demonstrate every playback control (play/pause, prev/next, seek, volume, shuffle, repeat), track identity, progress and persistence across navigation. Note the iOS volume limitation. A non-embeddable video is reported and skipped.
- [ ] The reviewer runs the RF acceptance checks, including an ordinary date and special-date boundaries, and records pass, fail or approved deferral for each ID.
- [ ] The app passes the desktop, mobile, keyboard and failure-state checks above. A clean setup following the README produces a working Vite production build.
- [ ] The student and supervisor review RD-01–15, including the absence of secrets and faked playback, and can explain the implementation in an academic demonstration.

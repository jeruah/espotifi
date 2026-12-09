# Colombian December music player

## Project brief and decision status

Build a noncommercial academic web app for exploring Colombian December music through the celebrations where people hear it. A listener in Medellín should be able to open **Velitas**, recognize the occasion, find a recording by title or artist, and understand where it will play. Spotify and Apple Music provide familiar interaction patterns. The app has its own Colombian visual identity.

| Status | Decisions |
| --- | --- |
| Approved project direction | Academic purpose, Svelte, Vite, JavaScript and standard CSS, real Spotify Web API integration, a separately supplied catalog of 200 curated songs, strong representation of música parrandera antioqueña, the six collections below, and human supervision of incremental AI implementation. |
| Mandatory constraints | Keep code explainable to a student, use simple API calls and DOM management, protect credentials, and demonstrate live integration. Mock Spotify responses and optimizations that obscure behavior are excluded. |
| Proposed for human approval | The RF interactions, detailed UI, calendar windows, component layout, playback mechanism, implementation sequence and acceptance checks below. The RD list translates the academic constraints into coding conventions for review. |
| Pending verification | Exact recording matches, account and app access, available playback controls on the intended devices, and the final visual treatment. A working metadata request alone does not validate playback. |

**Academic objectives.** The student should be able to trace a click from a Svelte component through an authenticated request to a visible result, explain how curated cultural labels differ from Spotify metadata, and demonstrate how the interface responds when Spotify denies an operation. The supervisor should be able to review each change against a named requirement.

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

**Recording verification.** The handoff reported one located Spotify track ID and 199 entries awaiting ID verification. Recheck the located ID too. During implementation, derive a small runtime JSON file from the supplied catalog. Keep an editorial key, title, artist, occasion, cross-collection tags, nullable Spotify track ID and verification status. An API search URL is a lookup aid. For each candidate, compare the title, credited artist and recording version, confirm the ID with a live track lookup, and refer ambiguous matches to the curator. Keep unresolved rows browsable with playback disabled. Record availability separately because a correctly matched recording can be unavailable in a listener’s market.

## Functional requirements for approval

| ID | Listener behavior | Acceptance check |
| --- | --- | --- |
| RF-01 | Browse thematic collections and featured recordings on the home screen. | Open a collection and a featured entry from home. Each leads to its advertised content. |
| RF-02 | Browse the 200-song predefined catalog. | Todo Diciembre contains 200 distinct editorial entries, including clearly labeled unresolved recordings. |
| RF-03 | Browse by celebration or musical tradition. | Each collection opens and its membership agrees with curator assignments. Parranda Paisa can overlap the date-based lists. |
| RF-04 | Search the curated catalog by song or artist. | Try a title, an artist, an unmatched query and clearing the field. The last action restores the list. |
| RF-05 | Retrieve recording metadata from Spotify. | Select a verified entry and compare its displayed title, artist, album, artwork when available, and duration against the live response. |
| RF-06 | Select and play a verified recording using the approved Spotify mechanism. | Start a recording on an eligible setup and confirm the expected track and output device. |
| RF-07 | Pause and resume. | Pause, confirm that progress stops, then resume the same recording from its reported position. |
| RF-08 | Move to the previous or next recording. | With shuffle off, step through the active collection in order. Agree first/last-track behavior with the supervisor. |
| RF-09 | Show elapsed time and track duration. | Compare the display with actual player state during playback, pause and a track change. |
| RF-10 | Adjust volume where the device permits it. | Verify a volume change on a supported device. Explain the device limitation when unavailable. |
| RF-11 | Toggle shuffle and repeat. | Show the actual mode, confirm the approved repeat behavior, and explain unavailable modes. |
| RF-12 | Keep the player present while navigating. | Move between home, a collection and search during playback. The same track continues and the controls retain their state. |
| RF-13 | Highlight the celebration for the current date. | Check both sides of each approved time boundary and an ordinary date using Colombia time. |
| RF-14 | Communicate loading, empty results and Spotify errors. | Exercise a denied login, unavailable recording and interrupted connection. The listener can recover or continue browsing. |

## Proposed architecture: migrate playback to YouTube — pending approval of the PoC

> **Status: Proposed — pending approval of the YouTube PoC.** The owner approved
> exploring a move from Spotify to YouTube for playback. This section describes
> the proposed architecture and is backed by a working proof of concept
> ([YOUTUBE_POC.md](YOUTUBE_POC.md), route `#youtube`, five songs). Nothing below
> is adopted yet: the existing Spotify integration (next section) stays in place
> and is presented as **what would be replaced after approval**. The full
> catalog is **not** migrated and the Spotify code is **not** removed in this
> step.

**Why YouTube.** YouTube can play the full recording inside the page for a
visitor with **no account**, which Spotify cannot do without a Premium login and
an eligible device. That removes the main feasibility blocker recorded against
RF-06..RF-12.

**Two independent pieces.**

| Piece | Purpose | Auth |
| --- | --- | --- |
| YouTube Data API v3 | Metadata only: `search.list` resolves a title + artist to a `videoId`; `videos.list` reads title, channel, thumbnail, duration, `embeddable` and region restriction. | A public **API key** read from `VITE_YOUTUBE_API_KEY`. **No OAuth, no PKCE, no client secret.** |
| YouTube IFrame Player API | Plays the full video in an `<iframe>` with no viewer login. The app's own controls (play/pause, prev/next, seek, volume, shuffle, repeat, auto-advance) call its methods and read its state. | None. |

**End of Spotify OAuth/PKCE.** Under this proposal the browser OAuth 2.0
Authorization Code + PKCE flow, the token exchange and refresh, and the Web
Playback SDK are all **removed** after approval. Authentication for metadata
becomes a single restricted API key.

**The API key is public and must be restricted.** A `VITE_` variable ships to
the browser, so the key is visible. It must be restricted in the Google Cloud
console (HTTP referrer + limited to the YouTube Data API v3) and must never be
an unrestricted key. It is configuration, not a secret; no client secret exists
in this flow.

**Resolve ids in preparation, not per visit.** `search.list` costs 100 quota
units; the default budget is 10,000 units/day. Resolving 200 songs once already
costs ~20,000 units, so the `videoId` for each song must be resolved **once**
during catalog preparation and stored alongside the editorial entry. At runtime
the app uses the stored id and at most `videos.list` (1 unit). Per-visit
`search.list` would exhaust the quota immediately.

**`catalogo_decembrino.md` is kept.** The editorial catalog, the six
collections, the occasion assignments and the Colombian visual identity are
unchanged. Only the playback/metadata provider changes; each entry would gain a
stored `videoId` (and embeddability/region flags) in place of the Spotify track
id.

**YouTube policy.** The player stays visible and unobstructed, YouTube branding
and ads are kept, and the app does not extract audio, block ads, or bypass
embedding/region restrictions. A non-embeddable or region-blocked video is
reported and skipped.

## Spotify integration and playback decision

**Authorization.** Use OAuth 2.0 Authorization Code with PKCE for the browser implementation. Register the exact redirect URI with Spotify. Use HTTPS in deployment and an allowed explicit loopback address for local development. The client ID is public configuration. Every Vite variable exposed to the browser is public. A client secret has no place in this flow. [Spotify PKCE guide](https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow) · [Redirect URI rules](https://developer.spotify.com/documentation/web-api/concepts/redirect_uri)

1. On **Conectar con Spotify**, generate a random verifier, its S256 challenge and a random state value. Keep the verifier and state for this login attempt across the redirect. Request only scopes needed by the approved playback route.
2. At callback, handle denial, validate state, then exchange the code and verifier at Spotify’s token endpoint. Clear temporary authorization values and remove the callback parameters from the address bar.
3. Send the access token as a Bearer header. Prefer in-memory session tokens. Handle expiry with refresh when available or offer reconnection. Disconnect clears app-held tokens and player state. Keep tokens, authorization codes and verifiers out of logs, screenshots and source control.
4. Use native `fetch()` against `https://api.spotify.com/v1/tracks/{id}` for live track details. Use `GET /v1/search` during catalog verification. Listener search filters the curated collection locally. Show a pending or unavailable state when a request fails. [Track reference](https://developer.spotify.com/documentation/web-api/reference/get-track) · [Search reference](https://developer.spotify.com/documentation/web-api/reference/search)

**Playback feasibility.** Track metadata provides no full-track audio file. Before building controls, test the intended app registration and reviewer account with a real recording. Check Spotify access tier, user eligibility, scopes, market availability, device restrictions and browser support. Record the chosen route and demonstrated controls.

| Proposed route | What the listener experiences | Approval implication |
| --- | --- | --- |
| Spotify Connect via Web API player endpoints | Audio comes from an eligible active Spotify device. The app can send supported commands and read state. Starting playback requires Premium. | Simple first trial when the reviewer has a device. Verify read/modify playback scopes and identify the output device in the UI. [Start or resume playback](https://developer.spotify.com/documentation/web-api/reference/start-a-users-playback) |
| Web Playback SDK | The browser becomes a Spotify Connect device. Full playback requires Premium, appropriate scopes and a supported browser. | Approve the extra SDK only if in-browser audio is needed. Test user-initiated playback on desktop and mobile. [Web Playback SDK](https://developer.spotify.com/documentation/web-playback-sdk) |
| Spotify Embed or verified Spotify link | Spotify supplies its own player or opens the recording externally. Available controls differ from custom playback. | Accept only as an explicitly approved reduced experience. Keep RF-05 live and record any unmet RF-06–12 checks. [Spotify Embeds](https://developer.spotify.com/documentation/embeds) |

A successful command can have an empty response body. Read player state before presenting a track as playing. For expired authorization, reconnect or refresh once. For denied access, display the relevant permission or eligibility issue. For a missing device, invite the listener to open Spotify on the intended device. For rate limits, honor `Retry-After` and keep browsing available. [Spotify quotas and rate limits](https://developer.spotify.com/documentation/web-api/concepts/quota-modes)

## UI and UX proposal

Use a desktop navigation sidebar, a main view for home or collection content, and a persistent player. On narrow screens, collapse navigation behind a labeled control and reserve space below the track list for the compact player. Keep the current collection, selected track and actual playing track distinguishable.

Use Spanish cultural labels with their accents. Feature Parranda Paisa alongside the celebrations on home. For a first visual review, try the warm light of a farol against a deep evening background for Velitas, and the first light over Medellín for Alborada. Give each collection a readable name and a distinct illustration or motif. Keep decoration away from track text and controls. Preserve Spotify album art and provide attribution and links according to its [design guidelines](https://developer.spotify.com/documentation/design).

The player should show title, artist and output destination together. Give icon buttons accessible names such as **Pausar** and **Siguiente**. Use visible keyboard focus, text or shape as well as color for state, and an accessible status message for errors. A pending ID reads **Pendiente de verificación**. A failed connection can offer **Volver a conectar**. Reserve artwork space when a cover is missing so the selected row stays in place.

## Development requirements

| ID | Implementation convention |
| --- | --- |
| RD-01 | Use Svelte for components, Vite for local development and builds, and plain JavaScript. Exclude TypeScript and additional application frameworks. |
| RD-02 | Favor explicit, readable steps. A student should be able to explain each state change. |
| RD-03 | Use native fetch for Spotify HTTP requests. Keep the endpoint, authorization and response handling easy to find. |
| RD-04 | Use async/await for asynchronous operations. |
| RD-05 | Manage the DOM with Svelte reactivity, events and templates. |
| RD-06 | Use standard CSS for layout, typography and responsive states. Styling frameworks are outside scope. |
| RD-07 | Group components by visible or functional responsibility. |
| RD-08 | Use descriptive component, variable and function names. |
| RD-09 | Comment on non-obvious decisions, particularly authorization, date boundaries and device restrictions. |
| RD-10 | Derive the predefined runtime catalog as simple JSON from the separately supplied editorial file. |
| RD-11 | Use built-in capabilities first. Justify new dependencies, abstractions or optimizations and obtain human approval for increased complexity. |
| RD-12 | Handle errors with short, readable branches and a recovery action where possible. |
| RD-13 | Use the real Spotify Web API. Simulated responses, fabricated IDs and fake playback are excluded. |
| RD-14 | Protect credentials using the browser-safe authorization flow and minimal permissions. Add infrastructure only for an approved need. |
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
│   ├── data/catalog.json
│   ├── services/spotify.js
│   ├── App.svelte
│   ├── main.js
│   └── app.css
├── index.html
├── package.json
├── vite.config.js
└── README.md
```

App owns navigation, selection and the player session. Keep MusicPlayer mounted when the main view changes. Playlist supplies the selected collection to SongList. SearchBar supplies the query. The Spotify service handles authorization, track lookups and approved player calls. Start with ordinary component state and explicit callbacks. Introduce a shared store only if a concrete, reviewed need emerges.

## Nonfunctional requirements and exclusions

| Quality | Review evidence |
| --- | --- |
| Usability and responsiveness | On a phone and desktop, find an occasion, select a track and reach the player without horizontal scrolling or covered rows. |
| Accessibility | Complete that path with the keyboard. Check focus visibility, readable contrast, labeled controls and error announcements. |
| Maintainability and auditability | A student can trace RF-05 from selection to rendered metadata and identify the change that implemented it. |
| Performance | Browsing and local filtering of 200 entries remain responsive. Selecting one track does not trigger 200 API requests. |
| Security and resilience | Inspect the browser build and review evidence for exposed credentials. Test expired authorization and loss of connectivity. |
| Cultural consistency | The curator reviews occasion names, imagery and assignments and can find Antioquian parranda directly from home. |

**Proposed exclusions.** Proprietary accounts, custom databases, audio hosting or uploads, offline downloads, algorithmic recommendations, user-created or collaborative playlists, social features, administrative panels, commercial features and listener searches across all of Spotify. Catalog verification may use Spotify search to identify the supplied recordings.

## Human approval and incremental roadmap

The student or project owner acts as supervisor. Before each increment, the agent identifies the requirements, the smallest demonstrable change and any decision needed. After implementation, it presents the changed files, rationale, reproduction steps, results and known limitations. The supervisor records **approved**, **revise** or **deferred**, with a reason. Advance dependent work after approval. A fallback, ambiguous recording match or scope change needs an explicit decision.

| Increment | Demonstrable result | Human decision |
| --- | --- | --- |
| 1. Confirm scope and feasibility | Review RF/RD, obtain the separate catalog and use PKCE to retrieve one real track. Trial the preferred playback route on the demonstration account. | Choose playback location, supported controls and fallback. Record any environment blocker. |
| 2. Establish the catalog | Import the 200 candidate entries, track verification status and review ambiguous versions. Compare occasion and parranda membership with the source. | Approve matches and remaining exceptions. |
| 3. Build browsing | Deliver home, six collections, curated search and date highlighting on desktop and mobile. | Approve navigation, labels, visual identity and calendar boundaries. |
| 4. Integrate metadata and playback | Show live metadata on selection. Add only the agreed controls and keep the player mounted during navigation. | Demonstrate each applicable RF-05–12 check on the target account and device. |
| 5. Audit and hand off | Exercise unavailable states, keyboard and mobile paths, and the production build. Document setup, OAuth configuration and demo steps in the README. | Sign off against the checklist below with any approved scope changes attached. |

## Final acceptance criteria

- [ ] The supervisor has recorded decisions for proposed interactions, playback route, calendar boundaries and visual treatment.
- [ ] Todo Diciembre contains 200 distinct curated entries. The four occasion views and Parranda Paisa agree with the supplied catalog. Every row has a verification status. The curator has reviewed disputed matches and any outstanding exceptions.
- [ ] An authorized reviewer can select a verified entry and see metadata from a real Spotify request. The student can explain PKCE and demonstrate recovery from a denied or expired session without exposing tokens.
- [ ] On an eligible setup, demonstrate every approved playback control, track identity, progress and persistence across navigation. Record device and account prerequisites. Blocked checks remain open unless the supervisor approves a scope change.
- [ ] The reviewer runs the RF acceptance checks, including an ordinary date and special-date boundaries, and records pass, fail or approved deferral for each ID.
- [ ] The app passes the desktop, mobile, keyboard and failure-state checks above. A clean setup following the README produces a working Vite production build.
- [ ] The student and supervisor review RD-01–15, including the absence of secrets and mock API paths, and can explain the implementation in an academic demonstration.

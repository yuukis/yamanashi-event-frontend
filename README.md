# Yamanashi Developer Hub

![Top page of Yamanashi Developer Hub](docs/images/top.png)

## About the project

This project is a web application that displays tech events in Yamanashi prefecture.

This application is available at the following URL.

https://hub.yamanashi.dev

Want a site like this for your own region? See [ほかの地域で使う](docs/customize.ja.md) (Japanese).

## Features

- **Event listing** - Browse upcoming and past tech events in Yamanashi, grouped by year, with today's/ongoing events highlighted.
- **Event details panel** - Pressing an event card opens a panel within the site (a side panel on screens 1280px or wider, a bottom sheet otherwise) with the date, venue, number of participants and the beginning of the description, and leads to the organizer's page to read on and apply. Cards of events that have not ended also link straight to that page.
- **Filter by keyword or community** - Narrow down events by keyword tag or by the community (group) hosting them.
- **Search** - A `/search` page, opened from the magnifier icon in the header, that searches upcoming and past events and communities by title, venue, community name and keyword. The full history is fetched only on this page and reused within the same tab for 10 minutes.
- **Event calendar** - View a monthly mini calendar of events from the header, with a shareable iCalendar URL to subscribe from external calendar apps.
- **New event indicators** - Newly added events are marked with a "NEW"/"新着あり" badge and an unread dot on the notification bell.
- **Push notifications** - Opt in to browser push notifications so you don't miss newly added events.
- **Event reports (開催レポート)** - A `/reports` page linking to the event reports communities have published on their own blogs. To add one, append an entry to [src/data/eventReports.ts](src/data/eventReports.ts). Each report also appears on its community's page, matched by `communityKey`.
- **Guide page** - A `/guide` page with the steps to attend an event, an FAQ, how to use the site (including carrying starred events over to another device), and notes for community organizers.
- **Embeddable widgets (ブログパーツ)** - Chrome-free pages (event lists and a mini calendar) meant to be embedded on external blogs via `<iframe>`. The `/widgets` page previews each widget and copies its embed tag; see [docs/WIDGETS.md](docs/WIDGETS.md) for embed tags and options.
- **Slide mode (スライドモード)** - A `/slides` page for projecting upcoming events at a venue, e.g. during a break. It loops through a list of upcoming events (five per slide), one slide per event with a QR code to its page, and a closing slide with the site's QR code. Events already under way are left out. Keys: `←`/`→` (or `PageUp`/`PageDown`) to move, `Space` to pause, `F` for fullscreen, `T` to switch between light and dark (these also work while a Japanese input method is in full-width mode). Options: `interval` (seconds per slide, 5–60, default 10), `limit` (give only the nearest N events their own slide; all of them by default), `days` (how far ahead, 1–180, default 60), `group` / `keyword` / `area` to narrow the events as on the top page, and `theme=light` for a light background (also switchable from the control bar).

Event data is sourced from [connpass](https://connpass.com) and community-provided event calendars/archives.

## Linking to an event

To link to an event from another app, append the `uid` returned by the [Yamanashi Tech Events API](https://api.event.yamanashi.dev/) to `/event/`, URL-encoded. The site redirects to the event's own page, so the app doesn't need to know how the short URLs are made.

```
https://hub.yamanashi.dev/event/event_415940%40connpass.com
→ https://hub.yamanashi.dev/event/415940
```

A `uid` that contains `@` but has no page of its own redirects to the event's card on the top page.

## Getting Started

### Prerequisites

- Node.js 22.x (22.22.2 or later), 24.x (24.15.0 or later), or 26 or later
- npm (use the committed `package-lock.json` for reproducible installs)

### Installation

1. Clone the repo
   ```sh
   $ git clone
    ```
2. Install packages
    ```sh
    $ npm ci
    ```
3. Run the app
    ```sh
    $ npm run dev
    ```
4. Open http://localhost:5173

### Running tests

This project uses [Vitest](https://vitest.dev) and [React Testing Library](https://testing-library.com/react).

```sh
$ npm test          # watch mode
$ npm run test:run  # run once (CI)
```

## License

Distributed under the Apache License, Version 2.0. See `LICENSE` for more information.

## Contact

Yuuki Shimizu - [@yuuki_maxio](https://x.com/yuuki_maxio) 

## Acknowledgements

* [shingen.py](https://shingenpy.connpass.com)
  - python user community in Yamanashi, Japan
* [Connpass](https://connpass.com)

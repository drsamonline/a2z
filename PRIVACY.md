# Privacy

Version: 1.0
Effective: 29 November 2026
Owner: Dr Sohil Momin — sohilmomin2000@gmail.com
Changes: Initial version.

## What this app is

Convert, compress, minify, unpack and inspect files on your own device — nothing uploaded, no account, works offline.

It runs in your browser. There is no account, no server, no sign-in, and no request to anywhere.

## What it collects

**Nothing.** No analytics, no telemetry, no crash reporting, no fingerprinting, no advertising identifier, no email capture.

This is not a policy statement that needs to be taken on trust: the page loads every library it uses from this repository — `vendor/`, `assets/fonts/`, `styles/` — and makes no request to any other origin. There is no endpoint to send anything to.

## What is stored on your device

Two things, and neither is about you.

**Your files: nothing — unless you ask.** A file you add stays in memory for as long as
the tab is open. Closing or reloading the page discards the queue and every result. There
is no IndexedDB and no cookie.

There is one `localStorage` key, `a2z.queue.v1`, and it is written **only if you tick
"Remember this queue on this device"**, which is off by default. What it holds is a name, a
size and a last-modified stamp per queued file — the bytes are never stored, and the
browser will not let this page read them back anyway. Untick it, or press "Clear all", and
the key is removed.

**The app itself: a cache.** A service worker keeps a copy of this page's own files —
the HTML, the stylesheet, the scripts, the two fonts, the icons — so that a reload works
with no network at all. That cache contains no file you added, no name, no size, no
digest, nothing derived from your work: it is the same bytes a first visit downloaded.
Removing it in your browser's site settings leaves the app working exactly as before, just
without offline reloads.

## Your files

A file is read into memory, processed by code in this repository, and written back to your downloads when you ask for it. It is never transmitted. What you add is visible only to you and to the browser you are using.

## Links that leave the app

The page links to the ziptastic and export-kit repositories. Opening one takes you to GitHub, under GitHub's privacy policy. The app itself loads nothing from there.

## Erasing

Close the tab for your files — they were never written anywhere. To clear the app cache as
well, use your browser's site-data controls for this page, or the "clear site data" button
in the developer tools.

## Children

The app collects nothing from anyone, of any age.

## Changes

A change to this policy will be a new version in this file, with a new effective date.

## Contact

sohilmomin2000@gmail.com

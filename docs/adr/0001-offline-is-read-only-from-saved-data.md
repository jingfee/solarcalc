---
status: accepted
---

# Offline is read-only, from saved data

The server is reachable only from the home network or a VPN, so the installed app is often offline. The owner wants to check numbers then, not change them. Offline, the app shows saved data and allows no changes. The design follows the one in `jingfee/bankapp` (its ADRs 0017 and 0018).

Offline means the app cannot reach its own server, or the server cannot answer (no response, a timeout, or a 502, 503 or 504). Other errors are errors.

## What is saved

- Every read the owner has opened, as it was last fetched.
- On every start, return from offline and change made, the app also fetches Översikt, every year, the yearly prices, investments, adjustments, the list of months and the 12 newest months.
- Saved data older than 30 days is not shown. Logging out deletes it.
- The app's own files are cached too, and a new deployment reloads the app.

## How it behaves

- Offline, every page says so and says when the device fetched what it shows (_Visar sparad data från …_).
- Controls that change something stay where they are, disabled. A save that fails because the app went offline keeps what was entered.
- Something never saved says _Inte sparad_.
- The app starts from saved data without waiting for the server, and fetches again in the background once the server answers. If the session has ended meanwhile, that fetch gets a 401 and the login page opens.
- Logging out offline deletes saved data at once; the server session is ended the next time the server is reached.

## How the app finds out

- A read that gets no answer within 3 seconds, no response, or a 502, 503 or 504 makes the app offline, and reads are then answered from the service worker's saved data. GodEl's price is not timed, since the server fetches it from elsewhere.
- The service worker answers a read it cannot send with its copy, as a success. An answer more than a minute old therefore makes the app ask `/api/health`.
- A read that times out while `/api/health` answers means a slow connection: reads are then given 30 seconds for 5 minutes.
- While offline the app asks `/api/health` every 30 seconds, and when it returns to the foreground or the browser says it is online. `/api/health` is never saved.

## Considered options

- **Queueing changes made offline** was rejected: they could conflict with changes made on another device, and the figures a change affects are worked out on the server.

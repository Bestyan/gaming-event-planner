# Purpose

The webapp is an organizer tool for a gaming event. The event consists of 3 different parts, which run in parallel:
- board game rounds
- Mario Kart tournament
- Pizza order

## Board Game Rounds

Rounds are displayed in the board game tab.

### Create a round

Users can create a round which others can then register for. When creating the round, the user must provide the following information:
- round name, should include board game title (field max length 50)
- description (theme, genre, what makes this game interesting) (field max length 500)
- playing time estimation (free text to enable ranges) including rules teach (field max length 50)
- minimum players (field numbers only, values 2 to 99 allowed)
- maximum players (field numbers only, values 2 to 99 allowed)
- person responsible for this round (field max length 100)

Validity checks:
- none of the fields may be empty
- field max length / value range
- minimum players ≤ maximum players
- round name is unique (whitespaces trimmed, case-insensitive)

### Modify a round

Users can modify an existing round (all the fields from "create a round").

Validity checks:
- same as "Create a round"

If the maximum player count changes, the round is rebalanced automatically:
- if lowered below the number of registered players, the most recent registrations move to the top of the waitlist (in their original order)
- if raised while the waitlist is not empty, the first waitlist entries move into the round until it is full or the waitlist is empty

### Delete a round

Users can delete a round. When they attempt to do so, they will be prompted with "Type `<round name>` to confirm removal" (like github does for repo deletion).

### Register for a Round

Once a round exists, users can register for a round. If max player count is exceeded, users will be added to the waitlist for that round (because people will drop out on short notice).
To sign up, a user provides the following information:
- their name (field max length 50)
- (optional) a comment, e.g. "need to leave at 20:00" (field max length 100)

Validity Checks
- name is not empty (whitespaces trimmed)
- name is unique within the round (whitespaces trimmed, case-insensitive)

The waitlist is ordered by registration time.

### Modify a Registration

Users can modify an existing registration or waitlist entry for a round (name and comment). The entry keeps its position.

Validity checks:
- same as "Register for a Round"

### Deregister for a Round

On an existing round, a user may delete a registered or waitlist entry. When they attempt to do so, they will be prompted with "Type `<name>` to confirm removal" (like github does for repo deletion).
If that frees up a slot in the round and at least one waitlist entry exists, the first waitlist entry should be moved from the waitlist into the round.

Validity checks:
- the name typed in the prompt matches the name of the entry to remove


## Mario Kart tournament

The Mario Kart entry list is displayed in the "Mario Kart" tab.

### Register

Users can register for the Mario Kart tournament.
To do so, they must provide the following information:
- their name (field max length 50)

Validity checks:
- name is not empty (whitespaces trimmed)
- name is unique within the tournament (whitespaces trimmed, case-insensitive)
- registrations are open (see admin mode)

### Modify

Users can modify a Mario Kart tournament entry.

Validity checks:
- same as "Register"

### Deregister

Users can remove a registered entry from the Mario Kart tournament.
When they attempt to do so, they will be prompted with "Type `<name>` to confirm removal" (like github does for repo deletion).

Validity checks:
- the name typed in the prompt matches the name of the entry to remove

### Export list

Users can download a plaintext list of all currently registered tournament participants.
Names are separated by line breaks and the file ends on an empty line.

### Modify tournament info (admins only)

The tournament has a freetext description field (field max length 500). The field can be modified only in admin mode. (which is described further below)

## Pizza order

The Pizza order entry list is displayed in the "Pizza order" tab.
At the top of the list, the number of entries should be displayed.

### Register

Users can register for the Pizza order.
To do so, they must provide the following information:
- their name (field max length 50)

Validity checks:
- name is not empty (whitespaces trimmed)
- name is unique within the Pizza order (whitespaces trimmed, case-insensitive)
- registrations are open (see admin mode)

### Modify

Users can modify a Pizza order entry.

Validity checks:
- same as "Register"

### Deregister

Users can remove a registered entry from the Pizza order.
When they attempt to do so, they will be prompted with "Type `<name>` to confirm removal" (like github does for repo deletion).

Validity checks:
- the name typed in the prompt matches the name of the entry to remove

### Export list

Users can download a plaintext list of all currently registered Pizza order participants.
Names are separated by line breaks and the file ends on an empty line.

### Modify pizza order info (admins only)

The Pizza order has a freetext description field (field max length 500). The field can be modified only in admin mode. (which is described further below)


# General UI

- The UI language is English.
- The page refreshes the displayed data automatically every few seconds, so changes by other users show up without a manual reload.
- All name comparisons (uniqueness, waitlist, confirmation prompts) trim whitespace. Uniqueness checks are case-insensitive. Confirmation prompts require an exact match.


# Access

Users don't need to log in. Everyone gets the same shared secret link, which contains a random token in the URL path. Requests without a valid token return 404. The site must not be scrapeable: send `X-Robots-Tag: noindex, nofollow`, add a `noindex` meta tag, and serve a `robots.txt` that disallows everything.

As for admins, there should be a button that enables admin mode and requires a password. Admin mode lasts until the browser is closed (session cookie).

In admin mode, admins can:
- modify the Mario Kart tournament description
- modify the Pizza order description
- open and close registrations for the Mario Kart tournament and the Pizza order (closed means no new entries, edits, or removals)


# Technical stuff

The app is a nodejs app with a supabase postgres database for the persistence layer.
The app will be hosted on Render, a free hoster.

Any input that is not static should be persisted in the database so it survives redeployments or crashes.

Secrets are kept as repository secrets and injected during the deployment process.

Field inputs are trimmed, sanitized and UTF-8 encoded.

Deployment should happen via a github actions workflow in this repository. The workflow is triggered manually only (`workflow_dispatch`).

Technical decisions:
- Language: TypeScript
- Server: Express with server-rendered templates and light client-side JS
- Database access: direct Postgres via the `pg` driver with parameterized queries, plus versioned SQL migration files (no ORM, no supabase-js client)
- Build: Dockerfile; the GitHub Actions workflow pushes the image to Docker Hub (`bestyan/apps`, tags `gaming-event-planner-<commit>` and `gaming-event-planner-latest`) and deploys that tag to an image-backed Render web service via the Render API
- Database: Supabase Postgres via the session pooler (Render has no outbound IPv6), TLS verified against Supabase's CA certificate
- Tests: unit tests only (validation, waitlist/rebalancing logic, export formatting)

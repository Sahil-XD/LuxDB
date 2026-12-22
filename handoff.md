# Handoff: the music room project

Written on 23 December 2026. A new chat should have everything it needs in this file.

## Read this first

- Nothing is built. This is still planning, so don't write project code until the user says so.
- This repo holds an older project (LuxDB, a database diagram tool). The music project has no code, no repo and no name yet. Don't change LuxDB for it.
- The old chat has the id `c2ddb2b1-29e9-43db-9957-b7ef6d1ae4f6`. It is saved only on the user's laptop, in `~/.claude/projects/C--LuxDB/`. A cloud session can't open it.

## The idea

Friends in different places listen to music together. Each friend picks a song they love. Those picks are usually very different, so the app adds a song or two in between to connect them. Every song shares a singer or composer with the next one.

An example with real songs:

> Kesariya → Samjhawan → Thodi Si Daaru → Excuses

One friend picked Kesariya and another picked Excuses. The app added the two in the middle. Arijit Singh links the first two songs, Shreya Ghoshal links the next two, and AP Dhillon links the last two.

Everyone hears the same second of the same song and chats live. YouTube plays the songs.

Connecting the songs is the heart of the project. A plain listen-together room is only one page with a player and a chat, and the user finds that too basic.

## College rules and dates

It is one semester project that counts for two subjects, web development (FSD-1) and Python (Python-1). It also has to use data structures and a database for real, which gives extra marks.

| What | When |
| --- | --- |
| One-line project title | due 30 December 2026 |
| Exams | 4 to 11 January 2027 |
| Evaluation | 3 to 13 February 2027 |

Counting from 23 December, that is 12 days before the exams and 22 days after them until 3 February.

- Team of three.
- The Python teacher already approved the idea: a music jam with live chat, plus the team's own features. It doesn't need to be pitched again.
- Evaluators can come from other fields, so a stranger has to understand the project at one glance.
- It must not be a management or CRUD app, or a plain clone.
- Web subject: at least 7 real pages that use the whole syllabus. HTML, CSS, Bootstrap 5.3.9 (navbar, carousel, modal, offcanvas, scrollspy, pagination), forms with validation, tables with rowspan and colspan, SVG, image maps, transforms, transitions, keyframes, gradients, media queries.
- Python subject: own logic at a real scale, with real data, not one line that calls a library. The teacher suggested Django. Neither teacher limits which tools can be used.
- When explaining it to the Python side, start with the song connecting, not the live sync.

## Decided by the user

1. Friends are far apart, each on their own phone or laptop. Everyone hears the same second, and someone who joins late lands at the right spot.
2. A friend group that stays, with its members and past sessions.
3. Guests join by link with just a nickname. People who want to stay in the group make an account.
4. Each friend has one song waiting at a time.
5. The app adds at most 2 songs between two picks, one known and one new. It shows which singer or composer links them.
6. Half the room can skip a song the app added. A friend's own pick can only be skipped by that friend. After a skip, the app finds another way.
7. Chat messages stick to the moment in the song, for example 1:12. Also wanted: replies, reactions, typing, and who is online.
8. When nobody picks, the music continues with songs everyone picked before, taking turns.
9. Alone: connect any two songs and listen to the way between them.
10. Alone: replay a past session with its chat.
11. A listening stats page.

Extras, only after the main app works, in this order:

1. Import a playlist from a YouTube link.
2. Smooth song changes: fade out, a short sound of our own, fade in. Real automix can only work on free songs, on its own page.
3. Public sessions, where strangers can listen and send emojis but can't type or pick songs.

Spotify playlist import can come after those, for the user and at most 5 friends. The user cares about these extras, so don't quietly drop them.

Cut: voice chat, channels and roles, one speaker for everyone, buying song files, real mixing of famous songs.

## Suggested, waiting for the user's OK

- Move playlist import into the main app and replay to the extras. A new group has no history, so without an import the app can't tell which songs they know. An import also gives video ids without using up searches.
- Keep one full round (everyone's pick once) under about 30 minutes. Play the picks in the order that fits best, and add songs only where there is time.
- The "half the room" skip rule breaks with two people. Instead: someone presses skip, the others get 10 seconds to press keep, and a tie keeps the song.
- If two songs can't be connected with 2 added songs, play the pick anyway and say there is no direct link.
- Never repeat a song in a session.
- One Join button, because browsers block sound until the person taps.
- Leave typing and replies until the core works.
- Fill the stats page with things only this app knows: the singer who connects two friends most, whose picks get skipped most, songs someone found because of a friend.

## What was tested on 23 December

| Test | Result |
| --- | --- |
| 14 famous songs, mostly Hindi and Punjabi, in our own page through YouTube's player | All 14 played, starting in 0.4 to 2.5 seconds. No ads that time. |
| Two tabs on one laptop, the second joining late | Both about 0.03 seconds from the shared clock after one small correction |
| Connecting songs, using 2,554 songs and 1,120 people from Apple's free search | 96% of the songs are connected. Finding a way took 3 to 32 milliseconds. |
| Added songs needed between two popular songs | none 6%, one 33%, two 40%, three 15%, four 5%, no link about 1% |
| 25 skips, across 9 pairs of songs | Another way was found every time |
| Simulated: 5 friends, 4-minute songs | Always adding 2 songs: 60 minutes per round. With the 30-minute limit and the best order: 28 minutes, and 2.4 of 5 song changes linked. |
| Songs made together by 10 pairs of artists, in MusicBrainz | 8 pairs have some, 1 has none, 1 got no answer |
| Matching YouTube video titles to songs | 11 of the 11 songs that were in the test data |

How connecting worked: two songs are neighbours if they share a person. The search was Dijkstra, where each step costs 1 plus a little extra for less popular songs. The test scripts were throwaway and are not in the repo.

Not tested yet:

- Ads. If one friend gets an ad and the others don't, that friend falls behind. This is the biggest risk, so test it on two real phones before designing the sync.
- Two real devices, and college Wi-Fi.
- The full MusicBrainz data.

Problems seen in the data:

- The same few artists (Arijit Singh, Ed Sheeran, Shreya Ghoshal) link almost everything.
- Two songs can share a singer and still sound nothing alike.
- Some years are wrong. Apple lists Lag Ja Gale as 1949, but the film came out in 1964.
- One artist can be spelled several ways, and duos like Vishal-Shekhar get split in two.

## Limits of the services

YouTube, which plays the songs:

- The player must be visible, at least 200x200 pixels, with nothing on top of it. Only one auto-playing player per page.
- No hidden or background playing, so a phone's screen has to stay on.
- The audio can't be separated or changed, so there is no real crossfade. Ads can't be blocked or skipped.
- 100 searches a day for the whole app. Reading a playlist or video details costs 1 of 10,000 daily units per request, for up to 50 videos.
- Saved YouTube data has to be refreshed or deleted within 30 days. The rules don't mention an exception for video ids.
- No new statistics made from YouTube's data. The stats page must use our own data, with a clear label if it sits next to YouTube's.

MusicBrainz, which knows who made each song:

- Open data. The core data is public domain (CC0) and can be downloaded.
- The live API refused many requests when we went faster than about 1 per second, and searching by artist mostly returns solo songs. Use the download.

Others:

- Spotify: only the app owner plus 5 people can log in. Its rules ban mixing its songs, combining it with another service, and building taste profiles from its data. Copying over the song names from a user's own playlist is allowed.
- Apple search: free and good for tests. Its 30-second previews may only be used to promote a song next to a store link.
- ListenBrainz: works without a key, but knows too little about Indian songs to tell which ones are famous.
- Not useful here: Deezer (closed in India), SoundCloud (the key needs a paid account), Audius (mostly covers for Indian music), downloading from YouTube (against its rules).
- Django 6.1 with Channels 4.3 and Daphne 4.2 has ready builds for Python 3.14 on Windows. Nothing is installed yet.

Sources: [YouTube policies](https://developers.google.com/youtube/terms/developer-policies), [YouTube player rules](https://developers.google.com/youtube/terms/required-minimum-functionality), [YouTube quota](https://developers.google.com/youtube/v3/determine_quota_cost), [Spotify policy](https://developer.spotify.com/policy), [Spotify access tiers](https://developer.spotify.com/personal/documentation/web-api/concepts/access-tiers), [MusicBrainz licence](https://musicbrainz.org/doc/About/Data_License), [MusicBrainz download](https://musicbrainz.org/doc/MusicBrainz_Database/Download), [Apple search](https://performance-partners.apple.com/search-api)

## How the user likes to work

- Short messages, plain words, one step or one question at a time.
- Ask design questions as small real situations with real song names, like "a friend adds 15 songs in a row, what happens?" Give your own pick each time. Don't make up terms.
- Check facts yourself instead of asking, and say clearly what is tested and what isn't.
- "It already exists" is not a reason to drop an idea.
- If something they want isn't possible, offer the honest smaller version.
- They want to learn backend properly and be able to explain everything. For Python logic, give the plan and a hint and let them write it. Teach new syntax directly.
- Strongest in Python and Java, so go slower with JavaScript.
- Commit only when asked. Commit messages are short, lowercase and plain.

## Do this first

1. Ask for the rest of their ideas, including the UI ideas. They said the current list isn't even half of what they imagined. Messy is fine. Don't suggest UI ideas before hearing theirs.
2. Sort every idea into first version, if there's time, or later. Delete nothing. Keep the first version small enough to finish by February.
3. Go through the suggested changes above, one at a time.
4. Lock the list and write the one-line title before 30 December.
5. Test ads and sync on two real phones.
6. Then design the system piece by piece: song data, song connecting, sessions and sync, queue and skipping, chat, accounts, pages.

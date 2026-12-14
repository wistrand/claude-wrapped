# Research: how Spotify Wrapped presents data

What was learned about the format, and how each point maps to this page. "Sourced" items
come from the references at the end. "Observed" items describe the format as commonly
seen and were not confirmed against a source during this research.

## Contents
- Format
- Making numbers interesting
- Visual style
- What this page does differently
- Sources

## Format

| Technique                                                               | Basis    | Here                                          |
|-------------------------------------------------------------------------|----------|-----------------------------------------------|
| Vertical 9:16 cards, so screenshots fit phone stories uncropped         | Sourced  | `#stage` is a 9:16 container                  |
| A few seconds of animation that settle into a still frame worth sharing | Sourced  | reveal animations end in a static layout      |
| Story navigation: progress segments, tap to advance, hold to pause      | Observed | `#progress`, pointer handlers in the template |
| One idea per card                                                       | Observed | each slide has one hero number or one list    |
| A final summary card that compresses the year into one image            | Observed | last slide                                    |

## Making numbers interesting

| Technique                                                                               | Basis    | Here                                       |
|-----------------------------------------------------------------------------------------|----------|--------------------------------------------|
| Identity over statistics: data becomes a type you are (Listening Personality with 16 types in 2022, Audio Aura color profile in 2021) | Sourced | the persona slide and its aura gradient |
| Countdown reveals: a top five that builds to number one                                 | Observed | `toplist()` reveals rank 5 first           |
| Superlatives: your peak, your biggest day, your longest streak                          | Observed | peak hour, busiest day, streak             |
| Relatable comparisons that give scale to a large number                                 | Observed | tokens as novels and as War and Peace      |
| Second person, conversational, slightly teasing copy                                    | Observed | slide copy; rules in CLAUDE.md Conventions |
| Setup and payoff on each card: a teasing line first, then the number, then a punchline | Observed | `hook()` and `line()` on every slide |
| Gamified artifacts (2026: trading cards for top artists, a receipt for the methodology) | Sourced  | the habits slide is a receipt              |
| Format changes from card to card so the next one is not predictable                     | Observed | seeded random variants in `build()`        |

## Visual style

| Technique                                                                                   | Basis    | Here                                          |
|---------------------------------------------------------------------------------------------|----------|-----------------------------------------------|
| A custom typeface used from ultra-bold to condensed (Spotify Mix, 2024)                     | Sourced  | system sans at weight 900 with tight tracking |
| Bright palettes, playful layouts, animation (2024)                                          | Sourced  | six two-tone themes with one accent each      |
| A new look each year; 2025 was a "visual mixtape" with analog textures, cutouts and doodles | Sourced  | flat geometric shapes; no texture             |
| Type as the main graphic: the number is the picture                                         | Observed | `.hero` sizes                                 |

## What this page does differently

- No comparison with other users ("top 1% of listeners"). There is no population data, and inventing one would be false.
- Charts follow data-visualization practice where it does not fight the style: single-series bars and a single-hue calendar, text in the text color, hover tooltips on marks.
- An own palette and system fonts. No Spotify trademarks.

## Sources

- Fast Company, "Spotify Wrapped 2026: inside the design": https://fastcompany.com/91650768/spotify-wrapped-2026-inside-the-design
- Fast Company on the 2024 design and Spotify Mix: https://www.fastcompany.com/91239913/spotify-wrapped-2024-music-evolution
- Spotify Newsroom, Wrapped 2022 creative direction: https://newsroom.spotify.com/2022-11-30/marie-roenn-global-group-creative-director-works-across-spotify-to-bring-wrapped-2022-to-life/
- Spotify Newsroom, "How your Wrapped is made" (2025): https://newsroom.spotify.com/2025-12-03/how-your-wrapped-is-made/
- UX Collective, "Spotify Wrapped: a UX review" (2023 edition): https://uxdesign.cc/spotify-wrapped-a-ux-review-ed8ee19bac2e
- UX Collective, "Why is Spotify Wrapped so popular": https://uxdesign.cc/why-is-spotify-wrapped-so-popular-5c503e79a3ee
- It's Nice That on the 2023 campaign identity: https://www.itsnicethat.com/features/spotify-wrapped-campaign-identity-2023-graphic-design-301123

Only search summaries of these pages were read, not the full articles.

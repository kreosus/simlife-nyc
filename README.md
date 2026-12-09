# SimLife NYC

An original 18+ browser life sim set in a stylized New York City. Rent is due every Friday, the subway is usually on time, and the city never sleeps.

Version 0.1 is a single-player preview of the core loop. Multiplayer, real payments and server-side moderation sit behind interfaces so they can be wired next.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # game rule tests (Node 22+)
npm run build      # production build
```

Deploy: import the repository in Vercel. Without environment variables the game runs in browser-only guest mode.

### Accounts and server saves (Supabase)

1. Create a Supabase project and run `supabase/migrations/*.sql` (SQL editor, or `supabase db push`). It creates `profiles` and `saves`, both locked to their owner with row-level security.
2. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key. Add the same two variables in Vercel (Production and Preview).
3. In Supabase, Authentication > URL Configuration: set Site URL to the production URL and add `https://*-magk-solutions.vercel.app/**` and `http://localhost:3000/**` to Redirect URLs, so confirmation and sign-in links come back to the game.
4. Optional: enable the Google provider in Supabase Auth, then set `NEXT_PUBLIC_AUTH_GOOGLE=1`.

Signed-in players save to `localStorage` every few seconds and to the server at most every 15 seconds and whenever the tab is hidden. On the first sign-in from a device, an existing guest life is uploaded to the account. Guests can upgrade from Settings and keep their life.

## What's in v0.1

- **Accounts:** email and password sign-up with an 18+ declaration and community rules, sign-in links, optional Google, and server saves on Supabase. Guest play still works and can be upgraded to an account later.
- **Character creation:** body type, skin tone, hairstyle and color, outfit style; 2 to 3 traits; a Big Dream; the background lottery (Trust Fund vs From the Bottom).
- **Six needs:** Hunger, Energy, Fun, Social, Hygiene, Bladder decay every game hour. Mood affects job pay; critical needs block shifts; accidents and passing out happen.
- **Housing and rent:** nine homes from a shelter bed to a Midtown penthouse. Rent and loan payments charge every Friday at 9 AM; late fees; eviction after three missed weeks.
- **Jobs:** 20 careers with 5 levels each, promotions gated by shifts and skills, tips, plus side hustles (busking, sneaker flips, tutoring).
- **Free walking:** your character walks the map in real time with the on-screen control pad (phones), arrow keys or WASD, or tap-to-walk. Water blocks you; cross on the Brooklyn, Williamsburg, Queensboro or Triborough bridges. Walk up to a place to go in. The camera follows you, and other players glide between places on their daily routines.
- **Map and transport:** stylized five-borough map with 43 places, subway lines and billboards. Walk, subway, bus or taxi with different time and cost; subway delays, rush hour and weather surge.
- **Phone hub:** Jobs, Messages, Bank, Property, Map, Shop, Food delivery, Big Apple 100 leaderboard, The Stoop news feed, Invite, Me, Settings.
- **Simulated city:** 40 simulated players follow daily schedules, show up at venues, chat and emote, and fill the leaderboard.
- **Safety:** chat filter blocks slurs, phone numbers, emails and offers to trade City Bucks for real money; report and mute; transfers are capped and locked for new characters.

Time: at 1x, one real minute is one game hour. Each game week is one calendar month, so seasons and weather turn as you play.

## Code map

| Path | What it is |
| --- | --- |
| `lib/game/engine.ts` | All game rules as pure functions (no React, no browser APIs) so the server can reuse them |
| `lib/game/types.ts`, `lib/game/city.ts` | Game state and the city-package shape |
| `lib/game/data/nyc.ts` | New York: places, homes, careers, actions, traits, dreams, subway, billboards, slang, headlines |
| `lib/services/` | Interfaces plus local stand-ins: `auth`, `multiplayer`, `payments`, `moderation`. Swap implementations in `services/index.ts`. `cloud.ts` + `supabase.ts` hold sign-in and server saves |
| `supabase/migrations/` | Database schema: `profiles`, `saves`, row-level security |
| `components/` | Screens: age gate, creation, game screen, map, phone and apps |
| `tests/engine.test.ts` | Rule tests: rent, eviction, jobs, promotions, travel, purchases, transfers, chat filter |

## Adding a city

Write another `CityPackage` (see `lib/game/city.ts`) and register it in `CITIES` in `engine.ts`. The engine and screens read everything from the package.

## Next up

1. v0.2: real sign-in and server-side saves (done). Still to do: a server-checked money ledger, so saves can't be edited to add cash.
2. v0.3: shared city over a realtime server (rooms per neighborhood), chat, friends, live leaderboard, moderation queue.
3. v0.4: dating, crews, parties, community events.
4. v0.5: live currency packs through a payment provider webhook, billboard campaigns, property, cars.

Design doc: see the project thread.

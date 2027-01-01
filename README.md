# Moon Colony

A browser city-building game about the first town on the Moon.
This version covers the 5 × 5 colony with its eight starting buildings, up to the first dome expansion to 7 × 7.
Every building can be upgraded to level 3 on its own plot.

- `frontend/` – Angular 21, with the 3D colony drawn in Three.js
- `backend/` – Java 21 and Spring Boot; holds the game rules and saves every change
- Database – Postgres, meant to run on [Neon](https://neon.com)

## Play on your computer

You need Java 21, Maven and Node 22. No database has to be installed.

```sh
cd backend && mvn spring-boot:test-run     # starts the server with its own Postgres
cd frontend && npm ci && npm start         # in a second terminal
```

Then open http://localhost:4200. Saved games stay in `backend/.local-db`.

## Use Neon

In the Neon console choose **Connect**, pick **Java**, and copy the connection string. Then:

```sh
cd backend
export DATABASE_JDBC_URL='jdbc:postgresql://<host>/<database>?user=<user>&password=<password>&sslmode=require&channelBinding=require'
mvn spring-boot:run
```

The tables are created on the first start. Keep the string out of the repository, because it holds the password.

## Where things are

| What | Where |
| --- | --- |
| Every number in the game | `backend/src/main/resources/balance.json` |
| Which buildings and dome sizes this version offers | `moon.release` in `backend/src/main/resources/application.yaml` |
| Rules: a day, building, upgrading, demolishing, expanding | `backend/src/main/java/com/mooncolony/rules/ColonyRules.java` |
| Building models | `frontend/src/app/scene/building-models.ts` |
| City Hall and its rocket | `frontend/src/app/scene/city-hall.ts` |
| Opening scene: landing, unfolding, closing the dome | `frontend/src/app/scene/landing.ts` |
| Materials and their textures | `frontend/src/app/scene/kit.ts`, `frontend/src/app/scene/textures.ts` |
| Dome and its expansion | `frontend/src/app/scene/dome.ts` |
| Texts in Slovak and English | `frontend/src/app/game/texts.ts` |

Neighbours, colonists' needs, placement bans and upgrade conditions are data in `balance.json` too. The server tells the
browser what a building would do on each plot (`GET /api/colonies/{id}/plots/{type}`).

The browser holds no rules. It asks the server for each new day and shows the answer, so the game waits if the server
cannot be reached. A colony belongs to the browser that started it, because there are no player accounts yet.

The backend tests replay games recorded from the balance simulator. After changing a number in `balance.json`, check the
balance with `python3 balance/simulate.py backend/src/main/resources/balance.json` and record the games again with
`python3 balance/record_trace.py`.

## Pictures

All models and textures are made in code, except the Earth (`frontend/public/earth.jpg`), a smaller copy of NASA's
public domain [Blue Marble](https://visibleearth.nasa.gov/collection/1484/blue-marble). The game opens with a menu,
and a new game starts with the landing; players who ask their system for reduced motion go straight to the colony.

## Checks

```sh
cd backend && mvn verify
cd frontend && npx ng test --watch=false && npx ng build
```

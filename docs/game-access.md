# Spilltilgang

[phareim.no/admin](https://phareim.no/admin) bruker Petters eksisterende Reader-innlogging. Søk etter brukernavnet fra Check In og slå på eller av Mini World og Lag Din Figur hver for seg. Endringen lagres straks. Spilleren kan laste siden på nytt for å få opp nye spill.

- Spillkontoer starter uten disse tilgangene. De gir ingen Reader-, VIP- eller adminrettigheter. Reader-brukere beholder sine eksisterende spillrettigheter. Begge spillene er fortsatt bare åpne i Norge.
- Administrasjonen bruker en ny Reader-sesjonssjekk for hver forespørsel og krever Petters faste bruker-ID. Navn, e-post, familieflagg og spillkonto påvirker aldri adminrettigheten. Liste og søk viser bare spillkontoenes brukernavn, ID og tilganger.
- `GET /api/admin/users` tar `q` og `offset` og gir opptil 50 rader. `POST /api/admin/access` tar JSON med `id`, `service` og `allow` fra den eksakte nettadressen https://phareim.no. `game_grants` i D1 knytter tilgang til konto-ID. Fjerning av tilgang beholder lagringer.
- `server/utils/account.ts` sjekker rettigheter for lagringer og Mini World-API-et. Tilbaketrekking gjelder fra neste serverkall. En åpen flerspillerforbindelse sjekkes på nytt ved neste tilkobling.
- Testene i `tests/miniworld-admin.test.mjs` bruker lokal SQLite og simulerte Reader-sesjoner. Den 1. januar 2027 ble siden prøvd i Chromium ved 375×667 og 1000×700 med simulerte kontoer.

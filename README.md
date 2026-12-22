# Julekampen

Familiekamp for julaften. Én person lager kampen, resten blir med fra mobilen med QR-kode eller fire siffer. 20 korte oppgaver, pall etter hver, og siste oppgave teller dobbelt.

**Spill:** https://oscarjacobsen.no/julekampen/

- Registrering med navn, figur eller selfie med filtre (ansiktssporingen kjører på mobilen).
- Tre vanskelighetsgrader: 3–6 år (leses høyt, svar med bilder), 7–12 år og voksen.
- Plass til opptil 250 spillere. I store kamper får hver mobil bare toppen av lista og åtte tegninger å stemme på.
- Egne spørsmål om familien, tegnekonkurranse med avstemning, og visning på storskjerm.
- Selfier og tegninger går bare mellom enhetene i kampen. De lagres ikke på noen server.

## Teknikk
Ren HTML, CSS og JavaScript uten byggetrinn. Verten sin nettleser styrer kampen (`js/host.js`). `js/net.js` kobler enhetene direkte (PeerJS/WebRTC) og bruker åpne MQTT-tjenere som reserve, med ende-til-ende-kryptering. Oppgavene ligger i `js/games/`, spørsmålene i `js/content.js`.

Kjør lokalt med `python3 -m http.server`, test med `npm test`. Push til `main` publiserer.

Tredjepart: PeerJS (MIT), qrcode-generator (MIT), MediaPipe Tasks Vision (Apache 2.0), skriftene Lilita One og Nunito (SIL OFL 1.1).

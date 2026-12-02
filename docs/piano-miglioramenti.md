# Piano di miglioramento – Komoot GPX Export

Stato di partenza: v0.2.2 (`feature/quick-add`). Ogni punto si implementa su un branch dedicato, con una PR separata.
Ogni nuova stringa dell'interfaccia va aggiunta in tutte e 5 le lingue (`src/_locales/{en,it,es,de,fr}`).

## Stato (2 dic 2026)

Tutti i punti sono implementati in PR impilate (ognuna parte dal branch della precedente), da unire in ordine:

| Punto | PR | Note |
|---|---|---|
| 0.A Pulizie, pnpm | #7 | |
| 0.B esbuild, moduli puri | #8 | + test end-to-end Playwright |
| 0.C Test unitari, CI | #9 | |
| 1.1 Timestamp | #10 | verificato su un tour registrato pubblico |
| 1.4 Nomi file | #11 | |
| 1.2 Metadati GPX | #12 | modello di tour comune |
| 1.3 Waypoint | #13 | |
| 2.1 URL senza polling | #14 | |
| 3.0 Impostazioni | #15 | |
| 3.5 Statistiche, profilo | #16 | |
| 3.1 Unico file | #17 | ZIP escluso |
| 3.2 Collection | #18 | `MAX_TRACKS` = 100 |
| 3.3 Formati | #19 | KML escluso |
| 3.4 Popup | #20 | |
| Link alla pagina Komoot | #22 | richiesta dopo la prova manuale |
| Unità di misura | #23 | "Come su Komoot" legge `kmtx.session.metric` dalla pagina |
| 2.2 Fetch dal background | – | non implementato: il popup legge l'API da una pagina dell'estensione con i cookie; resta da verificare con un utente loggato su un tour privato |

## Fatti verificati sull'API (2 dic 2026)

Verifiche fatte con richieste reali su `api.komoot.de/v007`:

- **Coordinate** (`/tours/<id>/coordinates`, `/smart_tours/<id>/coordinates`): `items[] = { lat, lng, alt, t }`. `t` è un **offset in ms dal primo punto** (0, 4078, 7747 … 9945557, mentre `duration` vale 9945 s). Non è mai un epoch.
- **Metadati** (`/tours/<id>/`, `/discover_tours/<id>`): `name`, `type` (`tour_planned` / `tour_recorded`, presente solo su `/tours/`), `date` (ISO), `sport`, `distance` (m), `duration` (s), `elevation_up`, `elevation_down`, `path[]` (punti di passaggio `{ index, location }`), `_links.timeline.href`. In `discover_tours` il tipo si legge da `source`, una stringa JSON (`"type":"smart_tour"` oppure `"tour_planned"`).
- **Timeline** (`/tours/<id>/timeline/`): risposta paginata (`page`), con `_embedded.items[]` di tipo `poi` (con `reference.location`) e `highlight` (con `reference.mid_point` / `start_point`, `name`, `sport`). Funziona anche per gli smart tour.
- **Collection** (`/collections/<id>`, `/collections/<id>/compilation/`): `compilation` è paginata (`size` 24, con `totalElements` e `totalPages`). Gli elementi hanno `id`, `type` (`tour_planned`, …) e `name`, e possono includere highlight da scartare. La pagina web `/collection/<id>/…` è SSR e contiene i link `/coordinates` dei tour.

---

## Fase 0 – Fondamenta

### 0.A Pulizie rapide
- **Obiettivo**: eliminare le piccole incongruenze del repo.
- **Interventi**:
  - un solo gestore di pacchetti. Oggi `package-lock.json` è tracciato, mentre `pnpm-lock.yaml` e `pnpm-workspace.yaml` no. Decisione: npm (cancello i file pnpm) oppure pnpm (cancello `package-lock.json` e aggiungo `packageManager` in `package.json`);
  - README: togliere "minimal scaffold" e la sezione "Current assumptions", descrivere le funzioni reali, rimandare a `DOCUMENTATION.md`;
  - correggere la `description` in `package.json`, che dice ancora "scaffold".
- **Verifica**: `npm run build` va a buon fine.
- **Stima**: 30 min.

### 0.B Bundler e moduli puri
- **Obiettivo**: poter dividere `content.js` (2529 righe) e importare le funzioni pure nei test e in un futuro popup.
- **Vincolo**: in MV3 i content script non possono essere moduli ES. Serve quindi un bundle IIFE.
- **Approccio**:
  1. aggiungere `esbuild` (devDependency) a `scripts/build.mjs`: `src/content/index.js` → `dist/<target>/content.js` (formato `iife`, nessuna minificazione, così le recensioni AMO restano leggibili; sourcemap solo in dev);
  2. copiare così come sono gli altri file (`background.js`, `page-hook.js`, css, `_locales`);
  3. estrarre per prime le funzioni pure, senza DOM né stato:
     - `src/lib/gpx.js`: `buildGpx`, `escapeXml`, `normalizeTrackPoints`, `toIsoTime`;
     - `src/lib/filename.js`: `buildFileName`;
     - `src/lib/tour-ref.js`: `parseTourIdInput`, `buildReferenceFromTourId` (riceve `pageUrl` come parametro invece di leggere `location`), `extractDiscoverTourId`, `parseCoordinatesUrl`, `readShareToken`, `withShareToken`;
     - `src/lib/inline-data.js`: `readStringLiteral` e il parsing di `kmtBoot.setProps`;
  4. dividere il resto per responsabilità: `ui/` (widget, drag, modale, liste), `storage.js`, `discovery.js`, `download.js`. Si può fare in un secondo momento, a passi piccoli.
- **AMO**: con codice bundlato Mozilla chiede il sorgente. Il build deve restare riproducibile (`npm ci && npm run build`), e va documentato nel README e nelle note per il revisore.
- **Verifica**: l'estensione caricata da `dist/chrome` e `dist/firefox` si comporta come prima (smoke test manuale su `/tour/<id>`, `/discover?focusedTour=…`, "+ ID", history).
- **Stima**: 2-3 h per i passi 1-3; il passo 4 a parte.

### 0.C Test e CI
- **Obiettivo**: rete di sicurezza per tutte le fasi successive.
- **Approccio**:
  - `node --test` (nessuna dipendenza) su `src/lib/*`, con fixture JSON vere salvate in `test/fixtures/` (coordinate e metadati di un tour pianificato, di uno smart tour, di un tour registrato e una pagina di timeline);
  - casi da coprire: `parseTourIdInput` (id nudo, `e`-id, link `/tour/`, `focusedTour`, `share_token`, input non validi), `buildGpx` (XML ben formato, escape, ordine degli elementi secondo lo schema GPX 1.1), `buildFileName` (emoji, nomi riservati Windows, lunghezza), `toIsoTime` / calcolo dei tempi (vedi 1.1);
  - validazione XSD opzionale con `xmllint --schema gpx.xsd` in CI;
  - GitHub Actions `.github/workflows/ci.yml`: `npm ci` → `npm test` → `npm run build` → `web-ext lint --source-dir dist/firefox`, su push e PR verso `main`.
- **Dipende da**: 0.B (passo 3).
- **Stima**: 2 h.

---

## Fase 1 – Correttezza del GPX

### 1.1 Timestamp reali
- **Problema**: `toIsoTime` ([content.js:2313](../src/content.js)) scarta tutti i valori sotto 1e9. Siccome `t` è un offset, nessun GPX contiene `<time>`.
- **Approccio**:
  - `normalizeTrackPoints(items, { startTime })`: se `startTime` è valido, `time = new Date(startTime + t).toISOString()`; senza `startTime` niente `<time>`;
  - `startTime = Date.parse(metadata.date)`. `downloadTrack` scarica già i metadati in parallelo; nel fallback inline si usano `tour.date` e `tour.type` di `page._embedded.tour`;
  - aggiungere il tempo anche in `<metadata><time>`.
- **Decisione da prendere**: per i tour **pianificati** e gli smart tour i tempi sono stimati da Komoot. Se li emettiamo, Strava e Garmin Connect possono trattare il file come un'attività svolta. Proposta: tempi solo per `tour_recorded`, con un'opzione per includerli anche nei pianificati (vedi 3.0).
- **Da verificare**: provare su un tour registrato vero che `date` corrisponda all'inizio della registrazione e che `t` sia sempre un offset.
- **Test**: fixture del tour registrato → primo `<time>` uguale a `date`, ultimo uguale a `date + t_max`.
- **Stima**: 1-2 h.

### 1.2 Metadati più ricchi
- **Approccio** (rispettando l'ordine dello schema GPX 1.1):
  - `<metadata>`: `name`, `desc` (es. "59,6 km · ↑555 m · ↓555 m · Bici da corsa"), `link` (con `<text>`), `time`, `bounds` (calcolati dai punti);
  - `<trk>`: `name`, `desc`, `link` (`master_share_url`, se c'è), `type` (lo `sport` di Komoot, valore grezzo, es. `racebike`);
  - `creator="Komoot GPX Export <versione>"`, con la versione presa da `runtime.getManifest()`.
- **Nota**: la `desc` va tradotta tramite i18n; le unità sono sempre metriche.
- **Stima**: 1 h.

### 1.3 Waypoint da highlight e POI
- **Approccio**:
  - dopo i metadati, scaricare `_links.timeline.href` e seguire la paginazione (`_links.next`) fino a un tetto, per esempio 5 pagine;
  - mappare `highlight` → `<wpt>` con `mid_point` (o `start_point`), `name`, `type` = `Highlight`; mappare `poi` → `<wpt>` con `location`, `name`, `type` = `POI`;
  - mettere i `<wpt>` prima di `<trk>`, come vuole lo schema;
  - in caso di errore la timeline viene saltata e il download prosegue.
- **Opzione**: "Includi highlight come waypoint" (attiva di default; vedi 3.0).
- **Stima**: 2 h.

### 1.4 Nome file robusto
- **Problemi**: `slice(0, 251)` lavora in unità UTF-16 e può spezzare un'emoji; non rimuove caratteri di controllo, punti o spazi finali, né i nomi riservati di Windows (`CON`, `NUL`, …); se `downloads.download` rifiuta il nome si passa in silenzio al link `<a>`.
- **Approccio**:
  - tagliare per code point (`Array.from(name)`) a circa 150 caratteri, per stare lontani dai limiti di percorso;
  - rimuovere `\u0000-\u001f` e `\u007f`, i punti e gli spazi in testa e in coda;
  - se il nome è riservato, aggiungere il prefisso `_`;
  - se il background segnala `Invalid filename`, riprovare con `komoot-tour-<id>.gpx` prima di ricorrere al link.
- **Stima**: 1 h, test compresi.

---

## Fase 2 – Robustezza tecnica

### 2.1 Rilevare i cambi di URL senza polling
- **Problema**: `setInterval(check, 500)` ([content.js:124](../src/content.js)) gira sempre, anche a scheda in background.
- **Approccio**:
  - in `page-hook.js`, intercettare `history.pushState` e `history.replaceState` ed emettere `komoot-gpx:url-change` con lo stesso bridge `postMessage`;
  - dove esiste, usare `navigation.addEventListener("navigate")`;
  - nel content script `check()` parte su quell'evento e su `popstate`;
  - tenere un polling di riserva lento (5 s, sospeso quando `document.hidden`), che serve anche a riconoscere il contesto invalidato.
- **Rischio**: se Komoot cambia l'URL prima che il hook sia iniettato, se ne accorge il controllo iniziale `check()`.
- **Stima**: 1-2 h.

### 2.2 (Opzionale) Fetch dal background
- **Ipotesi da verificare prima (spike di 30 min)**: le richieste dal service worker con `host_permissions` e `credentials: "include"` permettono di scaricare i tour **privati dell'utente loggato** senza `share_token`. Oggi in Chrome la fetch del content script usa l'origine `www.komoot.com` e non invia i cookie di `api.komoot.de`.
- **Se lo spike va bene**: aggiungere il messaggio `komoot-gpx:fetch-json` nel background; il content script lo usa con fallback alla fetch diretta.
- **Se non porta benefici**: lasciare tutto com'è e annotarlo in `DOCUMENTATION.md`.

---

## Fase 3 – Funzionalità

### 3.0 Pannello impostazioni (prerequisito di 1.1, 1.3, 3.1 e 3.3 per le opzioni)
- Icona ⚙ nell'header del widget, che apre una vista "Impostazioni" accanto a Saved e History.
- Preferenze salvate in `storage.local` (`komootGpxSettings`), sincronizzate tra le schede come le liste:
  - `timesForPlanned` (bool, default off);
  - `includeWaypoints` (bool, default on);
  - `format` (`gpx-track` | `gpx-track-route` | `tcx`, default `gpx-track`);
  - `downloadAllMode` (`separate` | `merged`, default `separate`).
- **Stima**: 2-3 h (UI, i18n, persistenza).

### 3.1 "Scarica tutto" in un unico file
- **Approccio**: modalità `merged` → un solo GPX con un `<trk>` per tour (e i relativi `<wpt>`), chiamato `komoot-<n>-tracks-<YYYY-MM-DD>.gpx`. I tour che falliscono vengono saltati e contati nello stato, come oggi.
- **ZIP**: lo escluderei per ora, perché servirebbe una libreria (es. `fflate`) per un vantaggio marginale. Da riconsiderare se gli utenti lo chiedono.
- **Stima**: 1-2 h.

### 3.2 Esportare una collection
- **Approccio**:
  - su `/collection/<id>` il widget mostra il pulsante "Aggiungi la raccolta (N tour)";
  - si chiama `GET /v007/collections/<id>/compilation/?page=k` per tutte le pagine e si tengono solo gli elementi con `type` che inizia per `tour_`;
  - per ogni tour si costruisce il riferimento `tours/<id>` con il `name` già noto (nessuna richiesta di metadati aggiuntiva) e lo si aggiunge alla lista Saved;
  - fallback: i link `/coordinates` presenti nell'HTML SSR, per le collection già renderizzate.
- **Limiti**: `MAX_TRACKS` vale 40 e una collection può superarlo. Proposta: portarlo a 100 (lo storage regge) e, se si supera comunque, avvisare con "aggiunti i primi N".
- **Collection private**: 401/403 → messaggio dedicato. Lo spike 2.2 può migliorare questo caso.
- **Stima**: 3 h.

### 3.3 Formati di esportazione
- **GPX traccia + percorso**: oltre a `<trk>`, un `<rte>` con i soli punti di passaggio di `metadata.path` (inizio, via, fine), che i navigatori Garmin e Wahoo ricalcolano. Usare tutti i punti traccia come `rtept` sarebbe controproducente.
- **TCX Course** (Garmin): `<Courses><Course>` con `<Track><Trackpoint>` (posizione, altitudine, `DistanceMeters` cumulativa, `Time` anche sintetico, perché TCX lo richiede) e i `<CoursePoint>` dagli highlight.
- **KML**: priorità bassa, si fa solo se richiesto.
- **Struttura**: `src/lib/formats/{gpx,tcx}.js` con un'interfaccia comune `build(tour) → { filename, mime, content }`; il `tour` normalizzato (punti, metadati, waypoint, via) diventa il modello unico.
- **Stima**: 3-4 h.

### 3.4 Popup sull'icona della toolbar
- **Approccio**: `popup.html` + `popup.js` (bundle esbuild) che legge `komootGpxTracks` e `komootGpxHistory` da `storage.local` e mostra le liste con un pulsante Download. Scarica direttamente dal popup, che ha la `host_permission` su `api.komoot.de`, usando gli stessi moduli `lib/`. Così l'estensione funziona anche fuori da Komoot.
- **Dipende da**: 0.B; meglio dopo 1.x e 3.3, così il popup eredita i formati.
- **Nota mobile**: su Firefox Android il popup si apre dal menu delle estensioni; va provato.
- **Stima**: 3-4 h.

### 3.5 Statistiche e anteprima nella lista
- **Approccio**:
  - estendere il modello della traccia (`registerTrack` ricostruisce l'oggetto campo per campo, [content.js:1608](../src/content.js), quindi i nuovi campi vanno aggiunti lì) con `stats: { distance, elevationUp, sport, type }`, riempito da `ensureTrackName` (che diventa `ensureTrackDetails`) e dalla compilation delle collection;
  - riga meta: `ID 123 · 59,6 km · ↑555 m`;
  - profilo altimetrico (sparkline SVG) solo su richiesta, espandendo la voce: richiede le coordinate, da tenere in cache in memoria (non nello storage).
- **Migrazione**: le voci già salvate senza `stats` le recuperano in modo pigro alla prima visualizzazione.
- **Stima**: 2 h per le statistiche, +2 h per la sparkline.

---

## Ordine consigliato

| # | Punto | Dipende da | Motivo |
|---|-------|------------|--------|
| 1 | 0.A Pulizie | – | veloce, sblocca il lockfile |
| 2 | 0.B Bundler e moduli puri | 0.A | prerequisito dei test e del popup |
| 3 | 0.C Test e CI | 0.B | rete di sicurezza |
| 4 | 1.1 Timestamp | 0.C | bug con il maggior impatto per l'utente |
| 5 | 1.4 Nome file | 0.C | piccolo, isolato |
| 6 | 1.2 Metadati | 1.1 | stesso codice di `buildGpx` |
| 7 | 1.3 Waypoint | 1.2 | |
| 8 | 2.1 URL senza polling | – | indipendente |
| 9 | 3.0 Impostazioni | 1.1, 1.3 | dà le opzioni ai punti precedenti |
| 10 | 3.5 Statistiche | – | |
| 11 | 3.1 Unico file | 3.0 | |
| 12 | 3.2 Collection | 3.5 (stats) | |
| 13 | 3.3 Formati | 1.2, 1.3, 3.0 | |
| 14 | 3.4 Popup | 0.B, 3.3 | |
| – | 2.2 Spike fetch dal background | – | in qualsiasi momento; influenza 3.2 |

Le release si possono raggruppare così: **0.3.0** = fase 0 + fase 1; **0.4.0** = 2.1 + 3.0 + 3.5 + 3.1; **0.5.0** = 3.2 + 3.3 + 3.4.

## Decisioni prese (2 dic 2026)
1. Gestore di pacchetti: **pnpm**. In 0.A si cancella `package-lock.json`, si committano `pnpm-lock.yaml` e `pnpm-workspace.yaml`, si aggiunge `packageManager` in `package.json` e si aggiornano README e CI (`pnpm install --frozen-lockfile`).
2. Base dei branch: si unisce **prima `feature/quick-add` in `main`**, poi ogni punto parte da `main`.
3. Tempi: **solo per `tour_recorded`**. Per i pianificati c'è un'opzione in 3.0, spenta di default.
4. `MAX_TRACKS`: **100**. Oltre il limite si avvisa con "aggiunti i primi N".

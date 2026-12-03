# Generates store/LISTING.md: store texts for Firefox (AMO) and the Chrome Web
# Store in every supported language, and syncs the Chrome summary into
# src/_locales/<lang>/messages.json (extDescription = manifest "description").
#
# AMO:  summary = plain text, max 250 chars; description = limited Markdown
#       (bold, italic, links, lists, blockquote, code; no headings).
# CWS:  summary = manifest description, plain text, max 132 chars;
#       description = plain text (line breaks kept, no Markdown).
#
# Usage: python3 store/generate_listing.py
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))

REPO = "https://github.com/teo666/komoot-to-gpx-exporter"

L = {
"en": dict(
 cws_summary="Export Komoot tours to GPX or Garmin TCX in one click, with history, saved list, collections and waypoints. Runs in your browser.",
 summary="Export Komoot tours as GPX or Garmin TCX files in one click, with real times for recorded tours and highlights as waypoints. Keeps a history and a saved list, adds whole collections, and works on desktop and Firefox for Android.",
 intro="Komoot GPX Exporter adds a small floating panel to **komoot.com**. Open any public tour and export it as a standard **GPX** file, or as a **TCX** course, for your Garmin, Wahoo, phone or favourite route app.",
 features_t="Key features",
 features=[
  "**One-click export**: GPX 1.1 files named after the tour, with elevation, a summary (distance, climb, duration), the sport and a link back to the tour. Recorded tours keep their real timestamps.",
  "**Formats for every device**: plain GPX track, GPX track plus the planned route for navigation devices, or a TCX course for Garmin Connect and Garmin devices.",
  "**Highlights as waypoints**: the tour's highlights and points of interest are added to the file (you can turn this off).",
  "**Follows the tour you are looking at**: detects the open tour on discover maps, tour pages and smart tours, even when Komoot reopens it from its cache.",
  "**Automatic history**: every tour you open is listed in the *History* tab (up to 100), ready to download later.",
  "**Saved list**: collect up to 100 tours, with distance, climb and the elevation profile of the selected one. Download them one by one, all at once, or all in a single file. The list survives page reloads and syncs across open Komoot tabs.",
  "**Whole collections**: on a Komoot collection page, add all its tours to the saved list in one click.",
  "**Add by ID or link**: paste a komoot.com tour link or a tour ID. It is checked with Komoot first, with a clear message if the tour does not exist or is private.",
  "**Back to Komoot**: every saved tour links to its page on komoot.com, even after you close everything.",
  "**Toolbar popup**: your saved tours and history, downloadable from any page.",
  "**Your settings**: file format, units (like on Komoot, metric or imperial), waypoints, and Komoot's estimated times for planned tours.",
  "**Compact, draggable panel**: collapse it to a slim bar and drag it anywhere. Position, state and active tab are remembered.",
  "**Desktop and mobile**: Chrome and Firefox on desktop, and Firefox for Android with a touch-friendly panel.",
  "**5 languages**: English, Italiano, Español, Deutsch and Français, following your browser language.",
 ],
 how_t="How it works",
 how=[
  "Open a tour on komoot.com.",
  "Press **Add Trace** (or use **+ ID** to paste a link, or **+ Add the whole collection** on a collection page).",
  "Press **Download**, or **Download all** for the whole list. Choose the format and the other options with **⚙**.",
 ],
 privacy_t="Privacy",
 privacy=[
  "Files are built locally in your browser from Komoot's own data.",
  "No account, no analytics, no servers of ours: the extension only talks to komoot.com.",
  "History, saved list and settings stay in your browser's extension storage and never leave your device.",
 ],
 perms_t="Permissions",
 perms=[
  "*Download files*: to save the GPX and TCX files.",
  "*Storage*: to keep your history, saved list, settings and panel position.",
  "*Access to komoot.com and api.komoot.de*: to read the tour data you export.",
 ],
 source=f"Source code and issue tracker: [GitHub]({REPO})",
 disclaimer="_Komoot GPX Exporter is an independent project, not affiliated with or endorsed by komoot GmbH._",
),
"it": dict(
 cws_summary="Esporta i tour di Komoot in GPX o TCX Garmin con un clic: cronologia, lista salvata, raccolte e waypoint. Tutto nel browser.",
 summary="Esporta i tour di Komoot in GPX o TCX Garmin con un clic, con gli orari reali dei tour registrati e gli highlight come waypoint. Tiene cronologia e lista salvata, aggiunge raccolte intere e funziona su desktop e Firefox per Android.",
 intro="Komoot GPX Exporter aggiunge un piccolo pannello flottante su **komoot.com**. Apri un qualsiasi tour pubblico ed esportalo come file **GPX** standard, oppure come percorso **TCX**, per il tuo Garmin, Wahoo, telefono o la tua app di percorsi preferita.",
 features_t="Funzionalità principali",
 features=[
  "**Esportazione con un clic**: file GPX 1.1 con il nome del tour, con altitudine, un riepilogo (distanza, dislivello, durata), lo sport e un link al tour. I tour registrati mantengono gli orari reali.",
  "**Formati per ogni dispositivo**: traccia GPX, traccia GPX con il percorso pianificato per i navigatori, oppure percorso TCX per Garmin Connect e i dispositivi Garmin.",
  "**Highlight come waypoint**: gli highlight e i punti di interesse del tour vengono aggiunti al file (puoi disattivarlo).",
  "**Segue il tour che stai guardando**: riconosce il tour aperto sulle mappe di ricerca, sulle pagine dei tour e sugli smart tour, anche quando Komoot lo riapre dalla sua cache.",
  "**Cronologia automatica**: ogni tour che apri compare nella scheda *Cronologia* (fino a 100), pronto da scaricare in seguito.",
  "**Lista salvata**: raccogli fino a 100 tour, con distanza, dislivello e profilo altimetrico di quello selezionato. Scaricali uno alla volta, tutti insieme o tutti in un unico file. La lista resta dopo il refresh ed è sincronizzata tra le schede di Komoot aperte.",
  "**Raccolte intere**: sulla pagina di una raccolta Komoot, aggiungi tutti i suoi tour alla lista salvata con un clic.",
  "**Aggiunta tramite ID o link**: incolla un link a un tour di komoot.com o un ID. Viene prima verificato con Komoot, con un messaggio chiaro se il tour non esiste o è privato.",
  "**Ritorno a Komoot**: ogni tour salvato ha un link alla sua pagina su komoot.com, anche dopo aver chiuso tutto.",
  "**Popup nella barra degli strumenti**: tour salvati e cronologia, scaricabili da qualsiasi pagina.",
  "**Le tue impostazioni**: formato del file, unità di misura (come su Komoot, metriche o imperiali), waypoint e orari stimati da Komoot per i tour pianificati.",
  "**Pannello compatto e trascinabile**: comprimilo in una barra sottile e spostalo dove vuoi. Posizione, stato e scheda attiva vengono ricordati.",
  "**Desktop e mobile**: Chrome e Firefox su desktop, e Firefox per Android con un pannello pensato per il touch.",
  "**5 lingue**: English, Italiano, Español, Deutsch e Français, in base alla lingua del browser.",
 ],
 how_t="Come funziona",
 how=[
  "Apri un tour su komoot.com.",
  "Premi **Aggiungi traccia** (oppure usa **+ ID** per incollare un link, o **+ Aggiungi tutta la raccolta** sulla pagina di una raccolta).",
  "Premi **Scarica**, oppure **Scarica tutte** per l'intera lista. Scegli il formato e le altre opzioni con **⚙**.",
 ],
 privacy_t="Privacy",
 privacy=[
  "I file vengono creati localmente nel browser a partire dai dati di Komoot.",
  "Nessun account, nessuna statistica, nessun server nostro: l'estensione comunica solo con komoot.com.",
  "Cronologia, lista salvata e impostazioni restano nello spazio dell'estensione nel tuo browser e non lasciano il tuo dispositivo.",
 ],
 perms_t="Permessi",
 perms=[
  "*Scaricare file*: per salvare i file GPX e TCX.",
  "*Archiviazione*: per ricordare cronologia, lista salvata, impostazioni e posizione del pannello.",
  "*Accesso a komoot.com e api.komoot.de*: per leggere i dati dei tour che esporti.",
 ],
 source=f"Codice sorgente e segnalazioni: [GitHub]({REPO})",
 disclaimer="_Komoot GPX Exporter è un progetto indipendente, non affiliato né approvato da komoot GmbH._",
),
"es": dict(
 cws_summary="Exporta rutas de Komoot a GPX o TCX de Garmin con un clic: historial, lista guardada, colecciones y waypoints. Todo en local.",
 summary="Exporta las rutas de Komoot a GPX o TCX de Garmin con un clic, con las horas reales de las rutas grabadas y los highlights como waypoints. Guarda historial y lista, añade colecciones enteras y funciona en escritorio y Firefox para Android.",
 intro="Komoot GPX Exporter añade un pequeño panel flotante a **komoot.com**. Abre cualquier ruta pública y expórtala como archivo **GPX** estándar, o como recorrido **TCX**, para tu Garmin, Wahoo, móvil o tu app de rutas favorita.",
 features_t="Funciones principales",
 features=[
  "**Exportación con un clic**: archivos GPX 1.1 con el nombre de la ruta, con altitud, un resumen (distancia, desnivel, duración), el deporte y un enlace a la ruta. Las rutas grabadas conservan sus horas reales.",
  "**Formatos para cada dispositivo**: track GPX, track GPX con la ruta planificada para navegadores, o recorrido TCX para Garmin Connect y los dispositivos Garmin.",
  "**Highlights como waypoints**: los highlights y puntos de interés de la ruta se añaden al archivo (puedes desactivarlo).",
  "**Sigue la ruta que estás viendo**: detecta la ruta abierta en los mapas de búsqueda, en las páginas de rutas y en los smart tours, incluso cuando Komoot la reabre desde su caché.",
  "**Historial automático**: cada ruta que abres aparece en la pestaña *Historial* (hasta 100), lista para descargarla después.",
  "**Lista guardada**: reúne hasta 100 rutas, con distancia, desnivel y el perfil de elevación de la seleccionada. Descárgalas una a una, todas a la vez o todas en un único archivo. La lista se conserva al recargar la página y se sincroniza entre las pestañas de Komoot abiertas.",
  "**Colecciones enteras**: en la página de una colección de Komoot, añade todas sus rutas a la lista guardada con un clic.",
  "**Añadir por ID o enlace**: pega un enlace a una ruta de komoot.com o un ID. Antes se comprueba con Komoot, con un mensaje claro si la ruta no existe o es privada.",
  "**De vuelta a Komoot**: cada ruta guardada enlaza a su página en komoot.com, incluso después de cerrarlo todo.",
  "**Ventana en la barra de herramientas**: tus rutas guardadas y el historial, descargables desde cualquier página.",
  "**Tus ajustes**: formato de archivo, unidades (como en Komoot, métricas o imperiales), waypoints y tiempos estimados por Komoot para las rutas planificadas.",
  "**Panel compacto y arrastrable**: contráelo en una barra fina y muévelo donde quieras. Se recuerdan la posición, el estado y la pestaña activa.",
  "**Escritorio y móvil**: Chrome y Firefox en escritorio, y Firefox para Android con un panel pensado para pantallas táctiles.",
  "**5 idiomas**: English, Italiano, Español, Deutsch y Français, según el idioma del navegador.",
 ],
 how_t="Cómo funciona",
 how=[
  "Abre una ruta en komoot.com.",
  "Pulsa **Añadir ruta** (o usa **+ ID** para pegar un enlace, o **+ Añadir toda la colección** en la página de una colección).",
  "Pulsa **Descargar**, o **Descargar todas** para toda la lista. Elige el formato y las demás opciones con **⚙**.",
 ],
 privacy_t="Privacidad",
 privacy=[
  "Los archivos se generan localmente en tu navegador a partir de los datos de Komoot.",
  "Sin cuenta, sin estadísticas, sin servidores propios: la extensión solo se comunica con komoot.com.",
  "El historial, la lista guardada y los ajustes se quedan en el almacenamiento de la extensión en tu navegador y nunca salen de tu dispositivo.",
 ],
 perms_t="Permisos",
 perms=[
  "*Descargar archivos*: para guardar los archivos GPX y TCX.",
  "*Almacenamiento*: para recordar el historial, la lista guardada, los ajustes y la posición del panel.",
  "*Acceso a komoot.com y api.komoot.de*: para leer los datos de las rutas que exportas.",
 ],
 source=f"Código fuente y seguimiento de incidencias: [GitHub]({REPO})",
 disclaimer="_Komoot GPX Exporter es un proyecto independiente, no afiliado ni respaldado por komoot GmbH._",
),
"de": dict(
 cws_summary="Komoot-Touren mit einem Klick als GPX oder Garmin-TCX exportieren: Verlauf, Merkliste, Collections, Wegpunkte. Alles lokal.",
 summary="Exportiere Komoot-Touren mit einem Klick als GPX oder Garmin-TCX, mit echten Zeiten bei aufgezeichneten Touren und Highlights als Wegpunkte. Mit Verlauf, gespeicherter Liste und ganzen Collections. Für Desktop und Firefox für Android.",
 intro="Komoot GPX Exporter fügt **komoot.com** ein kleines schwebendes Panel hinzu. Öffne eine beliebige öffentliche Tour und exportiere sie als Standard-**GPX**-Datei oder als **TCX**-Strecke für dein Garmin, Wahoo, Smartphone oder deine liebste Routen-App.",
 features_t="Die wichtigsten Funktionen",
 features=[
  "**Export mit einem Klick**: GPX-1.1-Dateien mit dem Namen der Tour, mit Höhe, einer Zusammenfassung (Distanz, Höhenmeter, Dauer), der Sportart und einem Link zur Tour. Aufgezeichnete Touren behalten ihre echten Zeitstempel.",
  "**Formate für jedes Gerät**: GPX-Track, GPX-Track mit der geplanten Route für Navigationsgeräte oder TCX-Strecke für Garmin Connect und Garmin-Geräte.",
  "**Highlights als Wegpunkte**: die Highlights und interessanten Orte der Tour werden der Datei hinzugefügt (abschaltbar).",
  "**Folgt der Tour, die du ansiehst**: erkennt die geöffnete Tour auf Entdecken-Karten, Tourseiten und Smart Tours, auch wenn Komoot sie aus dem Cache neu öffnet.",
  "**Automatischer Verlauf**: jede geöffnete Tour erscheint im Tab *Verlauf* (bis zu 100) und kann später heruntergeladen werden.",
  "**Gespeicherte Liste**: sammle bis zu 100 Touren, mit Distanz, Höhenmetern und dem Höhenprofil der ausgewählten. Lade sie einzeln, alle auf einmal oder alle in einer einzigen Datei herunter. Die Liste bleibt beim Neuladen erhalten und wird zwischen geöffneten Komoot-Tabs synchronisiert.",
  "**Ganze Collections**: auf der Seite einer Komoot-Collection fügst du alle ihre Touren mit einem Klick der Liste hinzu.",
  "**Per ID oder Link hinzufügen**: füge einen komoot.com-Tourlink oder eine Tour-ID ein. Sie wird zuerst bei Komoot geprüft, mit einer klaren Meldung, falls die Tour nicht existiert oder privat ist.",
  "**Zurück zu Komoot**: jede gespeicherte Tour verlinkt auf ihre Seite auf komoot.com, auch nachdem du alles geschlossen hast.",
  "**Popup in der Symbolleiste**: deine gespeicherten Touren und der Verlauf, von jeder Seite aus herunterladbar.",
  "**Deine Einstellungen**: Dateiformat, Einheiten (wie auf Komoot, metrisch oder imperial), Wegpunkte und die von Komoot geschätzten Zeiten für geplante Touren.",
  "**Kompaktes, verschiebbares Panel**: klappe es zu einer schmalen Leiste zu und ziehe es an eine beliebige Stelle. Position, Zustand und aktiver Tab werden gespeichert.",
  "**Desktop und Mobil**: Chrome und Firefox auf dem Desktop sowie Firefox für Android mit einem touchfreundlichen Panel.",
  "**5 Sprachen**: English, Italiano, Español, Deutsch und Français, passend zur Browsersprache.",
 ],
 how_t="So funktioniert es",
 how=[
  "Öffne eine Tour auf komoot.com.",
  "Tippe auf **Tour hinzufügen** (oder füge mit **+ ID** einen Link ein, oder nutze **+ Ganze Collection hinzufügen** auf der Seite einer Collection).",
  "Tippe auf **Herunterladen** oder auf **Alle herunterladen** für die ganze Liste. Format und weitere Optionen wählst du mit **⚙**.",
 ],
 privacy_t="Datenschutz",
 privacy=[
  "Die Dateien werden lokal in deinem Browser aus den Daten von Komoot erstellt.",
  "Kein Konto, keine Statistiken, keine eigenen Server: die Erweiterung kommuniziert nur mit komoot.com.",
  "Verlauf, gespeicherte Liste und Einstellungen bleiben im Erweiterungsspeicher deines Browsers und verlassen nie dein Gerät.",
 ],
 perms_t="Berechtigungen",
 perms=[
  "*Dateien herunterladen*: um die GPX- und TCX-Dateien zu speichern.",
  "*Speicher*: für Verlauf, gespeicherte Liste, Einstellungen und Position des Panels.",
  "*Zugriff auf komoot.com und api.komoot.de*: um die Daten der exportierten Touren zu lesen.",
 ],
 source=f"Quellcode und Fehlermeldungen: [GitHub]({REPO})",
 disclaimer="_Komoot GPX Exporter ist ein unabhängiges Projekt und steht in keiner Verbindung zur komoot GmbH._",
),
"fr": dict(
 cws_summary="Exportez les itinéraires Komoot en GPX ou TCX Garmin en un clic : historique, liste, collections et waypoints. Tout en local.",
 summary="Exportez les itinéraires Komoot en GPX ou TCX Garmin en un clic, avec les horaires réels des itinéraires enregistrés et les highlights en waypoints. Historique, liste enregistrée, collections entières. Ordinateur et Firefox pour Android.",
 intro="Komoot GPX Exporter ajoute un petit panneau flottant sur **komoot.com**. Ouvrez n’importe quel itinéraire public et exportez-le en fichier **GPX** standard, ou en parcours **TCX**, pour votre Garmin, Wahoo, téléphone ou votre application d’itinéraires préférée.",
 features_t="Fonctionnalités principales",
 features=[
  "**Export en un clic** : fichiers GPX 1.1 au nom de l’itinéraire, avec altitude, un résumé (distance, dénivelé, durée), le sport et un lien vers l’itinéraire. Les itinéraires enregistrés gardent leurs horaires réels.",
  "**Des formats pour chaque appareil** : trace GPX, trace GPX avec la route planifiée pour les GPS, ou parcours TCX pour Garmin Connect et les appareils Garmin.",
  "**Highlights en waypoints** : les highlights et points d’intérêt de l’itinéraire sont ajoutés au fichier (désactivable).",
  "**Suit l’itinéraire que vous consultez** : détecte l’itinéraire ouvert sur les cartes de découverte, les pages d’itinéraires et les smart tours, même quand Komoot le rouvre depuis son cache.",
  "**Historique automatique** : chaque itinéraire ouvert apparaît dans l’onglet *Historique* (jusqu’à 100), prêt à être téléchargé plus tard.",
  "**Liste enregistrée** : rassemblez jusqu’à 100 itinéraires, avec distance, dénivelé et le profil altimétrique de celui sélectionné. Téléchargez-les un par un, tous ensemble ou tous dans un seul fichier. La liste est conservée après rechargement et synchronisée entre les onglets Komoot ouverts.",
  "**Collections entières** : sur la page d’une collection Komoot, ajoutez tous ses itinéraires à la liste en un clic.",
  "**Ajout par ID ou lien** : collez un lien d’itinéraire komoot.com ou un ID. Il est d’abord vérifié auprès de Komoot, avec un message clair si l’itinéraire n’existe pas ou est privé.",
  "**Retour à Komoot** : chaque itinéraire enregistré renvoie à sa page sur komoot.com, même après avoir tout fermé.",
  "**Popup dans la barre d’outils** : vos itinéraires enregistrés et l’historique, téléchargeables depuis n’importe quelle page.",
  "**Vos réglages** : format de fichier, unités (comme sur Komoot, métriques ou impériales), waypoints et horaires estimés par Komoot pour les itinéraires planifiés.",
  "**Panneau compact et déplaçable** : réduisez-le en une barre fine et déplacez-le où vous voulez. Position, état et onglet actif sont mémorisés.",
  "**Ordinateur et mobile** : Chrome et Firefox sur ordinateur, et Firefox pour Android avec un panneau adapté au tactile.",
  "**5 langues** : English, Italiano, Español, Deutsch et Français, selon la langue du navigateur.",
 ],
 how_t="Comment ça marche",
 how=[
  "Ouvrez un itinéraire sur komoot.com.",
  "Appuyez sur **Ajouter la trace** (ou utilisez **+ ID** pour coller un lien, ou **+ Ajouter toute la collection** sur la page d’une collection).",
  "Appuyez sur **Télécharger**, ou sur **Tout télécharger** pour toute la liste. Choisissez le format et les autres options avec **⚙**.",
 ],
 privacy_t="Confidentialité",
 privacy=[
  "Les fichiers sont créés localement dans votre navigateur à partir des données de Komoot.",
  "Pas de compte, pas de statistiques, pas de serveurs à nous : l’extension communique uniquement avec komoot.com.",
  "L’historique, la liste enregistrée et les réglages restent dans le stockage de l’extension de votre navigateur et ne quittent jamais votre appareil.",
 ],
 perms_t="Autorisations",
 perms=[
  "*Télécharger des fichiers* : pour enregistrer les fichiers GPX et TCX.",
  "*Stockage* : pour mémoriser l’historique, la liste enregistrée, les réglages et la position du panneau.",
  "*Accès à komoot.com et api.komoot.de* : pour lire les données des itinéraires exportés.",
 ],
 source=f"Code source et suivi des problèmes : [GitHub]({REPO})",
 disclaimer="_Komoot GPX Exporter est un projet indépendant, non affilié à komoot GmbH ni approuvé par celle-ci._",
),
}

NAMES = {"en": "English", "it": "Italiano", "es": "Español", "de": "Deutsch", "fr": "Français"}

EXTRA = """## Release notes 0.3.1

**English** (AMO "Release notes" / CWS changelog)

```text
• Fixed the toolbar popup opening as a narrow strip (Firefox) or too narrow with cut-off tracks (Chrome).
```

**Italiano**

```text
• Corretto il popup nella barra degli strumenti che si apriva come una striscia sottile (Firefox) o troppo stretto con le tracce tagliate (Chrome).
```

## Release notes 0.3.0

**English** (AMO "Release notes" / CWS changelog)

```text
• Recorded tours now export with their real timestamps.
• Richer GPX files: tour summary, link to the tour, sport type, and the highlights and points of interest as waypoints.
• New formats: GPX with the planned route for navigation devices, and TCX courses for Garmin.
• Settings panel (⚙): file format, units (like on Komoot, metric or imperial), waypoints, estimated times for planned tours.
• Download all saved tracks as separate files or in a single file.
• Add a whole Komoot collection to your saved tracks in one click (up to 100 tracks).
• Distance, climb and elevation profile in the lists, and a link back to each tour on komoot.com.
• Toolbar popup: your saved tracks and history, downloadable from any page.
• Safer file names, faster tour detection while browsing Komoot.
```

**Italiano**

```text
• I tour registrati ora vengono esportati con gli orari reali.
• File GPX più completi: riepilogo del tour, link al tour, tipo di sport, e gli highlight e i punti di interesse come waypoint.
• Nuovi formati: GPX con il percorso pianificato per i navigatori, e percorsi TCX per Garmin.
• Pannello impostazioni (⚙): formato del file, unità di misura (come su Komoot, metriche o imperiali), waypoint, orari stimati per i tour pianificati.
• Scarica tutte le tracce salvate come file separati o in un unico file.
• Aggiungi un'intera raccolta Komoot alle tracce salvate con un clic (fino a 100 tracce).
• Distanza, dislivello e profilo altimetrico nelle liste, e un link per tornare a ogni tour su komoot.com.
• Popup nella barra degli strumenti: tracce salvate e cronologia, scaricabili da qualsiasi pagina.
• Nomi dei file più sicuri, riconoscimento dei tour più rapido mentre navighi su Komoot.
```

## Release notes 0.2.0

**English** (AMO "Release notes" / CWS changelog)

```text
• New floating panel: one collapsible, draggable widget instead of the bottom bar and side panel.
• History tab with every tour you open, kept across reloads.
• Saved tracks now survive page reloads and sync across tabs.
• Add a tour by ID or by pasting a komoot.com link.
• Reliable tour detection: fixes reopened tours not being selected, smart tours (numeric IDs) and tours opened on narrow screens.
• Available in English, Italian, Spanish, German and French.
```

**Italiano**

```text
• Nuovo pannello flottante: un unico widget comprimibile e trascinabile al posto della barra in basso e del pannello laterale.
• Scheda Cronologia con ogni tour aperto, conservata dopo il refresh.
• Le tracce salvate ora restano dopo il refresh e si sincronizzano tra le schede.
• Aggiunta di un tour tramite ID o incollando un link di komoot.com.
• Riconoscimento dei tour più affidabile: corretti i tour riaperti che non venivano selezionati, gli smart tour (ID numerici) e i tour aperti su schermi stretti.
• Disponibile in inglese, italiano, spagnolo, tedesco e francese.
```

## Screenshot captions

1. `1-hero.png`: Export any Komoot tour to GPX
2. `2-history.png`: Every tour you open is remembered
3. `3-addById.png`: Add a tour by ID or link
4. `4-compact.png`: Compact, draggable, out of your way
5. `5-mobile.png`: Made for mobile too
6. `6-features.png`: Everything stays in your browser
"""


def amo_markdown(d):
    return "\n".join([
        d["intro"], "",
        f"**{d['features_t']}**", "", *[f"- {x}" for x in d["features"]], "",
        f"**{d['how_t']}**", "", *[f"{i}. {x}" for i, x in enumerate(d["how"], 1)], "",
        f"**{d['privacy_t']}**", "", *[f"- {x}" for x in d["privacy"]], "",
        f"**{d['perms_t']}**", "", *[f"- {x}" for x in d["perms"]], "",
        d["source"], "", d["disclaimer"],
    ])


def plain(text):
    """Strips AMO Markdown for the Chrome Web Store (plain text only)."""
    text = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r"\2", text)
    text = text.replace("**", "")
    text = re.sub(r"(?<![\w])_(.+?)_(?![\w])", r"\1", text)
    text = re.sub(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])", r"\1", text)
    return text


def cws_text(d):
    return "\n".join([
        plain(d["intro"]), "",
        f"★ {d['features_t']}", *[f"• {plain(x)}" for x in d["features"]], "",
        f"★ {d['how_t']}", *[f"{i}. {plain(x)}" for i, x in enumerate(d["how"], 1)], "",
        f"★ {d['privacy_t']}", *[f"• {plain(x)}" for x in d["privacy"]], "",
        f"★ {d['perms_t']}", *[f"• {plain(x)}" for x in d["perms"]], "",
        plain(d["source"]), "", plain(d["disclaimer"]),
    ])


out = []
w = out.append
w("# Store listing — Komoot GPX Exporter")
w("")
w("Generated by `store/generate_listing.py`: edit the texts there and run `python3 store/generate_listing.py`.")
w("")
w("| Store | Field | Format | Limit |")
w("|---|---|---|---|")
w("| Firefox (AMO) | Summary | plain text | 250 chars |")
w("| Firefox (AMO) | Description | limited Markdown: bold, italic, links, lists, blockquote, code (no headings) | — |")
w("| Chrome Web Store | Summary | manifest `description` = `extDescription` in `src/_locales/<lang>/messages.json` (synced by the script) | 132 chars |")
w("| Chrome Web Store | Description | plain text, line breaks kept | 16,000 chars |")
w("")
w("Screenshots: `store/screenshots/en/*.png` (1280×800, valid for both stores; the Chrome Web Store accepts up to 5).")
w("")
w("---")
w("")
w("## Firefox — addons.mozilla.org")
for lang, d in L.items():
    assert len(d["summary"]) <= 250, (lang, len(d["summary"]))
    w("")
    w(f"### {NAMES[lang]} (`{lang}`)")
    w("")
    w(f"**Summary** ({len(d['summary'])}/250)")
    w("")
    w("```text")
    w(d["summary"])
    w("```")
    w("")
    w("**Description** (Markdown)")
    w("")
    w("```markdown")
    w(amo_markdown(d))
    w("```")
w("")
w("---")
w("")
w("## Chrome Web Store")
for lang, d in L.items():
    assert len(d["cws_summary"]) <= 132, (lang, len(d["cws_summary"]))
    txt = cws_text(d)
    assert len(txt) <= 16000
    w("")
    w(f"### {NAMES[lang]} (`{lang}`)")
    w("")
    w(f"**Summary** ({len(d['cws_summary'])}/132, from the manifest `extDescription`)")
    w("")
    w("```text")
    w(d["cws_summary"])
    w("```")
    w("")
    w("**Description** (plain text)")
    w("")
    w("```text")
    w(txt)
    w("```")
    # Keep the manifest description (Chrome's store summary) in sync.
    path = os.path.join(HERE, "..", "src", "_locales", lang, "messages.json")
    with open(path, encoding="utf-8") as f:
        messages = json.load(f)
    messages["extDescription"]["message"] = d["cws_summary"]
    with open(path, "w", encoding="utf-8") as f:
        json.dump(messages, f, ensure_ascii=False, indent=2)
        f.write("\n")

w("")
w("---")
w("")
with open(os.path.join(HERE, "LISTING.md"), "w", encoding="utf-8") as f:
    f.write("\n".join(out) + "\n" + EXTRA)
for lang, d in L.items():
    print(f"{lang}: AMO summary {len(d['summary'])}/250, CWS summary {len(d['cws_summary'])}/132")

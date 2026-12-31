# Tini Haus

Deutschsprachiger Entwurfsplaner für den ScanHaus SH 105 B XXL. React, TypeScript, SVG und Three.js laufen im Browser. Der Planer braucht weder Konto noch Serveranwendung.

## Lokal starten

Für die fertige Version reicht Python 3. Im Projektordner mit vorhandenem `dist` ausführen.

```sh
python3 -m http.server 8080 --bind 127.0.0.1 --directory dist
```

[Planer öffnen](http://127.0.0.1:8080/). Mit Strg+C beenden. Der Server stellt nur den fertigen Build auf diesem Rechner bereit. Für gespeicherte Entwürfe immer dieselbe Adresse und dasselbe Browserprofil verwenden.

Nach einem frischen Git-Checkout fehlt das generierte Verzeichnis `dist`. Den ZIP-Build aus GitHub Actions in `dist` entpacken oder den Produktionsbuild in einer geeigneten Entwicklungsumgebung mit Node.js 24 über `npm ci` und `npm run build` erstellen. Bei einer ZIP-Datei mit der `index.html` direkt im entpackten Ordner diesen Ordner anstelle von `dist` angeben.

## Lokale Chrome-Tests

Für die Tests Node.js 24 und die Abhängigkeiten aus `npm ci` verwenden. Der Test startet einen temporären Vite-Server auf der Loopback-Adresse und öffnet ein eigenes Browserprofil. Standardmäßig verwendet er `/usr/bin/google-chrome`, sonst den von Playwright installierten Chromium. Mit `CHROME` lässt sich ein anderer Browserpfad angeben.

- `npm run test:quick` baut den Planer und prüft unter anderem die 2D-Ansichten, den Lageplan mit Garage, WLAN, Schalter und Ebenen.
- `npm test` baut den Planer und führt die vollständige Suite aus, einschließlich PDF, Import, 3D, Rundgang, Touch-Bedienung und Freigaben.

Mit `git config --local core.hooksPath .githooks` lassen sich die Prüfungen pro Checkout aktivieren, sofern keine anderen Hooks eingerichtet sind. Vor einem Commit prüft Git die vorgemerkten Dateien mit dem Kurztest. Reine Markdown-Änderungen sind ausgenommen. Vor einem Branch-Push prüft Git jeden ausgehenden Branch-Stand einmal vollständig. Fehler stoppen den Commit oder Push. Die Hooks bauen in einem temporären Verzeichnis mit den bereits installierten Abhängigkeiten. Sie verändern weder `dist` noch andere lokale Entwürfe. Nach Änderungen an der Lockdatei die Abhängigkeiten mit `npm ci` aktualisieren.

Mit `git config --local --unset core.hooksPath` lässt sich diese lokale Einstellung entfernen. GitHub Actions prüft Pushes auf `main` weiterhin unabhängig und gibt nur erfolgreich geprüfte Builds für Pages frei.

## GitHub Pages

1. Den Quellcode mit dem mitgelieferten Workflow in ein GitHub-Repository auf den Branch `main` übertragen.
2. Unter **Settings → Pages → Build and deployment → Source** die Option **GitHub Actions** wählen.
3. Jeder Push auf `main` baut und prüft den Planer einmal. Nach erfolgreicher Prüfung steht das Artefakt **Tini-Haus** zum Download bereit.
4. Zum Veröffentlichen nach erfolgreichem Build unter **Actions → GitHub Pages** den Workflow für `main` manuell starten. Die Veröffentlichung verwendet das geprüfte Artefakt genau dieses Commits. Bei fehlgeschlagenen Prüfungen zuerst den Fehler beheben. Bei abgelaufenem Artefakt den zugehörigen Push-Lauf erneut ausführen und danach veröffentlichen.

Für Pages aus einem privaten persönlichen Repository ist GitHub Pro erforderlich. Der Workflow veröffentlicht nur den Inhalt von `dist`. Relative URLs unterstützen Unterverzeichnisse. Persönliche Entwürfe und Projektdateien gehören nicht ins Repository.

## Startvorlagen

**Garten V3** startet mit einem offenen Wohnbereich, separater Speisekammer und gegenüberliegenden Türen zu Schlafzimmer und Bad. Der Garten liegt im Querformat links. Der Entwurf wurde von 16,02 × 8,20 m auf die voreingestellte Bodenplatte von 16,08 × 8,32 m übertragen. Möbel, Fenster und Sanitärobjekte sind Näherungen.

**Standard** enthält den ursprünglichen Grundriss.

**Leerer Grundriss** beginnt mit einer Bodenplatte und ihren Außenwänden. **Rechteck** und **L-Form** sind direkt anpassbar. Mit **Frei zeichnen** die Ecken nacheinander antippen und am Startpunkt schließen. Ecken ziehen oder X und Y in Zentimetern eingeben. **Ecke danach** fügt einen Punkt auf der nächsten Kante ein.

Möglich ist eine geschlossene Kontur mit 3 bis 64 geraden Kanten, auch schräg oder mit Einzügen. Die gesamte Breite und Tiefe liegen jeweils zwischen 2 und 50 m. Überschneidungen, Innenhöfe und zu enge Ecken sind ausgeschlossen. Freie Formen erhalten ein Flachdach ohne Solarmodule. Terrasse und Wärmepumpe lassen sich an einzelnen Seiten ausrichten.

Im Projektmenü und in der Projektverwaltung führt **Neues Projekt** über **Start → Grundform → Details** zur eigenen Kopie. Alternativ eine Datei importieren. Nach dem ersten Start öffnet der Planer den zuletzt gewählten Entwurf.

## Lageplan und Ausstattung

**Grundriss** startet mit **Grundstück**. Die Ansicht zeigt die Grundstücksgrenzen, das Haus und alle Nebengebäude. Mit **Haupthaus** den Grundriss für die Innenplanung vergrößern. **Einpassen** setzt den aktuellen Ausschnitt zurück. In der Grundstücksansicht mit **Auswahl** auf Garage, HWR 2, Carport oder Schuppen tippen, um direkt auf dessen Bodenplatte weiterzuplanen. In Grundriss, 3D und Rundgang wechselt die Gebäudeauswahl den aktiven Grundriss.

Die rechte Seitenleiste zeigt jeweils eine Seite. Oben führt der Pfeil zur vorherigen Ebene. Beim Bearbeiten von Lageplan, Grundform oder WLAN erscheint die Karte in der Arbeitsfläche. **Übernehmen** speichert den Entwurf, der Zurück-Pfeil verwirft die Vorschau.

- **Lageplan bearbeiten** zeigt die Bodenplatte mit Garten oben. Hier lassen sich Norden sowie bei rechteckigen Grundstücken Breite und Fläche einstellen. Mit **Neu zeichnen** die Grenzen nacheinander antippen und am Startpunkt schließen. Eckpunkte lassen sich ziehen, ergänzen, entfernen und in Metern eingeben. Die Fläche wird automatisch berechnet.
- Mit **+ Gebäude** den Lageplan öffnen. Eine leere Bodenplatte, Garage mit HWR, Einzelgarage, Doppelgarage, Carport, Schuppen oder Gartenhaus hinzufügen. Mittelpunkt und Drehung einstellen oder die Platte ziehen. **Fertig** wechselt zurück zum Grundstück. **Lageplan übernehmen** speichert alle Gebäude.
- Für jedes Gebäude separat unter **Hauseinstellungen** die Plattenmaße, Grundform, Höhe und Dachform festlegen. An Außenwänden ohne Öffnungen ist eine offene Seite mit Stützen möglich. Walmdach und Solarmodule sind für rechteckige Walmdächer vorgesehen.
- Eine Tür an einer Außenwand platzieren, dann unter **Türart** das gewünschte Tor wählen und Breite, Höhe und Farbe einstellen. Die Fahrzeugvorlagen unter **Möbel** haben anpassbare Beispielmaße ohne Spiegel. Die farbigen Hilfsflächen zeigen den angenommenen Platz für Türen und Kofferraum. Die Abstände werden auf den Fahrzeugmittelachsen bis zu den Wänden gemessen. Keine Schleppkurven- oder Kollisionsprüfung.
- Unter **Elektro** eine Wallbox oder Schalter platzieren. Die Zielliste enthält auch Leuchten, Rollläden und Markisen der anderen Gebäude. Die Schaltliste im PDF benennt externe Ziele. Die WLAN-Schätzung bezieht Wände und Access Points der weiteren Gebäude ein.
- Alte Garagen werden beim Öffnen in bearbeitbare Gebäude umgewandelt. Für den Austausch die aktuelle App verwenden. **Teilen → Datei laden** enthält die Gebäude ohne Standortkoordinaten und Bildvorlagen. **Projekt exportieren** enthält auch die privaten Vorlagen. Beim PDF-Export lassen sich Gebäude einzeln oder gemeinsam auswählen. Der Lageplan gehört zum Haupthaus.
- **Alle Grenzabstände** bezieht sich auf die nummerierten Kanten im Lageplan. Die Abstände sind geometrische Außenmaße ohne Dachüberstand. Überlappungen werden markiert. Bauvorschriften werden nicht geprüft. In der 3D-Ansicht **Grundstück** einschalten. **Türen** öffnet auch die Tore. Im Rundgang ist jedes Gebäude als Standort verfügbar. Der PDF-Export enthält unter **Architektur** und **Gesamtplan** je Nebengebäude ein Lageplanblatt mit Detailzeichnung.
- Die Platte ziehen, ihren Mittelpunkt eingeben oder den Winkel einstellen. Eine rote Markierung warnt, wenn die Platte über die Grenze ragt. **Lageplan übernehmen** speichert alle Änderungen zusammen. Die Grundstücksansicht in 3D und der Rundgang übernehmen die Grundstücksform. Straße, Weg und Vegetation sind illustrative Beispiele.
- Unter **Möbel → Elektrogeräte** lassen sich Haushaltsgeräte und Fernseher platzieren. Der Fernseher wird beim Aufstellen auf einem Sideboard mit diesem bewegt.
- Garten V3 enthält 18 zunächst ausgeschaltete Deckenleuchten, 26 Steckdosenrahmen und zwei Außen-Doppelsteckdosen. An 17 Stellen sind Schalter für Licht, Sonnenschutz und Markise vorbelegt. Die drei Flurleuchten lassen sich gemeinsam an vier Stellen bedienen, das Schlafzimmer an der Tür und an beiden Nachttischen. Wohnen und Essen haben getrennte Wippen. Die drei Küchenleuchten und die beiden Leuchten der Speisekammer bilden jeweils eine Gruppe. Bestehende Entwürfe bleiben erhalten. Die aktuelle Fassung lässt sich über **Neues Projekt → Garten V3** öffnen.

## Terrasse und Öffnungen

- Garten V3 hat eine möblierte Holzterrasse von 8,32 × 4,00 m. Die Vorlage Standard startet mit 3,20 × 2,00 m. Im Grundriss entlang der Fassade ziehen oder über **Terrasse** Hausseite, Breite, Tiefe und Abstand in Zentimetern einstellen. Die Terrasse zählt nicht zur Innenfläche.
- Unter **Elektro → Außensteckdose** eine Doppeldose an der Fassade oder auf der Terrasse platzieren. Die Dose rastet an der nächsten passenden Außenfläche ein.
- Für Fenster gibt es unter **Verglasung** Klarglas und Milchglas. Bad und WC starten mit Milchglas.
- Türen und Fenster im Grundriss auswählen. **Öffnungsrichtung** und **Anschlag** beziehen sich auf die Planansicht. Bei Schiebetüren sind Laufseite und Schieberichtung einstellbar. Fenster können fest, ein- oder zweiflügelig sein.
- Einfache Türen in Außenwänden sind **Haustüren** mit langem Außengriff und satiniertem Einsatz. Im Grundriss lässt sich pro Tür die **Türfarbe** oder bei verglasten Türen die **Rahmenfarbe** wählen.
- Mit **Türen öffnen** und **Türen schließen** bewegst du die Türblätter in 3D und im Rundgang. Geschlossene Behänge halten Terrassentüren geschlossen. Im Rundgang öffnen und schließen die Griffe einzelne Türen. **Sichtfeld** bietet 50° bis 100°. Bewegliche Fenster können geschlossen, gekippt oder um 90° geöffnet werden. Im Rundgang führt **Standort → Terrasse** auf das Holzdeck.

## Schatten

In der 3D-Ansicht und im Rundgang werden Schatten automatisch berechnet. Datum, Uhrzeit und Nordrichtung bestimmen das direkte Sonnenlicht. Auch das ausgeblendete Dach blockiert das direkte Sonnenlicht. Den tatsächlichen Lichteinfall durch die Öffnungen am besten im Rundgang beurteilen.

Für weichere Übergänge in Ecken und unter Möbeln ergänzt der Planer die Sonnenschatten auf unterstützten Geräten durch Umgebungsverdeckung (GTAO). Diese Schattierung berücksichtigt die aktuell sichtbaren Oberflächen.

## Projekte und Datenübernahme

- **Entwurfsname → Projektverwaltung** zeigt Vorschaubilder, Suche, Kopien und Papierkorb. Unter **Versionen** speichert man benannte Stände des aktuellen Projekts. Bis zu zehn ältere Stände werden bei Änderungen automatisch gesichert, frühestens nach fünf Minuten erneut. Eine Version öffnet sich als neue Kopie.
- Projekte werden in IndexedDB im aktuellen Browserprofil und unter der aktuellen Webadresse gespeichert. Bestehende Entwürfe aus dem alten Browserspeicher werden einmalig übernommen. Die alte Sammlung bleibt unverändert. Bei einem Konflikt mit einer zweiten Registerkarte den offenen Entwurf als JSON sichern, bevor die Seite neu geladen wird. Löschen der Browserdaten kann auch alle Versionen entfernen.
- **Teilen → Datei laden** erzeugt eine komprimierte Kopie als `.tini.zip`. Die Datei direkt über **Projekt importieren** öffnen, ohne sie zu entpacken. Es werden weder Planvorlagen noch geografische Koordinaten oder frühere Versionen übertragen. Projektname, Hinweise, Objektnamen, Grundstücksform und Maße sind enthalten. Das Archiv ist nicht verschlüsselt.
- **Projekt importieren → Sweet Home 3D** öffnet eine Vorschau für moderne SH3D-Dateien mit Home.xml. Eine Ebene auswählen und als eigenen Entwurf übernehmen. Die App liest gerade Wände, Öffnungen, Raumangaben, Bodenfarben und die Nordrichtung. Möbel erscheinen als benannte Platzhalter mit den Abmessungen und Positionen des Originals. Öffnungstypen werden geschätzt. Modelle, gebogene Wände, Texturen und Standort werden nicht übernommen.
- Bei Sweet Home 3D kann der Planer geschlossene Außenkonturen mit verbundenen geraden Wandachsen erkennen. Fehlen Verbindungen oder ist der Umriss uneindeutig, kann der Import eine rechteckige Hülle ergänzen. Hinweise und Vorschau prüfen.
- **Haus & Grundstück → Hauseinstellungen → Grundform bearbeiten** öffnet den Kontureditor für bestehende Projekte. Bleiben nach der Änderung Wände, Öffnungen oder Objekte außerhalb, zuerst den Entwurf anpassen. Vor größeren Umbauten eine Version sichern.
- **Hauseinstellungen → Bodenplatte** ändert Breite und Tiefe zwischen 2 und 50 m ohne Maßstabsänderung. Die obere linke Ecke bleibt fest. Angeschlossene Wandenden folgen der rechten und unteren Außenwand. Bei Verkleinerungen die Abstände der Einrichtung, Wandanschlüsse, Öffnungen und den Lageplan prüfen.

## Entwerfen und teilen

- Über den Entwurfsnamen umbenennen, kopieren oder mit einer frischen Vorlage beginnen. Änderungen werden im Browser auf diesem Gerät gespeichert. Vor dem Löschen von Browserdaten eine Projektdatei sichern.
- **Wand** zeichnet zwischen zwei Punkten. Die **Zone** trennt offene Bereiche rechnerisch. Das Magnetsymbol schaltet das 5-cm-Raster und das Einrasten an Wänden aus. Die freie Eingabe arbeitet in ganzen Zentimetern.
- Eine Innenwand auswählen, ziehen oder über ihre Endpunkte ändern. Im Seitenbereich lassen sich die Koordinaten eingeben. Beim Löschen entfallen auch zugehörige Öffnungen. Breite und Tiefe der rechteckigen Bodenplatte sind unter **Hauseinstellungen** einstellbar.
- Mit **Tür** oder **Fenster** auf eine Wand tippen. Danach Öffnung auswählen, entlang der Wand ziehen oder Maße eingeben. Der Abstand zur Öffnungsmitte beginnt am Wandanfang.
- Möbel aus der Liste ziehen oder antippen und platzieren. Die Größe ist veränderbar. Über das Ebenensymbol Möbel oder Beschriftungen ausblenden, um verdeckte Objekte zu erreichen.
- Einen Raum antippen, um den Namen und den Boden zu ändern. Raumgrenzen folgen den Wänden. Namen und Beläge sind an die Position der Beschriftung gebunden. Nach größeren Umbauten die Zuordnung prüfen.
- **3D-Ansicht → Dach → Solarmodule** blendet 30 Beispielmodule auf den beiden langen Dachflächen ein. Die Auswahl wird im Entwurf und in Freigabelinks gespeichert. Belegung und Entwässerung sind schematisch.
- Die Seitenleiste bietet in allen Ansichten **Haus & Grundstück → Hauseinstellungen** für die Raumhöhe und **Licht & Schatten → Sonnenstand** für Datum, Uhrzeit und Standort. In **3D-Ansicht** mit Maus oder Finger drehen und zoomen. **Grundstück** zeigt die Umgebung unabhängig vom Dach. **Dach** schaltet die Dachansicht um. Walmdach, Schornstein, Rinnen und Vordach sind der ScanHaus-Ansicht nachempfunden. Die Maße sind geschätzt. Im Rundgang führt **Standort → Vor dem Haus** direkt nach draußen. In **Rundgang** zum Umsehen ziehen und mit WASD, Pfeiltasten oder Bildschirmtasten gehen. Geschlossene Behänge an Terrassentüren sperren den Durchgang. Möbel sind durchquerbar.
- **Sonnenschutz** lässt sich im Grundriss, in 3D und im Rundgang für jedes Fenster und jede Terrassentür einzeln einstellen. Dafür die Öffnung antippen und **Offen** oder **Geschlossen** wählen. Außenliegende Doppel- und Schiebetüren haben automatisch Sonnenschutz. Bei einflügeligen Außentüren unter **Türart** die Option **Terrassentür** wählen.
- **Alle schließen** und **Alle öffnen** steuern alle Behänge. Unter **Sonnenschutz** zeigt **Typ für alle** den gemeinsamen Typ oder **Gemischt**. Eine neue Auswahl gilt für sämtliche Fenster und Terrassentüren. Im Grundriss steht eine durchgezogene Linie für einen geschlossenen Rollladen, eine gestrichelte für einen geschlossenen ZIP-Screen.
- **Tageslicht** wird für den Innenraum anhand von Öffnungsfläche, Abstand und Behang geschätzt. Rollläden sind blickdicht, ZIP-Screens lassen einen Teil des Lichts durch. Räume ohne eigene Fenster verwenden den Durchschnitt des Hauses. Die Vorschau dient dem visuellen Vergleich und liefert keine gemessenen Lichtdurchlass- oder Luxwerte.
- **Räume** klappt die Raumliste in der Seitenleiste auf. **Darstellung → Raumnamen** zeigt Namen und Flächen der Räume und der Terrasse. **Innenmaße** ergänzt Breite und Tiefe. Bei L-förmigen Räumen sind das die Außenmaße der Innenkontur. Die Fläche wird anhand der tatsächlichen Raumform berechnet. Einen Raum auswählen, um seine Kantenlängen zu sehen. Bei kurzen Kanten steht das Maß nur in der Liste unter **Innenmaß**. Eine ausgewählte Wand zeigt ihre Achslänge.
- **Darstellung** (Ebenensymbol) steuert Möbel, Türblätter, Leuchten und den übrigen Elektroplan gemeinsam für Grundriss, 3D und Rundgang. Das Ausblenden der Leuchten verändert die Beleuchtung nicht. Für die Beleuchtung selbst **Licht** verwenden. Ausgeblendete Türen sind durchquerbar, geschlossene Behänge bleiben wirksam.
- **Elektro** öffnet die Auswahl für Steckdosen, Netzwerk, Beleuchtung und weitere Anschlüsse. Typ wählen, im Plan platzieren und per Ziehen verschieben. Position, Höhe und Notiz lassen sich beim ausgewählten Punkt bearbeiten. Koordinaten beziehen sich auf die obere linke Plattenecke. Eingerastete Anschlüsse folgen der Wand. **Darstellung → Elektroplan** blendet die Symbole aus und ein. Die Elektrofachplanung übernimmt die Prüfung und Ausführung.
- **Montagehöhe** bezeichnet die Mitte des Anschlusses oder Rahmens über dem Fußboden. Den Punkt im Grundriss oder direkt am 3D-Modell auswählen und die Höhe in cm eingeben. **Weitere platzieren** übernimmt die gewählte Höhe. **Auto** verwendet Vorschauwerte, zum Beispiel 30 cm für Steckdosen und 105 cm für Schalter. In der PDF-Liste sind automatische Werte als solche gekennzeichnet.
- **Stromstärke** erfasst bei Steckdosen, Kombirahmen mit Steckdose und Starkstrom optional die Ampere je Phase und die Phasenzahl für die PDF-Anschlussliste. Die Angabe gilt für den gesamten Elektropunkt. Leeren des Ampere-Felds entfernt beide Angaben. Die Absicherung legt der Elektrofachbetrieb fest.
- **Wandposition** wird bei aktivem Einrasten bis 35 cm Entfernung auf die nächste passende Wandfläche gelegt. Dabei zählen die gewählte Seite und die Höhe von Türen und Fenstern. Frei platzierte Symbole behalten ihre Koordinaten. Die 3D-Vorschau projiziert sie auf die nächste geeignete Wandfläche. **An Wand setzen** übernimmt diese Position für Grundriss und PDF. Nach Wandänderungen die Zuordnung prüfen.
- **Elektro → Kombirahmen** kombiniert 1–12 Einsätze in einer horizontalen oder vertikalen Reihe. Die Auswahl startet mit drei Steckdosen und einer Netzwerkdose. Reihenfolge mit den Pfeilen ändern, den Rahmen platzieren und danach jederzeit bearbeiten. Jalousie- und Markisenschalter stehen für Auf/Ab-Doppeltaster. Die Übersicht zeigt die Anzahl der Einsätze im Symbol, ab 220 % Zoom sind die Einsätze einzeln sichtbar. Im 3D-Modell sind die Maße angenähert. Die Anschlussliste im PDF enthält die Reihenfolge der Einsätze.
- **Teilen → Alternativ per Link → Link kopieren** speichert eine Momentaufnahme im Link. Wer ihn öffnet, erhält eine eigene lokale Kopie. Nach dem Einlesen entfernt die App die Plandaten aus der Adresszeile. Breiten- und Längengrad bleiben privat. Namen, Grundstücksumriss, Maße und übrige Einstellungen sind im Link lesbar. Für andere Geräte den Link auf der veröffentlichten Seite erstellen.
- Alle drei Vorlagen passen in 2.048 Zeichen. Ab 8.001 Zeichen warnt die App vor möglicher Kürzung durch andere Programme. Über 65.536 Zeichen bitte eine Projektdatei nutzen. Diese enthält auch die Standortkoordinaten.
- **Exportieren → Projekt exportieren** speichert den aktuellen Entwurf als JSON. **Projekt importieren** fügt eine Kopie hinzu. Änderungen werden nicht zwischen Geräten synchronisiert.
- **Exportieren → PDF exportieren · A3** öffnet die Auswahl für **Gesamtplan**, **Architektur**, **Trockenbau**, **Elektro** oder **Netzwerk**. Jede Vorlage lässt sich anpassen. Unter **Planstand** eine Variante oder Revision eintragen. Der Trockenbauplan blendet Möbel aus. Für Netzwerk sind im Elektroplan und in der Anschlussliste nur Netzwerk-, TV- und WLAN-Punkte einschließlich ihrer Kombirahmen ausgewählt. Die E-Nummern bleiben in allen Ausgaben desselben Entwurfs gleich. Nach dem Hinzufügen oder Löschen von Punkten die Unterlagen gemeinsam neu erstellen.
- **Druckmaßstab** – Auf A3 quer mit 100 % ohne Seitenanpassung drucken. Der Maßstab der ersten Seite hängt von der Terrassengröße ab. Den aufgedruckten Maßstab prüfen. Bei 1:50 muss der Kontrollbalken für 1 m genau 20 mm messen.

## Genauigkeit

Die Vorlagen starten mit 16,08 × 8,32 m. Die restliche Geometrie wurde aus einem Foto angenähert. Startwerte sind 32 cm Außenwand, 12 cm Innenwand, 250 cm lichte Raumhöhe und bei normalen Fenstern 90 cm Brüstung sowie 125 cm Fensterhöhe. Die Raumflächen sind geometrische Näherungen innerhalb der Wände und keine Wohnflächenberechnung nach WoFlV. Möbel, Durchgänge, Statik, Energiestandard und Genehmigungsfähigkeit werden nicht geprüft.

Die [ScanHaus-Baubeschreibung](https://www.scanhaus.de/energie-ausstattung/bauleistungsbeschreibung) verweist für Anzahl und Abmessungen von Fenstern auf die technischen Zeichnungen. [Individuelle Änderungen](https://www.scanhaus.de/ihre-vorteile/individuelles-fertighaus-bauen) einschließlich Kosten direkt mit ScanHaus abgleichen.

Die Szene zeigt ein fiktives Beispielgrundstück. Fläche, Breite, Ausrichtung und Sonnenstand lassen sich lokal einstellen. Die Uhrzeit gilt für Mitteleuropa. Eigene Koordinaten und Grundstücksmaße werden mit der JSON-Projektdatei exportiert. Diese Datei nur mit vertrauten Personen teilen.

### Licht und Haustechnik

- Im **Rundgang** schätzt der Planer das indirekte Tageslicht automatisch anhand der Fensterflächen und der Abstände zu den Fenstern im jeweiligen Raum.
- Unter **Deckenlicht** lassen sich Leuchten frei oder in der Raummitte platzieren. Die Position bezieht sich auf die linke obere Hausecke. „Auto“ folgt der Raumhöhe. Bei niedrigerer Montage zeigt die 3D-Ansicht eine Pendelleuchte.
- **Licht** schaltet in 3D und im Rundgang alle Deckenleuchten. Einzelne Leuchten lassen sich direkt auswählen und schalten. Die warme Beleuchtung ist eine vereinfachte Vorschau je Raum ohne Luxberechnung. Auch das ausgeblendete Dach blockiert die direkte Sonne.
- Die **Dunstabzugshaube** ist am Herd befestigt und lässt sich dort ausblenden.
- **Wärmepumpe außen** zeigt ein verschiebbares Außengerät. Hausseite, Position, Wandabstand und Maße sind einstellbar. Die Vorgaben sind Beispielwerte.

### WLAN planen

**WLAN-Planung** oder **Elektro → WLAN planen** öffnet die Funkkarte. Garten V3 enthält zwei beispielhafte PoE-Decken-APs. Nummerierte Punkte lassen sich ziehen, mit + ergänzen und einzeln konfigurieren. Ein Tipp auf die Karte zeigt den stärksten AP und den geschätzten Empfang. **Garten** erweitert die Ansicht auf das Grundstück. Die gewählte Frequenz gilt auch für die WLAN-Seite im A3-PDF.

**Positionen vorschlagen** ersetzt die APs zunächst in der Vorschau durch bis zu drei generische Decken-APs. Die Suche bewertet ein Raster im Haus und auf der Terrasse, mit geringerem Gewicht für die Terrasse. Erst **WLAN übernehmen** speichert die Änderungen. Abbrechen verwirft sie.

Die Karte schätzt den Empfang in 1,20 m Höhe aus Entfernung, Frequenz, Leistung und durchquerten Wandflächen einschließlich Öffnungen. Wandmaterialien sind Annahmen und pro Wand einstellbar. Der Prozentwert bezeichnet den Anteil der Innenmesspunkte ab −67 dBm. Profile berücksichtigen unterstützte Bänder und typische Aufstellhöhen. Sendeleistung und Dämpfung sind veränderliche Planungsannahmen. Das Modell simuliert keine herstellerspezifischen Antennendiagramme, Störungen, Reflexionen oder Datenraten. Die PoE-Angabe beschreibt die vorgesehene Versorgung, keine Leitungsprüfung.

## Bearbeiten und Ansichten

- Beim Wechsel zwischen **Grundriss**, **3D-Ansicht** und **Rundgang** bleiben Ausschnitt, Kameraposition und Sichtfeld im geöffneten Projekt erhalten. Nach dem Neuladen beginnt die Ansicht wieder in der Ausgangsposition.
- Auf dem Tablet verschieben zwei Finger den Plan und zoomen um ihre Mitte. Ein neues Objekt wird nach dem Platzieren ausgewählt. Die Seitenleiste zeigt die passenden Einstellungen.
- Bei Innenwänden und Raumgrenzen verändern **Länge** und **Winkel** den Endpunkt. **Winkel sperren** begrenzt das Ziehen auf die Wandachse. Verbundene Endpunkte folgen der Änderung. Unpassende Öffnungen oder widersprüchliche Winkelsperren verhindern das Speichern der Änderung.
- Wandgeräte bis 1 cm Abstand zur Montageposition und Möbel bis 3 cm Abstand zur nächsten Wandfläche folgen beim Verschieben. Unter **Wandbindung** lassen sich Möbel an die Wand stellen oder lösen. Frei platzierte Elektrosymbole bleiben am gewählten Punkt.
- Im Grundriss mit Strg oder auf dem Mac mit Cmd und **C**, **V**, **D** kopieren, einfügen oder duplizieren. Die Zwischenablage gilt nur im Planer. Pfeiltasten verschieben die Auswahl um 1 cm, mit Umschalt um 10 cm. Öffnungen bewegen sich entlang ihrer Wand. Außenwände und Räume sind hiervon ausgenommen.
- Eine Wand auswählen und **Wandansicht** öffnen. Das kleine Dreieck zeigt die Blickrichtung. Seite wechseln, ein Objekt auswählen und die Abstände links und über dem fertigen Boden ablesen. Gezeigt werden Öffnungen, wandmontierte Geräte und vereinfachte Möbel bis 40 cm Wandabstand. **Im Plan bearbeiten** führt direkt zum Objekt.
- Einen Schalter auswählen und unter **Verbindungen** die Ziele zuweisen. Doppelschalter haben zwei Kanäle. Lichtschalter, Taster und Dimmer schalten Leuchten ein oder aus. Jalousieschalter steuern den Sonnenschutz, Markisenschalter die Terrassenmarkise. Im Rundgang den Schalter antippen und die Schaltfläche im Bedienfeld verwenden. Gestrichelte Linien im Plan zeigen die Zuordnung. Sie stellen keine Leitungswege dar. Im Feld **Bedienwunsch im PDF** je Kanal ergänzen, welche Wippe was auslösen soll, etwa „Linke Wippe kurz ein/aus, lang dimmen“. Dieser Text beschreibt die gewünschte Funktion für das Gespräch mit dem Fachbetrieb. Die Simulation bleibt unverändert.
- **PDF → Elektro** kombiniert Grundriss und Wandplan mit Elektroplan, Anschlussliste, Schaltübersicht und Schaltliste. Im Wandplan zeigt ein Punkt den Wandanfang. Aus dieser Richtung gelten links und rechts. Die Schaltübersicht verbindet Schaltstellen und Ziele. Die Schaltliste nennt Ort, Höhe, Einsatz, Funktion und Ziel für jede Zuordnung. Gemeinsame Ziele, mehrere Bedienstellen und noch offene Zuordnungen sind gekennzeichnet. Die Angaben sind Planungswünsche. Schaltungsart, Leitungswege und Ausführung mit dem Elektrofachbetrieb festlegen.

## Zeichnen und Einrichten

- In der **3D-Ansicht** zum Drehen ziehen oder mit dem Handsymbol auf Verschieben umschalten. Plus und Minus ändern den Zoom. Möbel lassen sich durch Antippen auswählen.
- **Messen** setzt eine bleibende Maßlinie. Zwei Punkte anklicken oder die Strecke ziehen. Die Länge verschiebt den zweiten Messpunkt, der Versatz die Beschriftung mit der Maßlinie. Bei aktivem Einrasten werden Endpunkte an Wandachsen, Wandflächen und den Kanten oder Mittelpunkten von Öffnungen ausgerichtet. Diese Punkte folgen Änderungen. Für unabhängige Maße **An Bauteilen mitführen** deaktivieren. **Hinweispfeil** beginnt an der Pfeilspitze. Die Einträge sind einzeln für das Grundriss-PDF abschaltbar. Unter **Darstellung → Markierungen** lassen sie sich im Editor ausblenden.
- **Mehrfach** oder Umschalttaste zum Auswählen von Möbeln und Elektropunkten. Objekte antippen oder auf freier Fläche einen Rahmen um die Mittelpunkte ziehen. Auf dem Tablet mit **Fertig** zur Bearbeitung. Die Seitenleiste bietet Ausrichten, gleichmäßige Abstände ab drei Objekten, Gruppieren, Kopieren und Auflösen. Beim gemeinsamen Verschieben bleibt die Anordnung erhalten. Die Wandzuordnung von Steckdosen danach prüfen.
- Möbel unter **Über Boden** in der Höhe versetzen. **Aufstellen auf** übernimmt einmalig Mittelpunkt, Drehung und Oberkante des ausgewählten Möbels. Für gemeinsames Verschieben beide Objekte gruppieren. **Oberfläche** und Farbfelder verändern den 3D-Eindruck. **Abstand zur Wand** bewegt ein Möbelstück relativ zur nächsten achsparallelen Wand entlang seiner Mittellinie.
- **Planvorlage** lädt eine Seite aus einem PDF oder ein PNG/JPEG. Zwei weit auseinanderliegende Punkte einer bekannten Maßstrecke markieren und den Abstand in Zentimetern eingeben. Nach Übernahme die Vorlage ausrichten und fixieren. Die Größe der Bodenplatte bleibt unverändert. Die Vorlage ist eine Zeichenhilfe, keine automatische Wandübernahme.
- Die gewählte Seite wird als Bild mit maximal 3200 Pixeln Kantenlänge lokal in IndexedDB abgelegt. Das exportierte JSON enthält dieses Bild und damit eventuell Adressen und Planköpfe. Freigabelinks und Grundriss-PDFs enthalten kein Vorlagenbild. Eigene Hinweise sind im Freigabelink enthalten. Entfernen löst die Verknüpfung im Entwurf. Die Bilddaten können für Rückgängig und Projektkopien im Browser verbleiben.

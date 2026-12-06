# Bekannte Einschränkungen – Version 1.0.0

## Auslieferung und Plattform

1. **Kein Windows-Build in dieser Umgebung erzeugt.**
   Der Build wurde auf Fedora vorbereitet und geprüft, aber nicht als
   Windows-`.exe` gebaut. Ein echter Windows-Build und ein Windows-Laufzeittest
   stehen aus. Details: `BUILD_WINDOWS.md`.

2. **Kein vollständiger Tauri-Build unter Fedora.**
   Die Systembibliotheken `glib-2.0`, `gtk+-3.0`, `webkit2gtk-4.1`,
   `javascriptcoregtk-4.1`, `libsoup-3.0` und `librsvg-2.0` fehlen in der
   Build-Umgebung. Frontend, Domain, Persistenzkern und Tests laufen; der
   native Tauri-Build wurde deshalb nicht ausgeführt.

3. **Unsignierter Installer.**
   Ohne Code-Signing-Zertifikat kann Windows SmartScreen beim ersten Start
   warnen. Die Anwendung selbst ist davon nicht betroffen.

4. **Keine automatischen Updates.**
   Version 1.0.0 enthält keinen Updater. Neue Versionen werden als Installer
   ausgeliefert.

5. **WebView2 auf Windows 10.**
   Der NSIS-Installer enthält die WebView2-Laufzeit offline. Auf sehr alten
   oder stark eingeschränkten Windows-10-Installationen kann die Installation
   der Laufzeit dennoch an Systemrichtlinien scheitern. Windows 11 bringt
   WebView2 regulär mit.

## Bedienung

6. **Zuletzt verwendete Profile sind reiner Bedienkomfort.**
   Die Liste liegt in `localStorage` und enthält nur Pfad, Anzeigename und
   Saisonbezeichnung. Sie ist keine zweite Datenbank und nicht zum Öffnen einer
   `.hkc`-Datei erforderlich. Nicht mehr vorhandene Pfade werden beim Öffnen
   aus der Liste entfernt.

7. **Kein automatisches Öffnen des letzten Profils.**
   Beim Start erscheint immer die Profil-Startansicht. Das verhindert
   unbeabsichtigte Änderungen am falschen Profil.

8. **Ein Fenster, ein Profil.**
   Es ist immer genau eine Saison geöffnet. Paralleles Bearbeiten derselben
   `.hkc`-Datei in mehreren Fenstern ist nicht vorgesehen.

9. **Sehr große Tabellen.**
   Tabellen sind horizontal scrollbar und werden nicht abgeschnitten. Bei
   außergewöhnlich vielen Spalten ist Scrollen erforderlich.

## PDF

10. **PDF-Übergabe an die native Schicht als Byte-Array.**
    Die PDF-Bytes werden über die Tauri-IPC als JSON-Zahlenarray übergeben.
    Das funktioniert zuverlässig, ist bei sehr großen PDFs aber weniger
    effizient als eine Base64- oder Binärübergabe. Die erzeugten PDFs sind
    korrekt und vollständig.

11. **PDF-Layout ist auf A4 Hochformat ausgelegt.**
    Es gibt keine benutzerdefinierte Seitenausrichtung oder Papiergröße.

12. **Keine PDF-Digital-signatur und keine Barrierefreiheits-Tags.**
    Die PDFs sind normale, druckbare Dokumente ohne Signatur oder
    PDF/UA-Kennzeichnung.

## Entwicklung

13. **PDF.js wird nur in Tests verwendet.**
    Die Produktionsanwendung enthält kein PDF.js. Die PDF-Erzeugung nutzt
    pdfmake mit eingebettetem Roboto-VFS und funktioniert offline.

14. **Tauri-CSP ist nicht gesetzt.**
    Die Anwendung lädt ausschließlich lokale Ressourcen und führt keine
    Netzwerkaufrufe aus. Eine verschärfte Content-Security-Policy ist eine
    sinnvolle spätere Härtung, wurde aber nicht ungetestet aktiviert.

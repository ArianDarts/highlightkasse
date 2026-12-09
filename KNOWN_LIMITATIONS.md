# Bekannte Einschränkungen – Version 1.2.0

## Auslieferung und Plattform

1. **Windows-Build über GitHub Actions, kein lokaler Windows-Build.**
   Entwicklung und Tests laufen lokal unter Fedora. Der Windows-Installer wird
   im Workflow `.github/workflows/build.yml` auf `windows-latest` erzeugt und
   als Artefakt `Highlightkasse-Windows-Installer` bereitgestellt. Tags `v*`
   erzeugen zusätzlich ein GitHub-Release. Details: `BUILD_WINDOWS.md`.

2. **Kein vollständiger Tauri-Build unter Fedora.**
   Die Systembibliotheken `glib-2.0`, `gtk+-3.0`, `webkit2gtk-4.1`,
   `javascriptcoregtk-4.1`, `libsoup-3.0` und `librsvg-2.0` fehlen in der
   lokalen Build-Umgebung. Frontend, Domain, Persistenzkern und Tests laufen;
   der native Tauri-Build wird deshalb über Actions erzeugt.

3. **Kein Windows-Laufzeittest in dieser Umgebung.**
   Der Installer kann über Actions gebaut werden; ein Start- und
   Bedienungstest auf einem echten Windows-10/11-System ist in der
   Linux-Entwicklungsumgebung nicht möglich und bleibt manueller
   Abnahmeschritt.

4. **Unsignierter Installer.**
   Ohne Code-Signing-Zertifikat kann Windows SmartScreen beim ersten Start
   warnen. Die Anwendung selbst ist davon nicht betroffen.

5. **Keine automatischen Updates.**
   Version 1.2.0 enthält keinen Updater. Neue Versionen werden als Installer
   über GitHub Releases ausgeliefert.

6. **WebView2 auf Windows 10.**
   Der NSIS-Installer enthält die WebView2-Laufzeit offline. Auf sehr alten
   oder stark eingeschränkten Windows-10-Installationen kann die Installation
   der Laufzeit dennoch an Systemrichtlinien scheitern. Windows 11 bringt
   WebView2 regulär mit.

7. **Rust-Persistenztests lokal nicht ausführbar.**
   In der lokalen Fedora-Umgebung fehlt ein C-Compiler (`cc`). Die
   Rust-Persistenztests brechen daher mit `error: linker 'cc' not found` ab.
   Frontend-, Domain- und UI-Tests laufen vollständig; maßgeblich für die
   Persistenzschicht sind die CI und die Windows-Toolchain. Es wird nicht
   behauptet, dass die Rust-Tests lokal erfolgreich gelaufen sind.

## Bedienung

8. **Zuletzt verwendete Profile sind reiner Bedienkomfort.**
   Die Liste liegt in `localStorage` und enthält nur Pfad, Anzeigename und
   Saisonbezeichnung. Sie ist keine zweite Datenbank und nicht zum Öffnen einer
   `.hkc`-Datei erforderlich. Nicht mehr vorhandene Pfade werden beim Öffnen
   aus der Liste entfernt.

9. **Kein automatisches Öffnen des letzten Profils.**
   Beim Start erscheint immer die Profil-Startansicht. Das verhindert
   unbeabsichtigte Änderungen am falschen Profil.

10. **Ein Fenster, ein Profil.**
    Es ist immer genau eine Saison geöffnet. Paralleles Bearbeiten derselben
    `.hkc`-Datei in mehreren Fenstern ist nicht vorgesehen.

11. **Theme ist lokal, nicht Teil der Datei.**
    Die Light-/Dark-Auswahl wird unter `highlightkasse.theme.v1` im lokalen
    Speicher abgelegt. Sie wird nicht mit der `.hkc`-Datei weitergegeben und
    gilt pro Rechner bzw. Browserprofil.

12. **Beibehaltener Preis ist keine dauerhafte Historie.**
    Die Preis-Beibehaltung schützt betroffene Highlights vor einer
    unmittelbaren Neuberechnung. Eine spätere vollständige Neuberechnung kann
    den Preis weiterhin aktualisieren. Das ist beabsichtigt.

13. **Sehr große Tabellen.**
    Tabellen sind horizontal scrollbar und werden nicht abgeschnitten. Bei
    außergewöhnlich vielen Spalten ist Scrollen erforderlich.

## PDF

14. **PDF-Übergabe an die native Schicht als Byte-Array.**
    Die PDF-Bytes werden über die Tauri-IPC als JSON-Zahlenarray übergeben.
    Das funktioniert zuverlässig, ist bei sehr großen PDFs aber weniger
    effizient als eine Base64- oder Binärübergabe. Die erzeugten PDFs sind
    korrekt und vollständig.

15. **PDF-Layout ist auf A4 Hochformat ausgelegt.**
    Es gibt keine benutzerdefinierte Seitenausrichtung oder Papiergröße.

16. **Keine PDF-Digital-signatur und keine Barrierefreiheits-Tags.**
    Die PDFs sind normale, druckbare Dokumente ohne Signatur oder
    PDF/UA-Kennzeichnung.

## Entwicklung

17. **PDF.js wird nur in Tests verwendet.**
    Die Produktionsanwendung enthält kein PDF.js. Die PDF-Erzeugung nutzt
    pdfmake mit eingebettetem Roboto-VFS und funktioniert offline.

18. **Tauri-CSP ist nicht gesetzt.**
    Die Anwendung lädt ausschließlich lokale Ressourcen und führt keine
    Netzwerkaufrufe aus. Eine verschärfte Content-Security-Policy ist eine
    sinnvolle spätere Härtung, wurde aber nicht ungetestet aktiviert.

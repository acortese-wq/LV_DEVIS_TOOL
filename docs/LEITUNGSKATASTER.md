# Leitungsbestand schweizweit (22.11.2026)

App-Konzept und Urheber: **Alessandro Cortese**. Auftrag: Swisscom-Netz (`rida:swisscom-wms-phy_sia405`) einbinden – «finde eine Möglichkeit schweizweit».

## Ergebnis der Abklärung

| Quelle | Abdeckung | Zugang | Eignung |
|---|---|---|---|
| Swisscom Geo-Portal / RIDA (`www.swisscom.ch/rida/online/…`) | Swisscom-Netz CH | nur mit Swisscom-Login (SSO); jede Adresse leitet ohne Anmeldung zum Login | nur persönlich; bleibt als Link «Swisscom Netzauskunft» + PDF-/DXF-Import |
| **Leitungskataster der Kantone auf geodienste.ch** (SIA 405 LKMap, WMS `https://geodienste.ch/db/leitungskataster_v2_0_0/deu`) | **eine Ebene für die ganze Schweiz** | je Kanton: frei 4 (AG nur SBB, AI, GE nur Abwasser, GL), Freigabe nötig 7 (JU, LU, NW, OW, SH, TG, ZG), im Aufbau/keine Daten 16 (u. a. GR, ZH, BE, SG, TI, VD) | **umgesetzt**: der Dienst zeigt je Kanton Leitungen oder den Status direkt in der Karte |
| Leitungskataster Schweiz (LKCH, swisstopo) | – | vom Bundesrat am 2.10.2026 sistiert (Finanzierung) | keine Quelle |
| Bundesebenen geo.admin.ch | nur grosse Anlagen | frei | schon heute über den Ebenen-Katalog: Elektrische Anlagen > 36 kV (BFE), Konsultationsbereiche Rohrleitungen (BFE), Glasfaser FTTB/FTTH und Koaxial (BAKOM) |

Quellen: geodienste.ch Dienstliste (`/info/services.csv?base_topics=leitungskataster`), GetCapabilities (77 Ebenen, EPSG:2056/3857/4326, `Access-Control-Allow-Origin: *`), Nutzungsbedingungen je Kanton; Medienmitteilung Bundesrat 2.10.2026.

## Umgesetzt

- Ebenen-Katalog der Karte: Direktwahl-Chip **«Leitungskataster (Kantone, geodienste.ch)»** (auch in der Suche, auch wenn der geo.admin-Katalog nicht lädt), Deckkraft einstellbar.
- WMS `leitungskataster_v2_0` (Web-Mercator), französisch über `/fra`. Quellenangabe in der Karte: «© Kantone / geodienste.ch – Leitungskataster (SIA 405 LKMap)».
- Hinweis bei aktiver Ebene: Status je Kanton; frei sind derzeit nur Teile; **ersetzt keine Werkleitungsauskunft (Planauskunft) vor Baubeginn**.
- Nur Anzeige in der Karte: keine Übernahme in Bericht, PDF oder Projekt; Einstellung nur im Browser (`lvd-km-ov`). Keine Kostenwirkung.
- Test `t146`; echt geprüft (Aarau: Leitungen «frei erhältlich, nicht vollständig»; Zug: «Freigabe erforderlich»; Chur: «im Aufbau»).

![Echttest: Aarau, Zug, Chur](3d/leitungskataster-echttest.png)

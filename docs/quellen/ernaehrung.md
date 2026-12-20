# Nexus Ernährungs-Datenbank (foods.json / food-units.json)

Offline-Lebensmitteldatenbank für den lokalen Freitext-Parser (Eingaben wie „3 Eier mit Toastbrot und Schinken“).

## Dateien
| Datei | Inhalt |
|---|---|
| `foods.json` | 838 Lebensmittel / Gerichte (inkl. Markenartikel mit Stückgewicht wie Ü-Ei, Knoppers, Barebells), 6 392 eindeutige Synonyme |
| `food-units.json` | 68 generische Einheiten (Aliasse, Fallback-Gramm, Art), Zahlwörter, Größenwörter, Stoppwörter, Zubereitungs-Zuschläge |
| `build_foods.py` | Quelle der Daten (eine Zeile `F(...)` je Lebensmittel); erzeugt `foods.json` und hängt automatisch Umlaut-freie Schreibweisen an (ä→ae, ö→oe, ü→ue, ß→ss) |
| `build_units.py` | erzeugt `food-units.json` |
| `validate_foods.py` | Validator (siehe unten) |

Neu bauen: `python3 build_units.py && python3 build_foods.py && python3 validate_foods.py`

## Schema (pro Eintrag)
`id, n (Anzeigename), cat, syn[], per100{kcal,p,c,f,fib[,alc]}, units{einheit: g|ml}, def{u,q}, src`, optional `ml: true` (Werte je 100 ml, Einheiten in ml).

## Konventionen und Entscheidungen
- **Kohlenhydrate wie auf EU-Etiketten**: `c` = verfügbare Kohlenhydrate **ohne** Ballaststoffe, `fib` getrennt. USDA-Werte (Kohlenhydrate „by difference“, inkl. Ballaststoffe) wurden umgerechnet: c = carbohydrate − fiber. Energie folgt den EU-Faktoren 4/4/9/2 (+7 Alkohol).
- **Essbarer Anteil**: Alle Stückgewichte gelten für den essbaren Teil, ohne Schale, Kern oder Knochen. Ei = 55 g (Gr. M/L ohne Schale), Banane = 120 g, Apfel = 170 g, Orange = 140 g, Hähnchenschenkel = 130 g Fleisch mit Haut, halbes Brathähnchen = 300 g, Wassermelonenscheibe = 250 g Fruchtfleisch.
- **Gekocht vs. roh**:
  - Beilagen (Nudeln, Reis, Couscous, Quinoa, Bulgur, Linsen) sind standardmäßig **gekocht**. Rohwaren gibt es als eigene Einträge („nudeln roh“, „reis roh“, „linsen roh“, „couscous roh“).
  - Hähnchenbrust, Pute, Steak, Schwein und Fisch sind standardmäßig **gegart** (das, was auf dem Teller liegt). Dazu gibt es einen eigenen Eintrag `hähnchenbrust roh` für Meal-Prep-Wiegen.
  - Hackfleisch und Mett sind **roh gewogen** (Packungsangabe). Die Portion (125 g) entspricht dem Rohgewicht.
- **Getränke** stehen per 100 ml (`ml: true`). Glas = 200 ml, Tasse = 150 ml (Kaffee) bzw. 200 ml (Tee/Cappuccino), Dose = 330 ml (Energy 250 ml), Flasche = 500 ml, Bierglas = 300 ml. Alkohol steht in `per100.alc` (g Ethanol/100 ml).
- **Defaults (`def`)** = typische Menge eines Jugendlichen/jungen Erwachsenen ohne Mengenangabe, z. B. Toast 2 Scheiben, Brötchen 1 Stück, Nudeln 250 g gekocht, Reis 200 g gekocht, Schinken 2 Scheiben, Gouda 2 Scheiben, Ei 2 Stück, Avocado ½, Skyr 250 g, Magerquark 250 g, Haferflocken 50 g, Butter 8 g, Nutella 15 g, Chips 50 g, Döner 1 Stück (400 g).
- **Becher**: Joghurt 150 g, Magerquark 250 g, Skyr 450 g (übliche DE-Handelsgröße; der Default ist trotzdem 250 g).
- **Pizza**: Einheit `pizza` = ganze Pizza (Pizzeria 380 g, TK 330 g), `stück` = ein Slice (50 bzw. 55 g).
- **Gerichte** (Döner, Currywurst-Pommes, Spaghetti Bolognese, belegte Brötchen …) wurden aus den Komponenten der Datenbank berechnet. Die Zusammensetzung steht jeweils in `src`.
- **Zuckerfreie Getränke/Kaffee/Tee/Wasser/Kreatin**: Unter 10 kcal/100 g prüft der Validator eine absolute Toleranz von ±5 kcal statt ±12 %.
- **Synonyme** sind kleingeschrieben und global eindeutig. Mehrwort-Synonyme wie „griechischer joghurt“, „currywurst mit pommes“, „kaffee mit milch“ oder „proteinshake mit milch“ stehen bewusst drin, damit „longest match“ vor einer Zerlegung greift.
  - Generische Wörter sind auf den wahrscheinlichsten Eintrag gelegt: „käse“ → Gouda, „milch“ → 1,5 %, „quark“ → Magerquark, „joghurt“ → Natur 3,5 %, „brot“ → Mischbrot, „schinken“ → Kochschinken, „hackfleisch“ → gemischt, „hähnchen/chicken“ → Hähnchenbrust gegart, „pizza“ → Salami, „saft“ → Apfelsaft, „sauce/soße“ → Döner-/Knoblauchsauce, „proteinshake“ → mit Wasser, „öl“ → Raps-/Sonnenblumenöl.

## Hinweise für den Parser
1. Text klein schreiben und Satzzeichen entfernen. Ein Komma zwischen Ziffern ist der Dezimaltrenner („1,5 l“).
2. **Longest match auf Wortgrenzen.** Sonst trifft „ei“ in „reis“.
3. Mengen: Zahl (oder Zahlwort aus `numbers`) + optional Größenwort (`sizes`, Faktor) + optional Einheit + Lebensmittel.
   - Gramm-/ml-Angaben direkt verwenden.
   - Für Einheiten zuerst `food.units[unit]` nehmen, sonst den Fallback `food-units.units[unit].g`, bei fehlender Einheit `def`.
4. Mehrdeutige Wörter sind sowohl Einheit als auch Lebensmittel: „riegel“, „shot(s)“, „kurzer“, „piccolo“, „scoop“; außerdem „halbe“ und „viertel“ als Zahl **und** Einheit.
   - Folgt ein Lebensmittel, ist das Wort eine Einheit bzw. ein Zahlwort („2 Riegel Kinderschokolade“, „eine halbe Pizza“).
   - Steht es allein, ist es ein Lebensmittel bzw. eine Einheit des davor genannten Getränks („eine Halbe“ = 500 ml Bier).
5. `fillers_cooking` nur anwenden, wenn der Eintrag die Zubereitung nicht schon enthält. „Schnitzel paniert“ bekommt keinen Zuschlag, denn Schnitzel ist bereits paniert. „Hähnchenbrust gebraten“ bekommt +5 g Fett.

## Plausibilitätsprüfung (Ergebnis)
`validate_foods.py` prüft:
- eindeutige IDs;
- global eindeutige, kleingeschriebene Synonyme;
- vollständige und nicht-negative per100-Werte;
- Makros ≤ 100 g;
- Energie: kcal ≈ 4p + 4c + 9f + 2fib (+7alc), Toleranz ±12 %;
- dass jedes `def.u` in `units` steht;
- gültige Einheitengewichte;
- dass jede verwendete Einheit in `food-units.json` steht;
- dass es keine Alias-Kollisionen zwischen Einheiten gibt.

**Ergebnis: PASS. 838/838 Einträge geprüft, maximale Energieabweichung 11,1 % (Sternfrucht).** Fast alle Einträge liegen unter 5 %.

Bei einigen USDA-Einträgen wurde kcal auf EU-Faktoren umgerechnet, weil USDA artspezifische Atwater-Faktoren verwendet: Himbeeren, Paprika, Zitrone, Chiasamen, Champignons, Gurke, Sauerkraut. In `src` steht dann „kcal nach EU-Faktoren“ bzw. „angepasst“.

## Quellen
- **USDA FoodData Central, SR Legacy** (Public Domain) für generische Lebensmittel. Zitiert ist jeweils die USDA-Lebensmittelbezeichnung.
  - FDC-IDs stehen nur dort, wo sie sicher bekannt sind: Banane 173944, Apfel 171688, Ei 171287, Hähnchenbrust gebraten 171477, Mandeln 170567, Avocado 171705.
  - Die FDC-API (api.nal.usda.gov) war aus dieser Umgebung nicht erreichbar (Proxy 403). Deshalb wurden die übrigen IDs nicht online verifiziert.
- **Deutsche Produktetiketten / Herstellerangaben** für DE-spezifische und Markenprodukte, nur einzelne Nährwerte, keine Datenbankkopie: Ferrero (Nutella, kinder, Milch-Schnitte, hanuta), Mars, HARIBO, Bahlsen, Kölln, Kellogg's, Arla, Ehrmann, Müller, Weihenstephan, Philadelphia, Rügenwalder, Meica, Gutfried, iglo, Hawesta, Thomy, Heinz, Hela, Löwensenf, Barilla, Wasa, Oatly, Alpro, Red Bull, Club-Mate, Paulaner.
- **Web-Recherche (dieser Lauf)**:
  - Fanta Orange DE: 32 kcal / 7,6 g Zucker pro 100 ml (REWE-Produktseiten).
  - Lipton Ice Tea Pfirsich DE: 13 kcal/100 ml.
  - Capri-Sun Orange-Peach: 34 kcal/100 ml.
  - McDonald's DE (über fatsecret/nutriscan/fddb): Big Mac 545 kcal/232 g, Cheeseburger 307 kcal/121 g, Hamburger 259 kcal, 6 McNuggets 267 kcal/109 g.
  - Döner laut Presse (Stuttgarter Zeitung, Blick, Utopia) 600–1000 kcal, typisch etwa 700–750 kcal. Der berechnete Wert hier liegt bei 748 kcal.
  - mcdonalds.com selbst war aus der Sandbox nicht abrufbar.
- **BLS-Größenordnungen** (Bundeslebensmittelschlüssel) als Plausibilitätsrahmen für typisch deutsche Gerichte und Gemüse.

## Bekannte Einschränkungen
- Gerichte (Döner, Pizza, Burger, Asia-Teller, Bowls, Eintöpfe) schwanken real um ±25 %. Die Werte sind repräsentative Mittel.
- Markenprodukte ändern Rezepturen, etwa bei Zuckerreduktion von Limonaden, Eistee und Capri-Sun. Werte mit Stand der Recherche.
- Mehrere ähnliche Produkte sind bewusst zusammengefasst, z. B. Pizza Hawaii/Tonno/Funghi → Margherita, Brie → Camembert, Monster → Energy-Eintrag mit Einheit „große dose“ = 500 ml.
- Ballaststoffe für Markensüßwaren ohne Angabe sind 0 (z. B. Nutella, kinder).
- Fett aus der Zubereitung (Bratöl) steckt nur in Einträgen mit „gebraten/frittiert“ im Namen. Sonst kommt es über `fillers_cooking`.
- Keine Mikronährstoffe, kein Salz, kein Zucker separat.

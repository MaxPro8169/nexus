# Datenquellen für Gym, Ernährung und Schlaf

- **Ferien und Feiertage** (`frei.json`): Land Brandenburg, siehe [frei.md](frei.md).
- **Übungen** (`src/data/exercises.json`): [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense, gemeinfrei), 887 Übungen plus 18 eigene Ergänzungen (`nx_…`), deutsche Namen und Muskel-Zuordnung überarbeitet. Bilder werden direkt von GitHub geladen.
- **Splits und Trainingswissen** (`splits.json`, `gym-guide.json`): Quellen stehen in jedem Eintrag (`src`), u. a. Schoenfeld et al., NSCA, ISSN, Pelland et al.
- **Nährwerte** (`foods.json`, `food-units.json`): USDA FoodData Central (SR Legacy) und typische deutsche Packungsangaben, siehe [ernaehrung.md](ernaehrung.md). Grobe Schätzwerte, nicht grammgenau.
- **Schlaf** (`sleep.json`): AASM, National Sleep Foundation und Studien, siehe [schlaf.md](schlaf.md). Ersetzt keinen ärztlichen Rat.
- **Markenprodukte** (`produkte-de.json`, Barcode-Scanner, Online-Suche): [Open Food Facts](https://world.openfoodfacts.org) – Daten unter der [Open Database License (ODbL)](https://opendatacommons.org/licenses/odbl/1-0/), © Open-Food-Facts-Mitwirkende. `produkte-de.json` ist ein Auszug der in Deutschland meistgescannten Produkte; aussortiert wurden Einträge ohne vollständige Nährwerte, mit ungültigem Barcode oder mit unplausiblen Werten (Kalorien passen nicht zu Eiweiß/Kohlenhydraten/Fett). Der Auszug steht ebenfalls unter der ODbL.
- **Barcode-Erkennung**: [zxing-wasm](https://github.com/Sec-ant/zxing-wasm) / [barcode-detector](https://github.com/Sec-ant/barcode-detector) (MIT, zxing-cpp Apache-2.0), läuft komplett auf dem Gerät.

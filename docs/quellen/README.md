# Datenquellen für Gym, Ernährung und Schlaf

- **Übungen** (`src/data/exercises.json`): [free-exercise-db](https://github.com/yuhonas/free-exercise-db) (Unlicense, gemeinfrei), 887 Übungen plus 18 eigene Ergänzungen (`nx_…`), deutsche Namen und Muskel-Zuordnung überarbeitet. Bilder werden direkt von GitHub geladen.
- **Splits und Trainingswissen** (`splits.json`, `gym-guide.json`): Quellen stehen in jedem Eintrag (`src`), u. a. Schoenfeld et al., NSCA, ISSN, Pelland et al.
- **Nährwerte** (`foods.json`, `food-units.json`): USDA FoodData Central (SR Legacy) und typische deutsche Packungsangaben, siehe [ernaehrung.md](ernaehrung.md). Grobe Schätzwerte, nicht grammgenau.
- **Schlaf** (`sleep.json`): AASM, National Sleep Foundation und Studien, siehe [schlaf.md](schlaf.md). Ersetzt keinen ärztlichen Rat.

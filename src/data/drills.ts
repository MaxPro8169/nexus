// Allgemeine Inhalte (nicht persönlich): Handball-Übungen für die D-Jugend und Schnellstart-Links
import type { Drill } from '../lib/types';
export const DRILL_CATS: [string, string][] = [["warm", "Aufwärmen"], ["koord", "Ball & Koordination"], ["pass", "Passen & Fangen"], ["wurf", "Wurf"], ["angriff", "1:1 & Angriff"], ["abwehr", "Abwehr"], ["tw", "Torwart"], ["spiel", "Spielformen"], ["ende", "Abschluss"]];
export const DRILLS: Drill[] = [
{
"id": "d1",
"cat": "warm",
"n": "Parteiball 10 Pässe",
"min": 10,
"mat": "Ball, Leibchen",
"d": "Zwei Teams im halben Feld. Zehn Pässe in Folge ohne Ballverlust geben einen Punkt. Prellen verboten, so lernen die Kinder, sich freizulaufen und den Kopf hochzunehmen.",
"f": "Freilaufen, Übersicht"
},
{
"id": "d2",
"cat": "warm",
"n": "Prell-Fangen",
"min": 8,
"mat": "je Kind 1 Ball",
"d": "Alle prellen im Feld, zwei Fänger prellen auch. Wer abgeschlagen wird, wird mit Fänger. Nach 2 Minuten Hand wechseln.",
"f": "Prellen ohne Hinsehen"
},
{
"id": "d3",
"cat": "warm",
"n": "Brennball-Handball",
"min": 12,
"mat": "Ball, Matten, Hütchen",
"d": "Ein Team wirft ab und läuft um die Hütchenstrecke, das andere passt den Ball zu allen Feldspielern und dann zum „Brennmal“. Wer dann noch unterwegs ist, ist verbrannt.",
"f": "Werfen, Passen unter Druck"
},
{
"id": "d4",
"cat": "koord",
"n": "Prell-Parcours",
"min": 10,
"mat": "Hütchen, Bänke, Reifen",
"d": "Slalom rechts und links prellen, über die Bank steigen, in Reifen tippen, am Ende Wurf auf eine Matte. Als Staffel spielen, damit es Tempo hat.",
"f": "Ballführung beidhändig"
},
{
"id": "d5",
"cat": "koord",
"n": "Zwei-Ball-Koordination",
"min": 8,
"mat": "2 Bälle pro Paar",
"d": "Paare werfen sich gleichzeitig zwei Bälle zu, einer im Bogen, einer direkt. Steigern: im Gehen, im Laufen, mit Prellen.",
"f": "Hand-Auge-Koordination"
},
{
"id": "d6",
"cat": "pass",
"n": "Passviereck mit Nachlaufen",
"min": 10,
"mat": "4 Hütchen, 2 Bälle",
"d": "Vier Gruppen an den Ecken. Passen und dem Ball hinterherlaufen. Mit zweitem Ball schneller. Auf Kommando die Richtung wechseln.",
"f": "Passen in der Bewegung"
},
{
"id": "d7",
"cat": "pass",
"n": "Doppelpass-Gasse",
"min": 10,
"mat": "Hütchen, Tor",
"d": "Ein Läufer spielt in einer Gasse Doppelpässe mit zwei seitlichen Anspielern und schließt aufs Tor ab. Danach rotieren.",
"f": "Timing, Fangen im Lauf"
},
{
"id": "d8",
"cat": "pass",
"n": "Tempogegenstoß 2:1",
"min": 12,
"mat": "Ball, Tor",
"d": "Zwei Angreifer starten nach dem Pass vom Torwart, ein Abwehrspieler läuft nach. Ziel: in unter 6 Sekunden zum Abschluss kommen.",
"f": "Gegenstoß, Entscheidung"
},
{
"id": "d9",
"cat": "wurf",
"n": "Sprungwurf über Hindernis",
"min": 10,
"mat": "kleiner Kasten oder Weichboden",
"d": "Aus dem 3-Schritt-Rhythmus über einen niedrigen Kasten abspringen und werfen. Das schult Absprung und Höhe.",
"f": "Sprungwurf-Technik"
},
{
"id": "d10",
"cat": "wurf",
"n": "Zielwerfen in die Ecken",
"min": 10,
"mat": "Hütchen oder Ringe in den Torecken",
"d": "Die Torecken sind markiert, jede Ecke bringt Punkte, unten mehr als oben. Aus verschiedenen Positionen werfen.",
"f": "Wurfgenauigkeit"
},
{
"id": "d11",
"cat": "wurf",
"n": "Schlagwurf aus dem Lauf",
"min": 8,
"mat": "Bälle, Tor",
"d": "Anlauf, Ball fangen, drei Schritte, Schlagwurf. Auf den richtigen Fuß achten: Rechtshänder werfen mit links vorne.",
"f": "Schrittrhythmus"
},
{
"id": "d12",
"cat": "angriff",
"n": "1:1 in der Gasse",
"min": 12,
"mat": "Hütchen, Tor",
"d": "Ein Angreifer gegen einen Abwehrspieler in einer 4 m breiten Gasse. Durch Körpertäuschung zum Wurf kommen. Nach jedem Versuch die Rollen tauschen.",
"f": "Täuschung, Durchbruch"
},
{
"id": "d13",
"cat": "angriff",
"n": "2:2 mit Kreuzen",
"min": 12,
"mat": "Tor",
"d": "Zwei Angreifer üben Kreuzen und Übergeben gegen zwei Abwehrspieler. Ein Tor nach dem Kreuzen zählt doppelt.",
"f": "Zusammenspiel"
},
{
"id": "d14",
"cat": "abwehr",
"n": "Manndeckung ganzes Feld",
"min": 10,
"mat": "Leibchen",
"d": "Jeder hat einen festen Gegenspieler. Ziel ist es, Bälle abzufangen, ohne zu foulen. Passt gut zur offensiven Abwehr in der D-Jugend.",
"f": "Offensive Abwehr"
},
{
"id": "d15",
"cat": "abwehr",
"n": "Ball erobern im Kreis",
"min": 8,
"mat": "1 Ball pro Gruppe",
"d": "Vier Spieler passen außen im Kreis, einer in der Mitte versucht abzufangen. Wer den Ball berührt, tauscht.",
"f": "Antizipation"
},
{
"id": "d16",
"cat": "tw",
"n": "Torwart-Reaktion",
"min": 8,
"mat": "Tennis- oder Softbälle",
"d": "Der Trainer wirft aus kurzer Distanz schnell hintereinander auf verschiedene Ecken. Der Torwart pariert mit Händen und Beinen.",
"f": "Reaktion"
},
{
"id": "d17",
"cat": "spiel",
"n": "4+1 gegen 4+1 auf zwei Tore",
"min": 15,
"mat": "2 Tore, Leibchen",
"d": "Kleinfeldspiel quer zur Halle. Zusatzregel: Jeder muss den Ball einmal berührt haben, bevor geworfen wird.",
"f": "Spielverständnis"
},
{
"id": "d18",
"cat": "spiel",
"n": "Abschlussspiel mit Aufgabe",
"min": 15,
"mat": "Leibchen",
"d": "Normales Spiel. Tore nach Gegenstoß oder Kreuzen zählen doppelt. Am Ende mit den Kindern kurz besprechen, was geklappt hat.",
"f": "Anwenden im Spiel"
},
{
"id": "d19",
"cat": "ende",
"n": "Siebenmeter-Wettbewerb",
"min": 6,
"mat": "Tor",
"d": "Jedes Kind wirft einen Siebenmeter. Wer trifft, bleibt drin. Ein guter Abschluss mit Spannung.",
"f": "Nervenstärke"
},
{
"id": "d20",
"cat": "ende",
"n": "Auslaufen & Feedbackkreis",
"min": 5,
"mat": "–",
"d": "Locker auslaufen und dehnen. Im Kreis sagt jedes Kind eine Sache, die heute gut lief.",
"f": "Ruhe, Teamgeist"
}
];
export const QUICK_LINKS: { n: string; c: string; u: string }[] = [{"n": "Chrome", "c": "#2f6fe0", "u": "https://www.google.com"}, {"n": "Spotify", "c": "#1aa34a", "u": "https://open.spotify.com"}, {"n": "Discord", "c": "#5865f2", "u": "https://discord.com/app"}, {"n": "Steam", "c": "#1b2838", "u": "https://store.steampowered.com"}, {"n": "WhatsApp", "c": "#128c4a", "u": "https://web.whatsapp.com"}, {"n": "Claude", "c": "#d97757", "u": "https://claude.ai/new"}, {"n": "Gmail", "c": "#c5221f", "u": "https://mail.google.com"}, {"n": "Google Kalender", "c": "#1a73e8", "u": "https://calendar.google.com"}, {"n": "Classroom", "c": "#0f9d58", "u": "https://classroom.google.com"}, {"n": "WebUntis", "c": "#f39200", "u": "https://webuntis.com"}, {"n": "nuLiga", "c": "#00519e", "u": "https://hvbrandenburg-handball.liga.nu"}, {"n": "YouTube", "c": "#e10600", "u": "https://www.youtube.com"}, {"n": "Claude-Limit", "c": "#8a4a32", "u": "https://claude.ai/settings/usage"}];

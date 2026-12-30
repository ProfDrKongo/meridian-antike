"""v0.7 additions. Costs are work only. Materials speed construction, never block it."""
# Work, technology, upkeep, preferred material, permanent effects.
PROJECTS = {
    "Lagerhaus": (18, None, 1, "Holz", dict(food=2, capacity=2)),
    "Werkstatt": (21, "Maurer", 1, "Holz", dict(work=3)),
    "Karawanserei": (25, "Gilde", 1, "Pferde", dict(gold=3, capacity=1)),
    "Münzstätte": (28, "Gilde", 2, "Gold", dict(gold=5)),
    "Brunnen": (12, None, 0, "Stein", dict(health=1, capacity=1)),
    "Zisterne": (18, "Maurer", 1, "Stein", dict(health=1, food=1, capacity=2)),
    "Badeanlage": (26, "Maurer", 1, "Stein", dict(health=2, joy=1)),
    "Heilhaus": (24, "Archiv", 1, "Holz", dict(health=3, science=1)),
    "Archiv": (24, "Archiv", 1, "Papyrus", dict(science=2, culture=1)),
    "Schreibschule": (16, None, 1, "Papyrus", dict(science=1, slots=1)),
    "Theater": (26, "Archiv", 1, "Stein", dict(culture=3, joy=1)),
    "Versammlungshalle": (22, None, 1, "Holz", dict(culture=2, stability=2)),
    "Heiligtum": (14, None, 1, "Weihrauch", dict(culture=2, joy=1)),
    "Tempel": (30, "Maurer", 2, "Stein", dict(culture=4, stability=2, slots=1)),
    "Festplatz": (16, None, 0, "Holz", dict(culture=1, joy=1)),
    "Wachturm": (20, "Maurer", 1, "Stein", dict(defense=4, stability=1)),
    "Arsenal": (30, "Belagerung", 2, "Eisen", dict(defense=3, work=2, recruits=1)),
    "Rathaus": (27, "Gilde", 1, "Holz", dict(gold=2, capacity=3, stability=1)),
    "Gerichtshaus": (23, "Archiv", 1, "Stein", dict(stability=3, joy=1)),
    "Palast": (42, "Gilde", 2, "Gold", dict(culture=4, gold=3, capacity=2)),
    "Töpferei": (15, None, 1, "Holz", dict(work=1, food=1, gold=1)),
    "Hafenlager": (29, "Optik", 1, "Holz", dict(gold=3, food=2)),
}
MONUMENTS = {
    "Tempel von Karnak": (130, "Maurer", "Stein", dict(culture=3, joy=1)),
    "Königlicher Garten": (115, "Gilde", "Datteln", dict(food=2, health=2)),
    "Kaiserliches Observatorium": (140, "Optik", "Kupfer", dict(science=3, culture=1)),
    "Tempel von Jerusalem": (135, "Archiv", "Zedernholz", dict(stability=2, culture=4)),
    "Monumentales Wasserwerk": (120, "Maurer", "Stein", dict(capacity=4, health=2, food=1)),
}
LABELS = dict(food="Nahrung", work="Arbeit", gold="Gold", science="Wissen",
              capacity="Versorgung", joy="Zufriedenheit", defense="Stadt-LP",
              recruits="Rekruten-LP", culture="Kultur", stability="Stabilität",
              health="Gesundheit", slots="Spezialistenplätze")


def describe(effects):
    return ", ".join(f"{n:+} {LABELS[key]}" for key, n in effects.items())


BUILDINGS = {name: [work, 0, tech] for name, (work, tech, *_) in PROJECTS.items()}
WONDERS = {name: [work, 0, tech] for name, (work, tech, *_) in MONUMENTS.items()}
EFFECTS = {name: f"{describe(effect)} · Unterhalt {cost} · mit {good} +2 Bauarbeit"
           for name, (_, _, cost, good, effect) in PROJECTS.items()}
WONDER_EFFECTS = {name: f"Reichsweit {describe(effect)} · mit {good} +2 Bauarbeit"
                  for name, (_, _, good, effect) in MONUMENTS.items()}
REQUIRES = {"Tempel": "Heiligtum", "Arsenal": "Kaserne", "Badeanlage": "Brunnen",
            "Tempel von Karnak": "Tempel", "Tempel von Jerusalem": "Tempel",
            "Monumentales Wasserwerk": "Zisterne", "Kaiserliches Observatorium": "Bibliothek",
            "Königlicher Garten": "Brunnen"}

for name, requirement in REQUIRES.items():
    table = EFFECTS if name in EFFECTS else WONDER_EFFECTS
    table[name] += " · benötigt " + requirement
EFFECTS["Palast"] += " · 30 Kultur, einmal pro Reich"
EFFECTS["Hafenlager"] += " · Fluss- oder Küstenlage"
EFFECTS["Festplatz"] += " · ermöglicht Feste"
EFFECTS["Heiligtum"] += " · Feste fördern friedliche Beziehungen"
for name in MONUMENTS:
    WONDER_EFFECTS[name] += " · 25 Kultur"

SPECIALISTS = {
    "Gelehrter": dict(science=3), "Händler": dict(gold=4),
    "Handwerker": dict(work=2, gold=1), "Schreiber": dict(science=1, culture=2),
    "Baumeister": dict(work=3), "Heiler": dict(health=2, joy=1),
    "Ritualdiener": dict(culture=3, stability=1),
}
ROLES = {name: describe(effects) + " · −1 Nahrung" for name, effects in SPECIALISTS.items()}
# Gold, research, army cost per empire, administration per city, happiness, stability
SYSTEMS = {
    "Fürstenherrschaft": (0, 0, 0, 0, 0, 0),
    "Erbmonarchie": (2, -1, -1, 1, -1, 2),
    "Beamtenstaat": (0, 2, 1, 1, 0, 1),
    "Provinzialverwaltung": (1, -1, 1, -1, -1, 1),
    "Ratsverfassung": (-1, 1, 2, 0, 2, -1),
}
GOVERNMENTS = {name: " · ".join(f"{label} {number:+}" for label, number in zip(
    ("Gold", "Wissen", "Heereskosten", "Verwaltungskosten", "Zufriedenheit", "Stabilität"), values))
    for name, values in SYSTEMS.items()}
TRADITIONS = {
    "A": "Regionale Heiligtümer und ägyptische Tempelkulte",
    "B": "Iranische Kulttraditionen und Feuerheiligtümer",
    "C": "Ahnenverehrung, Staatsrituale und philosophische Schulen",
    "E": "Schriftgelehrsamkeit, Kalenderzyklen und Rituale der Maya-Stadtstaaten",
    "D": "Israelitische und judäische Traditionen, Schriftkultur und Tempelwesen",
}
STAGES = ("Siedlung", "Dorf", "Kleinstadt", "Stadt", "Großstadt", "Metropole")

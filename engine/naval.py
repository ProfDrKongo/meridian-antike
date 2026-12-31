"""Naval warfare, transport cargo, water classes, harbor & realm naval doctrines.

Pure, deterministic, JSON-serializable helpers designed for 100% backward
compatibility with legacy saves and replays.
"""
from __future__ import annotations

from typing import Any

from rules.catalog import canonical_terrain, is_water_unit

# Ship class specifications:
# - cargo_capacity: base transport slots (China gets +1 on transport-capable ships)
# - ocean_capable: True if allowed to enter deep sea (Tiefsee)
# - coastal_bombard: ranged bombard strength against coastal land/city targets
# - ram_bonus: extra melee damage against light vessels
# - blockade: True if ship can blockade adjacent enemy coastal cities
# - light: True if vulnerable to ram bonus
# - sight: base sight radius (Egypt gets +1 on coastal/river tiles)
# - hp: base max HP
SHIP_SPECS: dict[str, dict[str, Any]] = {
    "Flussbarke": {
        "cargo_capacity": 1,
        "ocean_capable": False,
        "coastal_bombard": 0,
        "ram_bonus": 0,
        "blockade": False,
        "light": True,
        "sight": 3,
        "hp": 6,
        "upkeep": 0,
        "role": "Nah-Transport",
    },
    "Galeere": {
        "cargo_capacity": 1,
        "ocean_capable": False,
        "coastal_bombard": 0,
        "ram_bonus": 2,
        "blockade": False,
        "light": True,
        "sight": 3,
        "hp": 8,
        "upkeep": 1,
        "role": "Küsten-Kampfschiff",
    },
    "Großtransporter": {
        "cargo_capacity": 3,
        "ocean_capable": True,
        "coastal_bombard": 0,
        "ram_bonus": 0,
        "blockade": False,
        "light": False,
        "sight": 3,
        "hp": 10,
        "upkeep": 1,
        "role": "Übersee-Transporter",
    },
    "Kriegsgaleone": {
        "cargo_capacity": 1,
        "ocean_capable": True,
        "coastal_bombard": 4,
        "ram_bonus": 1,
        "blockade": True,
        "light": False,
        "sight": 3,
        "hp": 12,
        "upkeep": 2,
        "role": "Linienschiff",
    },
    "Nil-Bote": {
        "cargo_capacity": 1,
        "ocean_capable": False,
        "coastal_bombard": 0,
        "ram_bonus": 0,
        "blockade": False,
        "light": True,
        "sight": 4,
        "hp": 8,
        "upkeep": 0,
        "role": "Fluss- & Küstenaufklärer",
    },
    "Trireme": {
        "cargo_capacity": 1,
        "ocean_capable": False,
        "coastal_bombard": 0,
        "ram_bonus": 2,
        "blockade": False,
        "light": True,
        "sight": 4,
        "hp": 8,
        "upkeep": 0,
        "role": "Antike Triere",
    },
}

# Land unit slot costs when embarking onto a transport ship.
UNIT_SLOT_COST: dict[str, int] = {
    "Wache": 1,
    "Holkan": 1,
    "Bote": 1,
    "Siedler": 1,
    "Bauarbeiter": 1,
    "Schütze": 1,
    "Unsterbliche": 1,
    "Armbrustschütze": 1,
    "Han-Pionier": 1,
    "Schleuderer": 1,
    "Makkabäer": 1,
    "Reiter": 2,
    "Streitwagen": 2,
    "Königsbote": 2,
    "Katapult": 2,
}

# Cultural naval doctrine summaries (tautology-free, verifiable in engine).
CIV_NAVAL_BONUSES: dict[str, dict[str, Any]] = {
    "A": {
        "title": "Küsten- & Nil-Affinität",
        "coastal_sight_bonus": 1,
        "delta_landing_malaria_shield": True,
        "early_coastal_transport": True,
        "summary": "+1 Sichtweite an Küsten/Flüssen, geringerer Seuchen-Malus bei Flussmündungs-Landungen, Flussbarke ohne Tech.",
    },
    "B": {
        "title": "Kriegs- & Flankendoktrin",
        "naval_ram_bonus": 2,
        "coastal_assault_bonus": 1,
        "summary": "+2 Ramm-/Flankenschaden im Seekampf, +1 Bonus gegen blockierte oder küstennahe Ziele.",
    },
    "C": {
        "title": "Hochsee- & Frachttradition",
        "extra_cargo_slots": 1,
        "storm_attrition_halved": True,
        "summary": "+1 Transport-Slot auf Frachtschiffen, halbiertes Sturmrisiko auf Hochsee-Überfahrten.",
    },
    "E": {
        "title": "Küstenwege der Stadtstaaten",
        "summary": "Holkan benötigen einen Slot. An Land nutzen die Maya ihre Waldwege. Auf See gelten die üblichen Fracht- und Sturmregeln.",
    },
    "D": {
        "title": "Küstenhandel & Reparatur",
        "harbor_gold_bonus": 1,
        "harbor_repair_bonus": 1,
        "summary": "+1 Gold/R in Hafenstädten bzw. bei Küstenhandel, +1 zusätzliche Schiffsreparatur in befreundeten Häfen.",
    },
}


def ship_spec(kind: str | None) -> dict[str, Any]:
    if not kind:
        return {}
    return SHIP_SPECS.get(kind, {})


def is_ocean_capable(kind: str | None) -> bool:
    return bool(ship_spec(kind).get("ocean_capable", False))


def coastal_bombard_power(kind: str | None) -> int:
    return int(ship_spec(kind).get("coastal_bombard", 0))


def unit_slot_cost(kind: str | None) -> int:
    if not kind or is_water_unit(kind):
        return 0
    return int(UNIT_SLOT_COST.get(kind, 1))


def ship_capacity(w: dict[str, Any], civ: str, kind: str | None) -> int:
    base = int(ship_spec(kind).get("cargo_capacity", 0))
    if base <= 0:
        return 0
    # China (C): Hochsee- & Frachttradition (+1 transport slot on cargo-capable ships)
    if civ == "C":
        base += 1
    return base


def ship_cargo_ids(unit: dict[str, Any]) -> list[str]:
    raw = unit.get("cargo_ids")
    return list(raw) if isinstance(raw, list) else []


def ship_cargo_used(w: dict[str, Any], ship: dict[str, Any]) -> int:
    total = 0
    units = w.get("units", {})
    for cid in ship_cargo_ids(ship):
        passenger = units.get(cid)
        if passenger:
            total += unit_slot_cost(passenger.get("k"))
    return total


def unit_contract_fields(w: dict[str, Any], unit: dict[str, Any]) -> dict[str, Any]:
    """Return UI/API contract metadata for a unit without mutating stored save dicts."""
    kind = unit.get("k")
    civ = unit.get("c", "")
    is_ship = is_water_unit(kind)
    cargo = [cid for cid in ship_cargo_ids(unit) if cid in w.get("units", {})] if is_ship else []
    cap = ship_capacity(w, civ, kind) if is_ship else 0
    used = sum(unit_slot_cost(w["units"][cid].get("k")) for cid in cargo) if is_ship else 0
    return {
        "cargo_ids": cargo,
        "cargo_capacity": cap,
        "cargo_used": used,
        "slot_cost": unit_slot_cost(kind),
        "ocean_capable": is_ocean_capable(kind),
        "coastal_bombard": coastal_bombard_power(kind),
        "loaded_in": unit.get("loaded_in"),
    }


def water_class(w: dict[str, Any], p: int) -> str | None:
    """Classify tile p into 'river', 'coast', 'deep_sea', or None (land)."""
    from engine.game import neighbors
    terrain = canonical_terrain(w["tiles"][p])
    if terrain == "Fluss":
        return "river"
    if terrain != "Meer":
        return None
    for q in neighbors(w, p):
        if canonical_terrain(w["tiles"][q]) != "Meer":
            return "coast"
    return "deep_sea"


def is_deep_sea(w: dict[str, Any], p: int) -> bool:
    return water_class(w, p) == "deep_sea"


def is_coastal_water(w: dict[str, Any], p: int) -> bool:
    return water_class(w, p) == "coast"


def harbor_site(w: dict[str, Any], town: dict[str, Any]) -> bool:
    """A shipyard needs coast or an estuary. Inland rivers still allow berthing."""
    from engine.game import neighbors
    p = town["p"]
    return any(w["tiles"][q] == "Meer" or (w["tiles"][q] == "Fluss" and q in w.get("delta", ()))
               for q in (p, *neighbors(w, p)))


def is_allied_port_city(w: dict[str, Any], civ: str, q: int) -> bool:
    """True when tile q holds an own or allied (open-borders, non-war) coastal/river city."""
    from engine.game import city_has_water_access, diplomacy_pair_key, pair
    town = w.get("cities", {}).get(str(q))
    if not town or not city_has_water_access(w, town):
        return False
    if town["c"] == civ:
        return True
    if pair(civ, town["c"]) in w.get("wars", ()):
        return False
    rec = w.get("diplomacy", {}).get(diplomacy_pair_key(civ, town["c"]), {})
    return bool(rec.get("open_borders"))


def is_city_blockaded(w: dict[str, Any], town: dict[str, Any]) -> bool:
    """True when an enemy blockade-capable ship (e.g. Kriegsgaleone) sits adjacent to a coastal city."""
    from engine.game import neighbors, pair
    if not town:
        return False
    civ = town["c"]
    adj = set(neighbors(w, town["p"]))
    wars = w.get("wars", ())
    for u in w.get("units", {}).values():
        if u["c"] == civ or u.get("loaded_in"):
            continue
        if u["p"] in adj and ship_spec(u.get("k")).get("blockade") and pair(civ, u["c"]) in wars:
            return True
    return False


def storm_attrition_damage(w: dict[str, Any], civ: str, unit: dict[str, Any]) -> int:
    """Return turn-end deep-sea storm damage (0 when sheltered, coastal, or navigation tech unlocked)."""
    if not is_water_unit(unit.get("k")) or not is_deep_sea(w, unit["p"]):
        return 0
    techs = w.get("civs", {}).get(civ, {}).get("tech", ())
    # Combine coastal navigation and merchant charts before the Signal victory.
    if "Signal" in techs or ("Optik" in techs and ("Gilde" in techs or "kartenanfertigung" in techs)):
        return 0
    # China (C): Hochsee- & Frachttradition halves storm attrition (odd rounds only).
    if civ == "C" and int(w.get("round", 1)) % 2 == 0:
        return 0
    return 1


def harbor_repair_bonus(w: dict[str, Any], civ: str, unit: dict[str, Any]) -> int:
    """Extra HP healed when a water unit ends its turn in or adjacent to an own/allied Harbor city."""
    from engine.game import neighbors
    if not is_water_unit(unit.get("k")):
        return 0
    pos = unit["p"]
    check_tiles = [pos, *neighbors(w, pos)]
    for q in check_tiles:
        if is_allied_port_city(w, civ, q):
            town = w["cities"].get(str(q))
            if town and "Hafen" in town.get("buildings", ()) and not town.get("harbor_pillaged"):
                # Base harbor repair +2; Israel (D) gets +1 extra (+3 total).
                return 3 if civ == "D" else 2
    return 0


def sync_cargo_positions(w: dict[str, Any], ship: dict[str, Any]) -> None:
    """Keep all embarked units synchronized to their carrier ship's tile."""
    units = w.get("units", {})
    valid = []
    for cid in ship_cargo_ids(ship):
        passenger = units.get(cid)
        if passenger and passenger.get("loaded_in"):
            passenger["p"] = ship["p"]
            valid.append(cid)
    if "cargo_ids" in ship or valid:
        ship["cargo_ids"] = valid


def destroy_unit_and_cargo(w: dict[str, Any], uid: str) -> list[str]:
    """Delete unit `uid` (and any embarked cargo if it is a ship), cleaning carrier references."""
    units = w.get("units", {})
    unit = units.get(uid)
    if not unit:
        return []
    lost = [uid]
    # If this unit was embarked on a ship, unlink it from its carrier.
    carrier_id = unit.get("loaded_in")
    if carrier_id and carrier_id in units:
        carrier = units[carrier_id]
        if isinstance(carrier.get("cargo_ids"), list) and uid in carrier["cargo_ids"]:
            carrier["cargo_ids"] = [x for x in carrier["cargo_ids"] if x != uid]
    # If this unit is a ship carrying passengers, all loaded units go down with the ship.
    for cid in ship_cargo_ids(unit):
        if cid in units:
            del units[cid]
            lost.append(cid)
    if uid in units:
        del units[uid]
    return lost


def can_embark(w: dict[str, Any], civ: str, land_uid: str, ship_uid: str) -> tuple[bool, str]:
    """Validate EMBARK of `land_uid` onto `ship_uid`. Returns (ok, German error reason)."""
    from engine.game import neighbors
    units = w.get("units", {})
    if not isinstance(land_uid, str) or not isinstance(ship_uid, str):
        return False, "Einheiten- und Schiffskennung müssen Text sein."
    land_u = units.get(land_uid)
    ship_u = units.get(ship_uid)
    if not land_u or not ship_u:
        return False, "Einheit oder Schiff nicht gefunden."
    if land_u["c"] != civ or ship_u["c"] != civ:
        return False, "Nur eigene Einheiten können auf eigene Schiffe einsteigen."
    if is_water_unit(land_u["k"]):
        return False, "Schiffe können nicht auf andere Schiffe verladen werden."
    if not is_water_unit(ship_u["k"]):
        return False, "Ziel ist kein Transportschiff."
    if land_u.get("loaded_in"):
        return False, "Einheit ist bereits an Bord eines Schiffs."
    if land_u.get("used") or land_u.get("workshop") == "BUILD":
        return False, "Einheit hat ihren Zug bereits beendet."
    if land_u["p"] != ship_u["p"] and ship_u["p"] not in neighbors(w, land_u["p"]):
        return False, "Einheit muss auf dem Hafenfeld oder direkt neben dem Schiff stehen."
    cap = ship_capacity(w, civ, ship_u["k"])
    if cap <= 0:
        return False, f"{ship_u['k']} besitzt keinen Transportraum."
    used = ship_cargo_used(w, ship_u)
    cost = unit_slot_cost(land_u["k"])
    if used + cost > cap:
        return False, f"Frachtraum von {ship_u['k']} reicht nicht aus ({used}/{cap} Slots belegt, benötigt {cost})."
    return True, ""


def disembark_targets(w: dict[str, Any], civ: str, ship_uid: str) -> list[int]:
    """Return sorted valid adjacent land tiles for disembarking from `ship_uid`."""
    from engine.game import borders, diplomacy_pair_key, neighbors, pair, passable
    ship_u = w.get("units", {}).get(ship_uid)
    if not ship_u or ship_u["c"] != civ or not is_water_unit(ship_u["k"]):
        return []
    enemy_occupied = {
        u["p"] for u in w.get("units", {}).values()
        if u["c"] != civ and not u.get("loaded_in")
    }
    territory = borders(w)
    targets = []
    for q in neighbors(w, ship_u["p"]):
        if not passable(w, q):
            continue
        if q in enemy_occupied:
            continue
        town = w.get("cities", {}).get(str(q))
        if town and town["c"] != civ and not is_allied_port_city(w, civ, q):
            continue
        owner = territory.get(q, (None, None))[1]
        if owner and owner != civ:
            rec = w.get("diplomacy", {}).get(diplomacy_pair_key(civ, owner), {})
            if not rec.get("open_borders") and pair(civ, owner) not in w.get("wars", ()):
                continue
        targets.append(q)
    # Also allow disembarking directly onto the ship's own tile if it is an own/allied port city.
    if is_allied_port_city(w, civ, ship_u["p"]) and ship_u["p"] not in enemy_occupied:
        if ship_u["p"] not in targets:
            targets.append(ship_u["p"])
    return sorted(targets)


def in_enemy_zoc(w: dict[str, Any], civ: str, tile: int) -> bool:
    from engine.game import CIVILIAN_UNITS, neighbors, pair
    wars = w.get("wars", ())
    adj = set(neighbors(w, tile))
    for u in w.get("units", {}).values():
        if u["c"] != civ and not u.get("loaded_in") and u["p"] in adj:
            if w.get("combat_version") == 2 and u["k"] in CIVILIAN_UNITS:
                continue
            if pair(civ, u["c"]) in wars:
                return True
    return False


def apply_embark(w: dict[str, Any], civ: str, land_uid: str, ship_uid: str) -> None:
    ok, reason = can_embark(w, civ, land_uid, ship_uid)
    if not ok:
        raise ValueError(reason)
    land_u = w["units"][land_uid]
    ship_u = w["units"][ship_uid]
    land_u["loaded_in"] = ship_uid
    land_u["p"] = ship_u["p"]
    land_u["used"] = True
    land_u["fortified"] = False
    land_u.pop("workshop", None)
    land_u.pop("started_road", None)
    cargo = ship_u.setdefault("cargo_ids", [])
    if land_uid not in cargo:
        cargo.append(land_uid)


def apply_disembark(w: dict[str, Any], civ: str, land_uid: str, target_tile: int) -> None:
    units = w.get("units", {})
    land_u = units.get(land_uid)
    if not land_u or land_u["c"] != civ or not land_u.get("loaded_in"):
        raise ValueError("Einheit befindet sich nicht an Bord eines eigenen Schiffs.")
    ship_uid = land_u["loaded_in"]
    ship_u = units.get(ship_uid)
    if not ship_u or ship_u["c"] != civ:
        raise ValueError("Zugehöriges Transportschiff nicht gefunden.")
    if land_u.get("used") or land_uid not in ship_cargo_ids(ship_u):
        raise ValueError("Keine einsatzbereite Fracht.")
    if type(target_tile) is not int or target_tile not in disembark_targets(w, civ, ship_uid):
        raise ValueError(f"Anlandung auf Feld {target_tile} ist nicht zulässig.")
    if isinstance(ship_u.get("cargo_ids"), list):
        ship_u["cargo_ids"] = [cid for cid in ship_u["cargo_ids"] if cid != land_uid]
    land_u.pop("loaded_in", None)
    land_u["p"] = target_tile
    land_u["fortified"] = False
    # Clean status: disembarking in an own/allied port without enemy ZOC when ship hasn't moved
    # keeps the unit Ready; beach landings or enemy ZOC finish the unit's turn.
    from engine.disease import enabled
    in_port = is_allied_port_city(w, civ, target_tile)
    if civ != "A" and enabled(w) and not in_port and target_tile in w.get("delta", ()):
        land_u["hp"] = max(1, land_u["hp"] - 1)
    land_u["used"] = bool(ship_u.get("used") or not in_port or in_enemy_zoc(w, civ, target_tile))


def apply_disembark_all(w: dict[str, Any], civ: str, ship_uid: str, target_tile: int) -> None:
    ship_u = w.get("units", {}).get(ship_uid)
    if not ship_u or ship_u["c"] != civ or not is_water_unit(ship_u["k"]):
        raise ValueError("Transportschiff nicht gefunden.")
    cargo = ship_cargo_ids(ship_u)
    # Validate the entire manifest before removing a single passenger.
    for cid in cargo:
        passenger = w["units"].get(cid)
        if (not passenger or passenger["c"] != civ or passenger.get("used")
                or passenger.get("loaded_in") != ship_uid or cargo.count(cid) != 1):
            raise ValueError("Nicht alle Passagiere können anlanden.")
    if not cargo:
        raise ValueError("Das Schiff hat keine geladenen Einheiten.")
    if type(target_tile) is not int or target_tile not in disembark_targets(w, civ, ship_uid):
        raise ValueError(f"Sammel-Landung auf Feld {target_tile} ist nicht zulässig.")
    for cid in cargo:
        apply_disembark(w, civ, cid, target_tile)

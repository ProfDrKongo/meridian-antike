"""Bilateral access to one domestic resource per side, without stockpiles."""
from collections import Counter

from engine import network

OFFER_ROUNDS = 2
CONTRACT_ROUNDS = 5
GOLD_PRICE = 3
ACTIONS = frozenset({"DEAL", "REJECT_DEAL", "WITHDRAW_DEAL", "CANCEL_DEAL"})


def _ledger(w, civ=None):
    """Allocate domestic exports once. Imports never back a second export."""
    from engine.game import pair
    from engine.resources import domestic

    free = {}
    kept = []
    used_pairs = set()

    def stock(side):
        if side not in free:
            free[side] = Counter(domestic(w, side))
        return free[side]

    if civ is not None:
        stock(civ)
    # Older signed contracts have priority over newer ones and open offers.
    for deal in sorted(w.get("contracts", ()), key=lambda d: not d["active"]):
        seller, buyer = deal["seller"], deal["buyer"]
        link = pair(seller, buyer)
        if (deal["until"] <= w["round"] or link in w["wars"] or link in used_pairs
                or seller not in w["civs"] or buyer not in w["civs"]
                or not network.connected(w, seller, buyer)):
            continue
        give, take = deal["give"], deal["take"]
        barter = deal["active"] and take != "Gold"
        if stock(seller)[give] <= 0 or (barter and stock(buyer)[take] <= 0):
            continue
        stock(seller)[give] -= 1
        if barter:
            stock(buyer)[take] -= 1
        kept.append(deal)
        used_pairs.add(link)
    return kept, free


def cleanup(w):
    """Remove expired, hostile or unbacked agreements, including pending bids."""
    if w.get("economy_version") == 6 and w.get("contracts"):
        w["contracts"] = _ledger(w)[0]


def trade_balance(w, c):
    """Report only this realm's production, commitments and signed flows."""
    from engine.resources import domestic

    deals, free = _ledger(w, c)
    imports, exports = Counter(), Counter()
    for deal in deals:
        if not deal["active"] or c not in (deal["seller"], deal["buyer"]):
            continue
        buying = deal["buyer"] == c
        (imports if buying else exports)[deal["give"]] += 1
        if deal["take"] != "Gold":
            (exports if buying else imports)[deal["take"]] += 1
    return dict(domestic=domestic(w, c), imports=dict(imports), exports=dict(exports),
                exportable=dict(+free[c]))


def supply(w, c, center=None):
    """Goods available nationally, or in one city at tile center.

    Disconnected towns keep their own goods. Neither export reservations nor
    imports reach them until a connection to the national network exists.
    """
    from engine.resources import domestic

    if w.get("economy_version") != 6:
        return {}
    if center is not None and w.get("network_version") == 1:
        if str(center) not in network.home_network(w, c):
            return domestic(w, c, center)
    if not w.get("contracts"):
        return domestic(w, c)
    deals, free = _ledger(w, c)
    net = free[c]
    for deal in deals:
        if deal["buyer"] == c and deal["active"]:
            net[deal["give"]] += 1
        if deal["seller"] == c:
            if not deal["active"]:
                # An offer reserves an export slot, not domestic use.
                net[deal["give"]] += 1
            elif deal["take"] != "Gold":
                net[deal["take"]] += 1
    return dict(+net)


def options(w, c):
    """Do not probe the other side's stock or treasury via legal actions."""
    if w.get("economy_version") != 6 or w["winner"] or w["active"] != c:
        return []
    from engine.game import contacts, pair
    from engine.disease import embargo
    from engine.resources import CATALOG, MARINE_CATALOG

    deals, free = _ledger(w, c)
    occupied = {pair(d["seller"], d["buyer"]) for d in deals}
    choices = []
    for deal in deals:
        if c not in (deal["seller"], deal["buyer"]):
            continue
        buying = deal["buyer"] == c
        other = deal["seller"] if buying else deal["buyer"]
        # The seller cannot keep a one-time payment and revoke delivery.
        if deal["active"]:
            if buying or deal["take"] != "Gold":
                choices.append(dict(type="CANCEL_DEAL", other=other))
            continue
        choices.append(dict(type="REJECT_DEAL" if buying else "WITHDRAW_DEAL", other=other))
        if not buying or embargo(w, c, other):
            continue
        take = deal["take"]
        # 'Gold' on the request side always means a single treasury payment.
        if (w["civs"][c]["gold"] >= GOLD_PRICE if take == "Gold" else free[c][take] > 0):
            choices.append(dict(type="DEAL", other=deal["seller"], give=deal["give"], take=take))
    goods = sorted(+free[c])
    if not goods:
        return choices
    payments = sorted(CATALOG.keys() | MARINE_CATALOG.keys())
    for other in contacts(w, c):
        link = pair(c, other)
        if (link in occupied or link in w["wars"] or embargo(w, c, other)
                or not network.connected(w, c, other)):
            continue
        for give in goods:
            for take in payments:
                if take != give or take == "Gold":
                    choices.append(dict(type="DEAL", other=other, give=give, take=take))
    return choices


def apply(w, c, a):
    """Apply one action already checked by ActionValidator against options()."""
    from engine.game import _record_economy_receipt, _update_diplomacy

    cleanup(w)
    deals = w.setdefault("contracts", [])
    other = a["other"]
    if a["type"] != "DEAL":
        deal = next(d for d in deals if {d["seller"], d["buyer"]} == {c, other})
        deals.remove(deal)
        delta, summary = {
            "REJECT_DEAL": (-1, "Rohstoffangebot abgelehnt."),
            "WITHDRAW_DEAL": (0, "Rohstoffangebot zurückgezogen."),
            "CANCEL_DEAL": (-3, "Rohstoffvertrag gekündigt."),
        }[a["type"]]
        _update_diplomacy(w, c, other, delta, summary)
        return
    for deal in deals:
        if deal["seller"] == other and deal["buyer"] == c and not deal["active"]:
            if deal["take"] == "Gold":
                w["civs"][c]["gold"] -= GOLD_PRICE
                w["civs"][other]["gold"] += GOLD_PRICE
                _record_economy_receipt(w, other, "trade", GOLD_PRICE)
            deals.remove(deal)
            deal.update(active=True, until=w["round"] + CONTRACT_ROUNDS)
            deals.append(deal)
            _update_diplomacy(w, c, other, 2, "Rohstoffvertrag geschlossen.")
            return
    deals.append(dict(seller=c, buyer=other, give=a["give"], take=a["take"],
                      until=w["round"] + OFFER_ROUNDS, active=False))
    _update_diplomacy(w, c, other, summary="Rohstofftausch angeboten.")

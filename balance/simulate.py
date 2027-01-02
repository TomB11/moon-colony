"""MOON COLONY balance check. Usage: python balance/simulate.py [balance.json]
Set STYLE="Balanced" to run one player type and RUNS=20 for fewer random games.
Simulated players follow the rules in the JSON on a real map and do the missions Earth gives them. The report says on
which day each mission was paid. Plots are (row, col) measured from City Hall at (0, 0)."""
import json, math, os, random, statistics as st, sys
from collections import Counter
from multiprocessing import Pool

HERE = os.path.dirname(os.path.abspath(__file__))
PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "../backend/src/main/resources/balance.json")
C = json.load(open(PATH, encoding="utf-8"))
# The same offer as moon.release in application.yaml.
MAX_GRID = 9
EXTRA = {"school", "small_office", "office_tower", "company_hq"}
B = {b["id"]: b for b in C["buildings"] if b["unlock"] <= 5 or b["id"] in EXTRA}
HALL = (0, 0)
BESIDE = [(-1, 0), (1, 0), (0, -1), (0, 1)]
AROUND = [(x, y) for x in (-1, 0, 1) for y in (-1, 0, 1) if x or y]
TWO_AWAY = [(x, y) for x in range(-2, 3) for y in range(-2, 3) if x or y]
SHAPES = {4: BESIDE, 8: AROUND, 12: AROUND + [(-2, 0), (2, 0), (0, -2), (0, 2)], 24: TWO_AWAY}
STARS, HOMES, N = C["stars"], C["homes"], C["neighbours"]


def cat(i): return B[i]["category"]
def hit(rule, i): return cat(i) == rule[9:] if rule.startswith("category:") else i == rule
def reach(i, l):
    """Plots that building i changes at level l, as in Balance.Reach."""
    r = C["reach"]
    size = r["harm"][l - 1] if cat(i) == "industry" else r["help"][l - 1] if any(hit(x, i) for x in r["helpful"]) else 0
    return SHAPES.get(size, [])
REACH = {(i, l): frozenset(reach(i, l)) for i in B for l in (1, 2, 3)}
def java_round_down(x): return math.floor(x + 1e-9)


class Game:
    def __init__(s):
        x = C["start"]
        s.money, s.pop, s.grid = x["money"], x["colonists"], x["grid"]
        s.m = {HALL: ["city_hall", 1]}
        s.penalty = s.okdays = s.day = s.mission = 0
        s.emergency_used = False
        s.exam = 0
        s.finished = None

    # What buildings do to each other
    def near(s, p, plots): return [s.m[q] for q in ((p[0] + a, p[1] + b) for a, b in plots) if q in s.m]
    def touching(s, p): return sum(cat(i) == "industry" for i, _ in s.near(p, AROUND))
    def reaching(s, p):
        """Plots of the buildings that have plot p within their reach."""
        return [q for q in ((p[0] + a, p[1] + b) for a, b in TWO_AWAY)
                if q in s.m and (p[0] - q[0], p[1] - q[1]) in REACH[tuple(s.m[q])]]
    def industry(s, p): return sum(cat(s.m[q][0]) == "industry" for q in s.reaching(p))
    def helpers(s, p): return [q for q in s.reaching(p) if cat(s.m[q][0]) != "industry"]

    def stars(s, p):
        rule = STARS["rules"].get(s.m[p][0])
        if not rule:
            return None
        beside = [s.m[q][0] for q in s.helpers(p)]
        homes = (min(STARS["max_from_homes"], sum(cat(i) == "housing" for i, _ in s.near(p, REACH[tuple(s.m[p])])))
                 if rule["homes"] else 0)
        friends = sum(any(hit(r, i) for r in group for i in beside) for group in rule["companions"])
        return max(1, min(STARS["max"], STARS["start"] + homes + friends + STARS["per_industry"] * s.industry(p)))

    def wants(s, p): return HOMES["wants"][:s.m[p][1]] if cat(s.m[p][0]) == "housing" else []
    def missing(s, p):
        beside = {s.m[q][0] for q in s.helpers(p)}
        return [w for w in s.wants(p) if w not in beside]

    def mood(s, p):
        """Morale of one home."""
        total = HOMES["base"] + s.penalty + HOMES["missing_morale"] * len(s.missing(p))
        beside = s.helpers(p)
        kinds = {s.m[q][0] for q in beside}
        for want in s.wants(p):
            if want in kinds:
                total += (HOMES["park_morale"][max(s.stars(q) for q in beside if s.m[q][0] == "park") - 1]
                          if want == "park" else HOMES["service_morale"])
        schools = [s.m[q][1] for q in beside if s.m[q][0] == "school"]
        total += HOMES["school_morale"][max(schools) - 1] if schools else 0
        total += HOMES["industry_morale"] if s.industry(p) else 0
        return max(0, min(100, total))

    def homes(s): return [p for p, (i, _) in s.m.items() if cat(i) == "housing"]
    def morale(s):
        homes = s.homes()
        return sum(map(s.mood, homes)) / len(homes) if homes else C["start"]["morale_base"]

    # Daily figures
    def tot(s, k): return sum(B[i][k] * C["upgrades"]["multiplier"][l - 1] for i, l in s.m.values())
    def power(s):
        dust = sum(l for p, (i, l) in s.m.items() if i == "solar_plant" and s.industry(p))
        return s.tot("electricity") - dust * N["solar_electricity_loss_beside_industry_per_level"]
    def water(s): return s.tot("water") - s.pop * C["water_per_colonist"]
    def short(s): return s.power() < 0 or s.water() < 0
    def earns(s, p):
        i, l = s.m[p]
        x = B[i]["income"] * C["upgrades"]["multiplier"][l - 1]
        if not x:
            return 0
        if cat(i) == "industry":
            return x * (1 + min(N["industry_income_bonus_max"],
                                N["industry_income_bonus_per_industry_neighbour"] * s.touching(p)))
        stars = s.stars(p)
        return x * (STARS["earning_factor"][stars - 1] if stars else 1)
    def income(s):
        return java_round_down(sum(map(s.earns, s.m))) * (C["shortage"]["income_factor"] if s.short() else 1)

    def upkeep(s): return s.tot("upkeep")
    def net(s): return s.income() - s.upkeep()
    def profit(s, p): return s.earns(p) - B[s.m[p][0]]["upkeep"] * C["upgrades"]["multiplier"][s.m[p][1] - 1]

    # Actions
    def has(s, i): return any(j == i for j, _ in s.m.values())
    def count(s, i): return sum(j == i for j, _ in s.m.values())
    def free(s): return s.grid ** 2 - len(s.m)
    def allowed(s, i, p):
        if p in s.m or max(map(abs, p)) > s.grid // 2:
            return False
        return not any((hit(b["building"], i) and hit(b["not_beside"], j))
                       or (hit(b["not_beside"], i) and hit(b["building"], j))
                       for j, _ in s.near(p, AROUND) for b in C["placement_bans"])
    def plots(s, i):
        r = s.grid // 2
        return [(x, y) for x in range(-r, r + 1) for y in range(-r, r + 1) if s.allowed(i, (x, y))]
    def unlocked(s, i):
        need = B[i]["requires_building"]
        return B[i]["unlock"] <= s.grid and (not need or s.has(need))
    def build(s, i, p):
        assert B[i]["cost"] <= s.money and s.unlocked(i) and s.allowed(i, p)
        s.money -= B[i]["cost"]
        s.m[p] = [i, 1]
        s.settle()
    def upgrade_cost(s, p):
        """Cost of the next level, or None when any condition is not met."""
        i, l = s.m[p]
        if l >= C["upgrades"]["max_level"] or (i != "city_hall" and l >= s.m[HALL][1]):
            return None
        rules = C["upgrade_conditions"]
        c = rules["city_hall" if i == "city_hall" else "stars" if i in STARS["rules"] else cat(i)][str(l + 1)]
        ok = (s.pop >= c.get("colonists", 0) and s.grid >= c.get("grid", 0)
              and ("morale" not in c or s.morale() >= c["morale"])
              and ("home_morale" not in c or s.mood(p) >= c["home_morale"])
              and ("stars" not in c or s.stars(p) >= c["stars"])
              and ("has_building" not in c or s.has(c["has_building"])))
        return B[i]["upgrade_costs"][l - 1] if ok else None
    def upgrade(s, p):
        cost = s.upgrade_cost(p)
        assert cost is not None and cost <= s.money
        s.money -= cost
        s.m[p][1] += 1
        s.settle()
    def demolish(s, p):
        i, l = s.m.pop(p)
        assert i != "city_hall"
        s.money += (B[i]["cost"] + sum(B[i]["upgrade_costs"][:l - 1])) * C["demolish_refund"]
        s.settle()
    def nextx(s): return next((e for e in C["expansions"] if e["from"] == s.grid and e["to"] <= MAX_GRID), None)
    def can_expand(s):
        e = s.nextx()
        return bool(e) and (s.pop >= e["colonists"] and s.morale() >= e["morale"]
                            and s.okdays >= C["basic_needs_days"] and s.money >= e["cost"])
    def expand(s):
        assert s.can_expand()
        e = s.nextx()
        s.money -= e["cost"]
        s.grid = e["to"]
        s.settle()

    # Missions
    def met(s, x):
        return (all(s.count(i) >= n for i, n in x.get("has", {}).items())
                and s.pop >= x.get("colonists", 0) and s.grid >= x.get("grid", 0)
                and ("morale" not in x or s.morale() >= x["morale"])
                and ("income" not in x or s.net() >= x["income"]) and ("days" not in x or not s.short())
                and s.m[HALL][1] >= x.get("city_hall", 0)
                and ("home_level" not in x
                     or any(s.m[p][1] >= x["home_level"] and not s.missing(p) for p in s.homes()))
                and ("stars" not in x
                     or any((s.stars(p) or 0) >= x["stars"] and x.get("stars_category", cat(i)) == cat(i)
                            for p, (i, _) in s.m.items())))
    def goal(s): return C["missions"][s.mission] if s.mission < len(C["missions"]) else None
    def settle(s):
        while s.goal() and s.met(s.goal()) and s.exam >= s.goal().get("days", 0):
            s.money += s.goal()["reward"]
            s.mission += 1
            if not s.goal():
                s.finished = s.day

    def tick(s):
        h, a, l, e = C["shortage"], C["arrivals"], C["low_morale"], C["emergency"]
        s.day += 1
        net = s.net()
        unpaid = s.money + net < 0
        s.money = max(0, s.money + net)
        if s.short() or unpaid:
            s.okdays = 0
            s.penalty = max(h["morale_floor"], s.penalty + h["morale_per_day"])
        else:
            s.okdays += 1
            s.penalty = min(0, s.penalty + h["recovery_per_day"])
        m = s.morale()
        if m < l["leave_below"]:
            s.pop = min(s.pop, max(l["min_colonists"], s.pop - math.ceil(s.pop * l["leave_share_per_day"])))
        elif m >= a["min_morale"] and not s.short():
            n = (a["base_per_day"] + s.pop // a["extra_per_colonists"]
                 + (a["high_morale_bonus"] if m >= a["high_morale"] else 0))
            s.pop += max(0, min(n, s.tot("housing") - s.pop))
        if s.goal() and "days" in s.goal():
            s.exam = s.exam + 1 if s.met(s.goal()) else 0
        s.settle()
        if net <= 0 and s.money < e["money_below"] and not s.emergency_used:
            s.money += e["amount"]
            s.emergency_used = True


# every = days between actions; sloppy = takes any plot of the better half
STYLES = {
    "Balanced": dict(every=1),
    "Upgrades first": dict(every=1, upgrades=True),
    "Few mines": dict(every=2, mines=1),
    "Careless": dict(every=3, sloppy=True),
    "Slow beginner": dict(every=10, sloppy=True),
}


class Player:
    def __init__(s, game, style, rng): s.g, s.o, s.r = game, style, rng

    def feel(s, plots):
        """How good some standing buildings are off: morale of homes, and stars worth several points of it."""
        g = s.g
        return sum(g.mood(p) if cat(g.m[p][0]) == "housing" else 8 * (g.stars(p) or 0) for p in plots)

    def gain(s, i, p):
        """What a new building on a plot means for everything up to two plots away."""
        g = s.g
        near = [q for q in ((p[0] + a, p[1] + b) for a, b in TWO_AWAY) if q in g.m]
        before, solar = s.feel(near), sum(g.m[q][0] == "solar_plant" for q in near)
        g.m[p] = [i, 1]
        after = s.feel(near)
        own = (g.mood(p) if cat(i) == "housing" else 8 * (g.stars(p) or 0)) + g.profit(p)
        if i == "solar_plant" and g.industry(p):
            own -= 40
        # Homes need free plots beside them for what they will ask for next.
        room = sum((p[0] + a, p[1] + b) not in g.m and max(abs(p[0] + a), abs(p[1] + b)) <= g.grid // 2
                   for a, b in BESIDE)
        crowd = sum(cat(g.m[q][0]) == "housing" and not any(
            (q[0] + a, q[1] + b) not in g.m and max(abs(q[0] + a), abs(q[1] + b)) <= g.grid // 2 for a, b in BESIDE)
                    for q in near)
        del g.m[p]
        useful = i in ("shop", "park", "restaurant", "housing_module", "school") or i in STARS["rules"]
        edge = max(map(abs, p))
        return (after - before + own + (6 * room if cat(i) == "housing" else 0) - 12 * crowd * (not useful)
                - (30 * solar if cat(i) == "industry" else 0) + (0 if useful else 4 * edge))

    def place(s, i):
        plots = s.g.plots(i)
        if not plots:
            return None
        s.r.shuffle(plots) if s.o.get("sloppy") else None
        ranked = sorted(plots, key=lambda p: -s.gain(i, p))
        return s.r.choice(ranked[:max(1, len(ranked) // 2)]) if s.o.get("sloppy") else ranked[0]

    def beside(s, home, i):
        """The best free plot beside a home that misses a building."""
        plots = [q for q in ((home[0] + a, home[1] + b) for a, b in BESIDE) if s.g.allowed(i, q)]
        return max(plots, key=lambda p: s.gain(i, p)) if plots else None

    def support(s, i, extra=0):
        """Power or water first when building i would run short."""
        g = s.g
        b = B[i]
        # Water for the people who are about to come, too.
        coming = min(6, max(0, g.tot("housing") + b["housing"] - g.pop))
        if g.water() + b["water"] - coming * C["water_per_colonist"] < 0 and i != "water_pump":
            return s.utility("water_pump")
        if g.power() + b["electricity"] < 1 and i != "solar_plant":
            return s.utility("solar_plant")
        return None

    def utility(s, i):
        g = s.g
        if i == "water_pump" and g.power() < 4:
            i = "solar_plant"
        ups = [p for p in g.m if g.m[p][0] == i and g.upgrade_cost(p)]
        if ups and (g.free() < g.grid or s.o.get("upgrades")):
            return ("up", min(ups, key=g.upgrade_cost))
        p = s.place(i)
        return ("build", i, p) if p else ("up", min(ups, key=g.upgrade_cost)) if ups else None

    def new(s, i, p=None):
        b = B[i]
        if b["requires_building"] and not s.g.has(b["requires_building"]):
            return s.new(b["requires_building"])
        if not s.g.unlocked(i):
            return None
        first = s.support(i)
        if first:
            return first
        p = p or s.place(i)
        return ("build", i, p) if p else None

    def up(s, p):
        """Upgrades a building, after making sure there is power for it."""
        if s.g.upgrade_cost(p) is None:
            return None
        return s.support(s.g.m[p][0]) or ("up", p)

    def please(s, level=1):
        """Gives homes what they miss, the largest first."""
        g = s.g
        for home in sorted(g.homes(), key=lambda p: -g.m[p][1]):
            for want in g.missing(home):
                p = s.beside(home, want)
                if p:
                    return s.new(want, p)
                blocked = [q for q in ((home[0] + a, home[1] + b) for a, b in BESIDE)
                           if q in g.m and q != HALL and cat(g.m[q][0]) in ("utilities", "industry", "housing")
                           and g.m[q][1] == 1]
                if blocked and g.m[home][1] >= level:
                    spare = [q for q in blocked if cat(g.m[q][0]) != "utilities"] or [
                        q for q in blocked if g.power() - B[g.m[q][0]]["electricity"] >= 0
                        and g.water() - B[g.m[q][0]]["water"] >= 0]
                    if spare:
                        return ("down", spare[0])
        return None

    def improve(s, wanted, category=None):
        """Builds what gives the best rated building another star."""
        g = s.g
        rated = [p for p, (i, _) in g.m.items() if g.stars(p) and (not category or cat(i) == category)]
        for p in sorted(rated, key=lambda p: -g.stars(p)):
            rule, beside = STARS["rules"][g.m[p][0]], [g.m[q][0] for q in g.helpers(p)]
            options = [group[0] for group in rule["companions"] if not any(hit(r, i) for r in group for i in beside)]
            if rule["homes"] and sum(cat(i) == "housing" for i, _ in g.near(p, REACH[tuple(g.m[p])])) < STARS["max_from_homes"]:
                options.insert(0, "housing_module")
            for i in options:
                q = s.beside(p, i)
                if q:
                    return s.new(i, q)
        return None

    def house(s):
        g = s.g
        ups = [p for p in g.homes() if g.upgrade_cost(p) and s.can_serve(p)]
        new = s.new("housing_module") if g.free() > 2 else None
        if ups and (s.o.get("upgrades") or g.free() < 2 * g.grid or not new):
            return s.up(max(ups, key=g.mood))
        return new or (s.up(ups[0]) if ups else None)

    def can_serve(s, home):
        """Whether the home will get the next thing it asks for."""
        g = s.g
        l = g.m[home][1]
        want = HOMES["wants"][l]
        return want in {g.m[q][0] for q in g.helpers(home)} or s.beside(home, want) is not None

    def earn(s):
        """The building or the upgrade that pays for itself first."""
        g = s.g
        best = None
        for i in ("regolith_mine", "shop", "restaurant", "small_office", "office_tower", "company_hq"):
            if not g.unlocked(i) or g.free() < 3:
                continue
            if i == "regolith_mine" and g.count(i) >= s.o.get("mines", 2 * (g.grid - 3) // 2):
                continue
            p = s.place(i)
            # A mine that would have to go again because of the homes around it is not worth building.
            if p and i == "regolith_mine" and g.pop > 15 and any(cat(j) == "housing" for j, _ in g.near(p, AROUND)):
                continue
            if p:
                g.m[p] = [i, 1]
                extra = g.profit(p)
                del g.m[p]
                # Power costs money too: a solar plant gives 15 for 150.
                cost = B[i]["cost"] - 10 * B[i]["electricity"]
                if extra > 0 and (best is None or cost / extra < best[0]):
                    best = (cost / extra, lambda i=i, p=p: s.new(i, p))
        for p, (i, l) in g.m.items():
            if B[i]["income"] and g.upgrade_cost(p):
                more = s.after_upgrade(p)
                if more <= 0:
                    continue
                value = (g.upgrade_cost(p) - 10 * B[i]["electricity"]) / more * (.5 if s.o.get("upgrades") else 1)
                if best is None or value < best[0]:
                    best = (value, lambda p=p: s.up(p))
        return best[1]() if best else None

    def after_upgrade(s, p):
        """What an upgrade adds to the daily result, less the trouble a wider mine makes for its neighbours."""
        g = s.g
        near = [q for q in ((p[0] + a, p[1] + b) for a, b in TWO_AWAY) if q in g.m]
        before, feel, loss = g.net(), s.feel(near), g.power()
        g.m[p][1] += 1
        more, worse = g.net() - before, feel - s.feel(near)
        g.m[p][1] -= 1
        return more - max(0, worse) * (0 if s.o.get("sloppy") else .5)

    def rescue(s):
        """Sells what loses most when the money is running out; homes and supplies stay."""
        g = s.g
        if g.net() >= 0 or g.money > -5 * g.net() or g.day < 5:
            return None
        losing = [p for p, (i, _) in g.m.items() if cat(i) not in ("control", "housing", "utilities") and g.profit(p) < 0
                  and not (i == "shop" and g.count("shop") == 1)]
        if losing and not (g.goal() or {}).get("has"):
            return ("down", min(losing, key=g.profit))
        return None

    def wish(s):
        """The next thing to do, as an action to carry out as soon as there is money."""
        g = s.g
        if g.power() < 0:
            return s.utility("solar_plant")
        if g.water() < 0:
            return s.utility("water_pump")
        sell = s.rescue()
        if sell:
            return sell
        goal = g.goal() or {}
        for i, n in goal.get("has", {}).items():
            if g.count(i) < n:
                return s.new(i)
        unhappy = s.please(2)
        if unhappy:
            return unhappy
        if "stars" in goal:
            better = s.improve(goal["stars"], goal.get("stars_category"))
            if better:
                return better
        if g.upgrade_cost(HALL) and (goal.get("city_hall") or g.income() * 15 > g.upgrade_cost(HALL)):
            return ("up", HALL)
        if goal.get("home_level", 0) > max([g.m[p][1] for p in g.homes()] or [0]):
            ups = [p for p in g.homes() if g.upgrade_cost(p) and s.can_serve(p)]
            if ups:
                return s.up(ups[0])
        e = g.nextx()
        target = max(e["colonists"] if e else 75, goal.get("colonists", 0))
        if g.pop >= g.tot("housing") and g.pop < target:
            return s.house()
        if e and g.pop >= e["colonists"] and g.morale() >= e["morale"] and g.income() > 0:
            return None  # Saves for the dome.
        if g.morale() < (e["morale"] if e else 75) and g.pop > 15:
            # A mine too close to homes goes, as long as something else earns.
            for p, (i, _) in g.m.items():
                if cat(i) == "industry" and any(cat(j) == "housing" for j, _ in g.near(p, AROUND)):
                    if g.income() > 2 * g.earns(p) and g.goal() and "regolith_mine" not in goal.get("has", {}):
                        return ("down", p)
            low = sorted((p for p in g.homes() if g.upgrade_cost(p) and s.can_serve(p)), key=g.mood)
            if low:
                return s.up(low[0])
            parks = [p for p in g.m if g.m[p][0] == "park" and g.stars(p) < 4]
            if parks and "school" in B and g.unlocked("school") and g.count("school") < g.pop // 25:
                return s.new("school")
        if g.grid == 9 and not g.has("school"):
            return s.new("school")
        return s.earn()

    def act(s):
        g = s.g
        if g.can_expand():
            return g.expand()
        w = s.wish()
        if not w:
            return None
        if w[0] == "build" and g.money >= B[w[1]]["cost"]:
            g.build(w[1], w[2])
        elif w[0] == "up" and g.upgrade_cost(w[1]) and g.money >= g.upgrade_cost(w[1]):
            g.upgrade(w[1])
        elif w[0] == "down":
            g.demolish(w[1])


def play(style, seed=0, limit=2000, game=None):
    g = game or Game()
    player, paid, domes = Player(g, style, random.Random(seed)), {}, {}
    last, poorest, unpaid = 0, g.money, 0
    while g.day < limit and g.mission < len(C["missions"]):
        if g.day % style["every"] == 0:
            player.act()
        unpaid += g.money + g.net() < 0
        g.tick()
        poorest = min(poorest, g.money)
        for k in range(len(paid), g.mission):
            paid[k] = last = g.day
        domes.setdefault(g.grid, g.day)
    # Stuck: the colony loses money, and there is not enough for anything that earns.
    stuck = g.net() <= 0 and g.money < C["emergency"]["money_below"] and not g.finished
    return dict(paid=paid, domes=domes, stuck=stuck, emergency=g.emergency_used, income=g.income(), net=g.net(), poorest=poorest,
                unpaid=unpaid, finished=g.finished, money=g.money,
                pop=g.pop, morale=g.morale(), grid=g.grid, buildings=Counter(f"{i}{l}" for i, l in g.m.values()))


def job(a): return play(STYLES[a[0]], a[1])


if __name__ == "__main__":
    R = int(os.environ.get("RUNS", 100))
    names = [n for n in STYLES if os.environ.get("STYLE", n) == n]
    jobs = [(n, seed) for n in names for seed in range(R if STYLES[n].get("sloppy") else 1)]
    with Pool(max(1, (os.cpu_count() or 2) - 2)) as pool:
        results = pool.map(job, jobs, chunksize=2)
    for n in names:
        runs = [r for (name, _), r in zip(jobs, results) if name == n]
        days = lambda key, k: sorted(r[key][k] for r in runs if k in r[key])
        print(f"\n{n}: {len(runs)} games, {sum(r['stuck'] for r in runs)} stuck, "
              f"{sum(r['emergency'] for r in runs)} needed the emergency delivery")
        for grid in (7, 9):
            d = days("domes", grid)
            print(f"  dome {grid}: {len(d)}/{len(runs)}" + (f", day {st.median(d):.0f} ({d[0]}-{d[-1]})" if d else ""))
        print("  missions: " + ", ".join(
            f"{x['id']} {st.median(d):.0f}" + ("" if len(d) == len(runs) else f" [{len(d)}]")
            for k, x in enumerate(C["missions"]) if (d := days("paid", k))))
        d = sorted(r["finished"] for r in runs if r["finished"])
        print(f"  finished: {len(d)}/{len(runs)}" + (f", day {st.median(d):.0f} ({d[0]}-{d[-1]})" if d else "")
              + f"; least money {min(r['poorest'] for r in runs):.0f}, games with an unpaid day "
              f"{sum(r['unpaid'] > 0 for r in runs)}, most unpaid days {max(r['unpaid'] for r in runs)}")
        r = runs[0]
        print(f"  first game: income {r['income']}, net {r['net']}, money {r['money']:.0f}, colonists {r['pop']}, "
              f"morale {r['morale']:.0f}, {dict(r['buildings'])}")

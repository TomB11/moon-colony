"""Records games from the balance simulator for the backend tests. Run from the repository root:
python balance/record_trace.py"""
import sys

sys.argv = ["simulate", "backend/src/main/resources/balance.json"]
import simulate as S

out = []


def figure(x): return "%.6g" % x if abs(x) < 1e5 else "%.1f" % x


class Recorded(S.Game):
    def __init__(s, name):
        super().__init__()
        s.name, s.acts = name, []
    def build(s, i, p):
        super().build(i, p)
        s.acts.append("+%s@%d:%d" % (i, *p))
    def upgrade(s, p):
        super().upgrade(p)
        s.acts.append("*%d:%d" % p)
    def demolish(s, p):
        super().demolish(p)
        s.acts.append("-%d:%d" % p)
    def expand(s):
        super().expand()
        s.acts.append("^")
    def tick(s):
        super().tick()
        out.append(",".join([s.name, str(s.day), " ".join(s.acts), figure(s.money), str(s.pop), figure(s.morale()),
                             str(s.grid), figure(s.penalty), str(s.okdays), str(s.mission),
                             str(int(s.emergency_used))]))
        s.acts = []


for name, style in {"balanced": "Balanced", "compact": "Upgrades first", "careless": "Careless"}.items():
    S.play(S.STYLES[style], limit=260, game=Recorded(name))

# A player who spends everything on homes runs out of power and money, and slowly recovers.
g = Recorded("crisis")
parks = [(-1, 1), (1, 1), (-1, 0)]  # Torn down one by one.
plan = {
    1: [("park", (0, 1)), ("park", (1, 0)), ("park", (1, 1)), ("park", (-1, 0)), ("park", (-1, 1))],
    5: [("housing_module", (0, 2)), ("housing_module", (1, 2)), ("housing_module", (-1, 2))],
    9: ["down", ("shop", (2, 2))],
    60: [("solar_plant", (2, 1))],
    61: ["down", "down"],
}
for day in range(1, 120):
    for a in plan.get(day, []):
        g.demolish(parks.pop(0)) if a == "down" else g.build(*a)
    g.tick()

with open("backend/src/test/resources/simulator-trace.csv", "w", encoding="utf-8", newline="\n") as f:
    f.write("scenario,day,actions,money,colonists,morale,grid,penalty,calm_days,mission,emergency\n")
    f.write("\n".join(out) + "\n")

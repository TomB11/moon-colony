"""MOON COLONY balance check. Usage: python3 simulate.py [balance.json]; set STYLE="Balanced" to run one player type.
Simulated players follow the rules in the JSON on a real map; reports the day of each expansion.
Plots are (x, y) measured from City Hall at (0, 0), so they stay the same when the dome grows."""
import json,math,os,random,statistics as st,sys
from collections import Counter
C=json.load(open(sys.argv[1] if len(sys.argv)>1 else os.path.join(os.path.dirname(os.path.abspath(__file__)),"moon-colony-balance.json")))
B={b["id"]:b for b in C["buildings"]}; cat=lambda i:B[i]["category"]
NB=[(x,y) for x in (-1,0,1) for y in (-1,0,1) if x or y]; N=C["neighbours"]; SL=("services","leisure")
hit=lambda rule,i: cat(i)==rule[9:] if rule.startswith("category:") else i==rule

class Game:
    def __init__(s):
        x=C["start"]; s.money=x["money"]; s.pop=x["colonists"]; s.grid=x["grid"]
        s.m={(0,0):["city_hall",1]}; s.penalty=0; s.okdays=0; s.day=0
    def near(s,p): return [s.m[q] for q in ((p[0]+a,p[1]+b) for a,b in NB) if q in s.m]
    def cats(s,p): return {cat(i) for i,_ in s.near(p)}
    def tot(s,k): return sum(B[i][k]*C["upgrades"]["multiplier"][l-1] for i,l in s.m.values())
    def power(s):
        return s.tot("electricity")-sum(l*N["solar_electricity_loss_beside_industry_per_level"] for p,(i,l) in s.m.items() if i=="solar_plant" and "industry" in s.cats(p))
    def water(s): return s.tot("water")-s.pop*C["water_per_colonist"]
    def served(s,n): return sum(B[i]["serves"]["colonists"]*l for i,l in s.m.values() if B[i]["serves"] and B[i]["serves"]["need"]==n)
    def unmet(s,pop=None):
        pop=pop or s.pop
        return {n:math.ceil(C["needs"]["max_morale_loss"]*max(0,pop-s.served(n))/pop) for n,a in C["needs"]["starts_at"].items() if pop>=a and pop>s.served(n)}
    def homes(s):
        t=0
        for p,(i,l) in s.m.items():
            if cat(i)=="housing":
                c=s.cats(p); t+=(N["home_beside_service_or_leisure_morale"] if c&set(SL) else 0)+(N["home_beside_industry_morale"] if "industry" in c else 0)
        return t
    def crowd(s): e=C["expectations"]; return max(0,s.pop-e["starts_above"])//e["colonists_per_morale_point"]
    def raw(s): return C["start"]["morale_base"]+s.tot("morale")+s.homes()-sum(s.unmet().values())-s.crowd()+s.penalty
    def morale(s): return max(0,min(100,s.raw()))
    def short(s): return s.power()<0 or s.water()<0
    def free(s): return s.grid**2-len(s.m)
    def mining(s):
        return sum(B[i]["income"]*l*(1+min(N["industry_income_bonus_max"],N["industry_income_bonus_per_industry_neighbour"]*sum(cat(j)=="industry" for j,_ in s.near(p)))) for p,(i,l) in s.m.items() if B[i]["income"])
    def income(s):
        e=C["earth_support"]
        return e["per_day"]+e["per_colonist_per_day"]*s.pop+math.floor(s.mining()+1e-9)*(C["shortage"]["mining_income_factor"] if s.short() else 1)
    def has(s,i): return any(j==i for j,_ in s.m.values())
    def allowed(s,i,p):
        r=s.grid//2
        if p in s.m or max(map(abs,p))>r: return False
        return not any((hit(b["building"],i) and hit(b["not_beside"],j)) or (hit(b["not_beside"],i) and hit(b["building"],j)) for j,_ in s.near(p) for b in C["placement_bans"])
    def plots(s,i): r=s.grid//2; return [(x,y) for x in range(-r,r+1) for y in range(-r,r+1) if s.allowed(i,(x,y))]
    def build(s,i,p):
        b=B[i]; assert b["cost"]<=s.money and b["unlock"]<=s.grid and s.allowed(i,p) and (not b["requires_building"] or s.has(b["requires_building"]))
        s.money-=b["cost"]; s.m[p]=[i,1]
    def upgrade_cost(s,p):
        """Cost of the next level, or None when any condition is not met."""
        i,l=s.m[p]
        if l>=C["upgrades"]["max_level"] or (i!="city_hall" and l>=s.m[(0,0)][1]): return None
        c=C["upgrade_conditions"]["city_hall" if i=="city_hall" else cat(i)][str(l+1)]; k=s.cats(p)
        ok=s.pop>=c.get("colonists",0) and s.morale()>=c.get("morale",0) and s.grid>=c.get("grid",0)
        ok=ok and ("beside_any" not in c or k&set(c["beside_any"])) and set(c.get("beside_all",[]))<=k and ("has_building" not in c or s.has(c["has_building"]))
        return B[i]["upgrade_costs"][l-1] if ok else None
    def upgrade(s,p):
        c=s.upgrade_cost(p); assert c is not None and c<=s.money
        s.money-=c; s.m[p][1]+=1
    def demolish(s,p):
        i,l=s.m.pop(p); assert i!="city_hall"
        s.money+=(B[i]["cost"]+sum(B[i]["upgrade_costs"][:l-1]))*C["demolish_refund"]
    def nextx(s): return next((e for e in C["expansions"] if e["from"]==s.grid),None)
    def can_expand(s):
        e=s.nextx(); return e and s.pop>=e["colonists"] and s.morale()>=e["morale"] and s.okdays>=C["basic_needs_days"] and s.money>=e["cost"]
    def expand(s): e=s.nextx(); s.money-=e["cost"]; s.grid=e["to"]
    def tick(s):
        s.day+=1; s.money+=s.income(); h=C["shortage"]; a=C["arrivals"]; l=C["low_morale"]
        if s.short(): s.okdays=0; s.penalty=max(h["morale_floor"],s.penalty+h["morale_per_day"])
        else: s.okdays+=1; s.penalty=min(0,s.penalty+h["recovery_per_day"])
        m=s.morale()
        if m<l["leave_below"]: s.pop=max(l["min_colonists"],s.pop-math.ceil(s.pop*l["leave_share_per_day"]))
        elif m>=a["min_morale"] and not s.short():
            n=a["base_per_day"]+s.pop//a["extra_per_colonists"]+(a["high_morale_bonus"] if m>=a["high_morale"] else 0)
            s.pop+=max(0,min(n,s.tot("housing")-s.pop))

# mines = mine levels wanted at each dome size; every = days between actions; rnd = random buildings on random plots
STD={5:3,7:5,9:8,11:12}
STYLES={
 "Balanced":dict(mines=STD,every=1),
 "Few mines":dict(mines={5:1,7:2,9:3,11:5},every=2),
 "Mining heavy":dict(mines={5:5,7:12,9:20,11:30},every=1),
 "Upgrades first":dict(mines=STD,every=1,compact=True),
 "Careless, random plots":dict(mines=STD,every=3,rnd=True),
 "Slow beginner, random plots":dict(mines=STD,every=10,rnd=True),
 "No mines at all":dict(mines={5:0,7:0,9:0,11:0},every=2)}

def wish(g,o,r):
    av=[b for b in C["buildings"] if b["unlock"]<=g.grid and b["id"]!="city_hall"]
    tight=g.free()<g.grid; budget=max(g.money,g.income()*8)
    def first(b):
        q=b["requires_building"]; return b if not q or g.has(q) else first(B[q])
    def pick(val):
        c=[b for b in av if val(b)>0]
        if o.get("rnd"): return first(r.choice(c))
        c=[b for b in c if b["cost"]<=budget] or c
        return first(max(c,key=lambda b:val(b)/(1 if tight else b["cost"])))
    K=lambda k:(lambda b:b[k])
    e=dict(g.nextx()); e["morale"]+=max(0,min(g.tot("housing"),e["colonists"])-g.pop)//C["expectations"]["colonists_per_morale_point"]
    mines=sum(l for i,l in g.m.values() if B[i]["income"]); un=g.unmet(max(g.pop,min(g.tot("housing"),g.pop+5)))
    un={n:v for n,v in un.items() if any(b["serves"] and b["serves"]["need"]==n for b in av)}
    if un: n=max(un,key=un.get); w=pick(lambda b:b["serves"]["colonists"] if b["serves"] and b["serves"]["need"]==n else 0)
    elif g.morale()<55: w=pick(K("morale"))
    elif mines<o["mines"][g.grid] and g.raw()>=e["morale"]-3: w=pick(K("income"))
    elif g.tot("housing")<e["colonists"]: w=pick(K("housing"))
    elif g.raw()<e["morale"]: w=pick(K("morale"))
    elif mines<o["mines"][g.grid]: w=pick(K("income"))
    else: w=None
    grow=min(g.tot("housing")+(w["housing"] if w else 0),e["colonists"]+12)-g.pop
    dp=w["electricity"] if w else 0; dw=(w["water"] if w else 0)-max(0,grow)*C["water_per_colonist"]
    if g.power()+dp<3: return pick(K("electricity"))
    if g.water()+dw<0:
        p=pick(K("water")); return pick(K("electricity")) if g.power()+p["electricity"]<0 else p
    return w

def place(g,i,o,r):
    ps=g.plots(i)
    if not ps or o.get("rnd"): return r.choice(ps) if ps else None
    c=cat(i)
    def score(p):
        n=Counter(cat(j) for j,_ in g.near(p)); d=max(map(abs,p)); sol=sum(j=="solar_plant" for j,_ in g.near(p))
        if c=="housing": return 3*(n["services"]+n["leisure"]>0)-6*(n["industry"]>0)-.1*d
        if c=="industry": return min(3,n["industry"])-4*n["housing"]-2*sol+.1*(p[0]+p[1])
        if c in SL: return n["housing"]-n["industry"]*.5-.1*d
        return -2*(n["industry"]>0)-n["housing"]*.5+.1*(p[0]-p[1])
    return max(ps,key=score)

def upgradable(g,w):
    """Cheapest building to upgrade instead of building w on a new plot."""
    n=[p for p,(i,_) in g.m.items() if i==w["id"] and g.upgrade_cost(p)]
    if not n and g.free()<1:
        key=next((k for k in ("income","housing","morale","electricity","water") if w[k]>0))
        n=[p for p,(i,_) in g.m.items() if B[i][key]>0 and i!="city_hall" and g.upgrade_cost(p)]
    return min(n,key=g.upgrade_cost) if n else None

def play(o,seed=0,limit=5000,g=None):
    r=random.Random(seed); g=g or Game(); log=[]; hold=None; hall=(0,0)
    while g.nextx() and g.day<limit:
        if g.day%o["every"]==0:
            if g.can_expand():
                g.expand(); log.append((g.day,len(g.m)-1,(g.grid-2)**2-1,g.pop,round(g.raw()),round(g.income()))); hold=None
            else:
                if hold is None: hold=wish(g,o,r)
                want=o.get("compact") or g.free()<4
                if want and g.upgrade_cost(hall) and not g.short() and not g.unmet():
                    if g.money>=g.upgrade_cost(hall): g.upgrade(hall)
                elif hold:
                    up=upgradable(g,hold) if want else None
                    if up is not None:
                        if g.money>=g.upgrade_cost(up): g.upgrade(up); hold=None
                    elif g.money>=hold["cost"]:
                        p=place(g,hold["id"],o,r)
                        if p is None:
                            x=[q for q,(i,_) in g.m.items() if B[i]["income"]>0] if hold["income"]==0 and g.raw()<g.nextx()["morale"] else []
                            c=x or [q for q,(i,l) in g.m.items() if i!="city_hall" and not B[i]["housing"] and not B[i]["serves"] and g.power()-B[i]["electricity"]*l>=0 and g.water()-B[i]["water"]*l>=0]
                            c=c or [q for q,(i,_) in g.m.items() if cat(i) in SL]
                            if c: g.demolish(min(c,key=lambda q:B[g.m[q][0]]["cost"]))
                            p=place(g,hold["id"],o,r)
                        if p: g.build(hold["id"],p)
                        hold=None
        g.tick()
    return g,log

if __name__=="__main__":
    sec=C["time"]["seconds_per_day"]; R=int(os.environ.get("RUNS",100))
    for n,o in STYLES.items():
        if os.environ.get("STYLE",n)!=n: continue
        runs=[play(o,s) for s in range(R if o.get("rnd") else 1)]
        print(f"\n{n}: {sum(len(l)==4 for _,l in runs)}/{len(runs)} runs reached all 4 expansions")
        for k in range(4):
            x=[l[k] for _,l in runs if len(l)>k]
            if x:
                d=[i[0] for i in x]; m=[round(st.median(i[j] for i in x)) for j in range(6)]
                print(f"  {5+2*k}->{7+2*k}: day {m[0]} ({min(d)}-{max(d)}), {m[0]*sec/60:.1f} min; plots {m[1]}/{m[2]}; colonists {m[3]}; morale {m[4]}; income {m[5]}/day")
        if not o.get("rnd"):
            g=runs[0][0]; print("  ",dict(Counter(i for i,_ in g.m.values())),"levels",dict(Counter(l for _,l in g.m.values())))

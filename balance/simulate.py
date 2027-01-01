"""MOON COLONY balance check. Usage: python3 simulate.py [balance.json]
Simulated players follow the rules in the JSON; reports the day of each expansion."""
import json,math,os,random,statistics as st,sys
C=json.load(open(sys.argv[1] if len(sys.argv)>1 else os.path.join(os.path.dirname(os.path.abspath(__file__)),"moon-colony-balance.json")))
B={b["id"]:b for b in C["buildings"]}

class Game:
    def __init__(s):
        x=C["start"]; s.money=x["money"]; s.pop=x["colonists"]; s.grid=x["grid"]
        s.b=["city_hall"]; s.lv=[1]; s.penalty=0; s.okdays=0; s.day=0
    def tot(s,k): return sum(B[i][k]*C["upgrades"]["multiplier"][l-1] for i,l in zip(s.b,s.lv))
    def power(s): return s.tot("electricity")
    def water(s): return s.tot("water")-s.pop*C["water_per_colonist"]
    def raw(s): return C["start"]["morale_base"]+s.tot("morale")+s.penalty
    def morale(s): return max(0,min(100,s.raw()))
    def short(s): return s.power()<0 or s.water()<0
    def free(s): return s.grid**2-len(s.b)
    def income(s):
        e=C["earth_support"]; m=s.tot("income")
        return e["per_day"]+e["per_colonist_per_day"]*s.pop+m*(C["shortage"]["mining_income_factor"] if s.short() else 1)
    def build(s,i):
        b=B[i]; assert i!="city_hall" and b["cost"]<=s.money and b["unlock"]<=s.grid and s.free()>0
        s.money-=b["cost"]; s.b.append(i); s.lv.append(1)
    def upgrade_cost(s,n): return B[s.b[n]]["upgrade_costs"][s.lv[n]-1] if s.lv[n]<C["upgrades"]["max_level"] else None
    def upgrade(s,n):
        c=s.upgrade_cost(n); assert c is not None and c<=s.money
        s.money-=c; s.lv[n]+=1
    def demolish(s,i):
        assert i!="city_hall"; n=s.b.index(i); s.b.pop(n); l=s.lv.pop(n)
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

# mines = mines wanted at each dome size; every = days between actions; rnd = picks buildings at random
STYLES={
 "Balanced":dict(mines={5:3,7:5,9:8,11:12},every=1,rnd=False),
 "Cautious, few mines":dict(mines={5:1,7:2,9:3,11:5},every=2,rnd=False),
 "Mining heavy":dict(mines={5:5,7:12,9:20,11:30},every=1,rnd=False),
 "Casual, random picks":dict(mines={5:3,7:5,9:8,11:12},every=3,rnd=True),
 "Slow beginner, random picks":dict(mines={5:3,7:5,9:8,11:12},every=10,rnd=True),
 "Compact, upgrades first":dict(mines={5:3,7:5,9:8,11:12},every=1,rnd=False,compact=True),
 "No mines at all":dict(mines={5:0,7:0,9:0,11:0},every=2,rnd=False)}

def wish(g,o,r):
    av=[b for b in C["buildings"] if b["unlock"]<=g.grid and b["id"]!="city_hall"]
    tight=g.free()<g.grid
    def pick(key):
        c=[b for b in av if b[key]>0]
        if o["rnd"]: return r.choice(c)
        budget=max(g.money,g.income()*8)
        c=[b for b in c if b["cost"]<=budget] or c
        return max(c,key=lambda b:b[key]/(1 if tight else b["cost"]))
    e=g.nextx(); mines=sum(B[i]["income"]>0 for i in g.b)
    if g.morale()<55: w=pick("morale")
    elif mines<o["mines"][g.grid] and g.raw()>=e["morale"]-3: w=pick("income")
    elif g.tot("housing")<e["colonists"]: w=pick("housing")
    elif g.raw()<e["morale"]: w=pick("morale")
    elif mines<o["mines"][g.grid]: w=pick("income")
    else: w=None
    grow=min(g.tot("housing")+(w["housing"] if w else 0),e["colonists"]+12)-g.pop
    dp=w["electricity"] if w else 0; dw=(w["water"] if w else 0)-max(0,grow)*C["water_per_colonist"]
    if g.power()+dp<3: return pick("electricity")
    if g.water()+dw<0: 
        p=pick("water"); return pick("electricity") if g.power()+p["electricity"]<0 else p
    return w

def upgradable(g,w):
    """Cheapest building to upgrade instead of building w on a new plot."""
    n=[k for k,i in enumerate(g.b) if i==w["id"] and g.upgrade_cost(k)]
    if not n and g.free()<1:
        key=next(k for k in ("income","housing","morale","electricity","water") if w[k]>0)
        n=[k for k,i in enumerate(g.b) if B[i][key]>0 and i!="city_hall" and g.upgrade_cost(k)]
    return min(n,key=g.upgrade_cost) if n else None

def play(o,seed=0,limit=5000):
    r=random.Random(seed); g=Game(); log=[]; hold=None
    while g.nextx() and g.day<limit:
        if g.day%o["every"]==0:
            if g.can_expand():
                g.expand(); log.append((g.day,len(g.b),(g.grid-2)**2-1,g.pop,round(g.morale()),round(g.income()))); hold=None
            else:
                if hold is None: hold=wish(g,o,r)
                up=upgradable(g,hold) if hold and (g.free()<1 or o.get("compact")) else None
                if up is not None:
                    if g.money>=g.upgrade_cost(up): g.upgrade(up); hold=None
                elif hold:
                    if g.free()<1:
                        c=[i for i in g.b if B[i]["cost"] and B[i]["housing"]==0 and g.power()-B[i]["electricity"]>=0 and g.water()-B[i]["water"]>=0]
                        x=[i for i in g.b if B[i]["income"]>0]
                        if hold["income"]==0 and x and g.raw()<g.nextx()["morale"]: c=x  # out of room: give up a mine
                        if c: g.demolish(min(c,key=lambda i:B[i]["cost"]))
                    if g.free()>0 and g.money>=hold["cost"]: g.build(hold["id"]); hold=None
        g.tick()
    return g,log

if __name__=="__main__":
    sec=C["time"]["seconds_per_day"]
    for n,o in STYLES.items():
        runs=[play(o,s) for s in range(200 if o["rnd"] else 1)]
        print(f"\n{n}: {sum(len(l)==4 for _,l in runs)}/{len(runs)} runs reached all 4 expansions")
        for k in range(4):
            x=[l[k] for _,l in runs if len(l)>k]
            if x:
                d=[i[0] for i in x]; m=[round(st.median(i[j] for i in x)) for j in range(6)]
                print(f"  {5+2*k}->{7+2*k}: day {m[0]} ({min(d)}-{max(d)}), {m[0]*sec/60:.0f} min; plots {m[1]-1}/{m[2]}; colonists {m[3]}; morale {m[4]}; income {m[5]}/day")
        if not o["rnd"]:
            from collections import Counter; g=runs[0][0]; print("  ",dict(Counter(g.b)),"levels",dict(Counter(g.lv)))

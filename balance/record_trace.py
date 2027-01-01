"""Records games from the balance simulator for the backend tests. Run from the repository root:
python3 balance/record_trace.py"""
import sys

sys.argv = ["simulate", "backend/src/main/resources/balance.json"]
import simulate as S

out=[]
def f(x): return ('%g'%x) if abs(x)<1e5 else '%.1f'%x
class G(S.Game):
    acts=None
    def __init__(s): super().__init__(); s.acts=[]
    def build(s,i,p): super().build(i,p); s.acts.append('+%s@%d:%d'%(i,*p))
    def upgrade(s,p): super().upgrade(p); s.acts.append('*%d:%d'%p)
    def demolish(s,p): super().demolish(p); s.acts.append('-%d:%d'%p)
    def expand(s): super().expand(); s.acts.append('^')
    def tick(s):
        super().tick()
        if s.log: out.append(','.join([s.name,str(s.day),' '.join(s.acts),f(s.money),str(s.pop),f(s.morale()),str(s.grid),f(s.penalty),str(s.okdays)])); 
        s.acts=[]
G.log=True; S.Game=G
for name,style in {'balanced':'Balanced','compact':'Upgrades first','careless':'Careless, random plots'}.items():
    G.name=name; S.play(S.STYLES[style],limit=260)
G.name='crisis'; g=G()
plan={1:[('housing_module',(0,1)),('housing_module',(1,0)),('solar_plant',(-2,-1))],14:[None]+[('regolith_mine',(-2,y)) for y in (-2,0,1,2)],50:[('solar_plant',(2,0)),('solar_plant',(2,1))]}
for d in range(1,90):
    for a in plan.get(d,[]): g.build(*a) if a else g.demolish((-2,-1))
    g.tick()
open('backend/src/test/resources/simulator-trace.csv','w').write('scenario,day,actions,money,colonists,morale,grid,penalty,calm_days\n'+'\n'.join(out)+'\n')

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
    def build(s,i): super().build(i); s.acts.append('+'+i)
    def upgrade(s,n): super().upgrade(n); s.acts.append('*'+str(n))
    def demolish(s,i): super().demolish(i); s.acts.append('-'+i)
    def expand(s): super().expand(); s.acts.append('^')
    def tick(s):
        super().tick()
        if s.log: out.append(','.join([s.name,str(s.day),' '.join(s.acts),f(s.money),str(s.pop),f(s.morale()),str(s.grid),f(s.penalty),str(s.okdays)])); 
        s.acts=[]
G.log=True; S.Game=G
G.name='balanced'; S.play(S.STYLES['Balanced'],limit=260)
G.name='compact'; S.play(S.STYLES['Compact, upgrades first'],limit=260)
G.name='crisis'; g=G()
plan={1:['+housing_module','+housing_module','+solar_plant'],14:['-solar_plant','+regolith_mine','+regolith_mine','+regolith_mine','+regolith_mine'],50:['+solar_plant','+solar_plant']}
for d in range(1,90):
    for a in plan.get(d,[]): (g.build if a[0]=='+' else g.demolish)(a[1:])
    g.tick()
open('backend/src/test/resources/simulator-trace.csv','w').write('scenario,day,actions,money,colonists,morale,grid,penalty,calm_days\n'+'\n'.join(out)+'\n')

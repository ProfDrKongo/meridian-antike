import unittest
from engine.game import new, finish, income, legal, ActionValidator, city, sight, economy_summary
from rules.catalog import END
from rules.antike import costs
from balance import measure
from app import view

class Antike(unittest.TestCase):
    def test_income(self):
        w=new(19)
        self.assertEqual([income(w,t) for t in w["cities"].values()],[[11,8,2,3],[9,8,2,3],[9,8,2,3]])
        w["tiles"]=["Forst"]*81
        self.assertEqual(income(w,w["cities"]["10"])[0],5)

    def test_sight(self):
        w=new(19)
        self.assertIn(13,sight(w,"B"))
        self.assertNotIn(15,sight(w,"A"))
        self.assertEqual([t["hp"] for t in w["cities"].values()],[14,10,12])

    def test_persia(self):
        self.assertEqual(costs("B","Siedler")[0],12)
        w=new(19)
        w["active"]="B"
        a=dict(type="PRODUCE",city="16",item="Siedler")
        w["civs"]["B"]["gold"]=0
        self.assertIn(a,legal(w,"B"))
        v=ActionValidator.run(w,"B",[a,END])
        self.assertEqual(
            v["civs"]["B"]["gold"],
            2 - economy_summary(w, "B")["upkeep"]["total"],
        )
        self.assertEqual(v["cities"]["16"]["build"],"Siedler")
        self.assertEqual(v["cities"]["16"]["work"],8)
        while v["active"]!="B":
            finish(v,v["active"])
        finish(v,"B")
        self.assertEqual(v["units"]["B4"]["k"],"Siedler")

    def test_science(self):
        w=new(19)
        city(w,"C",40)
        w["round"]=4
        expected=sum(income(w,t)[3] for t in w["cities"].values() if t["c"]=="C")
        finish(w,"C")
        self.assertEqual(w["civs"]["C"]["science"],expected+1)

    def test_china_player(self):
        w=new(19)
        w["player"]="C"
        v=view("x",0,"human",w,{"actor":"A","reason":"secret"})
        self.assertNotIn("reason",v["event"])
        self.assertEqual(v["v"]["me"],"C")
        self.assertFalse(v["v"]["options"])
        self.assertEqual(v["units"]["Schütze"][0],9)
        self.assertEqual(costs("A","Schütze")[1],5)

    def test_race(self):
        self.assertEqual([measure(new(19),c)[-1] for c in "ABC"],[34,34,32])

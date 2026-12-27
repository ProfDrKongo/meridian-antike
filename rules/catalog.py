# food, work, gold, knowledge
LEGACY_TERRAINS = ("Aue", "Forst", "Salz", "Glas")
YIELDS = {"Aue":[3,1,0,0],"Forst":[1,3,0,0],"Salz":[1,1,2,0],"Glas":[1,1,0,2],
          "Meer":[0,0,0,0],"Gebirge":[0,0,0,0],"Wüste":[0,1,0,0],"Fluss":[2,1,0,0]}
IMPASSABLE = frozenset(("Meer", "Gebirge"))
# work, gold, damage, range, required tech
UNITS = {"Wache":[9,2,4,1,None],"Bote":[6,1,2,1,None],
         "Siedler":[14,5,0,0,None],"Schütze":[12,4,3,2,"Bogen"],
         "Streitwagen":[14,5,6,1,"Wagenbau"],
         "Unsterbliche":[12,4,5,1,"Reichsstraße"],
         "Armbrustschütze":[15,5,4,2,"Mechanik"]}
# science cost, dependencies
TECH = {"Bogen":[12,[]],"Archiv":[16,[]],"Gilde":[18,[]],
        "Optik":[32,["Archiv","Bogen"]],"Signal":[65,["Optik","Gilde"]],
        "Wagenbau":[12,["Bogen"]],"Reichsstraße":[12,["Bogen"]],"Mechanik":[12,["Bogen"]]}
N = 9
END = {"type":"END_TURN"}

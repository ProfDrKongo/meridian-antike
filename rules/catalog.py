# food, work, gold, knowledge
YIELDS = {"Aue":[3,1,0,0],"Forst":[1,3,0,0],"Salz":[1,1,2,0],"Glas":[1,1,0,2]}
# work, gold, damage, range, required tech
UNITS = {"Wache":[9,2,4,1,None],"Bote":[6,1,2,1,None],
         "Siedler":[14,5,0,0,None],"Schütze":[12,4,3,2,"Bogen"]}
# science cost, dependencies
TECH = {"Bogen":[12,[]],"Archiv":[16,[]],"Gilde":[18,[]],
        "Optik":[32,["Archiv","Bogen"]],"Signal":[65,["Optik","Gilde"]]}
N = 9
END = {"type":"END_TURN"}

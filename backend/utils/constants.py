
# A Python dictionary that maps each fuel name → how many grams of CO₂ it emits per kWh of electricity produced. 
EMISSION_FACTORS: dict[str, float] = {
    "Nuclear":  0,
    "Hydro":    0,
    "Wind":     0,
    "Solar":    0,
    "Gas":      415,
    "Biofuel":  230,
    "Other":    200,
}

'''Some NOTES:
- Those zeros do not mean nuclear, hydro, wind, and solar have literally no emissions at all. 
- In other words, when a hydro dam or nuclear plant is producing electricity this hour, it is not burning fuel in the way a gas plant is. 
- That is why Ontario is often described as having a grid that is more than 90% emissions-free, with nuclear and hydro doing most of the work and gas driving much of the emissions variation. 

'''

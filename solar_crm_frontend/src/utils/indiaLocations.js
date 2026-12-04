// India-only subset of country-state-city (GPL-3.0), preserving its location records.
// Lead forms only request IN; avoid shipping the worldwide city database.
import locations from '../data/indiaLocations.json';
export const State={getStatesOfCountry:country=>country==='IN'?locations.states:[]};
export const City={getCitiesOfState:(country,state)=>country==='IN'?locations.cities.filter(city=>city.stateCode===state):[]};

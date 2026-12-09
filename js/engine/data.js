// Starting world for the World Fastpitch Federation (WFF), 2021.
// Ratings are fictional starting strengths (0-100), loosely inspired by
// the real international softball landscape. Edit freely in-game.

export const DEFAULT_CONFEDS = [
  { id: 'PA', name: 'Pan American Fastpitch Confederation', short: 'PAFC' },
  { id: 'EU', name: 'European Fastpitch Union', short: 'EFU' },
  { id: 'AO', name: 'Asia-Oceania Fastpitch Confederation', short: 'AOFC' },
  { id: 'AF', name: 'African Fastpitch Confederation', short: 'AFFC' },
];

// [code, name, iso2 (for flag emoji, '' = none), confed, overall rating]
export const NATIONS = [
  // Pan America
  ['USA', 'United States', 'US', 'PA', 96],
  ['CAN', 'Canada', 'CA', 'PA', 84],
  ['MEX', 'Mexico', 'MX', 'PA', 82],
  ['PUR', 'Puerto Rico', 'PR', 'PA', 75],
  ['VEN', 'Venezuela', 'VE', 'PA', 70],
  ['CUB', 'Cuba', 'CU', 'PA', 62],
  ['BRA', 'Brazil', 'BR', 'PA', 60],
  ['DOM', 'Dominican Republic', 'DO', 'PA', 58],
  ['COL', 'Colombia', 'CO', 'PA', 56],
  ['ARG', 'Argentina', 'AR', 'PA', 55],
  ['PER', 'Peru', 'PE', 'PA', 54],
  ['PAN', 'Panama', 'PA', 'PA', 50],
  ['GUA', 'Guatemala', 'GT', 'PA', 46],
  ['NCA', 'Nicaragua', 'NI', 'PA', 45],
  ['CHI', 'Chile', 'CL', 'PA', 44],
  ['BAH', 'Bahamas', 'BS', 'PA', 42],
  ['CUW', 'Curaçao', 'CW', 'PA', 41],
  ['ARU', 'Aruba', 'AW', 'PA', 40],
  ['ESA', 'El Salvador', 'SV', 'PA', 40],
  ['ECU', 'Ecuador', 'EC', 'PA', 40],
  ['HON', 'Honduras', 'HN', 'PA', 38],
  ['CRC', 'Costa Rica', 'CR', 'PA', 38],
  ['URU', 'Uruguay', 'UY', 'PA', 36],
  ['ISV', 'US Virgin Islands', 'VI', 'PA', 35],
  // Europe
  ['ITA', 'Italy', 'IT', 'EU', 74],
  ['NED', 'Netherlands', 'NL', 'EU', 72],
  ['CZE', 'Czechia', 'CZ', 'EU', 68],
  ['GBR', 'Great Britain', 'GB', 'EU', 66],
  ['ESP', 'Spain', 'ES', 'EU', 60],
  ['GER', 'Germany', 'DE', 'EU', 58],
  ['ISR', 'Israel', 'IL', 'EU', 56],
  ['FRA', 'France', 'FR', 'EU', 52],
  ['GRE', 'Greece', 'GR', 'EU', 52],
  ['AUT', 'Austria', 'AT', 'EU', 50],
  ['BEL', 'Belgium', 'BE', 'EU', 50],
  ['UKR', 'Ukraine', 'UA', 'EU', 48],
  ['IRL', 'Ireland', 'IE', 'EU', 47],
  ['SVK', 'Slovakia', 'SK', 'EU', 47],
  ['SWE', 'Sweden', 'SE', 'EU', 46],
  ['DEN', 'Denmark', 'DK', 'EU', 44],
  ['POL', 'Poland', 'PL', 'EU', 44],
  ['SUI', 'Switzerland', 'CH', 'EU', 42],
  ['CRO', 'Croatia', 'HR', 'EU', 42],
  ['SLO', 'Slovenia', 'SI', 'EU', 41],
  ['HUN', 'Hungary', 'HU', 'EU', 40],
  ['TUR', 'Türkiye', 'TR', 'EU', 40],
  ['FIN', 'Finland', 'FI', 'EU', 38],
  ['BUL', 'Bulgaria', 'BG', 'EU', 36],
  ['SRB', 'Serbia', 'RS', 'EU', 35],
  // Asia / Oceania
  ['JPN', 'Japan', 'JP', 'AO', 95],
  ['AUS', 'Australia', 'AU', 'AO', 80],
  ['TPE', 'Chinese Taipei', '', 'AO', 77],
  ['CHN', 'China', 'CN', 'AO', 74],
  ['NZL', 'New Zealand', 'NZ', 'AO', 66],
  ['PHI', 'Philippines', 'PH', 'AO', 63],
  ['KOR', 'Korea', 'KR', 'AO', 58],
  ['INA', 'Indonesia', 'ID', 'AO', 50],
  ['HKG', 'Hong Kong', 'HK', 'AO', 46],
  ['SGP', 'Singapore', 'SG', 'AO', 45],
  ['IND', 'India', 'IN', 'AO', 44],
  ['FIJ', 'Fiji', 'FJ', 'AO', 43],
  ['THA', 'Thailand', 'TH', 'AO', 42],
  ['PNG', 'Papua New Guinea', 'PG', 'AO', 41],
  ['GUM', 'Guam', 'GU', 'AO', 40],
  ['MAS', 'Malaysia', 'MY', 'AO', 40],
  ['SAM', 'Samoa', 'WS', 'AO', 38],
  ['PAK', 'Pakistan', 'PK', 'AO', 36],
  ['SRI', 'Sri Lanka', 'LK', 'AO', 35],
  // Africa
  ['RSA', 'South Africa', 'ZA', 'AF', 58],
  ['BOT', 'Botswana', 'BW', 'AF', 55],
  ['ZIM', 'Zimbabwe', 'ZW', 'AF', 46],
  ['ZAM', 'Zambia', 'ZM', 'AF', 45],
  ['UGA', 'Uganda', 'UG', 'AF', 44],
  ['KEN', 'Kenya', 'KE', 'AF', 43],
  ['NGR', 'Nigeria', 'NG', 'AF', 40],
  ['NAM', 'Namibia', 'NA', 'AF', 39],
  ['TAN', 'Tanzania', 'TZ', 'AF', 38],
  ['GHA', 'Ghana', 'GH', 'AF', 38],
  ['MAW', 'Malawi', 'MW', 'AF', 37],
  ['EGY', 'Egypt', 'EG', 'AF', 36],
];

export function flagFromIso2(iso2) {
  if (!iso2 || iso2.length !== 2) return '🥎';
  return String.fromCodePoint(...[...iso2.toUpperCase()].map(c => 0x1f1e6 + c.charCodeAt(0) - 65));
}


// Flag colors for badges: 2-3 stripes; orientation h (horizontal), v (vertical) or d (disc on a field).
// And each nation's home city for hosted events.
export const NATION_STYLE = {
  USA: ['h', '#3c3b6e', '#ffffff', '#b22234', 'Oklahoma City'],
  CAN: ['v', '#d80621', '#ffffff', '#d80621', 'Surrey'],
  MEX: ['v', '#006847', '#ffffff', '#ce1126', 'Monterrey'],
  PUR: ['h', '#ed0000', '#ffffff', '#0050f0', 'San Juan'],
  VEN: ['h', '#ffcc00', '#00247d', '#cf142b', 'Caracas'],
  CUB: ['h', '#002a8f', '#ffffff', '#cf142b', 'Havana'],
  BRA: ['h', '#009c3b', '#ffdf00', '#002776', 'São Paulo'],
  DOM: ['h', '#002d62', '#ffffff', '#ce1126', 'Santo Domingo'],
  COL: ['h', '#fcd116', '#003893', '#ce1126', 'Barranquilla'],
  ARG: ['h', '#74acdf', '#ffffff', '#74acdf', 'Paraná'],
  PER: ['v', '#d91023', '#ffffff', '#d91023', 'Lima'],
  PAN: ['v', '#005293', '#ffffff', '#d21034', 'Panama City'],
  GUA: ['v', '#4997d0', '#ffffff', '#4997d0', 'Guatemala City'],
  NCA: ['h', '#0067c6', '#ffffff', '#0067c6', 'Managua'],
  CHI: ['h', '#0039a6', '#ffffff', '#d52b1e', 'Santiago'],
  BAH: ['h', '#00abc9', '#fae042', '#000000', 'Nassau'],
  CUW: ['h', '#002b7f', '#f9e814', '#002b7f', 'Willemstad'],
  ARU: ['h', '#418fde', '#ffd100', '#418fde', 'Oranjestad'],
  ESA: ['h', '#0047ab', '#ffffff', '#0047ab', 'San Salvador'],
  ECU: ['h', '#ffdd00', '#034ea2', '#ed1c24', 'Guayaquil'],
  HON: ['h', '#0073cf', '#ffffff', '#0073cf', 'Tegucigalpa'],
  CRC: ['h', '#002b7f', '#ce1126', '#002b7f', 'San José'],
  URU: ['h', '#ffffff', '#0038a8', '#ffffff', 'Montevideo'],
  ISV: ['h', '#0f4e9a', '#ffffff', '#f4c300', 'Charlotte Amalie'],
  ITA: ['v', '#009246', '#ffffff', '#ce2b37', 'Bollate'],
  NED: ['h', '#ae1c28', '#ffffff', '#21468b', 'Haarlem'],
  CZE: ['h', '#ffffff', '#d7141a', '#11457e', 'Prague'],
  GBR: ['h', '#012169', '#ffffff', '#c8102e', 'London'],
  ESP: ['h', '#aa151b', '#f1bf00', '#aa151b', 'Madrid'],
  GER: ['h', '#000000', '#dd0000', '#ffce00', 'Mannheim'],
  ISR: ['h', '#ffffff', '#0038b8', '#ffffff', 'Tel Aviv'],
  FRA: ['v', '#002395', '#ffffff', '#ed2939', 'Paris'],
  GRE: ['h', '#0d5eaf', '#ffffff', '#0d5eaf', 'Athens'],
  AUT: ['h', '#ed2939', '#ffffff', '#ed2939', 'Vienna'],
  BEL: ['v', '#000000', '#fdda24', '#ef3340', 'Antwerp'],
  UKR: ['h', '#0057b7', '#ffd700', null, 'Kyiv'],
  IRL: ['v', '#169b62', '#ffffff', '#ff883e', 'Dublin'],
  SVK: ['h', '#ffffff', '#0b4ea2', '#ee1c25', 'Trnava'],
  SWE: ['h', '#006aa7', '#fecc00', '#006aa7', 'Stockholm'],
  DEN: ['h', '#c8102e', '#ffffff', '#c8102e', 'Copenhagen'],
  POL: ['h', '#ffffff', '#dc143c', null, 'Warsaw'],
  SUI: ['d', '#d52b1e', '#ffffff', null, 'Zurich'],
  CRO: ['h', '#ff0000', '#ffffff', '#171796', 'Zagreb'],
  SLO: ['h', '#ffffff', '#0000ff', '#ff0000', 'Ljubljana'],
  HUN: ['h', '#cd2a3e', '#ffffff', '#436f4d', 'Budapest'],
  TUR: ['d', '#e30a17', '#ffffff', null, 'Istanbul'],
  FIN: ['h', '#ffffff', '#002f6c', '#ffffff', 'Helsinki'],
  BUL: ['h', '#ffffff', '#00966e', '#d62612', 'Sofia'],
  SRB: ['h', '#c6363c', '#0c4076', '#ffffff', 'Belgrade'],
  JPN: ['d', '#ffffff', '#bc002d', null, 'Tokyo'],
  AUS: ['h', '#012169', '#ffffff', '#e4002b', 'Sydney'],
  TPE: ['h', '#ffffff', '#002f6c', '#c8102e', 'Taipei'],
  CHN: ['h', '#ee1c25', '#ffde00', '#ee1c25', 'Beijing'],
  NZL: ['h', '#000000', '#ffffff', '#000000', 'Auckland'],
  PHI: ['h', '#0038a8', '#ffffff', '#ce1126', 'Manila'],
  KOR: ['d', '#ffffff', '#cd2e3a', null, 'Seoul'],
  INA: ['h', '#ce1126', '#ffffff', null, 'Jakarta'],
  HKG: ['d', '#de2910', '#ffffff', null, 'Hong Kong'],
  SGP: ['h', '#ef3340', '#ffffff', null, 'Singapore'],
  IND: ['h', '#ff9933', '#ffffff', '#138808', 'New Delhi'],
  FIJ: ['h', '#68bfe5', '#012169', null, 'Suva'],
  THA: ['h', '#a51931', '#2d2a4a', '#a51931', 'Bangkok'],
  PNG: ['h', '#000000', '#ce1126', null, 'Port Moresby'],
  GUM: ['h', '#00297b', '#c62139', null, 'Hagåtña'],
  MAS: ['h', '#cc0001', '#ffffff', '#010066', 'Kuala Lumpur'],
  SAM: ['h', '#ce1126', '#002b7f', null, 'Apia'],
  PAK: ['v', '#ffffff', '#01411c', null, 'Lahore'],
  SRI: ['v', '#ffb700', '#8d153a', null, 'Colombo'],
  RSA: ['h', '#de3831', '#007a4d', '#002395', 'Johannesburg'],
  BOT: ['h', '#75aadb', '#000000', '#75aadb', 'Gaborone'],
  ZIM: ['h', '#319208', '#ffd200', '#de2010', 'Harare'],
  ZAM: ['h', '#198a00', '#de2010', '#000000', 'Lusaka'],
  UGA: ['h', '#000000', '#fcdc04', '#d90000', 'Kampala'],
  KEN: ['h', '#000000', '#bb0000', '#006600', 'Nairobi'],
  NGR: ['v', '#008751', '#ffffff', '#008751', 'Lagos'],
  NAM: ['h', '#003580', '#d21034', '#009543', 'Windhoek'],
  TAN: ['h', '#1eb53a', '#000000', '#00a3dd', 'Dar es Salaam'],
  GHA: ['h', '#ce1126', '#fcd116', '#006b3f', 'Accra'],
  MAW: ['h', '#000000', '#ce1126', '#339e35', 'Lilongwe'],
  EGY: ['h', '#ce1126', '#ffffff', '#000000', 'Cairo'],
};

// Host cities that differ from a nation's default city.
export const DEFAULT_HOST_CITIES = {
  OG2024: 'Paris',
  OG2028: 'Oklahoma City',
  OG2032: 'Brisbane',
};

// Day of year each event starts (games run on consecutive days unless noted).
export const EVENT_DAYS = {
  nationsleague: 140, // ~May 20: three pool weeks, then Finals
  challenger: 176, // ~June 25
  confed: 191, // ~July 10
  worldcup: 196, // ~July 15
  olympics: 208, // ~July 27
};

// Windows (first and last day of year) inside which each confederation schedules its own event.
export const EVENT_WINDOWS = {
  ccqual: [85, 108], // (old saves) Challenger Cup qualifiers
  confedcup: [84, 108], // Confederation Cups, every division: late March to mid April
  confedqualSameYear: [110, 132], // spring qualifiers for this year's championships: late April to mid May
  confed: [182, 213], // confederation championships: July
  confedqual: [244, 280], // qualifiers for next year's championships: September
};

// Fixed Olympic hosts; other hosts are drawn when needed.
export const DEFAULT_HOSTS = {
  OG2024: 'FRA',
  OG2028: 'USA',
  OG2032: 'AUS',
};

export const DEFAULT_SETTINGS = {
  startYear: 2021,
  nationsLeagueSize: 12,
  challengerSize: 8,
  // Confederation Cups: each confederation's nations outside the Nations League, in divisions.
  cupDivSize: 6, // about this many nations per division (default)
  cupUp: 1, // promoted from each division
  cupDown: 1, // relegated from each division
  cupToCC: 2, // top of each Division A go to the Challenger Cup
  // Per confederation, overriding the defaults above: { PA: 5, ... }
  cupDivSizes: {},
  cupUps: {},
  cupDowns: {},
  cupToCCs: {},
  confedMaxEntrants: 16,
  confedDirect: 12, // top-ranked members go straight into their championship; the rest qualify
  confedQual: {}, // per confederation: { size, direct, format: 'groups' | 'playoff' }
  dynamicRatings: true, // results move ratings during the season
  formSpeed: 1,
  worldCupSize: 16,
  olympicsSize: 8,
  // Qualification slots (host gets an extra automatic slot; leftovers go to best-ranked wildcards)
  worldCupSlots: { PA: 5, EU: 4, AO: 4, AF: 1 },
  olympicSlots: { PA: 2, EU: 1, AO: 2, AF: 1 }, // + host + 1 Last-Chance Qualifier place
  // Nations each confederation sends to the Last-Chance Qualifier (best not yet qualified at its championship).
  lcqWorldCup: { PA: 2, EU: 2, AO: 2, AF: 2 },
  lcqOlympic: { PA: 2, EU: 2, AO: 2, AF: 2 },
  // Ranking formula (Elo-style, like FIFA SUM / FIVB)
  rankingDivisor: 600,
  confedWeighting: true, // scale match and bonus points by confederation strength
  confedCoefManual: {}, // per confederation: a fixed coefficient instead of the automatic one
  confedBaseSpan: 100, // a weaker confederation's base sits (1 − coefficient) × this below 1,000
  noLossInKnockouts: true, // FIFA rule: KO losers in final tournaments don't lose points
  importance: {
    friendly: { group: 5, ko: 5 },
    nationsleague: { group: 15, ko: 20 },
    challenger: { group: 10, ko: 10 },
    confed: { group: 20, ko: 25 },
    worldcup: { group: 35, ko: 40 },
    olympics: { group: 40, ko: 45 },
    confedqual: { group: 10, ko: 10 },
    ccqual: { group: 8, ko: 8 },
    confedcup: { group: 8, ko: 8 },
    lcq: { group: 25, ko: 30 },
    // youth rankings (separate tables per age group)
    u18conf: { group: 20, ko: 25 },
    u15conf: { group: 20, ko: 25 },
    u18wc: { group: 35, ko: 40 },
    u15wc: { group: 35, ko: 40 },
    u18confqual: { group: 10, ko: 10 },
    u15confqual: { group: 10, ko: 10 },
  },
  // Bonus points by final placement (index 0 = champion)
  bonus: {
    olympics: [70, 50, 40, 25, 10, 10, 10, 10],
    worldcup: [60, 45, 35, 25, 15, 15, 15, 15, 5, 5, 5, 5, 5, 5, 5, 5],
    confed: [30, 20, 15, 10, 5, 5, 5, 5],
    nationsleague: [25, 18, 12, 8],
    challenger: [10, 5],
    friendly: [],
    confedqual: [],
    ccqual: [],
    confedcup: [],
    lcq: [],
    u18conf: [30, 20, 15, 10, 5, 5, 5, 5],
    u15conf: [30, 20, 15, 10, 5, 5, 5, 5],
    u18wc: [60, 45, 35, 25, 15, 15, 15, 15, 5, 5, 5, 5, 5, 5, 5, 5],
    u15wc: [60, 45, 35, 25, 15, 15, 15, 15, 5, 5, 5, 5],
    u18confqual: [],
    u15confqual: [],
  },
  // Youth (U18, U15)
  youthFeed: 'normal', // how much U18 strength lifts the senior ceiling three years on: off | light | normal | strong
  askYouthHosts: false, // false: youth hosts are drawn at random
  youthConfSize: 12,
  youthConfDirect: 8, // automatic places at a youth confederation championship (host included); the rest qualify that spring
  youthQualFormat: 'groups', // groups | playoffs
  youthWCSize: { U18: 16, U15: 12 },
  youthSlots: { U18: { PA: 4, EU: 4, AO: 4, AF: 2 }, U15: { PA: 3, EU: 3, AO: 3, AF: 1 } },
  managed: [], // nations whose games stop bulk-sims for manual entry
  pauseOnManaged: true,
  yearlyDevelopment: true,
};

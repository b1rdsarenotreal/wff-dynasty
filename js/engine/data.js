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
  confedMaxEntrants: 16,
  worldCupSize: 16,
  olympicsSize: 8,
  // Qualification slots (host gets an extra automatic slot; leftovers go to best-ranked wildcards)
  worldCupSlots: { PA: 5, EU: 4, AO: 4, AF: 1 },
  olympicSlots: { PA: 2, EU: 2, AO: 2, AF: 1 },
  // Ranking formula (Elo-style, like FIFA SUM / FIVB)
  rankingDivisor: 600,
  noLossInKnockouts: true, // FIFA rule: KO losers in final tournaments don't lose points
  importance: {
    friendly: { group: 5, ko: 5 },
    nationsleague: { group: 15, ko: 20 },
    challenger: { group: 10, ko: 10 },
    confed: { group: 20, ko: 25 },
    worldcup: { group: 35, ko: 40 },
    olympics: { group: 40, ko: 45 },
  },
  // Bonus points by final placement (index 0 = champion)
  bonus: {
    olympics: [70, 50, 40, 25, 10, 10, 10, 10],
    worldcup: [60, 45, 35, 25, 15, 15, 15, 15, 5, 5, 5, 5, 5, 5, 5, 5],
    confed: [30, 20, 15, 10, 5, 5, 5, 5],
    nationsleague: [25, 18, 12, 8],
    challenger: [10, 5],
    friendly: [],
  },
  managed: [], // nations whose games stop bulk-sims for manual entry
  pauseOnManaged: true,
  yearlyDevelopment: true,
};

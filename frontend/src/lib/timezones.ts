/** Old IANA names that browsers still list next to their modern replacements. */
const LEGACY: Record<string, string> = {
  "Asia/Calcutta": "Asia/Kolkata",
  "Asia/Katmandu": "Asia/Kathmandu",
  "Asia/Rangoon": "Asia/Yangon",
  "Asia/Saigon": "Asia/Ho_Chi_Minh",
  "Europe/Kiev": "Europe/Kyiv",
  "America/Buenos_Aires": "America/Argentina/Buenos_Aires",
  "America/Godthab": "America/Nuuk",
  "America/Indianapolis": "America/Indiana/Indianapolis",
  "America/Louisville": "America/Kentucky/Louisville",
  "Atlantic/Faeroe": "Atlantic/Faroe",
  "Pacific/Ponape": "Pacific/Pohnpei",
  "Pacific/Truk": "Pacific/Chuuk",
};

/** Time zones for a picker: legacy aliases replaced, duplicates removed, sorted. */
export function modernTimeZones(zones: readonly string[]): string[] {
  return [...new Set(zones.map((z) => LEGACY[z] ?? z))].sort();
}

/** Shows the modern name for a saved legacy value, so the picker selects it. */
export const modernTimeZone = (zone: string): string => LEGACY[zone] ?? zone;

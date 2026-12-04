const CODES = 'NG GH KE ZA EG MA TZ UG RW ET SN CI CM DZ TN ZM ZW BW NA MU US CA MX BR AR CL CO PE GB IE FR DE ES PT IT NL BE CH AT SE NO DK FI PL CZ GR TR RO HU UA RU AE SA QA KW BH OM IL IN PK BD LK NP CN JP KR SG MY TH VN PH ID HK TW AU NZ'.split(' ');
let names: Intl.DisplayNames | null = null;
try { names = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* old browser */ }
export const COUNTRIES = CODES.map((code) => ({ code, name: names?.of(code) ?? code })).sort((a, b) => a.name.localeCompare(b.name));
export const countryName = (code: string) => names?.of(code) ?? code;

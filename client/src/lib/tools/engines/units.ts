/**
 * Unit conversion. Each quantity has a base unit and a factor per unit
 * (value in base = value × factor); temperature, which has offsets, is
 * handled separately. Factors are exact definitions where one exists
 * (1 inch = 2.54 cm, 1 lb = 0.45359237 kg, 1 US gal = 3.785411784 L).
 */

export interface Unit {
  id: string;
  name: string;
  symbol: string;
  /** Multiply by this to get the base unit. */
  factor: number;
  /** Shown as a group heading in the unit list. */
  group?: string;
}

export interface Quantity {
  id: string;
  name: string;
  units: Unit[];
  /** Units shown first in the "all conversions" table. */
  common: string[];
}

const u = (id: string, name: string, symbol: string, factor: number, group?: string): Unit => ({ id, name, symbol, factor, group });

export const QUANTITIES: Quantity[] = [
  {
    id: "length",
    name: "Length",
    common: ["mm", "cm", "m", "km", "in", "ft", "yd", "mi"],
    units: [
      u("nm", "Nanometre", "nm", 1e-9, "Metric"),
      u("um", "Micrometre", "µm", 1e-6, "Metric"),
      u("mm", "Millimetre", "mm", 0.001, "Metric"),
      u("cm", "Centimetre", "cm", 0.01, "Metric"),
      u("m", "Metre", "m", 1, "Metric"),
      u("km", "Kilometre", "km", 1000, "Metric"),
      u("in", "Inch", "in", 0.0254, "Imperial / US"),
      u("ft", "Foot", "ft", 0.3048, "Imperial / US"),
      u("yd", "Yard", "yd", 0.9144, "Imperial / US"),
      u("mi", "Mile", "mi", 1609.344, "Imperial / US"),
      u("nmi", "Nautical mile", "nmi", 1852, "Other"),
      u("ly", "Light year", "ly", 9.4607304725808e15, "Other"),
    ],
  },
  {
    id: "weight",
    name: "Weight",
    common: ["mg", "g", "kg", "t", "oz", "lb", "st"],
    units: [
      u("mg", "Milligram", "mg", 1e-6, "Metric"),
      u("g", "Gram", "g", 0.001, "Metric"),
      u("kg", "Kilogram", "kg", 1, "Metric"),
      u("quintal", "Quintal", "q", 100, "Metric"),
      u("t", "Tonne", "t", 1000, "Metric"),
      u("oz", "Ounce", "oz", 0.028349523125, "Imperial / US"),
      u("lb", "Pound", "lb", 0.45359237, "Imperial / US"),
      u("st", "Stone", "st", 6.35029318, "Imperial / US"),
      u("ton-us", "Short ton (US)", "ton", 907.18474, "Imperial / US"),
      u("ton-uk", "Long ton (UK)", "ton", 1016.0469088, "Imperial / US"),
      u("ct", "Carat", "ct", 0.0002, "Other"),
      u("tola", "Tola", "tola", 0.0116638038, "Other"),
    ],
  },
  {
    id: "temperature",
    name: "Temperature",
    common: ["c", "f", "k"],
    units: [u("c", "Celsius", "°C", 1), u("f", "Fahrenheit", "°F", 1), u("k", "Kelvin", "K", 1), u("r", "Rankine", "°R", 1)],
  },
  {
    id: "speed",
    name: "Speed",
    common: ["mps", "kmh", "mph", "kn", "fps"],
    units: [
      u("mps", "Metres per second", "m/s", 1),
      u("kmh", "Kilometres per hour", "km/h", 1000 / 3600),
      u("mph", "Miles per hour", "mph", 0.44704),
      u("kn", "Knot", "kn", 1852 / 3600),
      u("fps", "Feet per second", "ft/s", 0.3048),
      u("mach", "Mach (sea level, 15 °C)", "Ma", 340.29),
      u("c", "Speed of light", "c", 299_792_458),
    ],
  },
  {
    id: "area",
    name: "Area",
    common: ["sqm", "sqft", "sqyd", "acre", "ha", "sqkm"],
    units: [
      u("sqmm", "Square millimetre", "mm²", 1e-6, "Metric"),
      u("sqcm", "Square centimetre", "cm²", 1e-4, "Metric"),
      u("sqm", "Square metre", "m²", 1, "Metric"),
      u("ha", "Hectare", "ha", 10_000, "Metric"),
      u("sqkm", "Square kilometre", "km²", 1e6, "Metric"),
      u("sqin", "Square inch", "in²", 0.00064516, "Imperial / US"),
      u("sqft", "Square foot", "ft²", 0.09290304, "Imperial / US"),
      u("sqyd", "Square yard (gaj)", "yd²", 0.83612736, "Imperial / US"),
      u("acre", "Acre", "ac", 4046.8564224, "Imperial / US"),
      u("sqmi", "Square mile", "mi²", 2_589_988.110336, "Imperial / US"),
      u("cent", "Cent", "cent", 40.468564224, "Indian land"),
      u("guntha", "Guntha", "guntha", 101.17141056, "Indian land"),
    ],
  },
  {
    id: "volume",
    name: "Volume",
    common: ["ml", "l", "m3", "tsp", "tbsp", "cup", "floz", "gal"],
    units: [
      u("ml", "Millilitre", "mL", 0.001, "Metric"),
      u("l", "Litre", "L", 1, "Metric"),
      u("m3", "Cubic metre", "m³", 1000, "Metric"),
      u("cc", "Cubic centimetre", "cm³", 0.001, "Metric"),
      u("tsp", "Teaspoon (metric)", "tsp", 0.005, "Kitchen"),
      u("tbsp", "Tablespoon (metric)", "tbsp", 0.015, "Kitchen"),
      u("cup", "Cup (metric)", "cup", 0.25, "Kitchen"),
      u("floz", "Fluid ounce (US)", "fl oz", 0.0295735295625, "US"),
      u("cup-us", "Cup (US)", "cup", 0.2365882365, "US"),
      u("pt", "Pint (US)", "pt", 0.473176473, "US"),
      u("qt", "Quart (US)", "qt", 0.946352946, "US"),
      u("gal", "Gallon (US)", "gal", 3.785411784, "US"),
      u("floz-uk", "Fluid ounce (UK)", "fl oz", 0.0284130625, "UK"),
      u("pt-uk", "Pint (UK)", "pt", 0.56826125, "UK"),
      u("gal-uk", "Gallon (UK)", "gal", 4.54609, "UK"),
      u("cuft", "Cubic foot", "ft³", 28.316846592, "Other"),
      u("bbl", "Barrel (oil)", "bbl", 158.987294928, "Other"),
    ],
  },
  {
    id: "data",
    name: "Data size",
    common: ["b", "kb", "mb", "gb", "tb", "kib", "mib", "gib"],
    units: [
      u("bit", "Bit", "bit", 1 / 8, "Basic"),
      u("b", "Byte", "B", 1, "Basic"),
      u("kb", "Kilobyte", "kB", 1e3, "Decimal (SI)"),
      u("mb", "Megabyte", "MB", 1e6, "Decimal (SI)"),
      u("gb", "Gigabyte", "GB", 1e9, "Decimal (SI)"),
      u("tb", "Terabyte", "TB", 1e12, "Decimal (SI)"),
      u("pb", "Petabyte", "PB", 1e15, "Decimal (SI)"),
      u("kib", "Kibibyte", "KiB", 1024, "Binary (IEC)"),
      u("mib", "Mebibyte", "MiB", 1024 ** 2, "Binary (IEC)"),
      u("gib", "Gibibyte", "GiB", 1024 ** 3, "Binary (IEC)"),
      u("tib", "Tebibyte", "TiB", 1024 ** 4, "Binary (IEC)"),
      u("pib", "Pebibyte", "PiB", 1024 ** 5, "Binary (IEC)"),
      u("kbit", "Kilobit", "kbit", 125, "Bits"),
      u("mbit", "Megabit", "Mbit", 125_000, "Bits"),
      u("gbit", "Gigabit", "Gbit", 125_000_000, "Bits"),
    ],
  },
  {
    id: "time",
    name: "Time",
    common: ["s", "min", "h", "d", "wk", "mo", "yr"],
    units: [
      u("ms", "Millisecond", "ms", 0.001),
      u("s", "Second", "s", 1),
      u("min", "Minute", "min", 60),
      u("h", "Hour", "h", 3600),
      u("d", "Day", "d", 86_400),
      u("wk", "Week", "wk", 604_800),
      u("mo", "Month (average)", "mo", 2_629_746),
      u("yr", "Year (365.2425 days)", "yr", 31_556_952),
    ],
  },
  {
    id: "pressure",
    name: "Pressure",
    common: ["pa", "kpa", "bar", "psi", "atm", "mmhg"],
    units: [u("pa", "Pascal", "Pa", 1), u("kpa", "Kilopascal", "kPa", 1000), u("bar", "Bar", "bar", 100_000), u("psi", "Pound per square inch", "psi", 6894.757293168), u("atm", "Atmosphere", "atm", 101_325), u("mmhg", "Millimetre of mercury", "mmHg", 133.322387415)],
  },
  {
    id: "energy",
    name: "Energy",
    common: ["j", "kj", "cal", "kcal", "wh", "kwh"],
    units: [u("j", "Joule", "J", 1), u("kj", "Kilojoule", "kJ", 1000), u("cal", "Calorie", "cal", 4.184), u("kcal", "Kilocalorie (food Calorie)", "kcal", 4184), u("wh", "Watt-hour", "Wh", 3600), u("kwh", "Kilowatt-hour (unit of electricity)", "kWh", 3_600_000), u("btu", "BTU", "BTU", 1055.05585262), u("ev", "Electronvolt", "eV", 1.602176634e-19)],
  },
];

export const quantity = (id: string) => QUANTITIES.find((q) => q.id === id) ?? QUANTITIES[0];

function toKelvin(v: number, unit: string): number {
  switch (unit) {
    case "c":
      return v + 273.15;
    case "f":
      return ((v - 32) * 5) / 9 + 273.15;
    case "r":
      return (v * 5) / 9;
    default:
      return v;
  }
}

function fromKelvin(k: number, unit: string): number {
  switch (unit) {
    case "c":
      return k - 273.15;
    case "f":
      return ((k - 273.15) * 9) / 5 + 32;
    case "r":
      return (k * 9) / 5;
    default:
      return k;
  }
}

/** Converts `value` between two units of the same quantity. */
export function convert(value: number, q: Quantity, from: string, to: string): number {
  if (q.id === "temperature") return fromKelvin(toKelvin(value, from), to);
  const a = q.units.find((x) => x.id === from);
  const b = q.units.find((x) => x.id === to);
  if (!a || !b) return NaN;
  return (value * a.factor) / b.factor;
}

/** The formula as people write it, for the "how" line. */
export function conversionRule(q: Quantity, from: string, to: string): string {
  const a = q.units.find((x) => x.id === from)!;
  const b = q.units.find((x) => x.id === to)!;
  if (q.id === "temperature") {
    const rules: Record<string, string> = {
      "c-f": "°F = °C × 9/5 + 32",
      "f-c": "°C = (°F − 32) × 5/9",
      "c-k": "K = °C + 273.15",
      "k-c": "°C = K − 273.15",
      "f-k": "K = (°F − 32) × 5/9 + 273.15",
      "k-f": "°F = (K − 273.15) × 9/5 + 32",
      "c-r": "°R = (°C + 273.15) × 9/5",
      "r-c": "°C = °R × 5/9 − 273.15",
      "f-r": "°R = °F + 459.67",
      "r-f": "°F = °R − 459.67",
      "k-r": "°R = K × 9/5",
      "r-k": "K = °R × 5/9",
    };
    return rules[`${from}-${to}`] ?? "Same unit";
  }
  const f = a.factor / b.factor;
  return `1 ${a.symbol} = ${Number.parseFloat(f.toPrecision(10))} ${b.symbol}`;
}

/** CSS: px ⇄ rem / em for a root (or parent) font size. */
export const pxToRem = (px: number, root = 16) => px / root;
export const remToPx = (rem: number, root = 16) => rem * root;

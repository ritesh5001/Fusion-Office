/**
 * Mock data: rows of realistic fake people, companies, addresses, numbers and
 * IDs, with Indian and international sets. Seeded, so the same seed gives
 * the same data. Nothing here is a real person; checksums (Luhn, GSTIN) are
 * valid only so forms accept them in testing.
 */

/** Small, fast seeded generator (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0 || 1;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => Math.floor(next() * (max - min + 1)) + min,
    pick: <T,>(list: readonly T[]) => list[Math.floor(next() * list.length)],
    bool: (p = 0.5) => next() < p,
  };
}
export type Rng = ReturnType<typeof rng>;

const IN_FIRST_M = ["Aarav", "Vivaan", "Aditya", "Arjun", "Sai", "Reyansh", "Krishna", "Ishaan", "Rohan", "Kabir", "Vihaan", "Ayaan", "Rahul", "Amit", "Suresh", "Rajesh", "Vikram", "Manish", "Nikhil", "Pranav", "Harsh", "Siddharth", "Karthik", "Arnav", "Dev", "Yash", "Omkar", "Tanmay", "Abhishek", "Imran", "Farhan", "Gurpreet", "Joseph", "Anil", "Venkat"];
const IN_FIRST_F = ["Aadhya", "Ananya", "Diya", "Saanvi", "Isha", "Priya", "Kavya", "Meera", "Pooja", "Neha", "Sneha", "Riya", "Anjali", "Divya", "Lakshmi", "Shreya", "Tanvi", "Nisha", "Asha", "Swati", "Pallavi", "Aishwarya", "Fatima", "Zara", "Harleen", "Mary", "Sunita", "Deepa", "Radhika", "Bhavna", "Keerthi", "Madhuri"];
const IN_LAST = ["Sharma", "Verma", "Patel", "Shah", "Gupta", "Singh", "Kumar", "Reddy", "Nair", "Iyer", "Menon", "Rao", "Das", "Banerjee", "Chatterjee", "Mukherjee", "Joshi", "Kulkarni", "Deshpande", "Patil", "Pillai", "Khan", "Qureshi", "Sheikh", "Gill", "Sandhu", "Fernandes", "D'Souza", "Mehta", "Agarwal", "Jain", "Bose", "Naidu", "Chauhan", "Yadav", "Mishra", "Pandey", "Thakur", "Bhatt", "Kapoor"];
const INTL_FIRST = ["James", "Olivia", "Liam", "Emma", "Noah", "Ava", "Lucas", "Mia", "Ethan", "Sofia", "Mateo", "Amelia", "Leo", "Chloe", "Hiro", "Yuki", "Chen", "Mei", "Omar", "Layla", "Lars", "Freya", "Diego", "Valentina", "Kwame", "Amara", "Jonas", "Elena", "Ivan", "Nadia"];
const INTL_LAST = ["Smith", "Johnson", "Brown", "Garcia", "Miller", "Davis", "Martinez", "Wilson", "Anderson", "Taylor", "Thomas", "Moore", "Lee", "Tanaka", "Wang", "Kim", "Nguyen", "Müller", "Schmidt", "Rossi", "Dubois", "Silva", "Kowalski", "Novak", "Hansen", "Okafor", "Mensah", "Haddad", "Petrov", "O'Brien"];

interface City {
  city: string;
  state: string;
  code: string;
  pin: string;
  std: string;
}
const IN_CITIES: City[] = [
  { city: "Mumbai", state: "Maharashtra", code: "27", pin: "400", std: "22" },
  { city: "Pune", state: "Maharashtra", code: "27", pin: "411", std: "20" },
  { city: "Nagpur", state: "Maharashtra", code: "27", pin: "440", std: "712" },
  { city: "New Delhi", state: "Delhi", code: "07", pin: "110", std: "11" },
  { city: "Bengaluru", state: "Karnataka", code: "29", pin: "560", std: "80" },
  { city: "Mysuru", state: "Karnataka", code: "29", pin: "570", std: "821" },
  { city: "Chennai", state: "Tamil Nadu", code: "33", pin: "600", std: "44" },
  { city: "Coimbatore", state: "Tamil Nadu", code: "33", pin: "641", std: "422" },
  { city: "Hyderabad", state: "Telangana", code: "36", pin: "500", std: "40" },
  { city: "Kolkata", state: "West Bengal", code: "19", pin: "700", std: "33" },
  { city: "Ahmedabad", state: "Gujarat", code: "24", pin: "380", std: "79" },
  { city: "Surat", state: "Gujarat", code: "24", pin: "395", std: "261" },
  { city: "Jaipur", state: "Rajasthan", code: "08", pin: "302", std: "141" },
  { city: "Lucknow", state: "Uttar Pradesh", code: "09", pin: "226", std: "522" },
  { city: "Noida", state: "Uttar Pradesh", code: "09", pin: "201", std: "120" },
  { city: "Gurugram", state: "Haryana", code: "06", pin: "122", std: "124" },
  { city: "Chandigarh", state: "Chandigarh", code: "04", pin: "160", std: "172" },
  { city: "Kochi", state: "Kerala", code: "32", pin: "682", std: "484" },
  { city: "Thiruvananthapuram", state: "Kerala", code: "32", pin: "695", std: "471" },
  { city: "Bhopal", state: "Madhya Pradesh", code: "23", pin: "462", std: "755" },
  { city: "Indore", state: "Madhya Pradesh", code: "23", pin: "452", std: "731" },
  { city: "Patna", state: "Bihar", code: "10", pin: "800", std: "612" },
  { city: "Bhubaneswar", state: "Odisha", code: "21", pin: "751", std: "674" },
  { city: "Guwahati", state: "Assam", code: "18", pin: "781", std: "361" },
  { city: "Visakhapatnam", state: "Andhra Pradesh", code: "37", pin: "530", std: "891" },
  { city: "Panaji", state: "Goa", code: "30", pin: "403", std: "832" },
  { city: "Ludhiana", state: "Punjab", code: "03", pin: "141", std: "161" },
  { city: "Dehradun", state: "Uttarakhand", code: "05", pin: "248", std: "135" },
];
const INTL_CITIES = [
  ["London", "United Kingdom", "GB"],
  ["New York", "United States", "US"],
  ["San Francisco", "United States", "US"],
  ["Toronto", "Canada", "CA"],
  ["Sydney", "Australia", "AU"],
  ["Berlin", "Germany", "DE"],
  ["Paris", "France", "FR"],
  ["Singapore", "Singapore", "SG"],
  ["Dubai", "United Arab Emirates", "AE"],
  ["Tokyo", "Japan", "JP"],
  ["Amsterdam", "Netherlands", "NL"],
  ["Stockholm", "Sweden", "SE"],
  ["São Paulo", "Brazil", "BR"],
  ["Nairobi", "Kenya", "KE"],
  ["Auckland", "New Zealand", "NZ"],
] as const;
const STREETS_IN = ["MG Road", "Station Road", "Link Road", "Nehru Nagar", "Gandhi Chowk", "Shivaji Nagar", "Park Street", "Ring Road", "Civil Lines", "Sector 18", "Main Bazaar", "Lake View Road", "Temple Street", "Church Road", "Market Yard", "Tilak Road", "Brigade Road", "Anna Salai", "FC Road", "Banjara Hills Road 12"];
const STREETS_INTL = ["High Street", "Main Street", "Oak Avenue", "Maple Drive", "Park Lane", "Church Road", "King Street", "Elm Street", "Station Road", "River Road", "Mill Lane", "Harbour Way"];
const COMPANY_A = ["Sun", "Shree", "Nova", "Apex", "Blue", "Green", "Bharat", "Lotus", "Indus", "Vista", "Prime", "Nexa", "Orbit", "Silver", "Rapid", "Zen", "Metro", "Saffron", "Peak", "Spark"];
const COMPANY_B = ["Tech", "Traders", "Foods", "Logistics", "Textiles", "Pharma", "Solutions", "Infra", "Motors", "Systems", "Labs", "Retail", "Exports", "Digital", "Agro", "Steel", "Media", "Health", "Finance", "Works"];
const COMPANY_SUFFIX_IN = ["Pvt Ltd", "LLP", "Ltd", "& Co", "Enterprises", "Industries"];
const COMPANY_SUFFIX_INTL = ["Inc", "LLC", "Ltd", "GmbH", "Group", "Co"];
const JOBS = ["Software Engineer", "Product Manager", "Data Analyst", "Sales Executive", "Accountant", "HR Manager", "Designer", "Marketing Lead", "Operations Manager", "Customer Support", "Teacher", "Doctor", "Nurse", "Civil Engineer", "Chartered Accountant", "Lawyer", "Content Writer", "DevOps Engineer", "QA Engineer", "Business Analyst"];
const DEPARTMENTS = ["Engineering", "Sales", "Marketing", "Finance", "HR", "Operations", "Support", "Product", "Design", "Legal"];
const PRODUCTS = ["Cotton Kurta", "Steel Water Bottle", "Wireless Earbuds", "Basmati Rice 5 kg", "Masala Chai 250 g", "Yoga Mat", "LED Desk Lamp", "Notebook A5", "Running Shoes", "Phone Case", "Ceramic Mug", "Backpack", "Pressure Cooker 3 L", "Smart Watch", "Silk Saree", "Ghee 1 L", "Bluetooth Speaker", "Office Chair", "Sunscreen SPF 50", "Gel Pen Pack"];
const CATEGORIES = ["Electronics", "Clothing", "Grocery", "Home", "Kitchen", "Sports", "Stationery", "Beauty", "Books", "Toys"];
const STATUSES = ["active", "pending", "inactive", "suspended"];
const ORDER_STATUS = ["placed", "paid", "shipped", "delivered", "cancelled", "returned"];
const LOREM = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat".split(" ");
const BANKS = [["HDFC", "HDFC"], ["ICIC", "ICICI"], ["SBIN", "SBI"], ["UTIB", "Axis"], ["KKBK", "Kotak"], ["PUNB", "PNB"], ["BARB", "Bank of Baroda"], ["CNRB", "Canara"]] as const;
const EMAIL_DOMAINS = ["example.com", "example.in", "example.org", "mail.example.net", "test.example"];
const COLORS = ["red", "blue", "green", "black", "white", "orange", "purple", "teal", "maroon", "navy"];

export type FieldKind =
  | "id" | "uuid" | "firstName" | "lastName" | "fullName" | "email" | "username" | "phone" | "gender" | "age" | "dob"
  | "company" | "jobTitle" | "department" | "street" | "city" | "state" | "pin" | "country" | "address" | "latitude" | "longitude"
  | "date" | "datetime" | "time" | "integer" | "decimal" | "price" | "boolean" | "status" | "orderStatus" | "product" | "category"
  | "sku" | "word" | "sentence" | "paragraph" | "url" | "ipv4" | "color" | "hexColor"
  | "pan" | "gstin" | "aadhaarMasked" | "ifsc" | "upi" | "vehicle" | "cardNumber" | "iban" | "custom";

export const FIELD_KINDS: { value: FieldKind; label: string; group: string; india?: boolean }[] = [
  { value: "id", label: "Row number", group: "IDs" },
  { value: "uuid", label: "UUID", group: "IDs" },
  { value: "sku", label: "SKU", group: "IDs" },
  { value: "firstName", label: "First name", group: "Person" },
  { value: "lastName", label: "Last name", group: "Person" },
  { value: "fullName", label: "Full name", group: "Person" },
  { value: "email", label: "Email", group: "Person" },
  { value: "username", label: "Username", group: "Person" },
  { value: "phone", label: "Phone", group: "Person" },
  { value: "gender", label: "Gender", group: "Person" },
  { value: "age", label: "Age", group: "Person" },
  { value: "dob", label: "Date of birth", group: "Person" },
  { value: "jobTitle", label: "Job title", group: "Work" },
  { value: "department", label: "Department", group: "Work" },
  { value: "company", label: "Company", group: "Work" },
  { value: "street", label: "Street", group: "Address" },
  { value: "city", label: "City", group: "Address" },
  { value: "state", label: "State", group: "Address" },
  { value: "pin", label: "PIN / postcode", group: "Address" },
  { value: "country", label: "Country", group: "Address" },
  { value: "address", label: "Full address", group: "Address" },
  { value: "latitude", label: "Latitude", group: "Address" },
  { value: "longitude", label: "Longitude", group: "Address" },
  { value: "date", label: "Date", group: "Date and time" },
  { value: "datetime", label: "Date and time (ISO)", group: "Date and time" },
  { value: "time", label: "Time", group: "Date and time" },
  { value: "integer", label: "Whole number", group: "Numbers" },
  { value: "decimal", label: "Decimal", group: "Numbers" },
  { value: "price", label: "Price", group: "Numbers" },
  { value: "boolean", label: "True / false", group: "Numbers" },
  { value: "status", label: "Account status", group: "Commerce" },
  { value: "orderStatus", label: "Order status", group: "Commerce" },
  { value: "product", label: "Product", group: "Commerce" },
  { value: "category", label: "Category", group: "Commerce" },
  { value: "word", label: "Word", group: "Text" },
  { value: "sentence", label: "Sentence", group: "Text" },
  { value: "paragraph", label: "Paragraph", group: "Text" },
  { value: "url", label: "URL", group: "Internet" },
  { value: "ipv4", label: "IPv4 address", group: "Internet" },
  { value: "color", label: "Colour name", group: "Internet" },
  { value: "hexColor", label: "Hex colour", group: "Internet" },
  { value: "pan", label: "PAN (test format)", group: "India", india: true },
  { value: "gstin", label: "GSTIN (test, valid checksum)", group: "India", india: true },
  { value: "aadhaarMasked", label: "Aadhaar (masked)", group: "India", india: true },
  { value: "ifsc", label: "IFSC", group: "India", india: true },
  { value: "upi", label: "UPI ID", group: "India", india: true },
  { value: "vehicle", label: "Vehicle number", group: "India", india: true },
  { value: "cardNumber", label: "Card number (test, Luhn-valid)", group: "Finance" },
  { value: "iban", label: "IBAN (test format)", group: "Finance" },
  { value: "custom", label: "Pick from a list", group: "Custom" },
];

export interface FieldDef {
  name: string;
  kind: FieldKind;
  /** For integer/decimal/price/age: "min-max". For custom: comma-separated values. */
  arg: string;
  /** Share of empty values, 0–100. */
  blanks: number;
}

export type Locale = "in" | "intl";

const luhnDigit = (digits: string) => {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 0) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return (10 - (sum % 10)) % 10;
};

const GST_CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export function gstinCheck(first14: string): string {
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = GST_CHARS.indexOf(first14[i]);
    const p = v * (i % 2 ? 2 : 1);
    sum += Math.floor(p / 36) + (p % 36);
  }
  return GST_CHARS[(36 - (sum % 36)) % 36];
}

const letters = (r: Rng, n: number) => Array.from({ length: n }, () => String.fromCharCode(65 + r.int(0, 25))).join("");
const digits = (r: Rng, n: number) => Array.from({ length: n }, () => r.int(0, 9)).join("");
const range = (arg: string, lo: number, hi: number): [number, number] => {
  const m = arg.match(/^\s*(-?\d+(?:\.\d+)?)\s*(?:-|to|–)\s*(-?\d+(?:\.\d+)?)\s*$/);
  return m ? [Number(m[1]), Number(m[2])] : [lo, hi];
};
const pad = (n: number) => String(n).padStart(2, "0");
const isoDate = (t: number) => {
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};
const slug = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ']/g, "").toLowerCase().replace(/[^a-z0-9]+/g, ".");

/** Fixed reference date so seeded data doesn't change from day to day. */
const BASE = Date.UTC(2026, 0, 1);

export function generateRows(fields: FieldDef[], count: number, o: { locale: Locale; seed: number }): Record<string, string | number | boolean | null>[] {
  const r = rng(o.seed);
  const india = o.locale === "in";
  const rows: Record<string, string | number | boolean | null>[] = [];
  for (let i = 0; i < count; i++) {
    // One person per row, so name, email and gender agree with each other.
    const female = r.bool();
    const first = india ? r.pick(female ? IN_FIRST_F : IN_FIRST_M) : r.pick(INTL_FIRST);
    const last = india ? r.pick(IN_LAST) : r.pick(INTL_LAST);
    const inCity = r.pick(IN_CITIES);
    const intlCity = r.pick(INTL_CITIES);
    const companyName = `${r.pick(COMPANY_A)} ${r.pick(COMPANY_B)} ${r.pick(india ? COMPANY_SUFFIX_IN : COMPANY_SUFFIX_INTL)}`;
    const row: Record<string, string | number | boolean | null> = {};
    for (const f of fields) {
      if (f.kind !== "id" && f.blanks > 0 && r.next() * 100 < f.blanks) {
        row[f.name] = null;
        continue;
      }
      row[f.name] = value(f, i);
    }
    rows.push(row);

    function value(f: FieldDef, idx: number): string | number | boolean {
      switch (f.kind) {
        case "id":
          return idx + 1;
        case "uuid": {
          const h = Array.from({ length: 32 }, () => r.int(0, 15).toString(16));
          h[12] = "4";
          h[16] = ((r.int(0, 15) & 3) | 8).toString(16);
          const s = h.join("");
          return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
        }
        case "sku":
          return `${letters(r, 3)}-${digits(r, 5)}`;
        case "firstName":
          return first;
        case "lastName":
          return last;
        case "fullName":
          return `${first} ${last}`;
        case "email":
          return `${slug(first)}.${slug(last)}${r.bool(0.4) ? r.int(1, 99) : ""}@${r.pick(EMAIL_DOMAINS)}`;
        case "username":
          return `${slug(first).slice(0, 8)}${r.pick(["_", ".", ""])}${slug(last).slice(0, 4)}${r.int(1, 999)}`;
        case "phone":
          return india ? `+91 ${r.pick(["6", "7", "8", "9"])}${digits(r, 4)} ${digits(r, 5)}` : `+1 555 ${digits(r, 3)} ${digits(r, 4)}`;
        case "gender":
          return india || r.bool(0.96) ? (female ? "Female" : "Male") : "Non-binary";
        case "age": {
          const [a, b] = range(f.arg, 18, 70);
          return r.int(a, b);
        }
        case "dob":
          return isoDate(BASE - r.int(18 * 365, 70 * 365) * 86400000);
        case "company":
          return companyName;
        case "jobTitle":
          return r.pick(JOBS);
        case "department":
          return r.pick(DEPARTMENTS);
        case "street":
          return india ? `${r.int(1, 250)}, ${r.pick(STREETS_IN)}` : `${r.int(1, 999)} ${r.pick(STREETS_INTL)}`;
        case "city":
          return india ? inCity.city : intlCity[0];
        case "state":
          return india ? inCity.state : intlCity[1];
        case "pin":
          return india ? `${inCity.pin}${digits(r, 3)}` : `${letters(r, 2)}${r.int(1, 9)} ${r.int(1, 9)}${letters(r, 2)}`;
        case "country":
          return india ? "India" : intlCity[1];
        case "address":
          return india ? `${r.int(1, 250)}, ${r.pick(STREETS_IN)}, ${inCity.city}, ${inCity.state} ${inCity.pin}${digits(r, 3)}` : `${r.int(1, 999)} ${r.pick(STREETS_INTL)}, ${intlCity[0]}, ${intlCity[1]}`;
        case "latitude":
          return Number((india ? 8 + r.next() * 26 : -45 + r.next() * 105).toFixed(5));
        case "longitude":
          return Number((india ? 68 + r.next() * 29 : -120 + r.next() * 290).toFixed(5));
        case "date":
          return isoDate(BASE - r.int(0, 730) * 86400000);
        case "datetime":
          return new Date(BASE - r.int(0, 730 * 86400) * 1000).toISOString().replace(".000", "");
        case "time":
          return `${pad(r.int(0, 23))}:${pad(r.int(0, 59))}`;
        case "integer": {
          const [a, b] = range(f.arg, 1, 1000);
          return r.int(a, b);
        }
        case "decimal": {
          const [a, b] = range(f.arg, 0, 100);
          return Number((a + r.next() * (b - a)).toFixed(2));
        }
        case "price": {
          const [a, b] = range(f.arg, 99, 9999);
          const v = a + r.next() * (b - a);
          return india ? Math.round(v / 10) * 10 - 1 : Number(v.toFixed(2));
        }
        case "boolean":
          return r.bool();
        case "status":
          return r.pick(STATUSES);
        case "orderStatus":
          return r.pick(ORDER_STATUS);
        case "product":
          return r.pick(PRODUCTS);
        case "category":
          return r.pick(CATEGORIES);
        case "word":
          return r.pick(LOREM);
        case "sentence": {
          const w = Array.from({ length: r.int(6, 12) }, () => r.pick(LOREM)).join(" ");
          return `${w[0].toUpperCase()}${w.slice(1)}.`;
        }
        case "paragraph":
          return Array.from({ length: r.int(3, 5) }, () => {
            const w = Array.from({ length: r.int(6, 12) }, () => r.pick(LOREM)).join(" ");
            return `${w[0].toUpperCase()}${w.slice(1)}.`;
          }).join(" ");
        case "url":
          return `https://${slug(companyName.split(" ")[0])}${slug(companyName.split(" ")[1])}.example.com/${r.pick(["about", "products", "blog", "contact", "pricing"])}`;
        case "ipv4":
          return `${r.pick([10, 172, 192])}.${r.int(0, 255)}.${r.int(0, 255)}.${r.int(1, 254)}`;
        case "color":
          return r.pick(COLORS);
        case "hexColor":
          return `#${r.int(0, 0xffffff).toString(16).padStart(6, "0")}`;
        case "pan":
          // Fourth letter P = individual; fifth = first letter of the surname.
          return `${letters(r, 3)}P${last[0].toUpperCase().replace(/[^A-Z]/, "X")}${digits(r, 4)}${letters(r, 1)}`;
        case "gstin": {
          const pan = `${letters(r, 3)}${r.pick(["C", "P", "F"])}${letters(r, 1)}${digits(r, 4)}${letters(r, 1)}`;
          const head = `${inCity.code}${pan}${r.int(1, 9)}Z`;
          return head + gstinCheck(head);
        }
        case "aadhaarMasked":
          return `XXXX XXXX ${digits(r, 4)}`;
        case "ifsc": {
          const b = r.pick(BANKS);
          return `${b[0]}0${digits(r, 6)}`;
        }
        case "upi":
          return `${slug(first)}${r.int(1, 99)}@${r.pick(["okhdfcbank", "oksbi", "okicici", "okaxis", "ybl", "paytm", "upi"])}`;
        case "vehicle": {
          const st = { "27": "MH", "07": "DL", "29": "KA", "33": "TN", "36": "TS", "19": "WB", "24": "GJ", "08": "RJ", "09": "UP", "06": "HR", "04": "CH", "32": "KL", "23": "MP", "10": "BR", "21": "OD", "18": "AS", "37": "AP", "30": "GA", "03": "PB", "05": "UK" }[inCity.code] ?? "MH";
          return `${st} ${pad(r.int(1, 50))} ${letters(r, 2)} ${digits(r, 4)}`;
        }
        case "cardNumber": {
          // Test-only BINs (4111… Visa test range, 5555… Mastercard test range).
          const base = `${r.pick(["411111", "555555", "400000", "510510"])}${digits(r, 9)}`;
          return `${base}${luhnDigit(base)}`.replace(/(\d{4})(?=\d)/g, "$1 ");
        }
        case "iban":
          return `GB${pad(r.int(10, 99))} TEST ${digits(r, 4)} ${digits(r, 4)} ${digits(r, 4)} ${digits(r, 2)}`;
        case "custom": {
          const list = f.arg.split(",").map((s) => s.trim()).filter(Boolean);
          return list.length ? r.pick(list) : "";
        }
      }
    }
  }
  return rows;
}

export const PRESETS: { id: string; label: string; fields: FieldDef[] }[] = [
  {
    id: "users",
    label: "Users",
    fields: [
      { name: "id", kind: "id", arg: "", blanks: 0 },
      { name: "name", kind: "fullName", arg: "", blanks: 0 },
      { name: "email", kind: "email", arg: "", blanks: 0 },
      { name: "phone", kind: "phone", arg: "", blanks: 0 },
      { name: "city", kind: "city", arg: "", blanks: 0 },
      { name: "signed_up", kind: "date", arg: "", blanks: 0 },
      { name: "status", kind: "status", arg: "", blanks: 0 },
    ],
  },
  {
    id: "customers-in",
    label: "Customers (India)",
    fields: [
      { name: "customer_id", kind: "uuid", arg: "", blanks: 0 },
      { name: "name", kind: "fullName", arg: "", blanks: 0 },
      { name: "phone", kind: "phone", arg: "", blanks: 0 },
      { name: "email", kind: "email", arg: "", blanks: 10 },
      { name: "address", kind: "street", arg: "", blanks: 0 },
      { name: "city", kind: "city", arg: "", blanks: 0 },
      { name: "state", kind: "state", arg: "", blanks: 0 },
      { name: "pin", kind: "pin", arg: "", blanks: 0 },
      { name: "gstin", kind: "gstin", arg: "", blanks: 60 },
    ],
  },
  {
    id: "orders",
    label: "Orders",
    fields: [
      { name: "order_id", kind: "id", arg: "", blanks: 0 },
      { name: "customer", kind: "fullName", arg: "", blanks: 0 },
      { name: "product", kind: "product", arg: "", blanks: 0 },
      { name: "category", kind: "category", arg: "", blanks: 0 },
      { name: "qty", kind: "integer", arg: "1-5", blanks: 0 },
      { name: "price", kind: "price", arg: "99-4999", blanks: 0 },
      { name: "status", kind: "orderStatus", arg: "", blanks: 0 },
      { name: "ordered_at", kind: "datetime", arg: "", blanks: 0 },
    ],
  },
  {
    id: "employees",
    label: "Employees",
    fields: [
      { name: "emp_id", kind: "sku", arg: "", blanks: 0 },
      { name: "first_name", kind: "firstName", arg: "", blanks: 0 },
      { name: "last_name", kind: "lastName", arg: "", blanks: 0 },
      { name: "email", kind: "email", arg: "", blanks: 0 },
      { name: "department", kind: "department", arg: "", blanks: 0 },
      { name: "title", kind: "jobTitle", arg: "", blanks: 0 },
      { name: "salary", kind: "integer", arg: "300000-3500000", blanks: 0 },
      { name: "joined", kind: "date", arg: "", blanks: 0 },
      { name: "remote", kind: "boolean", arg: "", blanks: 0 },
    ],
  },
  {
    id: "products",
    label: "Products",
    fields: [
      { name: "sku", kind: "sku", arg: "", blanks: 0 },
      { name: "name", kind: "product", arg: "", blanks: 0 },
      { name: "category", kind: "category", arg: "", blanks: 0 },
      { name: "price", kind: "price", arg: "49-9999", blanks: 0 },
      { name: "stock", kind: "integer", arg: "0-500", blanks: 0 },
      { name: "color", kind: "color", arg: "", blanks: 30 },
      { name: "description", kind: "sentence", arg: "", blanks: 0 },
    ],
  },
];

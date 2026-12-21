// FAQs and limits for the utilities and calculators (SEO phase F, docs/SEO_PLAN.md).
import type { ToolExtra } from "./types";

const STEADY = "Assumes the same rate every year; real returns and prices go up and down.";
const PRE_TAX = "Before tax, fees and charges, which reduce what you actually keep.";
const ROUNDING = "Banks round at each step, so their figure can differ from this by a few rupees.";
const BENCHMARK = "Benchmarks vary widely by industry, country and channel; compare with your own past results.";
const MATH_SIZE = "Huge results are exact but can take a moment and a lot of screen to show.";
const STATS = "Paste plain numbers; text, currency symbols in odd places and blank cells are skipped.";
const DEVICE_CLOCK = "Uses your device's clock and time zone; if they're set wrong, so is the result.";
const TZ_RULES = "Time zone and daylight saving rules come from your browser, so keep it up to date.";
const UNITS = "Uses standard definitions; traditional Indian units such as gaj and cent can vary by region.";
const KEEP = "Results aren't saved; copy what you need before leaving the page.";
const MEMORY = "Files are read in your browser, so very large selections are limited by your device's memory.";

export const UTILITY_EXTRAS: Record<string, ToolExtra> = {
  "compound-interest": { limits: [STEADY, PRE_TAX] },
  "simple-interest": { limits: ["Most savings and loans compound; use simple interest only where the lender says so."] },
  "cagr-calculator": { limits: ["CAGR smooths the path: two investments with the same CAGR can have very different ups and downs."] },
  "inflation-calculator": { limits: [STEADY, "Your own costs, such as school fees or healthcare, can rise much faster than the average."] },
  "savings-goal": { limits: [STEADY, PRE_TAX] },
  "rule-of-72": { limits: [STEADY] },
  "roi-calculator": { limits: ["ROI ignores risk and timing; compare annualized returns for investments of different lengths."] },
  "lakh-crore-converter": { limits: ["Beyond crore, the common style is used (1,000 crore, 1 lakh crore); older names such as arab and kharab aren't shown."] },
  "rd-calculator": { limits: [ROUNDING, "TDS and penalties for breaking the RD early aren't included."] },
  "salary-calculator": { limits: ["Before tax and deductions such as PF, so it isn't your in-hand pay."] },
  "freelance-rate-calculator": { limits: ["A minimum to cover your costs and goal; the market rate for your skills may be higher."] },
  "vat-calculator": { limits: ["Single rate per calculation; for bills with several rates, work each line out separately.", "Rounding rules for tax differ by country; your invoice software may round each line."] },
  "profit-margin": { limits: ["Per-item figures; overheads such as rent and salaries need a break-even calculation."] },
  "markup-calculator": { limits: ["Per-item figures; overheads such as rent and salaries need a break-even calculation."] },
  "break-even-calculator": { limits: ["Assumes price and cost per unit stay the same at every volume."] },
  "revenue-calculator": { limits: ["Growth is projected at a steady rate; real growth rarely is.", "Revenue, not profit."] },
  "commission-calculator": { limits: ["Flat rate only; tiered or slab commission plans need each slab worked out separately."] },
  "roas-calculator": { limits: [BENCHMARK, "Uses the revenue your ad platform reports, which can count sales that would have happened anyway."] },
  "conversion-rate": { limits: [BENCHMARK, "Small numbers of visitors give unreliable rates; wait for a few hundred before comparing."] },
  "ctr-calculator": { limits: [BENCHMARK] },
  "cpm-calculator": { limits: [BENCHMARK] },
  "cpc-calculator": { limits: [BENCHMARK] },
  "discount-calculator": { limits: ["Shops sometimes apply coupons before or after tax; check the bill if the total differs."] },
  "tip-calculator": { limits: ["Tipping customs differ by country and restaurant; check whether service is already included."] },
  "split-bill": { limits: ["Splits evenly; for items ordered by one person, add them to that person's share separately."] },
  "unit-price": { limits: ["Up to three packs at a time.", "Compare like with like: check both packs are the same product and quality."] },
  "percentage-calculator": { limits: ["Answers are rounded for display; the working shows the exact figures."] },
  "percentage-change": { limits: ["A change from zero can't be expressed as a percentage."] },
  "ratio-calculator": { limits: ["Decimals are turned into whole-number ratios, so very long decimals can give large numbers."] },
  "proportion-calculator": { limits: ["Works only for direct proportion; inverse cases (more workers, less time) need the values swapped."] },
  "scientific-calculator": { limits: ["Uses double-precision numbers, so results have about 15 significant digits."] },
  "average-calculator": { limits: [STATS] },
  "weighted-average": { limits: ["One value and one weight per line."] },
  "statistics-calculator": { limits: [STATS] },
  "standard-deviation": { limits: [STATS] },
  "percentile-calculator": { limits: [STATS] },
  "prime-checker": { limits: ["Numbers with hundreds of digits can take a long time to factorise."] },
  "gcd-lcm": { limits: ["Whole numbers only."] },
  "factorial-calculator": { limits: [MATH_SIZE] },
  "exponent-calculator": { limits: [MATH_SIZE, "Fractional results are rounded to about 15 significant digits."] },
  "logarithm-calculator": { limits: ["Logs are defined for positive numbers only; the base must be positive and not 1."] },
  "modulo-calculator": { limits: ["Whole numbers only."] },
  "quadratic-solver": { limits: ["Roots are shown as decimals; irrational roots are rounded."] },
  "fraction-calculator": { limits: ["Two fractions at a time."] },
  "roman-numerals": { limits: ["1 to 3,999, the range standard Roman numerals can write."] },
  "number-to-words": { limits: ["English words only."] },
  "amount-in-words": { limits: ["English words only; check your bank's preferred style, such as \"Rupees ... Only\"."] },
  "age-calculator": { limits: ["Uses calendar dates; the time of birth isn't taken into account."] },
  "fuel-cost-calculator": { limits: ["Real mileage depends on traffic, load, AC use and speed, so actual cost varies."] },
  "electricity-cost-calculator": { limits: ["Uses one rate per unit; slab tariffs, fixed charges and taxes on your bill aren't included."] },
  "pace-calculator": { limits: ["Race predictions assume equal training for the distance; they're estimates, best for runs of similar length."] },
  "date-difference": { limits: ["Weekdays count Monday to Friday; for holidays, use the working days calculator."] },
  "working-days": { limits: ["Only the national holidays you tick and the ones you add are left out; state and company holidays vary."] },
  "add-days": { limits: ["Working days skip Saturday and Sunday only; add holidays separately."] },
  "week-number": { limits: ["Uses ISO weeks; US calendars that start weeks on Sunday number some weeks differently."] },
  "time-calculator": { limits: ["Daylight saving changes aren't applied; for spans across time zones, use the time zone converter."] },
  "duration-calculator": { limits: ["Lines it can't read are listed and left out of the total."] },
  "relative-time": { limits: ["Phrasing such as \"last week\" follows your browser's language rules."] },
  "iso-8601-formatter": { limits: [TZ_RULES] },
  "timezone-converter": { limits: [TZ_RULES] },
  "world-clock": { limits: [DEVICE_CLOCK, TZ_RULES] },
  timer: { limits: ["The alarm needs sound on; a phone on silent may not play it."] },
  "countdown-timer": { limits: [DEVICE_CLOCK] },
  "pomodoro-timer": { limits: ["Chimes need sound on, and some phones pause timers in the background; keep the tab open."] },
  "unit-converter": { limits: [UNITS] },
  "length-converter": { limits: ["Survey feet and other old definitions differ very slightly from the international foot used here."] },
  "weight-converter": { limits: [UNITS] },
  "temperature-converter": { limits: ["Nothing can go below absolute zero (−273.15 °C); lower values are rejected."] },
  "speed-converter": { limits: ["Mach is at sea level; the speed of sound is lower at altitude."] },
  "volume-converter": { limits: ["US and UK gallons, pints and cups differ; pick the right one for your recipe or fuel."] },
  "bytes-converter": { limits: ["Drive makers use decimal units and computers often show binary ones, so both are listed."] },
  "passphrase-generator": { limits: [KEEP, "For more strength, add words rather than symbols."] },
  "pin-generator": { limits: [KEEP] },
  "random-hex": { limits: [KEEP] },
  "random-base64": { limits: [KEEP] },
  "random-number": { limits: ["Up to 10,000 numbers at a time.", KEEP] },
  "random-color": { limits: ["Random colours aren't checked for contrast; use the contrast checker before using them for text."] },
  "random-name": { limits: ["Up to 50 names at a time.", "Made-up names can still match a real person by chance; don't use them to impersonate anyone."] },
  "random-picker": { limits: ["Each press gives a new result; record the one you use as proof of the draw."] },
  "dice-roller": { limits: ["Up to 100 dice per roll, from d2 to d1000."] },
  "qr-scanner": { limits: ["Damaged, blurred or very small codes may not read; try a closer, sharper photo.", "The camera needs permission and works on HTTPS pages such as this one."] },
  "hex-viewer": {
    faq: [
      ["How do I see the bytes inside a file?", "Open it here: each byte is shown in hex next to its text form, and you can search or jump to any offset."],
      ["Is my file uploaded?", "No. It's read in your browser, so you can inspect private files safely."],
    ],
  },
  "file-inspector": {
    faq: [
      ["How do I check a file's SHA-256?", "Drop it here: SHA-256, SHA-1 and MD5 are worked out on your device. Compare them with the checksum the download page gives."],
      ["How can I tell what a file really is?", "The real type is read from its first bytes, and you're warned when it doesn't match the extension."],
    ],
    limits: [MEMORY],
  },
  "zip-create": {
    faq: [
      ["Does zipping make photos and videos smaller?", "Barely: they're already compressed, so they're stored as they are. Documents and text shrink much more."],
      ["Can I keep my folders inside the ZIP?", "Yes. Choose a folder and its structure is kept inside the ZIP."],
    ],
  },
  "file-type-detector": {
    faq: [["Can a file's extension lie?", "Yes. Anyone can rename a file. This reads its first bytes, which show the real format whatever the name says."]],
    limits: ["Formats are recognised from their first 64 KB; plain text files have no signature, so they're identified less precisely than binary formats."],
  },
  "file-size-analyzer": {
    faq: [["How do I find what's using space on my drive?", "Choose the folder: space is charted by file type, and the 50 largest files are listed."]],
    limits: ["It shows what to delete; it can't delete files itself.", MEMORY],
  },
  "duplicate-files": {
    faq: [["Does it find duplicates with different names?", "Yes. Files are compared by their contents, so copies with different names are found."]],
    limits: ["Finds exact copies only; edited or resized versions of a photo aren't matched.", "It lists duplicates; delete them yourself after checking."],
  },
  "file-compare": {
    faq: [["How do I check two files are identical?", "Drop both: if their SHA-256 matches they're identical; if not, the first differing byte is shown."]],
    limits: [MEMORY],
  },
  "folder-inspector": {
    faq: [["Are my file contents read?", "No. Only names, sizes and dates are read, and nothing is uploaded."]],
    limits: ["Needs a browser that can open folders, which phones usually can't.", MEMORY],
  },
  "decrypt-text": { faq: [["Which messages can it decrypt?", "Text encrypted with Encrypt text on this site, using the same password."]] },
  "encrypt-file": { faq: [["How does the other person open the file?", "They open Decrypt file on this site, choose the .fov file and type the password. Send the password separately, not in the same email."]] },
  "decrypt-file": {
    faq: [["Why won't my file decrypt?", "The password is wrong or the file was changed or damaged. The page tells you which, and nothing is guessed."]],
    limits: ["Only .fov files made with Encrypt file can be opened."],
  },
};

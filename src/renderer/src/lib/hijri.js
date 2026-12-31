// Hijri ↔ Gregorian conversion using the Kuwaiti (tabular Islamic) algorithm.
// The database always stores Gregorian ISO dates; these helpers let the UI
// accept and display Hijri dates while the backend stays calendar-agnostic.

export function gregorianToHijri(date) {
  const day = date.getDate()
  const month = date.getMonth() + 1
  const year = date.getFullYear()

  let jd
  if (year > 1582 || (year === 1582 && month > 10) || (year === 1582 && month === 10 && day > 14)) {
    jd =
      Math.floor((1461 * (year + 4800 + Math.floor((month - 14) / 12))) / 4) +
      Math.floor((367 * (month - 2 - 12 * Math.floor((month - 14) / 12))) / 12) -
      Math.floor((3 * Math.floor((year + 4900 + Math.floor((month - 14) / 12)) / 100)) / 4) +
      day -
      32075
  } else {
    jd =
      367 * year -
      Math.floor((7 * (year + 5001 + Math.floor((month - 9) / 7))) / 4) +
      Math.floor((275 * month) / 9) +
      day +
      1729777
  }

  let l = jd - 1948440 + 10632
  const n = Math.floor((l - 1) / 10631)
  l = l - 10631 * n + 354
  const j =
    Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
    Math.floor(l / 5670) * Math.floor((43 * l) / 15238)
  l =
    l -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29
  const hm = Math.floor((24 * l) / 709)
  const hd = l - Math.floor((709 * hm) / 24)
  const hy = 30 * n + j - 30

  return { hy, hm, hd }
}

export function hijriToGregorian(hy, hm, hd) {
  const jd =
    Math.floor((11 * hy + 3) / 30) +
    354 * hy +
    30 * hm -
    Math.floor((hm - 1) / 2) +
    hd +
    1948440 -
    385

  let l = jd + 68569
  const n = Math.floor((4 * l) / 146097)
  l = l - Math.floor((146097 * n + 3) / 4)
  const i = Math.floor((4000 * (l + 1)) / 1461001)
  l = l - Math.floor((1461 * i) / 4) + 31
  const j = Math.floor((80 * l) / 2447)
  const day = l - Math.floor((2447 * j) / 80)
  l = Math.floor(j / 11)
  const month = j + 2 - 12 * l
  const year = 100 * (n - 49) + i + l

  return new Date(year, month - 1, day)
}

// 'yyyy-MM-dd' (Gregorian) -> { hy, hm, hd }
export function isoToHijriParts(iso) {
  if (!iso) return null
  const [y, m, d] = iso.split('-').map(Number)
  return gregorianToHijri(new Date(y, m - 1, d))
}

// { hy, hm, hd } -> 'yyyy-MM-dd' (Gregorian)
export function hijriPartsToISO(hy, hm, hd) {
  const g = hijriToGregorian(hy, hm, hd)
  const mm = String(g.getMonth() + 1).padStart(2, '0')
  const dd = String(g.getDate()).padStart(2, '0')
  return `${g.getFullYear()}-${mm}-${dd}`
}

export function todayHijri() {
  return gregorianToHijri(new Date())
}

// Number of days in a given Hijri month (29 or 30) per the tabular algorithm.
export function hijriMonthLength(hy, hm) {
  const start = hijriToGregorian(hy, hm, 1)
  const nextMonth = hm === 12 ? 1 : hm + 1
  const nextYear = hm === 12 ? hy + 1 : hy
  const next = hijriToGregorian(nextYear, nextMonth, 1)
  return Math.round((next - start) / 86400000)
}

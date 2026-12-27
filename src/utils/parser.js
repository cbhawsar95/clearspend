import { categorizeMerchant } from './categorize.js'

const amountPattern = /(?:\bRs\.?|\bINR|₹)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i
const monthNumbers = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
  apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10,
  october: 10, nov: 11, november: 11, dec: 12, december: 12,
}

function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function toIsoDate(year, month, day) {
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function parseDate(text, today) {
  const yearFirst = text.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/)
  if (yearFirst) {
    return toIsoDate(Number(yearFirst[1]), Number(yearFirst[2]), Number(yearFirst[3])) ?? today
  }

  const monthName = text.match(/\b(\d{1,2})[-\s](jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:[-,\s]+(20\d{2}))?\b/i)
  if (monthName) {
    const month = monthNumbers[monthName[2].toLowerCase()]
    if (month) return toIsoDate(Number(monthName[3] ?? today.slice(0, 4)), month, Number(monthName[1])) ?? today
  }

  const slashDate = text.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}))?\b/)
  if (slashDate) {
    return toIsoDate(Number(slashDate[3] ?? today.slice(0, 4)), Number(slashDate[2]), Number(slashDate[1])) ?? today
  }

  return today
}

function parseMerchant(line, amountMatch) {
  const afterAmount = line.slice(amountMatch.index + amountMatch[0].length)
  const atMatch = afterAmount.match(/\bat\s+(.+?)(?=\s+\b(?:on|via)\b|\.|$)/i)
  if (atMatch?.[1]) return atMatch[1].trim().replace(/[;,]+$/, '') || 'Unknown merchant'

  const fallback = afterAmount.trim().slice(0, 30).replace(/^[\s:;,-]+|[\s:;,-]+$/g, '')
  return fallback || 'Unknown merchant'
}

export function parseTransactions(text, categories, now = new Date(), learnedRules = {}) {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const parsed = []
  const skipped = []
  const failed = []

  for (const rawText of String(text).split(/\r?\n/).map((line) => line.trim()).filter(Boolean)) {
    const amountMatch = amountPattern.exec(rawText)
    if (!amountMatch) {
      failed.push({ id: makeId(), rawText })
      continue
    }

    const amount = Number(amountMatch[1].replace(/,/g, ''))
    if (!Number.isFinite(amount)) {
      failed.push({ id: makeId(), rawText })
      continue
    }

    if (/\b(?:credited|received)\b/i.test(rawText)) {
      skipped.push({ id: makeId(), amount, rawText })
      continue
    }
    if (!/\b(?:debited|spent|paid|sent)\b/i.test(rawText)) {
      failed.push({ id: makeId(), rawText })
      continue
    }

    const merchant = parseMerchant(rawText, amountMatch)
    parsed.push({
      id: makeId(),
      amount,
      merchant,
      date: parseDate(rawText, today),
      categoryId: categorizeMerchant(merchant, categories, learnedRules),
      rawText,
      type: 'debit',
    })
  }

  return { parsed, skipped, failed }
}

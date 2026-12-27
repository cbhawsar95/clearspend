import { parseTransactions } from '../utils/parser.js'

export const STORAGE_KEY = 'clearspend_v1'

export const defaultCategories = [
  { id: 'rent', name: 'Rent', group: 'Needs', keywords: ['rent', 'nobroker', 'housing'], isCustom: false },
  { id: 'groceries', name: 'Groceries', group: 'Needs', keywords: ['bigbasket', 'blinkit', 'zepto', 'dmart', 'reliance fresh', 'grocery'], isCustom: false },
  { id: 'utilities', name: 'Electricity & Utilities', group: 'Needs', keywords: ['electricity', 'bescom', 'mseb', 'jio', 'airtel', 'broadband', 'gas', 'water'], isCustom: false },
  { id: 'transport', name: 'Transport', group: 'Needs', keywords: ['uber', 'ola', 'rapido', 'metro', 'irctc', 'fuel', 'petrol', 'fastag'], isCustom: false },
  { id: 'medical', name: 'Medical', group: 'Needs', keywords: ['pharmacy', 'apollo', 'medplus', 'hospital', 'clinic'], isCustom: false },
  { id: 'emi-loans', name: 'EMI & Loans', group: 'Needs', keywords: ['emi', 'loan', 'nach', 'bajaj finance'], isCustom: false },
  { id: 'food-delivery', name: 'Food Delivery', group: 'Wants', keywords: ['zomato', 'swiggy', 'blinkit delivery'], isCustom: false },
  { id: 'dining-out', name: 'Dining Out', group: 'Wants', keywords: ['restaurant', 'cafe', 'starbucks', 'dominos', 'mcdonald'], isCustom: false },
  { id: 'subscriptions', name: 'Subscriptions', group: 'Wants', keywords: ['netflix', 'spotify', 'prime', 'hotstar', 'youtube premium', 'apple.com/bill', 'google one', 'icloud'], isCustom: false },
  { id: 'shopping', name: 'Shopping', group: 'Wants', keywords: ['amazon', 'flipkart', 'myntra', 'ajio', 'meesho'], isCustom: false },
  { id: 'entertainment', name: 'Entertainment', group: 'Wants', keywords: ['bookmyshow', 'pvr', 'inox'], isCustom: false },
  { id: 'travel', name: 'Travel', group: 'Wants', keywords: ['makemytrip', 'goibibo', 'airbnb', 'indigo', 'air india'], isCustom: false },
  { id: 'savings-investments', name: 'Savings & Investments', group: 'Savings', keywords: ['sip', 'mutual fund', 'zerodha', 'groww', 'fd', 'recurring deposit', 'ppf'], isCustom: false },
]

const emptyData = () => ({
  settings: { monthlyIncome: 0, setupDone: false },
  categories: defaultCategories.map((category) => ({ ...category, keywords: [...category.keywords] })),
  transactions: [],
  learnedRules: {},
})

const sampleExpenseText = [
  'Rs.18,500 debited at NOBROKER RENT on 01-Dec',
  'Rs.10,000 debited at ZERODHA SIP on 02-Dec',
  'Rs.520 debited at ZOMATO on 02-Dec',
  'Rs.340 debited at UBER on 03-Dec',
  'Rs.2,450 debited at BIGBASKET on 04-Dec',
  'Rs.9,200 debited at BAJAJ FINANCE EMI on 05-Dec',
  'Rs.649 debited at NETFLIX on 05-Dec',
  'Rs.119 debited at SPOTIFY on 05-Dec',
  'Rs.1,840 debited at ELECTRICITY BILL on 06-Dec',
  'Rs.420 debited at STARBUCKS on 06-Dec',
  'Rs.999 debited at JIO FIBER BROADBAND on 07-Dec',
  'Rs.460 debited at SWIGGY on 08-Dec',
  'Rs.680 debited at ZOMATO on 09-Dec',
  'Rs.280 debited at OLA on 10-Dec',
  'Rs.1,180 debited at ZEPTO on 11-Dec',
  'Rs.2,890 debited at MYNTRA on 11-Dec',
  'Rs.299 debited at AMAZON PRIME on 12-Dec',
  'Rs.1,350 debited at DOMINOS on 13-Dec',
  'Rs.390 debited at ZOMATO on 14-Dec',
  'Rs.920 debited at BOOKMYSHOW on 14-Dec',
  'Rs.5,000 debited at GROWW MUTUAL FUND on 15-Dec',
  'Rs.1,800 debited at PETROL PUMP on 15-Dec',
  'Rs.640 debited at APOLLO PHARMACY on 16-Dec',
  'Rs.3,600 debited at FLIPKART on 17-Dec',
  'Rs.1,620 debited at DMART on 18-Dec',
  'Rs.890 debited at SWIGGY on 19-Dec',
  'Rs.1,750 debited at AMAZON on 20-Dec',
  'Rs.740 debited at ZOMATO on 21-Dec',
  'Rs.420 debited at UBER on 22-Dec',
  'Rs.499 debited at RAZORPAY*BLR on 23-Dec',
  'Rs.4,600 debited at INDIGO on 24-Dec',
  'Rs.350 debited at CHAI POINT INDORE on 25-Dec',
  'Rs.5,400 debited at MAKEMYTRIP on 26-Dec',
  'Rs.450 debited at ZOMATO on 26-Dec',
]

export function loadData() {
  const saved = window.localStorage.getItem(STORAGE_KEY)
  if (saved === null) {
    const initialData = emptyData()
    saveData(initialData)
    return initialData
  }

  const parsed = JSON.parse(saved)
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    !parsed.settings ||
    !Array.isArray(parsed.categories) ||
    !Array.isArray(parsed.transactions)
  ) {
    throw new Error('Saved ClearSpend data is invalid.')
  }

  const categoryIds = new Set(parsed.categories.map((category) => category.id))
  const learnedEntries = []
  if (parsed.learnedRules && typeof parsed.learnedRules === 'object' && !Array.isArray(parsed.learnedRules)) {
    for (const [merchant, categoryId] of Object.entries(parsed.learnedRules)) {
      const normalizedMerchant = merchant.toLowerCase().trim().replace(/\s+/g, ' ')
      if (normalizedMerchant && (categoryId === 'unrecognized' || categoryIds.has(categoryId))) {
        learnedEntries.push([normalizedMerchant, categoryId])
      }
    }
  }

  return {
    settings: {
      monthlyIncome: Number(parsed.settings.monthlyIncome) || 0,
      setupDone: Boolean(parsed.settings.setupDone),
    },
    categories: parsed.categories,
    transactions: parsed.transactions,
    learnedRules: Object.fromEntries(learnedEntries),
  }
}

export function loadSampleData(currentData = loadData()) {
  const result = parseTransactions(sampleExpenseText.join('\n'), defaultCategories, new Date(), {})
  if (result.parsed.length !== sampleExpenseText.length || result.failed.length || result.skipped.length) {
    throw new Error('Sample transactions could not be parsed.')
  }

  const existingRawText = new Set(currentData.transactions.map((transaction) => transaction.rawText))
  const newTransactions = result.parsed.filter((transaction) => !existingRawText.has(transaction.rawText))
  const nextData = {
    ...currentData,
    settings: { monthlyIncome: 85000, setupDone: true },
    transactions: [...currentData.transactions, ...newTransactions],
    learnedRules: currentData.learnedRules ?? {},
  }
  saveData(nextData)
  return nextData
}

export function saveData(data) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
}

export function resetData() {
  window.localStorage.removeItem(STORAGE_KEY)
  return emptyData()
}

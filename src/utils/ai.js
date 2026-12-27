function sensitiveQuestion(question) {
  return /(?:\b(?:debited|credited|paid|spent|received|sent|upi|transaction|txn|ifsc|otp|account|card|bank sms)\b|\bINR\s*\d|\bRs\.?\s*\d|\b\d{8,}\b|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|(?:\d[ -]?){13,19})/i.test(question)
}

export function sanitizeCoachQuestion(value) {
  if (typeof value !== 'string') return null
  const question = value.trim()
  if (!question || question.length > 300 || sensitiveQuestion(question)) return null

  const allowedCapitalizedWords = new Set([
    'Can', 'Where', 'What', 'How', 'When', 'Should', 'Could', 'Would', 'Will', 'Do',
    'Does', 'Is', 'Are', 'Am', 'I', 'My', 'The', 'This', 'Please', 'Tell', 'Why',
    'Which', 'Any', 'Needs', 'Wants', 'Savings', 'Shopping', 'Groceries', 'Travel',
    'Subscriptions', 'Entertainment', 'Medical', 'Transport', 'Rent', 'Food', 'Delivery',
    'Dining', 'Loan', 'Loans', 'Investments', 'EMI',
  ])
  const capitalizedWords = question.match(/\b[A-Z][a-z]{2,}\b/g) ?? []
  if (capitalizedWords.some((word) => !allowedCapitalizedWords.has(word))) return null
  return question
}

export async function requestAi(action, payload) {
  const controller = new AbortController()
  const timeout = window.setTimeout(() => controller.abort(), 25_000)
  try {
    const response = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ action, payload }),
    })
    const result = await response.json()
    if (!result || typeof result !== 'object') {
      throw new Error('The AI service returned an unreadable response.')
    }
    if (!response.ok && result.fallback !== true) {
      throw new Error('The AI service is unavailable.')
    }
    return result
  } finally {
    window.clearTimeout(timeout)
  }
}

export function buildCoachPayload(data, month, userQuestion) {
  const [year, monthNumber] = month.split('-').map(Number)
  const now = new Date()
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const daysInMonth = new Date(year, monthNumber, 0).getDate()
  const daysElapsed = month === currentMonth ? now.getDate() : daysInMonth
  const transactions = data.transactions.filter((transaction) => transaction.date.startsWith(month))
  const spentInGroup = (group) => {
    const categoryIds = new Set(data.categories.filter((category) => category.group === group).map((category) => category.id))
    return transactions.reduce(
      (total, transaction) => total + (categoryIds.has(transaction.categoryId) ? transaction.amount : 0),
      0,
    )
  }

  const topWantsCategories = data.categories
    .filter((category) => category.group === 'Wants')
    .map((category) => {
      const categoryTransactions = transactions.filter((transaction) => transaction.categoryId === category.id)
      return {
        name: category.name,
        spent: categoryTransactions.reduce((total, transaction) => total + transaction.amount, 0),
        count: categoryTransactions.length,
      }
    })
    .filter((category) => category.spent > 0)
    .sort((a, b) => b.spent - a.spent)
    .slice(0, 3)
    .map(({ spent, count }, index) => ({
      name: `Wants category ${index + 1}`,
      spent,
      count,
    }))

  const merchantTotals = new Map()
  transactions.forEach((transaction) => {
    const key = transaction.merchant.trim().toLowerCase() || 'unknown'
    const merchant = merchantTotals.get(key) ?? { count: 0, total: 0 }
    merchant.count += 1
    merchant.total += transaction.amount
    merchantTotals.set(key, merchant)
  })
  const topFrequentMerchants = Array.from(merchantTotals.values())
    .sort((a, b) => b.count - a.count || b.total - a.total)
    .slice(0, 3)
    .map(({ count, total }, index) => ({ name: `Merchant ${index + 1}`, count, total }))

  return {
    monthlyIncome: data.settings.monthlyIncome,
    daysElapsed,
    daysInMonth,
    needs: { spent: spentInGroup('Needs'), target: data.settings.monthlyIncome * 0.5 },
    wants: { spent: spentInGroup('Wants'), target: data.settings.monthlyIncome * 0.3 },
    savings: { spent: spentInGroup('Savings'), target: data.settings.monthlyIncome * 0.2 },
    topWantsCategories,
    topFrequentMerchants,
    ...(userQuestion ? { userQuestion } : {}),
  }
}

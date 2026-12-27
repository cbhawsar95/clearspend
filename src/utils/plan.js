import { formatCurrency } from './format.js'

export function getGroupSpend(transactions, categories, group) {
  const categoryIds = new Set(
    categories.filter((category) => category.group === group).map((category) => category.id),
  )
  return transactions.reduce(
    (total, transaction) => total + (categoryIds.has(transaction.categoryId) ? transaction.amount : 0),
    0,
  )
}

export function answerCoachQuestion(question, data, month) {
  const transactions = data.transactions.filter((transaction) => transaction.date.startsWith(month))
  const totalSpent = transactions.reduce((total, transaction) => total + transaction.amount, 0)
  const available = Math.max(data.settings.monthlyIncome - totalSpent, 0)

  if (/afford|purchase|buy/i.test(question)) {
    const amountMatch = question.match(/(?:₹|rs\.?\s*)?([\d,]+(?:\.\d{1,2})?)/i)
    const amount = amountMatch ? Number(amountMatch[1].replace(/,/g, '')) : null
    if (amount !== null && Number.isFinite(amount)) {
      const afterPurchase = available - amount
      return afterPurchase >= 0
        ? `Based on your tracked expenses, you have ${formatCurrency(available)} left this month. A ${formatCurrency(amount)} purchase would leave about ${formatCurrency(afterPurchase)}; check upcoming bills before deciding.`
        : `A ${formatCurrency(amount)} purchase is above the ${formatCurrency(available)} currently left based on your entries and could push you over budget.`
    }
  }

  if (/overspend|over budget|spending most/i.test(question)) {
    const groups = ['Needs', 'Wants', 'Savings'].map((group) => {
      const target = data.settings.monthlyIncome * (
        group === 'Needs' ? 0.5 : group === 'Wants' ? 0.3 : 0.2
      )
      const spent = getGroupSpend(transactions, data.categories, group)
      return { group, target, spent, over: spent - target }
    }).sort((a, b) => b.over - a.over)

    if (groups[0].over > 0) {
      return `${groups[0].group} is furthest over its target by ${formatCurrency(groups[0].over)} this month.`
    }
    return `No budget group is over its 50/30/20 target. Wants is at ${formatCurrency(groups.find((group) => group.group === 'Wants').spent)} so far this month.`
  }

  return `You have ${formatCurrency(available)} left based on this month's tracked expenses. Your 50/30/20 plan is a useful guide for what to prioritize next.`
}

export function generatePlanTips(transactions, categories, monthlyIncome, month) {
  const monthTransactions = transactions.filter((transaction) => transaction.date.startsWith(month))
  const wants = categories
    .filter((category) => category.group === 'Wants')
    .map((category) => ({
      category,
      amount: monthTransactions
        .filter((transaction) => transaction.categoryId === category.id)
        .reduce((total, transaction) => total + transaction.amount, 0),
    }))
    .filter((entry) => entry.amount > 0)
    .sort((a, b) => b.amount - a.amount)

  let firstTip
  if (wants.length) {
    const { category, amount } = wants[0]
    const roundedTarget = Math.round(amount * 0.6 / 100) * 100
    const target = roundedTarget > 0 && roundedTarget < amount
      ? roundedTarget
      : Math.round(amount * 0.6 * 100) / 100
    const freed = Math.max(amount - target, 0)
    firstTip = `${category.name} is ${formatCurrency(amount)} this month. Cutting it to ${formatCurrency(target)} frees ${formatCurrency(freed)} for savings.`
  } else {
    firstTip = `No Wants spending is recorded this month. Keep ${formatCurrency(monthlyIncome * 0.3)} within your flexible-spending budget.`
  }

  const merchants = Array.from(
    monthTransactions.reduce((totals, transaction) => {
      const name = transaction.merchant.trim() || 'Unknown merchant'
      const key = name.toLowerCase()
      const merchant = totals.get(key) ?? { name, count: 0, total: 0 }
      merchant.count += 1
      merchant.total += transaction.amount
      totals.set(key, merchant)
      return totals
    }, new Map()).values(),
  ).sort((a, b) => b.count - a.count || b.total - a.total || a.name.localeCompare(b.name))

  let secondTip
  if (merchants.length && merchants[0].count > 1) {
    const { name, count, total } = merchants[0]
    const limit = Math.max(1, Math.floor(count / 2))
    const ordersToSkip = count - limit
    const average = total / count
    const estimatedSaving = average >= 100
      ? Math.round(average * ordersToSkip / 100) * 100
      : Math.round(average * ordersToSkip * 100) / 100
    secondTip = `You ordered from ${name} ${count} times. Set a limit of ${limit} ${limit === 1 ? 'order' : 'orders'} and save about ${formatCurrency(estimatedSaving)}.`
  } else if (merchants.length) {
    const { name, total } = merchants[0]
    secondTip = `You have one recorded transaction from ${name} at ${formatCurrency(total)}. Track it again before setting a useful repeat limit.`
  } else {
    secondTip = `Keep unplanned purchases below ${formatCurrency(monthlyIncome * 0.05)} this month and review each one before adding it.`
  }

  const savingsTarget = monthlyIncome * 0.2
  const savings = getGroupSpend(monthTransactions, categories, 'Savings')
  let thirdTip
  if (savings < savingsTarget) {
    const gap = savingsTarget - savings
    thirdTip = `Savings are ${formatCurrency(gap)} below your 20% target. Add ${formatCurrency(gap)} more to savings this month.`
  } else {
    const totalSpent = monthTransactions.reduce((total, transaction) => total + transaction.amount, 0)
    const leftover = Math.max(monthlyIncome - totalSpent, 0)
    const surplus = Math.max(savings - savingsTarget, leftover)
    const suggestedAmount = surplus > 0 ? surplus : Math.max(Math.round(savingsTarget * 0.05), 1)
    thirdTip = surplus > 0
      ? `You're on target. Move ${formatCurrency(suggestedAmount)} of this month's surplus into a SIP or FD.`
      : `You're on target. Consider adding another ${formatCurrency(suggestedAmount)} to a SIP or FD next month.`
  }

  return [firstTip, secondTip, thirdTip]
}

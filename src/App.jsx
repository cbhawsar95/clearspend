import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Coffee,
  FileDown,
  Home,
  IndianRupee,
  List,
  LockKeyhole,
  Mic,
  MessageCircle,
  PencilLine,
  Plus,
  Printer,
  Send,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react'
import { loadData, loadSampleData, resetData, saveData } from './data/storage.js'
import { formatCurrency, formatDate } from './utils/format.js'
import { buildCoachPayload, requestAi, sanitizeCoachQuestion } from './utils/ai.js'
import { normalizeMerchant } from './utils/categorize.js'
import { parseTransactions } from './utils/parser.js'
import { answerCoachQuestion, generatePlanTips, getGroupSpend } from './utils/plan.js'
import './App.css'

const tabs = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'add', label: 'Add', Icon: Plus },
  { id: 'ledger', label: 'Ledger', Icon: List },
  { id: 'plan', label: 'Plan', Icon: Sparkles },
  { id: 'settings', label: 'Settings', Icon: SettingsIcon, desktopOnly: true },
]

const faqs = [
  ['Do you read my bank account?', 'No, you paste text yourself.'],
  ['Is it free?', 'Yes.'],
  ['Can I use it on two devices?', 'Not in this version.'],
]

const SpendingBreakdown = lazy(() => import('./components/SpendingBreakdown.jsx'))

function App() {
  const [data, setData] = useState(() => loadData())
  const [page, setPage] = useState(data.settings.setupDone ? 'home' : 'setup')
  const [selectedMonth, setSelectedMonth] = useState(() => currentMonthKey())
  const [toast, setToast] = useState('')
  const [storageError, setStorageError] = useState('')
  const [editingTransaction, setEditingTransaction] = useState(null)

  useEffect(() => {
    if (!toast) return undefined
    const timeout = window.setTimeout(() => setToast(''), 3000)
    return () => window.clearTimeout(timeout)
  }, [toast])

  const updateData = (nextData) => {
    try {
      saveData(nextData)
      setData(nextData)
      setStorageError('')
      return true
    } catch {
      setStorageError('We could not save your changes on this device. Please try again.')
      return false
    }
  }

  const finishSetup = (monthlyIncome) => {
    if (
      updateData({
        ...data,
        settings: { monthlyIncome, setupDone: true },
      })
    ) {
      setPage('home')
    }
  }

  const handleLoadSampleData = () => {
    try {
      const nextData = loadSampleData(data)
      setData(nextData)
      setStorageError('')
      setEditingTransaction(null)
      setPage('home')
      setToast('Loaded 34 sample transactions.')
    } catch {
      setStorageError('We could not load sample data on this device. Please try again.')
    }
  }

  const saveTransactions = (transactions) => {
    const nextData = {
      ...data,
      transactions: [...transactions, ...data.transactions],
    }
    if (updateData(nextData)) {
      setToast(`Saved ${transactions.length} ${transactions.length === 1 ? 'transaction' : 'transactions'}.`)
      setPage('home')
    }
  }

  const updateTransaction = (id, changes) => {
    const nextData = {
      ...data,
      transactions: data.transactions.map((transaction) =>
        transaction.id === id ? { ...transaction, ...changes } : transaction,
      ),
    }
    if (!updateData(nextData)) return false
    setEditingTransaction(null)
    setToast('Transaction updated.')
    return true
  }

  const deleteTransaction = (id) => {
    const nextData = {
      ...data,
      transactions: data.transactions.filter((transaction) => transaction.id !== id),
    }
    if (!updateData(nextData)) return false
    setEditingTransaction(null)
    setToast('Transaction deleted.')
    return true
  }

  const updateCategories = (categories) => updateData({ ...data, categories })
  const saveLearnedRule = (merchant, categoryId) => {
    const normalizedMerchant = normalizeMerchant(merchant)
    const learnedRules = Object.fromEntries([
      ...Object.entries(data.learnedRules),
      [normalizedMerchant, categoryId],
    ])
    return updateData({ ...data, learnedRules })
  }

  const handleReset = () => {
    try {
      const nextData = resetData()
      setData(nextData)
      setStorageError('')
      setToast('')
      setEditingTransaction(null)
      setSelectedMonth(currentMonthKey())
      setPage('setup')
      return true
    } catch {
      setStorageError('We could not reset your data on this device. Please try again.')
      return false
    }
  }

  const selectPage = (nextPage) => {
    if (!data.settings.setupDone) return
    setPage(nextPage)
  }

  if (!data.settings.setupDone) {
    return (
      <main className="app-shell">
        <SetupScreen
          onComplete={finishSetup}
          onLoadSample={handleLoadSampleData}
          storageError={storageError}
        />
      </main>
    )
  }

  return (
    <>
      <main className="app-shell app-shell-ready">
        <header className="app-header">
          <button className="brand" type="button" onClick={() => selectPage('home')} aria-label="ClearSpend home">
            <span className="brand-mark"><IndianRupee size={18} strokeWidth={2.5} /></span>
            <span>ClearSpend</span>
          </button>
          <button className="icon-button" type="button" onClick={() => selectPage('settings')} aria-label="Settings">
            <SettingsIcon size={20} />
          </button>
        </header>

        <section className="page-content" key={page}>
          {page === 'home' && (
            <HomeScreen
              data={data}
              selectedMonth={selectedMonth}
              onMonthChange={setSelectedMonth}
              onAdd={() => selectPage('add')}
              onEdit={setEditingTransaction}
              onLedger={() => selectPage('ledger')}
              onLoadSample={handleLoadSampleData}
              onPlan={() => selectPage('plan')}
            />
          )}
          {page === 'add' && (
            <AddScreen
              categories={data.categories}
              learnedRules={data.learnedRules}
              onLearnedRule={saveLearnedRule}
              onSave={saveTransactions}
              storageError={storageError}
            />
          )}
          {page === 'ledger' && (
            <LedgerScreen
              data={data}
              selectedMonth={selectedMonth}
              onMonthChange={setSelectedMonth}
              onAdd={() => selectPage('add')}
              onEdit={setEditingTransaction}
            />
          )}
          {page === 'plan' && <PlanScreen data={data} selectedMonth={selectedMonth} />}
          {page === 'settings' && (
            <SettingsScreen
              data={data}
              onSaveIncome={(monthlyIncome) =>
                updateData({
                  ...data,
                  settings: { ...data.settings, monthlyIncome },
                })
              }
              onUpdateCategories={updateCategories}
              onExport={() => downloadTransactionsCsv(
                data.transactions,
                data.categories,
                'ClearSpend-All-Transactions.csv',
              )}
              onLoadSample={handleLoadSampleData}
              onReset={handleReset}
              storageError={storageError}
            />
          )}
        </section>

        <nav className="bottom-nav" aria-label="Main navigation">
          {tabs.map(({ id, label, Icon, desktopOnly }) => (
            <button
              className={`nav-item${page === id ? ' active' : ''}${desktopOnly ? ' desktop-nav-settings' : ''}`}
              type="button"
              key={id}
              onClick={() => selectPage(id)}
              aria-current={page === id ? 'page' : undefined}
            >
              <Icon size={20} strokeWidth={page === id ? 2.4 : 1.8} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {editingTransaction && (
          <EditTransactionSheet
            categories={data.categories}
            onClose={() => setEditingTransaction(null)}
            onDelete={() => deleteTransaction(editingTransaction.id)}
            onSave={(changes) => updateTransaction(editingTransaction.id, changes)}
            storageError={storageError}
            transaction={editingTransaction}
          />
        )}
        {toast && <div className="toast" role="status"><Check size={17} />{toast}</div>}
      </main>
      <AICoach data={data} />
    </>
  )
}

function AICoach({ data }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(false)
  const [messages, setMessages] = useState([
    { id: 'welcome', role: 'assistant', text: 'Ask me about your monthly spending and budget.' },
  ])
  const inputRef = useRef(null)
  const messagesEndRef = useRef(null)
  const messageId = useRef(0)

  useEffect(() => {
    if (!open) return undefined
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus())
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      window.cancelAnimationFrame(frame)
    }
  }, [open])

  useEffect(() => {
    if (open) messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [loading, messages, open])

  const appendMessage = (role, text) => {
    messageId.current += 1
    setMessages((current) => [
      ...current,
      { id: `message-${messageId.current}`, role, text },
    ].slice(-40))
  }

  const ask = async (value) => {
    if (loading) return
    const question = value.trim()
    if (!question) return
    appendMessage('user', question)
    setDraft('')

    const safeQuestion = sanitizeCoachQuestion(question)
    if (!safeQuestion) {
      appendMessage('assistant', 'For privacy, remove names, account details, or pasted transaction text, then try again.')
      return
    }

    setLoading(true)
    try {
      const month = currentMonthKey()
      const result = await requestAi('coach', buildCoachPayload(data, month, safeQuestion))
      if (!result.fallback && typeof result.answer === 'string' && result.answer.trim()) {
        appendMessage('assistant', result.answer.trim())
      } else {
        appendMessage(
          'assistant',
          `AI is unavailable right now, so here’s a local answer: ${answerCoachQuestion(safeQuestion, data, month)}`,
        )
      }
    } catch {
      appendMessage(
        'assistant',
        `AI is unavailable right now, so here’s a local answer: ${answerCoachQuestion(safeQuestion, data, currentMonthKey())}`,
      )
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    ask(draft)
  }

  return (
    <>
      <button
        aria-expanded={open}
        aria-label={open ? 'Close Penny' : 'Open Penny'}
        className="ai-coach-launcher"
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        <MessageCircle aria-hidden="true" size={19} />
        <span className="ai-coach-launcher-label">Penny</span>
      </button>

      {open && (
        <div
          className="ai-coach-overlay"
          onClick={(event) => {
            if (event.target === event.currentTarget) setOpen(false)
          }}
        >
          <section
            aria-labelledby="ai-coach-title"
            aria-modal="true"
            className="ai-coach-panel"
            role="dialog"
          >
            <header className="ai-coach-header">
              <div className="ai-coach-title">
                <span className="ai-coach-icon"><Sparkles size={17} /></span>
                <div>
                  <h2 id="ai-coach-title">ClearSpend Penny</h2>
                  <p>Helpful answers from your monthly totals</p>
                </div>
              </div>
              <button
                aria-label="Close Penny"
                className="icon-button"
                onClick={() => setOpen(false)}
                type="button"
              >
                <X size={18} />
              </button>
            </header>

            <div aria-live="polite" className="ai-coach-messages" role="log">
              {messages.map((message) => (
                <div className={`ai-chat-message ${message.role}`} key={message.id}>
                  {message.text}
                </div>
              ))}
              {loading && (
                <div className="ai-chat-message assistant ai-chat-loading">
                  <Sparkles aria-hidden="true" size={14} /> Thinking…
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="ai-coach-starters">
              {['Can I afford a ₹5,000 purchase?', 'Where am I overspending most?'].map((starter) => (
                <button
                  className="ai-coach-starter"
                  disabled={loading}
                  key={starter}
                  onClick={() => ask(starter)}
                  type="button"
                >
                  {starter}
                </button>
              ))}
            </div>

            <form className="ai-coach-form" onSubmit={handleSubmit}>
              <label className="sr-only" htmlFor="ai-coach-question">Ask Penny</label>
              <input
                autoComplete="off"
                disabled={loading}
                id="ai-coach-question"
                maxLength={300}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Ask a money question…"
                ref={inputRef}
                value={draft}
              />
              <button aria-label="Send question" disabled={loading || !draft.trim()} type="submit">
                <Send size={17} />
              </button>
            </form>
            <p className="ai-coach-privacy">Only category totals are sent to AI.</p>
          </section>
        </div>
      )}
    </>
  )
}

function SampleDataButton({ onClick }) {
  return (
    <button className="sample-data-button" onClick={onClick} type="button">
      <Sparkles size={15} /> Load sample data
    </button>
  )
}

function SetupScreen({ onComplete, onLoadSample, storageError }) {
  const [income, setIncome] = useState('')
  const numericIncome = Number(income)
  const validIncome = Number.isFinite(numericIncome) && numericIncome > 0

  return (
    <>
      <header className="app-header setup-header">
        <div className="brand">
          <span className="brand-mark"><IndianRupee size={18} strokeWidth={2.5} /></span>
          <span>ClearSpend</span>
        </div>
      </header>
      <div className="setup-page">
        <div className="setup-copy">
          <div className="setup-intro">
            <span className="eyebrow">A calmer way to spend</span>
            <h1>Let&apos;s set up your budget.</h1>
            <p>Start with your monthly take-home pay. You can change this any time.</p>
          </div>
          <div className="privacy-card setup-privacy-card">
            <span className="privacy-icon"><ShieldCheck size={21} /></span>
            <span><strong>Your data stays on this device</strong><small>Private by design. Nothing is uploaded.</small></span>
          </div>
          <div className="faq-list">
            <div className="faq-heading"><CircleHelp size={16} /> A few quick answers</div>
            {faqs.map(([question, answer]) => (
              <details className="faq-item" key={question}>
                <summary>{question}<ChevronDown size={16} /></summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
          <p className="setup-footnote"><LockKeyhole size={13} /> No bank connection. No account needed.</p>
        </div>
        <div className="setup-panel">
          <form
            className="setup-form"
            onSubmit={(event) => {
              event.preventDefault()
              if (validIncome) onComplete(numericIncome)
            }}
          >
            <label htmlFor="monthly-income">Monthly take-home pay (₹)</label>
            <div className="amount-input">
              <span>₹</span>
              <input
                autoComplete="off"
                id="monthly-income"
                inputMode="numeric"
                min="1"
                onChange={(event) => setIncome(event.target.value.replace(/\D/g, ''))}
                placeholder="e.g. 85,000"
                required
                type="text"
                value={income ? Number(income).toLocaleString('en-IN') : ''}
              />
            </div>
            <div className="targets-preview" aria-live="polite">
              <div className="targets-title">Your targets</div>
              <div className="target-line">
                <span>Needs <strong>{formatCurrency(validIncome ? numericIncome * 0.5 : 0)}</strong></span>
                <span>Wants <strong>{formatCurrency(validIncome ? numericIncome * 0.3 : 0)}</strong></span>
                <span>Savings <strong>{formatCurrency(validIncome ? numericIncome * 0.2 : 0)}</strong></span>
              </div>
              <div className="target-bar" aria-hidden="true"><i /><i /><i /></div>
            </div>
            {storageError && <p className="error-message" role="alert">{storageError}</p>}
            <button className="primary-button" disabled={!validIncome} type="submit">Start tracking <ArrowUpRight size={18} /></button>
            <SampleDataButton onClick={onLoadSample} />
          </form>
        </div>
      </div>
    </>
  )
}

function currentMonthKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function monthDate(month) {
  const [year, monthNumber] = month.split('-').map(Number)
  return new Date(year, monthNumber - 1, 1)
}

function shiftMonth(month, amount) {
  const shifted = monthDate(month)
  shifted.setMonth(shifted.getMonth() + amount)
  return currentMonthKey(shifted)
}

function formatMonth(month) {
  return new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(monthDate(month))
}

function monthFilename(month) {
  return `ClearSpend-${formatMonth(month).replace(/\s+/g, '-')}.csv`
}

function downloadTransactionsCsv(transactions, categories, filename) {
  const categoryById = new Map(categories.map((category) => [category.id, category]))
  const rows = [
    ['Date', 'Merchant', 'Category', 'Group', 'Amount (INR)', 'Type', 'Raw Text'],
    ...sortTransactionsNewest(transactions).map((transaction) => {
      const category = categoryById.get(transaction.categoryId)
      return [
        transaction.date,
        transaction.merchant || 'Unknown merchant',
        category?.name ?? 'Unrecognized',
        category?.group ?? 'Uncategorized',
        transaction.amount,
        transaction.type ?? 'debit',
        transaction.rawText ?? '',
      ]
    }),
  ]
  const csv = rows
    .map((row) => row.map((value) => `"${String(value ?? '').replaceAll('"', '""')}"`).join(','))
    .join('\r\n')
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function sortTransactionsNewest(transactions) {
  return transactions
    .map((transaction, index) => ({ transaction, index }))
    .sort((a, b) => b.transaction.date.localeCompare(a.transaction.date) || a.index - b.index)
    .map(({ transaction }) => transaction)
}

function spentByGroup(data, transactions, group) {
  const categoryIds = new Set(data.categories.filter((category) => category.group === group).map((category) => category.id))
  return transactions.reduce(
    (total, transaction) => total + (categoryIds.has(transaction.categoryId) ? transaction.amount : 0),
    0,
  )
}

function PrintReport({ data, month, transactions }) {
  const { monthlyIncome } = data.settings
  const totalSpent = transactions.reduce((total, transaction) => total + transaction.amount, 0)
  const groups = [
    { name: 'Needs', percent: 50 },
    { name: 'Wants', percent: 30 },
    { name: 'Savings', percent: 20 },
  ].map(({ name, percent }) => ({
    name,
    spent: spentByGroup(data, transactions, name),
    target: monthlyIncome * percent / 100,
  }))
  const categoryById = new Map(data.categories.map((category) => [category.id, category]))

  return (
    <section className="print-report">
      <header className="print-report-header">
        <h1>ClearSpend Monthly Report — {formatMonth(month)}</h1>
      </header>
      <div className="print-report-summary">
        <div><span>Income</span><strong>{formatCurrency(monthlyIncome)}</strong></div>
        <div><span>Total Spent</span><strong>{formatCurrency(totalSpent)}</strong></div>
        <div><span>Left</span><strong>{formatCurrency(monthlyIncome - totalSpent)}</strong></div>
      </div>
      <h2>50/30/20 breakdown</h2>
      <div className="print-report-groups">
        {groups.map(({ name, spent, target }) => (
          <div key={name}>
            <strong>{name}</strong>
            <span>{formatCurrency(spent)} spent / {formatCurrency(target)} target</span>
          </div>
        ))}
      </div>
      <h2>Transactions</h2>
      <table className="print-report-table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Merchant</th>
            <th>Category</th>
            <th>Group</th>
            <th>Amount</th>
            <th>Type</th>
            <th>Raw Text</th>
          </tr>
        </thead>
        <tbody>
          {sortTransactionsNewest(transactions).map((transaction) => {
            const category = categoryById.get(transaction.categoryId)
            return (
              <tr key={transaction.id}>
                <td>{formatDate(transaction.date)}</td>
                <td>{transaction.merchant || 'Unknown merchant'}</td>
                <td>{category?.name ?? 'Unrecognized'}</td>
                <td>{category?.group ?? 'Uncategorized'}</td>
                <td>{formatCurrency(transaction.amount)}</td>
                <td>{transaction.type ?? 'debit'}</td>
                <td>{transaction.rawText}</td>
              </tr>
            )
          })}
          {!transactions.length && (
            <tr><td colSpan="7">No expenses recorded for {formatMonth(month)}.</td></tr>
          )}
        </tbody>
      </table>
    </section>
  )
}

function HomeScreen({ data, selectedMonth, onMonthChange, onAdd, onLedger, onLoadSample, onPlan, onEdit }) {
  const { monthlyIncome } = data.settings
  const now = new Date()
  const currentMonth = currentMonthKey(now)
  const monthTransactions = data.transactions.filter((transaction) => transaction.date.startsWith(selectedMonth))
  if (!monthTransactions.length) {
    return (
      <div className="home-empty">
        <div className="month-picker home-month-picker home-empty-month-picker">
          <button
            aria-label="Previous month"
            className="month-arrow"
            onClick={() => onMonthChange(shiftMonth(selectedMonth, -1))}
            type="button"
          ><ChevronLeft size={18} /></button>
          <span>{formatMonth(selectedMonth)}</span>
          <button
            aria-label="Next month"
            className="month-arrow"
            onClick={() => onMonthChange(shiftMonth(selectedMonth, 1))}
            type="button"
          ><ChevronRight size={18} /></button>
        </div>
        <span className="home-empty-icon"><Coffee size={25} /></span>
        <span className="eyebrow">{data.transactions.length ? formatMonth(selectedMonth).toUpperCase() : 'A FRESH START'}</span>
        <h1>No expenses recorded for {formatMonth(selectedMonth)}.</h1>
        <p>{data.transactions.length ? 'Add expenses to see your spending breakdown.' : 'Paste your first expenses to see your budget.'}</p>
        <div className="home-empty-actions">
          <button className="primary-button" onClick={onAdd} type="button"><Plus size={18} /> Add expenses</button>
          {!data.transactions.length && <SampleDataButton onClick={onLoadSample} />}
        </div>
      </div>
    )
  }

  const monthSpend = monthTransactions.reduce((total, transaction) => total + transaction.amount, 0)
  const monthStart = monthDate(selectedMonth)
  const daysInMonth = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate()
  const isPastMonth = selectedMonth < currentMonth
  const isFutureMonth = selectedMonth > currentMonth
  const daysElapsed = isPastMonth ? daysInMonth : isFutureMonth ? 0 : now.getDate()
  const expectedSpend = monthlyIncome * daysElapsed / daysInMonth
  const paceRatio = expectedSpend ? monthSpend / expectedSpend : 0
  const burnStatus = isPastMonth
    ? 'Final total'
    : isFutureMonth
      ? 'Upcoming month'
      : paceRatio > 1
        ? 'Overspending pace'
        : paceRatio < 0.9
          ? 'Ahead of pace'
          : 'On track'
  const left = monthlyIncome - monthSpend
  const getCategory = (id) => data.categories.find((category) => category.id === id)
  const recentTransactions = sortTransactionsNewest(monthTransactions).slice(0, 5)
  const budgetGroups = [
    { name: 'Needs', group: 'Needs', target: monthlyIncome * 0.5, color: 'orange' },
    { name: 'Wants', group: 'Wants', target: monthlyIncome * 0.3, color: 'lavender' },
    { name: 'Savings', group: 'Savings', target: monthlyIncome * 0.2, color: 'mint' },
  ]
  const categoryLeaks = data.categories
    .filter((category) => category.group === 'Wants')
    .map((category) => {
      const matchingTransactions = monthTransactions.filter((transaction) => transaction.categoryId === category.id)
      return {
        name: category.name,
        count: matchingTransactions.length,
        amount: matchingTransactions.reduce((sum, transaction) => sum + transaction.amount, 0),
      }
    })
    .filter((leak) => leak.count > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 3)
  const merchantLeaks = Array.from(
    monthTransactions.reduce((merchants, transaction) => {
      const name = transaction.merchant.trim() || 'Unknown merchant'
      const key = name.toLowerCase()
      const entry = merchants.get(key) ?? { name, count: 0, amount: 0 }
      entry.count += 1
      entry.amount += transaction.amount
      merchants.set(key, entry)
      return merchants
    }, new Map()).values(),
  )
    .filter((merchant) => merchant.count >= 3)
    .sort((a, b) => b.amount - a.amount)

  const categoryChartData = data.categories
    .map((category) => ({
      name: category.name,
      amount: monthTransactions
        .filter((transaction) => transaction.categoryId === category.id)
        .reduce((sum, transaction) => sum + transaction.amount, 0),
    }))
    .filter((category) => category.amount > 0)
  const knownCategoryIds = new Set(data.categories.map((category) => category.id))
  const unrecognizedSpend = monthTransactions
    .filter((transaction) => !knownCategoryIds.has(transaction.categoryId))
    .reduce((sum, transaction) => sum + transaction.amount, 0)
  if (unrecognizedSpend > 0) categoryChartData.push({ name: 'Unrecognized', amount: unrecognizedSpend })
  const groupChartData = ['Needs', 'Wants', 'Savings'].map((name) => ({
    name,
    amount: spentByGroup(data, monthTransactions, name),
  }))
  const dailySpend = Array.from({ length: daysInMonth }, (_, index) => {
    const day = String(index + 1)
    const date = `${selectedMonth}-${day.padStart(2, '0')}`
    return {
      day,
      amount: monthTransactions
        .filter((transaction) => transaction.date === date)
        .reduce((sum, transaction) => sum + transaction.amount, 0),
    }
  })
  const hasChartSpend = monthSpend > 0

  return (
    <div className="home-dashboard">
      <div className="greeting-row">
        <div><span className="eyebrow">YOUR MONEY, AT A GLANCE</span><h1>Spending overview</h1></div>
        <div className="month-picker home-month-picker">
          <button
            aria-label="Previous month"
            className="month-arrow"
            onClick={() => onMonthChange(shiftMonth(selectedMonth, -1))}
            type="button"
          ><ChevronLeft size={18} /></button>
          <span>{formatMonth(selectedMonth)}</span>
          <button
            aria-label="Next month"
            className="month-arrow"
            onClick={() => onMonthChange(shiftMonth(selectedMonth, 1))}
            type="button"
          ><ChevronRight size={18} /></button>
        </div>
      </div>
      <section className="home-summary-card">
        <div className="home-summary-heading">
          <span>Spent in {formatMonth(selectedMonth)}</span>
          <button
            aria-label={`View Ledger for ${formatMonth(selectedMonth)}`}
            className="home-view-ledger-button"
            onClick={onLedger}
            type="button"
          ><span>View Ledger</span><ArrowUpRight aria-hidden="true" size={14} /></button>
        </div>
        <strong className="home-summary-amount">{formatCurrency(monthSpend)}</strong>
        <p>of {formatCurrency(monthlyIncome)} take-home</p>
        <div className="home-summary-footer">
          <span>{formatCurrency(left)} left</span>
          <span>{monthlyIncome ? `${Math.round(monthSpend / monthlyIncome * 100)}% of income` : ''}</span>
        </div>
      </section>

      <section className="home-card burn-card">
        <div className="home-card-heading"><h2>Burn rate</h2><TrendingUp size={17} /></div>
        <div className="burn-details">
          <strong>{isPastMonth ? 'Month complete' : isFutureMonth ? 'Upcoming' : <>Day {daysElapsed} <span>of {daysInMonth}</span></>}</strong>
          <span className={`burn-status ${burnStatus.toLowerCase().replaceAll(' ', '-')}`}>{burnStatus}</span>
        </div>
        <div className="burn-track"><span style={{ width: `${Math.min(daysElapsed / daysInMonth * 100, 100)}%` }} /></div>
        <p>{isPastMonth ? 'Monthly spending' : 'Month-to-date spending'}: {formatCurrency(monthSpend)} <span>·</span> Expected pace: {formatCurrency(expectedSpend)}</p>
      </section>

      <section className="home-card budget-split-card">
        <div className="home-card-heading"><h2>Budget split <span>(50/30/20)</span></h2><button className="text-button" onClick={onPlan} type="button">Plan</button></div>
        <div className="budget-split-list">
          {budgetGroups.map(({ name, group, target, color }) => {
            const spent = spentByGroup(data, monthTransactions, group)
            const percent = target ? spent / target * 100 : 0
            const overBudget = percent > 100
            return (
              <div className="budget-split-row" key={group}>
                <div className="budget-split-label"><strong>{name}</strong><span>{formatCurrency(spent)} <i>/</i> {formatCurrency(target)}</span></div>
                <div className="budget-bar"><span className={`${color}${overBudget ? ' over-budget' : ''}`} style={{ width: `${Math.min(percent, 100)}%` }} /></div>
              </div>
            )
          })}
        </div>
      </section>

      <section className="home-card leaks-card">
        <div className="home-card-heading"><h2>Top leaks in {formatMonth(selectedMonth)}</h2></div>
        {categoryLeaks.length || merchantLeaks.length ? (
          <div className="leak-list">
            {categoryLeaks.map((leak) => <LeakRow key={`category-${leak.name}`} leak={leak} label={`${leak.count} ${leak.count === 1 ? 'expense' : 'expenses'}`} />)}
            {merchantLeaks.map((leak) => <LeakRow key={`merchant-${leak.name}`} leak={leak} label={`${leak.count} transactions`} />)}
          </div>
        ) : <p className="leaks-empty">No repeat spending patterns yet in {formatMonth(selectedMonth)}.</p>}
      </section>

      <section className="home-card spending-breakdown-card">
        <Suspense fallback={<p className="chart-loading">Loading Spending Breakdown…</p>}>
          <SpendingBreakdown
            categoryData={categoryChartData}
            groupData={groupChartData}
            dailyData={dailySpend}
            hasSpend={hasChartSpend}
          />
        </Suspense>
      </section>

      <section className="home-card recent-card">
        <div className="home-card-heading"><h2>Recent</h2><button className="text-button" onClick={onLedger} type="button">See all</button></div>
        <div className="transaction-list">
          {recentTransactions.map((transaction) => (
            <TransactionRow
              key={transaction.id}
              transaction={transaction}
              categoryName={getCategory(transaction.categoryId)?.name ?? 'Unrecognized'}
              onClick={() => onEdit(transaction)}
            />
          ))}
        </div>
      </section>
    </div>
  )
}

function LeakRow({ leak, label }) {
  return (
    <div className="leak-row">
      <span className="leak-marker" />
      <span className="leak-copy"><strong>{leak.name}</strong><small>{label}</small></span>
      <strong className="leak-amount">{formatCurrency(leak.amount)}</strong>
    </div>
  )
}

function TransactionRow({ transaction, categoryName, onClick, categoryChip = false }) {
  return (
    <button
      aria-label={`Edit ${transaction.merchant || 'transaction'}, ${formatCurrency(transaction.amount)}`}
      className="transaction-row"
      onClick={onClick}
      type="button"
    >
      <span className="merchant-icon"><IndianRupee size={17} /></span>
      <span className="transaction-copy">
        <strong>{transaction.merchant || 'Unknown merchant'}</strong>
        {categoryChip ? (
          <span className="transaction-category-chip">{categoryName}</span>
        ) : (
          <small>{categoryName} · {formatDate(transaction.date)}</small>
        )}
      </span>
      <strong className="transaction-amount">−{formatCurrency(transaction.amount)}</strong>
      <span className="transaction-edit-icon" aria-hidden="true"><PencilLine size={13} /></span>
    </button>
  )
}

function AddScreen({ categories, learnedRules, onLearnedRule, onSave, storageError }) {
  const [text, setText] = useState('')
  const [result, setResult] = useState(null)
  const [selected, setSelected] = useState({})
  const [categoryChoices, setCategoryChoices] = useState({})
  const [aiSuggestions, setAiSuggestions] = useState({})
  const [openAiReasons, setOpenAiReasons] = useState({})
  const [aiLoading, setAiLoading] = useState(false)
  const [aiMessage, setAiMessage] = useState('')
  const [speechMessage, setSpeechMessage] = useState('')
  const [listening, setListening] = useState(false)
  const recognitionRef = useRef(null)
  const recognitionActiveRef = useRef(false)
  const restartAfterEndRef = useRef(false)
  const startRecognitionRef = useRef(null)
  const SpeechRecognition = typeof window === 'undefined'
    ? null
    : window.SpeechRecognition ?? window.webkitSpeechRecognition
  const speechSupported = typeof SpeechRecognition === 'function'

  useEffect(() => {
    if (!speechSupported) return undefined
    const recognition = new SpeechRecognition()
    recognition.lang = 'en-IN'
    recognition.continuous = false
    recognition.interimResults = false
    const startRecognition = () => {
      recognitionActiveRef.current = true
      setListening(true)
      setSpeechMessage('')
      try {
        recognition.start()
      } catch {
        recognitionActiveRef.current = false
        setListening(false)
        setSpeechMessage('Voice input could not start. Please try again.')
      }
    }
    startRecognitionRef.current = startRecognition
    recognition.onstart = () => {
      recognitionActiveRef.current = true
      setListening(true)
      setSpeechMessage('')
    }
    recognition.onend = () => {
      recognitionActiveRef.current = false
      setListening(false)
      if (restartAfterEndRef.current) {
        restartAfterEndRef.current = false
        startRecognitionRef.current?.()
      }
    }
    recognition.onerror = (event) => {
      console.warn('Speech recognition error:', event.error, event.message)
      recognitionActiveRef.current = false
      setListening(false)
      const messages = {
        'not-allowed': 'Microphone permission denied. Allow mic access in browser settings.',
        'service-not-allowed': 'Microphone permission denied. Allow mic access in browser settings.',
        'no-speech': 'No speech detected. Please speak clearly and try again.',
        'audio-capture': 'No microphone found. Check your device audio settings.',
        network: 'Speech service connection failed (check internet or try Chrome/Edge).',
      }
      if (event.error !== 'aborted') {
        setSpeechMessage(messages[event.error] ?? `Voice input stopped (${event.error}).`)
      }
    }
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .slice(event.resultIndex)
        .map((speechResult) => speechResult[0].transcript.trim())
        .filter(Boolean)
        .join(' ')
      if (transcript) {
        setText((current) => `${current}${current && !current.endsWith('\n') ? '\n' : ''}${transcript}`)
      }
    }
    recognitionRef.current = recognition
    return () => {
      restartAfterEndRef.current = false
      recognition.onstart = null
      recognition.onend = null
      recognition.onerror = null
      recognition.onresult = null
      if (recognitionActiveRef.current) recognition.stop()
      recognitionActiveRef.current = false
      recognitionRef.current = null
      startRecognitionRef.current = null
    }
  }, [SpeechRecognition, speechSupported])

  const handleParse = () => {
    const parsedResult = parseTransactions(text, categories, new Date(), learnedRules)
    setResult(parsedResult)
    setSelected(Object.fromEntries(parsedResult.parsed.map((item) => [item.id, true])))
    setCategoryChoices(Object.fromEntries(parsedResult.parsed.map((item) => [item.id, item.categoryId])))
    setAiSuggestions({})
    setOpenAiReasons({})
    setAiMessage('')
  }

  const handleAiCategorize = async () => {
    const unrecognizedItems = result.parsed.filter(
      (item) => (categoryChoices[item.id] ?? item.categoryId) === 'unrecognized',
    )
    if (!unrecognizedItems.length) return

    setAiLoading(true)
    setAiMessage('')
    try {
      const response = await requestAi('categorize', {
        items: unrecognizedItems.map((item) => item.merchant),
        categories: categories.map(({ name, group }) => ({ name, group })),
      })
      if (response.fallback) {
        setAiMessage('AI suggestions are unavailable right now. You can choose categories manually.')
        return
      }

      const nextSuggestions = {}
      const nextChoices = {}
      response.results.forEach((suggestion) => {
        const item = unrecognizedItems[suggestion.index]
        const category = categories.find(
          (candidate) => candidate.name.toLowerCase() === suggestion.categoryName.toLowerCase(),
        )
        if (!item || !category) return
        nextChoices[item.id] = category.id
        nextSuggestions[item.id] = {
          categoryId: category.id,
          cleanMerchant: suggestion.cleanMerchant,
          reason: suggestion.reason,
        }
      })

      if (!Object.keys(nextSuggestions).length) {
        setAiMessage('No confident matches found. You can choose categories manually.')
        return
      }
      setCategoryChoices((current) => ({ ...current, ...nextChoices }))
      setAiSuggestions(nextSuggestions)
      setAiMessage(`Suggested categories for ${Object.keys(nextSuggestions).length} ${Object.keys(nextSuggestions).length === 1 ? 'expense' : 'expenses'}.`)
    } catch {
      setAiMessage('AI suggestions are unavailable right now. You can choose categories manually.')
    } finally {
      setAiLoading(false)
    }
  }

  const handleSave = () => {
    const chosen = result.parsed
      .filter((item) => selected[item.id])
      .map((item) => ({
        ...item,
        merchant: aiSuggestions[item.id]?.cleanMerchant ?? item.merchant,
        categoryId: categoryChoices[item.id] ?? 'unrecognized',
      }))
    if (chosen.length) onSave(chosen)
  }

  const handleCategoryChange = (item, categoryId) => {
    setCategoryChoices((current) => ({ ...current, [item.id]: categoryId }))
    setAiSuggestions((current) => {
      const next = { ...current }
      delete next[item.id]
      return next
    })
    onLearnedRule(item.merchant, categoryId)
  }

  const handleVoiceInput = () => {
    const recognition = recognitionRef.current
    if (!recognition) return
    if (recognitionActiveRef.current && listening) {
      recognition.stop()
      return
    }
    if (recognitionActiveRef.current) {
      restartAfterEndRef.current = true
      try {
        recognition.abort()
      } catch {
        restartAfterEndRef.current = false
        recognitionActiveRef.current = false
        setListening(false)
        setSpeechMessage('Voice input could not restart. Please try again.')
      }
      return
    }
    startRecognitionRef.current?.()
  }

  return (
    <>
      <div className="page-title">
        <span className="eyebrow">ADD TO YOUR LEDGER</span>
        <h1>Paste your expenses.</h1>
        <p>Raw messages stay on this device. AI category checks send only unrecognized merchant names.</p>
      </div>
      <label className="sr-only" htmlFor="expense-paste">Expense messages</label>
      <div className="expense-input-card">
        <div className="expense-input-header">
          <span>Expense details</span>
          {speechSupported && (
            <button
              aria-label={listening ? 'Stop voice input' : 'Add expense by voice'}
              aria-pressed={listening}
              className={`voice-input-button${listening ? ' is-listening' : ''}`}
              onClick={handleVoiceInput}
              type="button"
            >
              <Mic size={16} />
              {listening ? 'Listening…' : 'Speak'}
            </button>
          )}
        </div>
        <textarea
          className="expense-textarea"
          id="expense-paste"
          onChange={(event) => setText(event.target.value)}
          placeholder={'Paste UPI/card SMS or notes, one per line.\nExample: Rs.450 debited at ZOMATO on 12-Dec'}
          value={text}
        />
      </div>
      {speechMessage && <p className="inline-status" role="status">{speechMessage}</p>}
      {!result && (
        <button className="primary-button" disabled={!text.trim()} onClick={handleParse} type="button">
          <Sparkles size={18} /> Parse
        </button>
      )}
      {result && (
        <>
          <div className="review-heading">
            <div><h2>Review expenses</h2><p>{result.parsed.length} {result.parsed.length === 1 ? 'expense' : 'expenses'} found</p></div>
            <button className="text-button" onClick={() => setResult(null)} type="button">Start over</button>
          </div>
          {result.parsed.some(
            (item) => (categoryChoices[item.id] ?? item.categoryId) === 'unrecognized',
          ) && (
            <button
              className="secondary-button ai-categorize-button"
              disabled={aiLoading}
              onClick={handleAiCategorize}
              type="button"
            >
              <Sparkles size={16} /> {aiLoading ? 'Checking merchants…' : 'AI Auto-Categorize'}
            </button>
          )}
          {aiMessage && <p className="inline-status" role="status">{aiMessage}</p>}
          {result.parsed.length ? (
            <div className="review-list">
              {result.parsed.map((item) => (
                <div className="review-row" key={item.id}>
                  <label className="review-checkbox">
                    <input
                      checked={Boolean(selected[item.id])}
                      onChange={(event) => setSelected({ ...selected, [item.id]: event.target.checked })}
                      type="checkbox"
                    />
                    <span className="checkbox-visual"><Check size={13} /></span>
                  </label>
                  <div className="review-detail">
                    <div className="review-primary">
                      <strong>{aiSuggestions[item.id]?.cleanMerchant ?? item.merchant}</strong>
                      <strong>{formatCurrency(item.amount)}</strong>
                    </div>
                    <div className="review-tags">
                      <span className="review-date">{formatDate(item.date)}</span>
                      {aiSuggestions[item.id] && (
                        <button
                          aria-expanded={Boolean(openAiReasons[item.id])}
                          className="ai-suggested-pill"
                          onClick={() => setOpenAiReasons((current) => ({
                            ...current,
                            [item.id]: !current[item.id],
                          }))}
                          title={aiSuggestions[item.id].reason}
                          type="button"
                        >
                          AI Suggested
                        </button>
                      )}
                    </div>
                    {openAiReasons[item.id] && (
                      <small className="ai-suggestion-reason">{aiSuggestions[item.id].reason}</small>
                    )}
                    <label className={`category-select${categoryChoices[item.id] === 'unrecognized' ? ' is-unrecognized' : ''}`}>
                      {categoryChoices[item.id] === 'unrecognized' && <i aria-label="Unrecognized category" />}
                      <select
                        aria-label={`Category for ${item.merchant}`}
                        onChange={(event) => handleCategoryChange(item, event.target.value)}
                        value={categoryChoices[item.id] ?? 'unrecognized'}
                      >
                        <option value="unrecognized">Unrecognized</option>
                        {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                      </select>
                      <ChevronDown size={14} />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          ) : <div className="inline-empty">No expenses to review. Try another message.</div>}
          <ReviewDisclosure title={`Skipped (income) · ${result.skipped.length}`}>
            {result.skipped.length ? result.skipped.map((item) => <p className="raw-line" key={item.id}>{item.rawText}</p>) : <p className="disclosure-empty">No income messages found.</p>}
          </ReviewDisclosure>
          <ReviewDisclosure title={`Could not read · ${result.failed.length}`}>
            {result.failed.length ? result.failed.map((item, index) => <p className="raw-line" key={`${item.rawText}-${index}`}>{item.rawText}</p>) : <p className="disclosure-empty">Everything was readable.</p>}
          </ReviewDisclosure>
          {storageError && <p className="error-message" role="alert">{storageError}</p>}
          <button className="primary-button save-selected" disabled={!result.parsed.some((item) => selected[item.id])} onClick={handleSave} type="button">
            Save selected <ArrowUpRight size={18} />
          </button>
        </>
      )}
    </>
  )
}

function ReviewDisclosure({ title, children }) {
  return (
    <details className="review-disclosure">
      <summary>{title}<ChevronDown size={16} /></summary>
      <div className="disclosure-content">{children}</div>
    </details>
  )
}

function LedgerScreen({ data, selectedMonth, onMonthChange, onAdd, onEdit }) {
  const [categoryFilter, setCategoryFilter] = useState('all')
  const month = selectedMonth
  const monthTransactions = sortTransactionsNewest(
    data.transactions.filter((transaction) => transaction.date.startsWith(month)),
  )
  const availableCategories = data.categories.filter((category) =>
    monthTransactions.some((transaction) => transaction.categoryId === category.id),
  )
  const hasUnrecognized = monthTransactions.some(
    (transaction) => !data.categories.some((category) => category.id === transaction.categoryId),
  )
  const filterIsAvailable = categoryFilter === 'all'
    || (categoryFilter === 'unrecognized' && hasUnrecognized)
    || availableCategories.some((category) => category.id === categoryFilter)
  const activeCategoryFilter = filterIsAvailable ? categoryFilter : 'all'
  const filteredTransactions = monthTransactions.filter((transaction) =>
    activeCategoryFilter === 'all' || transaction.categoryId === activeCategoryFilter,
  )
  const groups = Array.from(
    filteredTransactions.reduce((dates, transaction) => {
      const transactions = dates.get(transaction.date) ?? []
      transactions.push(transaction)
      dates.set(transaction.date, transactions)
      return dates
    }, new Map()),
  )
  const changeMonth = (amount) => {
    onMonthChange(shiftMonth(month, amount))
    setCategoryFilter('all')
  }

  return (
    <>
      <div className="ledger-heading">
        <div className="ledger-title"><span className="eyebrow">YOUR SPENDING, IN ONE PLACE</span><h1>Ledger</h1></div>
        <div className="ledger-header-controls">
          <div className="month-picker">
            <button aria-label="Previous month" className="month-arrow" onClick={() => changeMonth(-1)} type="button"><ChevronLeft size={18} /></button>
            <span>{formatMonth(month)}</span>
            <button aria-label="Next month" className="month-arrow" onClick={() => changeMonth(1)} type="button"><ChevronRight size={18} /></button>
          </div>
          <div className="export-actions">
            <button
              className="export-button"
              onClick={() => downloadTransactionsCsv(monthTransactions, data.categories, monthFilename(month))}
              type="button"
            ><FileDown size={15} /> Export CSV</button>
            <button className="export-button" onClick={() => window.print()} type="button">
              <Printer size={15} /> Download PDF
            </button>
          </div>
        </div>
      </div>
      <div className="category-filter-scroll" aria-label="Filter transactions by category">
        <div className="category-filters">
          <button
            className={`filter-chip${activeCategoryFilter === 'all' ? ' selected' : ''}`}
            onClick={() => setCategoryFilter('all')}
            type="button"
          >All</button>
          {availableCategories.map((category) => (
            <button
              className={`filter-chip${activeCategoryFilter === category.id ? ' selected' : ''}`}
              key={category.id}
              onClick={() => setCategoryFilter(category.id)}
              type="button"
            >{category.name}</button>
          ))}
          {hasUnrecognized && (
            <button
              className={`filter-chip${activeCategoryFilter === 'unrecognized' ? ' selected' : ''}`}
              onClick={() => setCategoryFilter('unrecognized')}
              type="button"
            >Unrecognized</button>
          )}
        </div>
      </div>
      <div className="ledger-month-summary">
        <span>{formatMonth(month)} <i>·</i> {filteredTransactions.length} {filteredTransactions.length === 1 ? 'transaction' : 'transactions'}</span>
        <strong>{formatCurrency(filteredTransactions.reduce((sum, transaction) => sum + transaction.amount, 0))}</strong>
      </div>
      {groups.length ? (
        <div className="ledger-date-groups">
          {groups.map(([date, transactions]) => (
            <section className="ledger-date-group" key={date}>
              <h2>{formatDate(date)}</h2>
              <div className="transaction-list ledger-list">
                {transactions.map((transaction) => (
                  <TransactionRow
                    categoryChip
                    categoryName={data.categories.find((category) => category.id === transaction.categoryId)?.name ?? 'Unrecognized'}
                    key={transaction.id}
                    onClick={() => onEdit(transaction)}
                    transaction={transaction}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="empty-state ledger-empty">
          <span className="empty-icon"><List size={20} /></span>
          <h2>No expenses recorded for {formatMonth(month)}.</h2>
          <p>Try another month or add expenses to your ledger.</p>
        </div>
      )}
      <button className="ledger-add-button" onClick={onAdd} type="button"><Plus size={18} /> Add</button>
      <PrintReport data={data} month={month} transactions={monthTransactions} />
    </>
  )
}

function EditTransactionSheet({ categories, transaction, onClose, onSave, onDelete, storageError }) {
  const [amount, setAmount] = useState(String(transaction.amount))
  const [categoryId, setCategoryId] = useState(transaction.categoryId)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const validAmount = Number.isFinite(Number(amount)) && Number(amount) > 0

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <section
        aria-labelledby="edit-transaction-title"
        aria-modal="true"
        className="edit-sheet"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="sheet-handle" />
        <div className="sheet-heading">
          <div><span className="eyebrow">TRANSACTION DETAILS</span><h2 id="edit-transaction-title">Edit expense</h2></div>
          <button aria-label="Close edit expense" className="icon-button" onClick={onClose} type="button"><X size={18} /></button>
        </div>
        <p className="sheet-merchant">{transaction.merchant || 'Unknown merchant'} <span>·</span> {formatDate(transaction.date)}</p>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (validAmount) onSave({ amount: Number(amount), categoryId })
          }}
        >
          <label className="edit-field">
            <span>Amount (₹)</span>
            <input
              min="0.01"
              onChange={(event) => setAmount(event.target.value)}
              required
              step="0.01"
              type="number"
              value={amount}
            />
          </label>
          <label className="edit-field">
            <span>Category</span>
            <select onChange={(event) => setCategoryId(event.target.value)} value={categoryId}>
              <option value="unrecognized">Unrecognized</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          {storageError && <p className="error-message" role="alert">{storageError}</p>}
          {confirmDelete ? (
            <div className="delete-confirmation">
              <p>Delete this expense from your ledger?</p>
              <div>
                <button className="secondary-button" onClick={() => setConfirmDelete(false)} type="button">Keep it</button>
                <button className="delete-confirm-button" onClick={onDelete} type="button"><Trash2 size={15} /> Delete</button>
              </div>
            </div>
          ) : (
            <div className="sheet-actions">
              <button className="delete-button" onClick={() => setConfirmDelete(true)} type="button"><Trash2 size={16} /> Delete</button>
              <button className="primary-button" disabled={!validAmount} type="submit">Save changes <Check size={16} /></button>
            </div>
          )}
        </form>
      </section>
    </div>
  )
}

function PlanScreen({ data, selectedMonth }) {
  const { monthlyIncome } = data.settings
  const month = selectedMonth
  const monthTransactions = data.transactions.filter((transaction) => transaction.date.startsWith(month))
  const [tips, setTips] = useState(null)
  const [copyStatus, setCopyStatus] = useState('')
  const [tipsSource, setTipsSource] = useState('')
  const [planLoading, setPlanLoading] = useState(false)
  const [planNotice, setPlanNotice] = useState('')
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [questionLoading, setQuestionLoading] = useState(false)
  const [questionError, setQuestionError] = useState('')
  const [questionNotice, setQuestionNotice] = useState('')
  const groups = [
    { name: 'Needs', percent: 50 },
    { name: 'Wants', percent: 30 },
    { name: 'Savings', percent: 20 },
  ]
  const statusRows = groups.map(({ name, percent }) => {
    const spent = getGroupSpend(monthTransactions, data.categories, name)
    const target = monthlyIncome * percent / 100
    const status = spent > target ? 'over target' : spent < target ? 'below target' : 'on target'
    return `${name}: ${formatCurrency(spent)} spent of ${formatCurrency(target)} (${status})`
  })

  const generatePlan = async () => {
    const fallbackTips = generatePlanTips(data.transactions, data.categories, monthlyIncome, month)
    setTips(fallbackTips)
    setTipsSource('rules')
    setPlanNotice('')
    setCopyStatus('')
    setPlanLoading(true)
    try {
      const response = await requestAi('coach', buildCoachPayload(data, month))
      if (
        response.fallback ||
        !Array.isArray(response.tips) ||
        response.tips.length !== 3 ||
        response.tips.some((tip) => typeof tip !== 'string' || !tip.includes('₹'))
      ) {
        setPlanNotice('AI is unavailable right now, so these tips use your local spending rules.')
        return
      }
      setTips(response.tips)
      setTipsSource('ai')
    } catch {
      setPlanNotice('AI is unavailable right now, so these tips use your local spending rules.')
    } finally {
      setPlanLoading(false)
    }
  }

  const askCoach = async (value) => {
    if (questionLoading) return
    setQuestion(value)
    setQuestionError('')
    setQuestionNotice('')
    setAnswer('')
    const safeQuestion = sanitizeCoachQuestion(value)
    if (!safeQuestion) {
      setQuestionError('Please ask a short question without names, account details, or pasted transaction text.')
      return
    }

    setAnswer(answerCoachQuestion(safeQuestion, data, month))
    setQuestionLoading(true)
    setQuestionNotice('Checking with AI. A local answer is shown until then.')
    try {
      const response = await requestAi('coach', buildCoachPayload(data, month, safeQuestion))
      if (!response.fallback && typeof response.answer === 'string' && response.answer.trim()) {
        setAnswer(response.answer.trim())
        setQuestionNotice('')
      } else {
        setQuestionNotice('AI is unavailable right now, so this answer uses your local spending rules.')
      }
    } catch {
      setQuestionNotice('AI is unavailable right now, so this answer uses your local spending rules.')
    } finally {
      setQuestionLoading(false)
    }
  }

  const copySummary = async () => {
    const summary = [
      `ClearSpend plan — ${formatMonth(month)}`,
      '50/30/20 status:',
      ...statusRows,
      '',
      'Tips:',
      ...tips.map((tip, index) => `${index + 1}. ${tip}`),
    ].join('\n')

    try {
      await navigator.clipboard.writeText(summary)
      setCopyStatus('Copied')
    } catch {
      setCopyStatus('We could not copy the summary. Check clipboard permissions and try again.')
    }
  }

  return (
    <>
      <div className="page-title">
        <span className="eyebrow">A SIMPLE 50 / 30 / 20 PLAN</span>
        <h1>{formatMonth(month)} plan.</h1>
        <p>Helpful next steps based on what you&apos;ve tracked in {formatMonth(month)}.</p>
      </div>
      <div className="report-actions">
        <button className="export-button" onClick={() => window.print()} type="button">
          <Printer size={15} /> Download PDF
        </button>
      </div>

      {!monthTransactions.length && (
        <div className="plan-empty-state">
          <span className="empty-icon"><Sparkles size={20} /></span>
          <p>Add expenses first to generate a plan.</p>
        </div>
      )}
      {monthTransactions.length > 0 && !tips && (
        <div className="plan-start-card">
          <span className="plan-start-icon"><Sparkles size={19} /></span>
          <p>Generate personalized ideas from this month&apos;s totals. Raw messages are never sent to AI.</p>
        </div>
      )}

      <button
        className="primary-button"
        disabled={!monthTransactions.length || planLoading}
        onClick={generatePlan}
        type="button"
      >
        <Sparkles size={18} /> {planLoading ? 'Generating plan…' : 'Generate plan'}
      </button>
      {planNotice && <p className="inline-status" role="status">{planNotice}</p>}

      {tips && (
        <>
          <section className="plan-output">
            <div className="plan-output-heading">
              <div><span className="eyebrow">{formatMonth(month).toUpperCase()}</span><h2>Your 50/30/20 snapshot</h2></div>
            </div>
            <div className="plan-status-list">
              {statusRows.map((status) => <p key={status}>{status}</p>)}
            </div>
          </section>
          <section className="plan-tips-card">
            <div className="plan-tips-heading">
              <h2>Three ideas to try</h2>
              <span className="tips-source-pill">{tipsSource === 'ai' ? 'AI coach' : 'Rule-based'}</span>
            </div>
            <ol className="plan-tips-list">
              {tips.map((tip, index) => (
                <li key={`${index}-${tip}`}>
                  <span>{index + 1}</span>
                  <p>{tip}</p>
                </li>
              ))}
            </ol>
          </section>
          <button className="copy-summary-button" onClick={copySummary} type="button">
            {copyStatus === 'Copied' ? <Check size={16} /> : <List size={16} />}
            {copyStatus === 'Copied' ? 'Copied' : 'Copy summary'}
          </button>
          {copyStatus && copyStatus !== 'Copied' && <p className="error-message" role="alert">{copyStatus}</p>}
          {copyStatus === 'Copied' && <p className="success-message" role="status">Copied</p>}
          <section className="coach-qa-card">
            <h2>Ask ClearSpend AI</h2>
            <p>Get a quick answer based on this month&apos;s totals.</p>
            <div className="coach-suggestions">
              {['Can I afford a ₹5,000 purchase?', 'Where am I overspending most?'].map((suggestion) => (
                <button
                  className="coach-suggestion-chip"
                  disabled={questionLoading}
                  key={suggestion}
                  onClick={() => askCoach(suggestion)}
                  type="button"
                >
                  {suggestion}
                </button>
              ))}
            </div>
            <form className="coach-question-form" onSubmit={(event) => {
              event.preventDefault()
              askCoach(question)
            }}>
              <label className="sr-only" htmlFor="coach-question">Ask a money question</label>
              <input
                id="coach-question"
                maxLength={300}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder="Ask a money question…"
                value={question}
              />
              <button className="coach-submit-button" disabled={!question.trim() || questionLoading} type="submit">
                {questionLoading ? 'Thinking…' : 'Ask'}
              </button>
            </form>
            {questionError && <p className="error-message" role="alert">{questionError}</p>}
            {questionNotice && <p className="inline-status" role="status">{questionNotice}</p>}
            {answer && <div className="coach-answer" role="status">{answer}</div>}
            <p className="coach-privacy-note">Only aggregated category totals are sent to AI—never your raw SMS text.</p>
          </section>
        </>
      )}
      <PrintReport data={data} month={month} transactions={monthTransactions} />
    </>
  )
}

function parseCategoryKeywords(keywords) {
  return Array.from(new Set(keywords.split(',').map((keyword) => keyword.trim().toLowerCase()).filter(Boolean)))
}

function createCategoryId() {
  const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return `custom-${id}`
}

function SettingsScreen({ data, onSaveIncome, onUpdateCategories, onLoadSample, onExport, onReset, storageError }) {
  const [income, setIncome] = useState(String(data.settings.monthlyIncome))
  const [incomeSaved, setIncomeSaved] = useState(false)
  const [newName, setNewName] = useState('')
  const [newGroup, setNewGroup] = useState('Wants')
  const [newKeywords, setNewKeywords] = useState('')
  const [categoryError, setCategoryError] = useState('')
  const [categoryAdded, setCategoryAdded] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const numericIncome = Number(income)

  const addCategory = (event) => {
    event.preventDefault()
    const name = newName.trim()
    const keywords = parseCategoryKeywords(newKeywords)
    if (!name || !keywords.length) {
      setCategoryError('Add a category name and at least one keyword.')
      return
    }
    const category = { id: createCategoryId(), name, group: newGroup, keywords, isCustom: true }
    if (onUpdateCategories([...data.categories, category])) {
      setNewName('')
      setNewKeywords('')
      setCategoryError('')
      setCategoryAdded(true)
    }
  }

  const saveCategory = (updatedCategory) => {
    const updated = data.categories.map((category) =>
      category.id === updatedCategory.id ? updatedCategory : category,
    )
    return onUpdateCategories(updated)
  }

  const deleteCategory = (id) =>
    onUpdateCategories(data.categories.filter((category) => category.id !== id))

  return (
    <>
      <div className="page-title">
        <span className="eyebrow">JUST FOR YOU</span>
        <h1>Settings</h1>
        <p>Update your budget and make categories your own.</p>
      </div>

      <form
        className="settings-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (numericIncome > 0 && onSaveIncome(numericIncome)) setIncomeSaved(true)
        }}
      >
        <label htmlFor="settings-income">Monthly take-home pay (₹)</label>
        <div className="amount-input">
          <span>₹</span>
          <input
            id="settings-income"
            inputMode="numeric"
            onChange={(event) => {
              setIncome(event.target.value.replace(/\D/g, ''))
              setIncomeSaved(false)
            }}
            value={income ? Number(income).toLocaleString('en-IN') : ''}
          />
        </div>
        <div className="privacy-card"><span className="privacy-icon"><ShieldCheck size={21} /></span><span><strong>Your data stays on this device</strong><small>No account, bank connection, or uploads.</small></span></div>
        {storageError && <p className="error-message" role="alert">{storageError}</p>}
        {incomeSaved && <p className="success-message" role="status"><Check size={15} /> Budget updated.</p>}
        <button className="primary-button" disabled={!numericIncome || numericIncome < 1} type="submit">Save changes <Check size={17} /></button>
      </form>

      <section className="category-settings-section">
        <div className="settings-section-heading">
          <div><h2>Categories</h2><p>Set the keywords ClearSpend looks for in pasted expenses.</p></div>
        </div>
        <form className="new-category-form" onSubmit={addCategory}>
          <h3>Add a custom category</h3>
          <label className="category-form-field">
            <span>Name</span>
            <input onChange={(event) => { setNewName(event.target.value); setCategoryAdded(false) }} placeholder="e.g. Gifts" value={newName} />
          </label>
          <label className="category-form-field">
            <span>Group</span>
            <select onChange={(event) => setNewGroup(event.target.value)} value={newGroup}>
              <option>Needs</option>
              <option>Wants</option>
              <option>Savings</option>
            </select>
          </label>
          <label className="category-form-field">
            <span>Keywords, separated by commas</span>
            <input onChange={(event) => { setNewKeywords(event.target.value); setCategoryAdded(false) }} placeholder="gift, present" value={newKeywords} />
          </label>
          {categoryError && <p className="error-message" role="alert">{categoryError}</p>}
          {categoryAdded && <p className="success-message" role="status"><Check size={15} /> Category added.</p>}
          <button className="category-add-button" type="submit"><Plus size={16} /> Add category</button>
        </form>

        <p className="category-settings-hint">Default categories can be renamed or have keywords added, but can&apos;t be deleted.</p>
        <div className="category-settings-list">
          {data.categories.map((category) => (
            <CategoryEditor
              category={category}
              key={category.id}
              onDelete={() => deleteCategory(category.id)}
              onSave={saveCategory}
              storageError={storageError}
            />
          ))}
        </div>
      </section>

      <div className="settings-sample-data">
        <button className="export-button" onClick={onExport} type="button"><FileDown size={15} /> Export CSV</button>
        <SampleDataButton onClick={onLoadSample} />
      </div>

      <section className="reset-section">
        <div><h2>Reset ClearSpend</h2><p>Remove your budget, categories, and transactions from this device.</p></div>
        <button className="reset-data-button" onClick={() => setConfirmReset(true)} type="button"><Trash2 size={16} /> Reset all data</button>
      </section>

      {confirmReset && (
        <div className="sheet-backdrop" onClick={() => setConfirmReset(false)}>
          <section
            aria-labelledby="reset-title"
            aria-modal="true"
            className="reset-confirm-dialog"
            onClick={(event) => event.stopPropagation()}
            role="alertdialog"
          >
            <span className="reset-dialog-icon"><Trash2 size={20} /></span>
            <h2 id="reset-title">Reset all data?</h2>
            <p>Your income, categories, and transactions will be removed from this device. This can&apos;t be undone.</p>
            {storageError && <p className="error-message" role="alert">{storageError}</p>}
            <div className="reset-dialog-actions">
              <button className="secondary-button" onClick={() => setConfirmReset(false)} type="button">Cancel</button>
              <button className="delete-confirm-button" onClick={onReset} type="button">Reset all data</button>
            </div>
          </section>
        </div>
      )}

      <div className="settings-faq">
        <h2>Good to know</h2>
        {faqs.map(([question, answer]) => <details className="faq-item" key={question}><summary>{question}<ChevronDown size={16} /></summary><p>{answer}</p></details>)}
      </div>
    </>
  )
}

function CategoryEditor({ category, onSave, onDelete, storageError }) {
  const [name, setName] = useState(category.name)
  const [group, setGroup] = useState(category.group)
  const [keywords, setKeywords] = useState(category.keywords.join(', '))
  const [saved, setSaved] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState('')

  const handleSave = (event) => {
    event.preventDefault()
    const cleanName = name.trim()
    const cleanKeywords = parseCategoryKeywords(keywords)
    if (!cleanName || !cleanKeywords.length) {
      setError('A name and at least one keyword are required.')
      return
    }
    const updatedCategory = {
      ...category,
      name: cleanName,
      keywords: cleanKeywords,
      ...(category.isCustom ? { group } : {}),
    }
    if (onSave(updatedCategory)) {
      setError('')
      setSaved(true)
    }
  }

  return (
    <details className="category-editor">
      <summary>
        <span className="category-editor-name">{category.name}</span>
        <span className={`category-group-badge ${category.group.toLowerCase()}`}>{category.group}</span>
        <ChevronDown size={15} />
      </summary>
      <form className="category-editor-form" onSubmit={handleSave}>
        <label className="category-form-field">
          <span>Name</span>
          <input onChange={(event) => { setName(event.target.value); setSaved(false) }} value={name} />
        </label>
        {category.isCustom && (
          <label className="category-form-field">
            <span>Group</span>
            <select onChange={(event) => setGroup(event.target.value)} value={group}>
              <option>Needs</option>
              <option>Wants</option>
              <option>Savings</option>
            </select>
          </label>
        )}
        <label className="category-form-field">
          <span>Keywords, separated by commas</span>
          <input onChange={(event) => { setKeywords(event.target.value); setSaved(false) }} value={keywords} />
        </label>
        {!category.isCustom && <small className="default-category-note">Default category · cannot be deleted</small>}
        {error && <p className="error-message" role="alert">{error}</p>}
        {storageError && <p className="error-message" role="alert">{storageError}</p>}
        {saved && <p className="success-message" role="status"><Check size={14} /> Category saved.</p>}
        <div className="category-editor-actions">
          {category.isCustom && !confirmDelete && (
            <button className="delete-button" onClick={() => setConfirmDelete(true)} type="button"><Trash2 size={14} /> Delete</button>
          )}
          {category.isCustom && confirmDelete && (
            <>
              <span className="delete-prompt">Delete this category?</span>
              <button className="secondary-button" onClick={() => setConfirmDelete(false)} type="button">Keep it</button>
              <button className="delete-confirm-button" onClick={onDelete} type="button">Delete</button>
            </>
          )}
          <button className="category-save-button" type="submit">Save category</button>
        </div>
      </form>
    </details>
  )
}

export default App

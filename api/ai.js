const MODEL_DEFAULT = 'gemini-2.5-flash-lite'
const MAX_REQUESTS_PER_MINUTE = 30
const requestWindows = new Map()

function sendJson(res, statusCode, body) {
  return res.status(statusCode).json(body)
}

function fallback(reason, message) {
  return { fallback: true, reason, message }
}

function takeRateLimit(req) {
  const forwardedFor = req.headers?.['x-forwarded-for']
  const ip = String(req.headers?.['x-real-ip'] ?? forwardedFor ?? 'unknown').split(',')[0].trim()
  const now = Date.now()
  const current = requestWindows.get(ip)

  if (!current || now - current.startedAt >= 60_000) {
    if (requestWindows.size > 1000) {
      for (const [address, window] of requestWindows) {
        if (now - window.startedAt >= 60_000) requestWindows.delete(address)
      }
    }
    requestWindows.set(ip, { startedAt: now, count: 1 })
    return true
  }

  current.count += 1
  return current.count <= MAX_REQUESTS_PER_MINUTE
}

function parseRequestBody(body) {
  if (typeof body === 'string') return JSON.parse(body)
  return body
}

function validText(value, maxLength) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= maxLength
}

function safeNumber(value) {
  const number = Number(value)
  return Number.isFinite(number) && number >= 0 ? number : null
}

function sanitizeQuestion(value) {
  if (value === undefined || value === null || value === '') return ''
  if (!validText(value, 300)) return null
  const question = value.trim()
  const containsSensitiveContent =
    /(?:\b(?:debited|credited|paid|spent|received|sent|upi|transaction|txn|ifsc|otp|account|card|bank sms)\b|\bINR\s*\d|\bRs\.?\s*\d|\b\d{8,}\b|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|(?:\d[ -]?){13,19})/i.test(question)
  if (containsSensitiveContent) return null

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

function validateCategorizePayload(payload) {
  if (!Array.isArray(payload?.items) || !Array.isArray(payload?.categories)) return null
  if (payload.items.length < 1 || payload.items.length > 40) return null
  if (payload.categories.length < 1 || payload.categories.length > 100) return null

  if (!payload.items.every((item) => validText(item, 140))) return null
  if (!payload.categories.every((category) =>
    validText(category?.name, 80) &&
    ['Needs', 'Wants', 'Savings'].includes(category.group),
  )) return null
  const items = payload.items.map((merchant) => merchant.trim())
  const categories = payload.categories.map(({ name, group }) => ({ name: name.trim(), group }))
  return { items, categories }
}

function validateCoachPayload(payload) {
  const monthlyIncome = safeNumber(payload?.monthlyIncome)
  const daysElapsed = safeNumber(payload?.daysElapsed)
  const daysInMonth = safeNumber(payload?.daysInMonth)
  if (
    monthlyIncome === null ||
    daysElapsed === null ||
    daysInMonth === null ||
    daysInMonth < 28 ||
    daysInMonth > 31 ||
    daysElapsed < 1 ||
    daysElapsed > daysInMonth
  ) return null

  const groups = {}
  for (const group of ['needs', 'wants', 'savings']) {
    const spent = safeNumber(payload[group]?.spent)
    const target = safeNumber(payload[group]?.target)
    if (spent === null || target === null) return null
    groups[group] = { spent, target }
  }

  const topWantsCategories = Array.isArray(payload.topWantsCategories)
    ? payload.topWantsCategories.slice(0, 3).map((category, index) => ({
      label: `Wants category ${index + 1}`,
      spent: safeNumber(category?.spent) ?? 0,
      count: Math.max(0, Math.floor(safeNumber(category?.count) ?? 0)),
    }))
    : []
  const topFrequentMerchants = Array.isArray(payload.topFrequentMerchants)
    ? payload.topFrequentMerchants.slice(0, 3).map((merchant, index) => ({
      label: `Merchant ${index + 1}`,
      count: Math.max(0, Math.floor(safeNumber(merchant?.count) ?? 0)),
      total: safeNumber(merchant?.total) ?? 0,
    }))
    : []
  const userQuestion = sanitizeQuestion(payload.userQuestion)
  if (userQuestion === null) return null

  return {
    monthlyIncome,
    daysElapsed: Math.floor(daysElapsed),
    daysInMonth: Math.floor(daysInMonth),
    ...groups,
    topWantsCategories,
    topFrequentMerchants,
    ...(userQuestion ? { userQuestion } : {}),
  }
}

function responseText(data) {
  return data?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? '')
    .join('')
    .trim()
}

function parseModelJson(text) {
  if (!text) return null
  const cleaned = text.replace(/^```(?:json)?\s*|\s*```$/gi, '').trim()
  try {
    return JSON.parse(cleaned)
  } catch {
    return null
  }
}

async function callGemini(action, payload) {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return { fallback: true, reason: 'missing_api_key' }

  const model = process.env.GEMINI_MODEL || MODEL_DEFAULT
  if (!/^[a-zA-Z0-9._-]+$/.test(model)) {
    return { fallback: true, reason: 'invalid_model_configuration' }
  }

  const categorize = action === 'categorize'
  const systemPrompt = categorize
    ? 'You classify merchant names into one of the supplied personal-finance categories. Never invent categories. Return only valid JSON with this shape: {"results":[{"index":0,"categoryName":"exact supplied category name","cleanMerchant":"short readable merchant name","reason":"brief reason"}]}. Include one result per input merchant.'
    : payload.userQuestion
      ? 'You are a concise personal-finance coach. Answer the userQuestion directly using only the supplied anonymized monthly totals. Do not ask for or infer identity, account, transaction, or SMS details. Return only JSON: {"answer":"one or two short sentences"}'
      : 'You are a practical personal-finance coach. Use only the supplied anonymized monthly totals. Return exactly three concrete action tips, each including a specific Indian rupee amount (₹). Use generic labels such as "your top Wants category"; do not infer merchant names, identity, accounts, or transactions. Return only JSON: {"tips":["tip 1","tip 2","tip 3"]}.'

  const requestBody = categorize
    ? {
      merchants: payload.items.map((merchant, index) => ({ index, merchant })),
      categories: payload.categories,
    }
    : payload
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 20_000)

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: controller.signal,
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: JSON.stringify(requestBody) }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.2,
            maxOutputTokens: 1400,
          },
        }),
      },
    )
    if (response.status === 429) return { fallback: true, reason: 'rate_limited' }
    if (!response.ok) return { fallback: true, reason: 'upstream_error' }

    const modelResponse = await response.json()
    const parsed = parseModelJson(responseText(modelResponse))
    if (!parsed) return { fallback: true, reason: 'invalid_model_response' }

    if (!categorize) {
      if (payload.userQuestion) {
        if (!validText(parsed.answer, 900)) return { fallback: true, reason: 'invalid_model_response' }
        return { fallback: false, answer: parsed.answer.trim() }
      }
      if (
        !Array.isArray(parsed.tips) ||
        parsed.tips.length !== 3 ||
        parsed.tips.some((tip) => !validText(tip, 300) || !tip.includes('₹'))
      ) return { fallback: true, reason: 'invalid_model_response' }
      return { fallback: false, tips: parsed.tips.map((tip) => tip.trim()) }
    }

    if (!Array.isArray(parsed.results)) return { fallback: true, reason: 'invalid_model_response' }
    const allowedCategoryNames = new Map(
      payload.categories.map((category) => [category.name.toLowerCase(), category.name]),
    )
    const results = parsed.results.flatMap((result) => {
      const index = Number(result.index)
      if (!Number.isInteger(index) || index < 0 || index >= payload.items.length) return []
      const categoryName = allowedCategoryNames.get(String(result.categoryName).toLowerCase())
      if (!categoryName) return []
      return [{
        index,
        categoryName,
        cleanMerchant: validText(result.cleanMerchant, 100) ? result.cleanMerchant.trim() : payload.items[index],
        reason: validText(result.reason, 180) ? result.reason.trim() : 'Matched from the merchant name.',
      }]
    })
    if (!results.length) return { fallback: true, reason: 'invalid_model_response' }
    return { fallback: false, results }
  } catch (error) {
    return {
      fallback: true,
      reason: error?.name === 'AbortError' ? 'timeout' : 'upstream_unavailable',
    }
  } finally {
    clearTimeout(timeout)
  }
}

export async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return sendJson(res, 405, fallback('method_not_allowed'))
  }
  if (!takeRateLimit(req)) {
    return sendJson(res, 429, fallback('rate_limited'))
  }

  let body
  try {
    body = parseRequestBody(req.body)
  } catch {
    return sendJson(res, 400, fallback('invalid_json'))
  }
  if (new TextEncoder().encode(JSON.stringify(body ?? {})).length > 32_768) {
    return sendJson(res, 413, fallback('request_too_large'))
  }
  if (!body || !['categorize', 'coach'].includes(body.action)) {
    return sendJson(res, 400, fallback('invalid_action'))
  }

  const payload = body.action === 'categorize'
    ? validateCategorizePayload(body.payload)
    : validateCoachPayload(body.payload)
  if (!payload) return sendJson(res, 400, fallback('invalid_payload'))

  const result = await callGemini(body.action, payload)
  return sendJson(res, result.reason === 'rate_limited' ? 429 : 200, result)
}

export default handler

export function normalizeMerchant(text) {
  return String(text).toLowerCase().trim().replace(/\s+/g, ' ')
}

export function categorizeMerchant(text, categories, learnedRules = {}) {
  const normalizedText = normalizeMerchant(text)
  const matches = categories
    .flatMap((category) =>
      category.keywords.map((keyword) => ({
        categoryId: category.id,
        keyword: keyword.toLowerCase(),
      })),
    )
    .filter(({ keyword }) => keyword && normalizedText.includes(keyword))
    .sort((a, b) => b.keyword.length - a.keyword.length)

  const keywordCategoryId = matches[0]?.categoryId
  const learnedCategoryId = Object.hasOwn(learnedRules, normalizedText)
    ? learnedRules[normalizedText]
    : null
  if (
    learnedCategoryId === 'unrecognized' ||
    categories.some((category) => category.id === learnedCategoryId)
  ) {
    return learnedCategoryId
  }
  return keywordCategoryId ?? 'unrecognized'
}

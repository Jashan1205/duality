export const CURRENCIES = {
  USD: { code: 'USD', symbol: '$', rate: 1, label: 'USD ($)' },
  INR: { code: 'INR', symbol: '₹', rate: 92, label: 'INR (₹)' },
  EUR: { code: 'EUR', symbol: '€', rate: 0.92, label: 'EUR (€)' },
  GBP: { code: 'GBP', symbol: '£', rate: 0.77, label: 'GBP (£)' },
  JPY: { code: 'JPY', symbol: '¥', rate: 159, label: 'JPY (¥)' },
  CAD: { code: 'CAD', symbol: 'C$', rate: 1.38, label: 'CAD (C$)' },
  AUD: { code: 'AUD', symbol: 'A$', rate: 1.52, label: 'AUD (A$)' },
}

export const ORIGINS = [
  'India',
  'United States',
  'United Kingdom',
  'Canada',
  'Indonesia',
  'Thailand',
  'Japan',
  'Italy',
  'Spain',
  'Portugal',
  'Greece',
  'Switzerland',
  'South Africa',
  'New Zealand',
  'Vietnam',
]

export function formatMoney(usd, code = 'USD', liveRates = null) {
  const c = CURRENCIES[code] || CURRENCIES.USD
  const rate = liveRates && typeof liveRates[code] === 'number' ? liveRates[code] : c.rate
  const val = Math.round(usd * rate)
  return `${c.symbol}${val.toLocaleString()}`
}

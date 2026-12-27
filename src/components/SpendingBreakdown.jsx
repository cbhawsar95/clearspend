import { useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatCurrency } from '../utils/format.js'

const chartPalette = ['#E8572A', '#17283F', '#51A88B', '#788596', '#D9A441', '#8786DE', '#A65C45']
const chartCurrencyFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})

function SpendingBreakdown({ categoryData, groupData, dailyData, hasSpend }) {
  const [chartView, setChartView] = useState('category')
  const spendingChartData = chartView === 'category' ? categoryData : groupData

  return (
    <>
      <div className="home-card-heading spending-breakdown-heading">
        <h2>Spending Breakdown</h2>
        <div aria-label="Chart grouping" className="chart-toggle" role="group">
          <button
            aria-pressed={chartView === 'category'}
            className={chartView === 'category' ? 'selected' : ''}
            onClick={() => setChartView('category')}
            type="button"
          >By Category</button>
          <button
            aria-pressed={chartView === 'groups'}
            className={chartView === 'groups' ? 'selected' : ''}
            onClick={() => setChartView('groups')}
            type="button"
          >50/30/20</button>
        </div>
      </div>
      <div className="spending-charts">
        <section className="chart-panel">
          <h3>{chartView === 'category' ? 'By category' : '50/30/20'}</h3>
          {hasSpend ? (
            <>
              <div className="donut-chart">
                <ResponsiveContainer width="100%" height={210}>
                  <PieChart>
                    <Pie
                      data={spendingChartData}
                      dataKey="amount"
                      nameKey="name"
                      innerRadius="56%"
                      outerRadius="82%"
                      paddingAngle={2}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {spendingChartData.map((entry, index) => (
                        <Cell fill={chartPalette[index % chartPalette.length]} key={entry.name} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => chartCurrencyFormatter.format(Number(value))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="chart-legend">
                {spendingChartData.map((entry, index) => (
                  <div className="chart-legend-item" key={entry.name}>
                    <span style={{ backgroundColor: chartPalette[index % chartPalette.length] }} />
                    <span>{entry.name}</span>
                    <strong>{formatCurrency(entry.amount)}</strong>
                  </div>
                ))}
              </div>
            </>
          ) : <p className="chart-empty">No spending to chart for this month.</p>}
        </section>
        <section className="chart-panel">
          <h3>Daily spending</h3>
          {hasSpend ? (
            <div className="daily-chart">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={dailyData} margin={{ top: 8, right: 5, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#edf0f3" vertical={false} />
                  <XAxis
                    dataKey="day"
                    interval="preserveStartEnd"
                    tick={{ fill: '#8994a2', fontSize: 9 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    width={48}
                    tickFormatter={(value) => chartCurrencyFormatter.format(Number(value))}
                    tick={{ fill: '#8994a2', fontSize: 9 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip formatter={(value) => chartCurrencyFormatter.format(Number(value))} />
                  <Bar dataKey="amount" fill="#E8572A" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : <p className="chart-empty">No daily spending to chart for this month.</p>}
        </section>
      </div>
    </>
  )
}

export default SpendingBreakdown

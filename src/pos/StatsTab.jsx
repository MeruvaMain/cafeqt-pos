import { useEffect, useState } from 'react'
import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import { rpc } from '../lib/supabase'
import { addDays, addMonths, C, d, growth, money, num, period, startOfMonth, startOfWeek, vnd } from '../lib/format'
import { Card, Empty, Segmented, Spinner, Stat, useAction } from '../components/ui'
import { axisProps, barRadius, grid, moneyTooltip, plainTooltip, xAxis, yMoney } from '../components/charts'

const sum = (rows, k) => rows.reduce((s, r) => s + Number(r[k] || 0), 0)

export default function StatsTab({ branch }) {
  const [pkey, setPkey] = useState('today')
  const [cur, setCur] = useState(null)
  const [hist, setHist] = useState('week')
  const [histRows, setHistRows] = useState(null)
  const [run] = useAction()

  useEffect(() => {
    setCur(null)
    const p = period(pkey)
    run(async () => {
      const a = { p_from: p.from.toISOString(), p_to: p.to.toISOString(), p_branch: branch.id }
      const [sales, prev, top, hourly] = await Promise.all([
        rpc('report_sales', { ...a, p_bucket: 'day' }),
        rpc('report_sales', { p_from: p.prevFrom.toISOString(), p_to: p.prevTo.toISOString(), p_bucket: 'day', p_branch: branch.id }),
        rpc('report_top_items', a),
        rpc('report_hourly', a),
      ])
      setCur({ p, sales, prev, top: top.sort((x, y) => y.cups - x.cups).slice(0, 8), hourly })
    })
  }, [pkey, branch.id, run])

  useEffect(() => {
    setHistRows(null)
    const now = new Date()
    const from = hist === 'week' ? addDays(startOfWeek(now), -7 * 11) : addMonths(startOfMonth(now), -11)
    run(async () => {
      const rows = await rpc('report_sales', { p_from: from.toISOString(), p_to: addDays(now, 1).toISOString(), p_bucket: hist, p_branch: branch.id })
      setHistRows(rows.map((r) => ({
        ...r,
        label: hist === 'week' ? `Tuần ${d(r.bucket)}` : `T${new Date(r.bucket).getMonth() + 1}/${new Date(r.bucket).getFullYear()}`,
        revenue: Number(r.revenue), avg: r.order_count ? Number(r.revenue) / r.order_count : 0,
      })))
    })
  }, [hist, branch.id, run])

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <h2 className="text-lg font-bold mr-auto">{branch.name} – đường {branch.street}</h2>
        <Segmented value={pkey} onChange={setPkey} options={[
          { value: 'today', label: 'Hôm nay' }, { value: 'week', label: 'Tuần này' },
          { value: 'month', label: 'Tháng này' }, { value: '30d', label: '30 ngày' },
        ]} />
      </div>

      {!cur ? <Spinner /> : (() => {
        const rev = sum(cur.sales, 'revenue'), orders = sum(cur.sales, 'order_count'), cups = sum(cur.sales, 'cups')
        const pRev = sum(cur.prev, 'revenue'), pOrders = sum(cur.prev, 'order_count')
        const daily = cur.sales.map((r) => ({ label: d(r.bucket), revenue: Number(r.revenue) }))
        return (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Stat label="Doanh thu" value={vnd(rev)} trend={growth(rev, pRev)} sub="so với kỳ trước" />
              <Stat label="Số đơn" value={num(orders)} trend={growth(orders, pOrders)} />
              <Stat label="Số ly bán" value={num(cups)} />
              <Stat label="Trung bình / đơn" value={vnd(orders ? rev / orders : 0)} />
            </div>
            <div className="grid lg:grid-cols-2 gap-4">
              {pkey !== 'today' && (
                <Card title="Doanh thu theo ngày">
                  {daily.length ? (
                    <ResponsiveContainer width="100%" height={240}>
                      <BarChart data={daily}>{grid}{xAxis('label')}{yMoney}{moneyTooltip()}
                        <Bar dataKey="revenue" name="Doanh thu" fill={C.in} radius={barRadius} maxBarSize={28} />
                      </BarChart>
                    </ResponsiveContainer>
                  ) : <Empty />}
                </Card>
              )}
              <Card title="Giờ cao điểm (doanh thu theo giờ)">
                {cur.hourly.length ? (
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={cur.hourly.map((h) => ({ label: `${h.hour}h`, revenue: Number(h.revenue), orders: h.order_count }))}>
                      {grid}{xAxis('label')}{yMoney}{moneyTooltip()}
                      <Bar dataKey="revenue" name="Doanh thu" fill={C.in} radius={barRadius} maxBarSize={24} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : <Empty />}
              </Card>
              <Card title="Món bán chạy (số ly)">
                {cur.top.length ? (
                  <ResponsiveContainer width="100%" height={Math.max(160, cur.top.length * 34)}>
                    <BarChart layout="vertical" data={cur.top.map((t) => ({ name: t.name, cups: Number(t.cups) }))} margin={{ left: 20 }}>
                      {grid}
                      <XAxis type="number" hide /><YAxis type="category" dataKey="name" {...axisProps} width={110} />
                      {plainTooltip((v) => [`${num(v)} ly`, 'Số ly'])}
                      <Bar dataKey="cups" fill={C.in} radius={[0, 4, 4, 0]} maxBarSize={22} label={{ position: 'right', fontSize: 12, fill: '#57534e' }} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : <Empty />}
              </Card>
            </div>
          </>
        )
      })()}

      <Card title="Thống kê hằng tuần / hằng tháng" actions={
        <Segmented value={hist} onChange={setHist} options={[{ value: 'week', label: '12 tuần' }, { value: 'month', label: '12 tháng' }]} />
      }>
        {!histRows ? <Spinner /> : histRows.length === 0 ? <Empty /> : (
          <>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={histRows}>{grid}{xAxis('label')}{yMoney}{moneyTooltip()}
                <Bar dataKey="revenue" name="Doanh thu" fill={C.in} radius={barRadius} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
            <div className="overflow-x-auto mt-3">
              <table className="w-full text-sm">
                <thead className="text-stone-500 text-left"><tr><th className="py-1">Kỳ</th><th className="text-right">Doanh thu</th><th className="text-right">Đơn</th><th className="text-right">Ly</th><th className="text-right">TB/đơn</th><th className="text-right">So với kỳ trước</th></tr></thead>
                <tbody>
                  {[...histRows].reverse().map((r, i, arr) => {
                    const prev = arr[i + 1]
                    const g = prev ? growth(r.revenue, prev.revenue) : null
                    return (
                      <tr key={r.bucket} className="border-t">
                        <td className="py-1.5">{r.label}</td>
                        <td className="text-right num">{vnd(r.revenue)}</td>
                        <td className="text-right num">{num(r.order_count)}</td>
                        <td className="text-right num">{num(r.cups)}</td>
                        <td className="text-right num">{money(r.avg)}</td>
                        <td className={`text-right num ${g === null ? '' : g >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {g === null ? '–' : `${g >= 0 ? '▲' : '▼'} ${Math.abs(g * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%`}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>
    </div>
  )
}

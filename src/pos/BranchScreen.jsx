import { useEffect, useRef, useState } from 'react'
import { BarChart3, Check, MapPin, Wallet } from 'lucide-react'
import { BRANCH_COLORS } from '../lib/format'
import { Button, Tabs } from '../components/ui'
import StatsTab from './StatsTab'
import ShiftTab from './ShiftTab'

// Vuốt ngang để chọn chi nhánh (scroll-snap), bấm "Chọn" để dùng chi nhánh đó trên máy này
export default function BranchScreen({ branches, branch, onPick, onDone }) {
  const ref = useRef(null)
  const [idx, setIdx] = useState(() => Math.max(0, branches.findIndex((b) => b.id === branch?.id)))
  const [tab, setTab] = useState('stats')
  const viewing = branches[idx]

  useEffect(() => {
    const el = ref.current?.children[idx]
    el?.scrollIntoView({ inline: 'center', block: 'nearest' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onScroll = () => {
    const el = ref.current
    if (!el) return
    const center = el.scrollLeft + el.clientWidth / 2
    let best = 0, dist = Infinity
    ;[...el.children].forEach((c, i) => { const d = Math.abs(c.offsetLeft + c.clientWidth / 2 - center); if (d < dist) { dist = d; best = i } })
    setIdx(best)
  }
  const scrollTo = (i) => ref.current?.children[i]?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-end justify-between mb-2 px-1">
          <div>
            <h2 className="text-xl font-extrabold text-bean-900">Chọn chi nhánh</h2>
            <p className="text-sm text-stone-500">Vuốt ngang để xem các chi nhánh bạn được phép. Máy này sẽ nhớ lựa chọn.</p>
          </div>
        </div>
        <div ref={ref} onScroll={onScroll}
          className="flex gap-4 overflow-x-auto snap-x snap-mandatory no-scrollbar py-3 -mx-3 sm:-mx-5" style={{ paddingInline: "calc(50% - min(41vw, 170px))" }}>
          {branches.map((b, i) => {
            const active = b.id === branch?.id
            const color = BRANCH_COLORS[i % BRANCH_COLORS.length]
            return (
              <div key={b.id} onClick={() => scrollTo(i)}
                className={`snap-center shrink-0 w-[min(82vw,340px)] rounded-3xl p-5 transition cursor-pointer select-none ${i === idx ? 'scale-100 shadow-lift' : 'scale-95 opacity-60 shadow-soft'} ${active ? 'bg-bean-900 text-white' : 'bg-white text-bean-900 border border-bean-100'}`}>
                <div className="flex items-start gap-3">
                  <span className="w-11 h-11 rounded-2xl grid place-items-center text-white shrink-0" style={{ background: color }}><MapPin size={22} /></span>
                  <div className="min-w-0">
                    <div className="font-extrabold text-lg truncate">{b.name}</div>
                    <div className={`text-sm ${active ? 'text-bean-200' : 'text-stone-500'}`}>{b.address || `Đường ${b.street}`}</div>
                  </div>
                </div>
                <div className="mt-6 flex items-center justify-between gap-2 flex-wrap">
                  <span className={`text-xs ${active ? 'text-bean-200' : 'text-stone-400'}`}>{b.opened_on ? `Mở từ ${new Date(b.opened_on).toLocaleDateString('vi-VN')}` : ''}</span>
                  {active
                    ? <span className="flex items-center gap-1 text-sm font-semibold text-emerald-300"><Check size={16} /> Đang dùng</span>
                    : <Button size="sm" variant="accent" onClick={(e) => { e.stopPropagation(); onPick(b.id); onDone() }}>Chọn chi nhánh này</Button>}
                </div>
              </div>
            )
          })}
        </div>
        {branches.length > 1 && (
          <div className="flex justify-center gap-1.5">
            {branches.map((b, i) => (
              <button key={b.id} onClick={() => scrollTo(i)} aria-label={b.name}
                className={`h-2 rounded-full transition-all ${i === idx ? 'w-6 bg-bean-800' : 'w-2 bg-bean-200'}`} />
            ))}
          </div>
        )}
      </div>

      {viewing && viewing.id === branch?.id && (
        <div className="space-y-4">
          <Tabs value={tab} onChange={setTab} className="w-fit" tabs={[
            { key: 'stats', label: 'Thống kê', icon: BarChart3 },
            { key: 'shift', label: 'Chốt ca', icon: Wallet },
          ]} />
          {tab === 'stats' ? <StatsTab branch={branch} /> : <ShiftTab branch={branch} />}
        </div>
      )}
    </div>
  )
}

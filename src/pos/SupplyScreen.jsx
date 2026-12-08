import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Check, ChevronRight, ClipboardCheck, ClipboardList, History, Minus, Plus, ShoppingCart, Trash2, Truck } from 'lucide-react'
import { must, rpc, supabase } from '../lib/supabase'
import { dt, packs, qty } from '../lib/format'
import { Badge, Button, Chips, Empty, Field, Modal, NumberInput, Spinner, useAction } from '../components/ui'
import { StockLine, stockRows } from '../components/stock'
import { REQ_STATUS } from '../lib/constants'

// Nguyên liệu: 1 màn duy nhất
//  - trên cùng: hàng đang giao tới (bấm để kiểm nhận)
//  - danh sách tồn kho, mục sắp hết lên đầu; bấm +/- để đặt thêm ngay trên dòng
//  - dưới: Kiểm kê · Báo hủy · Phiếu đã gửi
export default function SupplyScreen({ branch }) {
  const [data, setData] = useState(null)
  const [cart, setCart] = useState({})
  const [filter, setFilter] = useState('need')
  const [modal, setModal] = useState(null)   // 'confirm' | 'count' | 'waste' | 'history' | shipment
  const [note, setNote] = useState('')
  const [run, busy] = useAction()

  const load = useCallback(async () => {
    const [ings, inv, recipes, settings, ships, reqs] = await Promise.all([
      must(supabase.from('ingredients').select('*').eq('active', true).order('name')),
      must(supabase.from('inventory').select('*').eq('branch_id', branch.id)),
      must(supabase.from('recipes').select('ingredient_id,quantity')),
      must(supabase.from('app_settings').select('overdue_hours').single()),
      must(supabase.from('shipments').select('*, shipment_items(*)').eq('branch_id', branch.id).eq('status', 'shipped').order('shipped_at')),
      must(supabase.from('supply_requests').select('*, supply_request_items(*)').eq('branch_id', branch.id).order('created_at', { ascending: false }).limit(30)),
    ])
    setData({ ings, inv, recipes, settings, ships, reqs })
  }, [branch.id])
  useEffect(() => {
    run(load)
    // tự làm mới để thấy hàng quản trị vừa giao (giỏ đặt hàng không bị mất)
    const t = setInterval(() => { if (!document.hidden) load().catch(() => {}) }, 15000)
    const onFocus = () => load().catch(() => {})
    window.addEventListener('focus', onFocus)
    return () => { clearInterval(t); window.removeEventListener('focus', onFocus) }
  }, [load, run])

  const rows = useMemo(() => (data ? stockRows(data.ings, data.inv, data.recipes) : []), [data])
  const need = rows.filter((r) => r.status !== 'ok')
  useEffect(() => { if (data && !need.length) setFilter('all') }, [data, need.length])

  if (!data) return <Spinner />
  const ingById = Object.fromEntries(data.ings.map((i) => [i.id, i]))
  const pendingReqs = data.reqs.filter((r) => r.status === 'pending').length
  const lines = rows.filter((r) => cart[r.id] > 0)
  const set = (id, n) => setCart((c) => { const x = { ...c }; if (n > 0) x[id] = n; else delete x[id]; return x })
  const shown = filter === 'need' ? need : rows
  const close = () => setModal(null)
  const done = async () => { setModal(null); await load() }

  const submit = () => run(async () => {
    await rpc('create_supply_request', {
      p_branch: branch.id, p_note: note || null,
      p_items: lines.map((r) => ({ ingredient_id: r.id, quantity: cart[r.id] * Number(r.pack_size) })),
    })
    setCart({}); setNote(''); setModal(null)
    await load()
  }, 'Đã gửi phiếu đặt nguyên liệu lên quản lý')

  return (
    <div className="max-w-3xl mx-auto space-y-4 pb-28">
      {/* Hàng đang giao tới */}
      {data.ships.map((s) => {
        const late = (Date.now() - new Date(s.shipped_at)) / 36e5 > data.settings.overdue_hours
        return (
          <button key={s.id} onClick={() => setModal(s)}
            className="w-full text-left bg-sky-600 text-white rounded-2xl p-4 shadow-lift flex items-center gap-3 active:scale-[.99] transition">
            <span className="w-11 h-11 rounded-xl bg-white/15 grid place-items-center"><Truck /></span>
            <div className="mr-auto">
              <div className="font-bold">Có hàng giao tới – bấm để kiểm nhận</div>
              <div className="text-sm text-sky-100">{s.shipment_items.length} mặt hàng · gửi {dt(s.shipped_at)}{late ? ' · đã quá hạn' : ''}</div>
            </div>
            <ChevronRight />
          </button>
        )
      })}

      {/* Tồn kho + đặt hàng */}
      <div className="bg-white rounded-2xl border border-bean-100 shadow-soft">
        <div className="px-4 pt-4 flex items-center gap-2 flex-wrap">
          <h2 className="font-bold text-bean-900 mr-auto">Tồn kho · {branch.name}</h2>
          <div className="flex bg-bean-50 rounded-xl p-1">
            {[['need', `Cần đặt (${need.length})`], ['all', `Tất cả (${rows.length})`]].map(([v, l]) => (
              <button key={v} onClick={() => setFilter(v)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold ${filter === v ? 'bg-white shadow-sm text-bean-900' : 'text-stone-500'}`}>{l}</button>
            ))}
          </div>
        </div>
        {filter === 'need' && need.length > 0 && (
          <div className="px-4 pt-3">
            <button className="text-sm font-semibold text-crema" onClick={() => setCart((c) => ({ ...c, ...Object.fromEntries(need.map((r) => [r.id, r.suggestPacks])) }))}>
              + Tự điền số lượng gợi ý cho {need.length} mục
            </button>
          </div>
        )}
        <div className="px-4 divide-y divide-bean-100">
          {shown.length ? shown.map((r) => <StockLine key={r.id} r={r} right={<Stepper value={cart[r.id] ?? 0} onChange={(v) => set(r.id, v)} unit={r.pack_name} />} />)
            : <Empty icon={Check}>Không có mục nào sắp hết</Empty>}
        </div>
        <div className="p-3 grid grid-cols-3 gap-2 border-t border-bean-100">
          <QuickBtn icon={ClipboardList} label="Kiểm kê" onClick={() => setModal('count')} />
          <QuickBtn icon={Trash2} label="Báo hủy" onClick={() => setModal('waste')} />
          <QuickBtn icon={History} label="Phiếu đã gửi" badge={pendingReqs} onClick={() => setModal('history')} />
        </div>
      </div>

      {lines.length > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-20 p-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
          <div className="max-w-3xl mx-auto bg-bean-900 text-white rounded-2xl shadow-lift p-3 pl-5 flex items-center gap-3 animate-slideup">
            <ShoppingCart size={20} />
            <div className="mr-auto text-sm"><b>{lines.length}</b> mặt hàng cần đặt</div>
            <Button variant="accent" onClick={() => setModal('confirm')}>Gửi phiếu</Button>
          </div>
        </div>
      )}

      <Modal open={modal === 'confirm'} onClose={close} title="Phiếu đặt nguyên liệu"
        footer={<><Button variant="secondary" onClick={close}>Sửa tiếp</Button><Button disabled={busy || !lines.length} onClick={submit} icon={Truck}>Gửi lên quản lý</Button></>}>
        <div className="divide-y divide-bean-100 mb-4">
          {lines.map((r) => (
            <div key={r.id} className="py-2.5 flex items-center gap-3">
              <div className="mr-auto">
                <div className="font-semibold">{r.name}</div>
                <div className="text-xs text-stone-500">= {qty(cart[r.id] * r.pack_size, r.unit)}</div>
              </div>
              <Stepper value={cart[r.id]} onChange={(v) => set(r.id, v)} unit={r.pack_name} />
            </div>
          ))}
        </div>
        <Field label="Ghi chú (không bắt buộc)"><input className="w-full" value={note} onChange={(e) => setNote(e.target.value)} placeholder="VD: cuối tuần đông khách" /></Field>
      </Modal>
      <Modal open={!!modal?.id} onClose={close} title="Kiểm nhận hàng">
        {modal?.id && <ShipmentChecklist s={modal} ingById={ingById} onDone={done} />}
      </Modal>
      <Modal open={modal === 'history'} onClose={close} title="Phiếu đặt đã gửi"><HistoryList reqs={data.reqs} ingById={ingById} /></Modal>
      <CountModal open={modal === 'count'} rows={rows} branch={branch} onClose={close} onDone={done} />
      <WasteModal open={modal === 'waste'} rows={rows} branch={branch} onClose={close} onDone={done} />
    </div>
  )
}

function QuickBtn({ icon: Icon, label, onClick, badge }) {
  return (
    <button onClick={onClick} className="relative rounded-xl py-2.5 flex flex-col items-center gap-1 text-sm font-semibold text-bean-700 hover:bg-bean-50">
      <Icon size={20} className="text-crema" />{label}
      {badge > 0 && <span className="absolute top-1 right-3 bg-amber-500 text-white text-[10px] rounded-full px-1.5">{badge}</span>}
    </button>
  )
}

function Stepper({ value, onChange, unit }) {
  return (
    <div className="flex items-center gap-1">
      <button onClick={() => onChange(Math.max(0, value - 1))} disabled={!value} className="w-9 h-9 rounded-xl grid place-items-center bg-bean-100 text-bean-800 disabled:opacity-40 active:scale-95"><Minus size={16} /></button>
      <div className="w-14 text-center leading-tight">
        <div className="font-bold num">{value}</div>
        <div className="text-[10px] text-stone-400 truncate">{unit}</div>
      </div>
      <button onClick={() => onChange(value + 1)} className="w-9 h-9 rounded-xl grid place-items-center bg-bean-900 text-white active:scale-95"><Plus size={16} /></button>
    </div>
  )
}

// ---------- Nhận hàng: checklist từng mặt hàng ----------
function ShipmentChecklist({ s, ingById, onDone }) {
  const [checked, setChecked] = useState({})
  const [actual, setActual] = useState({})
  const [note, setNote] = useState('')
  const [run, busy] = useAction()
  const items = s.shipment_items
  // Mục chưa tick mà đã nhập số thực nhận = nhận thiếu/lệch
  const done = items.every((it) => checked[it.id] || actual[it.id] !== undefined && actual[it.id] !== '')
  const mismatch = items.some((it) => !checked[it.id] && actual[it.id] !== undefined && actual[it.id] !== '' && Number(actual[it.id]) !== Number(it.quantity_sent))
  const nChecked = items.filter((it) => checked[it.id]).length

  const submit = () => run(async () => {
    await rpc('receive_shipment', {
      p_shipment: s.id, p_note: note || null,
      p_items: items.map((it) => ({ id: it.id, received: checked[it.id] ? Number(it.quantity_sent) : Number(actual[it.id]) })),
    })
    await onDone()
  }, mismatch ? 'Đã xác nhận – phần lệch đã báo lên quản lý' : 'Đã nhận đủ hàng, kho đã cộng')

  return (
    <div className="-mx-2">
      <div className="px-2 text-sm text-stone-500">Gửi {dt(s.shipped_at)} · đã kiểm <b className="text-bean-900">{nChecked}/{items.length}</b>. Đủ thì bấm ô vuông, thiếu thì nhập số thực nhận.</div>
      {s.note && <div className="px-2 pt-2 text-sm text-stone-600">Quản lý ghi chú: {s.note}</div>}
      <div className="py-2">
        <button className="text-xs font-semibold text-crema px-2 py-1" onClick={() => setChecked(Object.fromEntries(items.map((it) => [it.id, true])))}>Đánh dấu tất cả đã đủ</button>
        {items.map((it) => {
          const ing = ingById[it.ingredient_id]
          const ok = !!checked[it.id]
          return (
            <div key={it.id} className={`rounded-xl px-2 py-2.5 flex items-center gap-3 ${ok ? 'bg-emerald-50/60' : ''}`}>
              <button onClick={() => setChecked((c) => ({ ...c, [it.id]: !ok }))} aria-label="Đã nhận đủ"
                className={`w-8 h-8 shrink-0 rounded-lg border-2 grid place-items-center transition ${ok ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-bean-200 text-transparent hover:border-emerald-500'}`}>
                <Check size={18} strokeWidth={3} />
              </button>
              <div className="mr-auto min-w-0">
                <div className={`font-semibold ${ok ? 'text-emerald-800' : 'text-bean-900'}`}>{ing?.name}</div>
                <div className="text-xs text-stone-500">Gửi {packs(it.quantity_sent, ing)} = {qty(it.quantity_sent, ing?.unit)}</div>
              </div>
              {!ok && (
                <label className="flex items-center gap-1 text-sm">
                  <span className="text-xs text-stone-400 hidden sm:inline">Thực nhận</span>
                  <NumberInput decimals className="w-24 py-1.5 text-right" placeholder="số"
                    value={actual[it.id] ?? ''} onChange={(v) => setActual((a) => ({ ...a, [it.id]: v }))} />
                  <span className="text-xs text-stone-500 w-6">{ing?.unit}</span>
                </label>
              )}
            </div>
          )
        })}
      </div>
      <div className="px-5 pb-5 space-y-3">
        <input className="w-full" placeholder="Ghi chú khi nhận (VD: móp 1 hộp)" value={note} onChange={(e) => setNote(e.target.value)} />
        <Button className="w-full" size="lg" variant={mismatch ? 'danger' : 'success'} disabled={busy || !done} onClick={submit} icon={mismatch ? AlertTriangle : Check}>
          {!done ? `Tick hoặc nhập số cho ${items.length - items.filter((it) => checked[it.id] || (actual[it.id] ?? '') !== '').length} mục còn lại` : mismatch ? 'Xác nhận đã nhận (có lệch)' : 'Đã nhận đủ hàng'}
        </Button>
      </div>
    </div>
  )
}

// ---------- Lịch sử phiếu order ----------
function HistoryList({ reqs, ingById }) {
  if (!reqs.length) return <Empty>Chưa gửi phiếu nào</Empty>
  return (
    <div className="space-y-2">
      {reqs.map((r) => (
        <div key={r.id} className="bg-white rounded-2xl border border-bean-100 shadow-soft p-4 flex gap-3 flex-wrap items-start">
          <div className="mr-auto">
            <div className="text-xs text-stone-500 mb-1">{dt(r.created_at)}</div>
            <div className="text-sm text-bean-900">
              {r.supply_request_items.map((it) => { const ing = ingById[it.ingredient_id]; return ing ? `${ing.name} ×${packs(it.quantity, ing)}` : '' }).join(' · ')}
            </div>
            {r.note && <div className="text-xs text-stone-500 mt-1">Ghi chú: {r.note}</div>}
            {r.admin_note && <div className="text-xs text-sky-700 mt-1">Quản lý: {r.admin_note}</div>}
          </div>
          <Badge tone={REQ_STATUS[r.status][1]}>{REQ_STATUS[r.status][0]}</Badge>
        </div>
      ))}
    </div>
  )
}

function CountModal({ open, rows, branch, onClose, onDone }) {
  const [vals, setVals] = useState({})
  const [run, busy] = useAction()
  useEffect(() => { if (open) setVals({}) }, [open])
  const n = Object.values(vals).filter((v) => v !== '').length
  const submit = () => run(async () => {
    const items = Object.entries(vals).filter(([, v]) => v !== '').map(([ingredient_id, v]) => ({ ingredient_id, counted: Number(v) }))
    if (!items.length) throw new Error('Chưa nhập số kiểm kê nào')
    await rpc('submit_stock_count', { p_branch: branch.id, p_items: items, p_note: null })
    await onDone()
  }, 'Đã lưu kiểm kê')
  return (
    <Modal open={open} onClose={onClose} title="Kiểm kê tồn kho"
      footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button disabled={busy || !n} onClick={submit}>Lưu {n ? `(${n} mục)` : ''}</Button></>}>
      <p className="text-sm text-stone-500 mb-2">Đếm thực tế rồi nhập số. Đúng như máy thì bấm <b>Khớp</b>. Mục bỏ trống sẽ không kiểm.</p>
      <div className="divide-y divide-bean-100 -mx-1">
        {rows.map((r) => {
          const v = vals[r.id]
          const diff = v === undefined || v === '' ? null : Number(v) - r.q
          const setV = (x) => setVals((s) => ({ ...s, [r.id]: x }))
          return (
            <div key={r.id} className={`py-2.5 px-1 flex items-center gap-2 ${diff === 0 ? 'bg-emerald-50/60' : ''}`}>
              <div className="mr-auto min-w-0">
                <div className="font-semibold truncate">{r.name}</div>
                <div className="text-xs text-stone-500">
                  Máy: {qty(r.q, r.unit)}
                  {diff !== null && <b className={diff < 0 ? ' text-rose-600' : diff > 0 ? ' text-amber-700' : ' text-emerald-700'}> · {diff === 0 ? 'Khớp' : `lệch ${diff > 0 ? '+' : ''}${qty(diff, r.unit)}`}</b>}
                </div>
              </div>
              <button type="button" onClick={() => setV(String(Math.max(0, Math.round(r.q * 10) / 10)))}
                className={`px-2.5 py-2 rounded-xl text-xs font-semibold border ${diff === 0 ? 'bg-emerald-600 text-white border-emerald-600' : 'border-bean-200 text-bean-700'}`}>Khớp</button>
              <NumberInput decimals className="w-20 py-2 text-right" placeholder="số" value={v ?? ''} onChange={setV} />
              <span className="text-xs text-stone-500 w-6">{r.unit}</span>
            </div>
          )
        })}
      </div>
    </Modal>
  )
}

const WASTE_REASONS = ['Hết hạn', 'Đổ vỡ', 'Pha hỏng', 'Khách trả']
function WasteModal({ open, rows, branch, onClose, onDone }) {
  const [ing, setIng] = useState('')
  const [q, setQ] = useState('')
  const [note, setNote] = useState('')
  const [run, busy] = useAction()
  useEffect(() => { if (open) { setIng(''); setQ(''); setNote('') } }, [open])
  const sel = rows.find((r) => r.id === ing)
  const submit = () => run(async () => {
    await rpc('record_waste', { p_branch: branch.id, p_ingredient: ing, p_quantity: Number(q), p_note: note || 'Hủy' })
    await onDone()
  }, 'Đã ghi nhận hủy')
  return (
    <Modal open={open} onClose={onClose} title="Báo hủy nguyên liệu"
      footer={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button variant="danger" disabled={busy || !ing || !(Number(q) > 0)} onClick={submit}>Ghi nhận</Button></>}>
      <div className="text-sm font-semibold text-bean-800 mb-1.5">1. Nguyên liệu nào?</div>
      <Chips className="mb-4" value={ing} onChange={(v) => { setIng(v); setQ('') }} options={rows.map((r) => ({ value: r.id, label: r.name }))} />
      {sel && (
        <>
          <div className="text-sm font-semibold text-bean-800 mb-1.5">2. Bao nhiêu?</div>
          <div className="flex items-center gap-2 mb-2">
            <NumberInput decimals className="w-32 text-right text-lg font-semibold" value={q} onChange={setQ} />
            <span className="text-stone-500">{sel.unit}</span>
          </div>
          <div className="flex gap-1.5 mb-4 flex-wrap">
            {[0.25, 0.5, 1].map((p) => (
              <button key={p} type="button" onClick={() => setQ(String(p * sel.pack_size))} className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-bean-200 text-bean-700">
                {p === 1 ? '1' : p === 0.5 ? '½' : '¼'} {sel.pack_name} ({qty(p * sel.pack_size, sel.unit)})
              </button>
            ))}
          </div>
          <div className="text-sm font-semibold text-bean-800 mb-1.5">3. Lý do</div>
          <Chips className="mb-2" value={note} onChange={setNote} options={WASTE_REASONS.map((r) => ({ value: r, label: r }))} />
          <input className="w-full" value={note} onChange={(e) => setNote(e.target.value)} placeholder="hoặc ghi lý do khác" />
        </>
      )}
    </Modal>
  )
}

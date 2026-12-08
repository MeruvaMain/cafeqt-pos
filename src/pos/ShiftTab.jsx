import { useCallback, useEffect, useState } from 'react'
import { must, rpc, supabase } from '../lib/supabase'
import { dt, num, vnd } from '../lib/format'
import { Badge, Button, Card, Empty, MoneyInput, Spinner, useAction } from '../components/ui'

// Chốt ca: đếm tiền trong két -> nhập 1 số -> bấm Chốt ca
export default function ShiftTab({ branch }) {
  const [preview, setPreview] = useState(null)
  const [history, setHistory] = useState([])
  const [actual, setActual] = useState('')
  const [note, setNote] = useState('')
  const [run, busy] = useAction()

  const load = useCallback(async () => {
    const [p, h] = await Promise.all([
      rpc('shift_preview', { p_branch: branch.id }),
      must(supabase.from('shift_closings').select('*').eq('branch_id', branch.id).order('period_end', { ascending: false }).limit(10)),
    ])
    setPreview(p[0]); setHistory(h)
  }, [branch.id])
  useEffect(() => { run(load) }, [load, run])

  if (!preview) return <Spinner />
  const sys = Number(preview.system_cash)
  const diff = actual === '' ? null : Number(actual) - sys

  const submit = () => run(async () => {
    await rpc('close_shift', { p_branch: branch.id, p_actual_cash: Number(actual), p_note: note || null })
    setActual(''); setNote('')
    await load()
  }, 'Đã chốt ca')

  return (
    <div className="space-y-4 max-w-xl">
      <Card title="Chốt ca">
        <div className="grid grid-cols-3 gap-2 text-center mb-4">
          <Mini label="Từ" value={new Date(preview.period_start).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} />
          <Mini label="Số bill" value={num(preview.order_count)} />
          <Mini label="Chuyển khoản" value={vnd(preview.system_transfer)} />
        </div>
        <div className="rounded-2xl bg-bean-50 p-4 mb-3">
                    <div className="text-sm font-semibold text-bean-800 mb-1">Đếm tiền mặt trong két, nhập số đếm được</div>
          <div className="text-xs text-stone-500 mb-2">Số của máy chỉ hiện sau khi nhập, để đếm cho khách quan.</div>
          <MoneyInput value={actual} onChange={setActual} placeholder="0" />
          {diff !== null && (
            <div className={`mt-2 font-semibold ${diff === 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
              {diff === 0 ? '✓ Khớp với máy' : `Máy ghi ${vnd(sys)} · lệch ${diff > 0 ? '+' : ''}${vnd(diff)} – sẽ báo lên quản lý`}
            </div>
          )}
        </div>
        {diff !== null && diff !== 0 && <input className="w-full mb-3" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Lý do lệch (VD: thối nhầm)" />}
        <Button className="w-full" size="lg" disabled={busy || actual === ''} onClick={submit}>Chốt ca</Button>
      </Card>
      <Card title="Các ca gần đây">
        {history.length === 0 ? <Empty /> : (
          <div className="divide-y divide-bean-100">
            {history.map((h) => (
              <div key={h.id} className="py-2.5 flex items-center gap-3 text-sm">
                <div className="mr-auto">
                  <div className="font-semibold">{dt(h.period_end)}</div>
                  <div className="text-xs text-stone-500">{h.order_count} bill · máy {vnd(h.system_cash)} · đếm {vnd(h.actual_cash)}</div>
                </div>
                {Number(h.diff) === 0 ? <Badge tone="green">Khớp</Badge> : <Badge tone="red">{vnd(h.diff)}</Badge>}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  )
}

const Mini = ({ label, value }) => (
  <div className="rounded-xl border border-bean-100 py-2">
    <div className="text-[11px] text-stone-500">{label}</div>
    <div className="font-bold num text-sm">{value}</div>
  </div>
)

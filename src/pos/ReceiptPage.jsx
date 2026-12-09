import { useEffect, useState } from 'react'
import { Coffee } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { ICON } from '../lib/app'
import { vnd } from '../lib/format'
import { Spinner } from '../components/ui'

const when = (s) => new Date(s).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })

// Trang khách hàng quét QR: chỉ đọc đúng 1 bill theo mã, KHÔNG đăng nhập, không tạo phiên bán hàng
export default function ReceiptPage({ token }) {
  const [bill, setBill] = useState()
  const [error, setError] = useState('')
  useEffect(() => {
    document.title = 'Hóa đơn – CafeQT'
    if (!/^[0-9a-f-]{36}$/i.test(token)) { setBill(null); return }
    supabase.rpc('get_receipt', { p_token: token }).then(({ data, error }) => {
      if (error) setError(error.message)
      else setBill(data ?? null)
    })
  }, [token])

  if (error) return <Box><p className="text-rose-600">Không tải được bill: {error}</p></Box>
  if (bill === undefined) return <Spinner text="Đang mở hóa đơn..." />
  if (!bill) return <Box><p className="text-stone-600">Không tìm thấy hóa đơn. Mã QR có thể bị sai hoặc bill chưa được thanh toán.</p></Box>

  const address = [bill.address, bill.street && !bill.address?.includes(bill.street) ? bill.street : null].filter(Boolean).join(', ')
  const cancelled = bill.status === 'cancelled'
  return (
    <div className="min-h-screen bg-bean-50 py-6 px-4">
      <div className="max-w-sm mx-auto">
        <div className="receipt rounded-t-xl px-5 pt-6 pb-6 text-[14px] text-stone-800">
          {cancelled && <span className="stamp top-[40%] right-6 text-rose-600 border-rose-600">Đã hủy</span>}
          <div className="text-center">
            <img src={ICON} alt="" className="w-12 h-12 rounded-xl mx-auto mb-2" />
            <div className="font-extrabold text-bean-900 text-lg">CafeQT – {bill.branch}</div>
            {address && <div className="text-xs text-stone-500">{address}</div>}
          </div>
          <div className="dash my-4" />
          <div className="flex justify-between text-xs text-stone-500">
            <span>Bill <b className="text-stone-800">#{String(bill.bill_no).padStart(3, '0')}</b></span>
            <span>{when(bill.paid_at || bill.created_at)}</span>
          </div>
          <div className="dash my-4" />
          {bill.items.length ? (
            <div className="space-y-2.5">
              {bill.items.map((it, i) => (
                <div key={i} className="flex gap-2">
                  <div className="mr-auto min-w-0">
                    <div className="font-medium">{it.name}</div>
                    <div className="text-xs text-stone-500">{vnd(it.unit_price)} × {it.quantity}</div>
                  </div>
                  <span className="font-semibold">{vnd(it.unit_price * it.quantity)}</span>
                </div>
              ))}
            </div>
          ) : <div className="text-center text-stone-400 py-4"><Coffee className="mx-auto mb-1" /> Không có món</div>}
          <div className="dash my-4" />
          <div className="flex justify-between items-baseline">
            <span className="font-bold">TỔNG CỘNG</span>
            <span className={`text-2xl font-extrabold ${cancelled ? 'text-stone-400 line-through' : 'text-bean-900'}`}>{vnd(bill.total)}</span>
          </div>
          {!cancelled && bill.payment_method && (
            <div className="text-right text-xs text-stone-500 mt-1">Đã thanh toán · {bill.payment_method === 'cash' ? 'Tiền mặt' : 'Chuyển khoản'}</div>
          )}
          {cancelled && <div className="mt-3 text-xs rounded-lg px-3 py-2 bg-rose-50 text-rose-700">Bill này đã được hủy.</div>}
          <div className="text-center text-xs text-stone-400 mt-6">Cảm ơn quý khách – hẹn gặp lại!</div>
        </div>
      </div>
    </div>
  )
}

function Box({ children }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lift p-6 text-center max-w-sm">{children}</div>
    </div>
  )
}

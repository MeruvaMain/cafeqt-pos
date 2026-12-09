import { ICON } from '../lib/app'
import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, ChevronRight, ClipboardCheck, LogOut, MapPin, Package, Receipt, Store } from 'lucide-react'
import { must, supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { money, startOfDay, vnd } from '../lib/format'
import { billTime } from '../lib/bill'
import { Button, Spinner } from '../components/ui'
import BranchScreen from './BranchScreen'
import SupplyScreen from './SupplyScreen'
import OrderScreen from './OrderScreen'

const BRANCH_KEY = 'cafeqt.pos.branch'
const SCREENS = ['branch', 'supply', 'order']
const readHash = () => { const h = location.hash.slice(1); return SCREENS.includes(h) ? h : 'home' }

export default function PosApp() {
  const { session, profile, loading, signOut } = useAuth()
  const [branches, setBranches] = useState(null)
  const [picked, setPicked] = useState(() => localStorage.getItem(BRANCH_KEY))
  const [screen, setScreen] = useState(readHash)
  const [anonError, setAnonError] = useState('')
  const [resumeId, setResumeId] = useState(null)   // mở lại 1 bill vàng từ màn chính

  // Trang bán hàng không cần mật khẩu: chưa có phiên thì tự vào bằng phiên "máy bán hàng"
  useEffect(() => {
    if (session !== null) return
    setAnonError('')
    supabase.auth.signInAnonymously().then(({ error }) => error && setAnonError(error.message))
  }, [session])

  // Điều hướng bằng #hash để nút Back của điện thoại hoạt động
  useEffect(() => {
    const h = () => setScreen(readHash())
    window.addEventListener('hashchange', h)
    return () => window.removeEventListener('hashchange', h)
  }, [])
  // Đổi màn hình ngay (không chờ sự kiện hashchange): tránh màn Order bị mở lại và tạo thêm 1 bill trắng thừa khi thoát
  const go = (s) => { setScreen(s); location.hash = s === 'home' ? '' : s }

  const loadBranches = useCallback(() => {
    // RLS chỉ trả về các chi nhánh tài khoản này được phép
    supabase.from('branches').select('*').eq('active', true).order('opened_on').then(({ data }) => setBranches(data ?? []))
  }, [])
  useEffect(() => { if (profile) loadBranches() }, [profile, loadBranches])
  // Chưa có chi nhánh (database trắng): tự kiểm tra lại, quản trị vừa thêm là vào được ngay
  useEffect(() => {
    if (branches?.length !== 0) return
    const t = setInterval(loadBranches, 4000)
    return () => clearInterval(t)
  }, [branches, loadBranches])

  const branch = branches?.find((b) => b.id === picked) ?? (branches?.length === 1 ? branches[0] : null)
  const pick = (id) => { localStorage.setItem(BRANCH_KEY, id); setPicked(id) }

  if (anonError) return <Message text={`Không mở được trang bán hàng: ${anonError}. Nếu dùng Supabase, hãy bật Authentication → Sign In / Providers → "Allow anonymous sign-ins".`} onRetry={() => location.reload()} />
  if (loading || !session) return <Spinner />
  if (!profile) return <Message text="Không tìm thấy hồ sơ tài khoản." onLogout={signOut} />
  if (!branches) return <Spinner />
  if (!branches.length) return profile.role === 'pos'
    ? <Message text="Chưa có chi nhánh nào. Vào trang quản trị → Cài đặt → Thêm chi nhánh, rồi bấm Thử lại." onRetry={() => location.reload()} />
    : <Message text="Tài khoản chưa được gán chi nhánh nào. Vui lòng liên hệ quản lý." onLogout={signOut} />

  // Chưa chọn chi nhánh => bắt buộc vào màn chọn
  const current = branch ? screen : 'branch'
  const titles = { branch: 'Chi nhánh', supply: 'Nguyên liệu', order: 'Order' }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-bean-900 text-white sticky top-0 z-30 shadow-lift">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 h-14 flex items-center gap-2">
          {current !== 'home' && branch ? (
            <button onClick={() => go('home')} className="p-2 -ml-2 rounded-xl hover:bg-white/10" aria-label="Về màn hình chính"><ArrowLeft size={22} /></button>
          ) : (
            <img src={ICON} className="w-8 h-8 rounded-lg" alt="" />
          )}
          <div className="mr-auto min-w-0">
            <div className="font-bold leading-tight truncate">{current === 'home' ? 'CafeQT' : titles[current]}</div>
            {branch && (
              <button onClick={() => go('branch')} className="text-xs text-bean-200 flex items-center gap-1 hover:text-white truncate">
                <MapPin size={12} /> {branch.name}
              </button>
            )}
          </div>
          {profile.role !== 'pos' && <span className="hidden sm:block text-sm text-bean-200 truncate max-w-48">{profile.full_name || profile.email}</span>}
          {profile.role !== 'pos' && <button onClick={signOut} className="p-2 rounded-xl hover:bg-white/10" title="Đăng xuất" aria-label="Đăng xuất"><LogOut size={20} /></button>}
        </div>
      </header>
      <main className="flex-1 w-full max-w-7xl mx-auto p-3 sm:p-5">
        {current === 'home' && <Home branch={branch} profile={profile} go={go} onOrder={(id) => { setResumeId(id ?? null); go('order') }} />}
        {current === 'branch' && <BranchScreen branches={branches} branch={branch} onPick={(id) => { pick(id) }} onDone={() => go('home')} />}
        {current === 'supply' && <SupplyScreen branch={branch} />}
        {current === 'order' && <OrderScreen key={resumeId ?? 'new'} branch={branch} resumeId={resumeId} onExit={() => { setResumeId(null); go('home') }} />}
      </main>
    </div>
  )
}

function Home({ branch, profile, go, onOrder }) {
  const [info, setInfo] = useState(null)
  const load = useCallback(async () => {
    const today = startOfDay().toISOString()
    const [bills, open, ships, inv, ings] = await Promise.all([
      must(supabase.from('orders').select('status,total,cancel_status').eq('branch_id', branch.id).gte('created_at', today)),
      must(supabase.from('orders').select('id,bill_no,total,created_at,cancel_status,order_items(id,name,quantity)').eq('branch_id', branch.id).eq('status', 'open').order('created_at').limit(30)),
      supabase.from('shipments').select('id', { count: 'exact', head: true }).eq('branch_id', branch.id).eq('status', 'shipped'),
      must(supabase.from('inventory').select('ingredient_id,quantity').eq('branch_id', branch.id)),
      must(supabase.from('ingredients').select('id,min_stock').eq('active', true)),
    ])
    const q = Object.fromEntries(inv.map((i) => [i.ingredient_id, Number(i.quantity)]))
    setInfo({
      revenue: bills.filter((b) => b.status === 'paid').reduce((s, b) => s + Number(b.total), 0),
      paid: bills.filter((b) => b.status === 'paid').length,
      pending: open.filter((b) => b.order_items.length && b.cancel_status !== 'requested'),
      ships: ships.count ?? 0,
      low: ings.filter((i) => (q[i.id] ?? 0) < Number(i.min_stock)).length,
    })
  }, [branch.id])
  useEffect(() => {
    supabase.rpc('check_overdue_shipments')
    load()
    // tự làm mới (VD quản trị vừa giao hàng) + khi quay lại cửa sổ này
    const t = setInterval(() => { if (!document.hidden) load() }, 10000)
    window.addEventListener('focus', load)
    return () => { clearInterval(t); window.removeEventListener('focus', load) }
  }, [load])

  const hour = new Date().getHours()
  const hello = hour < 11 ? 'Chào buổi sáng' : hour < 14 ? 'Chào buổi trưa' : hour < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'

  return (
    <div className="max-w-5xl mx-auto py-2 sm:py-6">
      <div className="mb-5 sm:mb-8">
        <div className="text-stone-500">{hello},</div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-bean-900">{profile.role === 'pos' ? branch.name : profile.full_name || profile.email}</h1>
      </div>
      {info?.pending.length > 0 && (
        <div className="mb-5">
          <h2 className="font-bold text-bean-900 mb-2 flex items-center gap-2">
            <span className="w-3 h-3 rounded-full bg-amber-400" /> Bill chưa thanh toán ({info.pending.length})
          </h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {info.pending.map((b) => (
              <button key={b.id} onClick={() => onOrder(b.id)} className="text-left bg-amber-50 border border-amber-300 rounded-2xl p-3 flex items-center gap-3 active:scale-[.98] transition">
                <span className="font-extrabold text-bean-900">#{b.bill_no}</span>
                <div className="mr-auto min-w-0">
                  <div className="text-sm font-medium truncate">{b.order_items.map((i) => `${i.name} ×${i.quantity}`).join(', ')}</div>
                  <div className="text-xs text-stone-500">{billTime(b.created_at)} · bấm để thanh toán</div>
                </div>
                <b className="num">{vnd(b.total)}</b>
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="grid gap-3 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <Tile onClick={() => onOrder()} icon={Receipt} title="Order" desc="Bấm vào là có bill mới" big
          className="bg-gradient-to-br from-crema to-bean-600 text-white sm:col-span-2 lg:col-span-1 lg:row-span-2"
          stats={info && [[money(info.revenue), 'doanh thu hôm nay'], [info.paid, 'bill đã thanh toán']]} />
        <Tile onClick={() => go('supply')} icon={Package} title="Nguyên liệu" desc="Đặt nguyên liệu · nhận hàng · kiểm kê"
          className="bg-white text-bean-900"
          badges={info && [
            info.ships > 0 && { tone: 'bg-sky-600', text: `${info.ships} phiếu cần nhận`, icon: ClipboardCheck },
            info.low > 0 && { tone: 'bg-amber-500', text: `${info.low} mục sắp hết` },
          ].filter(Boolean)} />
        <Tile onClick={() => go('branch')} icon={Store} title="Chi nhánh" desc="Đổi chi nhánh · thống kê · chốt ca"
          className="bg-bean-900 text-white"
          stats={[[branch.name, branch.street ? `đường ${branch.street}` : '']]} />
      </div>
    </div>
  )
}

function Tile({ onClick, icon: Icon, title, desc, className, stats, badges, big }) {
  const dark = !className.includes('bg-white')
  return (
    <button onClick={onClick}
      className={`group relative overflow-hidden text-left rounded-3xl p-5 sm:p-6 shadow-soft hover:shadow-lift transition active:scale-[.985] border ${dark ? 'border-transparent' : 'border-bean-100'} ${big ? 'min-h-44 sm:min-h-72' : 'min-h-40'} flex flex-col ${className}`}>
      <Icon className={`absolute -right-6 -bottom-6 opacity-10 ${big ? 'w-44 h-44' : 'w-32 h-32'}`} strokeWidth={1.5} />
      <div className="flex items-center gap-3">
        <span className={`w-12 h-12 rounded-2xl grid place-items-center ${dark ? 'bg-white/15' : 'bg-bean-100 text-crema'}`}><Icon size={26} /></span>
        <div className="mr-auto">
          <div className={`font-extrabold ${big ? 'text-2xl' : 'text-xl'}`}>{title}</div>
          <div className={`text-sm ${dark ? 'text-white/70' : 'text-stone-500'}`}>{desc}</div>
        </div>
        <ChevronRight className="opacity-50 group-hover:translate-x-1 transition" />
      </div>
      <div className="mt-auto pt-5 flex flex-wrap gap-x-6 gap-y-2">
        {stats?.map(([v, l], i) => (
          <div key={i}>
            <div className={`font-bold num ${big ? 'text-3xl' : 'text-lg'}`}>{v}</div>
            <div className={`text-xs ${dark ? 'text-white/70' : 'text-stone-500'}`}>{l}</div>
          </div>
        ))}
        {badges?.map((b, i) => (
          <span key={i} className={`${b.tone} text-white text-xs font-semibold rounded-full px-2.5 py-1 flex items-center gap-1`}>
            {b.icon && <b.icon size={13} />}{b.text}
          </span>
        ))}
      </div>
    </button>
  )
}

function Message({ text, onLogout, onRetry }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-lift p-6 text-center max-w-sm">
        <p className="mb-4">{text}</p>
        {onRetry ? <Button onClick={onRetry}>Thử lại</Button> : <Button onClick={onLogout}>Đăng xuất</Button>}
      </div>
    </div>
  )
}

import { useEffect, useState, useMemo } from 'react'
import { api } from '../../lib/api'
import { getOrderCode } from '../../lib/orderHelpers'
import './kitchen-board.css'

// Normalize add-ons into objects with name and quantity
const parseAddons = (raw) => {
  if (!Array.isArray(raw)) return []
  return raw.map(ad => {
    if (typeof ad === 'string') {
      const m = ad.match(/^\s*(\d+)\s*x\s+(.+)$/i)
      if (m) {
        return { name: m[2], quantity: Number(m[1]) || 1 }
      }
      return { name: ad, quantity: 1 }
    }
    const name = ad.name || ''
    const qty = ad.quantity || 1
    return { name, quantity: qty }
  }).filter(a => a.name)
}

function timeSince(ts) {
  const s = Math.floor((Date.now() - new Date(ts).getTime()) / 1000)
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m} mins ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} hrs ago`
  const d = Math.floor(h / 24)
  return `${d} days ago`
}

export default function KitchenBoard() {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [lastRefresh, setLastRefresh] = useState(new Date())
  const [advancingId, setAdvancingId] = useState(null)

  const fetchOrders = async () => {
    try {
      setError('')
      // Fetch today's orders with Preparing or Ready status
      const allOrders = await api('/orders?today=1', { auth: true })
      // Filter to only Preparing and Ready
      const filtered = Array.isArray(allOrders) 
        ? allOrders.filter(o => o.status === 'Preparing' || o.status === 'Ready')
        : []
      setOrders(filtered)
      setLastRefresh(new Date())
    } catch (e) {
      setError(e?.message || 'Failed to load orders')
      console.error('[KitchenBoard] fetchOrders failed:', e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchOrders()
    // Auto-refresh every 5 seconds
    const interval = setInterval(fetchOrders, 5000)
    return () => clearInterval(interval)
  }, [])

  const advanceOrder = async (order) => {
    if (order.status !== 'Preparing') return // Only allow advancing from Preparing to Ready
    
    const nextStatus = 'Ready'
    const orderId = String(order._id)
    setAdvancingId(orderId)
    
    // Optimistic update
    const prevOrders = orders
    setOrders(prev => prev.map(x => String(x._id) === orderId ? { ...x, status: nextStatus } : x))
    
    try {
      const updated = await api(`/orders/${orderId}/status`, {
        method: 'PATCH',
        auth: true,
        body: { status: nextStatus }
      })
      setOrders(prev => prev.map(x => String(x._id) === orderId ? updated : x))
      try {
        if (window.__APP_TOAST) {
          window.__APP_TOAST({
            title: 'Order updated',
            body: `Order ${getOrderCode(order)} moved to Ready`,
            type: 'success'
          })
        }
      } catch {}
      // Refetch to sync
      await fetchOrders()
    } catch (err) {
      // Revert on failure
      setOrders(prevOrders)
      try {
        if (window.__APP_TOAST) {
          window.__APP_TOAST({
            title: 'Update failed',
            body: err?.message || 'Failed to update order',
            type: 'danger'
          })
        }
      } catch {}
    } finally {
      setAdvancingId(null)
    }
  }

  const grouped = useMemo(() => {
    const preparing = []
    const ready = []
    orders.forEach(o => {
      if (o.status === 'Preparing') preparing.push(o)
      else if (o.status === 'Ready') ready.push(o)
    })
    // Sort by createdAt ascending (oldest first - FIFO)
    const sortByCreated = (a, b) => new Date(a.createdAt) - new Date(b.createdAt)
    return {
      Preparing: preparing.sort(sortByCreated),
      Ready: ready.sort(sortByCreated)
    }
  }, [orders])

  const OrderCard = ({ order }) => {
    const basePrice = (i) => Number(i.price || 0)
    const unitWithAddons = (i) => Number(i.price || 0) + Number(i.unitAddonsTotal || 0)
    const line = (i) => Number(i.lineTotal ?? (unitWithAddons(i) * Number(i.quantity || 0)))
    const subtotal = (o) => (o.items || []).reduce((s, i) => s + line(i), 0)
    const fee = (o) => o.orderType === 'Delivery' ? Math.max(0, Number(o.totalPrice || 0) - subtotal(o)) : 0
    const isAdvancing = String(advancingId) === String(order._id)

    return (
      <div className="kitchen-order-card">
        <div className="kitchen-order-header">
          <div className="kitchen-order-id">{getOrderCode(order)}</div>
          <div className="kitchen-order-time">{timeSince(order.createdAt)}</div>
        </div>
        <div className="kitchen-order-type">
          {order.orderType === 'Pickup' ? (order.customerId ? 'Pick Up' : 'Take Out') : order.orderType}
          {order.paymentMethod === 'gcash' && <span className="kitchen-payment-badge">GCash</span>}
        </div>
        <div className="kitchen-order-items">
          {(order.items || []).map((i, idx) => {
            const isBilao = !!(i?.bilao && (i.bilao.size || (Array.isArray(i.bilao.items) && i.bilao.items.length)))
            const isFixedBilao = !!(i?.fixedBilao && i.fixedBilao.size)
            const addonsObjs = parseAddons(i.addons || [])
            return (
              <div key={idx} className="kitchen-order-item">
                <div className="kitchen-item-name">
                  {isBilao ? `Bilao(${i.bilao?.size || '-'})` : isFixedBilao ? `Bilao(${i.fixedBilao?.size || '-'})` : i.name}
                  <span className="kitchen-item-qty"> × {i.quantity}</span>
                </div>
                {isBilao && Array.isArray(i.bilao.items) && i.bilao.items.length > 0 && (
                  <ul className="kitchen-bilao-items">
                    {i.bilao.items.map((bi, biIdx) => (
                      <li key={biIdx}>{`${bi.quantity || 1}x ${bi.name}`}</li>
                    ))}
                  </ul>
                )}
                {isFixedBilao && (
                  <div className="kitchen-bilao-desc">
                    {i.fixedBilao.description
                      ? `Good for ${i.fixedBilao.minPeople} to ${i.fixedBilao.maxPeople} people ${i.fixedBilao.description}`
                      : `Good for ${i.fixedBilao.minPeople} to ${i.fixedBilao.maxPeople} people`}
                  </div>
                )}
                {!isBilao && addonsObjs.length > 0 && (
                  <div className="kitchen-item-addons">
                    <strong>Add-ons:</strong>
                    <ul>
                      {addonsObjs.map((ad, aidx) => (
                        <li key={aidx}>
                          {ad.quantity > 1 ? `${ad.quantity}x ${ad.name}` : ad.name}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )
          })}
        </div>
        {order.note && (
          <div className="kitchen-order-note">
            <strong>Note:</strong> {order.note}
          </div>
        )}
        {order.address && order.orderType === 'Delivery' && (
          <div className="kitchen-order-address">
            <strong>Address:</strong> {order.address}
          </div>
        )}
        <div className="kitchen-order-footer">
          <div className="kitchen-order-total">Total: ₱{Number(order.totalPrice || 0).toFixed(2)}</div>
          {order.status === 'Preparing' && (
            <button
              className="kitchen-advance-btn"
              onClick={() => advanceOrder(order)}
              disabled={isAdvancing}
            >
              {isAdvancing ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" style={{width: '1rem', height: '1rem'}}></span>
                  Updating...
                </>
              ) : (
                <>
                  <i className="bi bi-check-circle me-2"></i>
                  Mark as Ready
                </>
              )}
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="kitchen-board-container">
      <div className="kitchen-board-header">
        <div>
          <h1>Kitchen Order Board</h1>
        </div>
        <div className="kitchen-board-refresh">
          Last updated: {lastRefresh.toLocaleTimeString()}
          {loading && <span className="kitchen-spinner"> ⟳</span>}
        </div>
      </div>
      {error && (
        <div className="kitchen-error">
          {error}
        </div>
      )}
      <div className="kitchen-board-columns" style={{marginTop:20}}>
        <div className="kitchen-column">
          <div className="kitchen-column-header preparing">
            <div className="kitchen-column-title">Preparing</div>
            <div className="kitchen-column-count">{grouped.Preparing.length}</div>
          </div>
          <div className="kitchen-column-body">
            {grouped.Preparing.length === 0 ? (
              <div className="kitchen-empty">No orders preparing</div>
            ) : (
              grouped.Preparing.map(o => (
                <OrderCard key={o._id} order={o} />
              ))
            )}
          </div>
        </div>
        <div className="kitchen-column">
          <div className="kitchen-column-header ready">
            <div className="kitchen-column-title">Ready</div>
            <div className="kitchen-column-count">{grouped.Ready.length}</div>
          </div>
          <div className="kitchen-column-body">
            {grouped.Ready.length === 0 ? (
              <div className="kitchen-empty">No orders ready</div>
            ) : (
              grouped.Ready.map(o => (
                <OrderCard key={o._id} order={o} />
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  )
}


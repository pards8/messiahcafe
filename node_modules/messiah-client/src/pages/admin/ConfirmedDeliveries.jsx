import React, { useEffect, useState, useMemo, useRef } from 'react'
import { api, assetUrl } from '../../lib/api'
import { DateRange } from 'react-date-range'
import 'react-date-range/dist/styles.css'
import 'react-date-range/dist/theme/default.css'
import '../../admin-feedback-daterange.css'
import './confirmed-deliveries.css'

export default function ConfirmedDeliveries(){
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(false)
  const [preview, setPreview] = useState(null)
  const [dateRangeOpen, setDateRangeOpen] = useState(false)
  const [dateRange, setDateRange] = useState([
    {
      startDate: null,
      endDate: null,
      key: 'selection'
    }
  ])
  const dateRangeRef = useRef(null)

  useEffect(()=>{ fetchList() }, [])

  // Close date range picker when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dateRangeRef.current && !dateRangeRef.current.contains(event.target)) {
        setDateRangeOpen(false)
      }
    }

    if (dateRangeOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [dateRangeOpen])

  // Filter list by date range
  const filteredList = useMemo(() => {
    if (!dateRange[0].startDate || !dateRange[0].endDate) {
      return list // No filter applied
    }
    const start = new Date(dateRange[0].startDate)
    const end = new Date(dateRange[0].endDate)
    // Set time to start/end of day for proper comparison
    start.setHours(0, 0, 0, 0)
    end.setHours(23, 59, 59, 999)
    
    return list.filter(item => {
      if (!item.deliveryDate) return false
      const deliveryDate = new Date(item.deliveryDate)
      return deliveryDate >= start && deliveryDate <= end
    })
  }, [list, dateRange])

  const handleDateRangeChange = (item) => {
    setDateRange([item.selection])
  }

  const clearDateRange = () => {
    setDateRange([{
      startDate: null,
      endDate: null,
      key: 'selection'
    }])
    setDateRangeOpen(false)
  }

  const fetchList = async ()=>{
    try{
      setLoading(true)
      const res = await api('/deliveries/history', { auth: true })
      setList(Array.isArray(res) ? res : [])
    }catch(e){
      console.error(e)
      window.__APP_TOAST && window.__APP_TOAST({ title: 'Error', body: e.message || 'Failed to load', type: 'danger' })
    }finally{ setLoading(false) }
  }

  return (
    <div className="admin-page container-fluid py-3 confirmed-deliveries">
      <div className="card shadow-sm">
        <div className="card-body">
          <div className="d-flex align-items-start justify-content-between mb-3">
            <div>
              <h3 className="card-title mb-0">Confirmed Deliveries</h3>
              <div className="text-muted small">Shows deliveries confirmed by riders with proof images.</div>
            </div>
            <div style={{display:'flex', gap:8, alignItems:'center', position:'relative'}}>
              <div style={{position:'relative'}} ref={dateRangeRef}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setDateRangeOpen(!dateRangeOpen)}
                  style={{
                    display:'flex',
                    alignItems:'center',
                    gap:6,
                    padding: '6px 12px',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    boxShadow: '0 2px 8px rgba(233, 196, 106, 0.3)',
                    border: '2px solid #d0a95a',
                    position:'relative',
                    zIndex:1
                  }}
                >
                  <i className="bi bi-calendar-range" style={{fontSize: '0.9rem'}}></i>
                  {dateRange[0].startDate && dateRange[0].endDate 
                    ? `${dateRange[0].startDate.toLocaleDateString()} - ${dateRange[0].endDate.toLocaleDateString()}`
                    : 'Filter by Date Range'}
                </button>
                {dateRangeOpen && (
                  <div className="fb-daterange-picker" onClick={(e)=> e.stopPropagation()} style={{zIndex:9999}}>
                    <DateRange
                      ranges={dateRange}
                      onChange={handleDateRangeChange}
                      months={2}
                      direction="horizontal"
                      showDateDisplay={false}
                    />
                    <div style={{display:'flex', gap:8, padding:'12px 16px', borderTop:'1px solid #e5e7eb', justifyContent:'flex-end'}}>
                      <button 
                        type="button"
                        className="btn btn-secondary btn-sm" 
                        onClick={clearDateRange}
                      >
                        Clear
                      </button>
                      <button 
                        type="button"
                        className="btn btn-primary btn-sm" 
                        onClick={()=> setDateRangeOpen(false)}
                      >
                        Apply
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <button className="btn btn-outline-secondary btn-sm" onClick={() => fetchList()} disabled={loading}>{loading ? 'Refreshing...' : 'Refresh'}</button>
            </div>
          </div>

          <div style={{ marginTop: 0 }}>
        {loading && <div className="muted">Loading…</div>}
          {!loading && (!filteredList || filteredList.length === 0) && <div className="text-center py-4 text-muted">{dateRange[0].startDate && dateRange[0].endDate ? 'No deliveries found for the selected date range.' : 'No confirmed deliveries yet.'}</div>}

          {!loading && filteredList && filteredList.length > 0 && (
            <div className="table-responsive">
              <table className="table table-hover table-sm align-middle w-100">
                <thead className="table-light">
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Rider</th>
                    <th>Delivered</th>
                    <th>Proof</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredList.map(item => {
                    // Handle Cloudinary URLs (full URLs) or legacy /uploads/ paths
                    // Ignore backend proofUrl if it contains localhost (won't work on other devices)
                    const backendUrl = item.proofUrl && !item.proofUrl.includes('localhost') ? item.proofUrl : null
                    const proofUrl = item.proofImage 
                      ? (item.proofImage.startsWith('http://') || item.proofImage.startsWith('https://'))
                        ? item.proofImage 
                        : assetUrl(`/uploads/${item.proofImage}`)
                      : backendUrl
                    const status = (item.status || 'Delivered').toLowerCase()
                    const trClass = `status-${status}`
                    return (
                      <tr key={item._id} className={trClass}>
                        <td>
                          <div className="d-flex align-items-center">
                            <span className="badge-order me-3">#{item.orderId}</span>
                            <div>
                              <div className="fw-semibold">Delivery</div>
                              <div className="small text-muted">{item.paymentMethod === 'gcash' ? 'GCash' : 'COD'}</div>
                            </div>
                          </div>
                        </td>
                        <td><div className="fw-semibold">{item.customerName}</div></td>
                        <td><div className="fw-semibold">{item.riderName || item.riderId || 'Unknown'}</div></td>
                        <td><div className="small text-muted">{item.deliveryDate ? new Date(item.deliveryDate).toLocaleString() : ''}</div></td>
                        <td>
                          <div className="d-flex gap-2 align-items-center">
                            {proofUrl ? (
                              <>
                                <button className="btn-view-proof" onClick={()=> setPreview(item)}>View Proof</button>

                              </>
                            ) : (
                              <span className="text-muted small">No proof</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      </div>

      {preview && (
        <div className="modal-overlay" onClick={()=> setPreview(null)}>
          <div className="modal-centered" onClick={e=>e.stopPropagation()} style={{ maxWidth: 600, width: '90%' }}>
            <div className="modal-header">
              <h3 style={{ fontSize: '1.1rem', margin: 0 }}>Proof — Order {preview.orderId}</h3>
              <button className="btn btn-sm" onClick={()=> setPreview(null)}>×</button>
            </div>
            <div className="modal-body" style={{ padding: '16px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'center' }}>
                  <img 
                    src={preview.proofImage 
                      ? (preview.proofImage.startsWith('http://') || preview.proofImage.startsWith('https://'))
                        ? preview.proofImage
                        : assetUrl(`/uploads/${preview.proofImage}`)
                      : (preview.proofUrl && !preview.proofUrl.includes('localhost') ? preview.proofUrl : '')} 
                    alt={`proof-${preview.orderId}`} 
                    style={{ 
                      maxWidth: '100%', 
                      maxHeight: '400px', 
                      width: 'auto',
                      height: 'auto',
                      borderRadius: 8,
                      objectFit: 'contain'
                    }} 
                  />
                </div>
                <div style={{ display: 'grid', gap: 8, fontSize: '0.9rem' }}>
                  <div><strong>Order:</strong> {preview.orderId}</div>
                  <div><strong>Rider:</strong> {preview.riderName || preview.riderId || 'Unknown'}</div>
                  <div><strong>Customer:</strong> {preview.customerName}</div>
                  <div><strong>Address:</strong> <div style={{ fontSize: '0.85rem', marginTop: 2 }}>{preview.address}</div></div>
                  <div><strong>Delivered:</strong> {preview.deliveryDate ? new Date(preview.deliveryDate).toLocaleString() : ''}</div>
                  {preview.notes && <div><strong>Notes:</strong><div style={{ fontSize: '0.85rem', marginTop: 2 }}>{preview.notes}</div></div>}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

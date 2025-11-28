import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import meslogo from '../../../img/meslogo.png'

export default function ForgotPassword() {
  const [step, setStep] = useState('request') // 'request' | 'reset'
  const [email, setEmail] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [type, setType] = useState('info') // 'info' | 'error' | 'success'
  const nav = useNavigate()

  const API_BASE = import.meta.env.VITE_API_BASE || '/api'

  const handleRequest = async (e) => {
    e.preventDefault()
    setLoading(true)
    setMessage('')
    setType('info')
    try {
      const res = await fetch(`${API_BASE}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data?.message || 'Failed to send verification code')
      }
      setMessage(data?.message || 'Verification code sent to your email.')
      setType('info')
      setStep('reset')
    } catch (e2) {
      setMessage(e2.message || 'Failed to send verification code.')
      setType('error')
    } finally {
      setLoading(false)
    }
  }

  const handleReset = async (e) => {
    e.preventDefault()
    setLoading(true)
    setMessage('')
    setType('info')
    try {
      const res = await fetch(`${API_BASE}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otpCode, newPassword, confirmPassword })
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data?.message || 'Failed to reset password')
      }
      setMessage(data?.message || 'Password reset successfully. You can now login.')
      setType('success')
      setTimeout(() => nav('/login'), 1500)
    } catch (e2) {
      setMessage(e2.message || 'Failed to reset password.')
      setType('error')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="login-hero page-in">
      <div className="login-card pop-in auth-card">
        <div className="text-center mb-3">
          <img src={meslogo} alt="Messiah Cafe" className="brand-logo" />
          <div className="brand-title h3">Messiah Cafe</div>
        </div>
        <form onSubmit={step === 'request' ? handleRequest : handleReset}>
          <div className="form-floating mb-3 icon-field">
            <input
              type="email"
              className="form-control"
              id="fp-email"
              placeholder="name@example.com"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
            <label htmlFor="fp-email">Email</label>
            <span className="if-left" aria-hidden="true"><i className="bi bi-envelope"></i></span>
          </div>
          {step === 'reset' && (
            <>
              <div className="form-floating mb-3">
                <input
                  type="text"
                  className="form-control"
                  id="fp-otp"
                  placeholder="Verification code"
                  value={otpCode}
                  onChange={e => setOtpCode(e.target.value.replace(/[^0-9]/g, ''))}
                  maxLength={6}
                  required
                />
                <label htmlFor="fp-otp">Verification Code (OTP)</label>
              </div>
              <div className="form-floating mb-3">
                <input
                  type="password"
                  className="form-control"
                  id="fp-new-password"
                  placeholder="New password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  required
                />
                <label htmlFor="fp-new-password">New Password</label>
              </div>
              <div className="form-floating mb-3">
                <input
                  type="password"
                  className="form-control"
                  id="fp-confirm-password"
                  placeholder="Confirm new password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  required
                />
                <label htmlFor="fp-confirm-password">Confirm New Password</label>
              </div>
            </>
          )}
          {message && (
            <div className={`alert py-2 mb-3 ${type === 'error' ? 'alert-danger' : (type === 'success' ? 'alert-success' : 'alert-info')}`} role="alert">
              {message}
            </div>
          )}
          <div className="d-flex gap-2">
            <button
              className="btn btn-primary btn-pill btn-raised w-50"
              disabled={loading}
              type="submit"
            >
              {loading
                ? (step === 'request' ? 'Sending…' : 'Resetting…')
                : (step === 'request' ? 'Send Code' : 'Reset Password')}
            </button>
            <button
              type="button"
              className="btn btn-muted btn-pill btn-raised w-50"
              onClick={()=> nav('/login')}
            >
              Back to Login
            </button>
          </div>
        </form>
      </div>
      <div className="auth-footer small text-muted">Forgot your password? Enter your email to receive a reset code.</div>
    </section>
  )
}


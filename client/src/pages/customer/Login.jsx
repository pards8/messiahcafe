import { useEffect, useState, useRef } from 'react'
import { useNavigate, Link, useLocation } from 'react-router-dom'
import { api, Auth } from '../../lib/api'
import { joinUserRoom } from '../../lib/socket'
import meslogo from '../../../img/meslogo.png'
// Topbar/drawer intentionally omitted on auth pages for a focused experience

export default function Login(){
  const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [msg,setMsg]=useState(''); const [loading,setLoading]=useState(false)
  const [showPwd, setShowPwd] = useState(false)
  const [emailError, setEmailError] = useState(false)
  const [passwordError, setPasswordError] = useState(false)
  const nav=useNavigate()
  const location = useLocation()
  const googleBtnRef = useRef(null)
  // Facebook / phone OTP flows removed – only email/password login remains.
    const submit=async(e)=>{
      e.preventDefault()
      setLoading(true); setMsg('')
      setEmailError(false)
      setPasswordError(false)
      
      // Validate email format first
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!email || !emailRegex.test(email)) {
        setMsg('Please enter a valid email address')
        setEmailError(true)
        setLoading(false)
        return
      }
      
      try{
        // Make direct fetch call to avoid api.js redirect logic on 401
        const API_BASE = import.meta.env.VITE_API_BASE || '/api';
        
        // First check if email exists (for better UX to determine which field is wrong)
        // We'll check by attempting to verify OTP or check user existence
        // Since we can't directly check, we'll use a workaround:
        // Try login and if 401, check if it's email or password issue
        const res = await fetch(`${API_BASE}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });
        const data = await res.json();
        if (!res.ok) {
          // Determine error type based on status and message
          if (res.status === 403 && data.message?.includes('verify')) {
            setMsg('Please verify your email before logging in')
            setEmailError(true)
          } else if (res.status === 401) {
            // Check if email exists to determine which field is wrong
            try {
              const checkRes = await fetch(`${API_BASE}/auth/check-email`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email })
              });
              const checkData = await checkRes.json();
              if (checkData.exists) {
                // Email exists, so password is wrong
                setMsg('Wrong password')
                setPasswordError(true)
              } else {
                // Email doesn't exist
                setMsg('Email not found')
                setEmailError(true)
              }
            } catch {
              // If check fails, fallback to highlighting password
              // (assuming email format is valid)
              setMsg('Wrong password')
              setPasswordError(true)
            }
          } else {
            setMsg(data.message || 'Login failed. Please try again.')
            setEmailError(true)
            setPasswordError(true)
          }
          return
        }
        const {token, user} = data;
        Auth.save(token, user); 
        joinUserRoom(user.id); 
        nav('/menu')
      }catch(err){ 
        // If there's a network error or other issue
        setMsg('Wrong email or password')
        setEmailError(true)
        setPasswordError(true)
      } finally{ setLoading(false) }
    }
    
    // Clear error states when user starts typing
    const handleEmailChange = (e) => {
      setEmail(e.target.value)
      if (emailError) setEmailError(false)
      if (msg) setMsg('')
    }
    
    const handlePasswordChange = (e) => {
      setPassword(e.target.value)
      if (passwordError) setPasswordError(false)
      if (msg) setMsg('')
    }

  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
    if (!clientId) {
      console.warn('[GoogleLogin] VITE_GOOGLE_CLIENT_ID is missing on client.')
      return
    }

    const initializeGoogle = () => {
      if (!window.google || !googleBtnRef.current) {
        console.warn('[GoogleLogin] window.google or googleBtnRef missing when initializing.')
        return
      }

    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: async (response) => {
        try {
          const API_BASE = import.meta.env.VITE_API_BASE || '/api'
          const phoneInput = prompt('Please enter your cellphone number (11 digits) to complete Google login:', '')
          const res = await fetch(`${API_BASE}/auth/google`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken: response.credential, phoneNumber: phoneInput })
          })
          const data = await res.json()
          if (!res.ok) {
            throw new Error(data?.message || 'Google login failed')
          }
          const { token, user } = data
          Auth.save(token, user)
          joinUserRoom(user.id)
          nav('/menu')
        } catch (e) {
          setMsg(e.message || 'Google login failed')
        }
      },
      auto_select: false,
      cancel_on_tap_outside: true
    })

      try {
        window.google.accounts.id.renderButton(googleBtnRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          width: 320
        })
      } catch {}

      try {
        window.google.accounts.id.prompt()
      } catch {}
    }

    const existing = document.getElementById('google-identity')
    if (!existing) {
      const script = document.createElement('script')
      script.src = 'https://accounts.google.com/gsi/client'
      script.async = true
      script.defer = true
      script.id = 'google-identity'
      script.onload = () => {
        console.log('[GoogleLogin] Google Identity script loaded.')
        initializeGoogle()
      }
      script.onerror = () => {
        console.error('[GoogleLogin] Failed to load Google Identity script.')
      }
      document.body.appendChild(script)
    } else if (window.google) {
      console.log('[GoogleLogin] Google Identity script already present, initializing.')
      initializeGoogle()
    }
  }, [nav])

    return (
      <section className="login-hero page-in">
        <div className="login-card pop-in auth-card">
          <div className="text-center mb-3">
            <img src={meslogo} alt="Messiah Cafe" className="brand-logo" />
            <div className="brand-title h3">Messiah Cafe</div>
          </div>
          <form onSubmit={submit}>
            <div className="form-floating mb-3 icon-field">
              <input 
                type="email" 
                className={`form-control ${emailError ? 'is-invalid' : ''}`} 
                id="email" 
                placeholder="name@example.com" 
                value={email} 
                onChange={handleEmailChange}
                style={emailError ? { borderColor: '#dc3545', boxShadow: '0 0 0 0.2rem rgba(220, 53, 69, 0.25)' } : {}}
              />
              <label htmlFor="email">Email</label>
              <span className="if-left" aria-hidden="true"><i className="bi bi-envelope"></i></span>
            </div>
            <div className="form-floating mb-3 icon-field position-relative">
              <input 
                type={showPwd? 'text':'password'} 
                className={`form-control ${passwordError ? 'is-invalid' : ''}`} 
                id="password" 
                placeholder="Password" 
                value={password} 
                onChange={handlePasswordChange}
                style={passwordError ? { borderColor: '#dc3545', boxShadow: '0 0 0 0.2rem rgba(220, 53, 69, 0.25)' } : {}}
              />
              <label htmlFor="password">Password</label>
              <span className="if-left" aria-hidden="true"><i className="bi bi-lock"></i></span>
              <button type="button" className="pw-eye" aria-label={showPwd? 'Hide password':'Show password'} onClick={()=> setShowPwd(v=>!v)}>
                <i className={`bi ${showPwd? 'bi-eye-slash':'bi-eye'}`}></i>
              </button>
            </div>
            <div className="d-flex justify-content-end mb-2">
              <button
                type="button"
                className="login-forgot-link"
                onClick={()=> nav('/forgot-password')}
              >
                Forgot password?
              </button>
            </div>
            {msg && <div className="alert alert-danger py-2 mb-3" role="alert">{msg}</div>}
            <div className="d-flex gap-2">
              <button className="btn btn-primary btn-pill btn-raised w-50" disabled={loading} type="submit">{loading? 'Logging in…':'Login'}</button>
              <Link to="/register" className="btn btn-muted btn-pill btn-raised w-50 text-center">Register</Link>
            </div>
          </form>
        </div>
        <div className="login-divider">
          <span>or</span>
          </div>
        <div className="login-google-row">
          <div ref={googleBtnRef} />
        </div>
        <div className="auth-footer small text-muted">☕ Welcome back to Messiah Cafe!</div>
      </section>
    )
}

# Deployment Guide for Messiah Cafe

This guide covers deployment configuration, network access, and Google OAuth setup.

## Issues Addressed

1. **Network Fetch Errors**: When accessing from a network device, API calls fail because the client uses relative paths (`/api`) which don't work across different origins.
2. **Google OAuth Authorization Error**: The `origin_mismatch` error occurs when the JavaScript origin isn't registered in Google Cloud Console.
3. **Email/Password Not Retrievable**: This is a symptom of failed API requests due to incorrect API base URL configuration.

---

## 1. Environment Variables Configuration

### Client Environment Variables (`client/.env`)

Create or update `client/.env` with the following:

```env
# API Base URL - CRITICAL for network/production access
# For local development (same machine):
# VITE_API_BASE=/api

# For network access (other devices on same network):
# Replace with your server's IP address and port
# Example: VITE_API_BASE=http://192.168.1.100:5000/api

# For production (with domain):
# VITE_API_BASE=https://api.yourdomain.com/api
# OR if using same domain: VITE_API_BASE=/api

# Google OAuth Client ID (for "Continue with Google" button)
# Must match the client ID configured in Google Cloud Console
VITE_GOOGLE_CLIENT_ID=your_google_client_id_here.apps.googleusercontent.com
```

### Server Environment Variables (`server/.env`)

Ensure your `server/.env` includes:

```env
# Database
MONGO_URI=mongodb+srv://user:pass@cluster/dbname

# JWT
JWT_SECRET=your_jwt_secret_here

# Email Configuration
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_app_password

# CORS - Add all client URLs that will access the API
# For local development:
CLIENT_URL=http://localhost:5173

# For network access, add your network IP:
# CLIENT_URL=http://192.168.1.100:5173

# For production, add your domain:
# CLIENT_URL=https://yourdomain.com
# CLIENT_URLS=https://yourdomain.com,https://www.yourdomain.com

# Google OAuth (backend verification)
GOOGLE_CLIENT_ID=your_google_client_id_here.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your_google_client_secret_here

# Other settings...
NODE_ENV=production
PORT=5000
```

---

## 2. Network Access Configuration

### Problem
When accessing the app from another device on the network (e.g., mobile phone), API calls fail because:
- The client uses relative paths (`/api`) which resolve to the device's own IP, not the server
- CORS may block requests if the origin isn't whitelisted

### Solution

#### Step 1: Find Your Server's IP Address

**Windows:**
```powershell
ipconfig
# Look for "IPv4 Address" under your active network adapter
# Example: 192.168.1.100
```

**Mac/Linux:**
```bash
ifconfig
# or
ip addr show
```

#### Step 2: Update Client Environment

In `client/.env`, set:
```env
VITE_API_BASE=http://YOUR_SERVER_IP:5000/api
```

**Example:**
```env
VITE_API_BASE=http://192.168.1.100:5000/api
```

#### Step 3: Update Server CORS

In `server/.env`, add your network IP:
```env
CLIENT_URL=http://192.168.1.100:5173
# Or use CLIENT_URLS for multiple origins:
CLIENT_URLS=http://localhost:5173,http://192.168.1.100:5173,http://YOUR_PHONE_IP:5173
```

#### Step 4: Restart Both Servers

After changing environment variables:
```bash
# Stop both servers (Ctrl+C)
# Then restart:
npm run dev
```

#### Step 5: Access from Network Device

On your phone/other device, open:
```
http://YOUR_SERVER_IP:5173
```

**Note:** Make sure both devices are on the same network (same Wi-Fi).

---

## 3. Google OAuth Configuration

### Problem
The `origin_mismatch` error (Error 400) occurs because Google OAuth requires all JavaScript origins to be registered in Google Cloud Console.

### Solution

#### Step 1: Go to Google Cloud Console

1. Visit: https://console.cloud.google.com/
2. Select your project (or create one)
3. Go to **APIs & Services** → **Credentials**

#### Step 2: Find or Create OAuth 2.0 Client ID

1. Under **OAuth 2.0 Client IDs**, find your existing client ID or create a new one
2. Click on the client ID to edit it

#### Step 3: Add Authorized JavaScript Origins

In the **Authorized JavaScript origins** section, add ALL origins where your app will be accessed:

**For Development:**
```
http://localhost:5173
http://127.0.0.1:5173
```

**For Network Access:**
```
http://YOUR_SERVER_IP:5173
http://192.168.1.100:5173
```

**For Production:**
```
https://yourdomain.com
https://www.yourdomain.com
```

**Important:** 
- Use `http://` for local/network, `https://` for production
- Include the port number if not using standard ports (80 for http, 443 for https)
- No trailing slashes

#### Step 4: Add Authorized Redirect URIs (if needed)

For OAuth flows that redirect, add:
```
http://localhost:5000/auth/google/callback
http://YOUR_SERVER_IP:5000/auth/google/callback
https://yourdomain.com/auth/google/callback
```

#### Step 5: Save and Wait

- Click **Save**
- Changes may take a few minutes to propagate
- Clear browser cache if issues persist

#### Step 6: Verify Client ID

Ensure your `client/.env` and `server/.env` both use the same `GOOGLE_CLIENT_ID`:
```env
# client/.env
VITE_GOOGLE_CLIENT_ID=123456789-abcdefghijklmnop.apps.googleusercontent.com

# server/.env
GOOGLE_CLIENT_ID=123456789-abcdefghijklmnop.apps.googleusercontent.com
```

---

## 4. Production Deployment with Domain

### Step 1: Build the Client

```bash
cd client
npm run build
```

This creates a `client/dist` folder with production-ready files.

### Step 2: Configure Environment Variables

**Client (`client/.env`):**
```env
VITE_API_BASE=https://api.yourdomain.com/api
# OR if API is on same domain:
VITE_API_BASE=/api

VITE_GOOGLE_CLIENT_ID=your_client_id.apps.googleusercontent.com
```

**Server (`server/.env`):**
```env
NODE_ENV=production
CLIENT_URL=https://yourdomain.com
CLIENT_URLS=https://yourdomain.com,https://www.yourdomain.com

GOOGLE_CLIENT_ID=your_client_id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your_client_secret
```

### Step 3: Serve Static Files

The server already serves static files from `server/public`. You can:
- Copy `client/dist/*` to `server/public/`
- Or configure your web server (Nginx/Apache) to serve the client

### Step 4: Update Google OAuth Origins

In Google Cloud Console, add your production domain:
```
https://yourdomain.com
https://www.yourdomain.com
```

### Step 5: Start Production Server

```bash
cd server
npm start
# or use PM2:
pm2 start src/server.js --name messiah-api
```

---

## 5. Testing Checklist

After configuration, test:

- [ ] **Local Access**: `http://localhost:5173` - Login/Register works
- [ ] **Network Access**: `http://YOUR_IP:5173` from another device - Login/Register works
- [ ] **Google Login**: "Continue with Google" button appears and works
- [ ] **API Calls**: Check browser DevTools Network tab - no CORS errors
- [ ] **Email/Password**: Can register and login with email/password
- [ ] **Production**: If deployed, test with domain

---

## 6. Common Issues & Solutions

### Issue: "Failed to fetch" on network device
**Solution:** 
- Check `VITE_API_BASE` in `client/.env` points to server IP
- Verify server is running and accessible
- Check firewall allows port 5000 and 5173

### Issue: "origin_mismatch" Google error
**Solution:**
- Add the exact origin (with protocol, domain, port) to Google Cloud Console
- Wait 5-10 minutes for changes to propagate
- Clear browser cache

### Issue: CORS errors in console
**Solution:**
- Add client URL to `CLIENT_URL` or `CLIENT_URLS` in `server/.env`
- Restart server after changes

### Issue: Email/password not working
**Solution:**
- Check API base URL is correct
- Verify server is running
- Check browser console for errors
- Ensure backend email configuration is correct

---

## 7. Security Notes

1. **Never commit `.env` files** - They contain sensitive credentials
2. **Use HTTPS in production** - Required for Google OAuth and secure data transmission
3. **Keep secrets secure** - Rotate JWT secrets and API keys regularly
4. **Limit CORS origins** - Only add trusted domains to `CLIENT_URLS`

---

## Quick Reference

### Development (Same Machine)
```env
# client/.env
VITE_API_BASE=/api
VITE_GOOGLE_CLIENT_ID=your_id

# server/.env
CLIENT_URL=http://localhost:5173
GOOGLE_CLIENT_ID=your_id
```

### Network Access (Other Devices)
```env
# client/.env
VITE_API_BASE=http://192.168.1.100:5000/api
VITE_GOOGLE_CLIENT_ID=your_id

# server/.env
CLIENT_URL=http://192.168.1.100:5173
GOOGLE_CLIENT_ID=your_id
```

### Production (Domain)
```env
# client/.env
VITE_API_BASE=https://api.yourdomain.com/api
VITE_GOOGLE_CLIENT_ID=your_id

# server/.env
CLIENT_URL=https://yourdomain.com
GOOGLE_CLIENT_ID=your_id
GOOGLE_CLIENT_SECRET=your_secret
```

---

**Need Help?** Check browser console (F12) and server logs for detailed error messages.


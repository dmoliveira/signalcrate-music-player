/// <reference types="vite/client" />
import { driveScope, DriveError, type DriveSession } from './drive'

type TokenResponse = { access_token?: string; scope?: string; expires_in?: number; error?: string }
type Identity = {
  initTokenClient: (options: {
    client_id: string; scope: string; include_granted_scopes: boolean; prompt: string
    callback: (result: TokenResponse) => void; error_callback: () => void
  }) => { requestAccessToken: () => void }
  revoke: (token: string, done: () => void) => void
}
function identity() {
  return (window as Window & { google?: { accounts?: { oauth2?: Identity } } }).google?.accounts?.oauth2
}

export const validClient = (id: string) => /^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(id)
const configured = import.meta.env.VITE_GOOGLE_DRIVE_CLIENT_ID?.trim() || ''
export const clientId = validClient(configured) ? configured : ''

// Load Google Identity Services only after a listener elects to connect.
let loading: Promise<Identity> | undefined
export function loadIdentity() {
  const ready = identity()
  if (ready) return Promise.resolve(ready)
  loading ??= new Promise<Identity>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true
    const fail = () => {
      script.remove()
      loading = undefined
      reject(new DriveError('Google sign-in could not load. Check your connection or use Drive for desktop.'))
    }
    const timeout = window.setTimeout(fail, 15000)
    script.onload = () => {
      clearTimeout(timeout)
      const api = identity()
      if (api) resolve(api)
      else fail()
    }
    script.onerror = () => { clearTimeout(timeout); fail() }
    document.head.append(script)
  })
  return loading
}

export function authorize(id: string) {
  return new Promise<DriveSession>((resolve, reject) => {
    const api = identity()
    if (!api || !validClient(id)) return reject(new DriveError('Enter a Google OAuth web client ID.'))
    const timeout = window.setTimeout(() => reject(new DriveError('Sign-in timed out. Try again.')), 120000)
    const client = api.initTokenClient({
      client_id: id, scope: driveScope, include_granted_scopes: false, prompt: 'select_account',
      callback(result) {
        window.clearTimeout(timeout)
        const lifetime = Number(result.expires_in)
        if (result.error || !result.access_token || !result.scope?.split(' ').includes(driveScope) ||
            !Number.isFinite(lifetime) || lifetime <= 0) {
          reject(new DriveError('Allow read-only Google Drive access to browse folders.'))
          return
        }
        resolve({ accessToken: result.access_token, expiresAt: Date.now() + lifetime * 1000 })
      },
      error_callback: () => {
        window.clearTimeout(timeout)
        reject(new DriveError('Sign-in closed or blocked. Allow pop-ups and try again.'))
      }
    })
    client.requestAccessToken()
  })
}

export function revokeDrive(session: DriveSession) {
  try { identity()?.revoke(session.accessToken, () => {}) }
  catch { /* The player can still discard the session when Google is unreachable. */ }
}

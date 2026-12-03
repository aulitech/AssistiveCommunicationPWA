// The way in. Reached before anything else, so it carries its own dwell-time
// control: anyone who needs a slow dwell has to be able to set one before they
// can sign in at all.

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  SIGN_IN,
  SignInCancelled,
  configuredProviders,
  finishGoogleSignIn,
  isGoogleReturn,
  type OAuthUser,
  type Provider,
} from './auth'
import { useSettings } from '../ui/settings'
import { DEFAULT_SETTINGS, saveCalendarGrant, type User } from '../core/store'
import { holdAccessToken } from '../listen/calendar'
import { AppLogoIcon, AppleIcon, FacebookIcon, GoogleIcon } from '../ui/icons'
import { DwellButton, DwellCursor, DwellLink, ScrollPane, SettingSpinner } from '../ui/controls'
import { seconds } from '../ui/units'

const FEATURES = [
  { icon: '👁️', title: 'Dwell selection', body: 'No tapping or clicking — hover and hold to choose.' },
  { icon: '🔊', title: 'Instant speech', body: 'Selected phrases are spoken aloud immediately.' },
  { icon: '📱', title: 'Works offline', body: 'Install it and it keeps working with no network.' },
  {
    icon: '🔒',
    title: 'Stays on your device',
    body: 'Your phrases and settings are kept on this device. Nothing sends them anywhere until you turn it on.',
  },
]

const PROVIDER_LABELS: Record<Provider, string> = {
  google: 'Google',
  apple: 'Apple',
  facebook: 'Facebook',
}

export function SignInPage({ onSignIn }: { onSignIn: (user: User) => void }) {
  const { settings, update } = useSettings()
  const providers = useMemo(() => configuredProviders(), [])
  // Back from Google, the page opens already signing in.
  const [loading, setLoading] = useState<User['provider'] | null>(() => (isGoogleReturn() ? 'google' : null))
  const [error, setError] = useState<string | null>(null)

  const signedIn = useCallback(
    (oauthUser: OAuthUser) =>
      onSignIn({
        name: oauthUser.name,
        email: oauthUser.email,
        provider: oauthUser.provider,
        avatar: oauthUser.avatar,
        // The provider's own id, kept because it is the only thing that means
        // "the same account" on a second device — see `accountId`. Nothing is
        // sent anywhere: it is hashed on this device into the address a
        // synchronized board is stored under.
        sub: oauthUser.sub,
      }),
    [onSignIn],
  )

  const failed = useCallback((err: unknown) => {
    // Closing the popup, or saying no on Google's screen, is a decision, not a
    // failure — say nothing.
    if (!(err instanceof SignInCancelled)) setError(err instanceof Error ? err.message : 'Sign-in failed')
    setLoading(null)
  }, [])

  // **The second half of signing in with Google**, on the page Google sent
  // somebody back to. The calendar's grant is kept once the board is theirs —
  // `onSignIn` has made it so by then — and never before, or it would be kept
  // under whoever had the device last.
  useEffect(() => {
    if (!isGoogleReturn()) return
    let live = true
    finishGoogleSignIn().then(
      ({ user, calendar }) => {
        if (!live) return
        signedIn(user)
        if (calendar) {
          saveCalendarGrant({ refreshToken: calendar.refreshToken, scope: calendar.tokens.scope })
          holdAccessToken(calendar.refreshToken, calendar.tokens)
        }
      },
      err => live && failed(err),
    )
    return () => {
      live = false
    }
  }, [signedIn, failed])

  const handleOAuth = useCallback(
    async (provider: User['provider']) => {
      if (provider === 'guest') {
        onSignIn({ name: 'Guest', email: '', provider: 'guest' })
        return
      }
      setError(null)
      setLoading(provider)
      try {
        signedIn(await SIGN_IN[provider]())
      } catch (err) {
        failed(err)
      }
    },
    [onSignIn, signedIn, failed],
  )

  const dwellMs = settings.actionDwellMs

  return (
    <div className="signin-page">
      {/* The page is laid out to fit without scrolling wherever it can — see
          the height tiers in the stylesheet — but a short landscape phone with
          three providers on offer will still overflow. When it does, the arrows
          are the only way down: a dwell user has no wheel and no scrollbar. */}
      <ScrollPane paneClassName="signin-content">
        <div className="signin-brand">
          <div className="signin-logo">
            <AppLogoIcon />
          </div>
          <h1 className="signin-app-name">Peri</h1>
          <p className="signin-tagline">
            Assistive communication,
            <br />
            driven entirely by pointing and dwell.
          </p>
        </div>

        <div className="signin-features">
          {FEATURES.map(f => (
            <div key={f.title} className="signin-feature">
              <span className="signin-feature-icon" aria-hidden="true">
                {f.icon}
              </span>
              <div>
                <div className="signin-feature-title">{f.title}</div>
                <div className="signin-feature-body">{f.body}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="signin-actions">
          {loading ? (
            <div className="signin-loading">
              <div className="signin-spinner" />
              <span>Signing in with {loading.charAt(0).toUpperCase() + loading.slice(1)}…</span>
            </div>
          ) : (
            <>
              {error && (
                <div className="signin-error" role="alert">
                  <span aria-hidden="true">⚠</span> {error}
                </div>
              )}

              {/* Dwell time has to be adjustable before sign-in, or anyone who
                  needs a slow dwell cannot comfortably get into the app. */}
              <div className="signin-dwell">
                <span className="signin-dwell-label">Dwell time</span>
                <SettingSpinner
                  value={settings.actionDwellMs}
                  defaultValue={DEFAULT_SETTINGS.actionDwellMs}
                  name="dwell time"
                  min={300}
                  max={2000}
                  step={100}
                  format={seconds}
                  onValue={v => update({ actionDwellMs: v })}
                />
              </div>

              {/* Only providers with credentials are offered. Showing a button
                  that can only fail is worse than not showing it at all. */}
              {providers.map(p => (
                <DwellButton
                  key={p}
                  className="auth-btn"
                  label={`Continue with ${PROVIDER_LABELS[p]}`}
                  onSelect={() => handleOAuth(p)}
                  durationMs={dwellMs}
                >
                  <div className="auth-btn-inner">
                    {p === 'google' && <GoogleIcon />}
                    {p === 'apple' && <AppleIcon />}
                    {p === 'facebook' && <FacebookIcon />}
                    <span>Continue with {PROVIDER_LABELS[p]}</span>
                    <div className="auth-dwell-bar" />
                  </div>
                </DwellButton>
              ))}

              {providers.length > 0 && (
                <div className="signin-divider">
                  <span>or</span>
                </div>
              )}

              <DwellButton
                className="auth-btn"
                label="Continue as guest"
                onSelect={() => handleOAuth('guest')}
                durationMs={dwellMs}
              >
                <div className="auth-btn-inner">
                  <span className="auth-guest-icon" aria-hidden="true">
                    👤
                  </span>
                  <span>Continue as guest</span>
                  <div className="auth-dwell-bar" />
                </div>
              </DwellButton>

              <p className="signin-legal">
                By continuing you agree to our <DwellLink href="/terms">Terms of Service</DwellLink> and{' '}
                <DwellLink href="/privacy">Privacy Policy</DwellLink>. Signing in only personalises this device —
                your phrases and settings are saved locally either way, and nothing sends them anywhere until you
                turn it on.
              </p>
            </>
          )}
        </div>
      </ScrollPane>

      <DwellCursor />
    </div>
  )
}

'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { SiteSelect } from '../../components/site-select';
import { FeedbackToast, toast } from '../../components/toast';
import { Turnstile } from '../../components/turnstile';
import { PasswordField } from '../../components/password-field';
import styles from './auth.module.css';

type Mode = 'login' | 'signup' | 'reset' | 'newpassword';
const titles = { login: 'Log in', signup: 'Create an account', reset: 'Reset your password', newpassword: 'Choose a new password' };

export function AuthForm({ mode }: { mode: Mode }) {
  const signup = mode === 'signup';
  const reset = mode === 'reset';
  const newPassword = mode === 'newpassword';
  const router = useRouter();
  const searchParams = useSearchParams();
  const requested = searchParams.get('next') || '';
  const destination = requested === '/myaccount/post' || requested === '/myaccount/favorites' || /^\/browse\/(?:[a-z0-9-]+\/){4,}\d+$/.test(requested) ? requested : '/myaccount';
  const [gender, setGender] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [captchaAttempt, setCaptchaAttempt] = useState(0);
  const [showResend,setShowResend]=useState(searchParams.get('verification')==='pending');
  // Second step of logging in when the account has two-step verification on.
  const [twoFactor, setTwoFactor] = useState(mode === 'login' && searchParams.get('step') === 'two-factor');
  const [message, setMessage] = useState(searchParams.get('error') ? 'Google sign-in could not be completed. Please try again or use email.' : '');
  useEffect(()=>{if(searchParams.get('email')==='verified')toast.success('Email verified. You can now log in.');if(searchParams.get('email')==='invalid')toast.error('This verification link has expired or was already used.');},[searchParams]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');
    const data = new FormData(event.currentTarget);
    const resend=(event.nativeEvent as SubmitEvent).submitter?.getAttribute('value')==='resend-verification';
    if ((signup && !gender) || ((signup || newPassword) && data.get('password') !== data.get('confirm'))) {
      setMessage(signup && !gender ? 'Select your gender.' : 'The passwords do not match.');
      return;
    }
    if (!captchaToken) { setMessage('Complete the security check first.'); return; }
    const body = reset ? {email:String(data.get('email')).trim(),captchaToken} : newPassword ? {token:searchParams.get('token'),password:String(data.get('password')),captchaToken} : signup
      ? { email: String(data.get('email')).trim(), username: String(data.get('username')).trim(), password: String(data.get('password')), captchaToken }
      : { email: String(data.get('email')).trim(), password: String(data.get('password')), captchaToken };
    try {
      setBusy(true);
      const response = await fetch(resend ? '/api/auth/resend-verification-public' : reset ? '/api/auth/request-password-reset' : newPassword ? '/api/auth/reset-password' : signup ? '/api/auth/register' : '/api/auth/login', {
        method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {if(result.code==='EMAIL_NOT_VERIFIED')setShowResend(true);throw new Error(result.error || 'Unable to continue right now.');}
      if (resend) {toast.success(result.alreadyVerified?'Your email is already verified. You can log in.':'Verification email sent. Check your inbox before logging in.');setCaptchaToken('');setCaptchaAttempt(value=>value+1);return;}
      if (reset) {toast.info('If this email belongs to an active member account, a reset link has been sent.');setCaptchaToken('');setCaptchaAttempt(value=>value+1);return;}
      if (result.twoFactorRequired) { setTwoFactor(true); setCaptchaToken(''); return; }
      if (newPassword) {window.dispatchEvent(new Event('bpn-session-change'));toast.success('Password updated. Log in with your new password.');router.replace('/auth');return;}
      if (signup) toast[result.verificationEmailSent === false ? 'warning' : 'success'](result.verificationEmailSent === false ? 'Account created, but the email could not be sent. Use Resend verification email on the login screen.' : 'Account created. Check your inbox to verify your email, then log in.');
      window.dispatchEvent(new Event('bpn-session-change'));
      router.replace(signup ? '/auth?verification=pending' : destination);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to continue right now.');
      setCaptchaToken(''); setCaptchaAttempt(value => value + 1);
    } finally { setBusy(false); }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage('');
    const code = String(new FormData(event.currentTarget).get('code') || '').trim();
    try {
      setBusy(true);
      const response = await fetch('/api/auth/login/two-factor', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { if (response.status === 401) { setTwoFactor(false); setCaptchaAttempt(value => value + 1); } throw new Error(result.error || 'That code did not work.'); }
      window.dispatchEvent(new Event('bpn-session-change'));
      router.replace(destination); router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'That code did not work.'); }
    finally { setBusy(false); }
  }

  if (twoFactor) return <main id="main" className={styles.page}>
    <section className={styles.card} aria-labelledby="auth-heading">
      <div className={styles.heading}><h1 id="auth-heading">Enter your code</h1></div>
      <div className={styles.content}>
        <form className={styles.form} onSubmit={verifyCode}>
          <p className={styles.notice}>Open your authenticator app and enter the 6-digit code for BackpageNew, or use one of your backup codes.</p>
          <label className={styles.field}>Code<input name="code" inputMode="numeric" autoComplete="one-time-code" placeholder="123456" maxLength={20} required autoFocus /></label>
          <button className={styles.submit} type="submit" disabled={busy}>{busy ? 'Checking…' : 'Log in'}</button>
          <FeedbackToast message={message} />
        </form>
      </div>
    </section>
    <p className={styles.switch}><button type="button" className={styles.textButton} onClick={() => { setTwoFactor(false); setMessage(''); router.replace('/auth'); }}>Back to log in</button></p>
  </main>;

  return <main id="main" className={styles.page}>
    <section className={styles.card} aria-labelledby="auth-heading">
      <div className={styles.heading}><h1 id="auth-heading">{titles[mode]}</h1></div>
      <div className={styles.content}>
        {!reset && !newPassword && <>
          <button type="button" className={styles.google} disabled={busy} onClick={() => { setBusy(true); window.location.assign('/api/auth/google/start?next=' + encodeURIComponent(destination)); }}>
            <svg aria-hidden="true" viewBox="0 0 48 48" width="18" height="18"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.5 9.5 0 0 1-4.1 6.1v5.1h6.6c3.9-3.6 6.1-8.8 6.1-14.9Z" /><path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.6l-6.6-5.1c-1.8 1.2-4.2 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.5H5.8v5.3A20 20 0 0 0 24 44Z" /><path fill="#FBBC05" d="M12.6 27.7a12 12 0 0 1 0-7.4V15H5.8a20 20 0 0 0 0 18l6.8-5.3Z" /><path fill="#EA4335" d="M24 11.8c3 0 5.6 1 7.7 3l5.8-5.8A19.3 19.3 0 0 0 24 4 20 20 0 0 0 5.8 15l6.8 5.3A12 12 0 0 1 24 11.8Z" /></svg>
            Continue with Google
          </button>
          <p className={styles.divider}>or continue with email</p>
        </>}
        <form className={styles.form} method="post" onSubmit={submit}>
          {signup && <><label className={styles.field}>Username<input name="username" autoComplete="username" placeholder="Letters and numbers only" pattern="[A-Za-z0-9]+" required /></label><SiteSelect label="Gender" name="gender" value={gender} onChange={setGender} required options={['Woman', 'Man', 'Nonbinary', 'Another identity', 'Prefer not to say'].map((label) => ({ value: label, label }))} placeholder="Select your gender" /></>}
          {!newPassword && <label className={styles.field}>Email<input name="email" type="email" autoComplete={mode === 'login' ? 'username' : 'email'} placeholder="you@example.com" required /></label>}
          {!reset && <><div className={styles.field}><div className={styles.fieldHeading}><label htmlFor="account-password">Password</label>{mode === 'login' && <Link href="/auth?mode=reset">Forgot password?</Link>}</div><PasswordField id="account-password" name="password" autoComplete={signup || newPassword ? 'new-password' : 'current-password'} placeholder={signup || newPassword ? 'At least 12 characters' : 'Enter your password'} minLength={signup || newPassword ? 12 : undefined} required /></div><p className={styles.notice}>{signup ? 'Choose a password you only use for BackpageNew.' : 'BackpageNew will never ask you to share your password by email or chat.'}</p></>}
          {signup && <><label className={styles.field}>Confirm password<PasswordField name="confirm" autoComplete="new-password" placeholder="Enter your password again" required /></label><div className={styles.consent}><input id="account-terms" type="checkbox" required /><div><label htmlFor="account-terms">I agree to the </label><Link href="/terms">Terms of Service</Link> and have read the <Link href="/privacy">Privacy Policy</Link>.</div></div></>}
          {newPassword && <label className={styles.field}>Confirm password<PasswordField name="confirm" autoComplete="new-password" required /></label>}
          <Turnstile key={captchaAttempt} onToken={setCaptchaToken} onError={() => setMessage('Security check could not load. Please refresh and try again.')} />
          <button className={styles.submit} type="submit" disabled={busy || !captchaToken}>{busy ? 'Please wait…' : reset ? 'Send reset link' : titles[mode]}</button>
          {mode==='login'&&showResend&&<><p className={styles.verificationHelp}>Verify your email before logging in. To receive a new link, enter your email and password above and complete the security check.</p><button className={styles.resend} type="submit" value="resend-verification" disabled={busy||!captchaToken}>Resend verification email</button></>}
          <FeedbackToast message={message} />
          {mode === 'login' && <p className={styles.legal}>This site is protected by Cloudflare Turnstile and the <a href="https://www.cloudflare.com/privacypolicy/">Privacy Policy</a> and <a href="https://www.cloudflare.com/website-terms/">Terms of Service</a> apply.</p>}
        </form>
      </div>
    </section>
    <p className={styles.switch}>{mode === 'login' ? <>Don&apos;t have an account yet? <Link href={'/auth?mode=signup&next=' + encodeURIComponent(destination)}>Create an account</Link></> : mode === 'signup' ? <>Already have an account? <Link href={'/auth?next=' + encodeURIComponent(destination)}><strong>Log in here</strong></Link></> : <Link href="/auth">Back to log in</Link>}</p>
  </main>;
}

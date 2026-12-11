import { useEffect } from 'react';
import { captchaOn, loadCaptcha } from '../lib/recaptcha';

/**
 * In a form that uses reCAPTCHA: loads Google's script and shows Google's badge at the bottom right of the screen,
 * only while the form is open (components.css, .has-captcha). The form gets its token with captchaToken().
 */
export default function Recaptcha() {
  useEffect(() => {
    if (!captchaOn) return undefined;
    loadCaptcha().catch(() => {});
    document.body.classList.add('has-captcha');
    return () => document.body.classList.remove('has-captcha');
  }, []);
  return null;
}

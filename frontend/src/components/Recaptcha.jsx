import { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { site } from '../config/site';

// Loads Google reCAPTCHA v2 once per page and renders a checkbox widget.
// The token passed to onChange must be verified by the Python backend
// (POST https://www.google.com/recaptcha/api/siteverify) before accepting a form.

let loader;
function loadScript() {
  if (window.grecaptcha?.render) return Promise.resolve(window.grecaptcha);
  if (!loader) {
    loader = new Promise((resolve, reject) => {
      window.__onRecaptchaLoad = () => resolve(window.grecaptcha);
      const s = document.createElement('script');
      s.src = 'https://www.google.com/recaptcha/api.js?onload=__onRecaptchaLoad&render=explicit';
      s.async = true;
      s.defer = true;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }
  return loader;
}

export default function Recaptcha({ onChange }) {
  const box = useRef(null);
  const id = useRef(null);
  const [failed, setFailed] = useState(false);
  const cb = useRef(onChange);
  cb.current = onChange;

  useEffect(() => {
    let alive = true;
    loadScript()
      .then((g) => {
        if (!alive || !box.current || id.current !== null) return;
        id.current = g.render(box.current, {
          sitekey: site.recaptchaSiteKey,
          callback: (t) => cb.current?.(t),
          'expired-callback': () => cb.current?.(null),
        });
      })
      .catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, []);

  return (
    <div className="captcha">
      {failed ? (
        <div className="captcha__fallback"><ShieldCheck /> reCAPTCHA could not load. Check your connection.</div>
      ) : (
        <div ref={box} />
      )}
    </div>
  );
}

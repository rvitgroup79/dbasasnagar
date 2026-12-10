import { useRef } from 'react';
import { Upload } from 'lucide-react';

const MB = 1024 * 1024;
/** What is wrong with a chosen payment receipt, or null. The same rules as the API (middleware/upload.js). */
export const slipProblem = (file) => {
  if (!file) return 'Choose your payment receipt first.';
  if (!/\.(pdf|jpe?g|png)$/i.test(file.name)) return 'Upload a PDF, JPG or PNG file.';
  if (file.size > 5 * MB) return 'The file is larger than 5 MB. Please upload a smaller one.';
  return null;
};

/**
 * Choosing the payment receipt: new registrations, membership renewals and subscriptions paid from the e-Diary.
 * `optional`: the payment can be sent without it — a smaller box with its own label, and the file can be taken out again.
 */
export default function SlipField({ id, file, error, onChange, optional = false }) {
  const input = useRef(null);
  return (
    <div className="field">
      {optional && (
        <div className="slip-head">
          <label htmlFor={id} className="field__label">Payment receipt (optional)</label>
          {file && <button type="button" className="link-btn" onClick={() => { input.current.value = ''; onChange(null); }}>Remove</button>}
        </div>
      )}
      <label className={`dropzone${optional ? ' dropzone--row' : ''}${error ? ' dropzone--invalid' : ''}`}>
        <input ref={input} id={id} type="file" accept=".pdf,.jpg,.jpeg,.png" className="sr-only" aria-label="Payment receipt" aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-err` : undefined}
          onChange={(e) => onChange(e.target.files?.[0] ?? null)} />
        <Upload />
        <strong>{file ? file.name : 'Choose the receipt or screenshot'}</strong>
        <span>PDF, JPG or PNG · up to 5 MB</span>
      </label>
      {error && <span id={`${id}-err`} className="field__error">{error}</span>}
    </div>
  );
}

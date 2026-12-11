import { useEffect, useRef, useState } from 'react';
import { FileText } from 'lucide-react';

/** A web address for the chosen image, to show it before it is uploaded. Null for a PDF, or no file. */
function usePreview(file) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!file || !/\.(jpe?g|png|webp)$/i.test(file.name)) { setUrl(null); return undefined; }
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url;
}

/**
 * The box to choose a file in, which then shows the chosen image (a PDF: its name) with "Change" and "Remove".
 * `photo`: a person's photo, shown in portrait shape as on the ID card. Other props go to the file input.
 */
export default function FilePicker({ file, onChange, icon: Icon, title, hint, alt, photo = false, ...input }) {
  const ref = useRef(null);
  const preview = usePreview(file);
  const [broken, setBroken] = useState(false); // not really an image: show its name only
  useEffect(() => setBroken(false), [file]);
  const picture = preview && !broken;
  const choose = (e) => {
    const f = e.target.files?.[0];
    e.target.value = ''; // kept by the form, so the same file can be chosen again after removing it
    if (f) onChange(f); // "Cancel" in the file window keeps the one chosen before
  };
  return (
    <div className="filepick">
      <label className={`dropzone${picture ? ' dropzone--picture' : ''}${input['aria-invalid'] ? ' dropzone--invalid' : ''}`}>
        <input ref={ref} type="file" className="sr-only" onChange={choose} {...input} />
        {picture
          ? <img className={`filepick__img${photo ? ' filepick__img--photo' : ''}`} src={preview} alt={alt} onError={() => setBroken(true)} />
          : file ? <FileText /> : <Icon />}
        <strong>{file ? file.name : title}</strong>
        <span>{file ? `${file.size < 1024 * 1024 ? `${Math.max(1, Math.round(file.size / 1024))} KB` : `${(file.size / 1024 / 1024).toFixed(1)} MB`} · Click to change` : hint}</span>
      </label>
      {file && <button type="button" className="link-btn filepick__remove" onClick={() => { onChange(null); ref.current?.focus(); }}>Remove</button>}
    </div>
  );
}

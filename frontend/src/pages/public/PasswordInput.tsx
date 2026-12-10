import { Eye, EyeOff } from 'lucide-react';
import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { translate } from '../../i18n';
import { TextInput } from '../../components/audience';
import './audience-discover.css';

/** A password field with a show/hide toggle. Field supplies id, aria-describedby and aria-invalid. */
export const PasswordInput = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { toggle?: boolean }
>(function PasswordInput({ id, toggle = true, ...props }, ref) {
  const [shown, setShown] = useState(false);
  return (
    <div className="dc-password">
      <TextInput {...props} ref={ref} id={id} type={shown ? 'text' : 'password'} />
      {toggle ? (
        <button
          type="button"
          className="dc-password-toggle"
          aria-label={
            shown
              ? translate('public:loginPage_anMatKhau')
              : translate('public:loginPage_hienMatKhau')
          }
          aria-controls={id}
          aria-pressed={shown}
          onClick={() => setShown((value) => !value)}
        >
          {shown ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
        </button>
      ) : null}
    </div>
  );
});

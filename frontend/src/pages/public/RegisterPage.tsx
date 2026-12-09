import { translate } from '../../i18n';
import { useTranslation } from 'react-i18next';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, Field, TextInput } from '../../components/audience';
import { PasswordInput } from './PasswordInput';
import './discover.css';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthError, AuthLayout } from '../../components/layout/AuthLayout';
import { configuredHttpsUrl } from '../../config/configuredHttpsUrl';
import { useAuth } from '../../features/auth/AuthContext';
import { authReturnPath } from '../../features/auth/authReturn';
import { getRoleHome } from '../../features/auth/roleRoutes';

const accountTermsUrl = configuredHttpsUrl(import.meta.env.VITE_ACCOUNT_TERMS_URL);
const privacyUrl = configuredHttpsUrl(import.meta.env.VITE_PRIVACY_URL);

function PolicyLink({ href, label }: { href: string | null; label: string }) {
  return href ? (
    <a href={href} target="_blank" rel="noreferrer">
      {label}
    </a>
  ) : (
    label
  );
}

export function RegisterPage() {
  useTranslation();
  const { register, user, loading } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const confirmPassword = useRef<HTMLInputElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [passwordMismatch, setPasswordMismatch] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading || !user) return;
    navigate(authReturnPath(state) ?? getRoleHome(user.role), { replace: true });
  }, [loading, navigate, state, user]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || submitting) return;
    const data = new FormData(event.currentTarget);
    const password = String(data.get('password'));
    setError(null);
    if (password !== data.get('confirmPassword')) {
      setPasswordMismatch(true);
      confirmPassword.current?.focus();
      return;
    }
    setPasswordMismatch(false);
    setSubmitting(true);
    try {
      const email = String(data.get('email')).trim();
      await register(
        email,
        password,
        String(data.get('fullName')).trim(),
        String(data.get('phone')).trim() || null,
      );
      navigate('/login', {
        state: { from: authReturnPath(state), registeredEmail: email },
        replace: true,
      });
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : translate('public:registerPage_khongTheTaoTaiKhoanCuaBan'),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title={translate('public:registerPage_taoTaiKhoan')}
      description={<p>{translate('public:registerPage_taoTaiKhoanDeDatSuKien')}</p>}
    >
      <form className="dc-form" onSubmit={submit}>
        <AuthError message={error} />
        <Field label={translate('public:registerPage_hoVaTen')}>
          <TextInput name="fullName" autoComplete="name" required />
        </Field>
        <Field label={translate('public:registerPage_diaChiEmail')}>
          <TextInput type="email" name="email" autoComplete="email" spellCheck={false} required />
        </Field>
        <Field label={translate('public:registerPage_soDienThoaiTuyChon')}>
          <TextInput type="tel" name="phone" autoComplete="tel" />
        </Field>
        <Field
          label={translate('public:registerPage_matKhau')}
          hint={translate('public:registerPage_itNhat8KyTu')}
        >
          <PasswordInput
            name="password"
            autoComplete="new-password"
            minLength={8}
            onChange={() => setPasswordMismatch(false)}
            required
          />
        </Field>
        <Field
          label={translate('public:registerPage_xacNhanMatKhau')}
          error={
            passwordMismatch ? translate('public:registerPage_matKhauXacNhanKhongKhop') : undefined
          }
        >
          <PasswordInput
            ref={confirmPassword}
            name="confirmPassword"
            autoComplete="new-password"
            minLength={8}
            onChange={() => setPasswordMismatch(false)}
            required
          />
        </Field>
        <div className="dc-check">
          <input
            id="account-terms"
            type="checkbox"
            aria-labelledby="account-terms-label"
            required
          />
          <div id="account-terms-label">
            <label htmlFor="account-terms">{translate('public:registerPage_toiDongYVoi')}</label>{' '}
            <PolicyLink href={accountTermsUrl} label={translate('public:registerPage_dieuKhoan')} />{' '}
            {translate('public:registerPage_va')}{' '}
            <PolicyLink
              href={privacyUrl}
              label={translate('public:registerPage_chinhSachQuyenRiengTu')}
            />
            .
          </div>
        </div>
        <Button variant="primary" type="submit" loading={submitting} disabled={loading}>
          {submitting
            ? translate('public:registerPage_dangTaoTaiKhoan')
            : translate('public:registerPage_taoTaiKhoan')}
        </Button>
      </form>
      <p className="dc-form-alt">
        {translate('public:registerPage_daCoTaiKhoan')}{' '}
        <Link to="/login" state={{ from: authReturnPath(state) }}>
          {translate('public:registerPage_dangNhap')}
        </Link>
      </p>
    </AuthLayout>
  );
}

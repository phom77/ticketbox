import { translate } from '../../i18n';
import { useTranslation } from 'react-i18next';
import { useEffect, useState, type FormEvent } from 'react';
import { Button, Callout, Field, TextInput } from '../../components/audience';
import { PasswordInput } from './PasswordInput';
import './discover.css';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthError, AuthLayout } from '../../components/layout/AuthLayout';
import { useAuth } from '../../features/auth/AuthContext';
import { authReturnPath, type AuthPageState } from '../../features/auth/authReturn';
import { getRoleHome } from '../../features/auth/roleRoutes';

export function LoginPage() {
  useTranslation();
  const { login, user, loading } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const authState = state as AuthPageState | null;
  const returnState = { from: authReturnPath(authState) };
  const registeredEmail =
    typeof authState?.registeredEmail === 'string' ? authState.registeredEmail : '';
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (loading || !user) return;
    navigate(authReturnPath(state) ?? getRoleHome(user.role), { replace: true });
  }, [loading, navigate, state, user]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || submitting) return;
    const data = new FormData(event.currentTarget);
    setError(null);
    setSubmitting(true);
    try {
      await login(String(data.get('email')).trim(), String(data.get('password')));
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : translate('public:loginPage_emailHoacMatKhauKhongDung'),
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title={translate('public:loginPage_dangNhap')}
      description={<p>{translate('public:loginPage_dangNhapDeXemVeDonHang')}</p>}
    >
      {registeredEmail ? (
        <div className="dc-form-note">
          <Callout
            tone="success"
            role="status"
            title={translate('public:loginPage_taiKhoanDaTao')}
          />
        </div>
      ) : null}
      <form className="dc-form" onSubmit={submit}>
        <AuthError message={error} />
        <Field label={translate('public:loginPage_diaChiEmail')}>
          <TextInput
            type="email"
            name="email"
            defaultValue={registeredEmail}
            autoComplete="email"
            spellCheck={false}
            required
          />
        </Field>
        <Field label={translate('public:loginPage_matKhau')}>
          <PasswordInput name="password" autoComplete="current-password" required />
        </Field>
        <Link className="dc-form-link" to="/forgot-password" state={returnState}>
          {translate('public:loginPage_quenMatKhau')}
        </Link>
        <Button variant="primary" type="submit" loading={submitting} disabled={loading}>
          {submitting
            ? translate('public:loginPage_dangDangNhap')
            : translate('public:loginPage_dangNhap')}
        </Button>
      </form>
      <p className="dc-form-alt">
        {translate('public:loginPage_moiDungTicketbox')}{' '}
        <Link to="/register" state={returnState}>
          {translate('public:loginPage_taoTaiKhoan')}
        </Link>
      </p>
    </AuthLayout>
  );
}

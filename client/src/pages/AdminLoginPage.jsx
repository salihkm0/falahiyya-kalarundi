import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { api, setAuth } from '../api';
import LoadingButton from '../components/LoadingButton';

export default function AdminLoginPage({ onLogin }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await api.login(identifier, password);
      setAuth(data.token, data.user);
      if (onLogin) onLogin(data.user);
      navigate('/admin');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ maxWidth: '430px', margin: '2rem auto' }}>
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.5rem' }}>
          <ShieldCheck size={26} color="var(--primary)" />
          <h1 style={{ margin: 0, fontSize: '1.35rem' }}>Admin &amp; Staff Login</h1>
        </div>
        <p style={{ margin: '0 0 1.25rem', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
          Sign in with your registered email or mobile number and password.
        </p>

        {error && (
          <div className="alert alert-error" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="login-id">Email or Mobile Number *</label>
            <input
              id="login-id"
              name="identifier"
              type="text"
              required
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="e.g. salihkm000@gmail.com or 8157024638"
            />
          </div>

          <div className="field">
            <label htmlFor="login-pw">Password *</label>
            <input
              id="login-pw"
              name="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
            />
          </div>

          <LoadingButton
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%' }}
            loading={loading}
            loadingText="Signing in..."
          >
            Sign In
          </LoadingButton>
        </form>
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Ticket, Award, ClipboardList, ShieldCheck, Search } from 'lucide-react';

export default function HomePage() {
  const [regNo, setRegNo] = useState('');
  const navigate = useNavigate();

  function handleQuickLookup(e) {
    e.preventDefault();
    const cleaned = regNo.trim();
    if (!cleaned) return;
    navigate(`/hall-ticket?regNo=${encodeURIComponent(cleaned)}`);
  }

  return (
    <div>
      <section
        className="card"
        style={{
          background: 'linear-gradient(135deg, #0d6e4f 0%, #094935 100%)',
          color: '#fff',
          padding: '2.25rem 1.75rem',
          marginBottom: '1.5rem',
          border: 'none',
        }}
      >
        <div style={{ maxWidth: '680px' }}>
          <span
            className="badge"
            style={{
              background: 'rgba(255,255,255,0.16)',
              color: '#fff',
              marginBottom: '0.75rem',
            }}
          >
            Falahiyya Madrasa Examination Portal
          </span>
          <h1 style={{ margin: '0 0 0.6rem', fontSize: 'clamp(1.6rem, 3vw, 2.25rem)', lineHeight: 1.2 }}>
            Hall Tickets, Exam Class Slips &amp; Student Results
          </h1>
          <p style={{ margin: '0 0 1.4rem', color: 'rgba(255,255,255,0.88)', fontSize: '1rem' }}>
            Enter your unique Register No to download your Hall Ticket or check your subject-wise exam results.
          </p>

          <search>
            <form
              onSubmit={handleQuickLookup}
              style={{
                display: 'flex',
                gap: '0.6rem',
                flexWrap: 'wrap',
                alignItems: 'stretch',
              }}
            >
              <label htmlFor="quick-regno" className="sr-only" style={{ position: 'absolute', left: '-9999px' }}>
                Register Number
              </label>
              <input
                id="quick-regno"
                name="regNo"
                type="text"
                value={regNo}
                onChange={(e) => setRegNo(e.target.value)}
                placeholder="Enter Register No (e.g. 48)"
                required
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                style={{
                  flex: '1 1 220px',
                  padding: '0.7rem 0.95rem',
                  borderRadius: '8px',
                  border: 'none',
                  fontSize: '0.98rem',
                  color: '#13221c',
                }}
              />
              <button
                type="submit"
                className="btn"
                style={{
                  background: '#f5c451',
                  color: '#13221c',
                  fontWeight: 700,
                  padding: '0.7rem 1.2rem',
                }}
              >
                <Search size={18} />
                Get Hall Ticket
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  if (regNo.trim()) {
                    navigate(`/results?regNo=${encodeURIComponent(regNo.trim())}`);
                  } else {
                    navigate('/results');
                  }
                }}
                style={{
                  background: 'rgba(255,255,255,0.16)',
                  color: '#fff',
                  border: '1px solid rgba(255,255,255,0.35)',
                }}
              >
                Check Result
              </button>
            </form>
          </search>
        </div>
      </section>

      <section className="grid-4">
        <Link to="/hall-ticket" className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <div style={{ color: 'var(--primary)' }}>
            <Ticket size={28} />
          </div>
          <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Student Hall Ticket</h2>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            Look up and print official exam hall tickets by unique Register No.
          </p>
        </Link>

        <Link to="/results" className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <div style={{ color: 'var(--primary)' }}>
            <Award size={28} />
          </div>
          <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Exam Results</h2>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            View individual subject marks, grades, attendance, or class-wise result sheets.
          </p>
        </Link>

        <Link to="/class-slips" className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <div style={{ color: 'var(--primary)' }}>
            <ClipboardList size={28} />
          </div>
          <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Exam Class Slips</h2>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            Generate printable class attendance &amp; invigilation slips for each exam hall.
          </p>
        </Link>

        <Link to="/admin/login" className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          <div style={{ color: 'var(--accent)' }}>
            <ShieldCheck size={28} />
          </div>
          <h2 style={{ margin: 0, fontSize: '1.08rem' }}>Admin Portal</h2>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)' }}>
            Manage students, single/bulk class promotion, marks, hall tickets &amp; class slips.
          </p>
        </Link>
      </section>
    </div>
  );
}

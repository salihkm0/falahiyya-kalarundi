import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Printer, Search, Download } from 'lucide-react';
import { api, downloadPdf } from '../api';
import HallTicketCard from '../components/HallTicketCard';

export default function HallTicketPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [regNo, setRegNo] = useState(searchParams.get('regNo') || '');
  const [examNames, setExamNames] = useState([]);
  const [examNameId, setExamNameId] = useState('');
  const [ticketData, setTicketData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.getExamNames().then((list) => {
      setExamNames(list);
      if (list.length > 0) setExamNameId(list[list.length - 1]._id);
    }).catch(() => {});
  }, []);

  async function fetchTicket(targetRegNo, targetExamId) {
    const cleaned = targetRegNo.trim();
    if (!cleaned) return;
    setLoading(true);
    setError('');
    try {
      const data = await api.getHallTicket(cleaned, targetExamId);
      setTicketData(data);
    } catch (err) {
      setTicketData(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const initialReg = searchParams.get('regNo');
    if (initialReg) {
      setRegNo(initialReg);
      fetchTicket(initialReg, examNameId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSubmit(e) {
    e.preventDefault();
    if (!regNo.trim()) return;
    setSearchParams({ regNo: regNo.trim() });
    fetchTicket(regNo, examNameId);
  }

  return (
    <div>
      <div className="card no-print" style={{ marginBottom: '1.5rem' }}>
        <h1 style={{ margin: '0 0 0.35rem', fontSize: '1.35rem' }}>Student Hall Ticket</h1>
        <p style={{ margin: '0 0 1.1rem', color: 'var(--text-muted)', fontSize: '0.92rem' }}>
          Enter the student&apos;s unique Register No to view and print their official Hall Ticket.
        </p>

        <search>
          <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap', alignItems: 'flex-end' }}>
            <div className="field" style={{ flex: '1 1 220px', marginBlockEnd: 0 }}>
              <label htmlFor="ht-regno">Register No *</label>
              <input
                id="ht-regno"
                name="regNo"
                type="text"
                required
                value={regNo}
                onChange={(e) => setRegNo(e.target.value)}
                placeholder="e.g. 48"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>

            {examNames.length > 0 && (
              <div className="field" style={{ flex: '0 1 240px', marginBlockEnd: 0 }}>
                <label htmlFor="ht-exam">Examination</label>
                <select
                  id="ht-exam"
                  name="examNameId"
                  value={examNameId}
                  onChange={(e) => setExamNameId(e.target.value)}
                >
                  {examNames.map((ex) => (
                    <option key={ex._id} value={ex._id}>
                      {ex.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={loading}>
              <Search size={17} />
              {loading ? 'Searching...' : 'Find Hall Ticket'}
            </button>

            {ticketData && (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() =>
                    downloadPdf(
                      `/public/hall-ticket/${encodeURIComponent(ticketData.student.regNo)}/pdf${
                        examNameId ? `?examNameId=${encodeURIComponent(examNameId)}` : ''
                      }`,
                      `hall-ticket-${ticketData.student.regNo}.pdf`
                    ).catch((err) => setError(err.message))
                  }
                >
                  <Download size={17} />
                  Download PDF
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => window.print()}
                >
                  <Printer size={17} />
                  Print
                </button>
              </>
            )}
          </form>
        </search>
      </div>

      {error && <div className="alert alert-error no-print">{error}</div>}

      {ticketData && (
        <HallTicketCard
          student={ticketData.student}
          classInfo={ticketData.student.classNumber}
          examName={ticketData.examName}
          schedule={ticketData.schedule}
          examController={ticketData.examController}
        />
      )}
    </div>
  );
}

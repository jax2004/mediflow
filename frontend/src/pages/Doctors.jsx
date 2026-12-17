import { useEffect, useState } from 'react';
import api, { errMsg } from '../api/api.js';
import DoctorCard from '../components/DoctorCard.jsx';

const EMPTY = { specialization: '', city: '', mode: '', maxFees: '' };
const LIMIT = 9;

export default function Doctors() {
  const [form, setForm] = useState(EMPTY); // what user is typing
  const [filters, setFilters] = useState(EMPTY); // applied on submit
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ doctors: [], total: 0, limit: LIMIT });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    // send only non-empty filters (backend rejects empty strings)
    const params = { page, limit: LIMIT };
    for (const [k, v] of Object.entries(filters)) {
      const t = v.trim();
      if (t) params[k] = t;
    }

    setLoading(true);
    setError('');
    api
      .get('/doctors', { params })
      .then((res) => !cancelled && setData(res.data))
      .catch((err) => !cancelled && setError(errMsg(err)))
      .finally(() => !cancelled && setLoading(false));

    return () => {
      cancelled = true; // ignore stale responses
    };
  }, [filters, page]);

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    setFilters(form);
  };

  const onReset = () => {
    setForm(EMPTY);
    setFilters(EMPTY);
    setPage(1);
  };

  const totalPages = Math.max(Math.ceil(data.total / (data.limit || LIMIT)), 1);

  return (
    <div className="container">
      <h2>Find a doctor</h2>

      <form className="filters" onSubmit={onSubmit}>
        <label>
          Specialization
          <input name="specialization" value={form.specialization} onChange={onChange} placeholder="e.g. Cardio" />
        </label>
        <label>
          City
          <input name="city" value={form.city} onChange={onChange} placeholder="e.g. Kolkata" />
        </label>
        <label>
          Mode
          <select name="mode" value={form.mode} onChange={onChange}>
            <option value="">Any</option>
            <option value="online">Online</option>
            <option value="offline">Offline</option>
          </select>
        </label>
        <label>
          Max fees (₹)
          <input name="maxFees" type="number" min="0" value={form.maxFees} onChange={onChange} />
        </label>
        <button className="btn" type="submit">Search</button>
        <button className="btn btn-outline" type="button" onClick={onReset}>Reset</button>
      </form>

      {error && <p className="error">{error}</p>}
      {loading && <p className="muted center">Loading doctors...</p>}

      {!loading && !error && data.doctors.length === 0 && (
        <div className="card center">
            <p>No doctors found.</p>
            <p className="muted">Try removing some filters and search again.</p>
        </div>
      )}

      {!loading && !error && data.doctors.length > 0 && (
        <>
          <p className="muted">{data.total} doctor(s) found</p>
          <div className="cards-grid">
            {data.doctors.map((d) => (
              <DoctorCard key={d._id} doctor={d} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="pager">
              <button className="btn btn-outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Prev
              </button>
              <span>Page {page} of {totalPages}</span>
              <button className="btn btn-outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
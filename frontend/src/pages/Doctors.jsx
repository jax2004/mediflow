import { useEffect, useMemo, useState } from 'react';
import api, { errMsg } from '../api/api.js';
import DoctorCard from '../components/DoctorCard.jsx';
import Icon from '../components/Icons.jsx';

const EMPTY = { specialization: '', city: '', mode: '', maxFees: '' };
const LIMIT = 9;

export default function Doctors() {
  const [form, setForm] = useState(EMPTY); // what user is typing
  const [filters, setFilters] = useState(EMPTY); // applied on submit
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState('default'); // sorts only the current page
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

  // client-side sort on the doctors of the current page
  const sortedDoctors = useMemo(() => {
    const list = [...data.doctors];
    if (sort === 'fees_asc') list.sort((a, b) => a.fees - b.fees);
    if (sort === 'fees_desc') list.sort((a, b) => b.fees - a.fees);
    if (sort === 'exp_desc') list.sort((a, b) => (b.experienceYears || 0) - (a.experienceYears || 0));
    return list;
  }, [data.doctors, sort]);

  const totalPages = Math.max(Math.ceil(data.total / (data.limit || LIMIT)), 1);

  return (
    <div className="dp">
      <section className="dp-hero">
        <div className="dp-hero-text">
          <h1>Find a doctor</h1>
          <p>Search by speciality, city or fees and book a slot in under a minute.</p>
        </div>
        <svg className="dp-pulse" viewBox="0 0 360 80" aria-hidden="true">
          <polyline points="0,40 120,40 140,10 160,70 180,25 195,40 270,40 285,22 300,52 310,40 360,40" />
        </svg>
      </section>

      <form className="dp-search" onSubmit={onSubmit}>
        <label className="dp-label">
          Specialization
          <span className="dp-field">
            <span className="dp-ic"><Icon name="steth" /></span>
            <input name="specialization" value={form.specialization} onChange={onChange} placeholder="e.g. Cardio" />
          </span>
        </label>

        <label className="dp-label">
          City
          <span className="dp-field">
            <span className="dp-ic"><Icon name="pin" /></span>
            <input name="city" value={form.city} onChange={onChange} placeholder="e.g. Kolkata" />
          </span>
        </label>

        <label className="dp-label">
          Mode
          <span className="dp-field">
            <span className="dp-ic"><Icon name="video" /></span>
            <select name="mode" value={form.mode} onChange={onChange}>
              <option value="">Any</option>
              <option value="online">Online</option>
              <option value="offline">Offline</option>
            </select>
            <span className="dp-chev"><Icon name="chevron" size={16} /></span>
          </span>
        </label>

        <label className="dp-label">
          Max fees (₹)
          <span className="dp-field">
            <span className="dp-ic">₹</span>
            <input name="maxFees" type="number" min="0" value={form.maxFees} onChange={onChange} placeholder="Any amount" />
          </span>
        </label>

        <div className="dp-btns">
          <button className="dp-btn" type="submit">
            <Icon name="search" size={17} /> Search
          </button>
          <button className="dp-btn dp-btn-ghost" type="button" onClick={onReset}>Reset</button>
        </div>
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
          <div className="dp-bar">
            <p className="dp-count">
              <strong>{data.total} {data.total === 1 ? 'doctor' : 'doctors'}</strong> found
            </p>
            <span className="dp-sort">
              <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort doctors">
                <option value="default">Sort: Default</option>
                <option value="fees_asc">Sort: Lowest fees</option>
                <option value="fees_desc">Sort: Highest fees</option>
                <option value="exp_desc">Sort: Most experience</option>
              </select>
              <span className="dp-chev"><Icon name="chevron" size={16} /></span>
            </span>
          </div>

          <div className="dp-grid">
            {sortedDoctors.map((d) => (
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
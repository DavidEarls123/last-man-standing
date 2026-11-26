import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Alert, Card, CopyButton, Empty, SecretValue, Spinner, Stat, Toast, useAsync } from '../components/ui.jsx';
import PersonPicker from '../components/PersonPicker.jsx';
import { formatShort } from '../lib/format.js';
import Logo from '../components/Logo.jsx';
import { usePlatform } from '../platform.jsx';

const SECTIONS = ['Overview', 'Leagues', 'People', 'Results', 'Checks', 'Notifications', 'Branding', 'Security', 'Audit'];

export default function SuperAdminPage() {
  const [section, setSection] = useState('Overview');
  const [toast, setToast] = useState('');
  const [error, setError] = useState('');

  const shared = { setToast, setError };

  return (
    <div className="stack">
      <div>
        <h1>Platform administration</h1>
        <p className="muted small" style={{ marginTop: 4 }}>
          Everything on the platform: leagues, their admins, people, results and notifications.
        </p>
      </div>

      <div className="segmented">
        {SECTIONS.map((name) => (
          <button key={name} type="button" className={name === section ? 'active' : ''} onClick={() => setSection(name)}>
            {name}
          </button>
        ))}
      </div>

      <Alert tone="error">{error}</Alert>

      {section === 'Overview' && <OverviewSection {...shared} />}
      {section === 'Leagues' && <LeaguesSection {...shared} />}
      {section === 'People' && <PeopleSection {...shared} />}
      {section === 'Results' && <ResultsSection {...shared} />}
      {section === 'Checks' && <ChecksSection {...shared} />}
      {section === 'Notifications' && <NotificationsSection {...shared} />}
      {section === 'Branding' && <BrandingSection {...shared} />}
      {section === 'Security' && <SecuritySection {...shared} />}
      {section === 'Audit' && <AuditSection />}

      <Toast message={toast} onDone={() => setToast('')} />
    </div>
  );
}

function OverviewSection({ setToast, setError }) {
  const { data, loading, error, reload } = useAsync(() => api.get('/api/admin/overview'));
  const [search, setSearch] = useState('');
  if (loading) return <Spinner />;
  if (error) return <Alert tone="error">{error}</Alert>;

  const answer = (request, status) => async () => {
    const outcome = window.prompt(status === 'resolved'
      ? 'What did you do? (optional — the admin is emailed this)'
      : 'Why not? (optional — the admin is emailed this)') ?? '';
    try {
      await api.post(`/api/admin/change-requests/${request.id}`, { status, outcome });
      setToast?.(`${request.leagueName}: request ${status}`);
      reload();
    } catch (answerError) {
      setError?.(answerError.message);
    }
  };

  return (
    <div className="stack">
      <Card title="At a glance">
        <div className="grid-3">
          <Stat value={data.counts.users} label="Accounts" />
          <Stat value={data.counts.leagues} label="Leagues" />
          <Stat value={data.counts.activeLeagues} label="Running" tone="accent" />
          <Stat value={data.counts.entries} label="Entries" />
          <Stat value={data.counts.queuedNotifications} label="Queued msgs" />
          <Stat value={data.counts.failedNotifications} label="Failed msgs" tone={data.counts.failedNotifications ? 'danger' : undefined} />
        </div>
      </Card>

      {/* A locked admin cannot go round the lock, so an unanswered request is a
          blocked league. It sits above everything else until it is dealt with. */}
      {data.changeRequests?.length > 0 && (
        <Card title={`Change requests (${data.changeRequests.length})`}>
          <Alert tone="warn">
            These league admins cannot change their own settings. Until you answer, they are stuck.
          </Alert>
          <div className="list">
            {data.changeRequests.map((request) => (
              <div key={request.id} className="list-item" style={{ alignItems: 'flex-start' }}>
                <div className="grow">
                  <div className="strong">{request.leagueName}</div>
                  <div className="small" style={{ marginTop: 2 }}>{request.message}</div>
                  <div className="tiny dim">
                    {request.requestedByName} · {formatShort(request.createdAt)}
                  </div>
                </div>
                <span className="row-tight">
                  <Link className="btn-ghost btn-sm" to={`/leagues/${request.leagueId}/admin`}>Open</Link>
                  <button className="btn-primary btn-sm" type="button" onClick={answer(request, 'resolved')}>Done</button>
                  <button className="btn-ghost btn-sm" type="button" onClick={answer(request, 'declined')}>Decline</button>
                </span>
              </div>
            ))}
          </div>
          <p className="tiny dim" style={{ marginBottom: 0, marginTop: 10 }}>
            <strong>Done</strong> and <strong>Decline</strong> both email the admin back. To let them
            edit it themselves instead, open the league and use <strong>Reopen setup</strong> — that
            answers the request too.
          </p>
        </Card>
      )}

      <LeagueList leagues={data.leagues} search={search} setSearch={setSearch} compact />
    </div>
  );
}

function LeaguesSection({ setToast, setError }) {
  const seasons = useAsync(() => api.get('/api/admin/seasons'));
  const overview = useAsync(() => api.get('/api/admin/overview'));
  const [form, setForm] = useState({ name: '', seasonId: '' });
  const [admin, setAdmin] = useState(null);
  const [search, setSearch] = useState('');

  useEffect(() => {
    if (!form.seasonId && seasons.data?.seasons?.length) {
      const current = seasons.data.seasons.find((season) => season.is_current) ?? seasons.data.seasons[0];
      setForm((previous) => ({ ...previous, seasonId: String(current.id) }));
    }
  }, [seasons.data, form.seasonId]);

  async function create(event) {
    event.preventDefault();
    setError('');
    try {
      const { league } = await api.post('/api/admin/leagues', {
        // No name means the server names it after whoever is running it.
        ...(form.name.trim() ? { name: form.name.trim() } : {}),
        seasonId: Number(form.seasonId),
        adminUserId: admin.id,
      });
      setToast(`"${league.name}" handed to ${admin.displayName}`);
      setForm({ ...form, name: '' });
      setAdmin(null);
      overview.reload();
    } catch (createError) {
      setError(createError.message);
    }
  }

  return (
    <div className="stack">
      <Card title="Hand a league to an admin">
        <p className="tiny dim" style={{ marginTop: 0 }}>
          Choose who runs it; that is the whole job. The name, the look, the crest, the start
          gameweek, the rules and anonymity are all theirs to set in the league's own Manage tab,
          and lock once they are happy. You can still edit any of it later by opening the league
          yourself.
        </p>
        <form className="stack" onSubmit={create}>
          <div className="field">
            <span className="field-label">Who runs it</span>
            <PersonPicker value={admin} onChange={setAdmin} />
          </div>
          <label className="field">
            Name <span className="tiny dim">— optional, they will rename it anyway</span>
            <input
              value={form.name}
              placeholder={admin ? `${admin.displayName}'s league` : 'Left blank, it is named after them'}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </label>
          {seasons.data?.seasons?.length > 1 && (
            <label className="field">
              Season
              <select value={form.seasonId} onChange={(event) => setForm({ ...form, seasonId: event.target.value })}>
                {seasons.data.seasons.map((season) => (
                  <option key={season.id} value={season.id}>
                    {season.name} ({season.gameweeks} GWs)
                  </option>
                ))}
              </select>
            </label>
          )}
          <button className="btn-primary" type="submit" disabled={!admin}>Create and hand over</button>
        </form>
      </Card>

      <LeagueList
        leagues={overview.data?.leagues ?? []}
        loading={overview.loading}
        search={search}
        setSearch={setSearch}
        onChange={overview.reload}
        setToast={setToast}
        setError={setError}
      />
    </div>
  );
}

/**
 * Every league, findable. A platform running one club is a list; a platform
 * running two hundred is a haystack, so this filters on anything you would
 * actually remember — the league's name, who runs it, its join code.
 */
function LeagueList({ leagues, loading, search, setSearch, onChange, setToast, setError, compact = false }) {
  const needle = search.trim().toLowerCase();
  const shown = needle
    ? leagues.filter((league) => [
        league.name, league.admin?.name, league.admin?.email, league.joinCode, league.status,
      ].some((field) => String(field ?? '').toLowerCase().includes(needle)))
    : leagues;

  return (
    <Card title={`Leagues (${leagues.length})`}>
      <div className="row" style={{ marginBottom: 10 }}>
        <input
          className="grow"
          placeholder="Search by league, admin or join code"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {needle && (
          <button className="btn-ghost btn-sm" type="button" onClick={() => setSearch('')}>Clear</button>
        )}
      </div>

      {loading && <Spinner />}
      {!loading && leagues.length === 0 && <Empty>No leagues yet — hand one to an admin above.</Empty>}
      {!loading && leagues.length > 0 && shown.length === 0 && (
        <Empty>Nothing matches “{search}”.</Empty>
      )}
      {needle && shown.length > 0 && (
        <p className="tiny dim" style={{ marginTop: 0 }}>
          {shown.length} of {leagues.length}
        </p>
      )}

      <div className="list">
        {shown.map((league) => (compact
          ? <LeagueLine key={league.id} league={league} />
          : <LeagueRow
              key={league.id} league={league} onChange={onChange}
              setToast={setToast} setError={setError}
            />
        ))}
      </div>
    </Card>
  );
}

/** The read-only shape, for the overview: who, what state, and a way in. */
function LeagueLine({ league }) {
  return (
    <div className="list-item">
      <div className="grow">
        <Link className="strong" to={`/leagues/${league.id}`}>{league.name}</Link>
        <div className="tiny muted">
          GW{league.startGameweek} · {league.active}/{league.entries} still in ·{' '}
          {league.admin ? league.admin.name : <span className="dim">no admin</span>}
          {league.launched
            ? <> · code <span className="mono">{league.joinCode}</span></>
            : ' · draft'}
        </div>
      </div>
      <span className={`badge ${league.status === 'completed' ? 'badge-gold' : 'badge-in'}`}>
        {league.status}
      </span>
      <Link className="btn-ghost btn-sm" to={`/leagues/${league.id}/admin`}>Manage</Link>
    </div>
  );
}

function LeagueRow({ league, onChange, setToast, setError }) {
  const [newAdmin, setNewAdmin] = useState(null);

  const act = (action) => async () => {
    setError('');
    try {
      await action();
      onChange();
    } catch (actionError) {
      setError(actionError.message);
    }
  };

  return (
    <div className="stack" style={{ gap: 8, padding: '11px 0', borderBottom: '1px solid var(--line-soft)' }}>
      <div className="spread">
        <div className="grow">
          <div><Link className="strong" to={`/leagues/${league.id}`}>{league.name}</Link></div>
          <div className="tiny muted">
            GW{league.startGameweek} ·{' '}
            {league.launched
              ? <>code <span className="mono">{league.joinCode}</span></>
              : <span className="badge badge-warn">draft — not launched</span>}{' · '}
            {league.admin ? `admin ${league.admin.name}` : 'no admin assigned'}
            {league.configLocked && ' · setup locked'}
            {!league.smsEnabled && ' · email only'}
          </div>
        </div>
        <span className="badge badge-pending">{league.status}</span>
      </div>
      <div className="row">
        <span className="grow"><PersonPicker value={newAdmin} onChange={setNewAdmin} placeholder="Hand to someone else" /></span>
        <button className="btn-sm btn-ghost" type="button" disabled={!newAdmin} onClick={act(async () => {
          await api.patch(`/api/admin/leagues/${league.id}`, { adminUserId: newAdmin.id });
          setNewAdmin(null);
          setToast('League admin updated');
        })}>Set admin</button>
        <button className="btn-sm btn-ghost" type="button" onClick={act(async () => {
          await api.patch(`/api/admin/leagues/${league.id}`, { smsEnabled: !league.smsEnabled });
          setToast(league.smsEnabled
            ? `Texts off for ${league.name} — email only`
            : `Texts on for ${league.name}`);
        })}>{league.smsEnabled ? 'Texts: on' : 'Texts: off'}</button>
        <button className="btn-sm btn-ghost" type="button" onClick={act(async () => {
          await api.post(`/api/admin/leagues/${league.id}/recompute`);
          setToast('League recomputed from the fixtures');
        })}>Recompute</button>
        <Link className="btn-sm btn-ghost" to={`/leagues/${league.id}/admin`}>Edit setup</Link>
        <button className="btn-sm btn-danger" type="button" onClick={act(async () => {
          if (!window.confirm(`Archive "${league.name}"?`)) return;
          await api.del(`/api/admin/leagues/${league.id}`);
          setToast('League archived');
        })}>Archive</button>
      </div>
    </div>
  );
}

function PeopleSection({ setToast, setError }) {
  const [query, setQuery] = useState('');
  const { data, loading, reload } = useAsync(() => api.get(`/api/admin/users?q=${encodeURIComponent(query)}`), [query]);
  const [form, setForm] = useState({ displayName: '', email: '', phone: '' });
  const [created, setCreated] = useState(null);
  const [reset, setReset] = useState(null);

  const act = (action) => async (event) => {
    event?.preventDefault();
    setError('');
    try {
      await action();
      reload();
    } catch (actionError) {
      setError(actionError.message);
    }
  };

  return (
    <div className="stack">
      <Card title="Create an account">
        <form className="stack" onSubmit={act(async () => {
          const result = await api.post('/api/admin/users', {
            displayName: form.displayName,
            email: form.email || undefined,
            phone: form.phone || undefined,
          });
          setCreated(result);
          setForm({ displayName: '', email: '', phone: '' });
          setToast('Account created');
        })}>
          <div className="grid-2">
            <label className="field">
              Name
              <input value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} required />
            </label>
            <label className="field">
              Email
              <input type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
            </label>
          </div>
          <label className="field">
            Mobile
            <input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
          </label>
          <button className="btn-primary" type="submit">Create account</button>
        </form>
        {created?.temporaryPassword && (
          <Alert tone="ok">
            <SecretValue
              label={`Temporary password for ${created.user.displayName}`}
              value={created.temporaryPassword}
              note="Shown once. Send it to them however you normally would — they can change it under Account."
            />
          </Alert>
        )}
        <p className="tiny dim" style={{ marginBottom: 0 }}>
          Only needed for somebody who has not signed up. To hand a league to someone who already
          has an account, go straight to Leagues and search for them.
        </p>
      </Card>

      <Card title="People">
        <input placeholder="Search name, email or phone" value={query} onChange={(event) => setQuery(event.target.value)} />
        {loading && <Spinner />}
        <div className="list" style={{ marginTop: 10 }}>
          {data?.users.map((user) => (
            <div key={user.id} className="list-item" style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
              <div className="grow">
                <div className="strong">
                  {user.displayName}
                  {user.isSuperAdmin && <span className="badge badge-admin" style={{ marginLeft: 8 }}>Platform</span>}
                  {user.adminOf.length > 0 && <span className="badge badge-admin" style={{ marginLeft: 8 }}>League admin</span>}
                </div>
                <div className="tiny muted">
                  {[user.email, user.phone].filter(Boolean).join(' · ')} · {user.leagues} league{user.leagues === 1 ? '' : 's'}
                  {user.status !== 'active' && ' · suspended'}
                </div>
              </div>
              <button className="btn-sm btn-ghost" type="button" onClick={act(async () => {
                const result = await api.patch(`/api/admin/users/${user.id}`, { resetPassword: true });
                // Beside their name, not at the top of the page: with a long
                // list you would otherwise reset someone halfway down and have
                // to scroll away from them to read what it gave you.
                setReset({ userId: user.id, password: result.temporaryPassword });
                setToast('Password reset');
              })}>Reset password</button>
              {!user.isSuperAdmin && (
                <button className="btn-sm btn-danger" type="button" onClick={act(async () => {
                  await api.patch(`/api/admin/users/${user.id}`, {
                    status: user.status === 'active' ? 'suspended' : 'active',
                  });
                  setToast(user.status === 'active' ? 'Account suspended' : 'Account restored');
                })}>{user.status === 'active' ? 'Suspend' : 'Restore'}</button>
              )}

              {reset?.userId === user.id && (
                <div style={{ flex: '1 1 100%', marginTop: 8 }}>
                  <Alert tone="ok">
                    <SecretValue
                      label={`New password for ${user.displayName}`}
                      value={reset.password}
                      note="Shown once. They can change it under Account once they are in."
                    />
                  </Alert>
                  <button className="btn-ghost btn-sm" type="button" onClick={() => setReset(null)}>Done</button>
                </div>
              )}
            </div>
          ))}
        </div>
        {data?.users.length === 0 && <Empty>Nobody matches that search.</Empty>}
      </Card>
    </div>
  );
}

function ResultsSection({ setToast, setError }) {
  const seasons = useAsync(() => api.get('/api/admin/seasons'));
  const [seasonId, setSeasonId] = useState(null);
  const [gameweek, setGameweek] = useState(1);

  useEffect(() => {
    if (!seasonId && seasons.data?.seasons?.length) {
      const current = seasons.data.seasons.find((season) => season.is_current) ?? seasons.data.seasons[0];
      setSeasonId(current.id);
    }
  }, [seasons.data, seasonId]);

  const weeks = useAsync(
    () => (seasonId ? api.get(`/api/admin/seasons/${seasonId}/gameweeks`) : Promise.resolve({ gameweeks: [] })),
    [seasonId],
  );
  const current = weeks.data?.gameweeks.find((week) => week.number === Number(gameweek));

  const save = (fixture, patch) => async () => {
    setError('');
    try {
      await api.patch(`/api/admin/fixtures/${fixture.id}`, patch);
      weeks.reload();
      setToast('Fixture updated — affected leagues re-settled');
    } catch (saveError) {
      setError(saveError.message);
    }
  };

  return (
    <div className="stack">
      <Card title="Fixtures and results">
        <p className="small muted" style={{ marginTop: 0 }}>
          Correcting a score here re-settles every league that used it.
        </p>
        <div className="grid-2">
          <label className="field">
            Season
            <select value={seasonId ?? ''} onChange={(event) => setSeasonId(Number(event.target.value))}>
              {seasons.data?.seasons.map((season) => (
                <option key={season.id} value={season.id}>{season.name}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Gameweek
            <select value={gameweek} onChange={(event) => setGameweek(Number(event.target.value))}>
              {weeks.data?.gameweeks.map((week) => (
                <option key={week.id} value={week.number}>GW{week.number}</option>
              ))}
            </select>
          </label>
        </div>
      </Card>

      {weeks.loading && <Spinner />}
      {current && (
        <Card title={`GW${current.number} · deadline ${formatShort(current.deadline)}`}>
          {current.fixtures.map((fixture) => (
            <FixtureEditor key={fixture.id} fixture={fixture} onSave={save} />
          ))}
        </Card>
      )}

      <Card title="Season data">
        <p className="small muted" style={{ marginTop: 0 }}>
          Load a generated sample season for testing. Live Premier League fixtures come from the
          football-data.org provider instead — see the README.
        </p>
        <button className="btn-ghost" type="button" onClick={async () => {
          if (!window.confirm('Seed sample fixtures? Existing fixtures are kept unless you reset.')) return;
          try {
            const result = await api.post('/api/admin/seasons/seed', { reset: false, backfillResults: false });
            setToast(`Seeded ${result.seasonName}: ${result.fixturesCreated} new fixtures`);
            seasons.reload();
            weeks.reload();
          } catch (seedError) {
            setError(seedError.message);
          }
        }}>Seed sample season</button>
      </Card>
    </div>
  );
}

function FixtureEditor({ fixture, onSave }) {
  const [home, setHome] = useState(fixture.home_score ?? '');
  const [away, setAway] = useState(fixture.away_score ?? '');
  const [status, setStatus] = useState(fixture.status);

  return (
    <div className="fixture">
      <div className="tiny muted">{formatShort(fixture.kickoff)}</div>
      <div className="row">
        <span className="grow small">{fixture.home_name}</span>
        <input style={{ width: 56 }} inputMode="numeric" value={home} onChange={(event) => setHome(event.target.value)} />
        <input style={{ width: 56 }} inputMode="numeric" value={away} onChange={(event) => setAway(event.target.value)} />
        <span className="grow small" style={{ textAlign: 'right' }}>{fixture.away_name}</span>
      </div>
      <div className="row">
        <select className="grow" value={status} onChange={(event) => setStatus(event.target.value)}>
          {['scheduled', 'live', 'finished', 'postponed', 'abandoned'].map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
        <button className="btn-sm btn-ghost" type="button" onClick={onSave(fixture, {
          homeScore: home === '' ? null : Number(home),
          awayScore: away === '' ? null : Number(away),
          status,
        })}>Save</button>
      </div>
    </div>
  );
}

/** Cross-check every league on the platform in one place. */
function ChecksSection() {
  const { data, loading, error, reload } = useAsync(() => api.get('/api/admin/verification'));
  if (loading) return <Spinner />;
  if (error) return <Alert tone="error">{error}</Alert>;

  return (
    <div className="stack">
      <Card title="Results double-check">
        <p className="small muted" style={{ marginTop: 0 }}>
          Every pick in every league recomputed from the fixture list and compared with what was
          recorded. Nothing is changed automatically; fix the score under Results, then recompute the
          league.
        </p>
        {data.failing === 0
          ? <Alert tone="ok">All {data.leagues.length} league{data.leagues.length === 1 ? '' : 's'} agree with the fixtures.</Alert>
          : <Alert tone="error">{data.failing} league{data.failing === 1 ? '' : 's'} need attention.</Alert>}
        <button className="btn-ghost btn-sm" type="button" style={{ marginTop: 10 }} onClick={reload}>
          Run again
        </button>
      </Card>

      {data.leagues.map((league) => (
        <Card key={league.leagueId} title={league.leagueName}>
          <div className="spread">
            <span className="small muted">
              {league.picksChecked} pick{league.picksChecked === 1 ? '' : 's'} · {league.entriesChecked} entrants ·{' '}
              {league.roundsSettled} settled round{league.roundsSettled === 1 ? '' : 's'}
            </span>
            <span className={`badge ${league.ok ? 'badge-in' : 'badge-out'}`}>
              {league.ok ? 'Agrees' : `${league.errors} wrong`}
            </span>
          </div>
          {league.issues.length > 0 && (
            <div className="list" style={{ marginTop: 10 }}>
              {league.issues.map((issue, index) => (
                <div className="list-item" key={index}>
                  <span className={`badge ${issue.severity === 'error' ? 'badge-out' : 'badge-warn'}`}>
                    {issue.severity === 'error' ? 'Wrong' : 'Check'}
                  </span>
                  <div className="grow">
                    <div className="small strong">
                      {issue.entryName ?? 'League'}{issue.round ? ` · round ${issue.round}` : ''}
                    </div>
                    <div className="tiny muted">{issue.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}

const REMINDER_CHOICES = [
  [4320, '3 days before'],
  [2880, '2 days before'],
  [1440, 'The day before'],
  [720, '12 hours before'],
  [120, '2 hours before'],
  [0, 'No reminder'],
];

const FINAL_CALL_CHOICES = [
  [60, '1 hour before'],
  [30, '30 minutes before'],
  [0, 'No final call'],
];

function NotificationsSection({ setToast, setError }) {
  const { data, loading, reload } = useAsync(() => api.get('/api/admin/settings'));
  const [draft, setDraft] = useState(null);

  useEffect(() => { if (data) setDraft(data.notifications); }, [data]);
  if (loading || !draft) return <Spinner />;

  const save = async () => {
    setError('');
    try {
      await api.put('/api/admin/settings/notifications', {
        enabled: draft.enabled,
        reminderOffsetsMinutes: draft.reminderOffsetsMinutes,
        finalCallOffsetMinutes: draft.finalCallOffsetMinutes,
        resultNotices: draft.resultNotices,
        channels: draft.channels,
      });
      setToast('Notification settings saved');
      reload();
    } catch (saveError) {
      setError(saveError.message);
    }
  };

  return (
    <div className="stack">
      <Card title="When players are reminded">
        <p className="small muted" style={{ marginTop: 0 }}>
          The default every league starts on, and keeps following unless its own admin changes it
          under Manage → Announcements. One reminder, to players who have not picked; the final
          call goes to everyone.
        </p>
        <label className="field">
          Remind players who have not picked
          <select
            value={draft.reminderOffsetsMinutes[0] ?? 0}
            onChange={(event) => setDraft({
              ...draft,
              reminderOffsetsMinutes: Number(event.target.value) ? [Number(event.target.value)] : [],
            })}
          >
            {REMINDER_CHOICES.map(([minutes, label]) => (
              <option key={minutes} value={minutes}>{label}</option>
            ))}
          </select>
        </label>
        <label className="field" style={{ marginTop: 12 }}>
          Final call, to everyone
          <select
            value={draft.finalCallOffsetMinutes ?? 0}
            onChange={(event) => setDraft({
              ...draft,
              finalCallOffsetMinutes: Number(event.target.value) || null,
            })}
          >
            {FINAL_CALL_CHOICES.map(([minutes, label]) => (
              <option key={minutes} value={minutes}>{label}</option>
            ))}
          </select>
        </label>

        <div className="stack" style={{ marginTop: 12 }}>
          <label className="checkbox">
            <input type="checkbox" checked={draft.enabled} onChange={(event) => setDraft({ ...draft, enabled: event.target.checked })} />
            <span>Send deadline reminders</span>
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={draft.resultNotices} onChange={(event) => setDraft({ ...draft, resultNotices: event.target.checked })} />
            <span>Tell players when they are through or out</span>
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={draft.channels.email}
              onChange={(event) => setDraft({ ...draft, channels: { ...draft.channels, email: event.target.checked } })} />
            <span>Email enabled platform-wide</span>
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={draft.channels.sms}
              onChange={(event) => setDraft({ ...draft, channels: { ...draft.channels, sms: event.target.checked } })} />
            <span>
              Texts enabled platform-wide
              <span className="tiny dim" style={{ display: 'block' }}>
                The master switch. Off here means no league sends texts, whatever its own
                setting. Each league can also be set to email only under Leagues.
              </span>
            </span>
          </label>
        </div>

        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn-primary" type="button" onClick={save}>Save settings</button>
          <button className="btn-ghost" type="button" onClick={async () => {
            const result = await api.post('/api/admin/notifications/run');
            setToast(`Queued ${result.queued}, sent ${result.sent}`);
          }}>Run now</button>
        </div>
      </Card>

      <OutboxCard />
    </div>
  );
}

const KIND_LABEL = {
  deadline_reminder: 'Deadline reminder',
  final_call: 'Final call',
  survived: 'Through to the next round',
  eliminated: 'Knocked out',
  reselect: 'Asked to pick again',
  announcement: 'Announcement from the league admin',
  welcome: 'Welcome',
};

/**
 * The outbox, grouped. One deadline reminder that went to sixteen people is one
 * line here, not sixteen — otherwise a single round buries everything else.
 * Open a batch to see who it went to and read any one of the messages.
 */
function OutboxCard() {
  const { data, loading, reload } = useAsync(() => api.get('/api/admin/notifications'));
  const [openBatch, setOpenBatch] = useState(null);
  const [openMessage, setOpenMessage] = useState(null);
  if (loading) return <Spinner />;

  const batches = data.batches ?? [];

  return (
    <Card title="Recent messages" action={
      <button className="btn-ghost btn-sm" type="button" onClick={reload}>Refresh</button>
    }>
      {batches.length === 0 && <Empty>Nothing sent yet.</Empty>}
      {batches.length > 0 && (
        <p className="tiny dim" style={{ marginTop: 0 }}>
          Grouped by what was sent and when. Open one to see the recipients and read a message.
          With no email or SMS service set up these are written here and printed to the server
          log rather than delivered — which is all you need for testing.
        </p>
      )}
      <div className="list" style={{ maxHeight: 520, overflowY: 'auto' }}>
        {batches.map((batch) => {
          const expanded = openBatch === batch.key;
          const people = batch.counts.total;
          return (
            <div key={batch.key} className="list-item" style={{ alignItems: 'flex-start' }}>
              <button
                type="button"
                className="batch-head"
                aria-expanded={expanded}
                onClick={() => { setOpenBatch(expanded ? null : batch.key); setOpenMessage(null); }}
              >
                <span className="row-tight" style={{ flexWrap: 'wrap' }}>
                  <span className={`badge ${
                    batch.counts.failed ? 'badge-out' : batch.counts.sent === people ? 'badge-in' : 'badge-pending'
                  }`}>
                    {batch.counts.failed
                      ? `${batch.counts.failed} failed`
                      : batch.counts.sent === people ? 'sent' : 'queued'}
                  </span>
                  <span className="small strong">
                    {people} {people === 1 ? 'player' : 'players'} notified
                  </span>
                </span>
                <span className="small" style={{ display: 'block', marginTop: 4 }}>
                  {KIND_LABEL[batch.kind] ?? batch.kind}
                  {batch.round != null && ` · round ${batch.round}`}
                  {batch.leagueName && ` · ${batch.leagueName}`}
                </span>
                <span className="tiny dim">
                  {formatShort(batch.scheduledFor)}
                  {batch.counts.email > 0 && ` · ${batch.counts.email} email`}
                  {batch.counts.sms > 0 && ` · ${batch.counts.sms} text`}
                </span>
              </button>

              {expanded && (
                <div className="stack" style={{ flex: '1 1 100%', gap: 6, marginTop: 8 }}>
                  {batch.recipients.map((recipient) => (
                    <div key={recipient.id}>
                      <button
                        type="button"
                        className="batch-recipient"
                        aria-expanded={openMessage === recipient.id}
                        onClick={() => setOpenMessage(openMessage === recipient.id ? null : recipient.id)}
                      >
                        <span className="grow">{recipient.name}</span>
                        <span className="tiny dim">{recipient.channel} · {recipient.status}</span>
                      </button>
                      {openMessage === recipient.id && (
                        <pre className="message-body">{recipient.subject}\n\n{recipient.body}</pre>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

/**
 * Run the platform under someone else's name for a trial, then put it back.
 *
 * Only the name and the mark move. Leagues, entrants, picks and results are
 * untouched either way, so reverting loses nothing anybody has done.
 */
function BrandingSection({ setToast, setError }) {
  const platform = usePlatform();
  const { data, loading, reload } = useAsync(() => api.get('/api/admin/branding'));
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data && !form) setForm({ company: data.branding.company, mark: data.branding.mark });
  }, [data, form]);

  if (loading || !form) return <Spinner />;

  const act = (action) => async () => {
    setBusy(true);
    setError('');
    try {
      const { branding } = await action();
      setForm({ company: branding.company, mark: branding.mark });
      await platform.reload();
      reload();
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setBusy(false);
    }
  };

  const live = data.branding;

  return (
    <div className="stack">
      <Card title="Platform name and mark">
        {live.isDefault ? (
          <Alert tone="ok">
            Running as <strong>{data.defaults.company}</strong> with its own mark — the real thing.
          </Alert>
        ) : (
          <Alert tone="warn">
            Running as <strong>{live.company}</strong>. Everyone who signs in sees this name, not
            {' '}{data.defaults.company}. Put it back with the button below whenever you want —
            nothing about the leagues depends on it.
          </Alert>
        )}

        <form className="stack" onSubmit={(event) => {
          event.preventDefault();
          act(async () => {
            const result = await api.put('/api/admin/branding', form);
            setToast(`Platform is now "${result.branding.company}"`);
            return result;
          })();
        }}>
          <label className="field">
            Name shown across the platform
            <input
              id="branding-company"
              value={form.company}
              onChange={(event) => setForm({ ...form, company: event.target.value })}
              maxLength={60}
              required
            />
            <span className="tiny dim">
              The top bar, the sign-in screen and the footer. Game and league names are unaffected.
            </span>
          </label>

          <div className="field">
            Mark
            <div className="mark-picker">
              {data.marks.map((mark) => (
                <button
                  key={mark.key}
                  type="button"
                  className={`mark-choice${form.mark === mark.key ? ' selected' : ''}`}
                  aria-pressed={form.mark === mark.key}
                  onClick={() => setForm({ ...form, mark: mark.key })}
                >
                  <span className={`mark-plate mark-${mark.key}`}>
                    <Logo size={30} hole="var(--pitch-deep)" variant={mark.key} />
                  </span>
                  <span className="mark-words">
                    <span className="strong small">{mark.label}</span>
                    <span className="tiny dim">{mark.note}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div className="row">
            <button className="btn-primary grow" type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Apply to the whole platform'}
            </button>
            {!live.isDefault && (
              <button className="btn-ghost" type="button" disabled={busy} onClick={act(async () => {
                const result = await api.del('/api/admin/branding');
                setToast(`Back to ${result.branding.company}`);
                return result;
              })}>Put it back</button>
            )}
          </div>
        </form>

        <p className="tiny dim" style={{ marginBottom: 0 }}>
          This is a display setting and nothing more. It is recorded in the audit log each time it
          changes, and it does not touch a single league, entry, pick or result — so a trial under
          another name can be reverted with nothing lost.
        </p>
      </Card>
    </div>
  );
}

function SecuritySection({ setToast, setError }) {
  const [codes, setCodes] = useState(null);

  return (
    <div className="stack">
      <Card title="Super admin recovery">
        <p className="small muted" style={{ marginTop: 0 }}>
          Three ways back in, in order of preference:
        </p>
        <ol className="small muted" style={{ paddingLeft: 20, marginTop: 0 }}>
          <li>Your long passphrase plus your authenticator app.</li>
          <li>A one-time recovery code — signs you in, clears the second factor and forces a new passphrase.</li>
          <li>
            Shell access to the server: <span className="mono">npm run superadmin:reset</span>. This one
            cannot be phished, and is the reason no email-based reset exists for this account.
          </li>
        </ol>
        <button className="btn-ghost" type="button" onClick={async () => {
          if (!window.confirm('Generate ten new recovery codes? Any unused old codes stop working.')) return;
          try {
            const result = await api.post('/api/admin/recovery-codes');
            setCodes(result.codes);
            setToast('New recovery codes generated');
          } catch (generateError) {
            setError(generateError.message);
          }
        }}>Generate new recovery codes</button>

        {codes && (
          <>
            <Alert tone="warn">
              Shown once. Print them or put them in a password manager now.
            </Alert>
            <div className="grid-2" style={{ marginTop: 10 }}>
              {codes.map((code) => <div key={code} className="code-box" style={{ fontSize: '1rem' }}>{code}</div>)}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

function AuditSection() {
  const { data, loading } = useAsync(() => api.get('/api/admin/audit?limit=200'));
  if (loading) return <Spinner />;
  return (
    <Card title="Audit log">
      <div className="table-wrap" style={{ maxHeight: 520, overflowY: 'auto' }}>
        <table>
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th></tr></thead>
          <tbody>
            {data.entries.map((entry) => (
              <tr key={entry.id}>
                <td className="muted">{formatShort(entry.created_at)}</td>
                <td>{entry.display_name ?? <span className="dim">system</span>}</td>
                <td className="mono tiny">{entry.action}</td>
                <td className="muted tiny">{entry.entity}{entry.entity_id ? ` #${entry.entity_id}` : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

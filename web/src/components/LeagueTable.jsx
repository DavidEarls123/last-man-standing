import { Link } from 'react-router-dom';
import { Card, Empty, Spinner } from './ui.jsx';

/**
 * Every league, findable. A platform running one club is a list; a platform
 * running two hundred is a haystack, so this filters on anything you would
 * actually remember — the league's name, who runs it, its join code.
 */
export default function LeagueList({
  leagues, loading, search, setSearch, title = 'Leagues',
  // The editable row lives with the screen that can edit; by default a league
  // is a line you can read and open.
  renderRow = (league) => <LeagueLine key={league.id} league={league} />,
}) {
  const needle = search.trim().toLowerCase();
  const matching = needle
    ? leagues.filter((league) => [
        league.name, league.admin?.name, league.admin?.email, league.joinCode, league.status,
      ].some((field) => String(field ?? '').toLowerCase().includes(needle)))
    : leagues;
  // Two hundred leagues is not something anybody scrolls through. Show a
  // screenful and let the search do the finding.
  const PAGE = 25;
  const shown = matching.slice(0, PAGE);
  const hidden = matching.length - shown.length;

  return (
    <Card title={`${title} (${leagues.length})`}>
      <div className="row" style={{ marginBottom: 10 }}>
        <input
          className="grow"
          placeholder="Search league, admin name, email or join code"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {needle && (
          <button className="btn-ghost btn-sm" type="button" onClick={() => setSearch('')}>Clear</button>
        )}
      </div>

      {loading && <Spinner />}
      {!loading && leagues.length === 0 && <Empty>No leagues yet — hand one to an admin above.</Empty>}
      {!loading && leagues.length > 0 && matching.length === 0 && (
        <Empty>Nothing matches “{search}”.</Empty>
      )}
      {matching.length > 0 && (needle || hidden > 0) && (
        <p className="tiny dim" style={{ marginTop: 0 }}>
          Showing {shown.length} of {needle ? `${matching.length} matching` : leagues.length}
          {hidden > 0 && ' — search by league, admin name, email or join code to narrow it down'}
        </p>
      )}

      <div className="list">
        {shown.map(renderRow)}
      </div>
    </Card>
  );
}

/** The read-only shape, for the overview: who, what state, and a way in. */
export function LeagueLine({ league }) {
  return (
    <div className="list-item">
      <div className="grow">
        <Link className="strong" to={`/leagues/${league.id}`}>{league.name}</Link>
        <div className="tiny muted">
          {/* The two endpoints that feed this name the same number differently. */}
          GW{league.startGameweek} · {league.active ?? 0}/{league.entries ?? league.totalEntries ?? 0} still in ·{' '}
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


import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TeamBadge } from '../components/TeamBadge';
import { getAdminHeaders } from '../utils/auth';

type Scorer = {
  id: number;
  name: string;
  goals: number;
  position: string;
  photo?: string;
};

type Assister = {
  id: number;
  name: string;
  assists: number;
  position: string;
  photo?: string;
};

type Saver = {
  id: number;
  name: string;
  saves: number;
  position: string;
  photo?: string;
};

type Defender = {
  id: number;
  name: string;
  defenses: number;
  position: string;
  photo?: string;
};

type AwardCategory = 'Golden Boot' | 'Golden Playmaker' | 'Golden Glove' | 'Golden Shield';

type AwardCandidate = {
  id: number;
  name: string;
  position: string;
  photo?: string;
  goals: number;
  assists: number;
  saves: number;
  defenses: number;
  categories: AwardCategory[];
};

type BallonDorWinner = Omit<AwardCandidate, 'categories'> & { awardName: string | null };

const DEFAULT_AWARD_NAME = 'Ballon d’Or';

interface Standing {
  team_id: number;
  team_name: string;
  team_color: string | null;
  team_logo?: string | null;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goals_for: number;
  goals_against: number;
  goal_difference: number;
  points: number;
}

function formatMonthLabel(yyyyMM: string): string {
  const [year, month] = yyyyMM.split('-');
  const date = new Date(Number(year), Number(month) - 1, 1);
  return date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function currentYYYYMM(): string {
  return new Date().toISOString().slice(0, 7);
}

export const LeagueStandings: React.FC<{ isAdmin: boolean }> = ({ isAdmin }) => {
  const [availableMonths, setAvailableMonths] = useState<string[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentYYYYMM());

  const [standings, setStandings] = useState<Standing[]>([]);
  const [topScorers, setTopScorers] = useState<Scorer[]>([]);
  const [topAssisters, setTopAssisters] = useState<Assister[]>([]);
  const [topSavers, setTopSavers] = useState<Saver[]>([]);
  const [topDefenders, setTopDefenders] = useState<Defender[]>([]);
  const [ballonDorWinner, setBallonDorWinner] = useState<BallonDorWinner | null>(null);
  const [selectedWinnerId, setSelectedWinnerId] = useState('');
  const [awardName, setAwardName] = useState('');
  const [savingWinner, setSavingWinner] = useState(false);
  const [winnerMessage, setWinnerMessage] = useState<string | null>(null);
  const [winnerError, setWinnerError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Fetch available months once on mount
  useEffect(() => {
    fetch('/.netlify/functions/getLeagueMonths')
      .then((r) => r.json())
      .then((months: string[]) => {
        setAvailableMonths(months);
        // If current month has no matches, default to the most recent month that does
        if (months.length > 0 && !months.includes(currentYYYYMM())) {
          setSelectedMonth(months[0]);
        }
      })
      .catch(() => setAvailableMonths([]));
  }, []);

  // Fetch all league data whenever selected month changes
  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const m = selectedMonth;
        const [standingsRes, scorersRes, assistersRes, saversRes, defendersRes] = await Promise.all(
          [
            fetch(`/.netlify/functions/getLeagueStandings?month=${m}`),
            fetch(`/.netlify/functions/getLeagueTopScorers?limit=10&month=${m}`),
            fetch(`/.netlify/functions/getLeagueTopAssists?limit=10&month=${m}`),
            fetch(`/.netlify/functions/getLeagueTopSaves?limit=10&month=${m}`),
            fetch(`/.netlify/functions/getLeagueTopDefenses?limit=10&month=${m}`),
          ]
        );

        if (
          !standingsRes.ok ||
          !scorersRes.ok ||
          !assistersRes.ok ||
          !saversRes.ok ||
          !defendersRes.ok
        )
          throw new Error('Failed to load data');

        setStandings(await standingsRes.json());
        setTopScorers(await scorersRes.json());
        setTopAssisters(await assistersRes.json());
        setTopSavers(await saversRes.json());
        setTopDefenders(await defendersRes.json());

        const winnerRes = await fetch(`/.netlify/functions/monthlyBallonDor?month=${m}`).catch(
          () => null
        );
        if (winnerRes?.ok) {
          const winner: BallonDorWinner | null = await winnerRes.json();
          setBallonDorWinner(winner);
          setSelectedWinnerId(winner ? String(winner.id) : '');
          setAwardName(winner?.awardName ?? '');
          setWinnerError(null);
        } else {
          setBallonDorWinner(null);
          setSelectedWinnerId('');
          setAwardName('');
          setWinnerError('Monthly winner storage is unavailable. Run the Ballon d’Or migration.');
        }
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [selectedMonth]);

  const currentIndex = availableMonths.indexOf(selectedMonth);
  // availableMonths is DESC (newest first), so:
  // "next" (more recent) = lower index, "prev" (older) = higher index
  const canGoPrev = currentIndex < availableMonths.length - 1;
  const canGoNext = currentIndex > 0;

  const goPrev = () => {
    if (canGoPrev) setSelectedMonth(availableMonths[currentIndex + 1]);
  };

  const goNext = () => {
    if (canGoNext) setSelectedMonth(availableMonths[currentIndex - 1]);
  };

  const candidateMap = new Map<number, AwardCandidate>();
  const addCandidates = (
    players: Array<{
      id: number;
      name: string;
      position: string;
      photo?: string;
      goals?: number;
      assists?: number;
      saves?: number;
      defenses?: number;
    }>,
    category: AwardCategory,
    stat: 'goals' | 'assists' | 'saves' | 'defenses'
  ) => {
    players.forEach((player) => {
      const candidate = candidateMap.get(player.id) ?? {
        id: player.id,
        name: player.name,
        position: player.position,
        photo: player.photo,
        goals: 0,
        assists: 0,
        saves: 0,
        defenses: 0,
        categories: [],
      };
      candidate[stat] = player[stat] ?? 0;
      if (!candidate.categories.includes(category)) candidate.categories.push(category);
      candidateMap.set(player.id, candidate);
    });
  };

  addCandidates(topScorers, 'Golden Boot', 'goals');
  addCandidates(topAssisters, 'Golden Playmaker', 'assists');
  addCandidates(topSavers, 'Golden Glove', 'saves');
  addCandidates(topDefenders, 'Golden Shield', 'defenses');

  if (ballonDorWinner && !candidateMap.has(ballonDorWinner.id)) {
    candidateMap.set(ballonDorWinner.id, { ...ballonDorWinner, categories: [] });
  }

  const awardCandidates = [...candidateMap.values()].sort((a, b) => a.name.localeCompare(b.name));
  const selectedCandidate = awardCandidates.find(
    (candidate) => candidate.id === Number(selectedWinnerId)
  );

  const handleSaveWinner = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedCandidate) return;

    setSavingWinner(true);
    setWinnerMessage(null);
    setWinnerError(null);
    try {
      const response = await fetch('/.netlify/functions/monthlyBallonDor', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          month: selectedMonth,
          playerId: selectedCandidate.id,
          awardName,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to save winner');

      const { categories: _categories, ...winner } = selectedCandidate;
      setBallonDorWinner({ ...winner, awardName: awardName.trim() || null });
      setWinnerMessage(
        `${selectedCandidate.name} saved as the ${formatMonthLabel(selectedMonth)} winner.`
      );
    } catch (error) {
      setWinnerError(error instanceof Error ? error.message : 'Failed to save winner');
    } finally {
      setSavingWinner(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="text-3xl font-bold text-yellow-400 animate-pulse">LOADING...</div>
      </div>
    );
  }

  if (error) {
    return <p className="text-center text-red-500 py-10">Error: {error}</p>;
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-900 to-black text-white py-12 px-4">
      <div className="max-w-4xl mx-auto">
        {/* HEADER */}
        <div className="text-center mb-8">
          <h1 className="text-6xl md:text-7xl font-black tracking-tighter">
            <span className="text-yellow-400 drop-shadow-lg">LEAGUE</span>
            <span className="text-white"> STANDINGS</span>
          </h1>

          {/* MONTH NAVIGATOR */}
          <div className="flex items-center justify-center gap-6 mt-6">
            <button
              onClick={goPrev}
              disabled={!canGoPrev}
              className="w-10 h-10 flex items-center justify-center rounded-full bg-slate-700 hover:bg-slate-600 disabled:opacity-30 disabled:cursor-not-allowed transition-all text-white text-xl font-bold"
              aria-label="Previous month"
            >
              ‹
            </button>

            <span className="text-xl font-bold text-yellow-400 min-w-[160px] text-center">
              {formatMonthLabel(selectedMonth)}
            </span>

            <button
              onClick={goNext}
              disabled={!canGoNext}
              className="w-10 h-10 flex items-center justify-center rounded-full bg-slate-700 hover:bg-slate-600 disabled:opacity-30 disabled:cursor-not-allowed transition-all text-white text-xl font-bold"
              aria-label="Next month"
            >
              ›
            </button>
          </div>
        </div>

        {/* TABLE */}
        {standings.length === 0 ? (
          <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-yellow-500/20 shadow-2xl p-12 text-center mb-8">
            <p className="text-gray-400 text-lg">
              No matches played in {formatMonthLabel(selectedMonth)}.
            </p>
          </div>
        ) : (
          <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-yellow-500/20 shadow-2xl overflow-hidden mb-8">
            <div className="bg-gradient-to-r from-yellow-600 to-amber-600 p-4">
              <h2 className="text-xl font-bold text-slate-900">
                {formatMonthLabel(selectedMonth)} Table
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-[720px] w-full">
                <thead>
                  <tr className="text-xs font-semibold text-gray-400 border-b border-slate-700">
                    <th className="py-3 px-6 text-center">POS</th>
                    <th className="py-3 px-6 text-left">TEAM</th>
                    <th className="py-3 px-6 text-center">PTS</th>
                    <th className="py-3 px-6 text-center">P</th>
                    <th className="py-3 px-6 text-center">W</th>
                    <th className="py-3 px-6 text-center">D</th>
                    <th className="py-3 px-6 text-center">L</th>
                    <th className="py-3 px-6 text-center">GF</th>
                    <th className="py-3 px-6 text-center">GA</th>
                    <th className="py-3 px-6 text-center">GD</th>
                  </tr>
                </thead>
                <tbody>
                  {standings.map((team, index) => (
                    <tr
                      key={team.team_id}
                      className="border-b border-slate-700 hover:bg-slate-700/50 transition-all"
                    >
                      <td className="py-3 px-6 text-center font-bold text-lg">{index + 1}</td>
                      <td className="py-3 px-6 flex items-center gap-3">
                        <TeamBadge
                          color={team.team_color}
                          name={team.team_name}
                          size={28}
                          logoUrl={team.team_logo}
                        />
                        <span className="font-semibold text-sm truncate">
                          {team.team_name.toUpperCase()}
                        </span>
                      </td>
                      <td className="py-3 px-6 text-center text-2xl font-black text-yellow-400">
                        {team.points}
                      </td>
                      <td className="py-3 px-6 text-center">{team.played}</td>
                      <td className="py-3 px-6 text-center text-green-400">{team.wins}</td>
                      <td className="py-3 px-6 text-center text-gray-400">{team.draws}</td>
                      <td className="py-3 px-6 text-center text-red-400">{team.losses}</td>
                      <td className="py-3 px-6 text-center">{team.goals_for}</td>
                      <td className="py-3 px-6 text-center">{team.goals_against}</td>
                      <td className="py-3 px-6 text-center font-medium">
                        {team.goal_difference > 0 ? '+' : ''}
                        {team.goal_difference}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* MONTHLY BALLON D'OR */}
        <section className="relative overflow-hidden rounded-2xl border border-yellow-400/50 bg-gradient-to-br from-slate-800 via-slate-900 to-amber-950/70 p-6 sm:p-8 mb-8 shadow-2xl">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-yellow-300 via-amber-500 to-yellow-300" />
          <div className="text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-yellow-300">
              {formatMonthLabel(selectedMonth)}
            </p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-black text-white">
              {ballonDorWinner?.awardName || DEFAULT_AWARD_NAME}
            </h2>
          </div>

          {ballonDorWinner ? (
            <div className="mt-6 flex flex-col items-center text-center">
              {ballonDorWinner.photo ? (
                <img
                  src={ballonDorWinner.photo}
                  alt={ballonDorWinner.name}
                  className="h-24 w-24 rounded-full object-cover ring-4 ring-yellow-400 shadow-xl"
                />
              ) : (
                <div className="h-24 w-24 rounded-full bg-slate-700 ring-4 ring-yellow-400 flex items-center justify-center text-3xl font-black text-white">
                  {ballonDorWinner.name[0]}
                </div>
              )}
              <Link
                to={`/player/${ballonDorWinner.id}`}
                className="mt-4 text-2xl font-black text-yellow-300 hover:text-yellow-200"
              >
                {ballonDorWinner.name.toUpperCase()}
              </Link>
              <p className="mt-1 text-sm text-slate-300">{ballonDorWinner.position}</p>
              <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3 w-full max-w-2xl">
                {[
                  { icon: '⚽', label: 'Goals', value: ballonDorWinner.goals },
                  { icon: '🅰️', label: 'Assists', value: ballonDorWinner.assists },
                  { icon: '🧤', label: 'Saves', value: ballonDorWinner.saves },
                  { icon: '🛡️', label: 'Defenses', value: ballonDorWinner.defenses },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-white/10 bg-black/20 px-3 py-2"
                  >
                    <p className="text-lg font-black text-white">
                      {stat.icon} {stat.value}
                    </p>
                    <p className="text-xs text-slate-400">{stat.label}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="mt-6 text-center text-slate-300">
              No winner selected for this month yet.
            </p>
          )}

          {isAdmin && (
            <form
              onSubmit={handleSaveWinner}
              className="mx-auto mt-6 max-w-2xl border-t border-white/10 pt-5"
            >
              <label
                htmlFor="ballon-dor-winner"
                className="block text-sm font-bold text-slate-200 mb-2"
              >
                Select from this month’s award top 10s
              </label>
              <label
                htmlFor="ballon-dor-name"
                className="mb-2 mt-4 block text-sm font-bold text-slate-200"
              >
                Award name{' '}
                <span className="font-normal text-slate-400">(leave blank for Ballon d’Or)</span>
              </label>
              <input
                id="ballon-dor-name"
                type="text"
                maxLength={80}
                value={awardName}
                onChange={(event) => {
                  setAwardName(event.target.value);
                  setWinnerMessage(null);
                }}
                placeholder="Ballon d’Or"
                className="mb-4 w-full rounded-lg border border-slate-600 bg-slate-800 px-3 py-3 text-white focus:border-yellow-400 focus:outline-none"
              />
              <div className="flex flex-col sm:flex-row gap-3">
                <select
                  id="ballon-dor-winner"
                  value={selectedWinnerId}
                  onChange={(event) => {
                    setSelectedWinnerId(event.target.value);
                    setWinnerMessage(null);
                  }}
                  className="min-w-0 flex-1 rounded-lg border border-slate-600 bg-slate-800 px-3 py-3 text-white focus:border-yellow-400 focus:outline-none"
                  disabled={awardCandidates.length === 0}
                >
                  <option value="">Choose a player</option>
                  {awardCandidates.map((candidate) => (
                    <option key={candidate.id} value={candidate.id}>
                      {candidate.name} —{' '}
                      {candidate.categories.length > 0
                        ? candidate.categories.join(', ')
                        : 'Current winner'}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={!selectedCandidate || savingWinner}
                  className="rounded-lg bg-yellow-400 px-5 py-3 font-black text-slate-950 transition-colors hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {savingWinner ? 'SAVING…' : 'SAVE WINNER'}
                </button>
              </div>
              {selectedCandidate && (
                <p className="mt-2 text-xs text-slate-400">
                  ⚽ {selectedCandidate.goals} goals · 🅰️ {selectedCandidate.assists} assists · 🧤{' '}
                  {selectedCandidate.saves} saves · 🛡️ {selectedCandidate.defenses} defenses
                </p>
              )}
              {winnerMessage && <p className="mt-3 text-sm text-green-300">{winnerMessage}</p>}
              {winnerError && <p className="mt-3 text-sm text-red-300">{winnerError}</p>}
            </form>
          )}
        </section>

        {/* TOP SCORERS */}
        <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-yellow-500/20 shadow-2xl p-6 mb-8">
          <h3 className="text-xl font-bold text-yellow-400 mb-4">GOLDEN BOOT ⚽</h3>
          {topScorers.length === 0 ? (
            <p className="text-gray-500 text-sm">No scorer data for this month.</p>
          ) : (
            <div className="space-y-3">
              {topScorers.map((player, idx) => (
                <div
                  key={player.id}
                  className={`flex items-center gap-3 p-3 rounded-lg ${
                    idx === 0
                      ? 'bg-gradient-to-r from-yellow-600 to-amber-600 text-slate-900 shadow-xl'
                      : 'bg-slate-700/50 hover:bg-slate-600/50'
                  }`}
                >
                  {player.photo ? (
                    <img
                      src={player.photo}
                      alt=""
                      className="w-10 h-10 rounded-full object-cover ring-2 ring-white/50"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-gray-600 flex items-center justify-center text-white font-bold text-sm ring-2 ring-white/50">
                      {player.name[0]}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm truncate">{player.name.toUpperCase()}</p>
                    <p className="text-xs opacity-70">{player.position}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-black">{player.goals}</p>
                    <p className="text-xs opacity-70">goals</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* GOLDEN PLAYMAKER */}
        <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-yellow-500/20 shadow-2xl p-6 mb-8">
          <h3 className="text-xl font-bold text-yellow-400 mb-4">GOLDEN PLAYMAKER 🅰️</h3>
          {topAssisters.length === 0 ? (
            <p className="text-gray-500 text-sm">No assist data for this month.</p>
          ) : (
            <div className="space-y-3">
              {topAssisters.map((player, idx) => (
                <div
                  key={player.id}
                  className={`flex items-center gap-3 p-3 rounded-lg ${
                    idx === 0
                      ? 'bg-gradient-to-r from-yellow-600 to-amber-600 text-slate-900 shadow-xl'
                      : 'bg-slate-700/50 hover:bg-slate-600/50'
                  }`}
                >
                  {player.photo ? (
                    <img
                      src={player.photo}
                      alt=""
                      className="w-10 h-10 rounded-full object-cover ring-2 ring-white/50"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-gray-600 flex items-center justify-center text-white font-bold text-sm ring-2 ring-white/50">
                      {player.name[0]}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm truncate">{player.name.toUpperCase()}</p>
                    <p className="text-xs opacity-70">{player.position}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-black">{player.assists}</p>
                    <p className="text-xs opacity-70">assists</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* GOLDEN GLOVE */}
        <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-yellow-500/20 shadow-2xl p-6 mb-8">
          <h3 className="text-xl font-bold text-yellow-400 mb-4">GOLDEN GLOVE 🧤</h3>
          {topSavers.length === 0 ? (
            <p className="text-gray-500 text-sm">No saves data for this month.</p>
          ) : (
            <div className="space-y-3">
              {topSavers.map((player, idx) => (
                <div
                  key={player.id}
                  className={`flex items-center gap-3 p-3 rounded-lg ${
                    idx === 0
                      ? 'bg-gradient-to-r from-yellow-600 to-amber-600 text-slate-900 shadow-xl'
                      : 'bg-slate-700/50 hover:bg-slate-600/50'
                  }`}
                >
                  {player.photo ? (
                    <img
                      src={player.photo}
                      alt=""
                      className="w-10 h-10 rounded-full object-cover ring-2 ring-white/50"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-gray-600 flex items-center justify-center text-white font-bold text-sm ring-2 ring-white/50">
                      {player.name[0]}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm truncate">{player.name.toUpperCase()}</p>
                    <p className="text-xs opacity-70">{player.position}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-black">{player.saves}</p>
                    <p className="text-xs opacity-70">saves</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* GOLDEN SHIELD */}
        <div className="bg-slate-800/50 backdrop-blur-sm rounded-2xl border border-yellow-500/20 shadow-2xl p-6 mb-8">
          <h3 className="text-xl font-bold text-yellow-400 mb-4">GOLDEN SHIELD 🛡️</h3>
          {topDefenders.length === 0 ? (
            <p className="text-gray-500 text-sm">No defense data for this month.</p>
          ) : (
            <div className="space-y-3">
              {topDefenders.map((player, idx) => (
                <div
                  key={player.id}
                  className={`flex items-center gap-3 p-3 rounded-lg ${
                    idx === 0
                      ? 'bg-gradient-to-r from-yellow-600 to-amber-600 text-slate-900 shadow-xl'
                      : 'bg-slate-700/50 hover:bg-slate-600/50'
                  }`}
                >
                  {player.photo ? (
                    <img
                      src={player.photo}
                      alt=""
                      className="w-10 h-10 rounded-full object-cover ring-2 ring-white/50"
                    />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-gray-600 flex items-center justify-center text-white font-bold text-sm ring-2 ring-white/50">
                      {player.name[0]}
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm truncate">{player.name.toUpperCase()}</p>
                    <p className="text-xs opacity-70">{player.position}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-black">{player.defenses}</p>
                    <p className="text-xs opacity-70">defenses</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* BACK BUTTON */}
        <div className="text-center mt-12">
          <Link
            to="/games"
            className="inline-flex items-center gap-2 px-6 py-3 bg-yellow-500 text-slate-900 font-bold rounded-full hover:bg-yellow-400 hover:scale-105 transition-all shadow-lg"
          >
            ← BACK TO GAMES
          </Link>
        </div>
      </div>
    </div>
  );
};

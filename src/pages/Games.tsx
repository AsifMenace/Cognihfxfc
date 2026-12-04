import React, { useEffect, useRef, useState } from 'react';
import { TeamBadge } from '../components/TeamBadge';
import { Calendar, MapPin, Clock, Home, Plane, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { parseMatchDateTime } from '../components/dateUtils';
import ThemeProvider from '../components/ThemeProvider';
import Card from '../components/Card';
import Title from '../components/Title';

const API_BASE = '/.netlify/functions';

type Match = {
  id: number;
  date: string;
  time: string;
  opponent?: string | null;
  venue: string;
  result?: string;
  competition?: string;
  isHome?: boolean;
  home_team_name?: string | null;
  home_team_color?: string | null;
  home_team_logo?: string | null;
  away_team_name?: string | null;
  away_team_color?: string | null;
  away_team_logo?: string | null;
  home_team_id?: number | null;
  away_team_id?: number | null;
  opponent_id?: number | null;
  opponent_name?: string | null;
  opponent_color?: string | null;
  opponent_logo?: string | null;
  cogni_id?: number | null;
  cogni_name?: string | null;
  cogni_color?: string | null;
  cogni_logo?: string | null;
  video_url?: string | null;
};

const formatDate = (match: Match) => {
  const date = parseMatchDateTime(match);
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
};

interface GoalDetail {
  id: number;
  player_id: number;
  player_name: string;
  team_name: string;
  team_id: number;
}

interface PotmDetail {
  matchId: number;
  name: string;
  photoUrl: string;
  goals: number;
  assists: number;
  saves: number;
  defenses: number;
  jerseyNumber: number;
  position?: string;
}

function PlayerOfTheMatchBadge({ potm }: { potm: PotmDetail }) {
  const isGoalkeeper = potm.position?.toLowerCase().includes('keeper');

  return (
    <div className="mt-4 p-4 bg-gradient-to-r from-yellow-600/10 via-yellow-500/10 to-amber-600/10 rounded-xl border border-yellow-500/30 max-w-md mx-auto">
      <div className="flex items-center justify-center gap-2 mb-3">
        <Trophy size={14} className="text-yellow-400 flex-shrink-0" />
        <span className="text-yellow-400 font-bold text-xs uppercase tracking-wide whitespace-nowrap">
          Player of the Match
        </span>
      </div>
      <div className="flex items-center gap-3">
        <img
          src={potm.photoUrl}
          alt={potm.name}
          className="w-12 h-12 rounded-full object-cover object-top border-2 border-yellow-400 flex-shrink-0"
        />
        <div className="flex-1 min-w-0 text-left">
          <div className="text-white font-bold text-base truncate">{potm.name}</div>
        </div>
        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">
          {isGoalkeeper ? (
            <div className="flex items-center gap-1.5">
              <span className="text-base">🧤</span>
              <span className="text-white font-semibold text-sm">{potm.saves}</span>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1.5">
                <span className="text-base">⚽</span>
                <span className="text-white font-semibold text-sm">{potm.goals}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-base">🅰️</span>
                <span className="text-white font-semibold text-sm">{potm.assists}</span>
              </div>
            </>
          )}
          <div className="flex items-center gap-1.5">
            <span className="text-base">🛡️</span>
            <span className="text-white font-semibold text-sm">{potm.defenses}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

interface GoalScorersProps {
  goals: GoalDetail[];
  match: {
    home_team_id?: number | null;
    away_team_id?: number | null;
    opponent_id?: number | null;
    cogni_id?: number | null;
  };
}

function GoalScorers({ goals, match }: GoalScorersProps) {
  const homeScorers: GoalDetail[] = [];
  const awayScorers: GoalDetail[] = [];

  if (match.home_team_id || match.cogni_id) {
    homeScorers.push(
      ...goals.filter((g) => g.team_id == match.home_team_id || g.team_id == match.cogni_id)
    );
  }

  if (match.away_team_id || match.opponent_id) {
    awayScorers.push(
      ...goals.filter((g) => g.team_id == match.away_team_id || g.team_id == match.opponent_id)
    );
  }

  return (
    <div className="mt-6 p-5 bg-gradient-to-r from-yellow-600/10 via-yellow-500/10 to-amber-600/10 rounded-xl shadow-xl max-w-md mx-auto border border-yellow-500/30 hover:shadow-2xl transition-shadow duration-300">
      <div className="font-bold text-center mb-3 text-lg text-yellow-400">GOAL SCORERS</div>
      <div className="flex justify-between text-sm">
        <div className="flex-1 text-left">
          {homeScorers.length > 0 ? (
            <ul className="space-y-1 list-none">
              {homeScorers.map((g) => (
                <li key={g.id} className="uppercase text-white">
                  ⚽ {g.player_name}
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-gray-400">Not updated</div>
          )}
        </div>
        <div className="flex-1 text-right">
          {awayScorers.length > 0 ? (
            <ul className="space-y-1 list-none">
              {awayScorers.map((g) => (
                <li key={g.id} className="uppercase text-white">
                  {g.player_name} ⚽
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-gray-400">Not updated</div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function Games() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [goalsMap, setGoalsMap] = useState<Record<number, GoalDetail[]>>({});
  const [potmMap, setPotmMap] = useState<Record<number, PotmDetail>>({});
  const [loading, setLoading] = useState(true);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    Promise.all([
      fetch(`${API_BASE}/getMatches`).then((r) => r.json()),
      fetch(`${API_BASE}/getAllMatchGoals`).then((r) => r.json()),
      fetch(`${API_BASE}/getAllPlayerOfTheMatch`).then((r) => r.json()),
    ])
      .then(([matchesData, goalsData, potmData]) => {
        setMatches(matchesData);
        setGoalsMap(goalsData);
        setPotmMap(potmData);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <ThemeProvider>
        <div className="flex items-center justify-center py-32">
          <div className="text-3xl font-bold text-yellow-400 animate-pulse">LOADING MATCHES...</div>
        </div>
      </ThemeProvider>
    );
  }

  function isPastMatch(match: Match) {
    const now = new Date();
    const matchDateTime = parseMatchDateTime(match);
    const isPast = matchDateTime < now;
    return isPast;
  }

  const groupByMonth = (matches: Match[]) => {
    const grouped = matches.reduce(
      (acc, match) => {
        const date = new Date(match.date);
        const monthKey = date.toLocaleString('default', {
          month: 'long',
          year: 'numeric',
        });
        if (!acc[monthKey]) acc[monthKey] = [];
        acc[monthKey].push(match);
        return acc;
      },
      {} as Record<string, Match[]>
    );

    return Object.keys(grouped)
      .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())
      .reduce(
        (result, month) => {
          result[month] = grouped[month].sort(
            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
          );
          return result;
        },
        {} as Record<string, Match[]>
      );
  };
  const upcomingMatches = matches.filter((m) => !isPastMatch(m));
  const pastMatches = matches.filter(isPastMatch);

  upcomingMatches.sort((a, b) => parseMatchDateTime(a).getTime() - parseMatchDateTime(b).getTime());
  pastMatches.sort((a, b) => parseMatchDateTime(b).getTime() - parseMatchDateTime(a).getTime());

  const nextMatchId = upcomingMatches[0]?.id ?? null;
  const orderedMatches = [...upcomingMatches, ...pastMatches];
  const groupedMatches = groupByMonth(orderedMatches);
  const monthKeys = Object.keys(groupedMatches);

  return (
    <ThemeProvider>
      <Title>UPCOMING FIXTURES</Title>

      <div className="max-w-4xl mx-auto space-y-6">
        {/* Month Filter */}
        <div className="flex justify-center mb-8">
          <div className="relative" ref={dropdownRef}>
            <button
              onClick={() => setDropdownOpen((o) => !o)}
              className="flex items-center gap-3 px-5 py-2.5 rounded-full font-bold text-sm bg-slate-800 border border-yellow-500/40 text-yellow-400 hover:border-yellow-400 hover:bg-slate-700 transition-all shadow-lg shadow-yellow-500/10"
            >
              <Calendar size={15} className="text-yellow-400" />
              {selectedMonth ?? 'All Matches'}
              <svg
                className={`w-4 h-4 transition-transform duration-200 ${dropdownOpen ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M19 9l-7 7-7-7"
                />
              </svg>
            </button>

            {dropdownOpen && (
              <div className="absolute z-50 mt-2 left-1/2 -translate-x-1/2 w-48 bg-slate-800 border border-yellow-500/30 rounded-2xl shadow-2xl shadow-black/50 overflow-hidden">
                {[null, ...monthKeys].map((month) => (
                  <button
                    key={month ?? '__all__'}
                    onClick={() => {
                      setSelectedMonth(month);
                      setDropdownOpen(false);
                    }}
                    className={`w-full text-left px-4 py-2.5 text-sm font-semibold transition-colors ${
                      selectedMonth === month
                        ? 'bg-yellow-500 text-slate-900'
                        : 'text-gray-300 hover:bg-slate-700 hover:text-yellow-400'
                    }`}
                  >
                    {month ?? 'All Matches'}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Grouped Matches */}
        {Object.entries(groupedMatches)
          .filter(([month]) => selectedMonth === null || month === selectedMonth)
          .map(([month, monthGames]) => (
            <section key={month} className="mb-12">
              {/* Month Heading */}
              <h2 className="text-3xl font-bold text-yellow-400 mb-6 border-b border-yellow-500/30 pb-2 flex items-center gap-3">
                <Calendar size={28} className="text-yellow-300" />
                {month}
              </h2>

              {/* Games List */}
              <div className="space-y-6">
                {monthGames.map((game) => {
                  const isInternal = game.home_team_name && game.away_team_name;
                  const scores = game.result ? game.result.split('-') : [];

                  return (
                    <Link to={`/match/${game.id}`} key={game.id} className="block group">
                      <Card className="hover:shadow-2xl hover:scale-105 transition-all duration-300 border-2 border-transparent group-hover:border-yellow-400">
                        <div className="p-4 md:p-6 lg:p-8">
                          {/* Competition Badge */}
                          <div className="flex items-center justify-between mb-6">
                            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold bg-blue-600/20 text-blue-300">
                              {game.competition || 'friendly'}
                            </span>
                            {!isInternal && (
                              <span
                                className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold ${
                                  game.isHome
                                    ? 'bg-green-600/20 text-green-400'
                                    : 'bg-orange-600/20 text-orange-400'
                                }`}
                              >
                                {game.isHome ? (
                                  <>
                                    <Home size={14} className="mr-1" />
                                    HOME
                                  </>
                                ) : (
                                  <>
                                    <Plane size={14} className="mr-1" />
                                    AWAY
                                  </>
                                )}
                              </span>
                            )}
                          </div>

                          {/* Teams */}
                          <div className="text-center mb-8">
                            <div className="font-bold text-white mb-4">
                              {isInternal ? (
                                <div className="flex justify-center items-end gap-3">
                                  <div className="flex flex-col items-center gap-1 flex-1">
                                    <TeamBadge
                                      color={game.home_team_color}
                                      name={game.home_team_name || ''}
                                      size={32}
                                      logoUrl={game.home_team_logo}
                                    />
                                    <span className="text-white text-sm font-bold truncate max-w-full">
                                      {game.home_team_name}
                                    </span>
                                  </div>
                                  <span className="text-gray-400 text-base mb-1 flex-shrink-0">
                                    vs
                                  </span>
                                  <div className="flex flex-col items-center gap-1 flex-1">
                                    <TeamBadge
                                      color={game.away_team_color}
                                      name={game.away_team_name || ''}
                                      size={32}
                                      logoUrl={game.away_team_logo}
                                    />
                                    <span className="text-white text-sm font-bold truncate max-w-full">
                                      {game.away_team_name}
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <>
                                  <span className="text-yellow-400 font-bold">
                                    {game.isHome
                                      ? 'Cogni Hfx FC'
                                      : game.cogni_name || 'Cogni Hfx FC'}
                                  </span>
                                  <span className="mx-2 md:mx-4 text-gray-400">vs</span>
                                  <span>{game.opponent}</span>
                                </>
                              )}
                            </div>

                            {/* Score */}
                            {game.result &&
                              scores.length === 2 &&
                              (() => {
                                const s0 = parseInt(scores[0], 10);
                                const s1 = parseInt(scores[1], 10);
                                const isDraw = s0 === s1;
                                const homeWin = s0 > s1;
                                const homeStyle = isDraw
                                  ? 'bg-yellow-600 border-yellow-500'
                                  : homeWin
                                    ? 'bg-green-600 border-green-500'
                                    : 'bg-red-700 border-red-600';
                                const awayStyle = isDraw
                                  ? 'bg-yellow-600 border-yellow-500'
                                  : !homeWin
                                    ? 'bg-green-600 border-green-500'
                                    : 'bg-red-700 border-red-600';
                                return (
                                  <div className="flex items-center justify-center space-x-2">
                                    <span
                                      className={`px-2 sm:px-4 py-1 sm:py-2 ${homeStyle} text-xl sm:text-3xl font-extrabold text-white rounded border shadow`}
                                    >
                                      {scores[0]}
                                    </span>
                                    <span className="text-lg sm:text-2xl font-bold text-gray-400">
                                      -
                                    </span>
                                    <span
                                      className={`px-2 sm:px-4 py-1 sm:py-2 ${awayStyle} text-xl sm:text-3xl font-extrabold text-white rounded border shadow`}
                                    >
                                      {scores[1]}
                                    </span>
                                  </div>
                                );
                              })()}
                          </div>

                          {/* Goal Scorers */}
                          <GoalScorers
                            goals={goalsMap[game.id] ?? []}
                            match={{
                              home_team_id: game.home_team_id,
                              away_team_id: game.away_team_id,
                              opponent_id: game.opponent_id,
                              cogni_id: game.cogni_id,
                            }}
                          />

                          {/* Player of the Match */}
                          {potmMap[game.id] && <PlayerOfTheMatchBadge potm={potmMap[game.id]} />}

                          {/* Info Row */}
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 md:gap-4 text-gray-300 text-sm md:text-base mt-4">
                            <div className="flex items-center justify-center space-x-2">
                              <Calendar size={18} className="text-yellow-400" />
                              <span>{formatDate(game)}</span>
                            </div>
                            <div className="flex items-center justify-center space-x-2">
                              <Clock size={18} className="text-yellow-400" />
                              <span>{game.time ? game.time.slice(0, 5) : 'TBD'}</span>
                            </div>
                            <div className="flex items-center justify-center space-x-2">
                              <MapPin size={18} className="text-yellow-400" />
                              <span>{game.venue}</span>
                            </div>
                          </div>

                          {/* Video */}
                          {game.video_url && (
                            <div className="text-center mt-6">
                              <a
                                href={game.video_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-lg transition duration-300 ease-in-out transform hover:scale-105 shadow-lg"
                                title="Watch on YouTube"
                                style={{ minHeight: '48px' }}
                              >
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  viewBox="0 0 24 24"
                                  fill="currentColor"
                                  className="w-5 h-5"
                                >
                                  <circle cx="12" cy="12" r="10" fill="currentColor" />
                                  <polygon points="9,8 9,16 17,12" fill="#fff" />
                                </svg>
                                WATCH
                              </a>
                            </div>
                          )}
                          {/* View Details Button */}
                          <div className="text-center mt-8 pt-6 border-t border-gray-700">
                            <button className="relative inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-gradient-to-r from-yellow-500 to-amber-500 text-black font-bold transition-all duration-300 group-hover:scale-110 group-hover:shadow-2xl group-hover:shadow-yellow-500/50 overflow-hidden group-hover:animate-bounce">
                              <span className="absolute inset-0 bg-white/20 animate-pulse"></span>
                              <span className="relative">Dive Into Match Details</span>
                              <svg
                                className="w-5 h-5 relative group-hover:translate-x-2 transition-transform"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  strokeWidth={2}
                                  d="M13 7l5 5m0 0l-5 5m5-5H6"
                                />
                              </svg>
                            </button>
                          </div>
                        </div>

                        {/* Next Match */}
                        {game.id === nextMatchId && (
                          <div className="flex justify-center -mt-3 mb-3 z-10">
                            <span className="inline-flex items-center px-4 py-2 rounded-full text-sm font-bold bg-red-600 text-white animate-pulse">
                              Next Match
                            </span>
                          </div>
                        )}

                        {/* Bottom Accent */}
                        <div
                          className={`h-1 ${
                            game.id === nextMatchId
                              ? 'bg-red-500'
                              : isInternal
                                ? 'bg-purple-500'
                                : game.isHome
                                  ? 'bg-green-500'
                                  : 'bg-blue-500'
                          }`}
                        ></div>
                      </Card>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}

        {/* Season Stats */}
        <Card className="mt-12">
          <h2 className="text-xl md:text-2xl font-bold text-center text-yellow-400 mb-6 md:mb-8">
            SEASON OVERVIEW
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-8 text-center">
            <div>
              <div className="text-2xl md:text-3xl font-bold text-green-400 mb-1 md:mb-2">15</div>
              <div className="text-sm md:text-base text-gray-400">Wins</div>
            </div>
            <div>
              <div className="text-2xl md:text-3xl font-bold text-yellow-400 mb-1 md:mb-2">5</div>
              <div className="text-sm md:text-base text-gray-400">Draws</div>
            </div>
            <div>
              <div className="text-2xl md:text-3xl font-bold text-red-400 mb-1 md:mb-2">3</div>
              <div className="text-sm md:text-base text-gray-400">Losses</div>
            </div>
            <div>
              <div className="text-2xl md:text-3xl font-bold text-blue-400 mb-1 md:mb-2">50</div>
              <div className="text-sm md:text-base text-gray-400">Points</div>
            </div>
          </div>
        </Card>
      </div>
    </ThemeProvider>
  );
}

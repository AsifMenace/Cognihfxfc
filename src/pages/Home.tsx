import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Users, Trophy, Target, ChevronRight, Flag, ChevronDown } from 'lucide-react';
import { parseMatchDateTime } from '../components/dateUtils';
import CountdownTimer from '../components/CountdownTimer';
import { TeamBadge } from '../components/TeamBadge';
import { motion } from 'framer-motion';
import LatestNews from './LatestNews';
import UpcomingBookings from './UpcomingBookings';
import BookingVotingWidget from '../components/BookingVotingWidget';
import PushSubscribeButton from '../components/PushSubscribeButton';
import RecentMatchVideo from '../components/RecentMatchVideo';
import { PlayerOfTheMatch } from './PlayerOfTheMatch';
import { GetRecentMatch } from '../components/GetRecentMatch';
import ThemeProvider from '../components/ThemeProvider';
import Card from '../components/Card';
import Title from '../components/Title';
import PodiumSpotlight from '../components/PodiumSpotlight';
import StatBadge from '../components/StatBadge';

interface HallOfFameEntry {
  id: number;
  name: string;
  position: string;
  appearances: number;
  photo: string;
  value: number;
}

interface Player {
  id: number;
  name: string;
  position: string;
  age: number;
  nationality: string;
  jerseyNumber: number;
  height: string;
  weight: string;
  goals: number;
  assists: number;
  appearances: number;
  photo: string;
  bio: string;
  team_id?: number;
}

interface Match {
  id: number;
  date: string;
  time: string;
  opponent?: string | null;
  venue: string;
  competition: string;
  isHome: boolean;
  result?: string;
  home_team_id?: number | null;
  away_team_id?: number | null;
  home_team_name?: string | null;
  home_team_color?: string | null;
  home_team_logo?: string | null;
  away_team_name?: string | null;
  away_team_color?: string | null;
  away_team_logo?: string | null;
  cogni_id?: number | null;
  cogni_name?: string | null;
  cogni_color?: string | null;
  cogni_logo?: string | null;
  opponent_id?: number | null;
  opponent_name?: string | null;
  opponent_color?: string | null;
  opponent_logo?: string | null;
}

interface BallonDorWinner {
  month: string;
  awardName?: string | null;
  id: number;
  name: string;
  position: string;
  photo?: string | null;
  goals: number;
  assists: number;
  saves: number;
  defenses: number;
}

function formatAwardMonth(month: string): string {
  const [year, monthNumber] = month.split('-');
  return new Date(Number(year), Number(monthNumber) - 1, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}

type HomeProps = {
  isAdmin: boolean;
};

const Home: React.FC<HomeProps> = ({ isAdmin }) => {
  const [players, setPlayers] = useState<Player[]>([]);
  const [topScorers, setTopScorers] = useState<HallOfFameEntry[]>([]);
  const [topAssists, setTopAssists] = useState<HallOfFameEntry[]>([]);
  const [topSaves, setTopSaves] = useState<HallOfFameEntry[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [nextGame, setNextGame] = useState<Match | null>(null);
  const [lineups, setLineups] = useState<Player[]>([]);
  const [ballonDorWinner, setBallonDorWinner] = useState<BallonDorWinner | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | undefined>(undefined);
  const [showRefMatchPicker, setShowRefMatchPicker] = useState(false);

  const BASE_URL = '/.netlify/functions';

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [playersRes, scorersRes, matchesRes, assistsRes, savesRes] = await Promise.all([
          fetch(`${BASE_URL}/getPlayers`),
          fetch(`${BASE_URL}/getHallOfFame?category=scorers&limit=3`),
          fetch(`${BASE_URL}/getMatches`),
          fetch(`${BASE_URL}/getHallOfFame?category=assists&limit=3`),
          fetch(`${BASE_URL}/getHallOfFame?category=saves&limit=3`),
        ]);

        if (!playersRes.ok) throw new Error('Failed to fetch players');
        if (!matchesRes.ok) throw new Error('Failed to fetch matches');

        const playersData: Player[] = await playersRes.json();
        const matchesData: Match[] = await matchesRes.json();

        if (scorersRes.ok) setTopScorers(await scorersRes.json());
        if (assistsRes.ok) setTopAssists(await assistsRes.json());
        if (savesRes.ok) setTopSaves(await savesRes.json());

        setPlayers(playersData);
        setMatches(matchesData);

        const now = new Date();

        const upcoming = matchesData
          .filter((m) => parseMatchDateTime(m) >= now)
          .sort((a, b) => parseMatchDateTime(a).getTime() - parseMatchDateTime(b).getTime());

        setNextGame(upcoming[0] || null);

        // Fetch lineups for next match
        if (upcoming[0]) {
          try {
            const lineupsRes = await fetch(`${BASE_URL}/getLineup?match_id=${upcoming[0].id}`);
            if (lineupsRes.ok) {
              const lineupsData: Player[] = await lineupsRes.json();
              console.log('Lineups fetched:', lineupsData);
              setLineups(lineupsData);
            } else {
              console.warn('Failed to fetch lineups, status:', lineupsRes.status);
            }
          } catch (err) {
            console.warn('Failed to fetch lineups:', err);
          }
        }
      } catch (err: unknown) {
        if (err instanceof Error) {
          setError(err.message);
        } else setError('An unexpected error occurred.');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [BASE_URL]);

  useEffect(() => {
    fetch(`${BASE_URL}/monthlyBallonDor`)
      .then((response) => (response.ok ? response.json() : null))
      .then((winner: BallonDorWinner | null) => setBallonDorWinner(winner))
      .catch(() => setBallonDorWinner(null));
  }, [BASE_URL]);

  const squadCount = players.length;
  const totalGoals = players.reduce((total, p) => total + p.goals, 0);
  const totalWins = 15;
  const upcomingMatches = matches.filter((match) => {
    const now = new Date();
    const [year, month, day] = match.date.split('-');
    const [hour = '0', minute = '0'] = (match.time || '00:00').split(':');
    const matchDateTime = new Date(
      Number(year),
      Number(month) - 1,
      Number(day),
      Number(hour),
      Number(minute)
    );
    return matchDateTime >= now;
  }).length;

  const refereeMatches = [...matches]
    .sort(
      (a, b) =>
        Math.abs(parseMatchDateTime(a).getTime() - Date.now()) -
        Math.abs(parseMatchDateTime(b).getTime() - Date.now())
    )
    .slice(0, 5);

  // Sort players by position: GK, DEF, MID, FW
  const sortPlayersByPosition = (players: Player[]): Player[] => {
    const positionOrder: { [key: string]: number } = {
      goalkeeper: 0,
      gk: 0,
      defender: 1,
      def: 1,
      midfielder: 2,
      mid: 2,
      forward: 3,
      fw: 3,
    };

    return [...players].sort((a, b) => {
      const posA = positionOrder[a.position.toLowerCase()] ?? 99;
      const posB = positionOrder[b.position.toLowerCase()] ?? 99;
      return posA - posB;
    });
  };

  // Render team lineup
  const renderTeamLineup = (
    teamId: number,
    teamName: string,
    colorClass: string,
    teamPlayers: Player[],
    logoUrl?: string | null
  ) => (
    <div key={teamId}>
      <h3 className="flex items-center gap-2 text-xs sm:text-sm md:text-lg font-black mb-2 px-2 text-white">
        <TeamBadge color={colorClass} name={teamName} size={24} logoUrl={logoUrl} />
        {teamName.toUpperCase()}
      </h3>

      {teamPlayers.length === 0 ? (
        <p className="text-gray-500 text-center text-xs sm:text-sm">No players assigned.</p>
      ) : (
        <div className="space-y-0.5 sm:space-y-1">
          {teamPlayers.map((player) => (
            <Link
              key={player.id}
              to={`/player/${player.id}`}
              className="flex items-center gap-2 sm:gap-2 backdrop-blur-sm rounded-lg p-1.5 sm:p-2 text-left border-l-4 transition-all group relative"
              style={{
                backgroundColor: `${colorClass}18`,
                borderLeftColor: colorClass,
              }}
            >
              <img
                src={player.photo}
                alt={player.name}
                className="w-6 h-6 sm:w-8 sm:h-8 md:w-10 md:h-10 rounded-full object-cover object-top flex-shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="font-bold text-white text-xs sm:text-xs md:text-sm truncate">
                  {player.name}
                </div>
                <div className="text-xs text-gray-400 flex items-center gap-0.5">
                  <span>
                    {player.position.toLowerCase().includes('keeper') ||
                    player.position.toLowerCase() === 'gk'
                      ? '🧤'
                      : player.position.toLowerCase().includes('defender') ||
                          player.position.toLowerCase() === 'def'
                        ? '💪'
                        : player.position.toLowerCase().includes('midfielder') ||
                            player.position.toLowerCase() === 'mid'
                          ? '⚙️'
                          : player.position.toLowerCase().includes('forward') ||
                              player.position.toLowerCase() === 'fw'
                            ? '🚀'
                            : '⚽'}
                  </span>
                  {player.position}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <ThemeProvider>
      <div className="min-h-screen overflow-x-hidden bg-gradient-to-b from-slate-900 via-slate-800 to-black text-white">
        {/* Hero Section */}
        <motion.section
          className="relative overflow-hidden -mt-[30px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.7 }}
        >
          <div className="block md:hidden h-[23vh] sm:h-[60vh] overflow-hidden">
            <div className="w-full h-full scale-[1] origin-center">
              <img
                src="/images/hero-mobile.jpg"
                alt="Cogni HFX FC"
                className="w-full h-full object-cover object-[85%_30%]"
              />
            </div>
          </div>
          <div className="hidden md:block h-[60vh] lg:h-[60vh] overflow-hidden">
            <div className="w-full h-full scale-[1] origin-center">
              <img
                src="/images/hero-desktop.jpg"
                alt="Cogni HFX FC"
                className="w-full h-full object-cover object-[center_38%]"
              />
            </div>
          </div>
        </motion.section>

        {/* Text and Buttons */}
        <motion.section
          className="bg-gradient-to-br from-blue-900 via-slate-800 to-blue-800 text-white"
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.7 }}
        >
          <div className="container mx-auto px-4 py-12 md:py-16">
            <div className="max-w-4xl mx-auto text-center">
              <motion.h1
                className="text-6xl sm:text-7xl md:text-9xl lg:text-[10rem] font-black mb-4 md:mb-6 tracking-tighter leading-none"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.5, duration: 0.8 }}
              >
                <span className="text-yellow-400 drop-shadow-2xl">COGNI</span>
                <span className="text-white drop-shadow-2xl"> HFX</span>
                <span className="text-yellow-400 drop-shadow-2xl"> FC</span>
              </motion.h1>
              <motion.p
                className="text-lg sm:text-xl md:text-2xl mb-6 md:mb-8 text-blue-100"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.7, duration: 0.6 }}
              >
                Built on Belief. Driven by Passion.
              </motion.p>
              <motion.div
                className="flex flex-col sm:flex-row gap-5 justify-center mt-8 w-full max-w-4xl mx-auto px-4"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.9, duration: 0.5 }}
              >
                {[
                  { to: '/games', label: 'View Fixtures', icon: Calendar },
                  { to: '/squad', label: 'Meet the Squad', icon: Users },
                  { to: '/standings', label: 'League Standings', icon: Trophy },
                ].map((btn, index) => (
                  <Link
                    key={index}
                    to={btn.to}
                    className="group relative flex-1 flex items-center justify-center gap-3 px-6 py-4 overflow-hidden rounded-xl bg-blue-700 border border-slate-700/50 shadow-lg transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_0_20px_rgba(234,179,8,0.15)] hover:border-yellow-500/30 active:scale-95"
                  >
                    {/* 1. Subtle Background Gradient on Hover */}
                    <div className="absolute inset-0 bg-gradient-to-tr from-yellow-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 ease-out" />

                    {/* 2. Animated Bottom Highlight Line */}
                    <div className="absolute bottom-0 left-0 h-[2px] w-0 bg-gradient-to-r from-yellow-400 to-yellow-600 transition-all duration-300 group-hover:w-full" />

                    {/* Content */}
                    <btn.icon
                      className="relative z-10 w-5 h-5 text-slate-800 group-hover:text-yellow-400 transition-colors duration-300"
                      strokeWidth={2.5}
                    />
                    <span className="relative z-10 font-bold text-slate-100 tracking-wide group-hover:text-white transition-colors duration-300">
                      {btn.label}
                    </span>
                  </Link>
                ))}
              </motion.div>
            </div>
          </div>
        </motion.section>

        {/* Squad Creator CTA */}
        <motion.div
          className="py-8 md:py-12"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 1.1, duration: 0.6 }}
        >
          {isAdmin && (
            <section className="mx-auto mb-8 w-full max-w-4xl">
              <button
                type="button"
                aria-expanded={showRefMatchPicker}
                aria-controls="referee-match-picker"
                onClick={() => setShowRefMatchPicker((visible) => !visible)}
                className="mx-auto flex min-h-16 w-full max-w-md items-center justify-center gap-3 rounded-lg border-2 border-yellow-100/80 bg-gradient-to-r from-amber-300 via-yellow-300 to-orange-300 px-6 text-lg font-black tracking-wide text-slate-950 shadow-[0_8px_28px_rgba(251,191,36,0.35)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_34px_rgba(251,191,36,0.5)] focus-visible:outline focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-yellow-100 active:translate-y-0"
              >
                <Flag size={19} />
                {showRefMatchPicker ? 'CLOSE REF MODE' : 'ENTER REF MODE'}
                <ChevronDown
                  size={18}
                  className={`transition-transform ${showRefMatchPicker ? 'rotate-180' : ''}`}
                />
              </button>

              {showRefMatchPicker && (
                <div
                  id="referee-match-picker"
                  className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
                >
                  {refereeMatches.map((match) => {
                    const homeName =
                      match.home_team_name ||
                      (match.isHome ? 'Cogni Hfx FC' : match.opponent_name || match.opponent) ||
                      match.cogni_name ||
                      'Home';
                    const awayName =
                      match.away_team_name ||
                      (match.isHome ? match.opponent_name || match.opponent : 'Cogni Hfx FC') ||
                      match.opponent_name ||
                      'Away';
                    const homeColor = match.home_team_color || match.cogni_color || '#22c55e';
                    const awayColor = match.away_team_color || match.opponent_color || '#f97316';
                    const homeLogo = match.home_team_logo || match.cogni_logo;
                    const awayLogo = match.away_team_logo || match.opponent_logo;
                    const matchDate = parseMatchDateTime(match);

                    return (
                      <Link
                        key={match.id}
                        to={`/match/${match.id}/referee`}
                        className="group block border border-white/10 bg-slate-900/80 p-4 transition-colors hover:border-emerald-300/60 hover:bg-slate-800"
                      >
                        <div className="mb-4 flex items-center justify-between gap-2 text-xs">
                          <span className="truncate font-bold uppercase tracking-wide text-emerald-300">
                            {match.competition || 'Fixture'}
                          </span>
                          <span className="shrink-0 text-slate-400">
                            {matchDate.toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 text-center">
                          <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
                            <TeamBadge
                              color={homeColor}
                              name={homeName}
                              size={36}
                              logoUrl={homeLogo}
                            />
                            <span className="w-full truncate text-sm font-bold text-white">
                              {homeName}
                            </span>
                          </div>
                          <div className="shrink-0 text-center">
                            {match.result ? (
                              <span className="text-lg font-black tabular-nums text-white">
                                {match.result}
                              </span>
                            ) : (
                              <span className="text-xs font-bold uppercase text-slate-500">vs</span>
                            )}
                          </div>
                          <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
                            <TeamBadge
                              color={awayColor}
                              name={awayName}
                              size={36}
                              logoUrl={awayLogo}
                            />
                            <span className="w-full truncate text-sm font-bold text-white">
                              {awayName}
                            </span>
                          </div>
                        </div>
                      </Link>
                    );
                  })}
                  {refereeMatches.length === 0 && (
                    <p className="text-center text-sm text-slate-400 sm:col-span-2 lg:col-span-3">
                      No fixtures available.
                    </p>
                  )}
                </div>
              )}
            </section>
          )}
          <div className="flex flex-col sm:flex-row justify-center items-center gap-6 text-center">
            <Link
              to="/squad-creator"
              className="w-full sm:w-auto inline-flex justify-center items-center gap-2 px-8 py-4 bg-gradient-to-r from-purple-600 via-pink-600 to-red-600 text-white font-black text-lg md:text-xl rounded-full hover:scale-110 transition-all duration-300 shadow-2xl hover:shadow-purple-500/50 animate-pulse hover:animate-none"
            >
              ⚡ TRY SQUAD CREATOR
            </Link>
            <Link
              to="/predict"
              className="group relative w-full sm:w-auto inline-flex justify-center items-center gap-3 px-9 py-4 rounded-full overflow-hidden text-white font-black text-lg md:text-xl shadow-2xl ring-2 ring-white/20 hover:ring-white/40 hover:scale-110 transition-all duration-300 hover:shadow-emerald-500/50 bg-[length:200%_200%] bg-gradient-to-r from-emerald-600 via-green-500 to-yellow-400 animate-[gradient_4s_ease_infinite]"
            >
              {/* shine sweep */}
              <span className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-700 ease-out bg-gradient-to-r from-transparent via-white/40 to-transparent" />
              {/* confetti burst on hover */}
              <span className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-1.5 rounded-full bg-yellow-300 opacity-0 group-hover:opacity-100 group-hover:animate-[confetti1_0.7s_ease-out]" />
              <span className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-1.5 rounded-full bg-emerald-300 opacity-0 group-hover:opacity-100 group-hover:animate-[confetti2_0.7s_ease-out]" />
              <span className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-1.5 rounded-full bg-red-400 opacity-0 group-hover:opacity-100 group-hover:animate-[confetti3_0.8s_ease-out]" />
              <span className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-1.5 rounded-full bg-sky-300 opacity-0 group-hover:opacity-100 group-hover:animate-[confetti4_0.8s_ease-out]" />
              <span className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-1.5 rounded-full bg-white opacity-0 group-hover:opacity-100 group-hover:animate-[confetti5_0.6s_ease-out]" />
              {/* spinning soccer ball */}
              <span className="text-2xl drop-shadow-md transition-transform duration-500 group-hover:rotate-[360deg]">
                ⚽
              </span>
              <span className="relative tracking-wide drop-shadow-sm">WORLD CUP PREDICTOR</span>
              {/* host-nation flags */}
              <span className="relative text-base md:text-lg leading-none drop-shadow-sm transition-transform duration-300 group-hover:scale-125">
                🇺🇸🇨🇦🇲🇽
              </span>
              {/* 2026 badge */}
              <span className="relative ml-1 px-2 py-0.5 rounded-full bg-black/30 text-yellow-200 text-xs md:text-sm font-extrabold tracking-widest border border-yellow-300/40">
                '26
              </span>
            </Link>
          </div>
        </motion.div>

        <div className="mt-6 text-center">
          <p className="mb-2 text-lg text-white">Get notified about new bookings & Polls</p>
          <PushSubscribeButton />
        </div>

        {/* Next Match */}
        <section className="py-8 md:py-16">
          <motion.div
            className="max-w-2xl mx-auto"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1, duration: 0.8 }}
          >
            <h2 className="text-6xl md:text-8xl font-black text-center mb-8 tracking-tighter">
              <span className="text-yellow-400 drop-shadow-lg">NEXT</span>
              <span className="text-white"> MATCH</span>
            </h2>
            <div className="max-w-2xl mx-auto">
              {nextGame ? (
                <Card className="bg-gradient-to-br from-slate-800 to-slate-900 border border-slate-700 p-4 md:p-8">
                  <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center space-x-3">
                      <Calendar className="text-yellow-400" size={24} />
                      <span className="text-xs md:text-sm font-bold text-gray-400 uppercase tracking-wider">
                        {nextGame.competition || 'friendly'}
                      </span>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-sm font-bold ${
                        nextGame.isHome
                          ? 'bg-green-600/20 text-green-400 border border-green-600/40'
                          : 'bg-orange-600/20 text-orange-400 border border-orange-600/40'
                      }`}
                    >
                      {nextGame.isHome ? 'Home' : 'Away'}
                    </span>
                  </div>
                  <div className="text-center mb-6">
                    <div className="font-black text-white mb-2">
                      {nextGame.home_team_name && nextGame.away_team_name ? (
                        <div className="flex justify-center items-end gap-3">
                          <div className="flex flex-col items-center gap-1 flex-1">
                            <TeamBadge
                              color={nextGame.home_team_color}
                              name={nextGame.home_team_name || ''}
                              size={32}
                              logoUrl={nextGame.home_team_logo}
                            />
                            <span className="text-white text-sm font-bold truncate max-w-full">
                              {nextGame.home_team_name}
                            </span>
                          </div>
                          <span className="text-gray-500 text-base mb-1 flex-shrink-0">vs</span>
                          <div className="flex flex-col items-center gap-1 flex-1">
                            <TeamBadge
                              color={nextGame.away_team_color}
                              name={nextGame.away_team_name || ''}
                              size={32}
                              logoUrl={nextGame.away_team_logo}
                            />
                            <span className="text-white text-sm font-bold truncate max-w-full">
                              {nextGame.away_team_name}
                            </span>
                          </div>
                        </div>
                      ) : (
                        <>
                          <span className="text-yellow-400 font-black">Cogni Hfx FC</span>
                          <span className="text-gray-500 mx-2">vs</span>
                          <span className="text-white">{nextGame.opponent}</span>
                        </>
                      )}
                    </div>
                    {nextGame && (
                      <>
                        <CountdownTimer kickOff={parseMatchDateTime(nextGame)} />
                        <div className="text-sm md:text-base text-gray-400 mt-4">
                          <Calendar size={16} className="inline mr-1 text-yellow-400" />
                          {parseMatchDateTime(nextGame).toLocaleDateString('en-US', {
                            weekday: 'long',
                            year: 'numeric',
                            month: 'long',
                            day: 'numeric',
                          })}{' '}
                          at {nextGame.time}
                        </div>
                        <div className="text-sm text-gray-500 mt-1">{nextGame.venue}</div>
                      </>
                    )}
                  </div>
                  <div className="flex flex-col sm:flex-row gap-4 justify-center mt-8 w-full max-w-2xl mx-auto px-4">
                    {[
                      {
                        to: '/games',
                        label: 'View All Fixtures',
                        icon: Calendar,
                        accentColor: 'blue', // subtle variation
                      },
                      {
                        to: `/match/${nextGame?.id}`,
                        label: 'Match Centre',
                        icon: Trophy,
                        accentColor: 'yellow',
                        isPrimary: true,
                      },
                    ].map((btn, index) => (
                      <Link
                        key={index}
                        to={btn.to}
                        className={`group relative flex-1 flex items-center justify-center gap-3 px-6 py-4 overflow-hidden rounded-xl transition-all duration-300 transform hover:-translate-y-1 active:scale-95
        /* Increased visibility: lighter slate and stronger border */
        bg-blue-800/80 backdrop-blur-md border border-slate-600/50
        hover:border-yellow-500/50 hover:shadow-[0_10px_30px_-10px_rgba(0,0,0,0.5)]`}
                      >
                        {/* 1. Static Gradient Glow (Always slightly visible to prevent mixing) */}
                        <div
                          className={`absolute inset-0 bg-gradient-to-br ${
                            btn.isPrimary ? 'from-yellow-500/5' : 'from-blue-500/5'
                          } to-transparent`}
                        />

                        {/* 2. Hover Spotlight - More intense to make it pop */}
                        <div
                          className={`absolute inset-0 bg-gradient-to-tr ${
                            btn.isPrimary ? 'from-yellow-500/20' : 'from-blue-500/20'
                          } to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500`}
                        />

                        {/* 3. The Animated Bottom Line */}
                        <div
                          className={`absolute bottom-0 left-0 h-[3px] w-0 bg-yellow-400 transition-all duration-300 group-hover:w-full`}
                        />

                        {/* Content */}
                        <btn.icon
                          className={`relative z-10 w-5 h-5 transition-colors duration-300 ${
                            btn.isPrimary
                              ? 'text-yellow-500'
                              : 'text-slate-400 group-hover:text-blue-400'
                          }`}
                          strokeWidth={2.5}
                        />

                        <span className="relative z-10 font-bold text-white tracking-wide transition-colors duration-300">
                          {btn.label}
                        </span>

                        {btn.isPrimary && (
                          <ChevronRight
                            className="relative z-10 w-4 h-4 text-yellow-500 group-hover:translate-x-1 transition-transform"
                            strokeWidth={3}
                          />
                        )}
                      </Link>
                    ))}
                  </div>
                </Card>
              ) : (
                <p className="text-center text-gray-400">No upcoming match scheduled.</p>
              )}
            </div>
          </motion.div>
        </section>

        {/* Lineups for Next Match */}
        {nextGame && lineups.length > 0 && (
          <section className="py-8 md:py-16">
            <motion.div
              className="max-w-4xl mx-auto"
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 1.2, duration: 0.8 }}
            >
              <h2 className="text-6xl md:text-8xl font-black text-center mb-8 tracking-tighter">
                <span className="text-yellow-400 drop-shadow-lg">LINEUPS</span>
              </h2>
              <Card className="border-yellow-500/30">
                {/* INTERNAL TEAMS: home & away - side by side */}
                {nextGame.home_team_id && nextGame.away_team_id && (
                  <div className="grid grid-cols-2 gap-2 md:gap-8 mb-8">
                    {/* Home Team */}
                    <div>
                      {(() => {
                        const homeTeamPlayers = sortPlayersByPosition(
                          lineups.filter((p) => p.team_id === nextGame.home_team_id)
                        );
                        return renderTeamLineup(
                          nextGame.home_team_id!,
                          nextGame.home_team_name || 'Home Team',
                          nextGame.home_team_color || '#3b82f6',
                          homeTeamPlayers,
                          nextGame.home_team_logo
                        );
                      })()}
                    </div>

                    {/* Away Team */}
                    <div>
                      {(() => {
                        const awayTeamPlayers = sortPlayersByPosition(
                          lineups.filter((p) => p.team_id === nextGame.away_team_id)
                        );
                        return renderTeamLineup(
                          nextGame.away_team_id!,
                          nextGame.away_team_name || 'Away Team',
                          nextGame.away_team_color || '#8b5cf6',
                          awayTeamPlayers,
                          nextGame.away_team_logo
                        );
                      })()}
                    </div>
                  </div>
                )}
              </Card>
            </motion.div>
          </section>
        )}

        {isAdmin && (
          <section className="max-w-lg mx-auto my-6">
            <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-xl shadow-2xl border border-slate-700 p-4 sm:p-6">
              <BookingVotingWidget />
            </div>
          </section>
        )}

        {ballonDorWinner && (
          <section className="max-w-lg mx-auto my-6">
            <div className="relative overflow-hidden rounded-2xl border border-yellow-400/50 bg-gradient-to-br from-slate-900 via-slate-800 to-amber-950/70 p-5 sm:p-7 text-white shadow-2xl">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-yellow-300 via-amber-500 to-yellow-300" />
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-yellow-300">
                    {formatAwardMonth(ballonDorWinner.month)}
                  </p>
                  <h2 className="mt-1 text-lg sm:text-xl font-black">
                    {ballonDorWinner.awardName?.trim() || 'Ballon d’Or'}
                  </h2>
                </div>
                <span className="text-3xl" aria-hidden="true">
                  🏆
                </span>
              </div>

              <div className="mt-5 flex items-center gap-4">
                {ballonDorWinner.photo ? (
                  <img
                    src={ballonDorWinner.photo}
                    alt={ballonDorWinner.name}
                    className="h-16 w-16 rounded-full object-cover ring-2 ring-yellow-400 shadow-lg"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-700 text-xl font-black ring-2 ring-yellow-400">
                    {ballonDorWinner.name[0]}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/player/${ballonDorWinner.id}`}
                    className="block truncate text-xl font-black text-white hover:text-yellow-300"
                  >
                    {ballonDorWinner.name}
                  </Link>
                  <p className="mt-0.5 text-sm text-slate-300">{ballonDorWinner.position}</p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-4 gap-2 text-center">
                {[
                  { icon: '⚽', value: ballonDorWinner.goals, label: 'Goals' },
                  { icon: '🅰️', value: ballonDorWinner.assists, label: 'Assists' },
                  { icon: '🧤', value: ballonDorWinner.saves, label: 'Saves' },
                  { icon: '🛡️', value: ballonDorWinner.defenses, label: 'Defenses' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-lg border border-white/10 bg-black/20 px-1.5 py-2"
                  >
                    <p className="text-sm sm:text-base font-black">
                      {stat.icon} {stat.value}
                    </p>
                    <p className="mt-0.5 text-[10px] sm:text-xs text-slate-400">{stat.label}</p>
                  </div>
                ))}
              </div>

              <Link
                to="/standings"
                className="mt-5 flex items-center justify-center gap-2 border-t border-white/10 pt-4 text-sm font-bold text-yellow-300 hover:text-yellow-200"
              >
                View League Standings <ChevronRight size={16} />
              </Link>
            </div>
          </section>
        )}

        <div className="flex flex-col items-center mt-10">
          <PlayerOfTheMatch />
        </div>

        <div className="max-w-lg mx-auto my-6 p-4 sm:p-6 rounded-lg shadow-lg border border-slate-700 bg-gradient-to-br from-blue-900/50 to-purple-900/50">
          <GetRecentMatch />
        </div>
        <section className="py-12 bg-gradient-to-b from-slate-900 to-black">
          <RecentMatchVideo matches={matches} />
        </section>

        {/* LATEST NEWS — NEW SECTION */}
        <LatestNews />

        <div className="bg-gradient-to-br from-slate-800 to-slate-900 rounded-xl shadow-2xl border border-slate-700 p-6 md:p-8">
          <h2 className="text-6xl md:text-8xl font-black text-center mb-8 tracking-tighter">
            <span className="text-yellow-400 drop-shadow-lg">UPCOMING</span>
            <span className="text-white"> BOOKINGS</span>
          </h2>
          <UpcomingBookings
            isAdmin={isAdmin}
            selectedDate={selectedDate}
            onDateSelect={setSelectedDate}
          />
        </div>

        {/* Top Performers Podium */}
        {!loading && !error && (
          <section className="py-8 md:py-16 bg-gradient-to-b from-slate-900 to-black">
            <div className="container mx-auto px-4">
              <h2 className="text-6xl md:text-8xl font-black text-center mb-10 tracking-tighter">
                <span className="text-yellow-400 drop-shadow-lg">TOP</span>
                <span className="text-white"> PERFORMERS</span>
              </h2>
              <div className="max-w-4xl mx-auto space-y-10">
                <PodiumSpotlight
                  title="TOP SCORERS"
                  unit="goals"
                  icon={<StatBadge emoji="⚽" color="blue" />}
                  entries={topScorers}
                />
                <PodiumSpotlight
                  title="TOP ASSISTS"
                  unit="assists"
                  icon={<StatBadge emoji="🅰️" color="purple" />}
                  entries={topAssists}
                />
                <PodiumSpotlight
                  title="TOP SAVES"
                  unit="saves"
                  icon={<StatBadge emoji="🧤" color="teal" />}
                  entries={topSaves}
                />
              </div>
              <div className="text-center mt-10">
                <Link
                  to="/hall-of-fame"
                  className="inline-flex items-center gap-2 px-6 py-3 bg-yellow-500 text-slate-900 font-bold rounded-full hover:bg-yellow-400 hover:scale-105 transition-all shadow-lg"
                >
                  VIEW HALL OF FAME
                  <ChevronRight size={18} />
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* Quick Stats */}
        <section className="py-8 md:py-16 bg-black text-white">
          <div className="container mx-auto px-4">
            {loading && <p className="text-center text-gray-400">Loading stats...</p>}
            {error && <p className="text-center text-red-400">{error}</p>}
            {!loading && !error && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-8 max-w-4xl mx-auto">
                <div className="text-center">
                  <div className="w-12 md:w-16 h-12 md:h-16 bg-blue-600 rounded-full flex items-center justify-center mx-auto mb-2 md:mb-4">
                    <Users size={20} className="md:w-6 md:h-6 text-white" />
                  </div>
                  <div className="text-2xl md:text-3xl font-black mb-1 text-white">
                    {squadCount}
                  </div>
                  <div className="text-xs md:text-base text-gray-400">Squad Players</div>
                </div>
                <div className="text-center">
                  <div className="w-12 md:w-16 h-12 md:h-16 bg-green-600 rounded-full flex items-center justify-center mx-auto mb-2 md:mb-4">
                    <Trophy size={20} className="md:w-6 md:h-6 text-white" />
                  </div>
                  <div className="text-2xl md:text-3xl font-black mb-1 text-white">{totalWins}</div>
                  <div className="text-xs md:text-base text-gray-400">Wins</div>
                </div>
                <div className="text-center">
                  <div className="w-12 md:w-16 h-12 md:h-16 bg-yellow-600 rounded-full flex items-center justify-center mx-auto mb-2 md:mb-4">
                    <Target size={20} className="md:w-6 md:h-6 text-white" />
                  </div>
                  <div className="text-2xl md:text-3xl font-black mb-1 text-white">
                    {totalGoals}
                  </div>
                  <div className="text-xs md:text-base text-gray-400">Goals Scored</div>
                </div>
                <div className="text-center">
                  <div className="w-12 md:w-16 h-12 md:h-16 bg-red-600 rounded-full flex items-center justify-center mx-auto mb-2 md:mb-4">
                    <Calendar size={20} className="md:w-6 md:h-6 text-white" />
                  </div>
                  <div className="text-2xl md:text-3xl font-black mb-1 text-white">
                    {upcomingMatches}
                  </div>
                  <div className="text-xs md:text-base text-gray-400">Upcoming</div>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </ThemeProvider>
  );
};

export default Home;

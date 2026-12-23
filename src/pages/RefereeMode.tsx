import React, { FormEvent, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Clock3,
  Flag,
  Pause,
  Play,
  Plus,
  Save,
  FileText,
  Square,
  RotateCcw,
  Timer,
  Trash2,
} from 'lucide-react';
import { getAdminHeaders } from '../utils/auth';
import ThemeProvider from '../components/ThemeProvider';
import { TeamBadge } from '../components/TeamBadge';
import Select, { GroupBase } from 'react-select';
import { TeamPlayerSelect } from '../components/TeamPlayerSelect';
import { getReadableTeamColor, isDarkTeamColor } from '../utils/teamColor';

type Player = {
  id: number;
  name: string;
  position?: string;
  team_id?: number | null;
};

type Match = {
  id: number;
  result?: string | null;
  competition?: string;
  date?: string;
  home_team_id?: number | null;
  home_team_name?: string | null;
  home_team_color?: string | null;
  home_display_color?: string | null;
  home_team_logo?: string | null;
  away_team_id?: number | null;
  away_team_name?: string | null;
  away_team_color?: string | null;
  away_display_color?: string | null;
  away_team_logo?: string | null;
  cogni_id?: number | null;
  cogni_name?: string | null;
  cogni_color?: string | null;
  cogni_logo?: string | null;
  opponent_id?: number | null;
  opponent_name?: string | null;
  opponent_color?: string | null;
  opponent_logo?: string | null;
};

type Goal = {
  id: number;
  player_id: number;
  player_name: string;
  team_id: number;
  team_name: string;
};

type MatchStat = {
  id: number;
  assists: number;
  saves: number;
  defenses: number;
};

type TeamOption = { id: number; name: string; color: string };
type PlayerSelectOption = {
  value: number;
  label: string;
  player: Player;
  teamLabel: string;
  teamColor: string;
};
type PlayerSelectGroup = GroupBase<PlayerSelectOption> & { color: string };
type MatchFormat = 'single' | 'halves';
type MatchPhase =
  | 'setup'
  | 'first-half'
  | 'half-time'
  | 'second-half'
  | 'single-period'
  | 'finished';

type RefEvent = {
  id: string;
  kind: 'goal' | 'yellow-card' | 'red-card' | 'note' | 'period';
  goalId?: number;
  playerId?: number;
  playerName?: string;
  penalty?: boolean;
  note?: string;
  label?: string;
  periodLabel: string;
  elapsedSeconds: number;
  createdAt: number;
};

type RefereeSession = {
  format: MatchFormat;
  targetMinutes: number | null;
  phase: MatchPhase;
  phaseBeforeFinish?: Exclude<MatchPhase, 'setup' | 'finished'>;
  elapsedSeconds: number;
  periodSeconds: number;
  startedAt: number | null;
  events: RefEvent[];
};

const makeInitialSession = (): RefereeSession => ({
  format: 'halves',
  targetMinutes: 30,
  phase: 'setup',
  elapsedSeconds: 0,
  periodSeconds: 0,
  startedAt: null,
  events: [],
});

const formatClock = (seconds: number) => {
  const wholeSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(wholeSeconds / 3600);
  const minutes = Math.floor((wholeSeconds % 3600) / 60);
  const remainder = wholeSeconds % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
};

const phaseLabel = (phase: MatchPhase) => {
  if (phase === 'first-half') return '1st half';
  if (phase === 'half-time') return 'Half-time';
  if (phase === 'second-half') return '2nd half';
  if (phase === 'single-period') return 'Match';
  if (phase === 'finished') return 'Full-time';
  return 'Not started';
};

const storageKey = (matchId: string) => `referee-session-${matchId}`;

function readSession(matchId: string): RefereeSession {
  try {
    const stored = localStorage.getItem(storageKey(matchId));
    if (!stored) return makeInitialSession();
    const parsed = JSON.parse(stored) as RefereeSession;
    if (
      (parsed.format !== 'single' && parsed.format !== 'halves') ||
      !['setup', 'first-half', 'half-time', 'second-half', 'single-period', 'finished'].includes(
        parsed.phase
      ) ||
      !Array.isArray(parsed.events)
    ) {
      return makeInitialSession();
    }
    return parsed;
  } catch {
    return makeInitialSession();
  }
}

const makeEventId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const RefereeMode: React.FC = () => {
  const { id = '' } = useParams<{ id: string }>();
  const [match, setMatch] = useState<Match | null>(null);
  const [lineups, setLineups] = useState<Player[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [matchStats, setMatchStats] = useState<MatchStat[]>([]);
  const [session, setSession] = useState<RefereeSession>(() => readSession(id));
  const [now, setNow] = useState(Date.now());
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedPlayerId, setSelectedPlayerId] = useState('');
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [showOtherGoalPlayers, setShowOtherGoalPlayers] = useState(false);
  const [selectedAssistPlayerId, setSelectedAssistPlayerId] = useState('');
  const [assistsCount, setAssistsCount] = useState('0');
  const [isPenalty, setIsPenalty] = useState(false);
  const [cardPlayerId, setCardPlayerId] = useState('');
  const [noteText, setNoteText] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function loadMatchData() {
      setLoading(true);
      setError('');
      try {
        const [matchRes, lineupRes, playersRes, goalsRes, statsRes] = await Promise.all([
          fetch(`/.netlify/functions/getMatch?id=${id}`),
          fetch(`/.netlify/functions/getLineup?match_id=${id}`),
          fetch('/.netlify/functions/getPlayers'),
          fetch(`/.netlify/functions/getMatchGoals?matchId=${id}`),
          fetch(`/.netlify/functions/getMatchStats?matchId=${id}`),
        ]);
        if (!matchRes.ok) throw new Error('Could not load this match.');
        if (!lineupRes.ok || !playersRes.ok || !goalsRes.ok || !statsRes.ok) {
          throw new Error('Could not load the match lineup or goals.');
        }
        const [matchData, lineupData, playerData, goalData, statsData] = await Promise.all([
          matchRes.json(),
          lineupRes.json(),
          playersRes.json(),
          goalsRes.json(),
          statsRes.json(),
        ]);
        if (cancelled) return;
        setMatch(matchData.match || null);
        setLineups(lineupData || []);
        setPlayers(playerData || []);
        setGoals(goalData || []);
        setMatchStats(statsData || []);
      } catch (loadError) {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Failed to load match.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadMatchData();
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    localStorage.setItem(storageKey(id), JSON.stringify(session));
  }, [id, session]);

  useEffect(() => {
    if (session.startedAt === null) return;
    const interval = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(interval);
  }, [session.startedAt]);

  const runningSeconds =
    session.startedAt === null ? 0 : Math.floor((now - session.startedAt) / 1000);
  const totalElapsed = session.elapsedSeconds + runningSeconds;
  const periodElapsed = session.periodSeconds + runningSeconds;
  const isRunning = session.startedAt !== null;
  const canRecord = session.phase !== 'setup' && session.phase !== 'finished';
  const targetReached =
    session.targetMinutes !== null && periodElapsed >= session.targetMinutes * 60;

  const teamOptions: TeamOption[] = match
    ? [
        {
          id: match.home_team_id,
          name: match.home_team_name,
          color: match.home_display_color || match.home_team_color || '#94a3b8',
        },
        {
          id: match.away_team_id,
          name: match.away_team_name,
          color: match.away_display_color || match.away_team_color || '#94a3b8',
        },
        { id: match.cogni_id, name: match.cogni_name, color: match.cogni_color || '#94a3b8' },
        {
          id: match.opponent_id,
          name: match.opponent_name,
          color: match.opponent_color || '#94a3b8',
        },
      ].filter(
        (team, index, all): team is TeamOption =>
          typeof team.id === 'number' &&
          !!team.name &&
          all.findIndex((other) => other.id === team.id) === index
      )
    : [];

  const lineupGroups = teamOptions
    .map((team) => ({ team, players: lineups.filter((player) => player.team_id === team.id) }))
    .filter((group) => group.players.length > 0);
  const lineupIds = new Set(lineups.map((player) => player.id));
  const playerTeamIds = new Map(lineups.map((player) => [player.id, player.team_id]));
  const otherPlayers = players.filter((player) => !lineupIds.has(player.id));
  const playerOption = (
    player: Player,
    teamLabel: string,
    teamColor: string
  ): PlayerSelectOption => ({
    value: player.id,
    label: player.name,
    player,
    teamLabel,
    teamColor,
  });
  const scorerOptions: PlayerSelectGroup[] =
    lineupGroups.length === 0
      ? [
          {
            label: 'Players',
            color: match?.cogni_color || '#94a3b8',
            options: players.map((player) => {
              const team = teamOptions.find((option) => option.id === player.team_id);
              return playerOption(
                player,
                team?.name || 'Club squad',
                team?.color || match?.cogni_color || '#94a3b8'
              );
            }),
          },
        ]
      : [
          ...lineupGroups.map(({ team, players: teamPlayers }) => ({
            label: team.name,
            color: team.color,
            options: teamPlayers.map((player) => playerOption(player, team.name, team.color)),
          })),
          ...(otherPlayers.length > 0
            ? [
                {
                  label: 'Other Players',
                  color: match?.cogni_color || '#94a3b8',
                  options: otherPlayers.map((player) => {
                    const team = teamOptions.find((option) => option.id === player.team_id);
                    return playerOption(
                      player,
                      team?.name || 'Club squad',
                      team?.color || match?.cogni_color || '#94a3b8'
                    );
                  }),
                },
              ]
            : []),
        ];
  const scoreParts = match?.result?.match(/(\d+)\s*[-:]\s*(\d+)/);
  const homeScore = scoreParts ? Number(scoreParts[1]) : 0;
  const awayScore = scoreParts ? Number(scoreParts[2]) : 0;

  const selectedGoalTeam = teamOptions.find((team) => team.id === Number(selectedTeamId));
  const selectedTeamPlayers = lineups.filter((player) => player.team_id === selectedGoalTeam?.id);

  function renderGoalPlayerTile(player: Player) {
    const isSelected = Number(selectedPlayerId) === player.id;
    const teamColor = selectedGoalTeam?.color || '#334155';
    const teamColorIsDark = isDarkTeamColor(teamColor);
    const normalizedColor =
      teamColor.replace('#', '').length === 3
        ? teamColor
            .replace('#', '')
            .split('')
            .map((channel) => channel + channel)
            .join('')
        : teamColor.replace('#', '').slice(0, 6);
    const tileTint = teamColorIsDark
      ? isSelected
        ? '#3b4658'
        : '#273244'
      : `#${normalizedColor}${isSelected ? '66' : '40'}`;
    const tileAccent = teamColorIsDark ? '#cbd5e1' : teamColor;
    const initials = player.name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join('');

    return (
      <button
        key={player.id}
        type="button"
        aria-pressed={isSelected}
        onClick={() => setSelectedPlayerId(String(player.id))}
        className="flex aspect-square min-h-[92px] flex-col items-center justify-center gap-2 rounded-md border-2 p-2 text-center transition hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        style={{
          borderColor: isSelected
            ? teamColorIsDark
              ? '#f8fafc'
              : teamColor
            : teamColorIsDark
              ? '#64748b'
              : `${teamColor}aa`,
          backgroundColor: tileTint,
          boxShadow: `inset 0 -5px 0 ${tileAccent}`,
        }}
      >
        <span
          className="flex h-10 w-10 items-center justify-center rounded-full border-2 text-xs font-black uppercase"
          style={{
            backgroundColor: teamColorIsDark ? '#e2e8f0' : teamColor,
            borderColor: teamColorIsDark ? '#f8fafc' : '#ffffff',
            color: teamColorIsDark ? '#0f172a' : '#ffffff',
            boxShadow: teamColorIsDark
              ? '0 0 0 2px rgba(15,23,42,0.8)'
              : `0 0 0 2px ${teamColor}88`,
          }}
        >
          {initials}
        </span>
        <span className="line-clamp-2 w-full text-xs font-extrabold leading-tight text-white drop-shadow-sm">
          {player.name}
        </span>
        {player.position && (
          <span className="w-full truncate text-[10px] font-medium text-slate-200">
            {player.position}
          </span>
        )}
      </button>
    );
  }

  function appendEvent(
    event: Omit<RefEvent, 'id' | 'periodLabel' | 'elapsedSeconds' | 'createdAt'>
  ) {
    setSession((current) => {
      const currentRunning =
        current.startedAt === null ? 0 : Math.floor((Date.now() - current.startedAt) / 1000);
      return {
        ...current,
        events: [
          {
            ...event,
            id: makeEventId(),
            periodLabel: phaseLabel(current.phase),
            elapsedSeconds: current.elapsedSeconds + currentRunning,
            createdAt: Date.now(),
          },
          ...current.events,
        ],
      };
    });
  }

  function refreshGoals() {
    return fetch(`/.netlify/functions/getMatchGoals?matchId=${id}`).then(async (response) => {
      if (!response.ok) throw new Error('Could not refresh the goal list.');
      setGoals(await response.json());
    });
  }

  async function refreshMatchStats() {
    const response = await fetch(`/.netlify/functions/getMatchStats?matchId=${id}`);
    if (!response.ok) throw new Error('Could not refresh match assists.');
    const stats: MatchStat[] = await response.json();
    setMatchStats(stats);
    return stats;
  }

  function startMatch() {
    const phase: MatchPhase = session.format === 'halves' ? 'first-half' : 'single-period';
    setSession((current) => ({ ...current, phase, startedAt: Date.now() }));
    setNow(Date.now());
  }

  function toggleClock() {
    if (isRunning) {
      const elapsed = Math.max(
        0,
        Math.floor((Date.now() - (session.startedAt || Date.now())) / 1000)
      );
      setSession((current) => ({
        ...current,
        elapsedSeconds: current.elapsedSeconds + elapsed,
        periodSeconds: current.periodSeconds + elapsed,
        startedAt: null,
      }));
    } else {
      setSession((current) => ({ ...current, startedAt: Date.now() }));
      setNow(Date.now());
    }
  }

  function endFirstHalf() {
    const elapsed = isRunning
      ? Math.floor((Date.now() - (session.startedAt || Date.now())) / 1000)
      : 0;
    setSession((current) => ({
      ...current,
      phase: 'half-time',
      elapsedSeconds: current.elapsedSeconds + elapsed,
      periodSeconds: current.periodSeconds + elapsed,
      startedAt: null,
      events: [
        {
          id: makeEventId(),
          kind: 'period',
          label: 'Half-time',
          periodLabel: '1st half',
          elapsedSeconds: current.elapsedSeconds + elapsed,
          createdAt: Date.now(),
        },
        ...current.events,
      ],
    }));
  }

  function startSecondHalf() {
    setSession((current) => ({
      ...current,
      phase: 'second-half',
      periodSeconds: 0,
      startedAt: Date.now(),
    }));
    setNow(Date.now());
  }

  function finishMatch() {
    if (!window.confirm('Finish this match? The clock will stop.')) return;
    const elapsed = isRunning
      ? Math.floor((Date.now() - (session.startedAt || Date.now())) / 1000)
      : 0;
    setSession((current) => ({
      ...current,
      phase: 'finished',
      phaseBeforeFinish:
        current.phase === 'setup' || current.phase === 'finished' ? undefined : current.phase,
      elapsedSeconds: current.elapsedSeconds + elapsed,
      periodSeconds: current.periodSeconds + elapsed,
      startedAt: null,
      events: [
        {
          id: makeEventId(),
          kind: 'period',
          label: 'Full-time',
          periodLabel: phaseLabel(current.phase),
          elapsedSeconds: current.elapsedSeconds + elapsed,
          createdAt: Date.now(),
        },
        ...current.events,
      ],
    }));
  }

  function reopenMatch() {
    if (!window.confirm('Reopen this match for corrections? The clock will stay paused.')) return;
    setSession((current) => {
      const restoredPhase =
        current.phaseBeforeFinish ||
        (current.format === 'halves' ? 'second-half' : 'single-period');
      return {
        ...current,
        phase: restoredPhase,
        phaseBeforeFinish: undefined,
        startedAt: null,
        events: [
          {
            id: makeEventId(),
            kind: 'period',
            label: 'Match reopened',
            periodLabel: phaseLabel(restoredPhase),
            elapsedSeconds: current.elapsedSeconds,
            createdAt: Date.now(),
          },
          ...current.events.filter(
            (event) => !(event.kind === 'period' && event.label === 'Full-time')
          ),
        ],
      };
    });
  }

  async function handleAddGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!match || !selectedPlayerId || !selectedTeamId) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/.netlify/functions/addMatchGoal', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          match_id: match.id,
          player_id: Number(selectedPlayerId),
          team_id: Number(selectedTeamId),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not add this goal.');
      const scorer = players.find((player) => player.id === Number(selectedPlayerId));
      const team = teamOptions.find((option) => option.id === Number(selectedTeamId));
      const goalId = Number(data.goal_id);
      if (!goalId)
        throw new Error(
          'Goal saved, but its event ID was not returned. Refresh the page before removing it.'
        );
      appendEvent({
        kind: 'goal',
        goalId,
        playerId: Number(selectedPlayerId),
        playerName: scorer?.name,
        penalty: isPenalty,
      });
      if (data.result)
        setMatch((current) => (current ? { ...current, result: data.result } : current));
      await refreshGoals();
      setSelectedPlayerId('');
      setIsPenalty(false);
      setNotice(`${team?.name || 'Team'} goal recorded.`);
    } catch (goalError) {
      setError(goalError instanceof Error ? goalError.message : 'Could not add this goal.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveAssists(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!match || !selectedAssistPlayerId) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const currentStats = matchStats.find((stat) => stat.id === Number(selectedAssistPlayerId));
      const response = await fetch('/.netlify/functions/addPlayerMatchStats', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          playerId: Number(selectedAssistPlayerId),
          matchId: match.id,
          assists: Number(assistsCount || 0),
          saves: currentStats?.saves ?? 0,
          defenses: currentStats?.defenses ?? 0,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save assists.');
      await refreshMatchStats();
      const player = players.find((candidate) => candidate.id === Number(selectedAssistPlayerId));
      setNotice(`${player?.name || 'Player'} assists updated.`);
    } catch (statsError) {
      setError(statsError instanceof Error ? statsError.message : 'Could not save assists.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveGoal(goal: Goal) {
    if (!window.confirm('Are you sure you want to remove this goal?')) return;
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/.netlify/functions/removeMatchGoal', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          goal_id: goal.id,
          player_id: goal.player_id,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not remove this goal.');
      if (data.result)
        setMatch((current) => (current ? { ...current, result: data.result } : current));
      setSession((current) => ({
        ...current,
        events: current.events.filter((event) => event.goalId !== goal.id),
      }));
      await refreshGoals();
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : 'Could not remove this goal.');
    } finally {
      setBusy(false);
    }
  }

  function addCard(kind: 'yellow-card' | 'red-card') {
    const player = players.find((candidate) => candidate.id === Number(cardPlayerId));
    if (!player) return;
    appendEvent({ kind, playerId: player.id, playerName: player.name });
    setCardPlayerId('');
  }

  function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const note = noteText.trim();
    if (!note) return;
    appendEvent({ kind: 'note', note });
    setNoteText('');
  }

  function clearEvents() {
    if (!window.confirm('Clear this match’s cards and notes? Goal times and assists will remain.'))
      return;
    setSession((current) => ({
      ...current,
      events: current.events.filter(
        (event) =>
          event.kind !== 'yellow-card' && event.kind !== 'red-card' && event.kind !== 'note'
      ),
    }));
  }

  const title =
    match?.home_team_name && match?.away_team_name
      ? `${match.home_team_name} vs ${match.away_team_name}`
      : match?.opponent_name || match?.competition || 'Match referee';
  const homeTeamName = match?.home_team_name || match?.cogni_name || 'Home';
  const awayTeamName = match?.away_team_name || match?.opponent_name || match?.opponent || 'Away';
  const homeTeamColor =
    match?.home_display_color || match?.home_team_color || match?.cogni_color || '#22c55e';
  const awayTeamColor =
    match?.away_display_color || match?.away_team_color || match?.opponent_color || '#f97316';
  const homeTeamLogo = match?.home_team_logo || match?.cogni_logo;
  const awayTeamLogo = match?.away_team_logo || match?.opponent_logo;

  if (loading) {
    return (
      <ThemeProvider>
        <p className="py-20 text-center text-sm font-bold tracking-widest text-emerald-300">
          LOADING MATCH
        </p>
      </ThemeProvider>
    );
  }

  if (error && !match) {
    return (
      <ThemeProvider>
        <p className="py-20 text-center text-rose-300">{error}</p>
      </ThemeProvider>
    );
  }

  if (!match) {
    return (
      <ThemeProvider>
        <p className="py-20 text-center text-slate-300">Match not found.</p>
      </ThemeProvider>
    );
  }

  const localGoalEvents = new Map(
    session.events
      .filter((event) => event.kind === 'goal' && event.goalId)
      .map((event) => [event.goalId, event])
  );
  const sortedEvents = [...session.events].sort((a, b) => b.createdAt - a.createdAt);

  return (
    <ThemeProvider>
      <main className="mx-auto max-w-5xl space-y-5 pb-12">
        <div className="flex items-center justify-between gap-3">
          <Link
            to={`/match/${id}`}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-slate-300 hover:text-white"
          >
            <ArrowLeft size={18} /> Match Centre
          </Link>
          <span className="inline-flex items-center gap-2 rounded-sm border border-emerald-400/40 px-3 py-2 text-xs font-black uppercase tracking-wider text-emerald-300">
            <Flag size={14} /> Referee mode
          </span>
        </div>

        <header className="border-b border-white/10 pb-4">
          <p className="text-xs font-bold uppercase tracking-widest text-slate-400">
            {match.competition || 'Match day'}
          </p>
          <h1 className="mt-1 text-2xl font-black text-white">{title}</h1>
        </header>

        <section
          className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 border-b border-white/10 py-6 text-center"
          aria-label="Current score"
        >
          <div className="flex min-w-0 flex-col items-center gap-2">
            <TeamBadge color={homeTeamColor} name={homeTeamName} size={48} logoUrl={homeTeamLogo} />
            <p className="w-full truncate text-sm font-bold text-white">{homeTeamName}</p>
            <p
              className="min-w-16 rounded border-2 border-white/70 bg-slate-950 px-3 py-1 text-5xl font-black tabular-nums text-white shadow-lg"
              style={{ boxShadow: `inset 0 -5px 0 ${homeTeamColor}, 0 0 12px rgba(0,0,0,0.35)` }}
            >
              {homeScore}
            </p>
          </div>
          <span className="text-xl font-black text-slate-300">:</span>
          <div className="flex min-w-0 flex-col items-center gap-2">
            <TeamBadge color={awayTeamColor} name={awayTeamName} size={48} logoUrl={awayTeamLogo} />
            <p className="w-full truncate text-sm font-bold text-white">{awayTeamName}</p>
            <p
              className="min-w-16 rounded border-2 border-white/70 bg-slate-950 px-3 py-1 text-5xl font-black tabular-nums text-white shadow-lg"
              style={{ boxShadow: `inset 0 -5px 0 ${awayTeamColor}, 0 0 12px rgba(0,0,0,0.35)` }}
            >
              {awayScore}
            </p>
          </div>
        </section>

        <section className="border-b border-white/10 pb-5" aria-label="Match clock">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-slate-400">
              <Clock3 size={16} className="text-emerald-300" /> {phaseLabel(session.phase)}
            </div>
            {session.phase === 'setup' ? (
              <div
                className="flex rounded-sm border border-white/15 p-1"
                role="group"
                aria-label="Match format"
              >
                {(['single', 'halves'] as const).map((format) => (
                  <button
                    key={format}
                    type="button"
                    onClick={() =>
                      setSession((current) => ({
                        ...current,
                        format,
                        targetMinutes: format === 'halves' ? 30 : 60,
                      }))
                    }
                    className={`min-h-10 px-3 text-xs font-bold ${session.format === format ? 'bg-emerald-400 text-slate-950' : 'text-slate-300 hover:text-white'}`}
                  >
                    {format === 'halves' ? 'Two halves' : 'One period'}
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-xs font-bold text-slate-400">
                {session.format === 'halves' ? 'Two halves' : 'One period'}
              </span>
            )}
          </div>

          {session.phase === 'setup' ? (
            <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
              <label className="block w-full max-w-xs text-xs font-bold uppercase tracking-wide text-slate-400">
                {session.format === 'halves' ? 'Target minutes per half' : 'Target minutes'}
                <input
                  type="number"
                  min="1"
                  max="240"
                  value={session.targetMinutes ?? ''}
                  onChange={(event) => {
                    const value = event.target.value;
                    setSession((current) => ({
                      ...current,
                      targetMinutes: value ? Number(value) : null,
                    }));
                  }}
                  placeholder="No target"
                  className="mt-2 min-h-12 w-full border border-white/15 bg-slate-900 px-3 text-lg font-bold text-white outline-none focus:border-emerald-300"
                />
                <span className="mt-1 block normal-case tracking-normal text-slate-300">
                  Optional reminder only; the ref decides when to finish.
                </span>
              </label>
              <button
                type="button"
                onClick={startMatch}
                className="inline-flex min-h-12 items-center justify-center gap-2 bg-gradient-to-r from-emerald-400 to-lime-300 px-5 font-black text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:brightness-110"
              >
                <Play size={18} fill="currentColor" /> Start match
              </button>
            </div>
          ) : (
            <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-mono text-6xl font-black tabular-nums leading-none text-white sm:text-7xl">
                  {formatClock(periodElapsed)}
                </p>
                <p className="mt-2 text-xs font-bold uppercase tracking-wide text-slate-400">
                  Total elapsed {formatClock(totalElapsed)}
                </p>
                {targetReached && (
                  <p className="mt-2 text-sm font-bold text-amber-300">
                    Target reached. Match continues until the ref stops it.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {session.phase !== 'finished' && session.phase !== 'half-time' && (
                  <button
                    type="button"
                    onClick={toggleClock}
                    className={`inline-flex min-h-12 items-center gap-2 px-4 font-bold transition hover:brightness-110 ${isRunning ? 'bg-amber-400 text-amber-950 shadow-md shadow-amber-500/20' : 'bg-emerald-400 text-emerald-950 shadow-md shadow-emerald-500/20'}`}
                  >
                    {isRunning ? (
                      <Pause size={18} className="fill-current" />
                    ) : (
                      <Play size={18} className="fill-current" />
                    )}
                    {isRunning ? 'Pause' : 'Resume'}
                  </button>
                )}
                {session.phase === 'first-half' && (
                  <button
                    type="button"
                    onClick={endFirstHalf}
                    className="inline-flex min-h-12 items-center gap-2 bg-orange-400 px-4 font-black text-orange-950 shadow-md shadow-orange-500/20 transition hover:brightness-110"
                  >
                    Half-time
                  </button>
                )}
                {session.phase === 'half-time' && (
                  <button
                    type="button"
                    onClick={startSecondHalf}
                    className="inline-flex min-h-12 items-center gap-2 bg-gradient-to-r from-emerald-400 to-lime-300 px-4 font-black text-emerald-950 shadow-md shadow-emerald-500/20 transition hover:brightness-110"
                  >
                    <Play size={18} fill="currentColor" /> Start 2nd half
                  </button>
                )}
                {session.phase !== 'finished' && (
                  <button
                    type="button"
                    onClick={finishMatch}
                    className="inline-flex min-h-12 items-center gap-2 bg-gradient-to-r from-rose-500 to-red-500 px-4 font-black text-white shadow-md shadow-rose-500/25 transition hover:brightness-110"
                  >
                    <Flag size={17} /> Full-time
                  </button>
                )}
                {session.phase === 'finished' && (
                  <>
                    <span className="inline-flex min-h-12 items-center gap-2 text-sm font-black uppercase text-emerald-300">
                      <Check size={18} /> Match finished
                    </span>
                    <button
                      type="button"
                      onClick={reopenMatch}
                      className="inline-flex min-h-12 items-center gap-2 border border-amber-300/50 bg-amber-400/10 px-4 font-bold text-amber-200 transition hover:bg-amber-400/20"
                    >
                      <RotateCcw size={17} /> Reopen match
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </section>

        {error && (
          <p role="alert" className="border-l-2 border-rose-400 pl-3 py-2 text-sm text-rose-200">
            {error}
          </p>
        )}
        {notice && (
          <p
            role="status"
            className="border-l-2 border-emerald-400 pl-3 py-2 text-sm text-emerald-200"
          >
            {notice}
          </p>
        )}

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(280px,0.9fr)]">
          <section className="space-y-5" aria-label="Match actions">
            <div className="border-b border-white/10 pb-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-sm font-black uppercase tracking-widest text-white">
                  <span className="inline-flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-400/15 text-emerald-300">
                      <Plus size={18} />
                    </span>
                    Record goal
                  </span>
                </h2>
                <span className="text-xs text-slate-300">Goal times stay on this device</span>
              </div>
              <form onSubmit={handleAddGoal} className="space-y-3">
                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">
                    1. Choose the team to credit
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {teamOptions.map((team, index) => {
                      const isSelected = Number(selectedTeamId) === team.id;
                      const teamColorIsDark = isDarkTeamColor(team.color);
                      const score = index === 0 ? homeScore : awayScore;
                      return (
                        <button
                          key={team.id}
                          type="button"
                          aria-pressed={isSelected}
                          disabled={!canRecord || busy}
                          onClick={() => {
                            setSelectedTeamId(String(team.id));
                            setSelectedPlayerId('');
                            setShowOtherGoalPlayers(false);
                          }}
                          className="flex min-h-24 items-center gap-3 rounded-md border-2 p-3 text-left transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40"
                          style={{
                            borderColor: isSelected
                              ? getReadableTeamColor(team.color)
                              : 'rgba(255,255,255,0.22)',
                            backgroundColor: isSelected
                              ? teamColorIsDark
                                ? '#334155'
                                : `${team.color}55`
                              : '#0f172a',
                            boxShadow: isSelected
                              ? `inset 0 -4px 0 ${teamColorIsDark ? '#cbd5e1' : team.color}`
                              : 'none',
                          }}
                        >
                          <TeamBadge
                            color={team.color}
                            name={team.name}
                            size={40}
                            logoUrl={
                              team.id === match?.home_team_id
                                ? match.home_team_logo
                                : team.id === match?.away_team_id
                                  ? match.away_team_logo
                                  : team.id === match?.cogni_id
                                    ? match.cogni_logo
                                    : match?.opponent_logo
                            }
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-black text-white">
                              {team.name}
                            </span>
                            <span className="mt-1 block text-2xl font-black tabular-nums text-white">
                              {score}
                            </span>
                          </span>
                          {isSelected && (
                            <Check
                              size={20}
                              strokeWidth={3}
                              style={{ color: getReadableTeamColor(team.color) }}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {selectedGoalTeam && (
                  <div className="space-y-3 pt-2">
                    <div className="flex min-w-0 flex-col items-start gap-1">
                      <p className="text-xs font-bold uppercase tracking-wide text-slate-300">
                        2. Choose a player
                      </p>
                      <p
                        className="w-full max-w-full break-words text-sm font-bold leading-snug"
                        style={{ color: getReadableTeamColor(selectedGoalTeam.color) }}
                      >
                        Goal will count for {selectedGoalTeam.name}
                      </p>
                    </div>
                    {selectedTeamPlayers.length > 0 ? (
                      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                        {selectedTeamPlayers.map(renderGoalPlayerTile)}
                        {otherPlayers.length > 0 && (
                          <button
                            type="button"
                            aria-expanded={showOtherGoalPlayers}
                            onClick={() => {
                              setShowOtherGoalPlayers((shown) => !shown);
                              setSelectedPlayerId('');
                            }}
                            className="flex aspect-square min-h-[92px] flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed border-slate-500 bg-slate-900 p-2 text-center transition hover:border-white hover:bg-slate-800"
                          >
                            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-700 text-2xl font-light text-white">
                              +
                            </span>
                            <span className="text-xs font-bold leading-tight text-white">
                              Other Players
                            </span>
                            <span className="text-[10px] font-medium text-slate-300">
                              {otherPlayers.length} players
                            </span>
                          </button>
                        )}
                      </div>
                    ) : (
                      <p className="text-sm text-slate-400">
                        No saved lineup for {selectedGoalTeam.name}. Choose from Other Players.
                      </p>
                    )}

                    {showOtherGoalPlayers && otherPlayers.length > 0 && (
                      <div className="space-y-2 border-l-2 border-slate-600 pl-3">
                        <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                          Other squad players · credited to {selectedGoalTeam.name}
                        </p>
                        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                          {otherPlayers.map(renderGoalPlayerTile)}
                        </div>
                      </div>
                    )}

                    {selectedPlayerId && (
                      <button
                        type="submit"
                        disabled={!canRecord || busy}
                        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-md bg-gradient-to-r from-emerald-400 to-lime-300 px-4 font-black text-emerald-950 shadow-lg shadow-emerald-500/15 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus size={19} strokeWidth={3} />
                        {busy ? 'Saving goal…' : `Add goal for ${selectedGoalTeam.name}`}
                      </button>
                    )}
                  </div>
                )}

                <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-slate-300">
                  <input
                    type="checkbox"
                    checked={isPenalty}
                    disabled={!canRecord || busy}
                    onChange={(event) => setIsPenalty(event.target.checked)}
                    className="h-5 w-5 accent-emerald-400"
                  />
                  Penalty (referee log only)
                </label>
              </form>
            </div>

            <form onSubmit={handleSaveAssists} className="space-y-3 border-b border-white/10 pb-5">
              <div>
                <h2 className="text-sm font-black uppercase tracking-widest text-white">
                  <span className="inline-flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sky-400/15 text-sky-300">
                      <Save size={16} />
                    </span>
                    Update assists
                  </span>
                </h2>
                <p className="mt-1 text-xs text-slate-300">
                  Set the player’s match total, separately from goals.
                </p>
              </div>
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-400">
                Player
                <Select<PlayerSelectOption, false, PlayerSelectGroup>
                  inputId="referee-assist-player"
                  aria-label="Player receiving match assist credit"
                  options={scorerOptions}
                  value={
                    scorerOptions
                      .flatMap((group) => group.options)
                      .find((option) => option.value === Number(selectedAssistPlayerId)) ?? null
                  }
                  onChange={(option) => {
                    const playerId = option ? String(option.value) : '';
                    setSelectedAssistPlayerId(playerId);
                    const existing = matchStats.find((stat) => stat.id === Number(playerId));
                    setAssistsCount(String(existing?.assists ?? 0));
                  }}
                  isDisabled={!canRecord || busy}
                  isClearable
                  placeholder="Search or choose a player..."
                  noOptionsMessage={() => 'No players found'}
                  formatOptionLabel={({ player, teamLabel, teamColor }) => (
                    <div className="flex min-h-8 items-center gap-3">
                      <span
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-black uppercase"
                        style={{
                          backgroundColor: isDarkTeamColor(teamColor)
                            ? '#e2e8f0'
                            : `${teamColor}55`,
                          borderColor: getReadableTeamColor(teamColor),
                          color: isDarkTeamColor(teamColor) ? '#0f172a' : '#ffffff',
                        }}
                      >
                        {player.name
                          .split(/\s+/)
                          .slice(0, 2)
                          .map((part) => part[0])
                          .join('')}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-semibold">{player.name}</span>
                      <span className="shrink-0 text-right text-xs text-slate-300">
                        <span className="block">{player.position || 'Player'}</span>
                        <span
                          className="block text-[10px] font-semibold"
                          style={{ color: getReadableTeamColor(teamColor) }}
                        >
                          {teamLabel}
                        </span>
                      </span>
                    </div>
                  )}
                  styles={{
                    control: (base, state) => ({
                      ...base,
                      minHeight: 52,
                      backgroundColor: '#0f172a',
                      borderColor: state.isFocused ? '#38bdf8' : 'rgba(255,255,255,0.18)',
                      borderRadius: 4,
                      boxShadow: state.isFocused ? '0 0 0 1px #38bdf8' : 'none',
                      ':hover': { borderColor: '#38bdf8' },
                    }),
                    input: (base) => ({ ...base, color: '#fff', fontSize: '16px' }),
                    placeholder: (base) => ({ ...base, color: '#cbd5e1' }),
                    singleValue: (base) => ({ ...base, color: '#fff' }),
                    menu: (base) => ({
                      ...base,
                      zIndex: 30,
                      overflow: 'hidden',
                      backgroundColor: '#0f172a',
                      border: '1px solid rgba(56,189,248,0.35)',
                      borderRadius: 4,
                    }),
                    menuPortal: (base) => ({ ...base, zIndex: 50 }),
                    groupHeading: (base) => ({
                      ...base,
                      marginBottom: 4,
                      color: '#e2e8f0',
                      fontSize: 11,
                      fontWeight: 800,
                      letterSpacing: '0.08em',
                      textTransform: 'uppercase',
                    }),
                    option: (base, state) => ({
                      ...base,
                      color: '#f8fafc',
                      borderLeft: `3px solid ${state.data.teamColor}`,
                      backgroundColor: state.isSelected
                        ? `${state.data.teamColor}55`
                        : state.isFocused
                          ? 'rgba(255,255,255,0.08)'
                          : 'transparent',
                      cursor: 'pointer',
                    }),
                    indicatorSeparator: (base) => ({
                      ...base,
                      backgroundColor: 'rgba(255,255,255,0.15)',
                    }),
                    dropdownIndicator: (base, state) => ({
                      ...base,
                      color: state.isFocused ? '#7dd3fc' : '#94a3b8',
                      ':hover': { color: '#7dd3fc' },
                    }),
                  }}
                  formatGroupLabel={(group) => (
                    <span className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-white/50"
                        style={{ backgroundColor: group.color }}
                      />
                      {group.label}
                    </span>
                  )}
                  className="mt-1"
                  menuPortalTarget={document.body}
                />
              </label>
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-400">
                Assists this match
                <input
                  type="number"
                  min="0"
                  value={assistsCount}
                  disabled={!canRecord || busy || !selectedAssistPlayerId}
                  onChange={(event) => setAssistsCount(event.target.value)}
                  className="mt-1 min-h-12 w-full border border-white/15 bg-slate-900 px-3 text-lg font-bold text-white outline-none focus:border-emerald-300 disabled:opacity-50"
                />
              </label>
              <button
                type="submit"
                disabled={!canRecord || busy || !selectedAssistPlayerId}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 bg-gradient-to-r from-sky-500 to-cyan-400 px-4 font-black text-sky-950 shadow-lg shadow-sky-500/15 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Save size={17} /> Save assists
              </button>
            </form>

            <div className="border-b border-white/10 pb-5">
              <h2 className="mb-4 text-sm font-black uppercase tracking-widest text-white">
                <span className="inline-flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-400/15 text-amber-300">
                    <Square size={15} fill="currentColor" />
                  </span>
                  Record card
                </span>
              </h2>
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-400">
                Player
                <TeamPlayerSelect
                  inputId="referee-card-player"
                  ariaLabel="Player receiving a card"
                  groups={lineupGroups.map(({ team, players: teamPlayers }) => ({
                    label: team.name,
                    color: team.color,
                    players: teamPlayers,
                  }))}
                  otherPlayers={otherPlayers}
                  otherPlayersColor={match?.cogni_color || '#94a3b8'}
                  value={cardPlayerId}
                  onChange={setCardPlayerId}
                  disabled={!canRecord}
                  accentColor="#fbbf24"
                  placeholder="Search or choose a player..."
                />
              </label>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!canRecord || !cardPlayerId}
                  onClick={() => addCard('yellow-card')}
                  className="inline-flex min-h-12 items-center justify-center gap-2 bg-gradient-to-r from-yellow-300 to-amber-300 font-black text-amber-950 shadow-md shadow-amber-500/15 transition hover:brightness-105 disabled:opacity-40"
                >
                  <Square size={15} fill="currentColor" /> Yellow card
                </button>
                <button
                  type="button"
                  disabled={!canRecord || !cardPlayerId}
                  onClick={() => addCard('red-card')}
                  className="inline-flex min-h-12 items-center justify-center gap-2 bg-gradient-to-r from-rose-500 to-red-600 font-black text-white shadow-md shadow-rose-500/20 transition hover:brightness-110 disabled:opacity-40"
                >
                  <Square size={15} fill="currentColor" /> Red card
                </button>
              </div>
              <p className="mt-2 text-xs text-slate-300">
                Cards are stored only in this device’s referee log.
              </p>
            </div>

            <form onSubmit={addNote} className="border-b border-white/10 pb-5">
              <h2 className="mb-4 text-sm font-black uppercase tracking-widest text-white">
                <span className="inline-flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-400/15 text-blue-300">
                    <FileText size={16} />
                  </span>
                  Referee note
                </span>
              </h2>
              <div className="flex gap-2">
                <input
                  value={noteText}
                  onChange={(event) => setNoteText(event.target.value)}
                  disabled={!canRecord}
                  maxLength={240}
                  placeholder="Add a match note"
                  className="min-h-12 min-w-0 flex-1 border border-white/15 bg-slate-900 px-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-emerald-300 disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!canRecord || !noteText.trim()}
                  aria-label="Add referee note"
                  title="Add note"
                  className="inline-flex min-h-12 min-w-12 items-center justify-center bg-blue-500 px-3 text-white shadow-md shadow-blue-500/20 transition hover:bg-blue-400 disabled:opacity-40"
                >
                  <FileText size={17} />
                </button>
              </div>
            </form>
          </section>

          <aside className="space-y-6">
            <section aria-label="Goal list">
              <div className="mb-3 flex items-center justify-between gap-3 border-b border-white/10 pb-3">
                <h2 className="text-sm font-black uppercase tracking-widest text-white">Goals</h2>
                <span className="text-xs text-slate-300">{goals.length} recorded</span>
              </div>
              {goals.length === 0 ? (
                <p className="py-5 text-sm text-slate-300">No goals recorded yet.</p>
              ) : (
                <ul className="divide-y divide-white/10">
                  {goals.map((goal) => {
                    const localGoal = localGoalEvents.get(goal.id);
                    return (
                      <li key={goal.id} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <p className="truncate font-bold text-white">{goal.player_name}</p>
                          <p className="truncate text-xs text-slate-400">{goal.team_name}</p>
                          {localGoal ? (
                            <p className="mt-1 text-xs font-semibold text-emerald-300">
                              {localGoal.periodLabel} · {formatClock(localGoal.elapsedSeconds)}
                              {localGoal.penalty ? ' · Penalty' : ''}
                            </p>
                          ) : (
                            <p className="mt-1 text-xs text-slate-300">
                              Time not recorded on this device
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRemoveGoal(goal)}
                          aria-label={`Remove ${goal.player_name}'s goal`}
                          title="Remove goal"
                          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-sm bg-rose-500/15 text-rose-300 transition hover:bg-rose-500 hover:text-white disabled:opacity-40"
                        >
                          <RotateCcw size={17} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section aria-label="Referee log">
              <div className="mb-3 flex items-center justify-between gap-3 border-b border-white/10 pb-3">
                <h2 className="text-sm font-black uppercase tracking-widest text-white">
                  Referee log
                </h2>
                <button
                  type="button"
                  onClick={clearEvents}
                  disabled={
                    !session.events.some(
                      (event) =>
                        event.kind === 'yellow-card' ||
                        event.kind === 'red-card' ||
                        event.kind === 'note'
                    )
                  }
                  title="Clear cards and notes"
                  className="inline-flex min-h-10 items-center gap-2 px-3 text-xs font-bold text-rose-300 transition hover:bg-rose-500/15 hover:text-rose-100 disabled:opacity-40"
                >
                  <Trash2 size={15} /> Clear
                </button>
              </div>
              {sortedEvents.length === 0 ? (
                <p className="py-5 text-sm text-slate-300">
                  Cards, notes, goals, and event times recorded here stay on this device until
                  cleared.
                </p>
              ) : (
                <ul className="divide-y divide-white/10">
                  {sortedEvents.map((event) => {
                    const label =
                      event.kind === 'yellow-card'
                        ? `Yellow card · ${event.playerName}`
                        : event.kind === 'red-card'
                          ? `Red card · ${event.playerName}`
                          : event.kind === 'goal'
                            ? `Goal · ${event.playerName}${event.penalty ? ' · Penalty' : ''}`
                            : event.kind === 'note'
                              ? event.note
                              : event.label;
                    return (
                      <li key={event.id} className="flex items-start gap-3 py-3">
                        <span
                          className={`mt-1 h-2.5 w-2.5 flex-shrink-0 ${event.kind === 'yellow-card' ? 'bg-amber-300' : event.kind === 'red-card' ? 'bg-rose-400' : event.kind === 'goal' ? 'bg-emerald-300' : 'bg-slate-500'}`}
                        />
                        <div className="min-w-0">
                          <p className="break-words text-sm font-semibold text-slate-200">
                            {label}
                          </p>
                          <p className="mt-1 text-xs text-slate-300">
                            {event.periodLabel} · {formatClock(event.elapsedSeconds)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </aside>
        </div>

        <footer className="flex items-center justify-between gap-3 border-t border-white/10 pt-4 text-xs text-slate-300">
          <span className="inline-flex items-center gap-2">
            <Timer size={14} /> Clock and referee log saved on this device
          </span>
          <span>{session.phase === 'finished' ? 'Full-time' : 'Match in progress'}</span>
        </footer>
      </main>
    </ThemeProvider>
  );
};

export default RefereeMode;

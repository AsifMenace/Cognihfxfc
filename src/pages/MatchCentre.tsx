import React, { useEffect, useState, useRef } from 'react';
import { toPng } from 'html-to-image';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { getAdminHeaders } from '../utils/auth';
import { Calendar, MapPin, Clock, ClipboardList } from 'lucide-react';
import CountdownTimer from '../components/CountdownTimer';
import { parseMatchDateTime } from '../components/dateUtils';
import Select, { MultiValue } from 'react-select';
import MatchVideoEmbed from '../components/MatchVideoEmbed';
import { SectionHeader } from '../components/SectionHeader';
import { SetPlayerOfTheMatch } from '../components/SetPlayerOfTheMatch';
import { PlayerOfTheMatch } from './PlayerOfTheMatch';
import ThemeProvider from '../components/ThemeProvider';
import { TeamBadge } from '../components/TeamBadge';
import { JerseyIcon } from '../components/JerseyIcon';
import { KIT_PALETTE } from '../constants/kitPalette';

const kitColorName = (hex?: string | null): string | undefined =>
  KIT_PALETTE.find((k) => k.hex.toLowerCase() === hex?.toLowerCase())?.name;
import Card from '../components/Card';
import Title from '../components/Title';
import { MatchStats } from '../components/MatchStats';
import { TeamPlayerSelect, TeamPlayerGroup } from '../components/TeamPlayerSelect';

type MatchCentreProps = {
  isAdmin: boolean;
};

interface Player {
  id: number;
  name: string;
  position: string;
  jerseyNumber: number;
  goals: number;
  assists: number;
  saves: number;
  defenses: number;
  appearances: number;
  photo?: string;
  bio?: string;
  team_id?: number | null;
  runner?: boolean;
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
  home_kit_color?: string | null;
  away_kit_color?: string | null;
  home_display_color?: string | null;
  away_display_color?: string | null;
  opponent_id?: number | null;
  opponent_name?: string | null;
  opponent_color?: string | null;
  opponent_logo?: string | null;
  cogni_id?: number | null;
  cogni_name?: string | null;
  cogni_color?: string | null;
  cogni_logo?: string | null;
  video_url?: string | null;
}

interface MatchStat {
  id: number;
  name: string;
  jerseyNumber: number;
  position: string;
  assists: number;
  saves: number;
  defenses: number;
}

function shareLineupText(match: Match): string {
  const kickoff = parseMatchDateTime(match);
  const dayStr = kickoff.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const timeStr = kickoff.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
  const fixture =
    match.home_team_name && match.away_team_name
      ? `${match.home_team_name} vs ${match.away_team_name}`
      : match.opponent_name || match.opponent || match.competition;
  return (
    `⚽ COGNI HFX FC\n` +
    `📅 ${dayStr}\n` +
    `⏰ ${timeStr}\n` +
    `📍 ${match.venue}${fixture ? ` · ${fixture}` : ''}\n\n` +
    `Let’s go ‼️🤘🏻`
  );
}

const MatchCentre: React.FC<MatchCentreProps> = ({ isAdmin }) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [match, setMatch] = useState<Match | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [lineups, setLineups] = useState<Player[]>([]);
  const [allPlayers, setAllPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState<number | ''>('');
  // Separate from selectedTeamId: the Add Goal form prefills this from the
  // chosen player, and must not disturb the add-players-to-lineup form.
  const [selectedGoalTeamId, setSelectedGoalTeamId] = useState<number | ''>('');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [loadingAdd, setLoadingAdd] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [matchStats, setMatchStats] = useState<MatchStat[]>([]);
  const [sharingLineup, setSharingLineup] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const lineupShareRef = useRef<HTMLDivElement>(null);

  type PlayerOption = {
    value: number;
    label: string;
  };

  const [selectedPlayers, setSelectedPlayers] = useState<MultiValue<PlayerOption>>([]);

  const API_BASE = '/.netlify/functions';

  // Fetch all players
  useEffect(() => {
    async function fetchPlayers() {
      try {
        const res = await fetch(`${API_BASE}/getPlayers`);
        if (!res.ok) throw new Error('Failed to fetch players');
        const data = await res.json();
        setAllPlayers(data);
      } catch (err) {
        console.error(err);
      }
    }
    fetchPlayers();
  }, [API_BASE]);

  // Fetch match and lineup
  useEffect(() => {
    async function fetchData() {
      try {
        const [matchRes, lineupRes] = await Promise.all([
          fetch(`/.netlify/functions/getMatch?id=${id}`),
          fetch(`${API_BASE}/getLineup?match_id=${id}`),
        ]);
        if (!matchRes.ok) throw new Error('Failed to fetch match details');
        if (!lineupRes.ok) throw new Error('Failed to fetch lineup');
        const matchData = await matchRes.json();
        const lineupData = await lineupRes.json();
        setMatch(matchData.match || null);
        setLineups(lineupData || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error');
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, [id, API_BASE]);

  type Scorer = {
    id: number;
    player_id: number;
    player_name: string;
    team_name: string;
    team_id: number;
  };

  const [scorers, setScorers] = useState<Scorer[]>([]);

  async function fetchScorers() {
    if (!match) return;
    try {
      const res = await fetch(`/.netlify/functions/getMatchGoals?matchId=${match.id}`);
      if (!res.ok) throw new Error('Failed to fetch goal scorers');
      const data: Scorer[] = await res.json();
      setScorers(data);
    } catch (e) {
      console.error('Failed to load scorers', e);
    }
  }

  async function fetchMatchStats() {
    if (!match?.id) return;
    try {
      const res = await fetch(`/.netlify/functions/getMatchStats?matchId=${match.id}`);
      if (!res.ok) throw new Error('Failed to fetch match stats');
      const data = await res.json();
      setMatchStats(data);
    } catch (e) {
      console.error('Match stats error:', e);
    }
  }

  useEffect(() => {
    if (match?.id) {
      fetchMatchStats(); // Load stats on mount
    }
  }, [match?.id]);

  useEffect(() => {
    fetchScorers();
  }, [match]);

  // ✅ All state
  const [selectedStatsPlayerId, setSelectedStatsPlayerId] = useState<string>('');
  const [assistsCount, setAssistsCount] = useState<string>('');
  const [savesCount, setSavesCount] = useState<string>('');
  const [defensesCount, setDefensesCount] = useState<string>('');
  const [loadingStats, setLoadingStats] = useState<boolean>(false);
  const [statsError, setStatsError] = useState<string>('');
  const [statsSuccess, setStatsSuccess] = useState<string>('');

  // ✅ Goalkeeper check
  const isGoalkeeper = (playerId: string): boolean => {
    const player = allPlayers.find((p: Player) => p.id === parseInt(playerId));
    return (
      !!player &&
      (player.position === 'Goalkeeper' ||
        player.position.toLowerCase().includes('keeper') ||
        player.position.toLowerCase().includes('goal'))
    );
  };

  // ✅ Fixed handler
  const handleAddMatchStats = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedStatsPlayerId || !match?.id) {
      setStatsError('Please select a player');
      return;
    }

    setLoadingStats(true);
    setStatsError('');
    setStatsSuccess('');

    try {
      const response = await fetch('/.netlify/functions/addPlayerMatchStats', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          playerId: parseInt(selectedStatsPlayerId),
          matchId: match.id,
          saves: parseInt(savesCount || '0'),
          assists: parseInt(assistsCount || '0'),
          defenses: parseInt(defensesCount || '0'),
        }),
      });

      if (response.ok) {
        setStatsSuccess('✅ Match stats added successfully!');
        setSelectedStatsPlayerId('');
        setAssistsCount('');
        setSavesCount('');
        setDefensesCount('');

        await fetchMatchStats();

        // Refresh players
        const playerRes = await fetch('/.netlify/functions/getPlayers');
        const updatedPlayers: Player[] = await playerRes.json();
        setAllPlayers(updatedPlayers);
      } else {
        const errorData = await response.json();
        setStatsError(errorData.error || 'Failed to add stats');
      }
    } catch (error) {
      setStatsError('Network error. Please try again.');
    } finally {
      setLoadingStats(false);
    }
  };

  // Remove player handler
  async function handleRemovePlayer(playerId: number) {
    if (!window.confirm('Are you sure you want to remove this player from the match?')) return;
    try {
      const res = await fetch('/.netlify/functions/removePlayerFromMatch', {
        method: 'DELETE',
        headers: getAdminHeaders(),
        body: JSON.stringify({ match_id: match?.id, player_id: playerId }),
      });
      if (res.ok) {
        const data = await res.json();
        setLineups(data.lineup);
        alert(data.message || 'Player removed successfully');
      } else {
        const data = await res.json();
        alert(`Failed to remove player: ${data.error || res.statusText}`);
      }
    } catch (error) {
      alert(`Failed to remove player: ${(error as Error).message}`);
    }
  }

  // Handle add player form submit
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedPlayers || selectedPlayers.length === 0) {
      alert('Please select at least one valid player.');
      return;
    }
    if (selectedTeamId === '') {
      alert('Please select a team.');
      return;
    }
    const alreadyAdded = selectedPlayers.some((p) => lineups.some((lp) => lp.id === p.value));
    if (alreadyAdded) {
      alert('One or more selected players are already added to the match.');
      return;
    }
    try {
      const playerIds = selectedPlayers.map((p) => p.value);
      const response = await fetch('/.netlify/functions/addPlayerToMatch', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          match_id: match?.id,
          team_id: selectedTeamId,
          player_ids: playerIds,
        }),
      });
      if (response.ok) {
        const lineupRes = await fetch(`${API_BASE}/getLineup?match_id=${match?.id}`);
        if (lineupRes.ok) {
          const lineupData = await lineupRes.json();
          setLineups(lineupData || []);
        }
        alert('Players successfully added to the match!');
        setSelectedPlayers([]);
        setSelectedTeamId('');
      } else {
        const errData = await response.json();
        alert(`Failed to add players: ${errData.error || 'Unknown error'}`);
      }
    } catch (err) {
      alert(`Error adding players: ${(err as Error).message}`);
    }
  };

  if (loading) {
    return (
      <ThemeProvider>
        <div className="flex items-center justify-center py-32">
          <div className="text-3xl font-bold text-yellow-400 animate-pulse">LOADING MATCH...</div>
        </div>
      </ThemeProvider>
    );
  }

  if (error) {
    return (
      <ThemeProvider>
        <div className="flex items-center justify-center py-32">
          <div className="text-red-400 text-center">ERROR: {error}</div>
        </div>
      </ThemeProvider>
    );
  }

  if (!match) {
    return (
      <ThemeProvider>
        <div className="flex items-center justify-center py-32">
          <div className="text-red-400">Match not found.</div>
        </div>
      </ThemeProvider>
    );
  }

  const kickoffDate = parseMatchDateTime(match);
  const playingTeamIds: number[] = [match?.home_team_id, match?.away_team_id].filter(
    (id): id is number => typeof id === 'number'
  );

  const teamMap: { [id: number]: { name: string; colorClass: string; logo?: string | null } } = {};
  playingTeamIds.forEach((teamId: number) => {
    let teamName = '';
    let teamColor = '';
    let teamLogo: string | null | undefined = null;
    if (teamId === match?.home_team_id) {
      teamName = match.home_team_name || '';
      teamColor = match.home_display_color || match.home_team_color || '';
      teamLogo = match.home_team_logo;
    } else if (teamId === match?.away_team_id) {
      teamName = match.away_team_name || '';
      teamColor = match.away_display_color || match.away_team_color || '';
      teamLogo = match.away_team_logo;
    }
    teamMap[teamId] = {
      name: teamName,
      colorClass: teamColor || 'white',
      logo: teamLogo,
    };
  });

  const groupedLineups: { [teamName: string]: Player[] } = {};
  Object.values(teamMap).forEach(({ name }) => {
    groupedLineups[name] = [];
  });
  lineups.forEach((player) => {
    const team = teamMap[player.team_id || 0];
    if (team) {
      groupedLineups[team.name].push(player);
    }
  });

  // Admin player pickers: list whoever actually played this match (the
  // match_players lineup, which carries a per-match team_id) grouped under
  // their team, then everyone else under "Other Players".
  const matchTeams = [
    {
      id: match?.home_team_id,
      name: match?.home_team_name,
      color: match?.home_display_color || match?.home_team_color || '#94a3b8',
    },
    {
      id: match?.away_team_id,
      name: match?.away_team_name,
      color: match?.away_display_color || match?.away_team_color || '#94a3b8',
    },
    { id: match?.cogni_id, name: match?.cogni_name, color: match?.cogni_color || '#94a3b8' },
    {
      id: match?.opponent_id,
      name: match?.opponent_name,
      color: match?.opponent_color || '#94a3b8',
    },
  ].filter(
    (t, i, arr): t is { id: number; name: string; color: string } =>
      typeof t.id === 'number' && !!t.name && arr.findIndex((o) => o.id === t.id) === i
  );

  const lineupGroups = matchTeams
    .map((team) => ({
      team,
      players: lineups.filter((p) => p.team_id === team.id),
    }))
    .filter((g) => g.players.length > 0);

  const playerTeamIds = new Map<number, number>();
  lineupGroups.forEach(({ team, players }) => {
    players.forEach((p) => playerTeamIds.set(p.id, team.id));
  });

  const groupedPlayerIds = new Set(lineupGroups.flatMap((g) => g.players.map((p) => p.id)));
  const otherPlayers = allPlayers.filter((p) => !groupedPlayerIds.has(p.id));
  const matchPlayerGroups: TeamPlayerGroup[] = lineupGroups.map(({ team, players }) => ({
    label: team.name,
    color: team.color,
    players,
  }));

  const homeScorers = scorers.filter((s) => s.team_name === match?.home_team_name);
  // Single pass so away/opponent goals stay in the order they were added,
  // matching the Games page.
  const awayScorers = scorers.filter(
    (s) => s.team_name === match?.away_team_name || s.team_name === match?.opponent_name
  );

  async function handleAddGoal(e: React.FormEvent) {
    e.preventDefault();
    if (!match || !selectedPlayerId || !selectedGoalTeamId) {
      setError('Please select a player and team.');
      return;
    }
    setLoadingAdd(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await fetch('/.netlify/functions/addMatchGoal', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({
          match_id: match.id,
          player_id: Number(selectedPlayerId),
          team_id: Number(selectedGoalTeamId),
        }),
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to add goal scorer');
      }
      const data = await res.json();
      if (data.result) {
        setMatch((m) => (m ? { ...m, result: data.result } : m));
      }
      setSuccess('Goal scorer added successfully!');
      await fetchScorers();
      setSelectedPlayerId('');
      setSelectedGoalTeamId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoadingAdd(false);
    }
  }

  async function handleRemoveGoal(goalId: number, playerId: number) {
    if (!window.confirm('Are you sure you want to remove this goal?')) return;
    try {
      const res = await fetch('/.netlify/functions/removeMatchGoal', {
        method: 'POST',
        headers: getAdminHeaders(),
        body: JSON.stringify({ goal_id: goalId, player_id: playerId }),
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to remove goal');
      }
      const data = await res.json();
      if (data.result) {
        setMatch((m) => (m ? { ...m, result: data.result } : m));
      }
      await fetchScorers();
    } catch (error) {
      alert(`Error removing goal: ${(error as Error).message}`);
    }
  }

  async function handleDeleteMatch() {
    if (!match) return;
    setDeleting(true);
    try {
      const res = await fetch('/.netlify/functions/deleteMatch', {
        method: 'DELETE',
        headers: { ...getAdminHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ matchId: match.id }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.error || 'Failed to delete match');
      navigate('/games');
    } catch (err) {
      alert(`Error: ${(err as Error).message}`);
      setDeleting(false);
      setShowDeleteConfirm(false);
    }
  }

  // Re-encode an already-fetched image blob into a small, clean JPEG data
  // URL via canvas. html-to-image composes the whole capture into one SVG
  // and rasterizes that as a single image — large, CMYK-encoded, or oddly
  // oriented source photos (very common for phone-camera uploads) can fail
  // to decode inside that pipeline with no catchable error, leaving a
  // player's photo silently blank. Downscaling and re-compressing through a
  // canvas here strips all of that and guarantees a small, standard-sRGB
  // image that's safe to embed, since these are only ever displayed at
  // ~40px.
  //
  // preserveAlpha re-encodes as PNG instead. JPEG has no alpha channel, and
  // the spec has the browser composite transparency onto solid BLACK when
  // encoding to it — so a transparent-background club crest came out as a
  // black box (and a dark crest became invisible against it). Player photos
  // are opaque rectangles, so they keep the smaller JPEG encoding.
  const recompressImage = async (blob: Blob, preserveAlpha = false): Promise<string> => {
    const bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    try {
      const maxDim = 200;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');
      ctx.drawImage(bitmap, 0, 0, width, height);
      return preserveAlpha ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.85);
    } finally {
      bitmap.close();
    }
  };

  // Fetch a single image URL ourselves and convert it to a small, clean
  // data: URL. Doing this explicitly (rather than letting html-to-image
  // fetch it internally) means we know exactly which photos succeeded/failed
  // instead of guessing why the export silently came out incomplete.
  const fetchAsDataUrl = async (url: string, preserveAlpha = false): Promise<string | null> => {
    try {
      const res = await fetch(url, { mode: 'cors', cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      try {
        return await recompressImage(blob, preserveAlpha);
      } catch (recompressErr) {
        console.warn('Recompression failed, using original image data:', url, recompressErr);
        return await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onerror = () => reject(reader.error);
          reader.onloadend = () => resolve(reader.result as string);
          reader.readAsDataURL(blob);
        });
      }
    } catch (err) {
      console.error('Failed to inline photo for share:', url, err);
      return null;
    }
  };

  // Swap every <img> in the capture area to a locally-fetched data: URL
  // before handing the DOM to html-to-image, so the library never has to do
  // its own network fetch at capture time. Returns a restore function and a
  // count of photos that failed to inline.
  const inlinePhotosForCapture = async (container: HTMLElement) => {
    const imgs = Array.from(container.querySelectorAll('img'));
    const originalSrcs = imgs.map((img) => img.getAttribute('src') || '');
    let failedCount = 0;
    let playerPhotoTotal = 0;
    const failedLogoTeams: string[] = [];

    await Promise.all(
      imgs.map(async (img, i) => {
        const src = originalSrcs[i];
        // Crests saved straight from football-data.org's CDN send no CORS
        // headers, so inlining them can never succeed; AddTeam re-hosts new
        // ones on Cloudinary, which does. Either way they stay out of the
        // "couldn't be loaded" count below, which is worded for player
        // photos — a crest that can't be inlined is reported separately.
        const isTeamLogo = img.dataset.teamLogo === 'true';
        if (!isTeamLogo) playerPhotoTotal++;
        if (!src || src.startsWith('data:')) return;
        const dataUrl = await fetchAsDataUrl(src, isTeamLogo);
        if (dataUrl) {
          img.src = dataUrl;
        } else if (isTeamLogo) {
          const team = img.getAttribute('alt');
          if (team && !failedLogoTeams.includes(team)) failedLogoTeams.push(team);
        } else {
          failedCount++;
        }
      })
    );

    const restore = () => {
      imgs.forEach((img, i) => {
        img.setAttribute('src', originalSrcs[i]);
      });
    };

    return { restore, failedCount, total: playerPhotoTotal, failedLogoTeams };
  };

  const downloadLineupImage = (dataUrl: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `lineup-${match?.id}.png`;
    a.click();
  };

  const handleShareLineup = async () => {
    const el = lineupShareRef.current;
    if (!el) return;
    setSharingLineup(true);
    setShareError(null);
    let dataUrl: string;
    try {
      const { restore, failedCount, total, failedLogoTeams } = await inlinePhotosForCapture(el);
      try {
        dataUrl = await toPng(el, {
          backgroundColor: '#0f172a',
          pixelRatio: 2,
          cacheBust: true,
          // Defensive fallback: if a photo failed our own inlining above
          // (still a live cross-origin URL at this point), html-to-image
          // will try to embed it itself. Without a placeholder, that retry
          // failing throws and aborts the *entire* export — not just that
          // one photo — so this must stay set even though most photos never
          // reach this path.
          imagePlaceholder:
            'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI0MCIgaGVpZ2h0PSI0MCI+PHJlY3Qgd2lkdGg9IjQwIiBoZWlnaHQ9IjQwIiBmaWxsPSIjMzc0MTUxIi8+PC9zdmc+',
          filter: (node) => {
            const n = node as HTMLElement;
            if (n.dataset?.noCapture === 'true') return false;
            return true;
          },
        });
      } finally {
        restore();
      }
      const notes: string[] = [];
      if (failedCount > 0) {
        console.warn(`${failedCount}/${total} player photo(s) failed to load for the shared image`);
        notes.push(
          `${failedCount} of ${total} player photo${total === 1 ? '' : 's'} couldn't be loaded`
        );
      }
      if (failedLogoTeams.length > 0) {
        // Almost always a crest still served from a host without CORS headers.
        // Re-saving that team's logo on the Add Team page re-hosts it on
        // Cloudinary, which can be read back into the exported image.
        console.warn('Team crest(s) failed to load for the shared image:', failedLogoTeams);
        notes.push(
          `the badge for ${failedLogoTeams.join(' and ')} couldn't be loaded (re-save that team's logo on the Add Team page to fix it)`
        );
      }
      if (notes.length > 0) {
        setShareError(`Heads up: ${notes.join('; ')}. They may be missing from the image.`);
      }
    } catch (err) {
      console.error('Failed to generate lineup image', err);
      setShareError('Could not generate the lineup image. Please try again.');
      setSharingLineup(false);
      return;
    }

    // The image itself is fully generated at this point — clear the
    // "Preparing..." state now rather than leaving it stuck for the whole
    // native share-sheet interaction, which can stay open for a while and
    // has nothing left to do with our own loading state.
    setSharingLineup(false);

    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      const file = new File([blob], `lineup-${match?.id}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          files: [file],
          text: match ? shareLineupText(match) : undefined,
        });
      } else {
        downloadLineupImage(dataUrl);
      }
    } catch (err) {
      // The Web Share API can reject if the user's "activation" from the tap
      // expired while the image was being generated (common on mobile
      // browsers for slower networks) — fall back to a direct download
      // instead of leaving the user with nothing. A user-cancelled share
      // sheet (AbortError) is not a failure and needs no fallback.
      if (err instanceof Error && err.name === 'AbortError') {
        // user cancelled the native share sheet — do nothing
      } else {
        console.error('Share failed, falling back to download', err);
        try {
          downloadLineupImage(dataUrl);
        } catch (downloadErr) {
          console.error('Fallback download also failed', downloadErr);
          setShareError('Could not share or download the image. Please try again.');
        }
      }
    }
  };

  const renderTeamLineup = (
    teamId: number,
    teamName: string,
    colorClass: string,
    teamPlayers: Player[],
    isKitTeam: boolean = false,
    logoUrl?: string | null
  ) => (
    <div
      key={teamId}
      style={
        isKitTeam
          ? {
              backgroundColor: `${colorClass}22`,
              border: `2px solid ${colorClass}`,
              boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.15), 0 0 0 1px rgba(255,255,255,0.08)',
              borderRadius: '0.75rem',
              padding: '0.5rem',
            }
          : undefined
      }
    >
      <h3 className="flex items-center gap-2 text-xs sm:text-sm md:text-lg font-black mb-1 px-2 text-white">
        <TeamBadge color={colorClass} name={teamName} size={24} logoUrl={logoUrl} />
        {isKitTeam && <JerseyIcon color={colorClass} size={20} />}
        {teamName.toUpperCase()}
      </h3>

      {isKitTeam && kitColorName(colorClass) && (
        <div className="flex items-center gap-1.5 px-2 mb-2">
          <span
            className="w-3 h-3 rounded-full inline-block flex-shrink-0"
            style={{ backgroundColor: colorClass, border: '1px solid rgba(255,255,255,0.5)' }}
          />
          <span className="text-[10px] sm:text-xs font-bold text-gray-200 uppercase tracking-wide">
            Wear {kitColorName(colorClass)}
          </span>
        </div>
      )}

      {teamPlayers.length === 0 ? (
        <p className="text-gray-500 text-center text-xs sm:text-sm">No players assigned.</p>
      ) : (
        <div className="space-y-0.5 sm:space-y-1">
          {teamPlayers.map((player) => (
            <Link
              key={player.id}
              to={`/player/${player.id}`}
              className="flex items-center gap-2 sm:gap-2 backdrop-blur-sm rounded-lg p-1.5 sm:p-2 text-left border-l-4 transition-all group relative hover:brightness-110"
              style={{
                backgroundColor: `${colorClass}33`,
                borderLeftColor: colorClass,
                boxShadow: `inset 0 0 0 1px rgba(255,255,255,0.08), 0 0 0 1px ${colorClass}55`,
              }}
            >
              <img
                src={player.photo}
                alt={player.name}
                crossOrigin="anonymous"
                className="w-6 h-6 sm:w-8 sm:h-8 md:w-10 md:h-10 rounded-full object-cover object-top flex-shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="font-bold text-white text-xs sm:text-xs md:text-sm flex items-center gap-1 min-w-0">
                  <span className="truncate">{player.name}</span>
                  {player.runner && <span className="text-xs flex-shrink-0">🏃</span>}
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
              {isAdmin && (
                <button
                  data-no-capture="true"
                  onClick={(e) => {
                    e.preventDefault();
                    handleRemovePlayer(player.id);
                  }}
                  className="text-red-400 hover:text-red-300 bg-slate-800 rounded-full w-5 h-5 sm:w-6 sm:h-6 flex items-center justify-center flex-shrink-0 text-xs"
                  title="Remove"
                >
                  X
                </button>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );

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

  return (
    <ThemeProvider>
      <div className="max-w-4xl mx-auto space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Title>MATCH CENTRE</Title>
          {isAdmin && match && (
            <Link
              to={`/match/${match.id}/referee`}
              className="inline-flex min-h-11 items-center gap-2 border border-emerald-400/50 px-4 text-sm font-bold text-emerald-300 transition-colors hover:bg-emerald-400/10"
            >
              <ClipboardList size={17} /> Referee mode
            </Link>
          )}
        </div>
        {/* Match Header */}
        <Card className="border-yellow-500/30 overflow-hidden">
          <div className="p-6 md:p-8">
            {/* Competition + status row */}
            <div className="flex items-center justify-center gap-3 mb-6">
              {match.competition && (
                <span className="px-3 py-1 bg-blue-600/20 text-blue-300 rounded-full text-xs font-bold border border-blue-500/30">
                  {match.competition}
                </span>
              )}
              {match.result ? (
                <span className="px-3 py-1 bg-slate-700 text-gray-300 rounded-full text-xs font-bold tracking-widest border border-slate-600">
                  FULL TIME
                </span>
              ) : (
                <span className="px-3 py-1 bg-red-600/20 text-red-400 rounded-full text-xs font-bold border border-red-500/30 animate-pulse">
                  UPCOMING
                </span>
              )}
              {!match.home_team_name && (
                <span
                  className={`px-3 py-1 rounded-full text-xs font-bold ${match.isHome ? 'bg-green-600/20 text-green-400 border border-green-500/30' : 'bg-orange-600/20 text-orange-400 border border-orange-500/30'}`}
                >
                  {match.isHome ? 'HOME' : 'AWAY'}
                </span>
              )}
            </div>

            {/* Scoreboard */}
            {(() => {
              const scores = match.result ? match.result.split('-').map(Number) : null;
              const homeScore = scores?.[0] ?? null;
              const awayScore = scores?.[1] ?? null;
              const isDraw = homeScore !== null && homeScore === awayScore;
              const homeWon = homeScore !== null && awayScore !== null && homeScore > awayScore;
              const awayWon = homeScore !== null && awayScore !== null && awayScore > homeScore;

              const homeTeamName = match.home_team_name || match.cogni_name || '';
              const awayTeamName = match.away_team_name || match.opponent_name || '';
              const homeColor = match.home_team_color || match.cogni_color || '#e5e7eb';
              const awayColor = match.away_team_color || match.opponent_color || '#e5e7eb';
              const homeLogo = match.home_team_logo || match.cogni_logo;
              const awayLogo = match.away_team_logo || match.opponent_logo;

              const homeScoreColor = isDraw
                ? 'text-yellow-400'
                : homeWon
                  ? 'text-green-400'
                  : 'text-red-400';
              const awayScoreColor = isDraw
                ? 'text-yellow-400'
                : awayWon
                  ? 'text-green-400'
                  : 'text-red-400';

              return (
                <div>
                  <div className="flex items-center justify-between gap-1 sm:gap-4 md:gap-6">
                    {/* Home team */}
                    <div className="flex-1 flex flex-col items-center gap-1 text-center min-w-0">
                      <TeamBadge
                        color={homeColor}
                        name={homeTeamName}
                        size={40}
                        logoUrl={homeLogo}
                      />
                      <span className="font-black text-xs sm:text-sm md:text-lg text-white leading-tight truncate w-full px-1">
                        {homeTeamName.toUpperCase()}
                      </span>
                    </div>

                    {/* Score / VS */}
                    <div className="flex items-center gap-1 sm:gap-2 md:gap-4 flex-shrink-0">
                      {homeScore !== null ? (
                        <>
                          <span
                            className={`text-4xl sm:text-5xl md:text-7xl font-black tabular-nums ${homeScoreColor}`}
                          >
                            {homeScore}
                          </span>
                          <span className="text-2xl sm:text-3xl md:text-5xl font-black text-slate-600">
                            —
                          </span>
                          <span
                            className={`text-4xl sm:text-5xl md:text-7xl font-black tabular-nums ${awayScoreColor}`}
                          >
                            {awayScore}
                          </span>
                        </>
                      ) : (
                        <span className="text-2xl sm:text-3xl md:text-4xl font-black text-slate-500">
                          VS
                        </span>
                      )}
                    </div>

                    {/* Away team */}
                    <div className="flex-1 flex flex-col items-center gap-1 text-center min-w-0">
                      <TeamBadge
                        color={awayColor}
                        name={awayTeamName}
                        size={40}
                        logoUrl={awayLogo}
                      />
                      <span className="font-black text-xs sm:text-sm md:text-lg text-white leading-tight truncate w-full px-1">
                        {awayTeamName.toUpperCase()}
                      </span>
                    </div>
                  </div>

                  {/* Countdown below the scoreboard row so it never squeezes team names */}
                  {homeScore === null && (
                    <div className="mt-4 flex justify-center">
                      <CountdownTimer kickOff={kickoffDate} />
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Info row */}
            <div className="flex flex-wrap justify-center gap-3 text-sm text-gray-400 mt-6 pt-6 border-t border-slate-700/50">
              <span className="flex items-center gap-1">
                <Calendar size={14} className="text-yellow-400" />
                {kickoffDate.toLocaleDateString('en-US', {
                  weekday: 'long',
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
              <span className="flex items-center gap-1">
                <Clock size={14} className="text-yellow-400" />
                {match.time}
              </span>
              <span className="flex items-center gap-1">
                <MapPin size={14} className="text-yellow-400" />
                {match.venue}
              </span>
            </div>

            {isAdmin && (
              <div className="mt-4 text-center">
                <Link
                  to={`/match/edit/${match.id}`}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-500 text-white font-bold rounded-full hover:scale-105 transition-all shadow-lg"
                >
                  EDIT MATCH
                </Link>
              </div>
            )}
          </div>
        </Card>

        {/* Goal Scorers */}
        <Card className="border-yellow-500/30 overflow-hidden shadow-2xl hover:shadow-yellow-500/25 transition-all duration-500">
          {/* Header */}
          <div className="text-center mb-8 pb-6 border-b border-yellow-500/20">
            <div className="flex items-center justify-center gap-3 mb-4">
              <span className="text-5xl sm:text-6xl lg:text-7xl drop-shadow-2xl">⚽</span>
              <h3 className="text-4xl sm:text-5xl lg:text-6xl font-black bg-gradient-to-r from-yellow-400 via-orange-400 to-yellow-500 bg-clip-text text-transparent tracking-tight">
                GOAL SCORERS
              </h3>
            </div>

            <div className="flex justify-center gap-4">
              <div className="px-4 py-2 bg-blue-500/20 border border-blue-500/30 rounded-full text-blue-300 font-bold text-sm sm:text-base">
                {homeScorers.length} Goal{homeScorers.length !== 1 ? 's' : ''}
              </div>
              <div className="px-4 py-2 bg-purple-500/20 border border-purple-500/30 rounded-full text-purple-300 font-bold text-sm sm:text-base">
                {awayScorers.length} Goal
                {awayScorers.length !== 1 ? 's' : ''}
              </div>
            </div>
          </div>

          {/* ✅ TRUE SIDE-BY-SIDE GRID - Works on ALL screens */}
          <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:gap-12 h-fit">
            {/* LEFT: HOME/COGNI TEAM */}
            <div className="group">
              <div className="flex items-center gap-3 mb-4 sm:mb-6 pb-4 border-b border-gray-700/50 group-hover:border-blue-500/50 transition-all duration-300">
                <TeamBadge
                  color={match?.home_team_color || match?.cogni_color}
                  name={match?.home_team_name || match?.cogni_name || ''}
                  size={36}
                  logoUrl={match?.home_team_logo || match?.cogni_logo}
                />
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm sm:text-xl lg:text-2xl font-black text-white tracking-tight leading-tight truncate">
                    {match?.home_team_name || match?.cogni_name}
                  </h4>
                  <p className="text-blue-400 font-bold text-xs sm:text-base lg:text-lg mt-1">
                    {homeScorers.length} Goal
                    {homeScorers.length !== 1 ? 's' : ''}
                  </p>
                </div>
              </div>

              {homeScorers.length > 0 ? (
                <div className="space-y-2 sm:space-y-3 pr-2">
                  {homeScorers.map((s) => (
                    <div
                      key={s.id}
                      className="group/scorer flex items-center gap-3 p-3 sm:p-4 bg-gray-800/50 hover:bg-gradient-to-r hover:from-blue-500/10 hover:to-blue-600/10 rounded-xl border border-gray-700/50 hover:border-blue-400/50 transition-all duration-300 hover:-translate-x-1"
                    >
                      <span className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900">
                        ⚽
                      </span>

                      <div className="flex-1 min-w-0">
                        <p className="font-black text-white text-sm sm:text-lg lg:text-xl group-hover/scorer:text-blue-300 leading-tight">
                          {s.player_name}
                        </p>
                      </div>
                      {isAdmin && (
                        <button
                          onClick={() => handleRemoveGoal(s.id, s.player_id)}
                          className="text-red-400 hover:text-red-300 text-xs w-5 h-5"
                        >
                          X
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="h-24 sm:h-32 flex items-center justify-center p-4">
                  <p className="text-gray-500 text-sm sm:text-lg font-medium italic text-center">
                    No goals
                  </p>
                </div>
              )}
            </div>

            {/* RIGHT: AWAY/OPPONENT TEAM */}
            <div className="group">
              <div className="flex items-center gap-3 mb-4 sm:mb-6 pb-4 border-b border-gray-700/50 group-hover:border-purple-500/50 transition-all duration-300 justify-end">
                <div className="min-w-0 flex-1 text-right">
                  <h4 className="text-sm sm:text-xl lg:text-2xl font-black text-white tracking-tight leading-tight truncate">
                    {match?.away_team_name || match?.opponent_name}
                  </h4>
                  <p className="text-purple-400 font-bold text-xs sm:text-base lg:text-lg mt-1">
                    {awayScorers.length} Goal
                    {awayScorers.length !== 1 ? 's' : ''}
                  </p>
                </div>
                <TeamBadge
                  color={match?.away_team_color || match?.opponent_color}
                  name={match?.away_team_name || match?.opponent_name || ''}
                  size={36}
                  logoUrl={match?.away_team_logo || match?.opponent_logo}
                />
              </div>

              {awayScorers.length > 0 ? (
                <div className="space-y-2 sm:space-y-3 pl-2">
                  {awayScorers.map((s) => (
                    <div
                      key={s.id}
                      className="group/scorer flex items-center gap-3 p-3 sm:p-4 bg-gray-800/50 hover:bg-gradient-to-r hover:from-purple-500/10 hover:to-purple-600/10 rounded-xl border border-gray-700/50 hover:border-purple-400/50 transition-all duration-300 hover:translate-x-1 justify-end"
                    >
                      <div className="flex-1 min-w-0 text-right">
                        <p className="font-black text-white text-sm sm:text-lg lg:text-xl group-hover/scorer:text-purple-300 leading-tight">
                          {s.player_name}
                        </p>
                      </div>
                      <span className="text-xl sm:text-2xl lg:text-3xl font-bold text-slate-900">
                        ⚽
                      </span>
                      {isAdmin && (
                        <button
                          onClick={() => handleRemoveGoal(s.id, s.player_id)}
                          className="text-red-400 hover:text-red-300 text-xs w-5 h-5"
                        >
                          X
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="h-24 sm:h-32 flex items-center justify-center p-4">
                  <p className="text-gray-500 text-sm sm:text-lg font-medium italic text-center">
                    No goals
                  </p>
                </div>
              )}
            </div>
          </div>
        </Card>

        <MatchStats stats={matchStats} matchId={match.id} />

        {/* Player of the Match */}
        <div className="flex justify-center">
          <PlayerOfTheMatch matchId={match.id} />
        </div>

        {/* Video */}
        {match.video_url && (
          <Card className="border-yellow-500/30">
            <SectionHeader title="MATCH HIGHLIGHTS" />
            <div className="p-4">
              <MatchVideoEmbed videoUrl={match.video_url} />
            </div>
          </Card>
        )}

        {/* Admin: Add Goal */}
        {isAdmin && (
          <Card className="border-blue-500/30">
            <h2 className="text-xl font-black text-yellow-400 mb-4 text-center">ADD GOAL SCORER</h2>
            <form onSubmit={handleAddGoal} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-gray-300 mb-1">PLAYER</label>
                  <TeamPlayerSelect
                    inputId="match-centre-goal-scorer"
                    ariaLabel="Goal scorer"
                    groups={matchPlayerGroups}
                    otherPlayers={otherPlayers}
                    otherPlayersColor={match?.cogni_color || '#94a3b8'}
                    value={selectedPlayerId}
                    onChange={(playerId) => {
                      setSelectedPlayerId(playerId);
                      // Prefill the team from the lineup, still editable below.
                      // Unknown player (not in the lineup) clears it rather than
                      // leaving a previous pick that would credit the wrong team.
                      setSelectedGoalTeamId(playerTeamIds.get(Number(playerId)) ?? '');
                    }}
                    clearable={false}
                    accentColor="#eab308"
                    placeholder="Search or choose a scorer..."
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-300 mb-1">TEAM</label>
                  {/* In Add Goal form */}
                  <select
                    value={selectedGoalTeamId}
                    onChange={(e) =>
                      setSelectedGoalTeamId(e.target.value === '' ? '' : Number(e.target.value))
                    }
                    className="w-full px-4 py-2 bg-slate-700 text-white rounded-lg border border-slate-600 focus:border-yellow-500 focus:outline-none"
                    required
                  >
                    <option value="" disabled>
                      Select team
                    </option>
                    {match?.home_team_id && (
                      <option value={match.home_team_id}>{match.home_team_name}</option>
                    )}
                    {match?.away_team_id && (
                      <option value={match.away_team_id}>{match.away_team_name}</option>
                    )}
                    {match?.cogni_id && <option value={match.cogni_id}>{match.cogni_name}</option>}
                    {match?.opponent_id && (
                      <option value={match.opponent_id}>{match.opponent_name}</option>
                    )}
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={loadingAdd}
                className="w-full py-3 bg-gradient-to-r from-blue-600 to-blue-500 text-white font-bold rounded-lg hover:scale-105 transition-all disabled:opacity-50"
              >
                {loadingAdd ? 'ADDING...' : 'ADD GOAL'}
              </button>
              {error && <p className="text-red-400 text-center">{error}</p>}
              {success && <p className="text-green-400 text-center">{success}</p>}
            </form>
          </Card>
        )}

        {isAdmin && match && allPlayers.length > 0 && (
          <Card className="border-green-500/30">
            <h2 className="text-xl font-black text-yellow-400 mb-4 text-center">ADD MATCH STATS</h2>
            <form onSubmit={handleAddMatchStats} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                {/* Player - DIFFERENT STATE */}
                <div>
                  <label className="block text-sm font-bold text-gray-300 mb-1">PLAYER</label>
                  <TeamPlayerSelect
                    inputId="match-centre-stats-player"
                    ariaLabel="Player for match stats"
                    groups={matchPlayerGroups}
                    otherPlayers={otherPlayers}
                    otherPlayersColor={match?.cogni_color || '#94a3b8'}
                    value={selectedStatsPlayerId}
                    onChange={(playerId) => {
                      setSelectedStatsPlayerId(playerId);

                      // 🆕 AUTO-FILL using YOUR data structure
                      if (playerId && matchStats.length > 0) {
                        const existingStat = matchStats.find(
                          (stat) => stat.id === parseInt(playerId)
                        );
                        if (existingStat) {
                          setAssistsCount(existingStat.assists.toString());
                          setSavesCount(existingStat.saves.toString());
                          setDefensesCount(existingStat.defenses.toString());
                        } else {
                          setAssistsCount('0');
                          setSavesCount('0');
                          setDefensesCount('0');
                        }
                      } else {
                        setAssistsCount('0');
                        setSavesCount('0');
                        setDefensesCount('0');
                      }
                    }}
                    clearable={false}
                    accentColor="#eab308"
                    placeholder="Search or choose a player..."
                  />
                </div>

                {/* Assists */}
                <div>
                  <label className="block text-sm font-bold text-gray-300 mb-1">ASSISTS</label>
                  <div className="flex items-stretch gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setAssistsCount((c) => String(Math.max(0, (parseInt(c || '0') || 0) - 1)))
                      }
                      className="px-4 bg-slate-600 hover:bg-slate-500 text-white font-black text-lg rounded-lg transition-colors select-none"
                      aria-label="Decrease assists"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min="0"
                      value={assistsCount}
                      onChange={(e) => setAssistsCount(e.target.value)}
                      placeholder="0"
                      className="w-full px-4 py-2 bg-slate-700 text-white text-center rounded-lg border border-slate-600 focus:border-yellow-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setAssistsCount((c) => String((parseInt(c || '0') || 0) + 1))}
                      className="px-4 bg-slate-600 hover:bg-slate-500 text-white font-black text-lg rounded-lg transition-colors select-none"
                      aria-label="Increase assists"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Saves */}
                <div>
                  <label className="block text-sm font-bold text-gray-300 mb-1">SAVES</label>
                  {(() => {
                    const savesDisabled =
                      !selectedStatsPlayerId || !isGoalkeeper(selectedStatsPlayerId);
                    return (
                      <div className="flex items-stretch gap-2">
                        <button
                          type="button"
                          disabled={savesDisabled}
                          onClick={() =>
                            setSavesCount((c) => String(Math.max(0, (parseInt(c || '0') || 0) - 1)))
                          }
                          className="px-4 bg-slate-600 hover:bg-slate-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black text-lg rounded-lg transition-colors select-none"
                          aria-label="Decrease saves"
                        >
                          −
                        </button>
                        <input
                          type="number"
                          min="0"
                          value={savesCount}
                          onChange={(e) => setSavesCount(e.target.value)}
                          placeholder="0"
                          disabled={savesDisabled}
                          className={`w-full px-4 py-2 text-center rounded-lg border focus:border-yellow-500 focus:outline-none transition-all ${
                            savesDisabled
                              ? 'bg-slate-800 text-gray-500 border-slate-600 cursor-not-allowed'
                              : 'bg-slate-700 text-white border-slate-600'
                          }`}
                        />
                        <button
                          type="button"
                          disabled={savesDisabled}
                          onClick={() =>
                            setSavesCount((c) => String((parseInt(c || '0') || 0) + 1))
                          }
                          className="px-4 bg-slate-600 hover:bg-slate-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-black text-lg rounded-lg transition-colors select-none"
                          aria-label="Increase saves"
                        >
                          +
                        </button>
                      </div>
                    );
                  })()}
                  {selectedStatsPlayerId && !isGoalkeeper(selectedStatsPlayerId) && (
                    <p className="text-xs text-gray-500 mt-1">Saves only for goalkeepers</p>
                  )}
                </div>

                {/* Defenses */}
                <div>
                  <label className="block text-sm font-bold text-gray-300 mb-1">DEFENSES</label>
                  <div className="flex items-stretch gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setDefensesCount((c) => String(Math.max(0, (parseInt(c || '0') || 0) - 1)))
                      }
                      className="px-4 bg-slate-600 hover:bg-slate-500 text-white font-black text-lg rounded-lg transition-colors select-none"
                      aria-label="Decrease defenses"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min="0"
                      value={defensesCount}
                      onChange={(e) => setDefensesCount(e.target.value)}
                      placeholder="0"
                      className="w-full px-4 py-2 bg-slate-700 text-white text-center rounded-lg border border-slate-600 focus:border-yellow-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setDefensesCount((c) => String((parseInt(c || '0') || 0) + 1))}
                      className="px-4 bg-slate-600 hover:bg-slate-500 text-white font-black text-lg rounded-lg transition-colors select-none"
                      aria-label="Increase defenses"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={loadingStats}
                className="w-full py-3 bg-gradient-to-r from-green-500 to-green-400 text-black font-bold rounded-lg hover:scale-105 transition-all disabled:opacity-50 shadow-lg"
              >
                {loadingStats ? 'ADDING STATS...' : 'ADD MATCH STATS'}
              </button>

              {statsError && <p className="text-red-400 text-center">{statsError}</p>}
              {statsSuccess && <p className="text-green-400 text-center">{statsSuccess}</p>}
            </form>
          </Card>
        )}

        {/* Admin: Update Result */}
        {isAdmin && (
          <Card className="border-green-500/30">
            <h2 className="text-xl font-black text-yellow-400 mb-4 text-center">UPDATE RESULT</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                const resultValue = formData.get('result');
                if (typeof resultValue !== 'string') return;
                const resp = await fetch(`${API_BASE}/updateMatchResult`, {
                  method: 'POST',
                  headers: getAdminHeaders(),
                  body: JSON.stringify({ id: match.id, result: resultValue }),
                });
                if (resp.ok) {
                  setMatch({ ...match, result: resultValue });
                  setSuccessMessage('Result updated!');
                  setTimeout(() => setSuccessMessage(null), 3000);
                }
              }}
              className="flex flex-col items-center gap-4"
            >
              <input
                name="result"
                key={match.result || ''}
                defaultValue={match.result || ''}
                placeholder="e.g. 2-1"
                className="w-full max-w-xs px-4 py-2 bg-slate-700 text-white rounded-lg border border-slate-600 text-center text-xl font-bold focus:border-green-500 focus:outline-none"
              />
              <button
                type="submit"
                className="px-8 py-3 bg-gradient-to-r from-green-600 to-green-500 text-white font-bold rounded-full hover:scale-105 transition-all"
              >
                SAVE RESULT
              </button>
              {successMessage && (
                <p className="text-green-400 font-bold animate-pulse">{successMessage}</p>
              )}
            </form>
          </Card>
        )}

        {isAdmin && (
          <Card className="border-green-500/30">
            <h2 className="text-xl font-black text-yellow-400 mb-4 text-center">
              PLAYER OF THE MATCH
            </h2>
            <SetPlayerOfTheMatch matchId={match.id} isAdmin={isAdmin} />
          </Card>
        )}

        {/* Lineups */}
        <Card className="border-yellow-500/30">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-black text-yellow-400">LINEUPS</h2>
            {lineups.length > 0 && (
              <button
                onClick={handleShareLineup}
                disabled={sharingLineup}
                className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white font-bold rounded-xl transition-colors text-sm"
              >
                {sharingLineup ? (
                  <>
                    <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                    Preparing...
                  </>
                ) : (
                  '↗ Share'
                )}
              </button>
            )}
          </div>
          {shareError && (
            <p className="text-red-400 text-xs text-center -mt-4 mb-4">{shareError}</p>
          )}

          {/* Capture wrapper — ref lives here, Share button is outside */}
          <div ref={lineupShareRef} className="bg-slate-900 rounded-xl p-3">
            {/* Match header shown in the shared image */}
            <div className="text-center mb-4 pb-3 border-b border-slate-700">
              <div className="text-yellow-400 font-black text-sm mb-1">⚽ LINEUPS</div>
              <div className="text-white font-bold text-xs">
                {match.home_team_name || match.cogni_name} vs{' '}
                {match.away_team_name || match.opponent_name}
                {match.result && (
                  <span className="text-gray-400 font-normal ml-2">({match.result})</span>
                )}
              </div>
              <div className="text-gray-300 text-xs mt-1">
                {kickoffDate.toLocaleDateString(undefined, {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </div>
              <div className="text-gray-300 text-xs mt-1">
                {kickoffDate.toLocaleTimeString(undefined, {
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                at {match.venue}
              </div>
            </div>

            {/* INTERNAL TEAMS: home & away - side by side */}
            {playingTeamIds.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-2 md:gap-8 mb-8">
                {playingTeamIds.map((teamId) => {
                  const { name: teamName, colorClass, logo } = teamMap[teamId];
                  const teamPlayers = sortPlayersByPosition(groupedLineups[teamName] || []);
                  return renderTeamLineup(teamId, teamName, colorClass, teamPlayers, true, logo);
                })}
              </div>
            )}

            {/* EXTERNAL TEAMS: cogni & opponent - stacked below */}
            {(match?.cogni_id ||
              (match?.opponent_id && !playingTeamIds.includes(match.opponent_id!))) && (
              <div className="space-y-6 border-t border-slate-600 pt-6">
                {match?.cogni_id &&
                  match?.cogni_name &&
                  !playingTeamIds.includes(match.cogni_id) && (
                    <>
                      {(() => {
                        const cogniPlayers = sortPlayersByPosition(
                          lineups.filter((p) => p.team_id === match.cogni_id)
                        );
                        return renderTeamLineup(
                          match.cogni_id!,
                          match.cogni_name!,
                          match.cogni_color || '#e5e7eb',
                          cogniPlayers,
                          false,
                          match.cogni_logo
                        );
                      })()}
                    </>
                  )}

                {match?.opponent_id &&
                  match?.opponent_name &&
                  !playingTeamIds.includes(match.opponent_id) && (
                    <>
                      {(() => {
                        const opponentPlayers = sortPlayersByPosition(
                          lineups.filter((p) => p.team_id === match.opponent_id)
                        );
                        return renderTeamLineup(
                          match.opponent_id!,
                          match.opponent_name!,
                          match.opponent_color || '#e5e7eb',
                          opponentPlayers,
                          false,
                          match.opponent_logo
                        );
                      })()}
                    </>
                  )}
              </div>
            )}
          </div>
        </Card>

        {/* Admin: Add Players */}
        {isAdmin && (
          <Card className="border-purple-500/30">
            <h2 className="text-xl font-black text-yellow-400 mb-4 text-center">
              ADD PLAYERS TO MATCH
            </h2>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* === PLAYERS SELECT === */}
                <div>
                  <label className="block text-sm font-bold text-gray-300 mb-1">PLAYERS</label>

                  {/* React Select - Always Open Input */}
                  <Select<PlayerOption, true>
                    options={allPlayers.map((p) => ({
                      value: p.id,
                      label: `${p.name} (${p.position})`,
                    }))}
                    isMulti
                    value={selectedPlayers}
                    onChange={(selected) => setSelectedPlayers(selected ?? [])}
                    placeholder="Type player name..."
                    className="react-select-container"
                    classNamePrefix="react-select"
                    // Mobile UX Fixes
                    closeMenuOnSelect={false}
                    hideSelectedOptions={false}
                    controlShouldRenderValue={false} // We show pills manually
                    // Custom styles
                    styles={{
                      // Input stays visible
                      input: (base) => ({
                        ...base,
                        color: 'white',
                        minWidth: '120px',
                      }),
                      placeholder: (base) => ({
                        ...base,
                        color: '#94a3b8',
                      }),
                      control: (base, state) => ({
                        ...base,
                        backgroundColor: '#1e293b',
                        borderColor: state.isFocused ? '#8b5cf6' : '#1e293b',
                        boxShadow: 'none',
                        minHeight: '52px',
                        padding: '4px 8px',
                        cursor: 'text',
                        borderRadius: '0.5rem',
                      }),
                      menu: (base) => ({
                        ...base,
                        backgroundColor: '#1e293b',
                        marginTop: '4px',
                        borderRadius: '0.5rem',
                        overflow: 'hidden',
                      }),
                      option: (base, state) => ({
                        ...base,
                        backgroundColor: state.isSelected
                          ? '#334155'
                          : state.isFocused
                            ? '#334155'
                            : '#1e293b',
                        color: 'white',
                        padding: '10px 12px',
                      }),
                    }}
                    // Hide default pills
                    components={{
                      MultiValue: () => null,
                    }}
                  />

                  {/* Custom Selected Pills (Below Input) */}
                  <div className="flex flex-wrap gap-2 mt-3">
                    {selectedPlayers.map((player) => {
                      return (
                        <div
                          key={player.value}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-purple-600/30 text-amber-400 text-sm font-semibold border border-purple-500/50"
                        >
                          {player.label}
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedPlayers(
                                selectedPlayers.filter((p) => p.value !== player.value)
                              )
                            }
                            className="ml-1 text-amber-300 hover:text-red-400 transition-colors"
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* === TEAM SELECT === */}
                <div>
                  <label className="block text-sm font-bold text-gray-300 mb-1">TEAM</label>
                  <select
                    value={selectedTeamId}
                    onChange={(e) =>
                      setSelectedTeamId(e.target.value === '' ? '' : Number(e.target.value))
                    }
                    className="w-full px-4 py-2 bg-slate-700 text-white rounded-lg border border-slate-600 focus:border-purple-500 focus:outline-none"
                    required
                  >
                    <option value="" disabled>
                      Select team
                    </option>
                    {playingTeamIds.map((tid) => {
                      const { name } = teamMap[tid] || {};
                      return name ? (
                        <option key={tid} value={tid}>
                          {name}
                        </option>
                      ) : null;
                    })}
                    {match?.cogni_id &&
                      match.cogni_name &&
                      !playingTeamIds.includes(match.cogni_id) && (
                        <option value={match.cogni_id}>{match.cogni_name}</option>
                      )}
                    {match?.opponent_id &&
                      match.opponent_name &&
                      !playingTeamIds.includes(match.opponent_id) && (
                        <option value={match.opponent_id}>{match.opponent_name}</option>
                      )}
                  </select>
                </div>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                className="w-full py-3 bg-gradient-to-r from-purple-600 to-purple-500 text-white font-bold rounded-lg hover:scale-105 transition-all"
              >
                ADD PLAYERS
              </button>
            </form>
          </Card>
        )}

        {/* Delete Match — admin only */}
        {isAdmin && match && (
          <div className="text-center">
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-red-600/20 border border-red-500/40 hover:bg-red-600/40 text-red-400 font-bold rounded-full transition-all"
            >
              🗑 Delete Match
            </button>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {showDeleteConfirm && match && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-red-500/40 rounded-2xl p-6 max-w-sm w-full shadow-2xl">
              <h2 className="text-xl font-black text-red-400 mb-2">Delete Match?</h2>
              <p className="text-gray-400 text-sm mb-4">
                This will permanently remove the match and all associated data:
              </p>
              <ul className="text-sm text-gray-500 space-y-1 mb-6 list-disc list-inside">
                <li>Goals & scorers</li>
                <li>Lineups (match players)</li>
                <li>Player match stats</li>
                <li>Player of the match</li>
                <li>Squad link (squad history preserved)</li>
              </ul>
              <p className="text-xs text-red-400 font-semibold mb-5">This cannot be undone.</p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  disabled={deleting}
                  className="flex-1 py-3 bg-slate-700 hover:bg-slate-600 text-gray-300 font-bold rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteMatch}
                  disabled={deleting}
                  className="flex-1 py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl transition-colors flex items-center justify-center gap-2"
                >
                  {deleting ? (
                    <>
                      <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                      Deleting...
                    </>
                  ) : (
                    'Delete'
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Back Button */}
        <div className="text-center">
          <Link
            to="/games"
            className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-gray-700 to-gray-600 text-white font-bold rounded-full hover:scale-105 transition-all shadow-lg"
          >
            BACK TO GAMES
          </Link>
        </div>
      </div>
    </ThemeProvider>
  );
};

export default MatchCentre;

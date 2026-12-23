import Select, { GroupBase } from 'react-select';
import { getReadableTeamColor, isDarkTeamColor } from '../utils/teamColor';

export type TeamPlayer = {
  id: number;
  name: string;
  position?: string;
};

export type TeamPlayerGroup = {
  label: string;
  color: string;
  players: TeamPlayer[];
};

type PlayerOption = {
  value: number;
  label: string;
  player: TeamPlayer;
  teamLabel: string;
  teamColor: string;
};

type SelectGroup = GroupBase<PlayerOption> & { color: string };

type TeamPlayerSelectProps = {
  inputId: string;
  ariaLabel: string;
  groups: TeamPlayerGroup[];
  otherPlayers: TeamPlayer[];
  otherPlayersColor: string;
  value: string;
  onChange: (playerId: string) => void;
  placeholder?: string;
  accentColor?: string;
  disabled?: boolean;
  clearable?: boolean;
};

export function TeamPlayerSelect({
  inputId,
  ariaLabel,
  groups,
  otherPlayers,
  otherPlayersColor,
  value,
  onChange,
  placeholder = 'Search or choose a player...',
  accentColor = '#34d399',
  disabled = false,
  clearable = true,
}: TeamPlayerSelectProps) {
  const toOption = (player: TeamPlayer, teamLabel: string, teamColor: string): PlayerOption => ({
    value: player.id,
    label: player.name,
    player,
    teamLabel,
    teamColor,
  });

  const options: SelectGroup[] =
    groups.length === 0
      ? [
          {
            label: 'Players',
            color: otherPlayersColor,
            options: otherPlayers.map((player) =>
              toOption(player, 'Club squad', otherPlayersColor)
            ),
          },
        ]
      : [
          ...groups.map((group) => ({
            label: group.label,
            color: group.color,
            options: group.players.map((player) => toOption(player, group.label, group.color)),
          })),
          ...(otherPlayers.length > 0
            ? [
                {
                  label: 'Other Players',
                  color: otherPlayersColor,
                  options: otherPlayers.map((player) =>
                    toOption(player, 'Club squad', otherPlayersColor)
                  ),
                },
              ]
            : []),
        ];

  const flatOptions = options.flatMap((group) => group.options);

  return (
    <Select<PlayerOption, false, SelectGroup>
      inputId={inputId}
      aria-label={ariaLabel}
      options={options}
      value={flatOptions.find((option) => option.value === Number(value)) ?? null}
      onChange={(option) => onChange(option ? String(option.value) : '')}
      isDisabled={disabled}
      isClearable={clearable}
      placeholder={placeholder}
      noOptionsMessage={() => 'No players found'}
      formatOptionLabel={({ player, teamLabel, teamColor }) => {
        const teamColorIsDark = isDarkTeamColor(teamColor);
        return (
          <div className="flex min-h-8 items-center gap-3">
            <span
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 border-white/80 text-xs font-black uppercase"
              style={{
                backgroundColor: teamColorIsDark ? '#e2e8f0' : teamColor,
                color: teamColorIsDark ? '#0f172a' : '#ffffff',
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
        );
      }}
      formatGroupLabel={(group) => (
        <span className="flex items-center gap-2">
          <span
            className="h-2.5 w-2.5 rounded-full border border-white/60"
            style={{ backgroundColor: group.color }}
          />
          {group.label}
        </span>
      )}
      styles={{
        control: (base, state) => ({
          ...base,
          minHeight: 52,
          backgroundColor: '#0f172a',
          borderColor: state.isFocused ? accentColor : 'rgba(255,255,255,0.18)',
          borderRadius: 4,
          boxShadow: state.isFocused ? `0 0 0 1px ${accentColor}` : 'none',
          ':hover': { borderColor: accentColor },
        }),
        input: (base) => ({ ...base, color: '#fff', fontSize: '16px' }),
        placeholder: (base) => ({ ...base, color: '#94a3b8' }),
        singleValue: (base) => ({ ...base, color: '#fff' }),
        menu: (base) => ({
          ...base,
          zIndex: 30,
          overflow: 'hidden',
          backgroundColor: '#0f172a',
          border: `1px solid ${accentColor}66`,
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
            ? 'rgba(16,185,129,0.28)'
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
          color: state.isFocused ? accentColor : '#94a3b8',
          ':hover': { color: accentColor },
        }),
      }}
      className="mt-1"
      menuPortalTarget={document.body}
    />
  );
}

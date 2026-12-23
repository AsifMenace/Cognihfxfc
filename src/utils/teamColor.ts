function parseTeamColor(color: string): number[] | null {
  const rawColor = color.replace('#', '');
  const normalizedColor =
    rawColor.length === 3
      ? rawColor
          .split('')
          .map((channel) => channel + channel)
          .join('')
      : rawColor.slice(0, 6);
  const channels = normalizedColor.match(/.{2}/g)?.map((channel) => Number.parseInt(channel, 16));
  if (!channels || channels.length !== 3 || channels.some((channel) => Number.isNaN(channel))) {
    return null;
  }
  return channels;
}

function colorBrightness(channels: number[]): number {
  return channels[0] * 0.299 + channels[1] * 0.587 + channels[2] * 0.114;
}

export function isDarkTeamColor(color: string): boolean {
  const channels = parseTeamColor(color);
  if (!channels) return true;
  const brightness = colorBrightness(channels);
  const chroma = Math.max(...channels) - Math.min(...channels);
  return brightness < 145 && chroma < 80;
}

export function getReadableTeamColor(color: string): string {
  const channels = parseTeamColor(color);
  return channels && colorBrightness(channels) >= 145 ? color : '#e2e8f0';
}

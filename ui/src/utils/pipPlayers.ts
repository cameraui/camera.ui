export function pickPipPlayer(players: ReadonlyMap<number, { main: boolean; ready: boolean }>): number | undefined {
  const entries = [...players].sort(([a], [b]) => b - a);
  const main = entries.find(([, player]) => player.main);
  if (main) return main[1].ready ? main[0] : undefined;
  const ready = entries.filter(([, player]) => player.ready);
  return ready.length === 1 ? ready[0][0] : undefined;
}

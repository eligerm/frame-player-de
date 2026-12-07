export function dialogueGraph(layout: string, gain: number): string {
  if (!['3.0','3.1','5.0','5.0(side)','5.1','5.1(side)','7.1'].includes(layout)) throw new Error('No supported discrete center channel');
  if (!Number.isFinite(gain) || gain < 0 || gain > 12) throw new Error('Invalid dialogue gain');
  const center = (Math.SQRT1_2 * 10 ** (gain / 20)).toFixed(10);
  let left = `FL+${center}*FC`, right = `FR+${center}*FC`;
  const pairs = layout === '7.1' ? [['BL','BR'],['SL','SR']]
    : layout.includes('(side)') ? [['SL','SR']]
    : layout.startsWith('5.') ? [['BL','BR']] : [];
  for (const [l,r] of pairs) { left += `+0.7071067812*${l}`; right += `+0.7071067812*${r}`; }
  return `pan=stereo|FL=${left}|FR=${right},alimiter=limit=0.95:level=false:latency=true`;
}

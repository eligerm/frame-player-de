import { describe, expect, it } from 'vitest';
import { dialogueGraph } from './dialogue-mix';
describe('surround dialogue mix', () => {
  it('refuses stereo, quad, unknown layout, and invalid gains', () => {
    for (const layout of ['stereo','quad','','7.1(wide)']) expect(() => dialogueGraph(layout,6)).toThrow();
    for (const gain of [NaN,Infinity,-1,13]) expect(() => dialogueGraph('5.1',gain)).toThrow();
  });
  it('puts the center into both fronts and keeps each surround on its own side', () => {
    const graph = dialogueGraph('5.1(side)',6);
    expect(graph).toContain('FL=FL+1.4108635132*FC+0.7071067812*SL');
    expect(graph).toContain('FR=FR+1.4108635132*FC+0.7071067812*SR');
    expect(graph).not.toContain('BL');
    expect(graph).toContain('level=false:latency=true');
  });
});

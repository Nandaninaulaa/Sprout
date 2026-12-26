import { describe, it, expect } from 'vitest';
import { recordCompletion, studyRecommendations } from '../src/recommendations.js';

describe('study recommendations', () => {
  it('provides fallbacks without history', () => {
    const messages = studyRecommendations();
    expect(messages.join(' ')).toContain('0 completed and 0 pending');
    expect(messages.join(' ')).toContain('More timestamped completions');
  });
  it('records a completion only once and supports undo', () => {
    const task = { id: 1, s: 'Maths' };
    const now = new Date(2026, 11, 20, 9);
    const history = recordCompletion([], task, true, now);
    expect(recordCompletion(history, task, true, now)).toHaveLength(1);
    expect(recordCompletion(history, task, false, now)).toEqual([]);
  });
  it('uses real daily records, not demo aggregates', () => {
    const messages = studyRecommendations([], [], [{n: 99}, {k:'2026-12-20',n:2}, {k:'2026-12-21',n:4}]);
    expect(messages.join(' ')).toContain('averaged 3.0');
  });
  it('identifies frequent subjects and pending work', () => {
    const tasks = [{id:1,s:'Maths',done:true},{id:2,s:'CS',done:false,t:'Read notes'}];
    const history = recordCompletion([], tasks[0], true, new Date(2026,11,20,9));
    const messages = studyRecommendations(tasks, history);
    expect(messages.join(' ')).toContain('Maths (1)');
    expect(messages.join(' ')).toContain('CS: Read notes');
  });
  it('requires repeated evidence before suggesting a study period', () => {
    let history = [];
    for (let i=0;i<5;i++) history=recordCompletion(history,{id:i,s:'Maths'},true,new Date(2026,11,15+i,9));
    expect(studyRecommendations([],history).join(' ')).toContain('Morning has your most recorded completions');
    expect(studyRecommendations([],history.slice(0,2)).join(' ')).not.toContain('Morning has');
  });
});

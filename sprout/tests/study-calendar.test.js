import { describe,expect,it } from 'vitest';
import { calendarDays, shiftCalendar, weekStart, tasksForCalendar } from '../src/study-calendar.js';
import { renderStudyCalendar } from '../src/calendar-view.js';

describe('week/month calendar navigation',()=>{
  it('pads month grid Monday first and handles leap year and year boundaries',()=>{
    const feb=calendarDays('2028-02-20','month');
    expect(feb).toHaveLength(42);
    expect(feb[0]).toBe('2028-01-31');
    expect(feb).toContain('2028-02-29');
    expect(feb.at(-1)).toBe('2028-03-12');
    expect(weekStart('2026-12-26')).toBe('2026-12-21');
    expect(calendarDays('2026-12-26','week')).toEqual([
      '2026-12-21','2026-12-22','2026-12-23','2026-12-24',
      '2026-12-25','2026-12-26','2026-12-27',
    ]);
    expect(shiftCalendar('2026-12-26','week',1)).toBe('2027-01-02');
    expect(shiftCalendar('2026-12-26','month',1)).toBe('2027-01-26');
    expect(shiftCalendar('2026-03-31','month',-1)).toBe('2026-02-28');
    expect(shiftCalendar('2028-01-31','month',1)).toBe('2028-02-29');
    expect(shiftCalendar('2026-02-30','month',1)).toBeNull();
  });
  it('groups scheduled tasks, independent deadlines, and repeated occurrences',()=>{
    const tasks=[
      {id:1,t:'Calculus',s:'Maths',done:false,scheduledFor:'2026-12-25',
        recurrence:{frequency:'weekly',start:'2026-12-25'},deadline:'2026-12-27'},
      {id:2,t:'Essay',s:'English',done:false,deadline:'2026-12-26'},
      {id:3,t:'Reading',s:'English',done:false,scheduledFor:'2026-12-27',
        recurrence:{frequency:'daily',start:'2026-12-27'}},
    ];
    const result=tasksForCalendar(tasks,[],'2026-12-21','2027-01-03','2026-12-26');
    expect(result.get('2026-12-25')[0].status).toBe('overdue');
    expect(result.get('2026-12-26').some(item=>item.title==='Essay'&&item.status==='today')).toBe(true);
    expect(result.get('2026-12-27').some(item=>item.title==='Calculus'&&item.isDeadline)).toBe(true);
    expect(result.get('2027-01-01').some(item=>item.title==='Calculus'&&item.kind==='scheduled')).toBe(true);
    expect(result.get('2026-12-28').some(item=>item.title==='Reading')).toBe(true);
    expect(tasks[0].done).toBe(false);
  });
  it('projects years-old recurring schedules into the visible week',()=>{
    const old=[{id:21,t:'Daily review',s:'Biology',done:false,
      recurrence:{frequency:'daily',start:'2020-01-01'},scheduledFor:'2020-01-01'},
    {id:22,t:'Weekly maths',s:'Maths',done:false,
      recurrence:{frequency:'weekly',start:'2020-01-01'},scheduledFor:'2020-01-01'}];
    const week=tasksForCalendar(old,[],'2026-12-21','2026-12-27','2026-12-26');
    expect(week.get('2026-12-24').some(x=>x.id===21)).toBe(true);
    expect(week.get('2026-12-23').some(x=>x.id===22)).toBe(true);
    expect(week.get('2026-12-22').some(x=>x.id===22)).toBe(false);
  });
  it('shows recorded recurring completions without duplicating the current date',()=>{
    const task={id:4,t:'Review',s:'Physics',done:true,
      recurrence:{frequency:'daily',start:'2026-12-23'},scheduledFor:'2026-12-24',
      completedOn:'2026-12-24',nextScheduledFor:'2026-12-25'};
    const history=[{taskId:4,scheduledFor:'2026-12-23',completedOn:'2026-12-23',key:'4:2026-12-23'}];
    const days=tasksForCalendar([task],history,'2026-12-22','2026-12-29','2026-12-26');
    expect(days.get('2026-12-23')).toHaveLength(1);
    expect(days.get('2026-12-23')[0].completed).toBe(true);
    expect(days.get('2026-12-24')[0].completed).toBe(true);
    expect(days.get('2026-12-25')[0].completed).toBe(false);
  });
  it('renders accessible week/month navigation, deadline indicators, and selected-day detail',()=>{
    const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
    const settings={tasks:[
      {id:9,t:'<Physics>',s:'Maths',done:false,deadline:'2026-12-26'},
      {id:10,t:'Study',s:'CS',done:false,scheduledFor:'2026-12-27',recurrence:{frequency:'weekly',start:'2026-12-27'}},
    ],history:[],today:'2026-12-26',anchor:'2026-12-26',selected:'2026-12-26',escape:esc};
    const month=renderStudyCalendar({...settings,view:'month'});
    expect(month).toContain('aria-label="Monthly study calendar"');
    expect(month).toContain('data-a="cal-prev"');
    expect(month).toContain('data-a="cal-next"');
    expect(month).toContain('data-a="cal-today"');
    expect(month).toContain('● Due today');
    expect(month).toContain('&lt;Physics>');
    expect(month).not.toContain('<Physics>');
    const week=renderStudyCalendar({...settings,view:'week'});
    expect(week).toContain('aria-label="Weekly study calendar"');
    expect((week.match(/class="cal-day /g)||[])).toHaveLength(7);
    const empty=renderStudyCalendar({...settings,tasks:[],view:'week'});
    expect(empty).toContain('Nothing scheduled for this day');
  });
});

describe('calendar projection regressions', () => {
  it('deduplicates completion history without inventing a deadline', () => {
    const task = { id: 1, t: 'Review', done: true, scheduledFor: '2026-12-26',
      recurrence: { frequency: 'daily', start: '2026-12-26' } };
    const history = [{ taskId: 1, scheduledFor: '2026-12-26' }];
    const entries = tasksForCalendar([task], history, '2026-12-21', '2026-12-27', '2026-12-26').get('2026-12-26');
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ completed: true, isDeadline: false, status: 'done' });
  });

  it('combines a scheduled task and same-day deadline and excludes undated tasks', () => {
    const tasks = [
      { id: 1, t: 'Exam', scheduledFor: '2026-12-27', deadline: '2026-12-27', done: false },
      { id: 2, t: 'Undated', done: false },
    ];
    const entries = tasksForCalendar(tasks, [], '2026-12-21', '2026-12-27', '2026-12-26');
    expect(entries.size).toBe(1);
    expect(entries.get('2026-12-27')).toHaveLength(1);
    expect(entries.get('2026-12-27')[0]).toMatchObject({ isDeadline: true, status: 'upcoming' });
  });

  it('shows overflow and all tasks in selected-day details', () => {
    const tasks = Array.from({ length: 10 }, (_, i) => ({
      id: i + 1, t: 'Task ' + (i + 1), scheduledFor: '2026-12-26', done: false,
    }));
    const html = renderStudyCalendar({ tasks, history: [], today: '2026-12-26',
      anchor: '2026-12-26', selected: '2026-12-26', view: 'month', escape: String });
    expect(html).toContain('+7 more');
    expect(html).toContain('10 tasks');
    expect(html).toContain('<b>Task 10</b>');
  });
});

import { calendarDays, tasksForCalendar, weekStart } from './study-calendar.js';

const dateName = key => new Intl.DateTimeFormat('en-GB', { dateStyle:'medium', timeZone:'UTC' }).format(new Date(key + 'T00:00:00Z'));
const label = item => item.completed ? '✓ Done' : item.status === 'overdue' ? '! Overdue' : item.status === 'today' ? '● Due today' : item.isDeadline ? '● Deadline' : 'Scheduled';
export function renderStudyCalendar({tasks,history,today,view,anchor,selected,escape}) {
  const days=calendarDays(anchor,view);
  if(!days.length) return '<p role="alert">Invalid calendar date.</p>';
  const grouped=tasksForCalendar(tasks,history,days[0],days[days.length-1],today);
  const titleDate=new Date((view==='week'?weekStart(anchor):anchor)+'T00:00:00Z');
  const title=view==='week'?'Week of '+dateName(weekStart(anchor)):new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}).format(titleDate);
  const selectedItems=grouped.get(selected)||[];
  const cell=key=>{
    const entries=grouped.get(key)||[];
    const outside=view==='month'&&key.slice(0,7)!==anchor.slice(0,7);
    const visible=entries.slice(0,view==='week'?8:3);
    return `<div class="cal-day ${outside?'cal-outside':''} ${key===today?'cal-today':''}">
      <button type="button" class="cal-date ${key===selected?'cal-selected':''}" data-a="cal-select" data-v="${key}" aria-pressed="${key===selected}" aria-label="${dateName(key)}${key===today?', today':''}, ${entries.length} tasks">${Number(key.slice(-2))}</button>
      <ul class="cal-items" aria-label="Tasks for ${dateName(key)}">
      ${visible.map(item=>`<li class="cal-task ${item.status==='overdue'?'cal-overdue':item.isDeadline&&!item.completed?'cal-deadline':''} ${item.completed?'cal-complete':''}"><span class="cal-task-title">${escape(item.title)}</span><span class="cal-task-label">${label(item)}</span></li>`).join('')}
      ${entries.length>visible.length?`<li class="cal-more">+${entries.length-visible.length} more</li>`:''}</ul></div>`;
  };
  return `<section class="study-calendar" aria-labelledby="calendar-heading">
    <div class="cal-head"><div><h1 id="calendar-heading">Study calendar</h1><p class="mut">Your tasks and deadlines, week by week or month by month.</p></div>
      <div class="row" role="group" aria-label="Calendar view"><button class="b ${view==='month'?'':'o'}" type="button" data-a="cal-view" data-v="month" aria-pressed="${view==='month'}">Month</button><button class="b ${view==='week'?'':'o'}" type="button" data-a="cal-view" data-v="week" aria-pressed="${view==='week'}">Week</button></div></div>
    <div class="card"><div class="cal-toolbar"><div class="row">
      <button class="b o" type="button" data-a="cal-prev" aria-label="Previous ${view}">←</button>
      <h2 aria-live="polite">${title}</h2>
      <button class="b o" type="button" data-a="cal-next" aria-label="Next ${view}">→</button></div>
      <button class="b o" type="button" data-a="cal-today">Today</button></div>
      <p class="cal-legend"><span>● Upcoming deadline</span><span>! Overdue</span><span>✓ Complete</span></p>
      <div class="cal-grid" role="group" aria-label="${view==='week'?'Weekly':'Monthly'} study calendar">
        ${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(name=>`<div class="cal-weekday">${name}</div>`).join('')}
        ${days.map(cell).join('')}</div>
      <section class="cal-detail" aria-labelledby="cal-selected-heading">
        <h3 id="cal-selected-heading">${dateName(selected)} · ${selectedItems.length} tasks</h3>
        ${selectedItems.length?`<ul class="tl">${selectedItems.map(item=>`<li class="cal-detail-item"><b>${escape(item.title)}</b> · ${escape(item.subject||'General')}<span class="schedule">${label(item)}${item.deadline?' · Due '+dateName(item.deadline):''}</span></li>`).join('')}</ul>`:'<p class="mut">Nothing scheduled for this day. Add tasks or deadlines in My tasks.</p>'}
        <a class="b o" href="#/plan">Manage tasks</a></section></div></section>`;
}

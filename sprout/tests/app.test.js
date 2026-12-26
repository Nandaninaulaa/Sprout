import { expect, it, vi } from 'vitest';
import html from '../index.html?raw';

// Keep the DOM mounted until jsdom tears down this isolated test file.
// Pending hashchange events may legitimately re-render it after assertions.

it('keeps the demo, check-in, low-energy task list and persistence wired together', async () => {
  localStorage.clear();
  document.body.innerHTML = new DOMParser().parseFromString(html, 'text/html').body.innerHTML;
  vi.stubGlobal('matchMedia', () => ({ matches: true, addListener() {}, removeListener() {} }));
  vi.stubGlobal('scrollTo', vi.fn());
  window.location.hash = '#/';
  await import('../src/main.js');
  await new Promise(resolve => setTimeout(resolve, 20));

  const demo = document.querySelector('[data-a="demo"]');
  expect(demo).toBeTruthy();
  demo.click();

  const low = document.querySelector('[data-a="energy"][data-v="low"]');
  expect(low).toBeTruthy();
  low.click();
  window.dispatchEvent(new Event('hashchange'));

  const checkboxes = document.querySelectorAll('#main input[data-a="tog"]');
  expect(checkboxes).toHaveLength(2);
  checkboxes[0].checked = true;
  checkboxes[0].dispatchEvent(new Event('change', { bubbles: true }));

  const persisted = JSON.parse(localStorage.getItem('sprout.v1'));
  expect(persisted.energy).toBe('low');
  expect(persisted.tasks).toHaveLength(7);
  expect(persisted.tasks[0].done).toBe(true);
  expect(document.querySelector('[aria-label="Tasks done"]').getAttribute('aria-valuenow')).toBe('1');
});

import { Router } from 'express';
import { z } from 'zod';
import { parse } from '../http.js';
import { buildPlan } from './plan.js';
import { planInputs } from './index.js';

const people = [
  { id: 'leyla', name: 'Leyla Məmmədova', role: 'admin' },
  { id: 'murad', name: 'Murad Həsənli', role: 'member' },
  { id: 'nigar', name: 'Nigar Əliyeva', role: 'member' },
];

function shiftDate(date, days) {
  const utc = new Date(date + 'T00:00:00Z');
  utc.setUTCDate(utc.getUTCDate() + days);
  return utc.toISOString().slice(0, 10);
}

function sampleTasks(today) {
  const weekday = new Date(today + 'T00:00:00Z').getUTCDay();
  const monday = shiftDate(today, -((weekday + 6) % 7));
  const createdAt = new Date(shiftDate(today, -7));
  function task(id, title, priority, estimateMinutes, dueDate, assigneeId, extra = {}) {
    return {
      id,
      title,
      priority,
      estimateMinutes,
      dueDate,
      assigneeId,
      createdAt,
      description: '',
      status: 'todo',
      completedAt: null,
      dependsOn: [],
      ...extra,
    };
  }
  return [
    task('data', 'Demo məlumatlarını hazırla', 'low', 30, shiftDate(today, 1), 'leyla', {
      description: 'Demo üçün üç tapşırıq və onların asılılıqlarını yoxla.',
    }),
    task('video', 'Demo videosunu çək', 'high', 60, today, 'leyla', { dependsOn: ['data'] }),
    task('readme', 'README-ni yenilə', 'medium', 45, shiftDate(monday, 4), 'leyla'),
    task('test', 'Qəbul testlərini işə sal', 'medium', 45, shiftDate(monday, 6), 'leyla'),
    task('review', 'Canlı demonu sına', 'high', 90, shiftDate(monday, 6), 'leyla', { dependsOn: ['video'] }),
    task('flow', 'İş axınını xəritələ', 'low', 45, monday, 'nigar'),
    task('copy', 'Ekran mətnlərini yoxla', 'medium', 25, shiftDate(monday, 1), 'nigar'),
    task('states', 'Tapşırıq vəziyyətlərini hazırla', 'high', 35, shiftDate(monday, 2), 'murad'),
    task('layout', 'Təqvim görünüşünü yoxla', 'low', 40, shiftDate(monday, 3), 'murad'),
    task('slides', 'Müdafiə slaydlarını hazırla', 'medium', 50, shiftDate(monday, 5), 'nigar'),
    task('scope', 'Mövzunu dəqiqləşdir', 'low', 15, monday, 'leyla', {
      status: 'done',
      completedAt: new Date(today + 'T08:00:00Z'),
    }),
  ];
}

export function createDemoRouter() {
  const router = Router();
  router.get('/', (request, response) => {
    const today = new Date().toISOString().slice(0, 10);
    const {
      date = today,
      capacityMinutes = 120,
      assigneeId = people[0].id,
    } = parse(
      planInputs.extend({ assigneeId: z.enum(['leyla', 'murad', 'nigar']).optional() }),
      request.query,
    );
    const tasks = sampleTasks(today);
    const plan = buildPlan(tasks, {
      assigneeId,
      viewerId: assigneeId,
      canSeeAll: true,
      date,
      capacityMinutes,
    });
    response.set('Cache-Control', 'no-store').json({ people, tasks, plan });
  });
  return router;
}
